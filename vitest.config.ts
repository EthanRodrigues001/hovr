import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Files share a worker: a fresh one each cost more than the tests did.
    isolate: false,
    // The fuzz tests pass 5 s on a busy machine.
    testTimeout: 30_000,
    // Importing 'electron' downloads its binary when missing (CI did, 3 times a run). No test launches it.
    env: { ELECTRON_OVERRIDE_DIST_PATH: 'unused' }
  }
})
