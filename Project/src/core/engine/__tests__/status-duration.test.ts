/**
 * La duración de estado alarga lo que dura un estado: más ticks en el daño en el tiempo y una ventana
 * más larga en los stacks.
 *
 * @see references/wiki/mechanics/status-effect.wikitext §Status Duration
 */
import { describe, expect, it } from 'vitest';
import type { ModIntent, SlotMap } from '@shared/types/scene';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { consume } from '../output/consume';
import { onfoot, NIKANA_PRIME, RHINO } from '../fixtures/builds';
import { deriveInstance } from '../simulate/combat/damage-instance';
import { makeIsolatedTarget } from './status/harness';

await loadEngineData(new NodeAdapter());

const LASTING_STING = '/Lotus/Upgrades/Mods/Melee/WeaponProcTimeMod';

const melee = (mods: SlotMap<ModIntent>) =>
  consume(onfoot({
    warframe: { uniqueName: RHINO, rank: 30 },
    melee: { uniqueName: NIKANA_PRIME, rank: 30, activeProfile: 'base', mods },
  }), { flags: {} }).snapshot().find((entity) => entity.domain === 'weapon')!;

const hit = (durationPct: number) => ({
  moddedBase: 100, statusDamageBonusPct: 0, elementBonusPct: {}, statusDurationBonusPct: durationPct,
});

/** Ticks que emite un proc a lo largo de toda su vida. */
const ticks = (effect: 'bleed' | 'ignite', durationPct: number) => {
  const target = makeIsolatedTarget({ health: 1e9, armor: 100 });
  target.applyProc(effect, hit(durationPct), 1, 0);
  let count = 0;
  for (let t = 0; t < 30; t++) count += target.advance(t, 1).filter((d) => d.value > 0).length;
  return count;
};

/** Stacks vivos a los `seconds` de un solo proc. */
const stacksAt = (effect: 'corrosion' | 'weakened', durationPct: number, seconds: number) => {
  const target = makeIsolatedTarget({ health: 1e9, armor: 100 });
  target.applyProc(effect, hit(durationPct), 1, 0);
  for (let t = 0; t < seconds; t++) target.advance(t, 1);
  return (target.effectStates.get(effect) as { count: number }).count;
};

describe('duración de estado', () => {
  it('un mod la lleva del arma a la instancia', () => {
    expect(deriveInstance(melee({})).statusDurationBonusPct).toBe(0);
    expect(deriveInstance(melee({ 0: { uniqueName: LASTING_STING, level: 10 } })).statusDurationBonusPct).toBe(110);
  });

  it('el daño en el tiempo gana ticks, redondeando hacia abajo', () => {
    expect(ticks('bleed', 0)).toBe(6);
    expect(ticks('bleed', 110)).toBe(12);
    expect(ticks('bleed', -50)).toBe(3);
  });

  it('un stack vive más', () => {
    expect(stacksAt('corrosion', 0, 9)).toBe(0);
    expect(stacksAt('corrosion', 50, 9)).toBe(1);
    expect(stacksAt('corrosion', 50, 12)).toBe(0);
    expect(stacksAt('weakened', 100, 19)).toBe(1);
  });

  it('con -100 % no queda estado', () => {
    expect(ticks('bleed', -100)).toBe(0);
    expect(ticks('ignite', -100)).toBe(0);
    expect(stacksAt('corrosion', -100, 1)).toBe(0);
  });

  it('en Heat hace más lenta la quita de armadura', () => {
    const strippedAt = (durationPct: number) => {
      const target = makeIsolatedTarget({ health: 1e9, armor: 100 });
      target.applyProc('ignite', hit(durationPct), 1, 0);
      return target.getEffectiveArmor(2) / 100;
    };
    expect(strippedAt(0)).toBeCloseTo(0.5, 6);
    expect(strippedAt(100)).toBeCloseTo(0.8333333, 6);
  });
});
