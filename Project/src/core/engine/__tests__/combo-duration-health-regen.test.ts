/**
 * Combo duration and flat health regen. Wiki rules, not measured in game.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { consume } from '../output/consume';

const source = new NodeAdapter();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const ITEMS = {
  warframe: '/Lotus/Powersuits/Excalibur/Excalibur',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
  companion: '/Lotus/Types/Sentinels/SentinelPowersuits/CarrierPowerSuit',
} as const;
type Channel = keyof typeof ITEMS;

function read(channel: Channel, attribute: string, mounted: [Channel, string][] = [], flags: Record<string, boolean> = {}) {
  const store = new EnsembleStore();
  for (const [slot, item] of Object.entries(ITEMS)) store.setItem(slot as Channel, item);
  mounted.forEach(([slot, name], index) => {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod(slot, index, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  const entities = consume(store.getState(), { flags }).snapshot();
  return entities.find((entity) => entity.channel === channel)!.attributes[attribute]?.final ?? 0;
}

describe('melee combo duration, in seconds', () => {
  const duration = (...mounted: [Channel, string][]) => read('melee', 'WEAPON_ADD_COMBO_DURATION', mounted);

  it.each([
    ['melee', 'Body Count', 12],
    ['melee', 'Gladiator Rush', 6],
    ['warframe', 'Swift Momentum', 6],
    ['warframe', 'Melee Guidance', -6],
    ['melee', 'True Punishment', -2.5],
    ['melee', 'Corrupt Charge', -2.5],
  ] as const)('%s: %s changes it by %d', (slot, name, change) => {
    expect(duration([slot, name])).toBeCloseTo(duration() + change);
  });

  it('starts at the weapon value', () => {
    expect(duration()).toBe(5);
  });

  it('a percentage penalty takes it from the weapon value, not from the added seconds', () => {
    expect(duration(['melee', 'True Punishment'], ['melee', 'Body Count'])).toBeCloseTo(5 + 12 - 2.5);
  });
});

describe('flat health regeneration', () => {
  const regen = (channel: Channel, mounted: [Channel, string][] = [], flags = {}) =>
    read(channel, 'AVATAR_FLAT_HEALTH_REGEN', mounted, flags);

  it.each([
    ['warframe', 'Rejuvenation', 3],
    ['warframe', "Dreamer's Bond", 1.5],
    ['companion', 'Repair Kit', 18],
    ['companion', 'Medi-Pet Kit', 12],
  ] as const)('%s: %s gives %d per second', (slot, name, perSecond) => {
    expect(regen(slot, [[slot, name]])).toBeCloseTo(perSecond);
  });

  it('a companion mod does not heal the Warframe', () => {
    expect(regen('warframe', [['companion', 'Repair Kit']])).toBe(0);
  });

  it('Evasive Recovery waits for a parkour move', () => {
    const mounted: [Channel, string][] = [['warframe', 'Evasive Recovery']];
    expect(regen('warframe', mounted)).toBe(0);
    expect(regen('warframe', mounted, { on_parkour: true })).toBeCloseTo(30);
  });
});
