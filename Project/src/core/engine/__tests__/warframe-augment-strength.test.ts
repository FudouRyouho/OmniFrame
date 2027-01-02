/**
 * Warframe augments whose bonus scales with Ability Strength. Wiki rules, not measured in game.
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

/** No `flags` is static mode: every condition on. */
function read(channel: Channel, attribute: string, equipped: string[], flags?: Record<string, boolean>) {
  const store = new EnsembleStore();
  for (const [slot, item] of Object.entries(ITEMS)) store.setItem(slot as Channel, item);
  equipped.forEach((name, slot) => {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod('warframe', slot, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  const context = flags ? { flags } : undefined;
  const entity = consume(store.getState(), context).snapshot().find((candidate) => candidate.channel === channel)!;
  const node = entity.attributes[attribute];
  return (node?.mods_add_pct ?? 0) + (node?.total_flat ?? 0);
}

/** What the augment adds on top of the same build without it. */
const added = (channel: Channel, attribute: string, augment: string, others: string[] = [], flags?: Record<string, boolean>) =>
  read(channel, attribute, [...others, augment], flags) - read(channel, attribute, others, flags);

// Intensify gives 30% Ability Strength at max rank.
it.each([
  ['Regenerative Molt', 'warframe', 'AVATAR_FLAT_HEALTH_REGEN', 50],
  ['Jet Stream', 'warframe', 'AVATAR_ADD_MOVEMENT_SPEED', 40],
  ['Teeming Virulence', 'primary', 'WEAPON_ADD_CRIT_CHANCE', 200],
  ['Empowered Quiver', 'primary', 'WEAPON_ADD_CRIT_MULT', 100],
  ['Empowered Quiver', 'secondary', 'WEAPON_ADD_CRIT_MULT', 100],
  ['Empowered Quiver', 'melee', 'WEAPON_ADD_CRIT_MULT', 100],
  ['Tharros Lethality', 'primary', 'WEAPON_ADD_CRIT_MULT', 100],
  ['Tharros Lethality', 'secondary', 'WEAPON_ADD_CRIT_MULT', 100],
  ['Tharros Lethality', 'melee', 'WEAPON_ADD_CRIT_MULT', 100],
] as const)('%s on the %s raises %s by %d, scaled by Ability Strength', (augment, channel, attribute, bonus) => {
  expect(added(channel, attribute, augment)).toBeCloseTo(bonus);
  expect(added(channel, attribute, augment, ['Intensify'])).toBeCloseTo(bonus * 1.3);
  expect(added(channel, attribute, augment, [], {})).toBe(0);
});

describe('weapon reach', () => {
  it('Teeming Virulence leaves the secondary and the melee alone', () => {
    expect(added('secondary', 'WEAPON_ADD_CRIT_CHANCE', 'Teeming Virulence')).toBe(0);
    expect(added('melee', 'WEAPON_ADD_CRIT_CHANCE', 'Teeming Virulence')).toBe(0);
  });
});
