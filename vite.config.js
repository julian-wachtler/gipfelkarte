import {defineConfig} from 'vite';

// base './' → läuft auf GitHub Pages unter /gipfelkarte/ und lokal
export default defineConfig({
  base: './',
  build: {target: 'es2022', chunkSizeWarningLimit: 1500},
  server: {host: true}
});
