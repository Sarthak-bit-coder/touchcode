import { defineConfig } from 'vitest/config';
// Relative paths, so one build works at a site's root (Vercel), under /touchcode/ (GitHub Pages) and as an artifact.
export default defineConfig({ base: './', build: { modulePreload: { polyfill: false } }, test: { include: ['tests/**/*.test.ts'] } });
