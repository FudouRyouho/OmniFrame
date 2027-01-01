/** Los mods que DE dejó de publicar siguen en el catálogo, enteros y una sola vez (#145). */
import { describe, expect, it } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { BaseItem, Mod } from '@shared/types';
import { acceptsMod } from '@shared/compat/mod-compat';

const source = new NodeAdapter();
const mods = (await source.read('mods')) as Mod[];
const weapons = (await source.read('weapons')) as BaseItem[];
const NAMES = ['Maglev', 'Quick Thinking', 'Metamorphic Magazine', 'Combat Reload', 'Eximus Advantage', 'Range Advantage'];

describe('mods que sólo conserva la wiki', () => {
  it('no queda ningún mod roto', () => {
    expect(mods.filter((mod) => mod.is_flawed || mod.unique_name.includes('/Beginner/'))).toEqual([]);
  });

  it.each(NAMES)('%s está una vez, con sus 5 rangos', (name) => {
    const found = mods.filter((mod) => mod.name === name);
    expect(found).toHaveLength(1);
    expect(found[0].stats.rank).toBe(5);
    expect(found[0].stats.level_stats).toHaveLength(6);
  });

  it.each([['Eximus Advantage', 'Zylok'], ['Range Advantage', 'Akjagara']])('%s es un mod secundario de %s', (name, weapon) => {
    const mod = mods.find((m) => m.name === name)!;
    expect(mod.type).toBe('Secondary Mod');
    expect(acceptsMod('secondary', weapons.find((w) => w.name === weapon)!, mod)).toBe(true);
  });
});
