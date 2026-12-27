import { useState } from 'react'
import { brand } from '@shared/brand'
import { Banner } from '@renderer/components/Banner'
import { Button } from '@renderer/components/Button'
import { formatWhen } from '@renderer/lib/format'
import { readOnlyDetail } from '@renderer/lib/readOnlyWording'
import { useRegistration } from '@renderer/lib/registration'
import type { OpenFileState } from '@renderer/lib/useFileState'

interface Props {
  state: OpenFileState
  onError: (message: string) => void
}

export function ReadOnlyBanner({ state, onError }: Props): React.JSX.Element | null {
  const ro = state.readOnly
  const [busy, setBusy] = useState(false)
  const { openRegistration } = useRegistration()
  if (!ro) return null
  const holder = ro.holder
  const act = async (fn: () => Promise<{ ok: boolean; message?: string }>): Promise<void> => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.ok && r.message) onError(r.message)
  }
  if (ro.reason === 'unregistered') {
    return (
      <Banner
        tone="locked"
        title={`This copy of ${brand.name} is not registered, so you can look but not change anything.`}
        testId="read-only-banner"
        actions={
          <>
            <Button data-testid="register-button" onClick={() => openRegistration('register')}>
              Register
            </Button>
            <Button
              variant="secondary"
              data-testid="have-key-button"
              onClick={() => openRegistration('key')}
            >
              I have a key
            </Button>
          </>
        }
      />
    )
  }
  if (ro.reason === 'newer_version') {
    return (
      <Banner
        tone="warn"
        title="This file was saved by a newer version of Locker Manager"
        testId="read-only-banner"
      >
        You can look things up and print lists, but not change anything, show codes or print
        letters. Update Locker Manager (Help, Check for updates) to edit it.
      </Banner>
    )
  }
  const who = holder ? `${holder.operator} on ${holder.computer}` : 'someone else'
  const title =
    ro.reason === 'lost_lock'
      ? `${who} has taken over editing`
      : ro.canStartEditing
        ? `${holder?.operator ?? 'The other editor'} has finished`
        : `Being edited by ${who}${holder ? ` since ${formatWhen(holder.startedAt)}` : ''}`
  return (
    <Banner
      tone="locked"
      title={title}
      testId="read-only-banner"
      actions={
        ro.canStartEditing ? (
          <Button disabled={busy} onClick={() => void act(() => window.api.startEditing())}>
            Start editing
          </Button>
        ) : ro.canTakeOver ? (
          <Button
            variant="accent"
            disabled={busy}
            onClick={() => void act(() => window.api.takeOver())}
          >
            Take over editing
          </Button>
        ) : undefined
      }
    >
      {readOnlyDetail(ro, state.unsavedOnlyHere)}
    </Banner>
  )
}
