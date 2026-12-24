/** Writes the runtime datasets: all of them, or none (#121). */
import path from 'node:path'
import { InputError, writeAll } from 'omniframe-items/contract'

import type { RuntimeDataArtifacts } from './runtime-data-artifacts.ts'

const COMMAND = 'pnpm run build && pnpm run build:raw'

export function persistArtifacts(outDir: string, artifacts: RuntimeDataArtifacts, spreadApplied: number): void {
  const datasets: [string, object][] = [
    ['warframes.json', artifacts.warframes],
    ['passives.json', artifacts.passivesDb],
    ['weapons.json', artifacts.weapons],
    ['mods.json', artifacts.mods],
    ['arcanes.json', artifacts.arcanes],
    ['companions.json', artifacts.companions],
    ['archwing-weapons.json', artifacts.archwingWeapons],
    ['vehicles.json', artifacts.vehicles],
    ['enemies.json', artifacts.enemies],
  ]

  for (const [name, data] of datasets) {
    if (Object.keys(data).length === 0) throw new InputError('Dataset has zero records', name, COMMAND)
  }
  // Spread comes only from the wiki harvest: none at all means that harvest did not reach us.
  if (spreadApplied === 0) throw new InputError('No attack received spread', 'weapons.json', COMMAND)

  writeAll(datasets.map(([name, data]) => [path.join(outDir, name), JSON.stringify(data, null, 2) + '\n']))
}
