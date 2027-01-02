/**
 * @domain Tooling / Weapon type
 *
 * `type` names the weapon type inside its `kind`. The parser inherited from warframe-items only says `Melee` (or a wrong `Rifle`) for a
 * melee, so the wiki class replaces it; other kinds already carry a usable type (#208, #157).
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { createArcaneNormalizationState } from './normalization/arcanes.ts'
import { createPolarityNormalizationState } from './normalization/polarity.ts'
import { createWeaponNormalizationState } from './normalization/weapons.ts'
import {
  buildRuntimeDataArtifacts,
  createEnemyBuildState,
  type SourceItem,
} from './runtime-data-artifacts.ts'

function typesOf(sourceItems: SourceItem[]) {
  const { weapons } = buildRuntimeDataArtifacts({
    sourceItems,
    arcaneNormalizationState: createArcaneNormalizationState(),
    weaponNormalizationState: createWeaponNormalizationState(),
    polarityNormalizationState: createPolarityNormalizationState(),
    enemyBuildState: createEnemyBuildState(),
  })
  return Object.fromEntries(weapons.map((weapon) => [weapon.name, { type: weapon.type, tags: weapon.tags }]))
}

const melee = (name: string, type: string, weaponClass?: string): SourceItem => ({
  uniqueName: `/${name}`, name, category: 'Melee', productCategory: 'Melee', type, attacks: [],
  ...(weaponClass ? { weaponClass } : {}),
}) as SourceItem

describe('weapon type', () => {
  it('uses the wiki class as the type of a melee', () => {
    const types = typesOf([melee('Caustacyst', 'Melee', 'Scythe'), melee('Paracesis', 'Rifle', 'Heavy Blade')])
    assert.equal(types.Caustacyst.type, 'Scythe')
    assert.equal(types.Paracesis.type, 'Heavy Blade')
    assert.ok(types.Caustacyst.tags.includes('polearm'), 'tags keep their previous grouping')
  })

  it('keeps the source type of a melee the wiki does not list', () => {
    assert.equal(typesOf([melee('Unlisted', 'Melee')]).Unlisted.type, 'Melee')
  })

  it('takes the wiki class for a gun the source files under another type, and its compatibility tags', () => {
    const gun = (name: string, type: string, weaponClass: string): SourceItem => ({
      uniqueName: `/${name}`, name, category: 'Primary', productCategory: 'LongGuns', type, attacks: [],
      weaponClass, compatibilityTags: ['PROJECTILE'],
    }) as SourceItem
    const { weapons } = buildRuntimeDataArtifacts({
      sourceItems: [gun('Buzlok', 'Sniper', 'Rifle'), gun('Perigale Prime', 'Rifle', 'Sniper Rifle'), gun('Zhuge', 'Rifle', 'Crossbow')],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    assert.deepEqual(weapons.map((weapon) => weapon.type), ['Rifle', 'Sniper', 'Rifle'])
    assert.deepEqual(weapons[0].compatibility_tags, ['PROJECTILE'])
  })

  it('keeps the source type of an arch-melee, where the wiki only repeats the slot', () => {
    const blade = {
      uniqueName: '/Centaur', name: 'Centaur', category: 'Arch-Melee', productCategory: 'SpaceMelee',
      type: 'Arch-Melee', weaponClass: 'Archmelee', attacks: [],
    } as SourceItem
    const { archwingWeapons } = buildRuntimeDataArtifacts({
      sourceItems: [blade],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    assert.equal(archwingWeapons[0]?.type, 'Arch-Melee')
  })

  it('keeps the source type outside melee', () => {
    const rifle = {
      uniqueName: '/Braton', name: 'Braton', category: 'Primary', productCategory: 'LongGuns',
      type: 'Rifle', weaponClass: 'Assault Rifle', attacks: [],
    } as SourceItem
    assert.equal(typesOf([rifle]).Braton.type, 'Rifle')
  })

  it('publishes the stanceless multiplier in the stats of a melee that has one', () => {
    const blade = { ...melee('Caustacyst', 'Melee', 'Scythe'), stancelessMultiplier: 2 } as SourceItem
    const { weapons } = buildRuntimeDataArtifacts({
      sourceItems: [blade, melee('Unlisted', 'Melee')],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    const stats = Object.fromEntries(weapons.map((weapon) => [weapon.name, weapon.stats]))
    assert.equal(stats.Caustacyst?.stanceless_multiplier, 2)
    assert.equal(stats.Unlisted?.stanceless_multiplier, undefined)
  })
})

describe('weapon variant family', () => {
  it('is written from the wiki field and left out without it', () => {
    const { weapons } = buildRuntimeDataArtifacts({
      sourceItems: [
        { uniqueName: '/Mk1Furis', name: 'Mk1-Furis', category: 'Secondary', productCategory: 'Pistols', type: 'Pistol', attacks: [], variantFamily: 'Furis' } as SourceItem,
        { uniqueName: '/Other', name: 'Other', category: 'Secondary', productCategory: 'Pistols', type: 'Pistol', attacks: [] } as SourceItem,
      ],
      arcaneNormalizationState: createArcaneNormalizationState(),
      weaponNormalizationState: createWeaponNormalizationState(),
      polarityNormalizationState: createPolarityNormalizationState(),
      enemyBuildState: createEnemyBuildState(),
    })
    const byName = Object.fromEntries(weapons.map((weapon) => [weapon.name, weapon]))
    assert.equal(byName['Mk1-Furis'].variant_family, 'Furis')
    assert.ok(!('variant_family' in byName.Other))
  })
})
