/**
 * The Tome mods whose Alternate Fire hits buff the Warframe. Values are the totals at max stacks.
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

const FRAME = '/Lotus/Powersuits/Excalibur/Excalibur';
const GRIMOIRE = '/Lotus/Weapons/Tenno/Grimoire/TnDoppelgangerGrimoire';

/** At rest nothing is active; the static mode turns every condition on, with its stacks at the cap. */
function frameAttribute(attribute: string, mode: 'rest' | 'static', name?: string) {
  const store = new EnsembleStore();
  store.setItem('warframe', FRAME);
  store.setItem('secondary', GRIMOIRE);
  if (name) {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod('secondary', 0, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  }
  const frame = consume(store.getState(), mode === 'rest' ? { flags: {} } : undefined).snapshot().find((e) => e.channel === 'warframe')!;
  return frame.attributes[attribute]?.final ?? 0;
}

describe('Invocation mods', () => {
  it.each([
    ['Vome Invocation', 'AVATAR_ADD_ABILITY_STRENGTH', 60],
    ['Ris Invocation', 'AVATAR_ADD_ABILITY_DURATION', 60],
    ['Netra Invocation', 'AVATAR_ADD_ABILITY_EFFICIENCY', 60],
    ['Xata Invocation', 'AVATAR_FLAT_ENERGY_REGEN', 10],
  ])('%s buffs the Warframe only with its stacks', (name, attribute, total) => {
    const bare = frameAttribute(attribute, 'rest');
    expect(frameAttribute(attribute, 'rest', name)).toBeCloseTo(bare);
    expect(frameAttribute(attribute, 'static', name)).toBeCloseTo(bare + total);
  });
});
