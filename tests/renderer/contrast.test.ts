import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// WCAG 2.2 level AA on the colour tokens in styles.css, in light and dark, with and
// without the high-contrast setting: 4.5:1 for text, 3:1 for the edges of controls
// and for the focus ring.

const css = readFileSync(resolve('src/renderer/src/styles.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  ''
)

/** The bodies of the blocks whose opening line matches, braces counted. */
function blocks(source: string, opening: RegExp): string[] {
  const out: string[] = []
  for (const m of source.matchAll(opening)) {
    let depth = 1
    let i = m.index + m[0].length
    const from = i
    for (; depth > 0; i++) depth += source[i] === '{' ? 1 : source[i] === '}' ? -1 : 0
    out.push(source.slice(from, i - 1))
  }
  return out
}

function declarations(bodies: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const body of bodies)
    for (const [, name, value] of body.matchAll(/--color-([\w-]+):\s*([^;]+);/g))
      out[name!] = value!.trim()
  return out
}

const dark = blocks(css, /@media \(prefers-color-scheme: dark\) \{/g).join('\n')
const outsideDark = blocks(css, /@media \(prefers-color-scheme: dark\) \{/g).reduce(
  (s, b) => s.replace(b, ''),
  css
)
const light = declarations(blocks(outsideDark, /(@theme( static)?|^:root) \{/gm))
const darkTokens = declarations(blocks(dark, /:root \{/g))
const HIGH = /:root\[data-contrast='high'\] \{/g

const themes: Record<string, Record<string, string>> = {
  light,
  dark: { ...light, ...darkTokens },
  'light, high contrast': { ...light, ...declarations(blocks(outsideDark, HIGH)) },
  'dark, high contrast': {
    ...light,
    ...darkTokens,
    ...declarations(blocks(outsideDark, HIGH)),
    ...declarations(blocks(dark, HIGH))
  }
}

function hex(theme: Record<string, string>, name: string): string {
  if (name.startsWith('#')) return name
  const value = theme[name]
  if (value === undefined) throw new Error(`No token --color-${name}`)
  const ref = /^var\(--color-([\w-]+)\)$/.exec(value)
  return ref ? hex(theme, ref[1]!) : value
}

function luminance(colour: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colour.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const PAGE = ['canvas', 'surface', 'surface-muted']
const TINTS = ['brand-soft', 'accent-soft', 'good-soft', 'warn-soft', 'bad-soft']

const LOCKER_STATES = ['spare', 'held', 'reserved', 'out']

type Pair = [string, string]
const on = (fg: string, grounds: string[]): Pair[] => grounds.map((bg) => [fg, bg])

const TEXT: Pair[] = [
  ...on('ink', [...PAGE, ...TINTS, 'selected']),
  ...Array.from({ length: 10 }, (_, i): Pair => ['ink', `group-${i + 1}`]),
  ...on('ink-muted', [...PAGE, ...TINTS]),
  ...on('brand', [...PAGE, 'brand-soft']),
  ...on('on-brand', ['brand', 'brand-strong']),
  ...on('on-panel', ['panel']),
  // The count badge on the current step, and the step numbers.
  ...on('panel', ['on-panel']),
  ...on('good', ['surface', 'good-soft']),
  ...on('warn', [...PAGE, 'warn-soft']),
  ...on('bad', [...PAGE, 'bad-soft']),
  // Locker tiles and the key.
  ...on(
    'ink',
    LOCKER_STATES.map((s) => `locker-${s}`)
  ),
  ...on(
    'ink-muted',
    LOCKER_STATES.map((s) => `locker-${s}`)
  ),
  // The second line of a chosen row.
  ...on('ink-muted', ['selected'])
]

/** White text in light mode, the dark "on brand" ink in dark mode. */
const FILLED = ['accent', 'good', 'bad']

/** Edges of inputs, selects, secondary buttons and unfilled tiles. */
const EDGES: Pair[] = [
  ...on('line-strong', PAGE),
  // The stripe that marks a locker's state, beside its fill.
  ...LOCKER_STATES.map((s): Pair => [`locker-${s}-edge`, `locker-${s}`])
]
const FOCUS: Pair[] = [
  ...on('accent', [...PAGE, 'brand-soft']),
  // A chosen row, and a tile in each state.
  ...on('accent', ['selected', ...LOCKER_STATES.map((s) => `locker-${s}`)])
]

function failures(theme: Record<string, string>, pairs: Pair[], least: number): string[] {
  return pairs.flatMap(([fg, bg]) => {
    const r = ratio(hex(theme, fg), hex(theme, bg))
    return r >= least ? [] : [`${fg} on ${bg}: ${r.toFixed(2)}`]
  })
}

describe.each(Object.entries(themes))('colour contrast, %s', (name, theme) => {
  it('text is at least 4.5:1', () => {
    const filled: Pair[] = FILLED.map((bg) => [
      name.startsWith('dark') ? 'on-brand' : '#ffffff',
      bg
    ])
    expect(failures(theme, [...TEXT, ...filled], 4.5)).toEqual([])
  })
  it('control edges are at least 3:1', () => {
    expect(failures(theme, EDGES, 3)).toEqual([])
  })
  it('the focus ring is at least 3:1, on teal panels too', () => {
    // styles.css gives anything focused inside an enamel panel a light ring.
    const onPanel = /\.bg-panel :focus-visible \{\s*outline-color: var\(--color-([\w-]+)\)/.exec(
      css
    )
    expect(failures(theme, [...FOCUS, [onPanel?.[1] ?? 'accent', 'panel']], 3)).toEqual([])
  })
})
