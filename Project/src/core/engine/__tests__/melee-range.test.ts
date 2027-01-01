/**
 * El alcance de una melee: el valor del arma en metros más lo que sumen los mods, también en metros.
 *
 * @see Project/public/data/weapons.json (stats.range)
 */
import { describe, expect, it } from 'vitest';
import type { ModIntent, SlotMap } from '@shared/types/scene';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { consume } from '../output/consume';
import { onfoot, NIKANA_PRIME, RHINO } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const REACH = '/Lotus/Upgrades/Mods/Melee/WeaponMeleeRangeIncMod';

const range = (mods: SlotMap<ModIntent>) =>
  consume(onfoot({
    warframe: { uniqueName: RHINO, rank: 30 },
    melee: { uniqueName: NIKANA_PRIME, rank: 30, activeProfile: 'base', mods },
  })).weapon(NIKANA_PRIME).node('WEAPON_ADD_RANGE').final;

describe('alcance de melee', () => {
  it('sin mods es el del arma', () => {
    expect(range({})).toBeCloseTo(2.5, 4);
  });

  it('Reach suma metros, no un porcentaje', () => {
    expect(range({ 0: { uniqueName: REACH, level: 3 } })).toBeCloseTo(4, 4);
  });
});
