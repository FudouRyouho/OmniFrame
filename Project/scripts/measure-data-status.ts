/**
 * Estado de los datos por dominio: qué existe, qué está completo, qué está traducido y qué usa el motor.
 *
 *   pnpm run measure:data                    tablas en Markdown
 *   pnpm run measure:data --json             todo el detalle, con los nombres
 *   pnpm run measure:data --images <carpeta> otra carpeta de imágenes: la del repo no se versiona
 *
 * El script no necesita dependencias, pero `pnpm run` las instala si faltan. Para evitarlo, desde `Project/`:
 *
 *   node --import ./scripts/data-status/register-aliases.mjs scripts/measure-data-status.ts
 *
 * Mide, no juzga: que algo mueva un número no prueba que el valor sea el del juego.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { DEFAULT_IMAGES, measureDataStatus } from './data-status/measure.ts'
import { renderMarkdown, type Snapshot } from './data-status/render.ts'

const { values: options } = parseArgs({
  options: { json: { type: 'boolean', default: false }, images: { type: 'string', default: DEFAULT_IMAGES } },
})

/** El commit medido; `+cambios` si los datos o el motor tienen algo sin commitear. */
function currentCommit(): string | null {
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    return git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', '../public/data', '../src') ? '+cambios' : '')
  } catch {
    return null
  }
}

// El motor avisa cada token que no reconoce; acá ya se cuentan.
console.warn = () => {}

const snapshot: Snapshot = {
  measuredAt: new Date().toLocaleDateString('sv-SE'),
  commit: currentCommit(),
  ...(await measureDataStatus({ images: path.resolve(options.images) })),
}
console.log(options.json ? JSON.stringify(snapshot, null, 2) : renderMarkdown(snapshot))
