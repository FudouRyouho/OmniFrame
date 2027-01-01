// data/ is ignored by git, so nothing else says when it is older than the code that builds it (#274).
// Each harvest records a fingerprint of that code; the generator refuses a raw stamped by other code.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../../', import.meta.url)
const SOURCES = ['build/wikia', 'build/lib', 'harvest/build', 'build/build.mjs', 'build/raw-build.ts', 'contract.mjs']
const COMMANDS = { wiki: 'pnpm run build', raw: 'pnpm run build:raw' }

const filesUnder = (root, path) => {
  const url = new URL(path, root)
  try {
    return readdirSync(url, { withFileTypes: true }).flatMap((entry) =>
      filesUnder(root, `${path}/${entry.name}`),
    )
  } catch (error) {
    if (error.code === 'ENOTDIR') return [path]
    if (error.code === 'ENOENT') return []
    throw error
  }
}

function fingerprint(root) {
  const hash = createHash('sha256')
  const files = SOURCES.flatMap((source) => filesUnder(root, source))
    .filter((file) => !/\.test\.[a-z]+$/.test(file))
    .sort()
  for (const file of files) hash.update(`${file}\0${readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n')}\0`)
  return hash.digest('hex')
}

const stampOf = (root, harvest) => new URL(`data/stamps/${harvest}.sha256`, root)

export function writeStamp(harvest, root = ROOT) {
  mkdirSync(new URL('data/stamps/', root), { recursive: true })
  writeFileSync(stampOf(root, harvest), `${fingerprint(root)}\n`)
}

export function assertFreshData(root = ROOT) {
  const current = fingerprint(root)
  const stale = Object.keys(COMMANDS).filter((harvest) => {
    try {
      return readFileSync(stampOf(root, harvest), 'utf8').trim() !== current
    } catch {
      return true
    }
  })
  if (!stale.length) return
  throw new Error(
    `The raw under ${fileURLToPath(new URL('data/', root))} was not built by the current code. Run in omniframe-items: ${stale.map((harvest) => COMMANDS[harvest]).join(' and ')}`,
  )
}
