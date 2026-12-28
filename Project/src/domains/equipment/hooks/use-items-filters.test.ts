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

  it.each([
    ['warframe', ['Vitality', 'Steel Charge', 'Accumulating Whipclaw']],
    ['aura', ['Steel Charge']],
    ['augment', ['Accumulating Whipclaw', 'Damzav-Vati']],
    ['primary', ['Serration', 'Point Blank', 'Damzav-Vati']],
    ['secondary', ['Hornet Strike']],
    ['melee', ['Pressure Point']],
    ['stance', ['Reaping Spiral']],
    ['exilus', ['Vigilante Supplies']],
    ['vehicle', ['Kinetic Friction']],
  ])('filters %s mods by what the mod says about itself', (filter, expected) => {
    const items = ([
      ['Vitality', 'Warframe Mod', 'WARFRAME'],
      ['Steel Charge', 'Warframe Mod', 'AURA'],
      ['Accumulating Whipclaw', 'Warframe Mod', 'Khora'],
      ['Serration', 'Primary Mod', 'Rifle'],
      ['Point Blank', 'Shotgun Mod', 'Shotgun'],
      ['Damzav-Vati', 'Primary Mod', 'Grakata', { is_weapon_augment: true }],
      ['Hornet Strike', 'Secondary Mod', 'Pistol'],
      ['Pressure Point', 'Melee Mod', 'Melee'],
      ['Reaping Spiral', 'Stance Mod', 'Scythes'],
      ['Vigilante Supplies', 'Mod Set Mod', null, { is_exilus: true }],
      ['Kinetic Friction', 'K-Drive Mod', 'K-Drive'],
    ] as const).map(([name, type, compat_name, extra]) =>
      ({ id: name, name, domain: 'mod', kind: 'mod', family: 'mod', type, compat_name, tags: [], ...extra }) as unknown as BaseItem);
    const { result } = renderHook(() => useItemsFilters({ items, initial_category: filter }));
    expect(result.current.filteredItems.map((item) => item.name).sort()).toEqual([...expected].sort());
  });
});
