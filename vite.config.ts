import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

// Hosting: GitHub Pages op https://mixmaat.github.io/GTBVI/  ->  base '/GTBVI/'.
// Lokaal testen zonder subpad: GTB_BASE=/ npm run dev
// Lokaal via HTTPS (nodig voor Web Bluetooth op een telefoon): HTTPS=1 npm run dev -- --host
export default defineConfig({
  base: process.env.GTB_BASE ?? '/GTBVI/',
  plugins: process.env.HTTPS ? [basicSsl()] : [],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,   // geen broncode-sourcemaps in de publieke build
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ftmsCheck: resolve(__dirname, 'ftms-check.html'),
      },
    },
  },
});
