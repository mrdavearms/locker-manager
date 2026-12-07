import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Automatic update checks fail quietly (SPEC.md 9.4: school proxies fail often), so a
// school whose network blocks GitHub would never learn it is stuck on an old version.
// This keeps when an update last reached this computer (`since`) and when checks
// started failing after that (`failingSince`, with a count). Once checks have failed for
// STALE_AFTER_DAYS in a row, and at least STALE_AFTER_FAILURES times, the window says so.
// Counting failures, not days since the last good check, keeps a laptop left shut over
// the summer holidays from warning on its first start back, even if the last check
// before the break also failed. Electron-free, so the unit tests run it.

const FILE = 'update-check.json'
export const STALE_AFTER_DAYS = 30
export const STALE_AFTER_FAILURES = 5

export interface CheckRecord {
  /** When an update check last reached this computer (or this copy first started). */
  since: string
  /** When checks started failing after `since`; absent while checks succeed. */
  failingSince?: string
  /** How many checks have failed since `failingSince`. */
  failures?: number
}

function write(userData: string, record: CheckRecord): void {
  try {
    writeFileSync(join(userData, FILE), JSON.stringify(record))
  } catch {
    // Losing the record only means the note may show a little early or late.
  }
}

/** A stored date, or undefined when it is missing or not a date. A future date is now. */
function readDate(value: unknown, now: Date): string | undefined {
  if (typeof value !== 'string') return undefined
  const time = Date.parse(value)
  if (Number.isNaN(time)) return undefined
  // A clock that ran ahead and was put back must not hold the note back.
  return time > now.getTime() ? now.toISOString() : value
}

/**
 * The record kept in userData. A copy with no record (first start, or a damaged file)
 * starts counting from now. Never throws.
 */
export function readCheckRecord(userData: string, now: Date): CheckRecord {
  try {
    const raw = JSON.parse(readFileSync(join(userData, FILE), 'utf8')) as Record<string, unknown>
    const since = readDate(raw.since, now)
    if (since !== undefined) {
      const failingSince = readDate(raw.failingSince, now)
      if (failingSince === undefined) return { since }
      const failures =
        typeof raw.failures === 'number' && Number.isSafeInteger(raw.failures) && raw.failures > 0
          ? raw.failures
          : 1
      return { since, failingSince, failures }
    }
  } catch {
    // No record yet, or a damaged one.
  }
  const fresh = { since: now.toISOString() }
  write(userData, fresh)
  return fresh
}

/** An update reached this computer (or the feed said there is none). Never throws. */
export function noteCheckOk(userData: string, now: Date): CheckRecord {
  const record = { since: now.toISOString() }
  write(userData, record)
  return record
}

/** A check failed. Keeps the first failure's date and counts the failures. Never throws. */
export function noteCheckFailed(userData: string, record: CheckRecord, now: Date): CheckRecord {
  const next: CheckRecord = {
    since: record.since,
    failingSince: record.failingSince ?? now.toISOString(),
    failures: record.failingSince !== undefined ? (record.failures ?? 1) + 1 : 1
  }
  write(userData, next)
  return next
}

/** True when checks have failed for STALE_AFTER_DAYS or more in a row, often enough to trust. */
export function checksStale(record: CheckRecord, now: Date): boolean {
  if (record.failingSince === undefined) return false
  if ((record.failures ?? 1) < STALE_AFTER_FAILURES) return false
  return now.getTime() - Date.parse(record.failingSince) >= STALE_AFTER_DAYS * 24 * 60 * 60 * 1000
}
