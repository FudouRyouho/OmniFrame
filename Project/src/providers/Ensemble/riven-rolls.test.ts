/** A Riven carries its own stats: the build saves the values read on the card and they reach the weapon (#200). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { SOMA_PRIME } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { ModRoll } from '@shared/types/scene';

await loadEngineData(new NodeAdapter());

const RIFLE_RIVEN = '/Lotus/Upgrades/Mods/Randomized/LotusRifleRandomModRare';

const weapon = (rolls?: ModRoll[]) => {
  const store = new EnsembleStore();
  store.setItem('primary', SOMA_PRIME);
  if (rolls) store.setMod('primary', 0, { uniqueName: RIFLE_RIVEN, level: 8, rolls });
  return consume(store.getState(), { flags: {} }).snapshot().find((entity) => entity.unique_name === SOMA_PRIME)!;
};
const final = (entity: ReturnType<typeof weapon>, attr: string) => entity.attributes[attr]?.final ?? 0;

describe('riven rolls', () => {
  it('positive and negative stats change the weapon', () => {
    const bare = weapon();
    const rolled = weapon([
      { upgrade_type: 'WEAPON_ADD_CRIT_CHANCE', value: 100 },
      { upgrade_type: 'WEAPON_ADD_FIRE_RATE', value: -50 },
    ]);
    expect(final(rolled, 'WEAPON_ADD_CRIT_CHANCE')).toBeCloseTo(final(bare, 'WEAPON_ADD_CRIT_CHANCE') * 2, 5);
    expect(final(rolled, 'WEAPON_ADD_FIRE_RATE')).toBeCloseTo(final(bare, 'WEAPON_ADD_FIRE_RATE') * 0.5, 5);
  });

  it('an elemental stat adds damage of its type', () => {
    const rolled = weapon([{ upgrade_type: 'WEAPON_ADD_TOXIN_DAMAGE', value: 90 }]);
    expect(final(rolled, 'WEAPON_ADD_TOXIN_DAMAGE')).toBeGreaterThan(0);
  });

  it('a Riven without values changes nothing', () => {
    expect(final(weapon([]), 'WEAPON_ADD_CRIT_CHANCE')).toBe(final(weapon(), 'WEAPON_ADD_CRIT_CHANCE'));
  });
});
