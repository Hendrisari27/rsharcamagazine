import {defineConfig} from 'vitest/config';

// Pengujian logika murni dan lapisan data (tanpa DOM). IndexedDB disediakan oleh fake-indexeddb
// lewat berkas setup.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
