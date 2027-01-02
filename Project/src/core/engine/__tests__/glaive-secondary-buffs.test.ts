/**
 * Glaive mods whose melee kills buff the secondary weapon (Combo Fury, Mark Of The Beast). Wiki rules,
 * not measured in game.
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

const FRAME = '/Lotus/Powersuits/Excalibur/Excalibur';
const ITEMS = {
  primary: '/Lotus/Weapons/Tenno/Rifle/TennoSniperRifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol',
  melee: '/Lotus/Weapons/Tenno/Melee/Glaives/PrimeGlaive/PrimeGlaiveWeapon',
} as const;

function build(flags: Record<string, boolean>, name?: string) {
  const store = new EnsembleStore();
  store.setItem('warframe', FRAME);
  for (const [channel, item] of Object.entries(ITEMS)) store.setItem(channel as keyof typeof ITEMS, item);
  if (name) {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod('melee', 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const entities = consume(store.getState(), { flags }).snapshot();
  return (channel: keyof typeof ITEMS, attribute: string) =>
    // A melee weapon has no magazine or reload: a missing attribute reads as 0.
    entities.find((e) => e.channel === channel)!.attributes[attribute]?.final ?? 0;
}

describe.each([
  ['Combo Fury', ['WEAPON_ADD_RELOAD_SPEED', 'WEAPON_ADD_MAGAZINE_MAX'], 2],
  ['Mark Of The Beast', ['WEAPON_ADD_CRIT_CHANCE', 'WEAPON_ADD_STATUS_CHANCE'], 2.2],
] as const)('%s', (name, attributes, factor) => {
  const kill = { on_melee_kill: true };

  it.each(attributes)('buffs %s of the secondary only after a melee kill', (attribute) => {
    const bare = build(kill);
    expect(build({}, name)('secondary', attribute)).toBeCloseTo(bare('secondary', attribute));
    const after = build(kill, name);
    expect(after('secondary', attribute)).toBeCloseTo(bare('secondary', attribute) * factor);
    for (const other of ['primary', 'melee'] as const) {
      expect(after(other, attribute)).toBeCloseTo(bare(other, attribute));
    }
  });
});
