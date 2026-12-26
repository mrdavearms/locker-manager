import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// The website serves its own fonts, so a visitor's browser asks nothing of Google Fonts.

const pages = readdirSync(resolve('site'), { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.html'))
  .map((f) => join('site', f))

it('finds the home, download and registration pages', () => {
  expect(pages.length).toBeGreaterThanOrEqual(3)
})

describe.each(pages)('%s fonts', (page) => {
  const html = readFileSync(resolve(page), 'utf8')
  const files = [...html.matchAll(/url\(\s*['"]?([^'")]+\.woff2?)['"]?\s*\)/g)].map((m) => m[1]!)

  it('makes no request to Google Fonts', () => {
    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
  })

  it('names only font files that exist', () => {
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(existsSync(resolve(dirname(page), file)), file).toBe(true)
    }
  })
})
