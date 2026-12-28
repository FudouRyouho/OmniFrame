/**
 * The instances a build produces, approximated from its stats alone: no clock, no dice, no enemy state.
 */
import { describe, it, expect } from 'vitest';
import type { AttributeNode, SimulationEntity } from '../contracts';
import type { HitRule } from '../contracts/hit-rules';
import { listInstances, possibleStatusTypes } from '../output/build-instances';

const node = (value: number, base = value): AttributeNode => ({
  base, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
});

interface WeaponSpec {
  stanceless?: number; damage?: Record<string, number>; rules?: HitRule[]; emitter?: number; statusChance?: number; toxinBonus?: number;
}

function weapon({ damage = { WEAPON_ADD_IMPACT_DAMAGE: 100 }, rules, emitter = 1, statusChance = 0, toxinBonus = 0, stanceless }: WeaponSpec = {}): SimulationEntity {
  const attributes: Record<string, AttributeNode> = {
    WEAPON_ADD_STATUS_CHANCE: node(statusChance),
    WEAPON_ADD_CRIT_MULT: node(3),
    GAMEPLAY_MULT_FACTION_DAMAGE: node(100 * emitter, 100),
  };
  for (const [token, value] of Object.entries(damage)) attributes[token] = node(value * emitter);
  return {
    id: 'w', unique_name: 'weapon', domain: 'weapon', persistence: 'PE', tags: [], attributes,
    dot_scaling: {
      innateBaseTotal: Object.values(damage).reduce((n, v) => n + v, 0),
      ownElementBonusPct: { toxin: toxinBonus },
    },
    hit_rules: rules,
    stanceless_multiplier: stanceless,
  } as unknown as SimulationEntity;
}

const lash: HitRule = { id: 'Ability:lash', chance: 1, product: { kind: 'share', type: 'toxin', share: 0.6, status: 'guaranteed' } };
const xata: HitRule = { id: 'Ability:xata', chance: 1, product: { kind: 'share', type: 'void', share: 0.26, status: 'weapon' } };
const duplicate: HitRule = { id: 'Arcane:duplicate', chance: 1, crit_tier: 1, product: { kind: 'repeat' } };

describe('the weapon hit', () => {
  it('carries its damage without critical, the critical multiplier and the expected statuses', () => {
    const spec = { damage: { WEAPON_ADD_SLASH_DAMAGE: 75, WEAPON_ADD_HEAT_DAMAGE: 25 }, statusChance: 80 };
    const [hit] = listInstances([weapon(spec)]);
    expect(hit).toMatchObject({ id: 'w:hit', kind: 'hit', source: 'w', critMultiplier: 3, damage: { slash: 75, heat: 25 } });
    expect(hit.statuses).toEqual([{ type: 'slash', perHit: expect.closeTo(0.6) }, { type: 'heat', perHit: expect.closeTo(0.2) }]);
  });

  it('multiplies a stanceless melee hit, and what is born from it, by its class multiplier', () => {
    const spec = { damage: { WEAPON_ADD_SLASH_DAMAGE: 100 }, statusChance: 100, rules: [lash] };
    const totals = (stanceless?: number) => listInstances([weapon({ ...spec, stanceless })])
      .map((i) => [i.id, Object.values(i.damage ?? {}).reduce((n, v) => n + v, 0)] as const);
    const plain = totals();
    expect(plain.length).toBeGreaterThan(2);
    totals(2).forEach(([id, total], index) => {
      expect(id).toBe(plain[index][0]);
      expect(total).toBeCloseTo(plain[index][1] * 2);
    });
  });

  it('lists nothing for what is not a weapon', () => {
    expect(listInstances([{ ...weapon(), domain: 'warframe' } as unknown as SimulationEntity])).toEqual([]);
  });
});

describe('derived hits', () => {
  const born = (rules: HitRule[], spec: WeaponSpec = {}) =>
    listInstances([weapon({ ...spec, rules })]).filter((i) => i.kind === 'derived');

  it('takes its share of the hit, with the emitter entering once more', () => {
    expect(born([lash], { emitter: 2 })).toMatchObject([{
      id: 'w:hit/Ability:lash', parent: 'w:hit', cause: 'Ability:lash', damage: { toxin: 240 },
      statuses: [{ type: 'toxin', perHit: 1 }],
    }]);
  });

  it('rolls the weapon status chance when the rule does not guarantee one', () => {
    expect(born([xata], { statusChance: 40 })[0].statuses).toEqual([{ type: 'void', perHit: 0.4 }]);
  });

  it('repeats the first hit born, on the yellow critical that fires it', () => {
    const [, repeated] = born([lash, duplicate]);
    expect(repeated).toMatchObject({ cause: 'Arcane:duplicate', damage: { toxin: 60 }, condition: 'on_critical_hit' });
  });
});

describe('status ticks', () => {
  const ticks = (spec: WeaponSpec) => listInstances([weapon(spec)]).filter((i) => i.kind === 'tick');

  it('lists one tick for each damaging status, from its parent', () => {
    const spec = { damage: { WEAPON_ADD_SLASH_DAMAGE: 100, WEAPON_ADD_IMPACT_DAMAGE: 100 }, statusChance: 100 };
    expect(ticks(spec)).toMatchObject([
      { id: 'w:hit/tick:slash', parent: 'w:hit', cause: 'Status:slash', damage: { true: 70 }, statuses: [] },
    ]);
  });

  it('lets the emitter into a derived tick a third time', () => {
    const [plain] = ticks({ rules: [lash] });
    const [roared] = ticks({ rules: [lash], emitter: 2 });
    expect(plain.damage).toEqual({ toxin: 30 });
    expect(roared.damage!.toxin! / plain.damage!.toxin!).toBeCloseTo(8);
  });
});

describe('possible statuses', () => {
  it('is the union of what every instance of the weapon can put, without repeats', () => {
    const entity = weapon({ damage: { WEAPON_ADD_TOXIN_DAMAGE: 50, WEAPON_ADD_HEAT_DAMAGE: 50 }, statusChance: 10, rules: [lash, xata] });
    expect(possibleStatusTypes(listInstances([entity]), 'w')).toEqual(['toxin', 'heat', 'void']);
  });

  it('is empty for a weapon that cannot put any', () => {
    expect(possibleStatusTypes(listInstances([weapon()]), 'w')).toEqual([]);
  });
});
