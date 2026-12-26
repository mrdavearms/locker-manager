import {
  rulesPreview,
  codeRules,
  setCodeRules,
  generateYearSet,
  reserveSetForNextYear,
  listCodeSets,
  resetTasks,
  markResetDone,
  markResetDoneMany,
  revealCode,
  issueCode,
  lockForLocker,
  setFixedCode,
  activeYearId
} from '../repos/codes'
import {
  assignStudent,
  commitDraft,
  draftAllocation,
  moveStudent,
  releaseStudent,
  savedPlan,
  savePlan,
  lockerFitsPlan,
  markStudentsLeft,
  suggestLocker,
  swapStudents
} from '../repos/assignments'
import { replaceLock } from '../repos/locks'
import { listHistory, MARKED_LEFT, quickSearch } from '../repos/history'
import { LOCK_TYPE_INFO } from '@shared/locks'
import type { LockerDb } from '../db/db'
import type { Handlers } from './registry'
import { assertCodesAllowed, shownCode } from '../privacy'

type Keys =
  | 'codes.rules.get'
  | 'codes.rules.set'
  | 'codes.rules.preview'
  | 'codes.sets.list'
  | 'codes.sets.generate'
  | 'codes.resetTasks'
  | 'codes.resetDone'
  | 'codes.resetDoneMany'
  | 'codes.reveal'
  | 'codes.recode'
  | 'codes.issue'
  | 'codes.setFixed'
  | 'locks.replace'
  | 'allocation.plan.get'
  | 'allocation.plan.set'
  | 'allocation.draft'
  | 'allocation.commit'
  | 'locker.suggest'
  | 'student.lockerFits'
  | 'student.assign'
  | 'student.release'
  | 'students.markLeft'
  | 'student.move'
  | 'student.swap'
  | 'history.list'
  | 'search.quick'

function lockerNumber(db: LockerDb, id: string): string {
  return (
    db.get<{ number: string }>('SELECT number FROM locker WHERE id = $id', { $id: id })?.number ??
    ''
  )
}

function requireLock(db: LockerDb, lockerId: string): string {
  const lock = lockForLocker(db, lockerId)
  if (!lock) throw new Error('This locker has no lock recorded.')
  return lock.id
}

/**
 * Refuses a change meant for a lock that is no longer the one on that locker: replaced
 * since the person was shown it, on this screen or in another version of the file.
 */
function requireShownLock(db: LockerDb, lockerId: string, lockId: string | undefined): void {
  if (lockId !== undefined && lockForLocker(db, lockerId)?.id !== lockId)
    throw new Error('That lock has already been replaced or removed, so nothing was changed.')
}

export const lockerHandlers: Pick<Handlers, Keys> = {
  'codes.rules.get': { kind: 'read', run: (db) => codeRules(db) },
  'codes.rules.set': {
    kind: 'write',
    audit: (p) => ({ action: 'codes.rules_set', entity: 'settings', after: p.rules }),
    run: (db, ctx, p) => {
      setCodeRules(db, ctx, p.rules)
      return codeRules(db)
    }
  },
  'codes.rules.preview': { kind: 'read', run: (db, p) => rulesPreview(db, p.rules) },
  'codes.sets.list': { kind: 'read', run: (db) => listCodeSets(db) },
  'codes.sets.generate': {
    kind: 'write',
    audit: (p, r) => ({
      action: 'codes.set_generated',
      entity: 'code_set',
      after: { name: p.name, seeded: p.seed !== null, codes: r.codes, spares: r.spares }
    }),
    run: (db, ctx, p) => {
      const r = generateYearSet(db, ctx, {
        name: p.name,
        schoolYearId: activeYearId(db),
        seed: p.seed
      })
      // Lockers already given out: this set is for next year, kept until the rollover.
      const out = db.get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM assignment WHERE status = 'current'"
      )?.n
      if (Number(out ?? 0) > 0) reserveSetForNextYear(db, ctx, r.set)
      return { codes: r.codes, spares: r.spares, validCount: r.validCount, overHalf: r.overHalf }
    }
  },
  'codes.resetTasks': { kind: 'read', run: (db) => resetTasks(db) },
  'codes.resetDone': {
    kind: 'write',
    audit: (p) => ({ action: 'lock.reset_done', entity: 'lock', entityId: p.lockId }),
    run: (db, ctx, p) => {
      markResetDone(db, ctx, p.lockId)
      return null
    }
  },
  'codes.resetDoneMany': {
    kind: 'write',
    audit: (_p, n) => ({ action: 'codes.reset_done_many', entity: 'lock', after: { locks: n } }),
    run: (db, ctx, p) => markResetDoneMany(db, ctx, p.lockIds)
  },
  'codes.reveal': {
    kind: 'write',
    // The code itself never goes in the history; code_reveal_log records the reveal.
    audit: (p) => ({ action: 'code.shown', entity: 'locker', entityId: p.lockerId }),
    run: (db, ctx, p) => {
      assertCodesAllowed(db)
      return { code: revealCode(db, ctx, p.lockerId, 'screen') }
    }
  },
  'codes.recode': {
    kind: 'write',
    audit: (p) => ({
      action: 'code.changed',
      entity: 'locker',
      entityId: p.lockerId,
      reason: p.reason
    }),
    run: (db, ctx, p) => ({
      code: shownCode(
        db,
        ctx,
        p.lockerId,
        issueCode(db, ctx, requireLock(db, p.lockerId), 'compromised')
      )
    })
  },
  'codes.issue': {
    kind: 'write',
    audit: (p) => ({ action: 'code.issued', entity: 'locker', entityId: p.lockerId }),
    run: (db, ctx, p) => {
      const lockId = requireLock(db, p.lockerId)
      const lock = lockForLocker(db, p.lockerId)
      if (lock && !LOCK_TYPE_INFO[lock.type].codeSettable)
        throw new Error('This padlock’s code comes with it, so the app cannot issue one.')
      // Only for a lock on 0 0 0 0; a lock someone may know needs New code instead.
      if (lock?.code_status !== 'reset_no_code')
        throw new Error('This lock already has a code. Use New code if someone else may know it.')
      return { code: shownCode(db, ctx, p.lockerId, issueCode(db, ctx, lockId, 'issued')) }
    }
  },
  'codes.setFixed': {
    kind: 'write',
    audit: (p) => ({
      action: 'code.fixed_recorded',
      entity: 'locker',
      entityId: p.lockerId,
      after: { serial: p.serial }
    }),
    run: (db, ctx, p) => {
      requireShownLock(db, p.lockerId, p.lockId)
      const lockId = requireLock(db, p.lockerId)
      const info = LOCK_TYPE_INFO[lockForLocker(db, p.lockerId)!.type]
      if (!info.hasCode || info.codeSettable)
        throw new Error('Only a fixed-code padlock has its code typed in. Use New code instead.')
      // Typing a code in shows nothing, so it is not a reveal; the PIN still applies
      // because it replaces the code staff will later show and print (Dave, 18 Oct 2026).
      assertCodesAllowed(db)
      setFixedCode(db, ctx, lockId, p.code, p.serial)
      return null
    }
  },
  'locks.replace': {
    kind: 'write',
    // Never the code: only what became of the old lock and what the new one is.
    audit: (p) => ({
      action: 'lock.replaced',
      entity: 'locker',
      entityId: p.lockerId,
      after: { oldLock: p.old, newLock: p.lock.type, serial: p.serial }
    }),
    run: (db, ctx, p) => {
      requireShownLock(db, p.lockerId, p.lockId)
      // As for codes.setFixed: typing a code in shows nothing, but the PIN still applies.
      if (p.code !== null) assertCodesAllowed(db)
      const { code } = replaceLock(db, ctx, p.lockerId, p)
      return { code: shownCode(db, ctx, p.lockerId, code), issued: code !== null }
    }
  },
  'allocation.plan.get': { kind: 'read', run: (db) => savedPlan(db) },
  'allocation.plan.set': {
    kind: 'write',
    audit: (p) => ({ action: 'allocation.plan_saved', entity: 'settings', after: p.plan }),
    run: (db, ctx, p) => {
      savePlan(db, ctx, p.plan)
      return savedPlan(db)
    }
  },
  'allocation.draft': { kind: 'read', run: (db, p) => draftAllocation(db, p.plan, p) },
  'allocation.commit': {
    kind: 'write',
    audit: (_p, r) => ({ action: 'allocation.committed', entity: 'assignment', after: r }),
    run: (db, ctx, p) => commitDraft(db, ctx, p.assignments, { issueCodes: p.issueCodes })
  },
  'locker.suggest': { kind: 'read', run: (db, p) => suggestLocker(db, p.studentId) },
  'student.lockerFits': { kind: 'read', run: (db, p) => lockerFitsPlan(db, p.studentId) },
  'student.assign': {
    kind: 'write',
    audit: (p) => ({
      action: 'student.assigned',
      entity: 'student',
      entityId: p.studentId,
      after: { lockerId: p.lockerId }
    }),
    run: (db, ctx, p) => ({
      code: shownCode(db, ctx, p.lockerId, assignStudent(db, ctx, p.studentId, p.lockerId).code),
      lockerNumber: lockerNumber(db, p.lockerId)
    })
  },
  'student.release': {
    kind: 'write',
    audit: (p) => ({
      action: p.left ? 'student.left' : 'student.released',
      entity: 'student',
      entityId: p.studentId,
      reason: p.reason ?? null
    }),
    run: (db, ctx, p) => {
      releaseStudent(db, ctx, p.studentId, { left: p.left })
      return null
    }
  },
  'students.markLeft': {
    kind: 'write',
    // One entry for all of them, so "before" says who they were (repos/history.ts reads it).
    audit: (_p, { students, ...counts }) => ({
      action: MARKED_LEFT,
      entity: 'student',
      before: { students: students ?? [] },
      after: counts
    }),
    run: (db, ctx, p) => {
      const students: string[] = []
      return { ...markStudentsLeft(db, ctx, p.students, (id) => students.push(id)), students }
    }
  },
  'student.move': {
    kind: 'write',
    audit: (p) => ({
      action: 'student.moved',
      entity: 'student',
      entityId: p.studentId,
      after: { lockerId: p.lockerId },
      reason: p.reason ?? null
    }),
    run: (db, ctx, p) => ({
      code: shownCode(db, ctx, p.lockerId, moveStudent(db, ctx, p.studentId, p.lockerId).code),
      lockerNumber: lockerNumber(db, p.lockerId)
    })
  },
  'student.swap': {
    kind: 'write',
    audit: (p) => ({
      action: 'students.swapped',
      entity: 'student',
      entityId: p.studentId,
      after: { with: p.otherStudentId },
      reason: p.reason ?? null
    }),
    run: (db, ctx, p) => {
      swapStudents(db, ctx, p.studentId, p.otherStudentId)
      return null
    }
  },
  'history.list': {
    kind: 'read',
    run: (db, p) =>
      listHistory(db, {
        limit: p.limit,
        ...(p.search ? { search: p.search } : {}),
        ...(p.before ? { before: p.before } : {})
      })
  },
  'search.quick': { kind: 'read', run: (db, p) => quickSearch(db, p.q) }
}
