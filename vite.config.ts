import { defineConfig } from 'vitest/config';
// Relative paths, so the build works on GitHub Pages and as an artifact.
export default defineConfig({ base: './', build: { modulePreload: { polyfill: false } }, test: { include: ['tests/**/*.test.ts'] } });
