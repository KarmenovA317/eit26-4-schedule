import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Static files from /public that must be available offline.
const PUBLIC_PRECACHE = ['data/schedule.json', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']

// Generates dist/sw.js with a full precache list of hashed build assets.
function serviceWorker() {
  return {
    name: 'eit-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      const urls = ['./', ...files.map((f) => `./${f}`), ...PUBLIC_PRECACHE.map((f) => `./${f}`)]
      const template = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8')
      const version = createHash('sha1').update(urls.join('|') + template).digest('hex').slice(0, 10)
      const source = template
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(urls))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
})
