// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { BaseItem } from '@shared/types';
import { useItemsFilters } from './use-items-filters';

describe('useItemsFilters', () => {
  it('no recorta la colección, por grande que sea', () => {
    const items = Array.from({ length: 1000 }, (_, index) => ({ id: `${index}`, name: `Mod ${index}` }) as BaseItem);
    const { result } = renderHook(() => useItemsFilters({ items }));
    expect(result.current.filteredItems).toHaveLength(1000);
  });

  it.each([
    ['polearm', ['Orthos', 'Bo']],
    ['scythe', ['Anku', 'Corufell']],
  ])('groups the %s melee filter by weapon type, not by tag', (filter, expected) => {
    const items = [['Orthos', 'Polearm'], ['Bo', 'Staff'], ['Anku', 'Scythe'], ['Corufell', 'Heavy Scythe']]
      .map(([name, type]) => ({ id: name, name, kind: 'melee', type, tags: ['polearm'] }) as unknown as BaseItem);
    const { result } = renderHook(() => useItemsFilters({ items, initial_category: 'melee', initial_family: filter }));
    expect(result.current.filteredItems.map((item) => item.name).sort()).toEqual([...expected].sort());
  });
});
