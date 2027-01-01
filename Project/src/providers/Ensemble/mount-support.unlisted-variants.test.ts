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
