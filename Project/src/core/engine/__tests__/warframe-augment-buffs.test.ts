/**
 * Warframe augments that raise a stat of their owner or its weapons. Wiki rules, not measured in game.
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
  primary: '/Lotus/Weapons/Tenno/Rifle/Rifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/Pistol',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
} as const;
type Channel = keyof typeof ITEMS;
const WEAPONS = ['primary', 'secondary', 'melee'] as const;

/** No `flags` is static mode: every condition on and every stack at its cap. */
function read(channel: Channel, attribute: string, augment?: string, flags?: Record<string, boolean>) {
  const store = new EnsembleStore();
  for (const [slot, item] of Object.entries(ITEMS)) store.setItem(slot as Channel, item);
  if (augment) {
    const mod = mods.find((candidate) => candidate.name === augment)!;
    store.setMod('warframe', 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const context = flags ? { flags } : undefined;
  const entity = consume(store.getState(), context).snapshot().find((candidate) => candidate.channel === channel)!;
  const node = entity.attributes[attribute];
  return { percent: node?.mods_add_pct ?? 0, final: node?.final ?? 0 };
}

/** What the augment adds on top of the same build without it. */
const added = (channel: Channel, attribute: string, augment: string, flags?: Record<string, boolean>) => {
  const before = read(channel, attribute, undefined, flags);
  const after = read(channel, attribute, augment, flags);
  return { percent: after.percent - before.percent, final: after.final - before.final };
};

it('Rising Storm adds 10 seconds of melee combo duration', () => {
  expect(added('melee', 'WEAPON_ADD_COMBO_DURATION', 'Rising Storm', {}).final).toBeCloseTo(10);
});

it('Warrior\'s Rest adds 15% Ability Strength', () => {
  expect(added('warframe', 'AVATAR_ADD_ABILITY_STRENGTH', 'Warrior\'s Rest', {}).final).toBeCloseTo(15);
});

it.each([
  ['Gourmand', 'AVATAR_ADD_ARMOUR', 750],
  ['Escape Velocity', 'AVATAR_ADD_MOVEMENT_SPEED', 50],
  ['Hysterical Assault', 'AVATAR_ADD_SPRINT_SPEED', 50],
] as const)('%s raises %s by %d once its condition holds', (augment, attribute, bonus) => {
  const on = added('warframe', attribute, augment);
  expect(on.percent || on.final).toBeCloseTo(bonus);
  const off = added('warframe', attribute, augment, {});
  expect([off.percent, off.final]).toEqual([0, 0]);
});

describe.each([
  ['Smoke Shadow', 150],
  ['Biting Frost', 200],
] as const)('%s', (augment, bonus) => {
  it.each(WEAPONS)(`adds ${bonus}%% crit chance to the %s`, (weapon) => {
    expect(added(weapon, 'WEAPON_ADD_CRIT_CHANCE', augment).percent).toBeCloseTo(bonus);
    expect(added(weapon, 'WEAPON_ADD_CRIT_CHANCE', augment, {}).percent).toBe(0);
  });
});
