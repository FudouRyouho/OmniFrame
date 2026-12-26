/**
 * Golpes que nacen de otro golpe (#199, etapa 1): Toxic Lash, Xata's Whisper y Melee Duplicate.
 *
 * Los números de los primeros bloques salen del juego (`references/ingame-tests/extra-hit.md`). El motor
 * recibe la composición de daño que muestra el arsenal y tiene que dar el mismo COCIENTE entre el golpe y
 * lo que nace de él: el número absoluto depende del combo y de la postura, que el golpe no modela.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import type { AttributeNode, SimulationEntity } from '../contracts';
import type { HitRule } from '../contracts/hit-rules';
import type { DamageShare } from '../contracts/damage-ledger';
import type { Scene } from '@shared/types/scene';
import { consume } from '../output/consume';
import { onfoot, arcaneSlots } from '../fixtures/builds';
import { RngProvider } from '../simulate/combat/RngProvider';
import { TimelineSimulator } from '../simulate/combat/TimelineSimulator';
import { syntheticHostile } from './hostile-entity';

await loadEngineData(new NodeAdapter());

const LASH = 'Ability:/Lotus/Powersuits/PowersuitAbilities/WeaponPoisonAbility';
const XATA = 'Ability:/Lotus/Powersuits/PowersuitAbilities/BrokenRotAbility';
const DUPLICATE = 'Arcane:/Lotus/Upgrades/CosmeticEnhancers/Offensive/ReplayLightCritHits';

const lash = (share: number): HitRule => ({ id: LASH, chance: 1, product: { kind: 'share', type: 'toxin', share, status: 'guaranteed' } });
const xata: HitRule = { id: XATA, chance: 1, product: { kind: 'share', type: 'void', share: 0.26, status: 'weapon' } };
const duplicate: HitRule = { id: DUPLICATE, chance: 1, crit_tier: 1, product: { kind: 'repeat' } };

const node = (value: number, base = value): AttributeNode => ({
  base, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
});

/** Las Dual Ichor medidas, tal como las muestra el arsenal. */
const DUAL_ICHOR = {
  WEAPON_ADD_IMPACT_DAMAGE: 87.5, WEAPON_ADD_PUNCTURE_DAMAGE: 50.7, WEAPON_ADD_SLASH_DAMAGE: 207.2,
  WEAPON_ADD_HEAT_DAMAGE: 337.1, WEAPON_ADD_VIRAL_DAMAGE: 1869.2,
};

interface WeaponSpec {
  damage?: Record<string, number>; rules?: HitRule[]; emitter?: number; statusChance?: number;
  critChance?: number; multishot?: number; toxinBonus?: number; statusDamage?: number;
}

/** Dispara una sola vez: su cadencia es más larga que cualquier corrida de este archivo. */
function weapon(spec: WeaponSpec): SimulationEntity {
  const emitter = spec.emitter ?? 1;
  const damage = Object.entries(spec.damage ?? { WEAPON_ADD_IMPACT_DAMAGE: 100 });
  const attributes: Record<string, AttributeNode> = {
    WEAPON_ADD_STATUS_CHANCE: node(spec.statusChance ?? 0),
    WEAPON_ADD_CRIT_CHANCE: node(spec.critChance ?? 0),
    WEAPON_ADD_CRIT_MULT: node(3),
    WEAPON_ADD_MULTISHOT: node(spec.multishot ?? 1),
    WEAPON_ADD_FIRE_RATE: node(0.01),
    WEAPON_ADD_STATUS_DAMAGE: node(spec.statusDamage ?? 0),
    GAMEPLAY_MULT_FACTION_DAMAGE: node(100 * emitter, 100),
  };
  // Los nodos de daño ya traen el emisor adentro, como los deja C1.
  for (const [token, value] of damage) attributes[token] = node(value * emitter);
  return {
    id: 'weapon', unique_name: 'weapon', persistence: 'PE', tags: [], attributes,
    dot_scaling: { innateBaseTotal: damage.reduce((n, [, v]) => n + v, 0), ownElementBonusPct: { toxin: spec.toxinBonus ?? 0 } },
    hit_rules: spec.rules ?? [],
  } as unknown as SimulationEntity;
}

const INSTANT = 0.05;
/** Los seis ticks de un DoT puesto en el primer instante. */
const ALL_TICKS = 7;

const run = (spec: WeaponSpec, { duration = INSTANT, faction = 'Tenno', seed = 42 } = {}) =>
  TimelineSimulator.simulateBurst(
    weapon(spec), syntheticHostile({ health: 1e12, faction }), duration, duration, undefined, new RngProvider(seed),
  ).damage_by_source;

const sum = (shares: DamageShare[], match: Partial<DamageShare>) =>
  shares.filter((s) => Object.entries(match).every(([k, v]) => s[k as keyof DamageShare] === v)).reduce((n, s) => n + s.damage, 0);

/** Lo que nació dividido lo que pegó el golpe. */
const ratio = (shares: DamageShare[]) => sum(shares, { kind: 'derived' }) / sum(shares, { kind: 'hit' });

/** Error relativo contra lo medido. */
const errorOf = (got: number, measured: number) => Math.abs(got / measured - 1);

describe('Toxic Lash contra lo medido', () => {
  const melee = (strength: number, emitter = 1) => ({ damage: DUAL_ICHOR, rules: [lash(0.6 * strength)], emitter });

  // El motor queda corto entre 1 y 2 % y nadie sabe todavía por qué: es el error documentado en la medición.
  it.each([
    ['Charger, sin Roar', 'Infested', 2.05, 1, 14317, 16138],
    ['Charger, con Roar', 'Infested', 2.10, 1.9, 27204, 59631],
    ['Arid Butcher, sin Roar', 'Grineer', 2.206, 1, 4935, 6548],
    ['Arid Butcher, con Roar', 'Grineer', 2.252, 1.945, 6210, 16058],
  ])('%s', (_, faction, strength, emitter, hit, derived) => {
    const got = ratio(run(melee(strength, emitter), { faction }));
    expect(errorOf(got, derived / hit)).toBeLessThan(0.021);
  });

  it('Roar entra una vez en el golpe, dos en Toxic Lash y tres en su tick', () => {
    const at = (emitter: number) => run({ rules: [lash(0.6)], emitter }, { duration: ALL_TICKS });
    const [plain, roar] = [at(1), at(1.9)];
    const grows = (match: Partial<DamageShare>) => sum(roar, match) / sum(plain, match);
    expect(grows({ kind: 'hit' })).toBeCloseTo(1.9, 6);
    expect(grows({ kind: 'derived' })).toBeCloseTo(1.9 ** 2, 6);
    expect(grows({ kind: 'tick' })).toBeCloseTo(1.9 ** 3, 6);
  });

  it('el tick vale 4,5 veces la Toxic Lash que lo puso (16138 → 72620), y 8,411 con Roar al 86,9 %', () => {
    const tick = (emitter: number) => {
      const shares = run({ rules: [lash(0.6)], emitter, toxinBonus: 150, statusDamage: 260 }, { duration: ALL_TICKS });
      return sum(shares, { kind: 'tick', rule: LASH }) / 6 / sum(shares, { kind: 'derived' });
    };
    expect(errorOf(tick(1), 72620 / 16138)).toBeLessThan(0.001);
    expect(errorOf(tick(1.869), 8.411)).toBeLessThan(0.001);
  });

  it('el primer Viral del golpe duplica su propia Toxic Lash, no el golpe (16138 → 32276)', () => {
    const viral = (statusChance: number) => run({ damage: { WEAPON_ADD_VIRAL_DAMAGE: 1000 }, rules: [lash(0.6)], statusChance });
    const [without, first] = [viral(0), viral(100)];
    expect(sum(first, { kind: 'hit' })).toBeCloseTo(sum(without, { kind: 'hit' }), 6);
    expect(sum(first, { kind: 'derived' }) / sum(without, { kind: 'derived' })).toBeCloseTo(32276 / 16138, 6);
  });

  it('hereda el crítico de su golpe', () => {
    expect(ratio(run({ rules: [lash(0.6)], critChance: 100 }))).toBeCloseTo(0.6, 6);
  });
});

describe('reglas del golpe', () => {
  it('sin reglas no nace nada', () => {
    expect(run({ statusChance: 100 }).some((s) => s.kind === 'derived')).toBe(false);
  });

  it('cada proyectil hace nacer el suyo, también cuando se promedian', () => {
    for (const multishot of [3, 25]) {
      expect(ratio(run({ rules: [lash(0.3)], multishot, critChance: 50 }))).toBeCloseTo(0.3, 6);
    }
  });

  it('un golpe derivado no hace nacer otro', () => {
    const both = run({ rules: [lash(0.3), xata] });
    expect(sum(both, { rule: LASH })).toBeCloseTo(30, 6);
    expect(sum(both, { rule: XATA })).toBeCloseTo(26, 6);
  });

  it('los estados entran golpe por golpe: el segundo proyectil ya encuentra el Viral del primero', () => {
    const viral = run({ damage: { WEAPON_ADD_VIRAL_DAMAGE: 100 }, statusChance: 100, multishot: 2 });
    expect(sum(viral, { kind: 'hit' })).toBeCloseTo(100 + 200, 6);
  });

  it('Xata tira su estado con la chance del arma; Toxic Lash lo pone siempre', () => {
    const ticks = (type: 'share', status: 'guaranteed' | 'weapon', statusChance: number) => sum(run(
      { statusChance, rules: [{ id: 'rule', chance: 1, product: { kind: type, type: 'toxin', share: 1, status } }] },
      { duration: ALL_TICKS },
    ), { kind: 'tick', rule: 'rule' });
    expect(ticks('share', 'guaranteed', 0)).toBeGreaterThan(0);
    expect(ticks('share', 'weapon', 0)).toBe(0);
    expect(ticks('share', 'weapon', 100)).toBeCloseTo(ticks('share', 'guaranteed', 0), 6);
  });
});

describe('Melee Duplicate', () => {
  it('en amarillo repite la Toxic Lash y no el golpe; en blanco y naranja, nada', () => {
    const at = (critChance: number) => ratio(run({ rules: [duplicate, lash(0.6)], critChance }));
    expect(at(0)).toBeCloseTo(0.6, 6);
    expect(at(100)).toBeCloseTo(1.2, 6);
    expect(at(200)).toBeCloseTo(0.6, 6);
  });

  it('con dos habilidades activas repite la primera', () => {
    const shares = run({ rules: [xata, lash(0.6), duplicate], critChance: 100 });
    expect(sum(shares, { type: 'void' })).toBeCloseTo(300 * 0.26 * 2, 6);
    expect(sum(shares, { type: 'toxin' })).toBeCloseTo(300 * 0.6, 6);
  });

  it('sin otro golpe derivado repite el del arma, con su propio crítico', () => {
    const copies = Array.from({ length: 60 }, (_, seed) => run({ rules: [duplicate], critChance: 150 }, { seed }))
      .map((shares) => [sum(shares, { kind: 'hit' }), sum(shares, { kind: 'derived' })]);
    // Amarillo 300, naranja 500: sólo el amarillo se repite, y la copia sale de cualquiera de los dos.
    expect(copies.filter(([hit]) => hit === 500).every(([, copy]) => copy === 0)).toBe(true);
    expect(new Set(copies.filter(([hit]) => hit === 300).map(([, copy]) => copy))).toEqual(new Set([300, 500]));
  });
});

describe('Roar en el tick de un golpe común', () => {
  it('entra dos veces: una en el golpe y otra en el tick', () => {
    const at = (emitter: number) => run(
      { damage: { WEAPON_ADD_SLASH_DAMAGE: 100 }, statusChance: 100, emitter }, { duration: ALL_TICKS });
    expect(sum(at(1.5), { kind: 'tick' }) / sum(at(1), { kind: 'tick' })).toBeCloseTo(1.5 ** 2, 6);
  });
});

describe('de los datos a la simulación', () => {
  const build = (abilities: string[], rank?: number): Scene => onfoot({
    warframe: {
      uniqueName: '/Lotus/Powersuits/Saryn/SarynPrime', rank: 30,
      mods: { 0: { uniqueName: '/Lotus/Upgrades/Mods/Warframe/DualStat/CorruptedPowerEfficiencyWarframe', level: 10 } },
      abilities: abilities.map((id) => ({ uniqueName: id.replace('Ability:', '') })),
    },
    primary: { uniqueName: '/Lotus/Weapons/Grineer/KuvaLich/LongGuns/Sobek/KuvaSobek', rank: 40, activeProfile: 'base' },
    melee: {
      uniqueName: '/Lotus/Weapons/Tenno/Melee/Axe/DualInfestedAxesWeapon', rank: 30, activeProfile: 'base',
      ...(rank === undefined ? {} : { arcanes: arcaneSlots({ 0: { itemId: DUPLICATE.replace('Arcane:', ''), rank } }) }),
    },
  });
  const rulesOf = (scene: Scene, channel: string) =>
    consume(scene, { flags: {} }).snapshot().find((e) => e.channel === channel)!.hit_rules ?? [];

  it('Toxic Lash: 30 %, el doble en melee, y escala con Ability Strength (Blind Rage, 199 %)', () => {
    const scene = build([LASH]);
    expect(rulesOf(scene, 'primary')).toEqual([lash(0.3 * 1.99)]);
    expect(rulesOf(scene, 'melee')).toEqual([lash(0.6 * 1.99)]);
  });

  it("Xata's Whisper: 26 % de Void en todas, con el estado del arma", () => {
    for (const channel of ['primary', 'melee']) {
      const [rule] = rulesOf(build([XATA]), channel);
      expect(rule).toMatchObject({ id: XATA, product: { type: 'void', status: 'weapon' } });
      expect((rule.product as { share: number }).share).toBeCloseTo(0.26 * 1.99, 6);
    }
  });

  it('Melee Duplicate: sólo en el arma que lo lleva, con la chance de su rango', () => {
    expect(rulesOf(build([], 0), 'melee')).toEqual([{ ...duplicate, chance: 0.25 }]);
    expect(rulesOf(build([], 5), 'melee')).toEqual([duplicate]);
    expect(rulesOf(build([], 5), 'primary')).toEqual([]);
  });
});
