/** Puncture holds 5 stacks; Auger Strike and its kin raise that cap for whoever mounts them (#148). */
import { describe, expect, it } from 'vitest';
import { EFFECT_BEHAVIORS } from '../../formulas/status/behaviors';
import { emitterLawDeviations } from '../../contracts/law-params';
import type { AttributeNode } from '../../contracts/primitives';
import type { ProcContext } from '../../formulas/status/effect-behavior';

const weakened = EFFECT_BEHAVIORS.weakened!;

const critAfter = (procs: number, extraStacks?: number) => {
  const lawDeviations = extraStacks
    ? emitterLawDeviations({ WEAPON_FLAT_PUNCTURE_MAX_STACKS: { final: extraStacks } as AttributeNode })
    : undefined;
  const ctx = { hit: { lawDeviations }, receiver: undefined } as unknown as ProcContext;
  const state = weakened.applyProc({ count: 0 }, ctx, procs, 0);
  return weakened.critModifier!(state, 0).critChanceAdd;
};

describe('puncture max stacks', () => {
  it('caps at 5 stacks, +25 % crit chance', () => {
    expect(critAfter(8)).toBe(25);
  });

  it('a declared extra stack raises the cap and its crit chance', () => {
    expect(critAfter(8, 1)).toBe(30);
    expect(critAfter(8, 2)).toBe(35);
  });
});
