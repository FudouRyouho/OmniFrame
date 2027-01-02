/**
 * The sniper combo belongs to the weapon class, not to the `family`, which says `prime` on a Prime.
 */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { consume } from '../output/consume';
import { ItemRepository } from '../resolve/hydration/ItemRepository';

const source = new NodeAdapter();
await loadEngineData(source);
const weapons = (await source.read('weapons')) as { name: string; unique_name: string }[];
const RUBICO_PRIME = weapons.find((weapon) => weapon.name === 'Rubico Prime')!.unique_name;
// Only Lanka declares `min_combo` today, so the test gives one to a Prime.
ItemRepository.loadWeaponAttackOverrides({ [RUBICO_PRIME]: { min_combo: 3 } });

function damage(shots: number) {
  const store = new EnsembleStore();
  store.setItem('warframe', '/Lotus/Powersuits/Excalibur/Excalibur');
  store.setItem('primary', RUBICO_PRIME);
  const weapon = consume(store.getState(), { flags: {}, variables: { sniper_combo_count: shots } }).weapon(RUBICO_PRIME);
  return weapon.node('WEAPON_ADD_DAMAGE').final;
}

describe('sniper combo on a Prime rifle', () => {
  it('raises the damage once the minimum shots are reached', () => {
    expect(damage(3)).toBeGreaterThan(damage(0));
  });
});
