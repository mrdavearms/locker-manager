import { memo, useCallback, useMemo, useState } from 'react'
import { Accessibility, Ban, Hash, KeyRound, Lock, Users, X } from 'lucide-react'
import type { LockerView } from '@shared/locations'
import { KeyPanel } from '@renderer/lockers/KeyPanel'
import { LOCK_TYPE_INFO } from '@shared/locks'
import { Button } from '@renderer/components/Button'
import { Field, TextInput } from '@renderer/components/Field'
import { Modal } from '@renderer/components/Modal'
import { WhyNot } from '@renderer/components/WhyNot'
import {
  useAction,
  useCanEdit,
  useChangesLockedReason,
  useLockedReason,
  useNotify,
  useTerms
} from '@renderer/lib/appContext'
import { call, useRpc } from '@renderer/lib/rpc'
import { CodeReveal } from '@renderer/components/CodeReveal'
import {
  RecordPadlockDialog,
  ReplaceLockDialog,
  ResetList,
  type LockerIntent
} from '@renderer/lockers/LockerActions'
import { cn } from '@renderer/lib/cn'
import { useEscapeToClose, usePanelFocus } from '@renderer/lib/detailPanel'
import { gridStep } from '@renderer/lib/roving'

const CODE_STATUS_TEXT: Record<string, string> = {
  not_applicable: 'No code (keyed or no lock)',
  set: 'Code set',
  reset_no_code: 'Lock on 0 0 0 0, no code issued yet',
  needs_new_code: 'Needs a new code',
  awaiting_physical_reset: 'New code issued; lock still to be reset'
}

function tone(l: LockerView): string {
  if (l.status === 'out_of_service') return 'bg-bad-soft border-bad/40 text-bad'
  if (l.status === 'reserved') return 'bg-warn-soft border-warn/40 text-warn'
  if (l.holders.length > 0) return 'bg-brand-soft border-brand/40 text-ink'
  return 'bg-surface border-line-strong text-ink-muted'
}

/** Memoised: choosing a locker redraws two tiles, not every tile in the school. */
const LockerTile = memo(function LockerTile({
  l,
  selected,
  tabbable,
  onSelect
}: {
  l: LockerView
  selected: boolean
  /** The one tile of its bank that Tab reaches. */
  tabbable: boolean
  onSelect: (id: string) => void
}): React.JSX.Element {
  const terms = useTerms()
  const holder = l.holders[0]
  return (
    <button
      onClick={() => onSelect(l.id)}
      style={{ gridRow: l.row ?? undefined, gridColumn: l.column ?? undefined }}
      // Never a code: this is read aloud.
      aria-label={`${terms.locker.one} ${l.number}${holder ? `, ${holder.name}` : ', spare'}${l.status !== 'in_service' ? `, ${l.status.replace(/_/g, ' ')}` : ''}${l.accessible ? ', accessible' : ''}`}
      aria-pressed={selected}
      tabIndex={tabbable ? 0 : -1}
      data-locker-id={l.id}
      className={cn(
        'relative flex h-[4.2rem] w-[4.6rem] flex-col items-center justify-center rounded-lg border text-center transition-transform hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)]',
        tone(l),
        selected && 'ring-3 ring-accent'
      )}
    >
      <span className="stencil text-xl leading-none">{l.number}</span>
      <span className="mt-0.5 max-w-full truncate px-1 text-[0.68rem] leading-tight">
        {holder
          ? holder.name.split(' ')[0]
          : l.status === 'in_service'
            ? 'spare'
            : l.status === 'reserved'
              ? 'reserved'
              : 'out'}
      </span>
      {l.accessible && (
        <Accessibility size={11} className="absolute right-1 top-1 opacity-70" aria-hidden />
      )}
      {l.status === 'out_of_service' && (
        <Ban size={11} className="absolute left-1 top-1" data-testid="out-marker" aria-hidden />
      )}
    </button>
  )
})

/** One bank of lockers: a single Tab stop, with the arrow keys moving inside it. */
function BankGrid({
  list,
  columns,
  labelledBy,
  selectedId,
  onSelect
}: {
  list: LockerView[]
  columns: number
  labelledBy: string
  selectedId: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  // The tile the keyboard was last on, so Tab comes back to it.
  const [current, setCurrent] = useState<string | null>(null)
  const stop = (
    list.find((l) => l.id === current) ??
    list.find((l) => l.id === selectedId) ??
    list[0]
  )?.id
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      data-bank
      className="grid w-max gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns}, 4.6rem)` }}
      onFocus={(e) => setCurrent((e.target as HTMLElement).dataset['lockerId'] ?? null)}
      onKeyDown={(e) => {
        const id = (e.target as HTMLElement).dataset['lockerId']
        const from = list.findIndex((l) => l.id === id)
        if (from < 0 || e.altKey || e.ctrlKey || e.metaKey) return
        const next = gridStep(e.key, list, from, columns)
        if (next === null) return
        e.preventDefault()
        e.currentTarget.querySelectorAll<HTMLElement>('[data-locker-id]')[next]?.focus()
      }}
    >
      {list.map((l) => (
        <LockerTile
          key={l.id}
          l={l}
          selected={l.id === selectedId}
          tabbable={l.id === stop}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

function LockerPanel({
  l,
  onClose,
  onOpenStudent
}: {
  l: LockerView
  onClose: () => void
  onOpenStudent: (studentId: string, intent: LockerIntent) => void
}): React.JSX.Element {
  const terms = useTerms()
  const notify = useNotify()
  const canEdit = useCanEdit()
  const act = useAction()
  const locked = useChangesLockedReason()
  const whyId = canEdit ? undefined : 'locker-locked'
  const only = l.holders.length === 1 ? l.holders[0] : undefined
  const [dialog, setDialog] = useState<
    'renumber' | 'out' | 'remove' | 'padlock' | 'replace' | null
  >(null)
  const fixedPadlock =
    l.lockType !== null &&
    LOCK_TYPE_INFO[l.lockType].hasCode &&
    !LOCK_TYPE_INFO[l.lockType].codeSettable
  const noCodeYet = l.codeStatus === 'reset_no_code'
  const lockedReason = useLockedReason()
  const [text, setText] = useState('')
  const [reason, setReason] = useState('')

  return (
    <aside
      className="card sticky top-4 w-full scroll-mt-4 p-6 lg:w-[22rem]"
      data-detail-panel
      aria-label={`${terms.locker.one} ${l.number}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            {terms.locker.one}
          </p>
          <h2 tabIndex={-1} className="stencil text-5xl leading-none">
            {l.number}
          </h2>
        </div>
        <button
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
          aria-label="Close"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <WhyNot id="locker-locked" className="mt-3">
        {!canEdit && locked}
      </WhyNot>
      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex gap-3">
          <dt className="shrink-0">
            <Users size={18} className="text-ink-muted" aria-hidden />
            <span className="sr-only">Holders</span>
          </dt>
          <dd>
            {l.holders.length === 0
              ? 'Spare'
              : l.holders.map((h, i) => (
                  <span key={h.studentId}>
                    {i > 0 && ', '}
                    <button
                      className="underline decoration-dotted underline-offset-2 hover:text-brand"
                      title="Open this student to move them"
                      disabled={!canEdit}
                      onClick={() => onOpenStudent(h.studentId, 'move')}
                    >
                      {h.name}
                    </button>
                    {h.group ? ` (${h.group})` : ''}
                  </span>
                ))}
          </dd>
        </div>
        <div className="flex gap-3">
          <dt className="shrink-0">
            <Lock size={18} className="text-ink-muted" aria-hidden />
            <span className="sr-only">Kind of lock</span>
          </dt>
          <dd>{l.lockType ? LOCK_TYPE_INFO[l.lockType].name : 'No lock recorded'}</dd>
        </div>
        {l.codeStatus && (
          <div className="flex gap-3">
            <dt className="shrink-0">
              <KeyRound size={18} className="text-ink-muted" aria-hidden />
              <span className="sr-only">State of the code</span>
            </dt>
            <dd>{CODE_STATUS_TEXT[l.codeStatus] ?? l.codeStatus}</dd>
          </div>
        )}
        {l.status !== 'in_service' && (
          <div className="flex gap-3 text-bad">
            <dt className="shrink-0">
              <Ban size={18} aria-hidden />
              <span className="sr-only">Not in use</span>
            </dt>
            <dd>
              {l.status === 'reserved'
                ? 'Reserved: kept out of allocation'
                : `Out of service: ${l.outOfServiceReason ?? ''}`}
            </dd>
          </div>
        )}
      </dl>

      {(l.codeStatus === 'set' ||
        l.codeStatus === 'awaiting_physical_reset' ||
        l.codeStatus === 'needs_new_code') && (
        <div className="mt-4">
          <CodeReveal lockerId={l.id} />
        </div>
      )}
      {fixedPadlock && (
        <div className="mt-4">
          <Button
            size="sm"
            variant={noCodeYet ? 'primary' : 'secondary'}
            disabled={!canEdit}
            aria-describedby={canEdit ? undefined : 'padlock-locked'}
            data-testid="record-padlock-open"
            onClick={() => setDialog('padlock')}
          >
            <Lock size={15} aria-hidden />{' '}
            {noCodeYet ? 'Record its code…' : 'Record a new padlock…'}
          </Button>
          <WhyNot id="padlock-locked" className="mt-1">
            {!canEdit && lockedReason}
          </WhyNot>
          {canEdit && noCodeYet && (
            <p className="mt-1 text-xs text-ink-muted">
              A fixed-code padlock&apos;s code comes with it. Type it in from the tag so it can go
              on the letter.
            </p>
          )}
        </div>
      )}
      {dialog === 'padlock' && (
        <RecordPadlockDialog
          lockerId={l.id}
          lockerNumber={l.number}
          replacing={!noCodeYet}
          onClose={() => setDialog(null)}
        />
      )}
      {l.lockType && l.lockType !== 'none' && (
        <div className="mt-4">
          <Button
            size="sm"
            variant="secondary"
            disabled={!canEdit}
            aria-describedby={canEdit ? undefined : 'replace-locked'}
            data-testid="replace-lock-open"
            onClick={() => setDialog('replace')}
          >
            <Lock size={15} aria-hidden /> Replace this lock…
          </Button>
          <WhyNot id="replace-locked" className="mt-1">
            {!canEdit && lockedReason}
          </WhyNot>
        </div>
      )}
      {dialog === 'replace' && l.lockType && (
        <ReplaceLockDialog
          lockerId={l.id}
          lockerNumber={l.number}
          lockType={l.lockType}
          held={l.holders.length > 0}
          onClose={() => setDialog(null)}
        />
      )}
      {l.lockType && LOCK_TYPE_INFO[l.lockType].keyed && <KeyPanel l={l} />}
      <div className="mt-6 space-y-3">
        <label className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2">
            <Accessibility size={18} className="text-ink-muted" aria-hidden /> Accessible (low, wide
            or near a ramp)
          </span>
          <input
            type="checkbox"
            className="size-6 shrink-0 accent-[var(--color-brand)]"
            disabled={!canEdit}
            checked={l.accessible}
            onChange={(e) =>
              void act(() => call('locker.update', { id: l.id, accessible: e.target.checked }))
            }
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>Students who share it</span>
          <select
            className="h-9 rounded-lg border border-line-strong bg-surface px-2"
            disabled={!canEdit}
            value={l.capacity}
            onChange={(e) =>
              void act(() => call('locker.update', { id: l.id, capacity: Number(e.target.value) }))
            }
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {l.status === 'in_service' ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() => (setReason(''), setDialog('out'))}
            >
              Out of service…
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canEdit}
              onClick={() =>
                void act(async () => {
                  await call('locker.update', { id: l.id, status: 'reserved' })
                  notify(`${terms.locker.one} ${l.number} reserved.`)
                })
              }
            >
              Reserve
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            disabled={!canEdit}
            aria-describedby={whyId}
            onClick={() =>
              void act(async () => {
                await call('locker.update', { id: l.id, status: 'in_service' })
                notify(`${terms.locker.one} ${l.number} is back in service.`)
              })
            }
          >
            Back in service
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          disabled={!canEdit}
          onClick={() => (setText(l.number), setReason(''), setDialog('renumber'))}
        >
          <Hash size={15} aria-hidden /> Renumber…
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!canEdit || l.holders.length > 0}
          aria-describedby={whyId ?? (l.holders.length > 0 ? 'locker-remove-why-not' : undefined)}
          onClick={() => (setReason(''), setDialog('remove'))}
        >
          Remove…
        </Button>
      </div>
      <WhyNot id="locker-remove-why-not" className="mt-2">
        {canEdit &&
          l.holders.length > 0 &&
          `Move or release its students before removing this ${terms.locker.one.toLowerCase()}.`}
      </WhyNot>

      {dialog === 'out' && (
        <Modal
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`${terms.locker.one} ${l.number} out of service`}
          description="It will be kept out of allocation until it is back in service."
        >
          {l.holders.length > 0 && (
            <p className="mb-4 text-sm">
              {l.holders.map((h) => h.name).join(' and ')} {l.holders.length === 1 ? 'has' : 'have'}{' '}
              this {terms.locker.one.toLowerCase()} now. After you mark it out of service, move{' '}
              {l.holders.length === 1 ? 'them' : 'each of them'} to a spare.
            </p>
          )}
          <Field label="Why?" htmlFor="oos-reason">
            <TextInput
              id="oos-reason"
              autoFocus
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example, door hinge broken"
            />
          </Field>
          <WhyNot id="oos-why-not" className="mt-4 text-right">
            {reason.trim().length === 0 && 'Type why first.'}
          </WhyNot>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              disabled={reason.trim().length === 0}
              aria-describedby={reason.trim().length === 0 ? 'oos-why-not' : undefined}
              onClick={() =>
                void act(
                  async () => (
                    await call('locker.update', {
                      id: l.id,
                      status: 'out_of_service',
                      outOfServiceReason: reason
                    }),
                    setDialog(null),
                    notify(`${terms.locker.one} ${l.number} is out of service.`),
                    only && onOpenStudent(only.studentId, 'move')
                  )
                )
              }
            >
              {only
                ? `Mark out of service and move ${only.name.split(' ')[0]}`
                : 'Mark out of service'}
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'renumber' && (
        <Modal
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Renumber ${terms.locker.one.toLowerCase()} ${l.number}`}
          description={`Only for a ${terms.locker.one.toLowerCase()} whose number plate really changed. To move a student, use Move instead: renumbering keeps the student in this ${terms.locker.one.toLowerCase()}.`}
        >
          <div className="space-y-4">
            <Field label="New number" htmlFor="renum-number">
              <TextInput
                id="renum-number"
                autoFocus
                value={text}
                maxLength={20}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <Field label="Why?" htmlFor="renum-reason">
              <TextInput
                id="renum-reason"
                value={reason}
                maxLength={200}
                onChange={(e) => setReason(e.target.value)}
                placeholder="For example, new number plates fitted"
              />
            </Field>
          </div>
          <WhyNot id="renum-why-not" className="mt-4 text-right">
            {(text.trim() === '' || reason.trim().length < 3) &&
              'Type the new number and why (at least 3 letters).'}
          </WhyNot>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="accent"
              disabled={text.trim() === '' || reason.trim().length < 3}
              aria-describedby={
                text.trim() === '' || reason.trim().length < 3 ? 'renum-why-not' : undefined
              }
              onClick={() =>
                void act(
                  async () => (
                    await call('locker.renumber', { id: l.id, number: text, reason }),
                    setDialog(null)
                  )
                )
              }
            >
              Renumber
            </Button>
          </div>
        </Modal>
      )}
      {dialog === 'remove' && (
        <Modal
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={`Remove ${terms.locker.one.toLowerCase()} ${l.number}?`}
          description="For a locker that no longer exists. It stays in the history; its lock becomes a spare."
        >
          <Field label="Why?" htmlFor="rm-reason">
            <TextInput
              id="rm-reason"
              autoFocus
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <WhyNot id="rm-why-not" className="mt-4 text-right">
            {reason.trim().length < 3 && 'Type why first (at least 3 letters).'}
          </WhyNot>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={reason.trim().length < 3}
              aria-describedby={reason.trim().length < 3 ? 'rm-why-not' : undefined}
              onClick={() =>
                void act(
                  async () => (
                    await call('locker.archive', { id: l.id, reason }),
                    setDialog(null),
                    onClose()
                  )
                )
              }
            >
              Remove
            </Button>
          </div>
        </Modal>
      )}
    </aside>
  )
}

export function LockersScreen({
  onSetUp,
  onAllocate,
  onOpenStudent,
  onPrintResets,
  focusLockerId
}: {
  onSetUp: () => void
  onAllocate: () => void
  onOpenStudent: (studentId: string, intent: LockerIntent) => void
  onPrintResets: () => void
  focusLockerId: string | null
}): React.JSX.Element {
  const terms = useTerms()
  const { data: areas } = useRpc('locations.list', {})
  const { data: lockers } = useRpc('lockers.list', {})
  const [selectedId, setSelectedId] = useState<string | null>(focusLockerId)
  const canEdit = useCanEdit()
  const locked = useChangesLockedReason()
  const byBank = useMemo(() => {
    const m = new Map<string, LockerView[]>()
    for (const l of lockers ?? []) {
      const list = m.get(l.bankId)
      if (list) list.push(l)
      else m.set(l.bankId, [l])
    }
    return m
  }, [lockers])
  const selected = lockers?.find((l) => l.id === selectedId) ?? null
  // Counts choices, so choosing the same locker again brings its panel back into view.
  const [chosen, setChosen] = useState(0)
  const select = useCallback((id: string) => {
    setSelectedId(id)
    setChosen((n) => n + 1)
  }, [])
  const closePanel = (): void => {
    setSelectedId(null)
    document.querySelector<HTMLElement>(`[data-locker-id="${selectedId}"]`)?.focus()
  }
  usePanelFocus(selected ? `${selected.id}:${chosen}` : null)
  useEscapeToClose(selected ? closePanel : null)
  const total = lockers?.length ?? 0
  const used = lockers?.filter((l) => l.holders.length > 0).length ?? 0
  const out = lockers?.filter((l) => l.status !== 'in_service').length ?? 0

  return (
    <div className="w-full space-y-6 px-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">{terms.locker.many}</h1>
          <p className="mt-1 text-ink-muted">
            {total} {terms.locker.many.toLowerCase()} · {used} in use · {total - used - out} spare ·{' '}
            {out} out of service or reserved
          </p>
          <Button
            className="mt-3"
            disabled={!canEdit || total === 0}
            aria-describedby={!canEdit || total === 0 ? 'allocate-why-not' : undefined}
            onClick={onAllocate}
            data-testid="open-allocate"
          >
            Allocate {terms.locker.many.toLowerCase()}…
          </Button>
          <WhyNot id="allocate-why-not" className="mt-1">
            {!canEdit
              ? locked
              : total === 0 && `Add some ${terms.locker.many.toLowerCase()} first.`}
          </WhyNot>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted" aria-label="Key">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded border border-brand/40 bg-brand-soft" /> In use
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded border border-line-strong bg-surface" /> Spare
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded border border-warn/40 bg-warn-soft" /> Reserved
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded border border-bad/40 bg-bad-soft" />
            <Ban size={12} aria-hidden /> Out of service
          </span>
        </div>
      </header>

      <ResetList collapsed onPrint={onPrintResets} />

      {areas?.length === 0 && (
        <div className="card p-8 text-center">
          <p className="text-lg font-semibold">No {terms.locker.many.toLowerCase()} yet</p>
          <p className="mt-1 text-ink-muted">
            Add your {terms.area.many.toLowerCase()}, {terms.bank.many.toLowerCase()} and{' '}
            {terms.locker.many.toLowerCase()} in the set-up.
          </p>
          <Button className="mt-4" onClick={onSetUp}>
            Set up {terms.locker.many.toLowerCase()}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-6">
          {areas?.map((a) => (
            <section key={a.id} aria-labelledby={`area-${a.id}`} className="space-y-4">
              <h2 id={`area-${a.id}`} className="text-xl font-semibold">
                {a.name}
              </h2>
              {a.banks.map((b) => {
                const list = byBank.get(b.id) ?? []
                return (
                  <div key={b.id} className="card overflow-hidden">
                    <p id={`bank-${b.id}`} className="border-b border-line px-5 py-3 font-semibold">
                      {b.name} <span className="font-normal text-ink-muted">· {list.length}</span>
                    </p>
                    <div className="overflow-x-auto p-4">
                      <BankGrid
                        list={list}
                        columns={b.columns ?? 1}
                        labelledBy={`bank-${b.id}`}
                        selectedId={selectedId}
                        onSelect={select}
                      />
                    </div>
                  </div>
                )
              })}
            </section>
          ))}
        </div>
        {selected && (
          <LockerPanel
            key={selected.id}
            l={selected}
            onClose={closePanel}
            onOpenStudent={onOpenStudent}
          />
        )}
      </div>
    </div>
  )
}
