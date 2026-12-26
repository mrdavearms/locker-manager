import {
  CodeRulesSchema,
  DEFAULT_CODE_RULES,
  type CodeRules,
  type CodeRulesSummary,
  type CodeSetView,
  type CodeStatus,
  type ResetTask
} from '@shared/codes'
import { LOCK_TYPE_INFO, type LockType, type OldLockOutcome } from '@shared/locks'
import type { LockerDb } from '../db/db'
import { newId, stamp, type OperatorContext } from '../db/context'
import { codeKey, decryptCode, encryptCode } from '../codes/cipher'
import { generateCodes } from '../codes/generate'
import { secureSource, seededSource, type IntSource } from '../codes/random'
import { countValidCodes, formatCode, codeAt, isValidCode, parseCode } from '../codes/rules'
import { getSetting, setSetting } from './settings'

// Lock codes in the data file (SPEC.md 4.5 to 4.6). Codes are stored encrypted;
// they are decrypted only to check uniqueness, to print, or when an operator asks
// to see one (which is logged).

export function codeRules(db: LockerDb): CodeRules {
  return getSetting(db, 'codes.rules', CodeRulesSchema, DEFAULT_CODE_RULES)
}

export function setCodeRules(db: LockerDb, ctx: OperatorContext, rules: CodeRules): void {
  setSetting(db, ctx, 'codes.rules', rules)
}

export function rulesSummary(
  rules: CodeRules,
  source: IntSource = secureSource
): { validCount: number; estimated: boolean; samples: string[] } {
  const { count, estimated } = countValidCodes(rules)
  let samples: string[]
  try {
    samples = generateCodes(Math.min(10, count), rules, source, { taken: new Set() })
  } catch {
    samples = []
  }
  return { validCount: count, estimated, samples }
}

export function activeYearId(db: LockerDb): string | null {
  return (
    db.get<{ id: string }>("SELECT id FROM school_year WHERE status = 'active' LIMIT 1")?.id ?? null
  )
}

interface LockRow {
  id: string
  type: LockType
  locker_id: string | null
  code_cipher: Uint8Array | null
  code_status: CodeStatus
  status: string
  dials: number | null
  positions_per_dial: number | null
}

/** False for a lost, broken or retired lock: its locker may have a newer one. */
function isCurrent(lock: Pick<LockRow, 'status'>): boolean {
  return lock.status === 'in_use' || lock.status === 'spare'
}

function lockRow(db: LockerDb, lockId: string): LockRow {
  const r = db.get<LockRow>(
    'SELECT id, type, locker_id, code_cipher, code_status, status, dials, positions_per_dial FROM lock WHERE id = $id',
    { $id: lockId }
  )
  if (!r) throw new Error('That lock is no longer in the file.')
  return r
}

export function lockForLocker(db: LockerDb, lockerId: string): LockRow | null {
  return (
    db.get<LockRow>(
      "SELECT id, type, locker_id, code_cipher, code_status, status, dials, positions_per_dial FROM lock WHERE locker_id = $l AND status IN ('in_use','spare') LIMIT 1",
      { $l: lockerId }
    ) ?? null
  )
}

/** Rules for this lock: the school's rules with the lock's own length and range. */
function rulesFor(db: LockerDb, lock: LockRow): CodeRules {
  const r = codeRules(db)
  return { ...r, length: lock.dials ?? r.length, positions: lock.positions_per_dial ?? r.positions }
}

/**
 * Codes with how many places hold each, so one can be taken away exactly when a
 * lock's code changes. `set` holds the codes held at least once.
 */
class CodeCount {
  readonly set = new Set<string>()
  private readonly counts = new Map<string, number>()
  add(code: string): void {
    this.counts.set(code, (this.counts.get(code) ?? 0) + 1)
    this.set.add(code)
  }
  remove(code: string): void {
    const n = (this.counts.get(code) ?? 0) - 1
    if (n > 0) this.counts.set(code, n)
    else {
      this.counts.delete(code)
      this.set.delete(code)
    }
  }
}

function countTaken(
  db: LockerDb,
  scope: CodeRules['uniqueness'],
  areaId?: string | null
): CodeCount {
  const out = new CodeCount()
  if (scope === 'none') return out
  const key = codeKey(db)
  const lockRows = db.all<{ code_cipher: Uint8Array | null; area_id: string | null }>(
    `SELECT k.code_cipher, b.area_id FROM lock k
       LEFT JOIN locker l ON l.id = k.locker_id LEFT JOIN bank b ON b.id = l.bank_id
      WHERE k.code_cipher IS NOT NULL AND k.status IN ('in_use','spare')`
  )
  for (const r of lockRows) {
    if (scope === 'area' && areaId && r.area_id !== areaId) continue
    const c = decryptCode(key, r.code_cipher)
    if (c) out.add(c)
  }
  for (const r of db.all<{ code_cipher: Uint8Array }>(
    "SELECT code_cipher FROM code_set_entry WHERE status IN ('available','assigned')"
  )) {
    const c = decryptCode(key, r.code_cipher)
    if (c) out.add(c)
  }
  return out
}

/** Every code currently on a lock or held ready in a code set, for uniqueness. */
export function takenCodes(
  db: LockerDb,
  scope: CodeRules['uniqueness'],
  areaId?: string | null
): Set<string> {
  return countTaken(db, scope, areaId).set
}

function countOnLocks(db: LockerDb): CodeCount {
  const key = codeKey(db)
  const out = new CodeCount()
  for (const r of db.all<{ code_cipher: Uint8Array }>(
    'SELECT code_cipher FROM lock WHERE code_cipher IS NOT NULL'
  )) {
    const c = decryptCode(key, r.code_cipher)
    if (c) out.add(c)
  }
  return out
}

/**
 * While a batch of codes is issued (a whole allocation), the codes already in use
 * are read and decrypted once instead of once per lock, then kept exact as each
 * new code is written (writeCode). Without this, 2,000 lockers took 5 to 25
 * seconds with the window frozen (docs/audits/2026-10-09-large-school.md).
 */
interface CodeBatch {
  db: LockerDb
  /** By uniqueness scope and area, as takenCodes would work them out. */
  taken: Map<string, { scope: CodeRules['uniqueness']; areaId: string | null; codes: CodeCount }>
  onLocks: CodeCount | null
}

let batch: CodeBatch | null = null

/** Runs `fn` with the batch cache on. Only writeCode and retireLock may change locks inside it. */
export function inCodeBatch<T>(db: LockerDb, fn: () => T): T {
  const outer = batch
  batch = { db, taken: new Map(), onLocks: null }
  try {
    return fn()
  } finally {
    batch = outer
  }
}

function takenFor(
  db: LockerDb,
  scope: CodeRules['uniqueness'],
  areaId: string | null
): Set<string> {
  if (!batch || batch.db !== db) return takenCodes(db, scope, areaId)
  const k = `${scope}|${areaId ?? ''}`
  let entry = batch.taken.get(k)
  if (!entry) {
    entry = { scope, areaId, codes: countTaken(db, scope, areaId) }
    batch.taken.set(k, entry)
  }
  return entry.codes.set
}

function codesOnLocks(db: LockerDb): Set<string> {
  if (!batch || batch.db !== db) return countOnLocks(db).set
  batch.onLocks ??= countOnLocks(db)
  return batch.onLocks.set
}

/** Keeps the batch cache exact when a lock's code changes from `old` to `code`. */
function noteCodeChange(
  db: LockerDb,
  lockId: string,
  old: string | null,
  code: string,
  usedEntry: boolean
): void {
  if (!batch || batch.db !== db) return
  const info = db.get<{ status: string; area_id: string | null }>(
    `SELECT k.status, b.area_id FROM lock k
       LEFT JOIN locker l ON l.id = k.locker_id LEFT JOIN bank b ON b.id = l.bank_id
      WHERE k.id = $id`,
    { $id: lockId }
  )
  const counted = info !== undefined && isCurrent(info)
  for (const { scope, areaId, codes } of batch.taken.values()) {
    if (scope === 'none') continue
    if (counted && (scope !== 'area' || !areaId || info?.area_id === areaId)) {
      if (old) codes.remove(old)
      codes.add(code)
    }
    // The code set entry it came from is no longer available.
    if (usedEntry) codes.remove(code)
  }
  if (batch.onLocks) {
    if (old) batch.onLocks.remove(old)
    batch.onLocks.add(code)
  }
}

/** Keeps the batch cache exact when a lock is replaced: its code is no longer in use. */
function noteLockRetired(db: LockerDb, lock: LockRow): void {
  if (!batch || batch.db !== db || !isCurrent(lock)) return
  const old = decryptCode(codeKey(db), lock.code_cipher)
  if (!old) return
  const area = areaOfLock(db, lock.id)
  for (const { scope, areaId, codes } of batch.taken.values())
    if (scope !== 'none' && (scope !== 'area' || !areaId || area === areaId)) codes.remove(old)
  // batch.onLocks holds the codes on every lock row, replaced ones too, so it does not change.
}

/** Codes waiting or handed out in any code set (year sets and spare pools). */
function codesInOtherSets(db: LockerDb): Set<string> {
  const key = codeKey(db)
  const out = new Set<string>()
  for (const r of db.all<{ code_cipher: Uint8Array }>(
    "SELECT code_cipher FROM code_set_entry WHERE status IN ('available','assigned')"
  )) {
    const c = decryptCode(key, r.code_cipher)
    if (c) out.add(c)
  }
  return out
}

/**
 * Codes this lock must not get again, within the rule's years: its own history, and that
 * of any lock it replaced on the same locker, whose code someone may still know.
 */
export function previousCodes(db: LockerDb, lockId: string, years: number, now: Date): Set<string> {
  const key = codeKey(db)
  const since = new Date(now)
  since.setFullYear(since.getFullYear() - Math.max(1, years))
  const rows = db.all<{ code_cipher: Uint8Array | null; from_date: string }>(
    `SELECT code_cipher, from_date FROM code_history
      WHERE lock_id = $id OR lock_id IN
        (SELECT o.id FROM lock k JOIN lock o ON o.locker_id = k.locker_id WHERE k.id = $id)
      ORDER BY from_date DESC`,
    { $id: lockId }
  )
  const out = new Set<string>()
  rows.forEach((r, i) => {
    if (i === 0 || r.from_date >= since.toISOString()) {
      const c = decryptCode(key, r.code_cipher)
      if (c) out.add(c)
    }
  })
  const current = decryptCode(key, lockRow(db, lockId).code_cipher)
  if (current) out.add(current)
  return out
}

function areaOfLock(db: LockerDb, lockId: string): string | null {
  return (
    db.get<{ area_id: string }>(
      'SELECT b.area_id FROM lock k JOIN locker l ON l.id = k.locker_id JOIN bank b ON b.id = l.bank_id WHERE k.id = $id',
      { $id: lockId }
    )?.area_id ?? null
  )
}

/** A ready code for this lock: its locker's entry in this year's set, else a spare, else a new one. */
function nextCodeFor(
  db: LockerDb,
  ctx: OperatorContext,
  lock: LockRow,
  source: IntSource
): { code: string; entryId: string | null } {
  const key = codeKey(db)
  const rules = rulesFor(db, lock)
  const avoid = rules.banPrevious
    ? previousCodes(db, lock.id, rules.historyYears, ctx.now())
    : new Set<string>()
  const fits = (c: string | null): c is string => {
    if (!c) return false
    const parsed = parseCode(c, rules)
    return parsed !== null && !avoid.has(c) && isValidCode(parsed, rules, avoid)
  }
  const year = activeYearId(db)
  if (lock.locker_id && year) {
    const e = db.get<{ id: string; code_cipher: Uint8Array }>(
      `SELECT e.id, e.code_cipher FROM code_set_entry e JOIN code_set s ON s.id = e.code_set_id
        WHERE s.purpose = 'year' AND s.school_year_id = $y AND e.locker_id = $l AND e.status = 'available'
          AND s.id NOT IN (SELECT value FROM json_each(COALESCE((SELECT value FROM settings WHERE key = 'codes.reservedForNextYear'), '[]')))
        LIMIT 1`,
      { $y: year, $l: lock.locker_id }
    )
    const c = e ? decryptCode(key, e.code_cipher) : null
    if (e && fits(c)) return { code: c, entryId: e.id }
  }
  const spares = db.all<{ id: string; code_cipher: Uint8Array; code_length: number }>(
    "SELECT e.id, e.code_cipher, e.code_length FROM code_set_entry e JOIN code_set s ON s.id = e.code_set_id WHERE s.purpose = 'spares' AND e.status = 'available' ORDER BY e.rowid LIMIT 200"
  )
  // A spare that matches a code on any lock is skipped: whoever got it would know a
  // classmate's code. Older files can hold such spares.
  const onLocks = spares.length > 0 ? codesOnLocks(db) : new Set<string>()
  for (const sp of spares) {
    const c = decryptCode(key, sp.code_cipher)
    if (fits(c) && !onLocks.has(c)) return { code: c, entryId: sp.id }
  }
  const [code] = generateCodes(1, rules, source, {
    taken: takenFor(db, rules.uniqueness, areaOfLock(db, lock.id)),
    avoidPerSlot: [avoid]
  })
  return { code: code!, entryId: null }
}

function writeCode(
  db: LockerDb,
  ctx: OperatorContext,
  lock: LockRow,
  code: string,
  status: CodeStatus,
  reason: string,
  entryId: string | null
): void {
  const key = codeKey(db)
  const s = stamp(ctx)
  const cipher = encryptCode(key, code)
  noteCodeChange(db, lock.id, decryptCode(key, lock.code_cipher), code, entryId !== null)
  db.run('UPDATE code_history SET to_date = $now WHERE lock_id = $id AND to_date IS NULL', {
    $id: lock.id,
    $now: s.created_at
  })
  db.run(
    `INSERT INTO code_history (id, lock_id, code_cipher, from_date, reason, changed_by, created_at, updated_at, updated_by)
     VALUES ($id, $lock, $c, $now, $reason, $by, $now, $now, $by)`,
    {
      $id: newId(),
      $lock: lock.id,
      $c: cipher,
      $now: s.created_at,
      $reason: reason,
      $by: s.updated_by
    }
  )
  db.run(
    'UPDATE lock SET code_cipher = $c, code_status = $st, updated_at = $now, updated_by = $by WHERE id = $id',
    {
      $id: lock.id,
      $c: cipher,
      $st: status,
      $now: s.created_at,
      $by: s.updated_by
    }
  )
  if (entryId) {
    db.run(
      "UPDATE code_set_entry SET status = 'used', lock_id = $lock, assigned_at = $now, assigned_by = $by WHERE id = $id",
      {
        $id: entryId,
        $lock: lock.id,
        $now: s.created_at,
        $by: s.updated_by
      }
    )
  }
}

/**
 * Gives a lock a code for its next holder (SPEC.md 4.5). A lock on 0 0 0 0 gets a
 * code the student sets themselves; a lock someone else still knows gets a new
 * code and goes on the "waiting for a physical reset" list.
 */
export function issueCode(
  db: LockerDb,
  ctx: OperatorContext,
  lockId: string,
  reason: 'issued' | 'compromised' | 'year_rollover',
  source: IntSource = secureSource
): string | null {
  const lock = lockRow(db, lockId)
  const info = LOCK_TYPE_INFO[lock.type]
  if (!info.hasCode) return null
  if (!info.codeSettable) {
    // A fixed-code padlock: its code comes with it. "Recode" means a different padlock.
    if (reason === 'compromised')
      throw new Error('This padlock’s code cannot change. Swap the padlock and record the new one.')
    return decryptCode(codeKey(db), lock.code_cipher)
  }
  // A code that is set and known only to nobody yet (a spare with a ready code) is kept.
  if (lock.code_status === 'set' && reason === 'issued') {
    const existing = decryptCode(codeKey(db), lock.code_cipher)
    if (existing) return existing
  }
  const { code, entryId } = nextCodeFor(db, ctx, lock, source)
  const status: CodeStatus =
    lock.code_status === 'reset_no_code' ? 'set' : 'awaiting_physical_reset'
  writeCode(
    db,
    ctx,
    lock,
    code,
    status,
    reason === 'issued' && lock.code_status !== 'reset_no_code' ? 'reset' : reason,
    entryId
  )
  return code
}

/** The lock's holder has changed, so the old code is known by someone else. */
export function markNeedsNewCode(db: LockerDb, ctx: OperatorContext, lockId: string): void {
  const lock = lockRow(db, lockId)
  if (!LOCK_TYPE_INFO[lock.type].hasCode || !LOCK_TYPE_INFO[lock.type].codeSettable) return
  if (lock.code_status === 'set' || lock.code_status === 'awaiting_physical_reset') {
    db.run(
      "UPDATE lock SET code_status = 'needs_new_code', updated_at = $at, updated_by = $by WHERE id = $id",
      { $id: lockId, $at: ctx.now().toISOString(), $by: ctx.operator }
    )
  }
}

/**
 * "Reset done" for every ticked lock, in one change and one history line. Returns how many
 * of them were really waiting for a reset (a lock ticked twice counts once).
 */
export function markResetDoneMany(db: LockerDb, ctx: OperatorContext, lockIds: string[]): number {
  let waiting = 0
  for (const id of new Set(lockIds)) {
    const lock = lockRow(db, id)
    // Replaced since the list was shown or printed: there is nothing left to reset.
    if (!isCurrent(lock)) continue
    const before = lock.code_status
    if (before === 'needs_new_code' || before === 'awaiting_physical_reset') waiting++
    markResetDone(db, ctx, id)
  }
  return waiting
}

/** An operator ticks that the physical lock has been reset (SPEC.md 4.5). */
export function markResetDone(db: LockerDb, ctx: OperatorContext, lockId: string): CodeStatus {
  const lock = lockRow(db, lockId)
  if (!isCurrent(lock)) throw new Error('That lock has been replaced.')
  const next: CodeStatus =
    lock.code_status === 'awaiting_physical_reset'
      ? 'set'
      : lock.code_status === 'needs_new_code'
        ? 'reset_no_code'
        : lock.code_status
  if (next === 'reset_no_code') {
    db.run('UPDATE code_history SET to_date = $now WHERE lock_id = $id AND to_date IS NULL', {
      $id: lockId,
      $now: ctx.now().toISOString()
    })
    db.run('UPDATE lock SET code_cipher = NULL WHERE id = $id', { $id: lockId })
  }
  db.run('UPDATE lock SET code_status = $st, updated_at = $at, updated_by = $by WHERE id = $id', {
    $id: lockId,
    $st: next,
    $at: ctx.now().toISOString(),
    $by: ctx.operator
  })
  return next
}

/** Shows a code to an operator, and logs that it was shown (SPEC.md 2.8). */
export function revealCode(
  db: LockerDb,
  ctx: OperatorContext,
  lockerId: string,
  where: 'screen' | 'letter' | 'export' | 'report'
): string | null {
  const lock = lockForLocker(db, lockerId)
  if (!lock) return null
  const code = decryptCode(codeKey(db), lock.code_cipher)
  const holder = db.get<{ student_id: string }>(
    "SELECT student_id FROM assignment WHERE locker_id = $l AND status = 'current' LIMIT 1",
    { $l: lockerId }
  )
  const s = stamp(ctx)
  db.run(
    `INSERT INTO code_reveal_log (id, at, operator, machine, student_id, locker_id, revealed_in, created_at, updated_at, updated_by)
     VALUES ($id, $at, $op, $m, $st, $l, $w, $at, $at, $op)`,
    {
      $id: newId(),
      $at: s.created_at,
      $op: ctx.operator,
      $m: ctx.machine,
      $st: holder?.student_id ?? null,
      $l: lockerId,
      $w: where
    }
  )
  return code
}

export function resetTasks(db: LockerDb): ResetTask[] {
  return db
    .all<{
      id: string
      locker_id: string | null
      number: string | null
      code_status: CodeStatus
      holder: string | null
      updated_at: string
    }>(
      `SELECT k.id, k.locker_id, l.number, k.code_status, k.updated_at,
              (SELECT COALESCE(s.preferred_name, s.first_name) || ' ' || s.last_name FROM assignment a JOIN student s ON s.id = a.student_id
                WHERE a.locker_id = l.id AND a.status = 'current' LIMIT 1) AS holder
         FROM lock k LEFT JOIN locker l ON l.id = k.locker_id
        WHERE k.status IN ('in_use','spare')
          AND (k.code_status IN ('needs_new_code', 'awaiting_physical_reset')
               -- A held lock on 0 0 0 0 waits for a code (SPEC.md section 15 item 3).
               -- Only a lock whose code can be set: a fixed padlock's code comes with it.
               OR (k.code_status = 'reset_no_code'
                   AND k.type IN ('combination_builtin', 'combination_padlock_settable', 'electronic')
                   AND EXISTS
                     (SELECT 1 FROM assignment a WHERE a.locker_id = k.locker_id AND a.status = 'current')))
        ORDER BY l.sort_key`
    )
    .map((r) => ({
      lockId: r.id,
      lockerId: r.locker_id,
      lockerNumber: r.number,
      status: r.code_status,
      holder: r.holder,
      since: r.updated_at
    }))
}

/** The lockers a year code set gives a code to: those with a lock whose code can be set. */
function lockersTakingCodes(db: LockerDb) {
  return db.all<{
    locker_id: string
    lock_id: string
    dials: number | null
    positions: number | null
  }>(
    `SELECT l.id AS locker_id, k.id AS lock_id, k.dials, k.positions_per_dial AS positions FROM locker l
       JOIN lock k ON k.locker_id = l.id AND k.status IN ('in_use','spare')
      WHERE l.archived_at IS NULL AND k.type IN ('combination_builtin', 'combination_padlock_settable', 'electronic')
      ORDER BY l.sort_key`
  )
}

/** Whether a year set plus its spares would use more than half the codes the rules allow. */
function codeSetSize(rules: CodeRules, lockers: number): { count: number; overHalf: boolean } {
  const { count } = countValidCodes(rules)
  return { count, overHalf: lockers + rules.sparePoolSize > count / 2 }
}

/** The rules summary for Settings, with the more-than-half check for this file's lockers. */
export function rulesPreview(db: LockerDb, rules: CodeRules): CodeRulesSummary {
  const lockers = lockersTakingCodes(db).length
  return { ...rulesSummary(rules), lockers, overHalf: codeSetSize(rules, lockers).overHalf }
}

/**
 * Next year's code set (SPEC.md 4.6): one code per locker, never the locker's
 * code from before, plus a pool of spares. Deterministic when a seed is given.
 */
export function generateYearSet(
  db: LockerDb,
  ctx: OperatorContext,
  input: { name: string; schoolYearId: string | null; seed: string | null }
): { set: string; codes: number; spares: number; validCount: number; overHalf: boolean } {
  const rules = codeRules(db)
  const lockers = lockersTakingCodes(db)
  const odd = lockers.find(
    (l) =>
      (l.dials ?? rules.length) !== rules.length ||
      (l.positions ?? rules.positions) !== rules.positions
  )
  if (odd)
    throw new Error(
      'Some locks have a different number of dials from the code rules. Make the code rules match the locks first.'
    )
  const source = input.seed ? seededSource(input.seed) : secureSource
  const avoid = lockers.map((l) => previousCodes(db, l.lock_id, rules.historyYears, ctx.now()))
  const taken = takenCodes(db, rules.uniqueness)
  // Spares can be handed out at any time, so they must never be a code on a lock now,
  // nor one waiting in another set, whatever the uniqueness rule says.
  const notForSpares = new Set([...taken, ...codesOnLocks(db), ...codesInOtherSets(db)])
  // This year's codes on the locks do not block next year's set; only other sets do.
  for (const a of avoid) for (const c of a) taken.delete(c)
  const { count, overHalf } = codeSetSize(rules, lockers.length)
  const total = lockers.length + rules.sparePoolSize
  const avoidPerSlot = [
    ...avoid,
    ...Array.from({ length: rules.sparePoolSize }, () => notForSpares)
  ]
  const codes = generateCodes(total, rules, source, { taken, avoidPerSlot })
  const key = codeKey(db)
  const s = stamp(ctx)
  const insertSet = (purpose: 'year' | 'spares', name: string): string => {
    const id = newId()
    db.run(
      `INSERT INTO code_set (id, name, school_year_id, purpose, rules, seed, created_at, updated_at, updated_by)
       VALUES ($id, $name, $y, $p, $r, $seed, $c, $c, $by)`,
      {
        $id: id,
        $name: name,
        $y: input.schoolYearId,
        $p: purpose,
        $r: JSON.stringify(rules),
        $seed: input.seed,
        $c: s.created_at,
        $by: s.updated_by
      }
    )
    return id
  }
  const yearSet = insertSet('year', input.name)
  lockers.forEach((l, i) => {
    db.run(
      `INSERT INTO code_set_entry (id, code_set_id, code_cipher, code_length, status, locker_id, created_at, updated_at, updated_by)
       VALUES ($id, $set, $c, $len, 'available', $l, $now, $now, $by)`,
      {
        $id: newId(),
        $set: yearSet,
        $c: encryptCode(key, codes[i]!),
        $len: rules.length,
        $l: l.locker_id,
        $now: s.created_at,
        $by: s.updated_by
      }
    )
  })
  if (rules.sparePoolSize > 0) {
    const spareSet = insertSet('spares', `${input.name} (spares)`)
    for (const c of codes.slice(lockers.length)) {
      db.run(
        `INSERT INTO code_set_entry (id, code_set_id, code_cipher, code_length, status, created_at, updated_at, updated_by)
         VALUES ($id, $set, $c, $len, 'available', $now, $now, $by)`,
        {
          $id: newId(),
          $set: spareSet,
          $c: encryptCode(key, c),
          $len: rules.length,
          $now: s.created_at,
          $by: s.updated_by
        }
      )
    }
  }
  return {
    set: yearSet,
    codes: lockers.length,
    spares: rules.sparePoolSize,
    validCount: count,
    overHalf
  }
}

export function listCodeSets(db: LockerDb): CodeSetView[] {
  const reserved = new Set(reservedSetIds(db))
  return db
    .all<{
      id: string
      name: string
      purpose: 'year' | 'spares'
      label: string | null
      total: number
      available: number
      created_at: string
    }>(
      `SELECT s.id, s.name, s.purpose, y.label, s.created_at,
              (SELECT COUNT(*) FROM code_set_entry e WHERE e.code_set_id = s.id) AS total,
              (SELECT COUNT(*) FROM code_set_entry e WHERE e.code_set_id = s.id AND e.status = 'available') AS available
         FROM code_set s LEFT JOIN school_year y ON y.id = s.school_year_id ORDER BY s.created_at DESC`
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      purpose: r.purpose,
      forNextYear: reserved.has(r.id),
      schoolYear: r.label,
      total: Number(r.total),
      available: Number(r.available),
      createdAt: r.created_at
    }))
}

/** A plain text code typed by an operator for a fixed padlock's factory code. */
export function setFixedCode(
  db: LockerDb,
  ctx: OperatorContext,
  lockId: string,
  text: string,
  /** Null when it is not known. The old padlock's serial is never kept. */
  serial: string | null
): void {
  const lock = lockRow(db, lockId)
  const rules = rulesFor(db, lock)
  const parsed = parseCode(text, rules)
  if (!parsed)
    throw new Error(
      `A code for this lock is ${rules.length} numbers from 0 to ${rules.positions - 1}.`
    )
  writeCode(db, ctx, lock, formatCode(parsed, rules.positions), 'set', 'imported', null)
  db.run('UPDATE lock SET serial_number = $s WHERE id = $id', {
    $s: serial?.trim() || null,
    $id: lockId
  })
}

/**
 * Takes a replaced lock out of use. Its row keeps its locker and its code, so an export
 * with codes still logs that locker, and its code is no longer counted as in use.
 */
export function retireLock(
  db: LockerDb,
  ctx: OperatorContext,
  lockId: string,
  outcome: OldLockOutcome
): void {
  noteLockRetired(db, lockRow(db, lockId))
  const at = ctx.now().toISOString()
  db.run('UPDATE code_history SET to_date = $now WHERE lock_id = $id AND to_date IS NULL', {
    $id: lockId,
    $now: at
  })
  db.run('UPDATE lock SET status = $s, updated_at = $at, updated_by = $by WHERE id = $id', {
    $id: lockId,
    $s: outcome,
    $at: at,
    $by: ctx.operator
  })
}

export { codeAt }

/** Lockers with any code in the file: on the lock now, in its history, or in a code set. */
export function lockersWithAnyCode(db: LockerDb): string[] {
  return db
    .all<{ locker_id: string }>(
      `SELECT locker_id FROM lock WHERE locker_id IS NOT NULL AND code_cipher IS NOT NULL
       UNION SELECT k.locker_id FROM code_history h JOIN lock k ON k.id = h.lock_id
              WHERE k.locker_id IS NOT NULL AND h.code_cipher IS NOT NULL
       UNION SELECT locker_id FROM code_set_entry WHERE locker_id IS NOT NULL`
    )
    .map((r) => r.locker_id)
}

/** Codes not tied to any locker: spares in the code sets, and locks that are on no locker. */
export function spareCodeCount(db: LockerDb): number {
  return Number(
    db.get<{ n: number }>(
      `SELECT (SELECT COUNT(*) FROM code_set_entry WHERE locker_id IS NULL)
            + (SELECT COUNT(*) FROM lock WHERE locker_id IS NULL AND code_cipher IS NOT NULL) AS n`
    )?.n ?? 0
  )
}

/** Records that codes left the app (SPEC.md 3.10). A null locker means the spare codes. */
export function logReveal(
  db: LockerDb,
  ctx: OperatorContext,
  lockerId: string | null,
  where: 'screen' | 'letter' | 'export' | 'report'
): void {
  const holder = lockerId
    ? db.get<{ student_id: string }>(
        "SELECT student_id FROM assignment WHERE locker_id = $l AND status = 'current' LIMIT 1",
        { $l: lockerId }
      )
    : undefined
  const s = stamp(ctx)
  db.run(
    `INSERT INTO code_reveal_log (id, at, operator, machine, student_id, locker_id, revealed_in, created_at, updated_at, updated_by)
     VALUES ($id, $at, $op, $m, $st, $l, $w, $at, $at, $op)`,
    {
      $id: newId(),
      $at: s.created_at,
      $op: ctx.operator,
      $m: ctx.machine,
      $st: holder?.student_id ?? null,
      $l: lockerId,
      $w: where
    }
  )
}

const RESERVED_KEY = 'codes.reservedForNextYear'

/** Year code sets made while lockers are out: kept for next year, not used before it. */
export function reservedSetIds(db: LockerDb): string[] {
  const row = db.get<{ value: string }>('SELECT value FROM settings WHERE key = $k', {
    $k: RESERVED_KEY
  })
  try {
    const v: unknown = row ? JSON.parse(row.value) : []
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function reserveSetForNextYear(db: LockerDb, ctx: OperatorContext, setId: string): void {
  setSetting(db, ctx, RESERVED_KEY, [...new Set([...reservedSetIds(db), setId])])
}

/** At the rollover: the reserved sets become the new year's. */
export function releaseReservedSets(db: LockerDb, ctx: OperatorContext, newYearId: string): number {
  const ids = reservedSetIds(db)
  for (const id of ids)
    db.run(
      'UPDATE code_set SET school_year_id = $y, updated_at = $at, updated_by = $by WHERE id = $id',
      {
        $id: id,
        $y: newYearId,
        $at: ctx.now().toISOString(),
        $by: ctx.operator
      }
    )
  db.run('DELETE FROM settings WHERE key = $k', { $k: RESERVED_KEY })
  return ids.length
}
