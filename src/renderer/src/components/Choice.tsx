import type { InputHTMLAttributes } from 'react'
import { cn } from '@renderer/lib/cn'

// Native controls, so keyboard and screen reader behaviour come free. Put each one
// inside a label that names the choice.

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>

const choice = 'size-5 shrink-0 accent-brand'

export function Checkbox({ className, ...rest }: Props): React.JSX.Element {
  return <input type="checkbox" className={cn(choice, className)} {...rest} />
}

export function Radio({ className, ...rest }: Props): React.JSX.Element {
  return <input type="radio" className={cn(choice, className)} {...rest} />
}
