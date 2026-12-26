/**
 * Augments de arma con una stat simple: se equipan en su arma y mueven esa stat. Lo que además hace cada
 * uno (curar, aplicar un estado con el disparo alternativo) no está en el motor.
 */
import { describe, expect, it } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { Scene } from '@shared/types/scene';
import { loadEngineData } from '../bootstrap/engine-data';
import { onfoot, RHINO } from '../fixtures/builds';
import { consume } from '../output/consume';

await loadEngineData(new NodeAdapter());

type Channel = 'primary' | 'secondary' | 'melee';

const weaponWith = (channel: Channel, uniqueName: string, mod?: { uniqueName: string; level: number }) => {
  const weapon = { uniqueName, rank: 30, activeProfile: 'base', mods: mod ? { 0: mod } : {} };
  const scene = onfoot({ warframe: { uniqueName: RHINO, rank: 30 }, [channel]: weapon } as Parameters<typeof onfoot>[0]) as Scene;
  return consume(scene, { flags: {} }).snapshot().find((entity) => entity.domain === 'weapon')!;
};

const AUGMENTS: [name: string, channel: Channel, weapon: string, mod: string, level: number, attribute: string, factor: number][] = [
  ['Higasa Serration', 'primary', '/Lotus/Weapons/Tenno/LongGuns/Gunbrella/ShrineMaidenGunbrellaWeapon', '/Lotus/Weapons/Tenno/LongGuns/Gunbrella/ShrineMaidenGunbrellaAugment', 5, 'WEAPON_ADD_DAMAGE', 5.5],
  ['Amanata Pressure', 'melee', '/Lotus/Weapons/Tenno/Melee/Polearms/Naginata/ShrineMaidenNaginataWeapon', '/Lotus/Weapons/Tenno/Melee/Polearms/Naginata/ShrineMaidenNaginataAugment', 5, 'WEAPON_ADD_DAMAGE', 4.3],
  ['Bhisaj-Bal', 'primary', '/Lotus/Weapons/Tenno/Bows/PrimeHuntingBow', '/Lotus/Upgrades/Mods/Rifle/Event/ParisHealOnStatusMod', 5, 'WEAPON_ADD_STATUS_CHANCE', 1.9],
  ['Photon Overcharge', 'primary', '/Lotus/Weapons/Corpus/LongGuns/CrpFreezeRay/CrpFreezeRayRifle', '/Lotus/Upgrades/Mods/Nightwave/GlaxionNightwaveMod', 5, 'WEAPON_ADD_CRIT_MULT', 1.9],
  ['Soaring Truth', 'secondary', '/Lotus/Weapons/Syndicates/RedVeil/Pistols/RVBallistica', '/Lotus/Upgrades/Mods/Syndicate/BallisticaMod', 3, 'WEAPON_ADD_CRIT_CHANCE', 3],
];

describe('augments de arma con una stat simple', () => {
  it.each(AUGMENTS)('%s', (_, channel, weapon, uniqueName, level, attribute, factor) => {
    const base = weaponWith(channel, weapon).attributes[attribute].final;
    expect(base).toBeGreaterThan(0);
    expect(weaponWith(channel, weapon, { uniqueName, level }).attributes[attribute].final).toBeCloseTo(base * factor, 4);
  });
});
