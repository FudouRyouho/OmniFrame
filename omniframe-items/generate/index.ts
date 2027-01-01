/**
 * Genera los datasets de la app a partir del raw: normaliza, arma y escribe.
 *
 * No conoce a la app. Quien llama decide el destino, y las correcciones manuales no pasan por acá.
 */
import fs from 'node:fs'

import Items from 'omniframe-items'

import { assertFreshData } from '../build/lib/stamp.mjs'

import {
  createArcaneNormalizationState,
  reportArcaneNormalizationState,
} from './normalization/arcanes.ts'
import {
  createPolarityNormalizationState,
  reportPolarityNormalizationState,
} from './normalization/polarity.ts'
import {
  createWeaponNormalizationState,
  reportWeaponNormalizationState,
} from './normalization/weapons.ts'
import { persistArtifacts } from './persist-artifacts.ts'
import { dropUnlistedVariants } from './unlisted-variants.ts'
import { addWikiOnlyMods } from './wiki-only-mods.ts'
import {
  buildRuntimeDataArtifacts,
  createEnemyBuildState,
  type EnemyBuildState,
  type GeneratedEnemy,
  type RuntimeDataArtifacts,
  type SourceItem,
} from './runtime-data-artifacts.ts'

export type { RuntimeDataArtifacts, SourceItem, SourcePatchlogLike } from './runtime-data-artifacts.ts'

export function generateDatasets(outDir: string): { sourceItems: SourceItem[]; artifacts: RuntimeDataArtifacts } {
  assertFreshData()
  const items = new Items()
  const wikiOnly = JSON.parse(fs.readFileSync(new URL('../sources/wiki-only-mods.json', import.meta.url), 'utf8')) as { mods: SourceItem[] }
  const unlisted = JSON.parse(fs.readFileSync(new URL('../sources/unlisted-variants.json', import.meta.url), 'utf8')) as { unique_names: string[] }
  const sourceItems = dropUnlistedVariants(addWikiOnlyMods(Array.from(items) as SourceItem[], wikiOnly.mods), unlisted.unique_names)

  const arcaneNormalizationState = createArcaneNormalizationState()
  const weaponNormalizationState = createWeaponNormalizationState()
  const polarityNormalizationState = createPolarityNormalizationState()
  const enemyBuildState = createEnemyBuildState()

  const artifacts = buildRuntimeDataArtifacts({
    sourceItems,
    arcaneNormalizationState,
    weaponNormalizationState,
    polarityNormalizationState,
    enemyBuildState,
  })

  persistArtifacts(outDir, artifacts, weaponNormalizationState.spreadApplied)

  console.log(`✓ warframes.json — ${artifacts.warframes.length} warframes`)
  reportPolarityNormalizationState(polarityNormalizationState)

  console.log(`✓ weapons.json — ${artifacts.weapons.length} weapons`)
  reportWeaponNormalizationState(weaponNormalizationState, items.harvestedSpread)

  console.log(`✓ mods.json — ${artifacts.mods.length} mods (sin las variantes rotas)`)

  console.log(`✓ arcanes.json — ${artifacts.arcanes.length} arcanos`)
  reportArcaneNormalizationState(arcaneNormalizationState)

  console.log(`✓ companions.json — ${artifacts.companions.length} companions`)

  console.log(`✓ archwing-weapons.json — ${artifacts.archwingWeapons.length} archwing weapons`)

  console.log(
    `✓ vehicles.json — ${artifacts.vehicles.length} vehicles (${artifacts.necramechCount} necramechs, ${artifacts.archwingCount} archwings)`,
  )

  console.log(`✓ enemies.json — ${artifacts.enemies.length} enemigos`)
  reportEnemyBuildState(artifacts.enemies, enemyBuildState)

  return { sourceItems, artifacts }
}

/**
 * Resumen del eje enemigo: reparto de facciones + censo de descartes de la cosecha wiki.
 *
 * El **reparto de facciones no es adorno**: es el instrumento que destapó `OQ-DATA-15` (un `Rifle: 14`
 * en esta línea = el matcher por substring de upstream volvió a contaminar `type`). La cascada lo
 * absorbe hoy, pero si aparece una facción que no debería existir, se ve acá y no seis meses después.
 */
function reportEnemyBuildState(enemies: GeneratedEnemy[], state: EnemyBuildState): void {
  const byFaction: Record<string, number> = {}
  for (const enemy of enemies) byFaction[enemy.faction] = (byFaction[enemy.faction] ?? 0) + 1
  const harvestedCount = enemies.filter((e) => e.base_level > 1 || e.eximus_health || e.weakpoints).length

  console.log(`  · facciones: ${JSON.stringify(byFaction)}`)
  console.log(`  · con cosecha wiki: ${harvestedCount} · weakpoints: ${enemies.filter((e) => e.weakpoints).length}`)
  if (!state.droppedMultis.length) return
  console.log(`  · multis no parseables (descartados): ${state.droppedMultis.length}`)
  for (const entry of state.droppedMultis) console.log(`    · ${entry}`)
}
