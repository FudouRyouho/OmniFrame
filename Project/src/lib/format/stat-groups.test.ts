import { describe, expect, it } from 'vitest';
import { groupStats } from './stat-groups';

const entry = (key: string, label: string) => ({ key, label, value: '1' });

describe('groupStats', () => {
  it('las generales van primero, y habilidad y daño llevan título', () => {
    const groups = groupStats([
      entry('WEAPON_ADD_HEAT_DAMAGE', 'HEAT'),
      entry('WEAPON_ADD_CRIT_CHANCE', 'CRIT CHANCE'),
      entry('WEAPON_ADD_MULTISHOT', 'MULTISHOT'),
      entry('AVATAR_ADD_ABILITY_RANGE', 'ABILITY RANGE'),
      entry('AVATAR_ADD_HEALTH_MAX', 'HEALTH'),
    ]);
    expect(groups.map(({ title, rows }) => [title, rows.map(({ label }) => label)])).toEqual([
      [undefined, ['MULTISHOT', 'HEALTH']],
      ['Ability', ['RANGE']],
      ['Damage', ['HEAT', 'CRIT CHANCE']],
    ]);
  });

  it('sin stats no hay grupos vacíos', () => {
    expect(groupStats([])).toEqual([]);
  });
});
