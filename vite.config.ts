import { defineConfig } from 'vite';
// Relative paths, so the build works on GitHub Pages and as an artifact.
export default defineConfig({ base: './', build: { modulePreload: { polyfill: false } } });
