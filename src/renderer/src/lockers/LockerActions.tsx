import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, DoorOpen, KeyRound, Lock, Mail, MoveRight, UserMinus } from 'lucide-react'
import type { StudentView } from '@shared/students'
import { Button } from '@renderer/components/Button'
import { Checkbox } from '@renderer/components/Choice'
import { CodeBoxes, CodeReveal } from '@renderer/components/CodeReveal'
import { Field, Select, TextInput } from '@renderer/components/Field'
import { Modal } from '@renderer/components/Modal'
import { QuickFind } from '@renderer/components/QuickFind'
import { WhyNot } from '@renderer/components/WhyNot'
import { useCodeGate } from '@renderer/components/PinGate'
import {
  useAction,
  useCanEdit,
  useChangesLockedReason,
  useLockedReason,
  useNotify,
  useTerms
} from '@renderer/lib/appContext'
import { plural } from '@renderer/lib/format'
import {
  DEFAULT_LOCK,
  LOCK_TYPE_INFO,
  LOCK_TYPES,
  type LockDefaults,
  type LockType,
  type OldLockOutcome
} from '@shared/locks'
import { CodeShapeFields } from '@renderer/settings/LocksForm'
import { call, useRpc } from '@renderer/lib/rpc'

export type LockerIntent = 'assign' | 'leave' | 'recode' | 'move' | 'swap' | 'moveOrSwap' | null

/** Shows the code a student was just given; the code is already recorded as shown. */
export function IssuedDialog({
  title,
  code,
  lockerNumber,
  onClose
}: {
  title: string
  code: string | null
  lockerNumber: string
  onClose: () => void
}): React.JSX.Element {
  const terms = useTerms()
  const { data: allLockers } = useRpc('lockers.list', {})
  // The PIN sentence points at Show code, which only a locker with a code has.
  // While the list loads, or if the locker is not found, keep the sentence.
  const matches = allLockers?.filter((l) => l.number === lockerNumber) ?? []
  const lockTakesCode =
    matches.length === 0 ||
    matches.some((l) => l.lockType !== null && LOCK_TYPE_INFO[l.lockType].hasCode)
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={`${terms.locker.one} ${lockerNumber}.`}
      testId="issued-dialog"
    >
      {code ? (
        <>
          <p className="text-sm text-ink-muted">
            The code for the student to set. Their letter has it too: use Save their letter as PDF
            in their panel, or Letters, New lockers and codes since the last letters.
          </p>
          <div className="mt-3">
            <CodeBoxes code={code} />
          </div>
        </>
      ) : (
        <p className="text-sm text-ink-muted">
          No code to show here. Keyed locks and lockers without a lock have none.
          {lockTakesCode && ' If your school protects codes with a PIN, use Show code.'}
        </p>
      )}
      <div className="mt-6 flex justify-end">
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  )
}

/**
 * A fixed-code padlock's code comes with it (SPEC.md 4.5), so a new code means a new
 * padlock: staff type in its code and serial. Typing a code in is not recorded as
 * showing it, but the school's PIN still applies.
 */
export function RecordPadlockDialog({
  lockerId,
  lockerNumber,
  lockId,
  lockSerial,
  replacing,
  onClose
}: {
  lockerId: string
  lockerNumber: string
  lockId: string
  /** The serial on record now. */
  lockSerial: string | null
  /** True when the locker already has a padlock with a code recorded. */
  replacing: boolean
  onClose: () => void
}): React.JSX.Element {
  const terms = useTerms()
  const act = useAction()
  const notify = useNotify()
  const gate = useCodeGate()
  const [code, setCode] = useState('')
  const [serial, setSerial] = useState('')
  // As it was when the dialog opened: the change is refused if that lock has since gone.
  const [shown] = useState({ lockId, serial: lockSerial })
  const locker = terms.locker.one.toLowerCase()
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        replacing
          ? `Record the new padlock for ${locker} ${lockerNumber}`
          : `Record the padlock’s code for ${locker} ${lockerNumber}`
      }
      description={
        replacing
          ? 'This padlock’s code cannot change. Put a different padlock on, then type its code and serial here. The old code stays in the history.'
          : 'This padlock’s code comes with it. Type the code and serial from its tag or box.'
      }
      testId="record-padlock"
    >
      <div className="grid gap-4">
        <Field label="Code" hint="The numbers on the padlock’s tag." htmlFor="padlock-code">
          <TextInput
            id="padlock-code"
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            value={code}
            maxLength={20}
            onChange={(e) => setCode(e.target.value)}
          />
        </Field>
        <Field
          label="Serial (optional)"
          hint={
            shown.serial
              ? `On record now: ${shown.serial}. Leaving this blank removes it.`
              : undefined
          }
          htmlFor="padlock-serial"
        >
          <TextInput
            id="padlock-serial"
            autoComplete="off"
            value={serial}
            maxLength={60}
            onChange={(e) => setSerial(e.target.value)}
          />
        </Field>
      </div>
      <WhyNot id="padlock-why-not" className="mt-4 text-right">
        {code.trim().length === 0 && 'Type the code first.'}
      </WhyNot>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={code.trim().length === 0}
          aria-describedby={code.trim().length === 0 ? 'padlock-why-not' : undefined}
          data-testid="confirm-record-padlock"
          onClick={() =>
            void act(async () => {
              if (!(await gate())) return
              await call('codes.setFixed', {
                lockerId,
                lockId: shown.lockId,
                code,
                serial: serial.trim() || null
              })
              onClose()
              notify(`New padlock recorded for ${locker} ${lockerNumber}.`)
            })
          }
        >
          {replacing ? 'Record the new padlock' : 'Record the code'}
        </Button>
      </div>
    </Modal>
  )
}

const OLD_LOCK_CHOICES: Record<OldLockOutcome, string> = {
  lost: 'It is lost',
  broken: 'It was cut off or is broken',
  retired: 'It was swapped for another lock'
}

/** A lost, cut or swapped lock on one locker: what became of the old one, and the new one. */
export function ReplaceLockDialog({
  lockerId,
  lockerNumber,
  lockId,
  lockType,
  held,
  onClose
}: {
  lockerId: string
  lockerNumber: string
  lockId: string
  /** The kind of lock on the locker now. */
  lockType: LockType
  /** True when a student holds the locker, so a new code is issued for them. */
  held: boolean
  onClose: () => void
}): React.JSX.Element {
  const terms = useTerms()
  const act = useAction()
  const notify = useNotify()
  const gate = useCodeGate()
  const { data: usual } = useRpc('locks.defaults.get', {})
  // As it was when the dialog opened: the change is refused if that lock has since gone.
  const [shownLockId] = useState(lockId)
  const [old, setOld] = useState<OldLockOutcome | ''>('')
  const [chosen, setChosen] = useState<LockDefaults | null>(null)
  const [code, setCode] = useState('')
  const [serial, setSerial] = useState('')
  const [issued, setIssued] = useState<{ code: string | null } | null>(null)
  const locker = terms.locker.one.toLowerCase()
  const shape = usual ?? DEFAULT_LOCK
  const lock = chosen ?? {
    type: lockType,
    dials: shape.dials,
    positionsPerDial: shape.positionsPerDial
  }
  const info = LOCK_TYPE_INFO[lock.type]
  const fixed = info.hasCode && !info.codeSettable
  if (issued)
    return (
      <IssuedDialog
        title="Lock replaced: new code issued"
        code={issued.code}
        lockerNumber={lockerNumber}
        onClose={onClose}
      />
    )
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Replace the lock on ${locker} ${lockerNumber}`}
      description="For a lock that is lost, cut off or swapped. The old lock and its code stay in the history."
      testId="replace-lock"
    >
      <div className="grid gap-4">
        <Field label="What happened to the old lock?" htmlFor="replace-old">
          <Select
            id="replace-old"
            autoFocus
            value={old}
            onChange={(e) => setOld(e.target.value as OldLockOutcome | '')}
          >
            <option value="">Choose…</option>
            {Object.entries(OLD_LOCK_CHOICES).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Kind of new lock" hint={info.description} htmlFor="replace-type">
          <Select
            id="replace-type"
            value={lock.type}
            onChange={(e) => setChosen({ ...lock, type: e.target.value as LockType })}
          >
            {LOCK_TYPES.filter((t) => t !== 'none').map((t) => (
              <option key={t} value={t}>
                {LOCK_TYPE_INFO[t].name}
              </option>
            ))}
          </Select>
        </Field>
        {info.hasCode && (
          <div className="grid gap-4 md:grid-cols-2">
            <CodeShapeFields value={lock} onChange={setChosen} idPrefix="replace" />
          </div>
        )}
        {fixed && (
          <Field
            label="Code (optional)"
            hint="The numbers on the padlock’s tag. You can record it later."
            htmlFor="replace-code"
          >
            <TextInput
              id="replace-code"
              autoComplete="off"
              inputMode="numeric"
              value={code}
              maxLength={20}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
        )}
        <Field label="Serial (optional)" htmlFor="replace-serial">
          <TextInput
            id="replace-serial"
            autoComplete="off"
            value={serial}
            maxLength={60}
            onChange={(e) => setSerial(e.target.value)}
          />
        </Field>
      </div>
      {info.codeSettable && (
        <p className="mt-4 text-sm text-ink-muted">
          Set the new lock to 0 0 0 0 before you put it on.{' '}
          {held
            ? 'The app then issues a new code for the student to set.'
            : `It gets a code when someone is given the ${locker}.`}
        </p>
      )}
      {info.keyed && (
        <p className="mt-4 text-sm text-ink-muted">
          The new lock starts with no key number and no keys out. Add them in the {locker}
          ’s panel on the {terms.locker.many} screen.
        </p>
      )}
      <WhyNot id="replace-why-not" className="mt-4 text-right">
        {old === '' && 'Choose what happened to the old lock first.'}
      </WhyNot>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={old === ''}
          aria-describedby={old === '' ? 'replace-why-not' : undefined}
          data-testid="confirm-replace-lock"
          onClick={() =>
            void act(async () => {
              if (old === '') return
              // A code typed for a fixed padlock, then a different kind chosen, is dropped.
              const typed = fixed ? code.trim() || null : null
              if (typed && !(await gate())) return
              const r = await call('locks.replace', {
                lockerId,
                lockId: shownLockId,
                old,
                lock,
                code: typed,
                serial: serial.trim() || null
              })
              notify(`Lock replaced on ${locker} ${lockerNumber}.`, { undo: true })
              if (r.issued) setIssued({ code: r.code })
              else onClose()
            })
          }
        >
          Replace the lock
        </Button>
      </div>
    </Modal>
  )
}

/** Chooses a free locker: the suggested one first, then any other. */
function LockerChooser({
  studentId,
  value,
  onChange
}: {
  studentId: string
  value: string | null
  onChange: (id: string) => void
}): React.JSX.Element {
  const terms = useTerms()
  const { data: suggestion } = useRpc('locker.suggest', { studentId })
  const { data: lockers } = useRpc('lockers.list', {})
  const free = useMemo(
    () => (lockers ?? []).filter((l) => l.status === 'in_service' && l.holders.length < l.capacity),
    [lockers]
  )
  const current = value ?? suggestion?.lockerId ?? ''
  const suggestedId = suggestion?.lockerId ?? null
  useEffect(() => {
    if (value === null && suggestedId) onChange(suggestedId)
  }, [value, suggestedId, onChange])
  return (
    <Field
      label={`${terms.locker.one}`}
      hint={
        suggestion
          ? `Suggested: ${suggestion.number}, the first spare in their ${terms.area.one.toLowerCase()}.`
          : 'No spare in their area: choose any.'
      }
      htmlFor="choose-locker"
    >
      <Select id="choose-locker" value={current} onChange={(e) => onChange(e.target.value)}>
        {free.length === 0 && <option value="">No spare {terms.locker.many.toLowerCase()}</option>}
        {free.map((l) => (
          <option key={l.id} value={l.id}>
            {l.number}
            {l.accessible ? ' (accessible)' : ''}
            {l.id === suggestion?.lockerId ? ' (suggested)' : ''}
          </option>
        ))}
      </Select>
    </Field>
  )
}

/** Why a locker cannot be given yet, under the dialog's choice. */
function ChooserWhyNot({ lockerId }: { lockerId: string | null }): React.JSX.Element | null {
  const terms = useTerms()
  return (
    <WhyNot id="chooser-why-not" className="mt-4 text-right">
      {!lockerId && `Choose a spare ${terms.locker.one.toLowerCase()} first.`}
    </WhyNot>
  )
}

/** Everything that can happen to a student's locker, in one card (SPEC.md 4.4 and 4.5). */
export function StudentLockerCard({
  s,
  intent,
  onIntentDone
}: {
  s: StudentView
  intent: LockerIntent
  onIntentDone: () => void
}): React.JSX.Element {
  const terms = useTerms()
  const canEdit = useCanEdit()
  // The panel this card sits in shows the line the buttons point at.
  const whyId = canEdit ? undefined : 'student-locked'
  const act = useAction()
  const notify = useNotify()
  const { data: allLockers } = useRpc('lockers.list', {})
  // Show code only where the lock can hold a code (not keyed, no lock, or a lock-free locker).
  const lockerRow = allLockers?.find((l) => l.id === s.locker?.id)
  const lockType = lockerRow?.lockType ?? null
  const lockHasCode = lockType !== null && LOCK_TYPE_INFO[lockType].hasCode
  // A fixed-code padlock cannot be given a new code: New code records a new padlock.
  const fixedPadlock = lockHasCode && !LOCK_TYPE_INFO[lockType!].codeSettable
  const [dialog, setDialog] = useState<LockerIntent>(intent)
  const [replacingLock, setReplacingLock] = useState(false)
  const [lockerId, setLockerId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [swapWith, setSwapWith] = useState<{ id: string; name: string; number: string } | null>(
    null
  )
  const [issued, setIssued] = useState<{
    title: string
    code: string | null
    number: string
  } | null>(null)
  const close = (): void => {
    setDialog(null)
    setLockerId(null)
    setReason('')
    setSwapWith(null)
    onIntentDone()
  }

  return (
    <div className="mt-5 rounded-2xl border border-line p-4" data-testid="student-locker">
      {s.locker ? (
        <>
          <div className="flex items-center gap-3">
            <DoorOpen size={20} className="text-brand" aria-hidden />
            <span className="flex-1">
              <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
                {terms.locker.one}
              </span>
              <span className="stencil text-3xl leading-none">{s.locker.number}</span>
            </span>
          </div>
          {lockHasCode && (
            <div className="mt-3">
              <CodeReveal lockerId={s.locker.id} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('move')}
            >
              <MoveRight size={15} aria-hidden /> Move…
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('swap')}
            >
              <ArrowLeftRight size={15} aria-hidden /> Swap…
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('recode')}
            >
              <KeyRound size={15} aria-hidden /> New code…
            </Button>
            {lockType !== null && lockType !== 'none' && (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit}
                aria-describedby={whyId}
                data-testid="replace-lock-open"
                onClick={() => setReplacingLock(true)}
              >
                <Lock size={15} aria-hidden /> Replace this lock…
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('leave')}
            >
              <UserMinus size={15} aria-hidden /> Has left…
            </Button>
          </div>
          <StudentLetter s={s} />
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex-1 text-sm text-ink-muted">
            No {terms.locker.one.toLowerCase()}
            {s.excludedReason ? ` (never gets one: ${s.excludedReason})` : ''}.
          </span>
          {s.active && (
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('assign')}
              data-testid="give-locker"
            >
              Give a {terms.locker.one.toLowerCase()}…
            </Button>
          )}
          {/* A possible leaver has the same choice further down, beside Still enrolled. */}
          {s.active && !s.notInImportSince && (
            <Button
              size="sm"
              variant="ghost"
              disabled={!canEdit}
              aria-describedby={whyId}
              onClick={() => setDialog('leave')}
              data-testid="left-no-locker"
            >
              <UserMinus size={15} aria-hidden /> Has left…
            </Button>
          )}
        </div>
      )}

      {dialog === 'assign' && !s.locker && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`Give ${s.displayName} a ${terms.locker.one.toLowerCase()}`}
          description="They get the locker and a code for its lock."
        >
          <LockerChooser studentId={s.id} value={lockerId} onChange={setLockerId} />
          <ChooserWhyNot lockerId={lockerId} />
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={!lockerId}
              aria-describedby={lockerId ? undefined : 'chooser-why-not'}
              data-testid="confirm-assign"
              onClick={() =>
                void act(async () => {
                  const r = await call('student.assign', { studentId: s.id, lockerId: lockerId! })
                  close()
                  setIssued({
                    title: `${s.displayName} has ${terms.locker.one.toLowerCase()} ${r.lockerNumber}`,
                    code: r.code,
                    number: r.lockerNumber
                  })
                })
              }
            >
              Give this {terms.locker.one.toLowerCase()}
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'move' && s.locker && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`Move ${s.displayName}`}
          description={`From ${terms.locker.one.toLowerCase()} ${s.locker.number}. The old ${terms.locker.one.toLowerCase()}'s code must change, because ${s.displayName.split(' ')[0]} knows it; it goes on the reset list.`}
        >
          <div className="grid gap-4">
            <LockerChooser studentId={s.id} value={lockerId} onChange={setLockerId} />
            <Field label="Why? (optional)" htmlFor="move-why">
              <TextInput
                id="move-why"
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
          <ChooserWhyNot lockerId={lockerId} />
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={!lockerId}
              aria-describedby={lockerId ? undefined : 'chooser-why-not'}
              onClick={() =>
                void act(async () => {
                  const r = await call('student.move', {
                    studentId: s.id,
                    lockerId: lockerId!,
                    ...(reason ? { reason } : {})
                  })
                  close()
                  setIssued({
                    title: `${s.displayName} moved to ${terms.locker.one.toLowerCase()} ${r.lockerNumber}`,
                    code: r.code,
                    number: r.lockerNumber
                  })
                })
              }
            >
              Move
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'moveOrSwap' && s.locker && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`Move or swap ${s.displayName}?`}
          description={`Now in ${terms.locker.one.toLowerCase()} ${s.locker.number}.`}
        >
          <div className="grid gap-3">
            <Button size="lg" onClick={() => setDialog('move')}>
              <MoveRight size={18} aria-hidden /> Move to a spare {terms.locker.one.toLowerCase()}
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setDialog('swap')}>
              <ArrowLeftRight size={18} aria-hidden /> Swap with another student
            </Button>
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'swap' && s.locker && !swapWith && (
        <QuickFind
          open
          title={`Swap ${s.displayName} with…`}
          onClose={close}
          onPick={(r) =>
            void act(async () => {
              if (!r.studentId || r.studentId === s.id)
                throw new Error('Choose another student who has a locker.')
              const other = await call('student.get', { id: r.studentId })
              if (!other || !other.locker)
                throw new Error('Choose another student who has a locker.')
              setSwapWith({ id: other.id, name: other.displayName, number: other.locker.number })
            })
          }
        />
      )}
      {dialog === 'swap' && s.locker && swapWith && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`Swap ${s.displayName} and ${swapWith.name}?`}
          description="Nothing changes until you choose Swap them."
          testId="swap-summary"
        >
          <ul className="grid gap-1 text-sm">
            <li>
              {s.displayName} goes to {terms.locker.one.toLowerCase()} {swapWith.number}
            </li>
            <li>
              {swapWith.name} goes to {terms.locker.one.toLowerCase()} {s.locker.number}
            </li>
          </ul>
          <p className="mt-3 text-sm text-ink-muted">
            Both codes change, because each knows the other&apos;s, and both locks go on the reset
            list.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={() =>
                void act(async () => {
                  await call('student.swap', { studentId: s.id, otherStudentId: swapWith.id })
                  const mine = s.locker!.number
                  close()
                  notify(
                    `Swapped ${s.displayName} (${swapWith.number}) and ${swapWith.name} (${mine}).`
                  )
                })
              }
            >
              Swap them
            </Button>
          </div>
        </Modal>
      )}
      {replacingLock && s.locker && lockType !== null && lockerRow?.lockId && (
        <ReplaceLockDialog
          lockerId={s.locker.id}
          lockerNumber={s.locker.number}
          lockId={lockerRow.lockId}
          lockType={lockType}
          held
          onClose={() => setReplacingLock(false)}
        />
      )}
      {dialog === 'recode' && s.locker && fixedPadlock && lockerRow?.lockId && (
        <RecordPadlockDialog
          lockerId={s.locker.id}
          lockerNumber={s.locker.number}
          lockId={lockerRow.lockId}
          lockSerial={lockerRow.lockSerial}
          replacing={lockerRow.codeStatus !== 'reset_no_code'}
          onClose={close}
        />
      )}
      {dialog === 'recode' && s.locker && !fixedPadlock && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`New code for ${terms.locker.one.toLowerCase()} ${s.locker.number}`}
          description="When someone else may know the code. For a forgotten code, use Show code instead."
        >
          <Field label="Why?" htmlFor="recode-why">
            <TextInput
              id="recode-why"
              autoFocus
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example, a friend saw the code"
            />
          </Field>
          <WhyNot id="recode-why-not" className="mt-4 text-right">
            {reason.trim().length < 3 && 'Type why first (at least 3 letters).'}
          </WhyNot>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={reason.trim().length < 3}
              aria-describedby={reason.trim().length < 3 ? 'recode-why-not' : undefined}
              onClick={() =>
                void act(async () => {
                  const r = await call('codes.recode', { lockerId: s.locker!.id, reason })
                  const number = s.locker!.number
                  close()
                  setIssued({
                    title: 'New code issued: reset the lock first',
                    code: r.code,
                    number
                  })
                })
              }
            >
              Issue a new code
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'leave' && s.locker && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`${s.displayName} has left`}
          description={`${terms.locker.one} ${s.locker.number} becomes a spare. Its code must change before anyone else uses it, so it goes on the reset list.`}
        >
          <Field label="Note (optional)" htmlFor="leave-why">
            <TextInput
              id="leave-why"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="confirm-left"
              onClick={() =>
                void act(
                  async () => (
                    await call('student.release', {
                      studentId: s.id,
                      left: true,
                      ...(reason ? { reason } : {})
                    }),
                    close(),
                    notify(
                      `${s.displayName} has left. ${terms.locker.one} ${s.locker!.number} is spare and on the reset list.`
                    )
                  )
                )
              }
            >
              Confirm they have left
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'leave' && !s.locker && s.active && (
        <Modal
          open
          onOpenChange={(o) => !o && close()}
          title={`${s.displayName} has left`}
          description={`They hold no ${terms.locker.one.toLowerCase()}, so nothing else changes. Their record stays in the file, under Left.`}
        >
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="confirm-left"
              onClick={() =>
                void act(async () => {
                  await call('student.confirmLeft', { id: s.id })
                  close()
                  notify(`${s.displayName} has left.`, { undo: true })
                })
              }
            >
              Confirm they have left
            </Button>
          </div>
        </Modal>
      )}
      {issued && (
        <IssuedDialog
          title={issued.title}
          code={issued.code}
          lockerNumber={issued.number}
          onClose={() => setIssued(null)}
        />
      )}
    </div>
  )
}

export function ResetList({
  collapsed = false,
  onPrint
}: {
  /** Show only the count until opened (the Lockers screen). */
  collapsed?: boolean
  /** Open the Locks to reset report, to print the list. */
  onPrint?: () => void
}): React.JSX.Element | null {
  const terms = useTerms()
  const canEdit = useCanEdit()
  const locked = useChangesLockedReason()
  const act = useAction()
  const notify = useNotify()
  const gate = useCodeGate()
  const { data: tasks } = useRpc('codes.resetTasks', {})
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(false)
  const [issued, setIssued] = useState<{ code: string | null; number: string } | null>(null)
  // The code just issued stays on screen until dismissed, even when issuing it
  // emptied the list.
  const issuedDialog = issued && (
    <IssuedDialog
      title="Code issued"
      code={issued.code}
      lockerNumber={issued.number}
      onClose={() => setIssued(null)}
    />
  )
  if (!tasks || tasks.length === 0) return issuedDialog
  // A held lock on 0 0 0 0 needs a code, not a reset, so it has no tick box.
  const resettable = tasks.filter((t) => t.status !== 'reset_no_code')
  // A lock that was reset elsewhere is no longer on the list, so it cannot stay ticked.
  const chosen = tasks.filter((t) => ticked.has(t.lockId)).map((t) => t.lockId)
  const toggle = (lockId: string, on: boolean): void =>
    setTicked((prev) => {
      const next = new Set(prev)
      if (on) next.add(lockId)
      else next.delete(lockId)
      return next
    })
  if (collapsed && !shown) {
    return (
      <section
        className="card flex flex-wrap items-center gap-3 p-4 animate-rise"
        aria-labelledby="reset-heading"
        data-testid="reset-list"
      >
        <h2 id="reset-heading" className="flex-1 text-base font-semibold">
          {plural(tasks.length, 'lock')} to reset
        </h2>
        <Button size="sm" variant="secondary" onClick={() => setShown(true)}>
          Show
        </Button>
      </section>
    )
  }
  return (
    <section
      className="card p-6 animate-rise"
      aria-labelledby="reset-heading"
      data-testid="reset-list"
    >
      <h2 id="reset-heading" className="text-xl font-semibold">
        Locks to reset ({tasks.length})
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Reset each lock to 0 0 0 0 with the master key, then tick it off. Letters for these wait
        until the lock is reset. A held lock already on 0 0 0 0 needs no reset: click Issue a code,
        then print the student's letter.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setTicked(new Set(resettable.map((t) => t.lockId)))}
        >
          Tick all
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setTicked(new Set())}>
          Untick all
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={!canEdit || chosen.length === 0}
          aria-describedby={!canEdit || chosen.length === 0 ? 'reset-why-not' : undefined}
          onClick={() =>
            void act(async () => {
              const n = await call('codes.resetDoneMany', { lockIds: chosen })
              setTicked(new Set())
              notify(`${plural(n, 'lock')} marked as reset.`)
            })
          }
        >
          {chosen.length === 0 ? 'Mark as reset' : `Mark ${chosen.length} as reset`}
        </Button>
        {onPrint && (
          <Button size="sm" variant="ghost" onClick={onPrint}>
            Print this list
          </Button>
        )}
      </div>
      <WhyNot id="reset-why-not" className="mt-2">
        {!canEdit ? locked : chosen.length === 0 && 'Tick the locks you have reset to mark them.'}
      </WhyNot>
      <ul className="mt-4 divide-y divide-line">
        {tasks.map((t) => (
          <li key={t.lockId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
            {t.status === 'reset_no_code' ? (
              <span className="size-6" aria-hidden />
            ) : (
              <Checkbox
                className="size-6"
                aria-label={`${terms.locker.one} ${t.lockerNumber ?? 'spare'} is reset`}
                checked={ticked.has(t.lockId)}
                onChange={(e) => toggle(t.lockId, e.target.checked)}
              />
            )}
            <span className="w-16 font-display text-2xl leading-none font-bold">
              {t.lockerNumber ?? '?'}
            </span>
            <span className="flex-1">
              {t.holder ?? `Spare ${terms.locker.one.toLowerCase()}`}
              <span className="block text-ink-muted">
                {t.status === 'awaiting_physical_reset'
                  ? 'New code issued; reset the lock so the student can set it.'
                  : t.status === 'reset_no_code'
                    ? 'On 0 0 0 0 with no code yet. Issue a code, then print their letter.'
                    : 'Old holder knows the code; reset it before reuse.'}
              </span>
            </span>
            {t.status === 'reset_no_code' && t.lockerId ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit}
                aria-describedby={canEdit ? undefined : 'reset-why-not'}
                data-testid="issue-code"
                onClick={() =>
                  void act(async () => {
                    if (!(await gate())) return
                    const r = await call('codes.issue', { lockerId: t.lockerId! })
                    setIssued({ code: r.code, number: t.lockerNumber ?? '' })
                  })
                }
              >
                Issue a code
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={!canEdit}
                aria-describedby={canEdit ? undefined : 'reset-why-not'}
                onClick={() =>
                  void act(async () => {
                    await call('codes.resetDone', { lockId: t.lockId })
                    notify(`${terms.locker.one} ${t.lockerNumber ?? ''} marked as reset.`)
                  })
                }
              >
                Reset done
              </Button>
            )}
          </li>
        ))}
      </ul>
      {issuedDialog}
    </section>
  )
}

/**
 * One student's letter, and the language it is written in (SPEC.md 4.8 and 5.2).
 * Letters carry codes, and every printed code is recorded, so this needs editing.
 */
function StudentLetter({ s }: { s: StudentView }): React.JSX.Element {
  const canEdit = useCanEdit()
  const act = useAction()
  const gate = useCodeGate()
  const lockedReason = useLockedReason()
  const { data: template } = useRpc('letters.template.get', {})
  const [saved, setSaved] = useState<string | null>(null)
  const languages = template?.languages ?? []
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <Button
        size="sm"
        variant="secondary"
        disabled={!canEdit}
        data-testid="student-letter"
        onClick={() =>
          void act(async () => {
            if (!(await gate())) return
            const r = await window.api.lettersPdf({
              selection: { mode: 'student', studentId: s.id },
              language: { kind: 'each' }
            })
            if (r.ok) setSaved(r.path ?? null)
            else if (!r.cancelled) throw new Error(r.message)
          })
        }
      >
        <Mail size={15} aria-hidden /> Save their letter as PDF…
      </Button>
      {!canEdit && (
        <p className="basis-full text-xs text-ink-muted" data-testid="letters-locked-reason">
          {lockedReason}
        </p>
      )}
      {languages.length > 1 && (
        <Select
          aria-label="Letter language"
          className="w-auto"
          disabled={!canEdit}
          value={s.language ?? ''}
          onChange={(e) =>
            void act(() =>
              call('students.setLanguage', { studentId: s.id, code: e.target.value || null })
            )
          }
        >
          <option value="">Letter in {languages[0]!.name}</option>
          {languages.slice(1).map((l) => (
            <option key={l.code} value={l.code}>
              Letter in {l.name}
            </option>
          ))}
        </Select>
      )}
      {saved && (
        <Button size="sm" variant="ghost" onClick={() => void window.api.openPdf(saved)}>
          Open it
        </Button>
      )}
    </div>
  )
}
