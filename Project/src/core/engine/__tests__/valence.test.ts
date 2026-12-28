/**
 * Valence bonus of adversary weapons (#202): innate elemental damage worth a % of the base damage.
 */
import { describe, it, expect } from 'vitest';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { WeaponIntent } from '@shared/types/scene';
import { consume } from '../output/consume';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const CAUSTACYST = '/Lotus/Weapons/Infested/InfestedLich/Melee/CodaCaustacyst/CodaCaustacyst';
const FEVER_STRIKE = '/Lotus/Upgrades/Mods/Melee/WeaponToxinDamageMod';

const build = (extra: Partial<WeaponIntent>) =>
  consume(onfoot({ melee: { uniqueName: CAUSTACYST, rank: 30, ...extra } }, []));
const weapon = (extra: Partial<WeaponIntent>) => build(extra).weapon(CAUSTACYST);
const entityOf = (extra: Partial<WeaponIntent>) =>
  build(extra).snapshot().find((e) => e.unique_name === CAUSTACYST)!;

const damage = (extra: Partial<WeaponIntent>, type: string) =>
  weapon(extra).node(`WEAPON_ADD_${type}_DAMAGE`).final;

const valence: WeaponIntent['valence'] = { element: 'electricity', percent: 31.5 };

describe('Valence bonus', () => {
  // Arsenal reading without mods: Electricity 89.9, over 285 innate.
  it('adds its element as a share of the innate base damage', () => {
    expect(damage({ valence }, 'ELECTRICITY')).toBeCloseTo(285 * 0.315, 2);
    expect(damage({ valence }, 'CORROSIVE')).toBeCloseTo(120, 2);
  });

  // Assumption pending measurement (#202): the bonus is base damage for mods too.
  it('is part of the base for status ticks and elemental mods, and combines after them', () => {
    expect(entityOf({ valence }).dot_scaling!.innateBaseTotal).toBeCloseTo(285 * 1.315, 2);

    // Fever Strike at max rank: +90% toxin, which pairs with the innate electricity into corrosive.
    const mods = { 0: { uniqueName: FEVER_STRIKE, level: 5 } };
    expect(damage({ valence, mods }, 'CORROSIVE')).toBeCloseTo(120 + 285 * 1.315 * 0.9 + 285 * 0.315, 2);
  });
});
