/**
 * Weapon augments that raise a stat of the weapon. Wiki rules, not measured in game.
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

/** No `flags` is static mode: every condition on and every stack at its cap. */
function read(channel: Channel, attribute: string, mounted?: [Channel, string], flags?: Record<string, boolean>) {
  const store = new EnsembleStore();
  for (const [slot, item] of Object.entries(ITEMS)) store.setItem(slot as Channel, item);
  if (mounted) {
    const mod = mods.find((candidate) => candidate.name === mounted[1])!;
    store.setMod(mounted[0], 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const context = flags ? { flags } : undefined;
  const entity = consume(store.getState(), context).snapshot().find((candidate) => candidate.channel === channel)!;
  const node = entity.attributes[attribute]!;
  return { percent: node.mods_add_pct, final: node.final };
}

describe.each([
  ['primary', 'Biotic Rounds', ['WEAPON_ADD_VIRAL_DAMAGE', 'WEAPON_ADD_MAGNETIC_DAMAGE', 'WEAPON_ADD_STATUS_CHANCE'], 150],
  ['secondary', 'Leaded Gas', ['WEAPON_ADD_GAS_DAMAGE', 'WEAPON_ADD_STATUS_CHANCE'], 300],
  ['secondary', 'Eximus Advantage', ['WEAPON_ADD_DAMAGE'], 600],
  ['primary', 'Unseen Dread', ['WEAPON_ADD_CRIT_MULT'], 175],
  ['secondary', 'Range Advantage', ['WEAPON_ADD_DAMAGE'], 300],
  ['primary', 'Exposing Harpoon', ['WEAPON_ADD_CRIT_CHANCE'], 300],
  ['primary', 'Hata-Satya', ['WEAPON_ADD_CRIT_CHANCE'], 500],
  ['primary', 'Critical Precision', ['WEAPON_ADD_CRIT_CHANCE'], 500],
  ['primary', 'Combat Reload', ['WEAPON_ADD_RELOAD_SPEED'], 120],
  ['primary', 'Precision Strike', ['WEAPON_ADD_RELOAD_SPEED'], 150],
  ['secondary', 'Prototype Shock Coils', ['WEAPON_ADD_ELECTRICITY_DAMAGE'], 90],
] as const)('%s augment %s', (slot, name, attributes, bonus) => {
  it.each(attributes)(`adds ${bonus}%% to %s`, (attribute) => {
    const elemental = attribute.endsWith('_DAMAGE') && attribute !== 'WEAPON_ADD_DAMAGE';
    const after = read(slot, attribute, [slot, name]);
    if (elemental) expect(after.final).toBeGreaterThan(0);
    else expect(after.percent).toBeCloseTo(bonus, 0);
  });
});

it.each([
  ['primary', 'Biotic Rounds', 'WEAPON_ADD_STATUS_CHANCE'],
  ['secondary', 'Eximus Advantage', 'WEAPON_ADD_DAMAGE'],
  ['primary', 'Hata-Satya', 'WEAPON_ADD_CRIT_CHANCE'],
] as const)('%s augment %s waits for its condition', (slot, name, attribute) => {
  expect(read(slot, attribute, [slot, name], {}).percent).toBe(0);
});

it('Prototype Shock Coils adds electricity without waiting', () => {
  const attribute = 'WEAPON_ADD_ELECTRICITY_DAMAGE';
  expect(read('secondary', attribute, ['secondary', 'Prototype Shock Coils'], {}).final).toBeGreaterThan(0);
});

describe('Amalgam Furax Body Count', () => {
  const mounted: [Channel, string] = ['melee', 'Amalgam Furax Body Count'];

  it('adds 15 seconds of combo duration to the melee', () => {
    const attribute = 'WEAPON_ADD_COMBO_DURATION';
    expect(read('melee', attribute, mounted).final).toBeCloseTo(read('melee', attribute).final + 15);
  });

  it('speeds up the secondary from the melee slot', () => {
    expect(read('secondary', 'WEAPON_ADD_FIRE_RATE', mounted).percent).toBeCloseTo(45);
  });
});
