/** A subsumed ability takes its Helminth base value: Roar gives 30 % instead of 50 % (#268). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { RHINO, RHINO_ROAR, TIBERON_PRIME } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const PRECISION_INTENSIFY = '/Lotus/Upgrades/Mods/Warframe/AvatarAbilityFourStrengthMod';

const roarBonus = (helminth: boolean, precision = false) => {
  const store = new EnsembleStore();
  store.setItem('warframe', RHINO);
  store.setItem('primary', TIBERON_PRIME);
  if (precision) store.setMod('warframe', 0, { uniqueName: PRECISION_INTENSIFY, level: 5 });
  store.setAbilities([{ uniqueName: RHINO_ROAR, slot: 3, ...(helminth ? { helminth: true } : {}) }]);
  return consume(store.getState(), { flags: {} }).weapon(TIBERON_PRIME).node('GAMEPLAY_MULT_FACTION_DAMAGE').mods_add_pct;
};

describe('helminth abilities', () => {
  it('uses the Helminth base value', () => {
    expect(roarBonus(false)).toBeCloseTo(50, 5);
    expect(roarBonus(true)).toBeCloseTo(30, 5);
  });

  it('scales with the fourth ability strength like any other', () => {
    expect(roarBonus(true, true)).toBeCloseTo(30 * 1.9, 5);
  });
});
