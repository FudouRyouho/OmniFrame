/**
 * Warframe augments whose stacks scale with Ability Strength, some up to a cap that does not.
 * Wiki rules, not measured in game.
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

const modNamed = (name: string) => mods.find((candidate) => candidate.name === name)!;

interface Context { flags: Record<string, boolean>; variables?: Record<string, number> }

/** No context is static mode: every condition on and every stack at its cap. */
function read(channel: Channel, attribute: string, equipped: string[], context?: Context) {
  const store = new EnsembleStore();
  for (const [slot, item] of Object.entries(ITEMS)) store.setItem(slot as Channel, item);
  equipped.forEach((name, slot) => {
    const mod = modNamed(name);
    store.setMod('warframe', slot, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  const entity = consume(store.getState(), context).snapshot().find((candidate) => candidate.channel === channel)!;
  const node = entity.attributes[attribute];
  return (node?.mods_add_pct ?? 0) + (node?.total_flat ?? 0);
}

/** What the augment adds on top of the same build without it. */
const added = (channel: Channel, attribute: string, augment: string, others: string[] = [], context?: Context) =>
  read(channel, attribute, [...others, augment], context) - read(channel, attribute, others, context);

// Intensify gives 30% Ability Strength at max rank.
const STRONGER = ['Intensify'];

it.each([
  ['Razorwing Blitz', 'warframe', 'AVATAR_ADD_MOVEMENT_SPEED', 100],
  ['Razorwing Blitz', 'warframe', 'AVATAR_ADD_SPRINT_SPEED', 100],
  ['Parasitic Vitality', 'warframe', 'AVATAR_ADD_HEALTH_MAX', 800],
  ['Thrall Pact', 'primary', 'WEAPON_ADD_DAMAGE', 175],
] as const)('%s at full stacks raises %s %s by %d, scaled by Ability Strength', (augment, channel, attribute, bonus) => {
  expect(added(channel, attribute, augment)).toBeCloseTo(bonus);
  expect(added(channel, attribute, augment, STRONGER)).toBeCloseTo(bonus * 1.3);
  expect(added(channel, attribute, augment, [], { flags: {} })).toBe(0);
});

describe.each([
  ['Sonic Siphon', 'warframe', 'AVATAR_ADD_ARMOUR', 50, 1500],
  ['Critical Surge', 'primary', 'WEAPON_ADD_CRIT_CHANCE', 10, 250],
  ['Airburst Rounds', 'secondary', 'WEAPON_ADD_DAMAGE', 40, 500],
] as const)('%s', (augment, channel, attribute, perStack, cap) => {
  const stacks = (count: number): Context => ({
    flags: {}, variables: { [`stack_decay:${modNamed(augment).unique_name}`]: count },
  });

  it(`adds ${perStack} per stack, scaled by Ability Strength`, () => {
    expect(added(channel, attribute, augment, [], stacks(5))).toBeCloseTo(perStack * 5);
    expect(added(channel, attribute, augment, STRONGER, stacks(5))).toBeCloseTo(perStack * 5 * 1.3);
  });

  it(`stops at ${cap}, which Ability Strength does not raise`, () => {
    expect(added(channel, attribute, augment)).toBeCloseTo(cap);
    expect(added(channel, attribute, augment, STRONGER)).toBeCloseTo(cap);
  });
});
