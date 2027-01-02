/**
 * Auras, exilus and set mods that only needed data. Wiki rules, not measured in game.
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
  primary: '/Lotus/Weapons/Tenno/Rifle/TennoSniperRifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
} as const;
type Channel = keyof typeof ITEMS;

function build(flags: Record<string, boolean>, name?: string, slot: Channel = 'warframe') {
  const store = new EnsembleStore();
  for (const [channel, item] of Object.entries(ITEMS)) store.setItem(channel as Channel, item);
  if (name) {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod(slot, 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const entities = consume(store.getState(), { flags }).snapshot();
  return (channel: Channel, attribute: string) =>
    entities.find((e) => e.channel === channel)!.attributes[attribute]?.final ?? 0;
}

describe('warframe mods that add to the Warframe or its weapons', () => {
  it.each([
    ['Anchored Glide', 'warframe', 'AVATAR_ADD_ABILITY_STRENGTH', 15],
    ['Controlled Slide', 'warframe', 'AVATAR_ADD_ABILITY_STRENGTH', 15],
    ['Power Donation', 'warframe', 'AVATAR_ADD_ABILITY_STRENGTH', -30],
    ["Dreamer's Bond", 'warframe', 'AVATAR_FLAT_ENERGY_REGEN', 0.3],
  ] as const)('%s changes %s %s by %d', (name, channel, attribute, change) => {
    expect(build({}, name)(channel, attribute)).toBeCloseTo(build({})(channel, attribute) + change);
  });

  it.each(['primary', 'secondary', 'melee'] as const)('Elemental Focus adds status chance to the %s', (channel) => {
    const attribute = 'WEAPON_ADD_STATUS_CHANCE';
    expect(build({}, 'Elemental Focus')(channel, attribute)).toBeCloseTo(build({})(channel, attribute) * 1.12);
  });

  it('Energy Conversion waits for an energy orb', () => {
    const attribute = 'AVATAR_ADD_ABILITY_STRENGTH';
    const orb = { on_energy_orb_pickup: true };
    expect(build({}, 'Energy Conversion')('warframe', attribute)).toBeCloseTo(build({})('warframe', attribute));
    expect(build(orb, 'Energy Conversion')('warframe', attribute)).toBeCloseTo(build(orb)('warframe', attribute) + 50);
  });
});

describe('weapon set mods that wait for a manoeuvre', () => {
  it.each([
    ['Proton Jet', 'while_wall_latching', 'WEAPON_ADD_CRIT_CHANCE', 2.2],
    ['Proton Jet', 'while_wall_latching', 'WEAPON_ADD_STATUS_CHANCE', 2.2],
    ['Motus Setup', 'on_parkour', 'WEAPON_ADD_CRIT_CHANCE', 2],
    ['Motus Setup', 'on_parkour', 'WEAPON_ADD_STATUS_CHANCE', 2],
    ['Aero Agility', 'while_aim_gliding', 'WEAPON_ADD_RELOAD_SPEED', 2],
  ] as const)('%s waits for %s to change %s', (name, condition, attribute, factor) => {
    const flags = { [condition]: true };
    expect(build({}, name, 'primary')('primary', attribute)).toBeCloseTo(build({})('primary', attribute));
    expect(build(flags, name, 'primary')('primary', attribute)).toBeCloseTo(build(flags)('primary', attribute) * factor);
  });
});
