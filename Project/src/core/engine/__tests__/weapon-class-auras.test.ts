/**
 * Auras that reach a weapon class, not a whole slot. Wiki rules, not measured in game.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { consume } from '../output/consume';

type Named = { name: string; unique_name: string; type?: string; stats: { rank?: number } };

const source = new NodeAdapter();
let mods: Named[];
let weapons: Named[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as Named[];
  weapons = (await source.read('weapons')) as Named[];
});

function damage(weapon: string, aura?: string) {
  const store = new EnsembleStore();
  store.setItem('warframe', '/Lotus/Powersuits/Excalibur/Excalibur');
  store.setItem('primary', weapons.find((candidate) => candidate.name === weapon)!.unique_name);
  if (aura) {
    const mod = mods.find((candidate) => candidate.name === aura)!;
    store.setMod('warframe', 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const entities = consume(store.getState(), { flags: {} }).snapshot();
  return entities.find((e) => e.channel === 'primary')!.attributes.WEAPON_ADD_DAMAGE.final;
}

describe('auras that reach a weapon class', () => {
  it.each([
    ['Rifle Amp', 'Braton', 1.27],
    ['Rifle Amp', 'Paris', 1.27],
    ['Rifle Amp', 'Rubico Prime', 1.27],
    ['Rifle Amp', 'Ogris', 1.27],
    ['Rifle Amp', 'Strun', 1],
    ['Shotgun Amp', 'Strun', 1.18],
    ['Shotgun Amp', 'Braton', 1],
    ['Dead Eye', 'Rubico Prime', 1.525],
    ['Dead Eye', 'Paris', 1],
    ['Dead Eye', 'Braton', 1],
  ] as const)('%s multiplies the %s damage by %d', (aura, weapon, factor) => {
    expect(damage(weapon, aura)).toBeCloseTo(damage(weapon) * factor);
  });
});
