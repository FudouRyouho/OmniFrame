/**
 * @domain Tooling / Cobertura del spread cosechado
 *
 * Un spread que no aterriza no rompe nada visible: simplemente no está. Cada spread cosechado tiene
 * que terminar en un ataque o aparecer en el reporte con su motivo (#103).
 */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createArcaneNormalizationState } from '../normalization/arcanes.ts'
import { createPolarityNormalizationState } from '../normalization/polarity.ts'
import { createWeaponNormalizationState, reportWeaponNormalizationState } from '../normalization/weapons.ts'
import {
  buildRuntimeDataArtifacts,
  createEnemyBuildState,
  type SourceItem,
} from '../pipeline/runtime-data-artifacts.ts'

const cone = { min: 1, max: 2 }

const RIFLE: SourceItem = {
  uniqueName: '/Rifle', name: 'Rifle', category: 'Primary', productCategory: 'LongGuns',
  attacks: [{ name: 'Normal Attack', damage: { impact: 1 } }], attackSpread: { 'Normal Attack': cone },
}
const PRISM: SourceItem = {
  uniqueName: '/Prism', name: 'Prism', category: 'Misc', productCategory: 'Pistols',
  attacks: [], attackSpread: { 'Direct Hit': cone },
}
const TURRET: SourceItem = {
  uniqueName: '/Turret', name: 'Photor', category: 'Misc', productCategory: 'CrewShipWeapons',
  attackSpread: { 'Normal Attack': cone },
}
const WITHOUT_ITEM = [{ uniqueName: '/ExaltedBow', attack: 'Charged Shot' }]

function report(sourceItems: SourceItem[], harvested: { total: number; withoutItem: typeof WITHOUT_ITEM }) {
  const state = createWeaponNormalizationState()
  buildRuntimeDataArtifacts({
    sourceItems,
    arcaneNormalizationState: createArcaneNormalizationState(),
    weaponNormalizationState: state,
    polarityNormalizationState: createPolarityNormalizationState(),
    enemyBuildState: createEnemyBuildState(),
  })
  reportWeaponNormalizationState(state, harvested)
  return {
    log: vi.mocked(console.log).mock.calls.flat().join('\n'),
    warnings: vi.mocked(console.warn).mock.calls.flat().map(String),
  }
}

describe('cobertura del spread cosechado', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('informa cada spread sin receptor con su motivo', () => {
    const { log, warnings } = report([RIFLE, PRISM, TURRET], { total: 4, withoutItem: WITHOUT_ITEM })
    expect(warnings).toEqual([
      '[generate-data][weapons] ⚠️ 1 spread sin ataque que lo reciba:\n  · Prism :: Direct Hit',
      '[generate-data][weapons] ⚠️ 1 spread de ítems que no se emiten como arma:\n  · Photor :: Normal Attack',
      '[generate-data][weapons] ⚠️ 1 spread de armas que la fuente no trae:\n  · /ExaltedBow :: Charged Shot',
    ])
    expect(log).toContain('spread cosechado: 4 · aplicado: 1 · sin receptor: 3')
  })

  it('no avisa nada cuando todo aterriza', () => {
    const { log, warnings } = report([RIFLE], { total: 1, withoutItem: [] })
    expect(warnings).toEqual([])
    expect(log).toContain('spread cosechado: 1 · aplicado: 1 · sin receptor: 0')
  })

  it('denuncia la diferencia si aparece otra vía por la que se pierdan', () => {
    const { warnings } = report([RIFLE], { total: 3, withoutItem: [] })
    expect(warnings).toEqual(['[generate-data][weapons] ⚠️ el spread no cierra: 3 cosechados, 1 con destino conocido'])
  })
})
