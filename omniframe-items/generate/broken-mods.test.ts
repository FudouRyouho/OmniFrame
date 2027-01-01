/** The broken variants of a mod never reach the dataset (#145). */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createArcaneNormalizationState } from './normalization/arcanes.ts'
import { createPolarityNormalizationState } from './normalization/polarity.ts'
import { createWeaponNormalizationState } from './normalization/weapons.ts'
import { buildRuntimeDataArtifacts, createEnemyBuildState, type SourceItem } from './runtime-data-artifacts.ts'

const mod = (uniqueName: string, isFlawed?: boolean) => ({ uniqueName, name: uniqueName, category: 'Mods', isFlawed }) as SourceItem

describe('broken mods', () => {
  it('drops what the wiki flags as Flawed and every Beginner variant', () => {
    const { mods } = buildRuntimeDataArtifacts({
      sourceItems: [mod('/Mods/Rifle/Full'), mod('/Mods/Rifle/Flagged', true), mod('/Mods/Rifle/Beginner/Unflagged')],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    assert.deepEqual(mods.map((item) => item.unique_name), ['/Mods/Rifle/Full'])
  })
})
