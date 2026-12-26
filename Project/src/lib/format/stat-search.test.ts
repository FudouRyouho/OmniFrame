import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Mod } from '@shared/types';
import { ELEMENT_COMBINATIONS } from '@core/engine/formulas/common/status-base';
import { effectText } from '@lib/effect-text';
import { matchesQuery, SEARCHABLE_STATS, searchFor } from './stat-search';

const mods: Mod[] = JSON.parse(readFileSync('public/data/mods.json', 'utf-8'));
const damage = (type: string) => searchFor(`WEAPON_ADD_${type.toUpperCase()}_DAMAGE`)!;

describe('searchFor', () => {
  it.each(SEARCHABLE_STATS)('%s encuentra algún mod', (key) => {
    expect(mods.some((mod) => matchesQuery(effectText(mod), searchFor(key)!))).toBe(true);
  });

  it('un elemento combinado busca los dos que lo forman', () => {
    for (const { a, b, result } of ELEMENT_COMBINATIONS) {
      expect(damage(result).split('|').sort()).toEqual([damage(a), damage(b)].sort());
    }
  });

  it('lo que ningún mod nombra no se busca', () => {
    expect(searchFor('WEAPON_ADD_DAMAGE')).toBeUndefined();
    expect(damage('void')).toBeUndefined();
  });
});

it('una alternativa vacía no trae todo', () => {
  expect(matchesQuery('Cold', 'heat|')).toBe(false);
  expect(matchesQuery('Cold', ' ')).toBe(true);
});
