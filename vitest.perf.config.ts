import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// The speed baseline (npm run perf). Kept apart from `npm test`: it measures and
// has no thresholds, and the largest school takes a while.
export default defineConfig({
  resolve: { alias: { '@shared': resolve('src/shared') } },
  test: {
    include: ['tests/perf/**/*.perf.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 600_000
  }
})
