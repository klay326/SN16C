import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { defineConfig, type Plugin, type UserConfig } from 'vite'

/** After the build, writes the list of emitted files into sw.js so the service worker can precache them. */
function precacheServiceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'precache-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name)
          if (statSync(full).isDirectory()) walk(full)
          else files.push(relative(outDir, full).split('\\').join('/'))
        }
      }
      walk(outDir)
      const urls = files.filter((f) => f !== 'sw.js')
      // Directory URLs are what people open; nginx serves their index.html.
      for (const f of [...urls]) if (f.endsWith('/index.html') || f === 'index.html') urls.push(f.slice(0, -'index.html'.length) || './')
      const list = [...new Set(urls)].sort()
      const version = createHash('sha256').update(list.join('\n')).update(urls.map((u) => (u.includes('.') ? u : '')).join()).digest('hex').slice(0, 10)
      const swPath = join(outDir, 'sw.js')
      const sw = readFileSync(swPath, 'utf8').replace('/*PRECACHE*/ []', JSON.stringify(list)).replace('__VERSION__', version)
      writeFileSync(swPath, sw)
    },
  }
}

/** One page per model: `<id>/index.html`, each built as its own Vite entry (and so precached by the service worker). */
const MODELS = ['16c', '12c', '15c', '11c', '10c', '41', '35', '45', '55', '65', '67', '97', '91', '92', '32s', '32sii', '28s', '42s', '17bii', '19bii', '70', '80', '21', '22', '25', '27', '29c', '19c', '31e', '32e', '33e', '34c', '37e', '38e']
const pages = Object.fromEntries(MODELS.map((id) => [id, resolve(__dirname, id, 'index.html')]))

export default defineConfig({
  base: './',
  plugins: [precacheServiceWorker()],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ...pages,
      },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
} as UserConfig)
