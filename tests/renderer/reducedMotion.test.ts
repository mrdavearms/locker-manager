import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

// With "reduce motion" on, a transition time set on every element, however short, makes
// every colour change pass down the page one layer at a time (transition-property starts
// as "all"). After a change to dark mode that leaves dark text on a dark background for
// a moment. So transitions are switched off there, not shortened.

const css = readFileSync(resolve('src/renderer/src/styles.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
)

const rule = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?\})\s*\}/.exec(css)?.[1] ?? ''

it('switches transitions off when motion is reduced', () => {
  expect(rule).toMatch(/transition:\s*none !important/)
  expect(rule).not.toContain('transition-duration')
})

// A shortened animation still shows its first frame: a dialog drawn at 96% of its size.
it('switches animations off when motion is reduced', () => {
  expect(rule).toMatch(/animation:\s*none !important/)
  expect(rule).not.toContain('animation-duration')
})
