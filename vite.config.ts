import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build` ger en vanlig statisk sajt i dist/.
// `npm run build:single` ger en enda HTML-fil som kan öppnas direkt, även utan nätverk.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    base: './',
    plugins: [react(), tailwindcss(), ...(single ? [viteSingleFile()] : [])],
    resolve: { alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // Node saknar delar av webbläsarens funktioner, så testerna använder PDF.js variant för äldre miljöer
      ...(mode === 'test' ? [{ find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' }, { find: /^pdfjs-dist\/build\//, replacement: 'pdfjs-dist/legacy/build/' }] : []),
    ] },
    worker: { format: 'es' as const },
    build: { outDir: single ? 'dist-single' : 'dist', assetsInlineLimit: single ? 100_000_000 : 4096, chunkSizeWarningLimit: 6000 },
  }
})
