import { describe, expect, it } from 'vitest';
import { scaleAbilityStat, type AbilityAxes } from '../formulas/ability/ability-scaling';

const axes = (over: Partial<AbilityAxes> = {}): AbilityAxes => ({ strength: 1, duration: 1, range: 1, efficiency: 1, ...over });

describe('scaleAbilityStat', () => {
  it('escala cada stat por su eje, también en los rangos', () => {
    const build = axes({ strength: 1.5, duration: 2, range: 0.5 });
    expect(scaleAbilityStat({ label: 'Damage: |val1|', base_value: 300, upgrade_by: 'AVATAR_ABILITY_STRENGTH' }, build)).toEqual([450]);
    expect(scaleAbilityStat({ label: 'Duration: |val1|s', base_value: 45, upgrade_by: 'AVATAR_ABILITY_DURATION' }, build)).toEqual([90]);
    expect(scaleAbilityStat({ label: 'Radius: |val1| - |val2|m', base_value: [5, 15], upgrade_by: 'AVATAR_ABILITY_RANGE' }, build)).toEqual([2.5, 7.5]);
    expect(scaleAbilityStat({ label: 'Cooldown: |val1|', base_value: 5 }, build)).toEqual([5]);
  });

  it('el costo baja con la eficiencia hasta una cuarta parte', () => {
    const cost = { label: 'Drain: <ENERGY> |val1|', base_value: 100, upgrade_by: 'ENERGY_COST' } as const;
    expect(scaleAbilityStat(cost, axes({ efficiency: 1.3 }))[0]).toBeCloseTo(70);
    expect(scaleAbilityStat(cost, axes({ efficiency: 0.45 }))[0]).toBeCloseTo(155);
    expect(scaleAbilityStat(cost, axes({ efficiency: 2.05 }))).toEqual([25]);
  });

  // references/wiki/mechanics/channeled-abilities.wikitext §How Ability Duration Affects Energy Drain
  it('el drenaje también baja con la duración, entre el 25 % y el 175 % de la base', () => {
    const drain = { label: 'Drain / Second: <ENERGY> |val1|', base_value: 10, upgrade_by: 'ENERGY_DRAIN' } as const;
    expect(scaleAbilityStat(drain, axes({ efficiency: 1.3, duration: 1.4 }))[0]).toBeCloseTo(5);
    expect(scaleAbilityStat(drain, axes({ efficiency: 1.05, duration: 0.4 }))).toEqual([17.5]);
    expect(scaleAbilityStat(drain, axes({ efficiency: 2.05 }))).toEqual([2.5]);
  });

  it('no pasa el tope de la carta', () => {
    expect(scaleAbilityStat({ label: 'Slow: |val1|%', base_value: 25, upgrade_by: 'AVATAR_ABILITY_STRENGTH', cap: 100 }, axes({ strength: 5 }))).toEqual([100]);
  });

  it('un multiplicador escala el total, o sólo el bono si el dato lo marca', () => {
    const speed = { label: 'Speed Multiplier: |val1|x', base_value: 1.5, upgrade_by: 'AVATAR_ABILITY_STRENGTH' } as const;
    expect(scaleAbilityStat(speed, axes({ strength: 2 }))).toEqual([3]);
    expect(scaleAbilityStat({ ...speed, bonus: true }, axes({ strength: 2 }))).toEqual([2]);
    expect(scaleAbilityStat({ label: speed.label, base_value: 1.5 }, axes({ strength: 2 }))).toEqual([1.5]);
  });
});
