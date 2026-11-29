import { defineConfig } from 'vitest/config';

// The site is served from https://benchmarkcia.github.io/MachineGame/
export default defineConfig({
  base: '/MachineGame/',
  build: { outDir: 'dist', sourcemap: true },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
  },
});
