/**
 * Los estados de la corrida salen por TIRADA, no por promedio (`damage-status-model.md` §Las tres
 * formas de definir la aplicación), y cada tick sabe qué golpe lo puso.
 *
 * Las dos formas conviven desacopladas: la predictiva (`expectedProcEvents`) contesta cuánto se
 * espera y la consecuencia (`rollProcs`) qué pasó en esta corrida. Acá se controlan entre sí.
 */
import { describe, it, expect } from 'vitest';
import type { AttributeNode, SimulationEntity } from '../../contracts';
import { expectedProcEvents, rollProcs } from '../../formulas/status/proc-population';
import { RngProvider } from '../../simulate/combat/RngProvider';
import { TimelineSimulator } from '../../simulate/combat/TimelineSimulator';
import { computeCombatMetrics } from '../../output/combat-metrics';
import { syntheticHostile } from '../hostile-entity';
import { makeIsolatedTarget } from './harness';

const node = (value: number): AttributeNode => ({
  base: value, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
});

interface GunSpec { damage?: Record<string, number>; statusChance?: number; critChance?: number; critMult?: number; multishot?: number; fireRate?: number }

/** 100 de Slash, un tiro por segundo, sin crítico: un tick vale 35. */
function gun(spec: GunSpec = {}): SimulationEntity {
  const attributes: Record<string, AttributeNode> = {
    WEAPON_ADD_STATUS_CHANCE: node(spec.statusChance ?? 100),
    WEAPON_ADD_CRIT_CHANCE: node(spec.critChance ?? 0),
    WEAPON_ADD_CRIT_MULT: node(spec.critMult ?? 1),
    WEAPON_ADD_MULTISHOT: node(spec.multishot ?? 1),
    WEAPON_ADD_FIRE_RATE: node(spec.fireRate ?? 1),
  };
  for (const [token, value] of Object.entries(spec.damage ?? { WEAPON_ADD_SLASH_DAMAGE: 100 })) attributes[token] = node(value);
  return { id: 'gun', unique_name: 'gun', persistence: 'PE', tags: [], attributes } as unknown as SimulationEntity;
}

const run = (weapon: SimulationEntity, health: number, duration: number, seed = 42) =>
  TimelineSimulator.simulateBurst(weapon, syntheticHostile({ health }), duration, duration, undefined, new RngProvider(seed));

const sumOf = (result: { damage_by_source: readonly { kind: string; damage: number }[] }, kind: string) =>
  result.damage_by_source.filter((s) => s.kind === kind).reduce((n, s) => n + s.damage, 0);

const HARD = 1e9;
/** Disparos en 0, 1, 2 y 3. El margen es por el reloj, que acumula redondeo (`status.md` §El reloj del timeline). */
const WINDOW = 3.05;

describe('rollProcs — cuántos estados salen y de qué tipo', () => {
  const draws = (statusChance: number, n = 1, damage = { slash: 100 } as Record<string, number>) => {
    const rng = new RngProvider(7);
    return Array.from({ length: n }, () => rollProcs(damage, statusChance, () => rng.next()));
  };

  it('chance 0 o sin daño: ninguno', () => {
    expect(draws(0, 200).flat()).toEqual([]);
    expect(draws(1, 1, {}).flat()).toEqual([]);
  });

  it('chance 100 %: exactamente uno', () => {
    expect(draws(1, 200).every((p) => p.length === 1)).toBe(true);
  });

  it('chance 234 %: dos seguros y a veces un tercero', () => {
    expect([...new Set(draws(2.34, 500).map((p) => p.length))].sort()).toEqual([2, 3]);
  });

  it('el promedio de muchas tiradas es el esperado, por tipo', () => {
    const damage = { slash: 100, toxin: 50, heat: 50 };
    const n = 40_000;
    const all = draws(1.3, n, damage).flat();
    for (const ev of expectedProcEvents(damage, 1.3, 0)) {
      expect(all.filter((t) => t === ev.type).length / n).toBeCloseTo(ev.expected, 1);
    }
  });
});

describe('Los ticks cuentan en el daño total, separados de los golpes', () => {
  it('4 golpes y los 6 ticks que salieron en la ventana', () => {
    const r = run(gun(), HARD, WINDOW);
    expect(sumOf(r, 'hit')).toBeCloseTo(400, 6);
    expect(sumOf(r, 'tick')).toBeCloseTo(6 * 35, 6);
    expect(r.total_damage).toBeCloseTo(610, 6);
  });

  it('cada parte dice clase, tipo y origen', () => {
    const r = run(gun(), HARD, WINDOW);
    expect(r.damage_by_source.map(({ kind, source, type }) => ({ kind, source, type }))).toEqual([
      { kind: 'hit', source: 'gun', type: 'slash' },
      { kind: 'tick', source: 'gun', type: 'true' },
    ]);
  });

  it('si un tick mata, no se le dispara al cadáver', () => {
    const r = run(gun(), 134, 6);
    expect(r.shots_to_kill).toBe(1);
    expect(r.total_damage).toBeCloseTo(135, 6);
  });

  it('los ticks que faltaban al morir no suman', () => {
    // Dos proyectiles: 200 de golpe y dos ticks en el mismo instante. El primero mata.
    const r = run(gun({ multishot: 2 }), 210, 6);
    expect(r.total_damage).toBeCloseTo(235, 6);
  });
});

describe('El tick nace del golpe que lo puso', () => {
  it('hereda el crítico de ese golpe — `ingame-tests/melee-influence.md` Test 5', () => {
    const r = run(gun({ critChance: 100, critMult: 3 }), HARD, WINDOW);
    expect(sumOf(r, 'hit')).toBeCloseTo(1200, 6);
    expect(sumOf(r, 'tick')).toBeCloseTo(6 * 105, 6);
  });

  it('un DoT de dos emisores conserva de quién es cada tick', () => {
    const state = makeIsolatedTarget();
    const hit = { moddedBase: 100, statusDamageBonusPct: 0, elementBonusPct: {} };
    state.applyProc('bleed', { ...hit, origin: { source: 'a', hit: 1 } }, 1, 0);
    state.applyProc('bleed', { ...hit, origin: { source: 'b', hit: 2 } }, 1, 0);
    expect(state.advance(0, 1.5).map((d) => d.origin)).toEqual([{ source: 'a', hit: 1 }, { source: 'b', hit: 2 }]);
  });

  it('Heat es un total único: con un emisor dice cuál, con dos calla', () => {
    const hit = { moddedBase: 100, statusDamageBonusPct: 0, elementBonusPct: {} };
    const state = makeIsolatedTarget();
    state.applyProc('ignite', { ...hit, origin: { source: 'a', hit: 1 } }, 1, 0);
    state.applyProc('ignite', { ...hit, origin: { source: 'a', hit: 2 } }, 1, 0);
    expect(state.advance(0, 0.1).map((d) => d.origin)).toEqual([{ source: 'a' }]);
    state.applyProc('ignite', { ...hit, origin: { source: 'b', hit: 3 } }, 1, 0.1);
    expect(state.advance(0.1, 0.1).map((d) => d.origin)).toEqual([undefined]);
  });
});

describe('Determinista: la semilla es parte de la entrada', () => {
  const mixed = gun({ statusChance: 40, critChance: 30, critMult: 2, multishot: 1.5, fireRate: 5 });

  it('misma semilla, mismo resultado; otra semilla, otra corrida', () => {
    expect(run(mixed, HARD, 5, 1)).toEqual(run(mixed, HARD, 5, 1));
    expect(run(mixed, HARD, 5, 1).total_damage).not.toBe(run(mixed, HARD, 5, 2).total_damage);
  });

  it('el promedio de las corridas se acerca a la cuenta cerrada', () => {
    // Un disparo y 6 s de ticks: 1,5 proyectiles × 0,4 × 6 ticks × 35 × 1,3 de crítico promedio.
    const single = gun({ statusChance: 40, critChance: 30, critMult: 2, multishot: 1.5, fireRate: 0.1 });
    const n = 4000;
    let ticks = 0;
    for (let seed = 0; seed < n; seed++) ticks += sumOf(run(single, HARD, 6.5, seed), 'tick');
    expect(ticks / n / (1.5 * 0.4 * 6 * 35 * 1.3)).toBeCloseTo(1, 1);
  });

  it('`computeCombatMetrics` recibe la semilla y entrega el desglose', () => {
    const ctx = { active_profile_id: 'base', flags: {}, variables: {} };
    const target = syntheticHostile({ health: HARD });
    const at = (seed?: number) => computeCombatMetrics(mixed, target, ctx, 5, seed).vs_target;
    expect(at(3)).toEqual(at(3));
    expect(at(3).total_damage).not.toBe(at(4).total_damage);
    const v = at();
    expect(v.damage_by_source.reduce((s, d) => s + d.damage, 0)).toBeCloseTo(v.total_damage, 3);
  });
});
