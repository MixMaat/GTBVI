import { defineConfig } from 'vitest/config';
import { readFileSync } from 'node:fs';

// Zelfde versieconstante als de build (één bron: package.json).
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
});
