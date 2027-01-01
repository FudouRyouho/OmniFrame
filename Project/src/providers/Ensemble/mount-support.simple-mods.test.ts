/**
 * Los mods de un solo stat que tenían texto y no tenían dato: con el dato cargado, el motor los computa.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport } from './mount-support';

const source = new NodeAdapter();
const mountSupport = createMountSupport();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const RIFLE = '/Lotus/Weapons/Tenno/Rifle/Rifle';

describe('mods de un solo stat', () => {
  it.each([
    ['Sensate Rounds', 'primary', RIFLE],
    ['Sensate Shot', 'secondary', '/Lotus/Weapons/Tenno/Pistol/HeavyPistol'],
    ['Sensate Strike', 'melee', '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword'],
  ] as const)('%s suma daño Tau', (name, slot, bearer) => {
    const mod = mods.find((m) => m.name === name)!;
    expect(mountSupport(bearer, { kind: 'mod', slot, uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 })).toBe('computed');
  });
});
