/**
 * Resuelve los alias de `src/` (`@core/…`) y los imports sin extensión, para correr un script TypeScript
 * con Node y sin instalar dependencias:
 *
 *   node --import ./scripts/data-status/register-aliases.mjs scripts/measure-data-status.ts
 */
import { statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SRC = fileURLToPath(new URL('../../src/', import.meta.url))
const ALIAS = /^@(lib|domains|shared|core|assets|providers)\/(.+)$/

const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false

function basePath(specifier, parentURL) {
  const alias = specifier.match(ALIAS)
  if (alias) return path.join(SRC, alias[1], alias[2])
  if (/^\.\.?\//.test(specifier) && parentURL?.startsWith('file:')) {
    return path.resolve(path.dirname(fileURLToPath(parentURL)), specifier)
  }
  return undefined
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const base = basePath(specifier, context.parentURL)
    const file = base && [base, `${base}.ts`, path.join(base, 'index.ts')].find(isFile)
    return nextResolve(file ? pathToFileURL(file).href : specifier, context)
  },
})
