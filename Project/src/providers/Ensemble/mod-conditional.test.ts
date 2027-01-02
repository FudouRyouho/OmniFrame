/**
 * Conditional mods whose bonus lands on an attribute the engine has: nothing at rest, the card value
 * with the condition on or the stacks full.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

const source = new NodeAdapter();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const FRAME = '/Lotus/Powersuits/Excalibur/Excalibur';
const SWORD = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';

/** The node of `attribute` on `slot`, with the mod mounted or not and the given context. */
function read(slot: 'warframe' | 'melee', attribute: string, name?: string, flags?: Record<string, boolean>) {
  const store = new EnsembleStore();
  store.setItem(slot, slot === 'warframe' ? FRAME : SWORD);
  if (name) {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod(slot, 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const entity = consume(store.getState(), flags && { flags }).snapshot().find((candidate) => candidate.channel === slot)!;
  return entity.attributes[attribute as keyof typeof entity.attributes]!.final;
}

describe('conditional mods', () => {
  it.each([
    ['Growing Power', 'AVATAR_ADD_ABILITY_STRENGTH', 'on_status_proc', 25],
    ['Evasive Recovery', 'AVATAR_ADD_ARMOUR', 'on_parkour', 450],
  ])('%s adds its bonus only with its condition on', (name, attribute, condition, bonus) => {
    const bare = read('warframe', attribute, undefined, {});
    expect(read('warframe', attribute, name, {})).toBe(bare);
    expect(read('warframe', attribute, name, { [condition]: true })).toBeCloseTo(bare + bonus);
  });

  it.each([
    ['Health Conversion', 'warframe', 'AVATAR_ADD_ARMOUR', 1350],
    ['Spring-Loaded Blade', 'melee', 'WEAPON_ADD_RANGE', 2],
  ] as const)('%s adds flat per stack: nothing at rest, all of them when the stacks are full', (name, slot, attribute, bonus) => {
    const bare = read(slot, attribute, undefined, {});
    expect(read(slot, attribute, name, {})).toBe(bare);
    // Without a context the static mode fills every stacking buff.
    expect(read(slot, attribute, name)).toBeCloseTo(bare + bonus);
  });
});
