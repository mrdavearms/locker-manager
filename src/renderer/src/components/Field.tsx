import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes
} from 'react'
import { cn } from '@renderer/lib/cn'

export const inputClass =
  'h-11 w-full rounded-(--radius-control) border border-line-strong bg-surface px-3.5 text-[0.95rem] disabled:bg-surface-muted disabled:text-ink-muted'

/** The id of the surrounding Field's hint, so its control is read with it. */
const HintId = createContext<string | undefined>(undefined)

const both = (a: string | undefined, b: string | undefined): string | undefined =>
  [a, b].filter(Boolean).join(' ') || undefined

export function Field({
  label,
  hint,
  children,
  htmlFor
}: {
  label: string
  hint?: string | undefined
  children: ReactNode
  htmlFor: string
}): React.JSX.Element {
  const hintId = hint ? `${htmlFor}-hint` : undefined
  // TextInput and Select read the context; a plain textarea or input is given it here.
  const control =
    isValidElement(children) && ['input', 'select', 'textarea'].includes(children.type as string)
      ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string | undefined }>, {
          'aria-describedby': hintId
        })
      : children
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="mt-1.5">
        <HintId.Provider value={hintId}>{control}</HintId.Provider>
      </div>
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export function TextInput({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>): React.JSX.Element {
  const hintId = useContext(HintId)
  return (
    <input
      className={cn(inputClass, className)}
      {...rest}
      aria-describedby={both(rest['aria-describedby'], hintId)}
    />
  )
}

export function Select({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>): React.JSX.Element {
  const hintId = useContext(HintId)
  return (
    <select
      className={cn(inputClass, className)}
      {...rest}
      aria-describedby={both(rest['aria-describedby'], hintId)}
    >
      {children}
    </select>
  )
}

export function SectionCard({
  title,
  description,
  children,
  actions
}: {
  title: string
  description?: string
  children: ReactNode
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <section className="card p-6 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}
