// raw-build.ts — build propio del raw de omniframe-items (OQ-DATA-16 fase-3).
//
// Emite `omniframe-items/data/json/*`. La capa-1 (ingest + parseo) vive en `harvest/`, una copia
// derivada de `warframe-items/build/` (ver THIRD_PARTY_NOTICES.md): `scraper`, `parser` y `hashManager`
// se importan de ahí, no del clon. Lo que sí se copió a mano es el **pegamento** de su `Build`:
// `applyCustomCategories`, `dedupImageNames` y `saveJson` son métodos de una clase que `build.ts`
// no exporta.
//
// Qué NO hace, a diferencia del build de upstream:
//   · `saveImages` — lo caro (imagemin/sharp, descarga por ítem). Las imágenes las produce
//     `image-assets.mjs` con los nombres que `dedupImageNames` deja en el raw.
//   · `updateReadme` — es de su repo.
//
// `harvest/build/{parser,hashManager}.ts` leen `../data/` al importarse, relativo a su ubicación:
// `bootstrapHarvestData` crea ese directorio (ignorado por git) ANTES de importarlos, por eso los
// imports de abajo son dinámicos.
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { bootstrapHarvestData } from './harvest-data.ts'
import { FAILED_IMAGES } from './failed-images.ts'
import stringify from '../harvest/build/stringify.ts'
import { dedupImageNames } from './lib/image-names.ts'
import { copyFossilEnemies } from './lib/fossil-enemies.mjs'
import { dropImpossibleDamage } from './lib/impossible-damage.mjs'
import { writeInputReport } from './lib/input-shape.mjs'
import { CATEGORIES, EMPTY_ON_PURPOSE, checkCategories, checkRawInputs, writeAll } from '../contract.mjs'
import type {
  ApiCategory,
  CategoryData,
  ImageManifest,
  Item,
  PatchlogWrap,
  RawItemData,
  Warnings,
} from '../harvest/build/types/shared.ts'
import { writeStamp } from './lib/stamp.mjs'

const dataDir = new URL('../data/', import.meta.url)
const jsonDir = new URL('../data/json/', import.meta.url)
const cacheDir = new URL('../data/cache/', import.meta.url)
const harvestData = new URL('../harvest/data/', import.meta.url)

await bootstrapHarvestData(harvestData, new URL('.export.json', cacheDir))
const { default: scraper } = await import('../harvest/build/scraper.ts')
const { default: parser } = await import('../harvest/build/parser.ts')
const { default: hashManager } = await import('../harvest/build/hashManager.ts')

// Copiado de `build.ts`: categorías que además se emiten como archivo propio.
const allowedCustomCategories = ['SentinelWeapons']

/** Copia de `Build.applyCustomCategories` — agrupa por `item.category` (la del parser, no la de DE). */
function applyCustomCategories(data: CategoryData[]): Record<string, Item[]> {
  const result: Record<string, Item[]> = {}
  for (const chunk of data) {
    if (chunk.category === 'Recipes') continue // Skip blueprints

    for (const item of chunk.data) {
      if (!item) continue

      if (item.productCategory && allowedCustomCategories.includes(item.productCategory)) {
        if (result[item.productCategory]) result[item.productCategory]?.push(item)
        else result[item.productCategory] = [item]
        continue
      }

      if (result[item.category]) result[item.category]?.push(item)
      else result[item.category] = [item]
    }
  }
  return result
}

/**
 * **Control de acción (fase 2 de OQ-DATA-16): qué se emite.**
 *
 * Medido, no supuesto: se rastreó de qué categoría del raw viene cada ítem que termina en
 * `public/data`. Estas 15 lo alimentan; las otras 8 no aportan un solo ítem a ningún artefacto.
 *
 * La lista vive en `contract.mjs`, que la carga también exige.
 *
 * ⚠️ **El filtro es de EMISIÓN, no de parseo.** `dedupImageNames` corre antes y sobre *todas* las
 * categorías: es lo que resuelve las colisiones de `imageName` entre ellas. Filtrar aguas arriba
 * cambiaría los `imageName` de lo que sí emitimos.
 */
const EMITTED = new Set(CATEGORIES)

/** No se emiten: Fish · Gear · Glyphs · Quests · Relics · Resources · Sigils · Skins (~15 MB). */

async function saveJson(
  categories: Record<string, Item[]>,
): Promise<{ skipped: string[]; stale: string[] }> {
  const sort = (a: Item, b: Item): number => {
    const res = a.name.localeCompare(b.name)
    return res === 0 ? a.uniqueName.localeCompare(b.uniqueName) : res
  }

  checkCategories(categories)

  const skipped: string[] = []
  const stale: string[] = []
  const files: [string, string][] = []
  for (const category of Object.keys(categories)) {
    const categoryData = categories[category]
    if (!categoryData) continue
    if (!EMITTED.has(category)) {
      skipped.push(`${category}(${categoryData.length})`)
      continue
    }
    const data = categoryData.sort(sort)
    files.push([fileURLToPath(new URL(`${category}.json`, jsonDir)), JSON.stringify(JSON.parse(stringify(data)))])
  }
  writeAll(files)

  // `All.json` (57 MB) tampoco se emite: es el agregado de todo lo anterior y **nadie lo lee** — el
  // loader lo excluye explícitamente, porque cargarlo duplicaría cada ítem. `i18n.json` (50 MB)
  // igual: el proyecto consume `en` y ningún consumidor pide traducciones.
  // Juntos eran el 72% del raw. Siguen bajándose del export (el fetch trae los 15 idiomas y no es
  // parametrizable sin tocar el clon pristino): lo que se ahorra es disco, no red.

  // El build CONVERGE: dejar de escribir no borra, y el loader lista el directorio — un archivo de
  // un build anterior seguiría cargándose. Sin esto, reducir lo emitido no tendría efecto sobre lo
  // que Project consume hasta un `rm` manual.
  for (const file of await fs.readdir(jsonDir)) {
    if (!file.endsWith('.json')) continue
    const category = file.slice(0, -'.json'.length)
    if (EMITTED.has(category) || category === 'Enemy') continue // Enemy lo escribe el passthrough
    await fs.unlink(new URL(file, jsonDir))
    stale.push(file)
  }

  return { skipped, stale }
}

/**
 * 🚨 `Enemy.json` NO se puede generar: **`ExportEnemies` ya no existe en el export de DE** (los 15
 * endpoints son Customs/Drones/Flavour/FusionBundles/Gear/Keys/Recipes/Regions/RelicArcane/Resources/
 * Sentinels/SortieRewards/Upgrades/Warframes/Weapons). El `case 'Enemies'` del parser de upstream es
 * código muerto, y su `Enemy.json` es un **fósil sin tocar desde 2019-12-04**: el contenido corta en
 * Orb Vallis (54 de Eidolon, 52 de Vallis, **0** de Deimos/Narmer/Zariman/Duviri/1999).
 *
 * Se conserva el contenido y la serialización histórica del raw. El eje enemigo del engine sigue
 * usando datos de 2019; su reemplazo queda diferido al issue #99.
 */
// El snapshot local conserva el fósil; su reemplazo está diferido a #99.
async function passthroughFossilEnemies(): Promise<void> {
  await copyFossilEnemies(new URL('Enemy.json', jsonDir))
}

/**
 * **G-1 — corrige `puncture` ↔ `slash` invertidos.** Primera divergencia deliberada contra el raw de
 * upstream (ver `docs/domains/source/gaps.md` §G-1).
 *
 * El orden canónico de `damagePerShot` es **Impact, Puncture, Slash**, documentado por DE. El
 * `addDamage` del parser desestructura la posición `[1]` como `slash` y la `[2]` como `puncture`, y
 * después arma el objeto por nombre — así que sale cruzado: **486 de 595 armas invertidas, cero
 * correctas** (las demás no son distinguibles: puncture = slash, o ambos en 0). El propio ítem se
 * contradice: su `attacks[0]`, que viene del wiki, trae los valores bien.
 *
 * Se corrige acá y no en el parser porque el parser se **importa** de upstream, no se copia.
 * Idempotente por construcción: opera sobre `damagePerShot`, que es el dato crudo de DE, no sobre el
 * `damage` ya derivado.
 *
 * ⚠️ A partir de este swap `build/diff-raw.mjs` deja de dar diff vacío por diseño. El árbitro de esta
 * etapa es `git diff public/data` (el loader propio ya lo habilita).
 */
function fixPhysicalDamage(categories: Record<string, Item[]>): number {
  let fixed = 0
  const walk = (item: Record<string, unknown>): void => {
    const shot = item.damagePerShot as number[] | undefined
    const damage = item.damage as Record<string, number> | undefined
    if (Array.isArray(shot) && damage) {
      const [, puncture, slash] = shot
      if (damage.puncture !== puncture || damage.slash !== slash) {
        damage.puncture = puncture!
        damage.slash = slash!
        fixed++
      }
    }
    // Los componentes repiten el shape: un componente de arma trae su propio daño.
    // `attacks[]` NO se toca: viene del wiki y ya está bien — de hecho es la evidencia del bug.
    const components = item.components
    if (Array.isArray(components)) for (const sub of components) if (sub && typeof sub === 'object') walk(sub)
  }
  for (const items of Object.values(categories)) for (const item of items) walk(item as never)
  return fixed
}

async function main(): Promise<void> {
  await fs.mkdir(jsonDir, { recursive: true })
  await fs.mkdir(cacheDir, { recursive: true })

  // `failedImage` es el único warning que el parser no rastrea (lo produce saveImages, que no
  // corremos): ver `failed-images.ts`.

  await scraper.checkOriginServerAvailability()
  await hashManager.updateExportCache()

  console.log('· bajando el export…')
  const resources = await scraper.fetchResources()
  const raw: RawItemData = {
    api: resources.en as ApiCategory[],
    manifest: (await scraper.fetchImageManifest()) as ImageManifest,
    drops: [],
    patchlogs: (await scraper.fetchPatchLogs()) as unknown as PatchlogWrap,
    wikia: await scraper.fetchWikiaData(),
    relics: ((await scraper.generateRelicData()) ?? []) as never,
    i18n: resources,
  }

  // Measured before parsing: the parser is free to mutate what it receives.
  const inputs: Record<string, unknown> = {
    ...Object.fromEntries((raw.api as ApiCategory[]).map((chunk) => [`api.${chunk.category}`, chunk.data])),
    ...Object.fromEntries(Object.entries(raw.wikia).map(([name, data]) => [`wikia.${name}`, data])),
    manifest: raw.manifest,
    patchlogs: (raw.patchlogs as unknown as { posts: unknown }).posts,
    relics: raw.relics,
  }
  checkRawInputs(inputs)
  const measured = structuredClone(inputs)

  console.log('· parseando…')
  const parsed = parser.parse(raw)
  parsed.warnings.failedImage = [...FAILED_IMAGES]

  const data = applyCustomCategories(parsed.data)
  // `dedupImageNames` DEBE ver todas las categorías: resuelve colisiones de `imageName` ENTRE ellas.
  dedupImageNames(data, raw.manifest, parsed.warnings, allowedCustomCategories)

  console.log(`· G-1: puncture↔slash corregido en ${fixPhysicalDamage(data)} ítems`)
  console.log(`· G-6: daño imposible quitado en ${dropImpossibleDamage(data)} ítems`)

  const { skipped, stale } = await saveJson(data)
  // El fósil se copia como categoría suelta: el parser no produce la categoría `Enemy`.
  await passthroughFossilEnemies()
  for (const category of EMITTED) measured[`emitted.${category}`] = data[category]
  measured['emitted.Enemy'] = JSON.parse(await fs.readFile(new URL('Enemy.json', jsonDir), 'utf8'))
  await writeInputReport(new URL('reports/inputs-raw.json', dataDir), measured, {
    ...EMPTY_ON_PURPOSE,
    'emitted.Enemy': 'frozen 2019 copy: DE no longer publishes ExportEnemies (#99)',
  })
  await fs.writeFile(new URL('warnings.json', dataDir), stringify(parsed.warnings))
  // El cache que lee el loader (`data/cache`) y el que lee el próximo build (`harvest/data/cache`).
  await fs.writeFile(new URL('.export.json', cacheDir), JSON.stringify(hashManager.exportCache, undefined, 1))
  await hashManager.saveExportCache()
  writeStamp('raw')

  const counts = Object.entries(data)
    .filter(([category]) => EMITTED.has(category))
    .map(([category, items]) => `${category}: ${items.length}`)
    .sort()
  console.log(`✓ data/json — ${counts.length} categorías emitidas`)
  console.log('  ' + counts.join(' · '))
  console.log(`· sin consumidor, no emitidas: ${skipped.sort().join(' · ')}`)
  console.log('· All.json e i18n.json no se emiten (agregado + traducciones, sin consumidor)')
  if (stale.length) console.log(`· purgadas de builds anteriores: ${stale.sort().join(' · ')}`)
}

try {
  await main()
} catch (error) {
  console.error(`✗ raw harvest failed. ${(error as Error).message}`)
  process.exit(1)
}
