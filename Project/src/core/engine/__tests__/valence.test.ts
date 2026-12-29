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

  // The bonus is base damage for mods too; measured below against the arsenal.
  it('is part of the base for status ticks and elemental mods, and combines after them', () => {
    expect(entityOf({ valence }).dot_scaling!.innateBaseTotal).toBeCloseTo(285 * 1.315, 2);

    // Fever Strike at max rank: +90% toxin, which pairs with the innate electricity into corrosive.
    const mods = { 0: { uniqueName: FEVER_STRIKE, level: 5 } };
    expect(damage({ valence, mods }, 'CORROSIVE')).toBeCloseTo(120 + 285 * 1.315 * 0.9 + 285 * 0.315, 2);
  });
});

// Arsenal captures of two rank 40 weapons (2026-12-28). Damage per type is per projectile; the Total row
// of the game is their sum times multishot.
const SOBEK = '/Lotus/Weapons/Grineer/KuvaLich/LongGuns/Sobek/KuvaSobek';
const ARCA_PLASMOR = '/Lotus/Weapons/Corpus/BoardExec/Primary/CrpBEArcaPlasmor/CrpBEArcaPlasmor';
const SHOTGUN = '/Lotus/Upgrades/Mods/Shotgun';
const CHARGED_SHELL = { uniqueName: `${SHOTGUN}/Expert/WeaponElectricityDamageModExpert`, level: 10 };
const CHILLING_GRASP = { uniqueName: `${SHOTGUN}/Expert/WeaponFreezeDamageModExpert`, level: 10 };
const TOXIC_BARRAGE = { uniqueName: `${SHOTGUN}/DualStat/PoisonEventShotgunMod`, level: 3 };
const BLAZE = { uniqueName: `${SHOTGUN}/DualStat/BlazeMod`, level: 3 };

describe('Valence bonus against the arsenal', () => {
  const types = ['HEAT', 'COLD', 'ELECTRICITY', 'TOXIN', 'BLAST', 'RADIATION', 'MAGNETIC', 'VIRAL'];
  const elements = (uniqueName: string, intent: Partial<WeaponIntent>, ...mods: { uniqueName: string; level: number }[]) => {
    const entity = consume(onfoot({ primary: { uniqueName, rank: 40, ...intent, mods: { ...mods } } }, []))
      .snapshot().find((e) => e.unique_name === uniqueName)!;
    return Object.fromEntries(types
      .map((type) => [type, entity.attributes[`WEAPON_ADD_${type}_DAMAGE`]?.final ?? 0] as const)
      .filter(([, value]) => value > 0));
  };
  const expectElements = (actual: Record<string, number>, expected: Record<string, number>) => {
    expect(Object.keys(actual).sort()).toEqual(Object.keys(expected).sort());
    // The game shows one decimal and the valence percent rounded to one.
    for (const [type, value] of Object.entries(expected)) expect(Math.abs(actual[type] - value)).toBeLessThan(0.6);
  };

  it('Kuva Sobek with Magnetic 51.4%', () => {
    const sobek = (...mods: { uniqueName: string; level: number }[]) =>
      elements(SOBEK, { valence: { element: 'magnetic', percent: 51.4 } }, ...mods);
    expectElements(sobek(), { MAGNETIC: 39.6 });
    expectElements(sobek(CHARGED_SHELL), { MAGNETIC: 39.6, ELECTRICITY: 192.3 });
    expectElements(sobek(CHARGED_SHELL, CHILLING_GRASP), { MAGNETIC: 424.2 });
  });

  it('Tenet Arca Plasmor with Toxin 52.4%', () => {
    const plasmor = (...mods: { uniqueName: string; level: number }[]) =>
      elements(ARCA_PLASMOR, { valence: { element: 'toxin', percent: 52.45 } }, ...mods);
    expectElements(plasmor(), { RADIATION: 760, TOXIN: 398.6 });
    expectElements(plasmor(TOXIC_BARRAGE), { RADIATION: 760, TOXIN: 1093.7 });
    expectElements(plasmor(TOXIC_BARRAGE, CHILLING_GRASP), { RADIATION: 760, VIRAL: 3005.4 });
    expectElements(plasmor(BLAZE, CHILLING_GRASP), { RADIATION: 1216, TOXIN: 637.7, BLAST: 4170.9 });
  });
});
