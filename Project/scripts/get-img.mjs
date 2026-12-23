/**
 * get-img.mjs
 *
 * Deja en public/images las imágenes que nombran los JSON de public/data.
 *   1) pnpm run generate:data:json
 *   2) node scripts/get-img.mjs --clean
 *
 * Las de ítems y habilidades las produce `omniframe-items` desde DE, según el manifest versionado
 * (`sources/de-export-manifest.json`). La primera vez descarga todas; después sólo lo que cambió,
 * porque guarda una caché en `omniframe-items/.image-cache`. Si DE falla, usa la copia guardada.
 *
 *   --clean   borra de public/images lo que ningún JSON nombra
 *   --strict  falla si queda alguna referencia sin imagen
 *
 * `--data`, `--out`, `--cache`, `--manifest` y `--base-url` cambian las rutas y el origen (pruebas).
 * Sale con 1 si alguna descarga falló y no había copia.
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { produceImageAssets } from '../../omniframe-items/build/image-assets.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const itemsRoot = path.resolve(projectRoot, '../omniframe-items')

const { values: options } = parseArgs({
  options: {
    clean: { type: 'boolean', default: false },
    strict: { type: 'boolean', default: false },
    data: { type: 'string', default: path.join(projectRoot, 'public/data') },
    out: { type: 'string', default: path.join(projectRoot, 'public/images') },
    cache: { type: 'string', default: path.join(itemsRoot, '.image-cache') },
    manifest: { type: 'string', default: path.join(itemsRoot, 'sources/de-export-manifest.json') },
    'base-url': { type: 'string' },
  },
})
const dataDir = path.resolve(options.data)
const targetDir = path.resolve(options.out)

const IMAGE_EXT_RE = /\.(png|jpg|jpeg|webp|avif|gif)$/i
const DOWNLOADS_IN_FLIGHT = 8

async function listJsonFiles(root) {
  const out = []

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full)
        continue
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
        out.push(full)
      }
    }
  }

  await walk(root)
  return out
}

function normalizeImageName(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const withoutQuery = trimmed.split('?')[0]
  const filename = path.basename(withoutQuery)
  if (!IMAGE_EXT_RE.test(filename)) return null

  return filename
}

function collectImageNamesFromValue(value, parentKey, bucket) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectImageNamesFromValue(item, parentKey, bucket)
    }
    return
  }

  if (value && typeof value === 'object') {
    for (const [key, nested] of Object.entries(value)) {
      collectImageNamesFromValue(nested, key, bucket)
    }
    return
  }

  if (typeof value !== 'string') return

  // `image_name` es el campo que emite el pipeline; `imageName` es la forma cruda de la fuente.
  // Se aceptan ambas: leer sólo la camelCase dejaba fuera TODO el dataset actual —el pipeline
  // normaliza a snake_case— y hacía que este script sincronizara contra JSON muertos.
  if (parentKey === 'image_name' || parentKey === 'imageName') {
    const normalized = normalizeImageName(value)
    if (normalized) bucket.add(normalized)
  }
}

async function collectRequiredImageNames() {
  const files = await listJsonFiles(dataDir)
  const bucket = new Set()

  for (const file of files) {
    const raw = await fs.readFile(file, 'utf8')
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      console.warn(`[get-img] JSON invalido, se omite: ${file}`)
      continue
    }

    collectImageNamesFromValue(parsed, '', bucket)
  }

  return bucket
}

/** Ítems de los JSON generados. Los overrides van aparte: sus claves no son las de DE. */
async function readItemDatasets() {
  const files = (await fs.readdir(dataDir)).filter((name) => name.endsWith('.json') && !/\.(override|schema)\.json$/.test(name))
  return Promise.all(
    files.map(async (name) => {
      const items = JSON.parse(await fs.readFile(path.join(dataDir, name), 'utf8'))
      // Algunos datasets son un mapa por `unique_name` en vez de una lista.
      return Array.isArray(items) ? items : Object.entries(items).map(([key, item]) => ({ unique_name: key, ...item }))
    }),
  )
}

/**
 * Iconos de habilidades. El override las cuelga de `PowersuitAbilities/` y DE de cada warframe, así que se
 * unen por el último segmento. Si quedan varias posibles no se elige: `get:img` la informa como faltante.
 */
async function readAbilityDataset(manifest) {
  const file = path.join(dataDir, 'ability-stats.override.json')
  const abilities = JSON.parse(await fs.readFile(file, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') return '{}'
    throw error
  }))
  const exact = new Set()
  const byLastSegment = new Map()
  for (const { uniqueName } of manifest) {
    if (!uniqueName.startsWith('/Lotus/Powersuits/')) continue
    // Una entrada que ya es clave del override pertenece a esa habilidad y a ninguna otra.
    if (uniqueName in abilities) exact.add(uniqueName)
    else {
      const segment = uniqueName.split('/').pop()
      byLastSegment.set(segment, [...(byLastSegment.get(segment) ?? []), uniqueName])
    }
  }
  return Object.entries(abilities).flatMap(([key, ability]) => {
    const candidates = exact.has(key) ? [key] : (byLastSegment.get(key.split('/').pop()) ?? [])
    return ability?.image_name && candidates.length === 1 ? [{ unique_name: candidates[0], image_name: ability.image_name }] : []
  })
}

/** El snapshot lleva una cabecera en la primera línea y después una entrada por línea. */
async function readManifest() {
  const [, ...lines] = (await fs.readFile(options.manifest, 'utf8')).trim().split('\n')
  return lines.map((line) => JSON.parse(line))
}

/** Copia sólo lo que falta o cambió. */
async function publish(stagingDir, names) {
  const counts = { created: 0, updated: 0, unchanged: 0 }
  for (const name of names) {
    const next = await fs.readFile(path.join(stagingDir, name))
    const current = await fs.readFile(path.join(targetDir, name)).catch(() => null)
    if (current?.equals(next)) {
      counts.unchanged++
      continue
    }
    await fs.writeFile(path.join(targetDir, name), next)
    counts[current ? 'updated' : 'created']++
  }
  return counts
}

function warnList(message, names) {
  if (names.length === 0) return
  console.warn(`[get-img] ⚠️ ${message}: ${names.length} — ${names.slice(0, 15).join(', ')}${names.length > 15 ? ', ...' : ''}`)
}

async function syncImages() {
  const required = await collectRequiredImageNames()
  // Sin referencias, --clean vaciaría public/images.
  if (required.size === 0) throw new Error(`Ningún JSON de ${dataDir} nombra imágenes.`)

  await fs.mkdir(targetDir, { recursive: true })
  const stagingDir = await fs.mkdtemp(path.join(os.tmpdir(), 'omniframe-images-'))
  let report, counts
  try {
    const manifest = await readManifest()
    report = await produceImageAssets({
      manifest,
      datasets: [...(await readItemDatasets()), await readAbilityDataset(manifest)],
      outDir: stagingDir,
      cacheDir: path.resolve(options.cache),
      baseUrl: options['base-url'],
      concurrency: DOWNLOADS_IN_FLIGHT,
    })
    counts = await publish(stagingDir, await fs.readdir(stagingDir))
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true })
  }

  const removed = []
  const present = new Set()
  for (const entry of await fs.readdir(targetDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue
    if (required.has(entry.name)) present.add(entry.name)
    else if (options.clean) {
      await fs.unlink(path.join(targetDir, entry.name))
      removed.push(entry.name)
    }
  }
  const missing = [...required].filter((name) => !present.has(name))

  console.log(`[get-img] destino: ${targetDir}`)
  console.log(`[get-img] referencias en JSON: ${required.size}`)
  console.log(`[get-img] descargadas: ${report.written.length} · de la caché: ${report.cached.length}`)
  console.log(`[get-img] nuevas: ${counts.created} · actualizadas: ${counts.updated} · sin cambios: ${counts.unchanged}`)
  if (options.clean) console.log(`[get-img] sobrantes eliminadas: ${removed.length}`)
  warnList('DE falló y se usó la copia guardada', report.fallback.map((entry) => entry.imageName))
  warnList('un mismo nombre para imágenes distintas, no se elige ninguna', report.collisions.map((entry) => entry.imageName))
  warnList('referencias sin imagen', missing)
  warnList('descargas fallidas', report.failed.map((entry) => `${entry.imageName} (${entry.error})`))

  if (report.failed.length > 0) {
    throw new Error('Hubo descargas fallidas sin copia guardada. Si son 404, el manifest quedó viejo: pnpm -C ../omniframe-items run snapshot:manifest')
  }
  if (options.strict && missing.length > 0) throw new Error('Faltan imágenes (--strict activo).')
}

try {
  await syncImages()
} catch (error) {
  console.error(`[get-img] ✗ ${error.message}`)
  process.exitCode = 1
}
