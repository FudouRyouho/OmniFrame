/**
 * Datos que faltan: lo que un override corrige y ya no existe, y las habilidades sin ficha o sin stats (#102).
 *
 * Un faltante no detiene la generación. Se lista con nombre y queda en el informe versionado, para que
 * tenga su issue en vez de perderse en silencio.
 */
import fs from 'node:fs/promises'
import path from 'node:path'

import { toOverrideAbilityId } from '../../src/shared/data/ability-id.ts'
import type { RuntimeDataArtifacts } from './runtime-data-artifacts.ts'

export interface DataGap {
  kind: 'override-without-item' | 'override-without-attack' | 'ability-without-entry' | 'ability-without-stats'
  file: string
  id: string
  name: string
}

type OverrideFile = Record<string, unknown>
export type OverrideFiles = Record<OverrideFileName, OverrideFile>

const OVERRIDE_FILES = [
  'weapon-stats', 'mod-stats', 'arcane-stats', 'passives-stats', 'enemy-stats', 'incarnon-evolutions', 'ability-stats',
] as const
type OverrideFileName = (typeof OVERRIDE_FILES)[number]

/** Un override ilegible sí es un error: se lee antes de escribir ningún dataset. */
export async function readOverrides(dataDir: string): Promise<OverrideFiles> {
  const entries = await Promise.all(
    OVERRIDE_FILES.map(async (name) => {
      const file = `${name}.override.json`
      try {
        return [name, JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8'))] as const
      } catch (error) {
        throw new Error(`${file}: ${(error as Error).message}`)
      }
    }),
  )
  return Object.fromEntries(entries) as OverrideFiles
}

/** Las claves con `_` o `$` son notas y metadatos, no ítems. */
const entriesOf = (file: OverrideFile) => Object.entries(file).filter(([key]) => !/^[_$]/.test(key))

const nameOf = (entry: unknown, id: string): string => {
  const { name, _name } = (entry ?? {}) as { name?: string; _name?: string }
  return name ?? _name ?? id.split('/').pop()!
}

export function findDataGaps(
  overrides: OverrideFiles,
  artifacts: Pick<RuntimeDataArtifacts, 'warframes' | 'weapons' | 'archwingWeapons' | 'mods' | 'arcanes' | 'passivesDb' | 'enemies'>,
): DataGap[] {
  const gaps: DataGap[] = []
  const idsOf = (items: Array<{ unique_name: string }>) => new Set(items.map((item) => item.unique_name))
  const weapons = new Map([...artifacts.weapons, ...artifacts.archwingWeapons].map((weapon) => [weapon.unique_name, weapon]))

  for (const [id, entry] of entriesOf(overrides['weapon-stats'])) {
    const file = 'weapon-stats.override.json'
    const weapon = weapons.get(id)
    if (!weapon) {
      gaps.push({ kind: 'override-without-item', file, id, name: nameOf(entry, id) })
      continue
    }
    const attacks = new Set((weapon.stats.attacks ?? []).map((attack) => attack.name))
    for (const attack of Object.keys((entry as { attacks?: object }).attacks ?? {})) {
      if (!attacks.has(attack)) gaps.push({ kind: 'override-without-attack', file, id, name: `${weapon.name} — ${attack}` })
    }
  }

  const itemsByFile: Array<[OverrideFileName, Set<string>]> = [
    ['mod-stats', idsOf(artifacts.mods)],
    ['arcane-stats', idsOf(artifacts.arcanes)],
    ['passives-stats', new Set(Object.keys(artifacts.passivesDb))],
    ['enemy-stats', idsOf(artifacts.enemies)],
  ]
  for (const [name, ids] of itemsByFile) {
    for (const [id, entry] of entriesOf(overrides[name])) {
      if (!ids.has(id)) gaps.push({ kind: 'override-without-item', file: `${name}.override.json`, id, name: nameOf(entry, id) })
    }
  }

  for (const [key, entry] of entriesOf(overrides['incarnon-evolutions'])) {
    const { weapons: target } = entry as { weapons: string | Record<string, string> }
    for (const id of typeof target === 'string' ? [target] : Object.values(target)) {
      if (!weapons.has(id)) gaps.push({ kind: 'override-without-item', file: 'incarnon-evolutions.override.json', id, name: key })
    }
  }

  const abilityEntries = overrides['ability-stats']
  const reported = new Set<string>()
  for (const warframe of artifacts.warframes) {
    for (const { unique_name: id } of warframe.abilities) {
      if (reported.has(id)) continue
      reported.add(id)
      const entry = (abilityEntries[id] ?? abilityEntries[toOverrideAbilityId(id)]) as { groups?: unknown[] } | undefined
      if (entry?.groups?.length) continue
      gaps.push({
        kind: entry ? 'ability-without-stats' : 'ability-without-entry',
        file: 'ability-stats.override.json',
        id,
        name: `${warframe.name} — ${nameOf(entry, id)}`,
      })
    }
  }

  return gaps
}

const MESSAGES: Record<DataGap['kind'], string> = {
  'override-without-item': 'overrides de ítems que ya no existen',
  'override-without-attack': 'overrides de ataques que ya no existen',
  'ability-without-entry': 'habilidades sin ficha',
  'ability-without-stats': 'habilidades con ficha pero sin stats',
}

export function reportDataGaps(gaps: DataGap[]): void {
  if (gaps.length === 0) return
  console.warn(`⚠️  datos faltantes: ${gaps.length}. La generación sigue; cada uno necesita su issue.`)
  for (const [kind, message] of Object.entries(MESSAGES)) {
    const found = gaps.filter((gap) => gap.kind === kind)
    if (found.length === 0) continue
    console.warn(`  · ${message}: ${found.length}`)
    for (const gap of found) console.warn(`    · ${gap.name} (${gap.file})`)
  }
}
