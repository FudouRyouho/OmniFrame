import { describe, expect, it } from 'vitest';
import type { BuildInstance } from '@providers/Ensemble/use-build-breakdown';
import { instanceRows, instanceTotals } from './instance-rows';

const hit: BuildInstance = {
  id: 'w:hit', kind: 'hit', source: 'w', damage: { slash: 75, heat: 25, cold: 0 }, critMultiplier: 3,
  statuses: [{ type: 'slash', perHit: 0.6 }],
};
const tick: BuildInstance = {
  id: 'w:hit/tick:slash', kind: 'tick', source: 'w', parent: 'w:hit', cause: 'Status:slash',
  damage: { true: 35 }, critMultiplier: 3, statuses: [],
};
const lash: BuildInstance = {
  id: 'w:hit/Ability:lash', kind: 'derived', source: 'w', parent: 'w:hit', cause: 'Ability:lash',
  damage: { toxin: 60 }, critMultiplier: 3, statuses: [{ type: 'toxin', perHit: 1 }],
};
const repeat: BuildInstance = { ...lash, id: 'w:hit/Arcane:dup', cause: 'Arcane:dup', condition: 'on_critical_hit' };
const nameOf = (cause: string) => ({ 'Ability:lash': 'Toxic Lash', 'Arcane:dup': 'Melee Duplicate' })[cause] ?? cause;

describe('instanceRows', () => {
  const rows = instanceRows([hit, lash, repeat, tick], nameOf);

  it('lists every instance under the one that gives birth to it', () => {
    expect(rows.map(({ name, depth, from }) => [name, depth, from])).toEqual([
      ['Hit', 0, undefined], ['Toxic Lash', 1, 'Hit'], ['Melee Duplicate', 1, 'Hit'], ['Slash Status', 1, 'Hit'],
    ]);
  });

  it('keeps the damage types that deal something, their total and the statuses in percent', () => {
    expect(rows[0]).toMatchObject({ parts: [['slash', 75], ['heat', 25]], total: 100, crit: 3, statuses: [['slash', 60]] });
  });

  it('writes the condition that triggers a row', () => {
    expect(rows[2].condition).toBe('on critical hit');
  });

  it('adds up by kind only what needs no trigger', () => {
    expect(instanceTotals(rows)).toEqual([['Hit', 100], ['Derived', 60], ['Ticks / s', 35]]);
  });
});
