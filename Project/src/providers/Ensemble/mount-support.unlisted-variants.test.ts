/**
 * Las copias que la wiki no lista salen del catálogo, y el mod original calcula a rango máximo (#270).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport } from './mount-support';

const source = new NodeAdapter();
const mountSupport = createMountSupport();
let mods: { name: string; unique_name: string; stats: { rank: number; level_stats?: unknown[] } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const MODS = '/Lotus/Upgrades/Mods';

describe('copias que la wiki no lista', () => {
  it('ya no están en el catálogo', () => {
    expect(mods.filter((mod) => mod.unique_name.includes('/Intermediate/'))).toEqual([]);
    expect(mods.map((mod) => mod.name)).not.toContain('Primed Blunderbuss');
  });

  it.each([
    ['Rifle/WeaponRecoilReductionMod', 'primary', '/Lotus/Weapons/Tenno/Rifle/Rifle'],
    ['Pistol/WeaponRecoilReductionMod', 'secondary', '/Lotus/Weapons/Tenno/Pistol/HeavyPistol'],
  ] as const)('%s calcula a rango máximo', (path, slot, bearer) => {
    const mod = mods.find((m) => m.unique_name === `${MODS}/${path}`)!;
    expect(mod.stats.rank).toBe(3);
    expect(mountSupport(bearer, { kind: 'mod', slot, uniqueName: mod.unique_name, level: mod.stats.rank })).toBe('computed');
  });
});

// Same-named copies outside the Intermediate and Expert paths; pending an in-game look (#272).
describe('homónimos que la wiki no lista', () => {
  it.each([
    ['Adaptation', `${MODS}/Warframe/AvatarResistanceOnDamageMod`],
    ['Health Conversion', `${MODS}/Warframe/HealthPickupGivesArmourMod`],
    ['Pressure Point', `${MODS}/Melee/WeaponMeleeDamageMod`],
  ])('de %s queda sólo el mod listado', (name, uniqueName) => {
    const names = mods.filter((mod) => mod.name === name && !mod.unique_name.includes('/PvPMods/'));
    expect(names.map((mod) => mod.unique_name)).toEqual([uniqueName]);
  });
});
