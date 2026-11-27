import { defineConfig } from 'vite';

// Relative base, like the other games: the built dist/ works at
// https://gorzawebk.github.io/overprint/, in any subfolder and inside an iframe.
export default defineConfig({
  base: './',
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { port: 5178 },
});
