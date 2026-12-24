/**
 * @domain Tooling / Cobertura del spread cosechado
 *
 * Un spread que no aterriza no rompe nada visible: simplemente no está. Cada spread cosechado tiene
 * que terminar en un ataque o aparecer en el reporte con su motivo (#103).
 */
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock, type Mock } from 'node:test'

import { createArcaneNormalizationState } from './normalization/arcanes.ts'
import { createPolarityNormalizationState } from './normalization/polarity.ts'
import { createWeaponNormalizationState, reportWeaponNormalizationState } from './normalization/weapons.ts'
import {
  buildRuntimeDataArtifacts,
  createEnemyBuildState,
  type SourceItem,
} from './runtime-data-artifacts.ts'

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

const printed = (fn: typeof console.log) => (fn as Mock<typeof console.log>).mock.calls.flatMap((call) => call.arguments).map(String)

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
    log: printed(console.log).join('\n'),
    warnings: printed(console.warn),
  }
}

describe('cobertura del spread cosechado', () => {
  beforeEach(() => {
    mock.method(console, 'log', () => {})
    mock.method(console, 'warn', () => {})
  })
  afterEach(() => mock.restoreAll())

  it('informa cada spread sin receptor con su motivo', () => {
    const { log, warnings } = report([RIFLE, PRISM, TURRET], { total: 4, withoutItem: WITHOUT_ITEM })
    assert.deepEqual(warnings, [
      '[generate-data][weapons] ⚠️ 1 spread sin ataque que lo reciba:\n  · Prism :: Direct Hit',
      '[generate-data][weapons] ⚠️ 1 spread de ítems que no se emiten como arma:\n  · Photor :: Normal Attack',
      '[generate-data][weapons] ⚠️ 1 spread de armas que la fuente no trae:\n  · /ExaltedBow :: Charged Shot',
    ])
    assert.ok(log.includes('spread cosechado: 4 · aplicado: 1 · sin receptor: 3'), log)
  })

  it('no avisa nada cuando todo aterriza', () => {
    const { log, warnings } = report([RIFLE], { total: 1, withoutItem: [] })
    assert.deepEqual(warnings, [])
    assert.ok(log.includes('spread cosechado: 1 · aplicado: 1 · sin receptor: 0'), log)
  })

  it('denuncia la diferencia si aparece otra vía por la que se pierdan', () => {
    const { warnings } = report([RIFLE], { total: 3, withoutItem: [] })
    assert.deepEqual(warnings, ['[generate-data][weapons] ⚠️ el spread no cierra: 3 cosechados, 1 con destino conocido'])
  })
})
