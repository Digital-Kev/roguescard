import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js, which keeps the finished game on the device so it also plays without internet. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => !/\.(mp4|map)$/.test(f))
      const files = [...new Set(['index.html', ...built, ...readdirSync('public')])].sort()
      const hash = createHash('sha256').update(readFileSync('tools/sw.js'))
      for (const f of files) {
        const b = bundle[f]
        hash.update(f).update(b ? (b.type === 'chunk' ? b.code : b.source) : readFileSync(f === 'index.html' ? f : `public/${f}`))
      }
      const source = readFileSync('tools/sw.js', 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offline()],
  // relative asset paths so the build works under https://<user>.github.io/roguescard/
  base: './',
})
