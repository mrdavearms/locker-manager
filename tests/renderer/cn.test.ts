import { describe, expect, it } from 'vitest'
import { cn } from '../../src/renderer/src/lib/cn'

// The type-size tokens in styles.css (docs/design-system.md).
const sizes = ['caption', 'small', 'label', 'body', 'lead', 'title', 'heading', 'display']

describe('cn', () => {
  it('keeps a colour beside each type-size class', () => {
    for (const size of sizes) {
      expect(cn(`text-${size}`, 'text-ink')).toBe(`text-${size} text-ink`)
      expect(cn('text-ink-muted', `text-${size}`)).toBe(`text-ink-muted text-${size}`)
    }
  })

  it('lets a later size replace an earlier one', () => {
    expect(cn('text-label', 'text-lead')).toBe('text-lead')
    expect(cn('text-sm', 'text-title')).toBe('text-title')
  })
})
