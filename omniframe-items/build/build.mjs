// build.mjs — orquestador de cosecha de omniframe-items.
//
// Corre los scrapers de módulos Lua de la wiki que el upstream nuevo (pristino) no
// aprovecha, y deja el resultado cacheado en data/*.json. El runtime (enrich.mjs)
// lo mergea sobre el output de la base por uniqueName. Refrescar = `npm run build`.
//
// Habilidades: array de abilities (merge por ability.uniqueName).
// Weapon/Mod/Warframe/Arcane: mapas uniqueName→{campos perdidos} (merge quirúrgico).
// Mañana: enemigos (fase 2, OQ-DATA-16).
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import AbilityScraper from './wikia/AbilityScraper.mjs'
import WeaponScraper from './wikia/WeaponScraper.mjs'
import ModScraper from './wikia/ModScraper.mjs'
import WarframeScraper from './wikia/WarframeScraper.mjs'
import ArcaneScraper from './wikia/ArcaneScraper.mjs'
import EnemyScraper from './wikia/EnemyScraper.mjs'
import StanceScraper from './wikia/StanceScraper.mjs'
import { writeInputReport } from './lib/input-shape.mjs'
import { writeStamp } from './lib/stamp.mjs'
import { WIKI_SHAPES, checkShape, writeAll } from '../contract.mjs'

const dataDir = new URL('../data/', import.meta.url)
const inputs = {}
const files = []

async function harvest(label, name, scraper) {
  const result = await scraper.scrape()
  const file = fileURLToPath(new URL(`${name}.json`, dataDir))
  checkShape(result, WIKI_SHAPES[name], file, 'pnpm run build')
  inputs[`wiki.${name}`] = result
  files.push([file, `${JSON.stringify(result, null, 2)}\n`])
  console.log(`✓ ${name} — ${Object.keys(result).length} ${label}`)
}

try {
  await mkdir(dataDir, { recursive: true })
  await harvest('habilidades', 'abilities', new AbilityScraper())
  await harvest('armas (weaponClass/attackSpread)', 'weapons', new WeaponScraper())
  await harvest('mods (upgradeTypes…)', 'mods', new ModScraper())
  await harvest('warframes (playstyle…)', 'warframes', new WarframeScraper())
  await harvest('arcanos (upgradeTypes)', 'arcanes', new ArcaneScraper())
  await harvest('enemigos (baseLevel/multis…)', 'enemies', new EnemyScraper())
  await harvest('combos sin stance (por tipo de melee)', 'stances', new StanceScraper())
  // Nothing reaches disk until every source has passed.
  writeAll(files)
  writeStamp('wiki')
  await writeInputReport(new URL('reports/inputs-wiki.json', dataDir), inputs)
} catch (error) {
  console.error(`✗ wiki harvest failed, previous files kept. ${error.message}`)
  process.exitCode = 1
}
