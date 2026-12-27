#!/usr/bin/env node
// Saves screenshots of the built app to screens-out/<label>/.
//
//   npm run screens               label "current" (or SCREENS_LABEL)
//   npm run screens -- before     label "before"
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const label = process.argv[2] ?? process.env['SCREENS_LABEL'] ?? 'current'
if (!/^[\w.-]+$/.test(label) || /^\.+$/.test(label)) {
  console.error('The label may hold letters, numbers, . _ and -')
  process.exit(1)
}

const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
const run = spawnSync(process.execPath, [cli, 'test', '--config', 'playwright.screens.config.ts'], {
  stdio: 'inherit',
  env: { ...process.env, SCREENS_LABEL: label }
})
process.exit(run.status ?? 1)
