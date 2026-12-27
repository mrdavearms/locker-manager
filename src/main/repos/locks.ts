import { LOCK_TYPE_INFO, type LockDefaults, type OldLockOutcome } from '@shared/locks'
import { secureSource, type IntSource } from '../codes/random'
import { newId, stamp, type OperatorContext } from '../db/context'
import type { LockerDb } from '../db/db'
import { issueCode, lockForLocker, retireLock, setFixedCode } from './codes'
import { initialCodeStatus } from './locations'

/**
 * A lost, cut or swapped lock on one locker (SPEC.md 3.4). The new lock is a new row; the
 * old row keeps its locker and is marked lost, broken or retired, so its code stays in
 * the history. Returns the code issued to whoever holds the locker, if there is one.
 */
export function replaceLock(
  db: LockerDb,
  ctx: OperatorContext,
  lockerId: string,
  input: {
    old: OldLockOutcome
    lock: LockDefaults
    code: string | null
    serial: string | null
  },
  source: IntSource = secureSource
): { code: string | null } {
  const old = lockForLocker(db, lockerId)
  if (!old || old.type === 'none') throw new Error('This locker has no lock to replace.')
  const { type } = input.lock
  const info = LOCK_TYPE_INFO[type]
  if (input.code !== null && (!info.hasCode || info.codeSettable))
    throw new Error('Only a fixed-code padlock has its code typed in.')
  return db.transaction(() => {
    const id = newId()
    const s = stamp(ctx)
    db.run(
      `INSERT INTO lock (id, type, serial_number, manufacturer, model, dials, positions_per_dial, locker_id, code_status, created_at, updated_at, updated_by)
       VALUES ($id, $type, $serial, $m, $model, $d, $p, $l, $cs, $at, $at, $by)`,
      {
        $id: id,
        $type: type,
        $serial: input.serial?.trim() || null,
        $m: input.lock.manufacturer?.trim() || null,
        $model: input.lock.model?.trim() || null,
        $d: info.hasCode ? input.lock.dials : null,
        $p: info.hasCode ? input.lock.positionsPerDial : null,
        $l: lockerId,
        $cs: initialCodeStatus(type),
        $at: s.created_at,
        $by: s.updated_by
      }
    )
    let code: string | null = null
    if (input.code !== null) setFixedCode(db, ctx, id, input.code, input.serial)
    else if (info.codeSettable && holds(db, lockerId))
      // While the old lock still counts as in use, so the new code can never be the old one.
      code = issueCode(db, ctx, id, 'issued', source)
    retireLock(db, ctx, old.id, input.old)
    return { code }
  })
}

function holds(db: LockerDb, lockerId: string): boolean {
  return (
    db.get("SELECT 1 FROM assignment WHERE locker_id = $l AND status = 'current'", {
      $l: lockerId
    }) !== undefined
  )
}
