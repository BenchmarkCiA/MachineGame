import { defineConfig } from 'vitest/config';

// Slow findability measurement, run separately from the fast `npm test`.
export default defineConfig({
  test: {
    include: ['tests/findability/*.findability.ts'],
    testTimeout: 900_000,
  },
});
