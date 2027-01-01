/**
 * El combo inicial es el piso del contador de combo: el mínimo en reposo o después de que se corta.
 *
 * @see references/wiki/mechanics/melee-combo.wikitext §Initial Combo
 */
import { describe, expect, it } from 'vitest';
import type { ModIntent, SlotMap } from '@shared/types/scene';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { consume } from '../output/consume';
import { onfoot, NIKANA_PRIME, RHINO } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const CORRUPT_CHARGE = '/Lotus/Upgrades/Mods/Melee/DualStat/CorruptedHeavyDamageChargeSpeedMod';

const heavyDamage = (mods: SlotMap<ModIntent>, combo?: number) =>
  consume(onfoot({
    warframe: { uniqueName: RHINO, rank: 30 },
    melee: { uniqueName: NIKANA_PRIME, rank: 30, activeProfile: 'heavy_attack', mods },
  }), combo === undefined ? {} : { variables: { melee_combo_count: combo } })
    .weapon(NIKANA_PRIME).node('WEAPON_ADD_DAMAGE').final;

const charged: SlotMap<ModIntent> = { 0: { uniqueName: CORRUPT_CHARGE, level: 3 } };

describe('combo inicial', () => {
  it('con 30 de combo inicial el ataque pesado pega a ×2 sin combo acumulado', () => {
    expect(heavyDamage(charged)).toBeCloseTo(heavyDamage({}) * 2, 4);
  });

  it('un combo mayor no se baja ni se le suma', () => {
    expect(heavyDamage(charged, 220)).toBeCloseTo(heavyDamage({}, 220), 4);
  });
});
