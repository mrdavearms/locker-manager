import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// The type sizes in styles.css. tailwind-merge reads an unfamiliar text-* class as a
// colour, and would drop a real colour class beside it.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'small', 'label', 'body', 'lead', 'title', 'heading', 'display']
    }
  }
})

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
