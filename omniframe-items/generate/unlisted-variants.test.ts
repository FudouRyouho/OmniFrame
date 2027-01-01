/** The variants the wiki does not list, and the max rank a mod really has (#270). */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createArcaneNormalizationState } from './normalization/arcanes.ts'
import { createPolarityNormalizationState } from './normalization/polarity.ts'
import { createWeaponNormalizationState } from './normalization/weapons.ts'
import { buildRuntimeDataArtifacts, createEnemyBuildState, type SourceItem } from './runtime-data-artifacts.ts'
import { dropUnlistedVariants } from './unlisted-variants.ts'

const mod = (uniqueName: string, extra: Partial<SourceItem> = {}) => ({ uniqueName, name: uniqueName, category: 'Mods', ...extra }) as SourceItem
const levels = (count: number) => Array.from({ length: count }, () => ({ stats: ['+1'] }))

describe('unlisted variants', () => {
  it('drops the listed names and keeps the rest', () => {
    const kept = dropUnlistedVariants([mod('/Mods/Rifle/Full'), mod('/Mods/Rifle/Expert/Copy')], ['/Mods/Rifle/Expert/Copy'])
    assert.deepEqual(kept.map((item) => item.uniqueName), ['/Mods/Rifle/Full'])
  })
})

describe('mod max rank', () => {
  it('never exceeds the ranks that have text, unless the text is a single one', () => {
    const { mods } = buildRuntimeDataArtifacts({
      sourceItems: [
        mod('/Mods/Shrunk', { fusionLimit: 5, levelStats: levels(4) }),
        mod('/Mods/OneText', { fusionLimit: 3, levelStats: levels(1) }),
        mod('/Mods/Fine', { fusionLimit: 5, levelStats: levels(6) }),
      ],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    assert.deepEqual(mods.map((item) => item.stats.rank), [3, 3, 5])
  })
})
