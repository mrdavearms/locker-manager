import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { PrivacyView } from '@shared/privacy'
import type { LockerDb } from './db/db'
import type { OperatorContext } from './db/context'
import { readManaged } from './managed'
import type { PinTries, Preferences } from './prefs/preferences'
import { revealCode } from './repos/codes'
import { getSetting, setSetting } from './repos/settings'

// Privacy (SPEC.md 7 item 12, 11): an optional PIN before codes are shown, and how
// long a shown code stays on screen. The PIN keeps codes from casual view; it is not
// protection against a determined person who has the file, and Settings says so.
// After a correct PIN, codes can be shown for 10 minutes on this computer. That is only
// ever in memory. Wrong tries are kept in this computer's preferences and follow the PIN,
// not the file: closing the file or the app, or making a copy that carries the same PIN
// (a practice copy has its own file_id), does not hand out fresh guesses.

const KEY = 'privacy'
const PrivacySchema = z.object({
  pinHash: z.string().nullable().default(null),
  autoHideSeconds: z.number().int().min(5).max(600).default(30)
})
const UNLOCK_MS = 10 * 60 * 1000
const MAX_WRONG = 5
const WAIT_MS = 30_000

let unlockedUntil = 0
/** The wait after too many wrong PINs, whichever file they were typed for. */
let waitUntil = 0
let currentFile: string | null = null

/** A different file (or none) starts locked again. */
export function noteOpenFile(path: string | null): void {
  if (path !== currentFile) {
    currentFile = path
    unlockedUntil = 0
  }
}

/**
 * Names a PIN's count without giving anything away: the stored hash has its own random
 * salt, so this differs each time a PIN is set and the hash cannot be got back from it.
 */
function triesKey(pinHash: string): string {
  return createHash('sha256').update(pinHash).digest('hex')
}

const NO_TRIES: PinTries = { failures: 0, waitUntil: 0 }
type TriesKeeper = Pick<Preferences, 'pinTries' | 'setPinTries'>
/** In memory until the preferences are ready (and in tests that need no more). */
const inMemory = new Map<string, PinTries>()
let keeper: TriesKeeper = {
  pinTries: (key) => inMemory.get(key),
  setPinTries: async (key, t) => {
    if (t) inMemory.set(key, t)
    else inMemory.delete(key)
  }
}

/** Keeps wrong PIN tries in this computer's preferences. */
export function keepPinTriesIn(prefs: TriesKeeper): void {
  keeper = prefs
}

function saveTries(key: string, tries: PinTries): void {
  const none = tries.failures === 0 && tries.waitUntil === 0
  if (none && !keeper.pinTries(key)) return
  // The count is right in memory at once; a write that fails must not stop the check.
  keeper.setPinTries(key, none ? null : tries).catch(() => undefined)
}

function stored(db: LockerDb): z.infer<typeof PrivacySchema> {
  return getSetting(db, KEY, PrivacySchema, PrivacySchema.parse({}))
}

function hashPin(pin: string): string {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${scryptSync(pin, salt, 32).toString('base64')}`
}

function pinMatches(hash: string, pin: string): boolean {
  const [kind, salt, want] = hash.split('$')
  if (kind !== 'scrypt' || !salt || !want) return false
  const got = scryptSync(pin, Buffer.from(salt, 'base64'), 32)
  const w = Buffer.from(want, 'base64')
  return w.length === got.length && timingSafeEqual(w, got)
}

export function privacyView(db: LockerDb, now = Date.now()): PrivacyView {
  const p = stored(db)
  const managedRequires = readManaged().managed.requirePinForCodes === true
  return {
    pinSet: p.pinHash !== null,
    autoHideSeconds: p.autoHideSeconds,
    required: p.pinHash !== null || managedRequires,
    managedRequires,
    unlocked: now < unlockedUntil
  }
}

/** Why codes cannot be shown right now, or null when they can. */
export function codesLocked(db: LockerDb, now = Date.now()): string | null {
  const v = privacyView(db, now)
  if (v.managedRequires && !v.pinSet)
    return 'Your IT team requires a PIN before codes are shown. Set one in Settings, Privacy.'
  if (v.required && !v.unlocked) return 'Enter the PIN to show codes.'
  return null
}

export function assertCodesAllowed(db: LockerDb): void {
  const why = codesLocked(db)
  if (why) throw new Error(why)
}

/** A code just issued, shown on screen (and logged), or held back while locked. */
export function shownCode(
  db: LockerDb,
  ctx: OperatorContext,
  lockerId: string,
  code: string | null
): string | null {
  if (code === null || codesLocked(db)) return null
  return revealCode(db, ctx, lockerId, 'screen')
}

/**
 * Checks a PIN guess against the stored hash under one wrong-try limit, so every way
 * of testing a guess (unlocking, changing or removing the PIN) waits the same.
 */
function checkGuess(hash: string, pin: string, wrong: string, now: number): void {
  const key = triesKey(hash)
  const tries = keeper.pinTries(key) ?? NO_TRIES
  const until = Math.max(waitUntil, tries.waitUntil)
  if (now < until) {
    // After the clock is put back a stored wait could be years away: never more than 30
    // seconds from now, and saved so that it runs down.
    waitUntil = Math.min(until, now + WAIT_MS)
    if (waitUntil < until) saveTries(key, { ...tries, waitUntil })
    throw new Error(
      `Too many wrong PINs. Try again in ${Math.ceil((waitUntil - now) / 1000)} seconds.`
    )
  }
  if (!pinMatches(hash, pin)) {
    const failures = tries.failures + 1
    if (failures >= MAX_WRONG) {
      waitUntil = now + WAIT_MS
      saveTries(key, { failures: 0, waitUntil })
    } else saveTries(key, { failures, waitUntil: 0 })
    throw new Error(wrong)
  }
  saveTries(key, NO_TRIES)
}

export function unlockCodes(db: LockerDb, pin: string, now = Date.now()): PrivacyView {
  const p = stored(db)
  if (!p.pinHash) throw new Error('No PIN has been set for this file.')
  checkGuess(p.pinHash, pin, 'That PIN is not right.', now)
  unlockedUntil = now + UNLOCK_MS
  return privacyView(db, now)
}

export function lockCodes(): void {
  unlockedUntil = 0
}

export function setPin(
  db: LockerDb,
  ctx: OperatorContext,
  pin: string | null,
  currentPin: string | null,
  now = Date.now()
): PrivacyView {
  const p = stored(db)
  if (p.pinHash) {
    if (!currentPin) throw new Error('Enter the current PIN first.')
    checkGuess(p.pinHash, currentPin, 'Enter the current PIN first.', now)
  }
  if (pin !== null && !/^\d{4,8}$/.test(pin)) throw new Error('A PIN is 4 to 8 digits.')
  if (pin === null && readManaged().managed.requirePinForCodes)
    throw new Error('Your IT team requires a PIN, so it cannot be removed.')
  setSetting(db, ctx, KEY, { ...p, pinHash: pin === null ? null : hashPin(pin) })
  unlockedUntil = 0
  return privacyView(db)
}

export function setAutoHide(db: LockerDb, ctx: OperatorContext, seconds: number): PrivacyView {
  setSetting(db, ctx, KEY, { ...stored(db), autoHideSeconds: seconds })
  return privacyView(db)
}
