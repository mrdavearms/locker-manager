import { defineConfig } from '@playwright/test'

// Screenshots of every main screen (npm run screens), kept out of the end-to-end
// run. Drives the BUILT app (out/), so run `npm run build` first.
export default defineConfig({
  testDir: 'tests/screens',
  timeout: 180_000,
  workers: 1,
  reporter: 'list'
})
