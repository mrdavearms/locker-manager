# Design system: Enamel and steel

Locker Manager looks like the lockers it manages: deep teal enamel, warm paper, hairline
steel and stencilled numbers. The tokens live in `src/renderer/src/styles.css`. This page
says how to use them. Printed labels and letters have their own layout and are not covered.

## Principles

- One enamel panel (`--color-panel`) per screen.
- The stencil face is for locker numbers and counts only, and only at about 30px or more: at
  tile size its 4 reads as "4.". Smaller numbers use the heading face.
- Warm paper, hairlines, almost no shadow.
- Calm but dense: 12 or more table rows visible at 1200 by 768.
- Orange (`--color-accent`, `--color-selected`) is for focus, selection and the dial only.
- Colour is never the only signal. Put the word beside it.

## Type

| Token | Size | Use |
|---|---|---|
| `--text-caption` | 12px | hints under a field, locker tile words |
| `--text-small` | 13px | dense table cells, secondary facts |
| `--text-label` | 14px | field labels, buttons, tables |
| `--text-body` | 15.5px | body text |
| `--text-lead` | 18px | a sentence that introduces a panel |
| `--text-title` | 22px | card and dialog titles |
| `--text-heading` | 28px | screen headings |
| `--text-display` | 38px | counts and the welcome heading |

Faces: Atkinson Hyperlegible Next for text (`font-sans`), Bricolage Grotesque for headings
(`font-display`), Big Shoulders Stencil for numbers (`.stencil`).

`cn()` knows these names (`src/renderer/src/lib/cn.ts`). Add any new size there too, or
tailwind-merge reads it as a colour and drops the real colour class beside it.

## Space, shape and motion

| Kind | Tokens |
|---|---|
| Spacing | `--space-1` to `--space-7`: 4, 8, 12, 16, 24, 32, 48px (Tailwind 1, 2, 3, 4, 6, 8, 12) |
| Radii | `--radius-chip` 6, `--radius-control` 10, `--radius-card` 16, `--radius-panel` 28, `--radius-pill` full |
| Motion | `--duration-quick` 120ms, `--duration-base` 200ms, `--duration-slow` 360ms, `--ease-enamel` |

Reduced motion shortens every animation and transition to almost nothing. Nothing may depend
on an animation finishing.

## Colour

Every colour has a light and a dark value, and the high-contrast setting strengthens ink and
lines. Use the token, never a hex value in a screen.

- Locker states: `--color-locker-spare`, `-held`, `-reserved`, `-out`, each with an `-edge`
  for the state stripe. A tile always shows its state word too (`src/renderer/src/lib/lockerState.ts`).
- Groups: `--color-group-1` to `--color-group-10`, with ink text and the group's name.
- Selection: `--color-selected`.
- Contrast is checked by `tests/renderer/contrast.test.ts` (WCAG 2.2 AA): text 4.5:1,
  edges of controls and the focus ring 3:1, in light, dark and high contrast.
- Inside an enamel panel the focus ring is `--color-on-panel`: the orange ring is 2.13:1
  on teal.

### Values changed for contrast (26 Dec 2026)

The ratio is the lowest against the backgrounds named.

| Token | Mode | Old | New | Against | Old ratio | New ratio |
|---|---|---|---|---|---|---|
| `--color-line-strong` | light | `#c4baa7` | `#8a8376` | canvas, surface, surface-muted | 1.55 | 3.02 |
| `--color-line-strong` | dark | `#3a4a53` | `#67747b` | canvas, surface, surface-muted | 1.60 | 3.05 |
| `--color-surface-muted` | light, high contrast | `#e4ddcf` | `#e7e1d4` | `--color-warn` text on it | 4.39 | 4.55 |
| `--color-surface-muted` | dark, high contrast | `#e4ddcf` (the light value) | `#1e2a31` | `--color-ink` text on it | 1.35 | 14.68 |
| focus ring inside a panel | light | `#c4511c` | `#fffdf8` | `--color-panel` | 2.13 | 9.67 |

## Components (`src/renderer/src/components/`)

| Component | Rules |
|---|---|
| `Button` | One `primary` per view. `secondary` for other actions, `ghost` for quiet ones, `danger` for what cannot be undone, `accent` rarely. The label says what happens. |
| `Field`, `TextInput`, `Select` | Every control has a visible label tied by `htmlFor`. A hint sits under the control. |
| `Checkbox`, `Radio` (`Choice.tsx`) | Brand colour in light and dark. Always inside a `label` that names the choice. |
| `Modal` | A title and a one-sentence description. Scales and fades in over 200ms. |
| `EmptyState` | Says what would be here and, if there is one, the next step. Never a bare "No results". |
| `Skeleton` | Stands in for content that is loading. It announces "Loading" to screen readers. |
| `DataTable` | Real table markup, sticky header, compact rows, selected row in `--color-selected`. Give it a `label`. A row is chosen with its button, so the keyboard works. |
| `BankScroller` | Wraps a bank of lockers. When the bank is wider than the window it says which way there is more and fades that edge. |
| `Banner` | For states that change what the operator can do. |

Screen words such as locker and group names come from `useTerms()`.
