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
});
