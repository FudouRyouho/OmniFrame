/** Compatibilidad contra el catálogo real: qué se ofrece en cada canal y qué mods acepta cada ítem. */
import { describe, it, expect } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { Arcane, BaseItem, Mod } from '@shared/types';
import type { LoadoutSlot } from '@shared/types/scene-compose';
import { itemFit } from './item-compat';
import { acceptsArcane, acceptsMod, companionGroupsOf, fitsModSlot, onePerName } from './mod-compat';

const source = new NodeAdapter();
const [warframes, weapons, companions, mods, arcanes] = (await Promise.all(
  ['warframes', 'weapons', 'companions', 'mods', 'arcanes'].map((name) => source.read(name)),
)) as [BaseItem[], BaseItem[], BaseItem[], Mod[], Arcane[]];
const catalog = [...warframes, ...weapons, ...companions];

const itemNamed = (name: string) => catalog.find((item) => item.name === name)!;
const modNames = (slot: LoadoutSlot, name: string) =>
  new Set(mods.filter((mod) => acceptsMod(slot, itemNamed(name), mod)).map((mod) => mod.name));

describe('itemFit', () => {
  it('cada canal ofrece sus ítems y no los que el catálogo guarda al lado', () => {
    expect(itemFit('primary', itemNamed('Soma Prime'))).toBe('fits');
    expect(itemFit('primary', itemNamed('Sweeper'))).toBe('no');
    expect(itemFit('companion_weapon', itemNamed('Sweeper'))).toBe('fits');
    expect(itemFit('secondary', itemNamed('Lex Prime'))).toBe('fits');
    expect(itemFit('secondary', itemNamed('Bad Baby'))).toBe('no');
    expect(itemFit('melee', itemNamed('Nikana Prime'))).toBe('fits');
    expect(itemFit('warframe', itemNamed('Volt'))).toBe('fits');
  });

  it('las piezas de un ítem modular se reconocen como piezas', () => {
    expect(itemFit('secondary', itemNamed('Catchmoon'))).toBe('part');
    expect(itemFit('melee', itemNamed('Balla'))).toBe('part');
    expect(itemFit('secondary', itemNamed('Balla'))).toBe('no');
    expect(itemFit('companion', itemNamed('Adlet Core'))).toBe('part');
    expect(itemFit('companion', itemNamed('Carrier'))).toBe('fits');
  });
});

describe('companionGroupsOf', () => {
  const groupNames = (group: 'robotic' | 'beast') =>
    new Set(mods.filter((mod) => companionGroupsOf(mod).includes(group)).map((mod) => mod.name));

  it('cada grupo tiene lo que aceptan sus compañeros, y los generales están en los dos', () => {
    const accepted = (names: string[]) => names.flatMap((name) => [...modNames('companion', name)]);
    expect([...groupNames('robotic')]).toEqual(expect.arrayContaining(accepted(['Carrier', 'Diriga', 'Bhaira Hound'])));
    expect([...groupNames('beast')]).toEqual(expect.arrayContaining(accepted(['Adarza Kavat', 'Sahasa Kubrow', 'Sly Vulpaphyla'])));
  });

  it('un mod propio está sólo en su grupo, y uno que no es de compañero, en ninguno', () => {
    expect(groupNames('beast')).not.toContain('Ammo Case');
    expect(groupNames('robotic')).toContain('Ammo Case');
    for (const mod of mods.filter(({ compat_name }) => /Claws|Kavat$/.test(compat_name ?? ''))) {
      expect(companionGroupsOf(mod), mod.name).toEqual(mod.type === 'Companion Mod' ? ['beast'] : []);
    }
    expect(groupNames('robotic')).not.toContain('Serration');
  });
});

describe('acceptsMod', () => {
  it('una variante acepta los mismos mods de clase que su arma normal', () => {
    expect([...modNames('primary', 'Soma Prime')]).toEqual(expect.arrayContaining([...modNames('primary', 'Soma')]));
    expect(modNames('primary', 'Soma Prime')).toContain('Serration');
  });

  it('arcos y francotiradores aceptan los de rifle y los suyos; una escopeta, sólo los de escopeta', () => {
    expect([...modNames('primary', 'Paris Prime')]).toEqual(expect.arrayContaining(['Serration', 'Thunderbolt']));
    expect([...modNames('primary', 'Rubico Prime')]).toEqual(expect.arrayContaining(['Serration', 'Charged Chamber']));
    expect(modNames('primary', 'Paris Prime')).not.toContain('Charged Chamber');
    expect(modNames('primary', 'Tigris Prime')).not.toContain('Serration');
    expect(modNames('primary', 'Tigris Prime')).toContain('Point Blank');
  });

  it('las secundarias aceptan los de pistola aunque sean dobles, arrojadizas o escopetas', () => {
    for (const name of ['Lex Prime', 'Afuris', 'Kunai', 'Bronco Prime']) {
      expect(modNames('secondary', name), name).toContain('Hornet Strike');
    }
  });

  it.each([
    ['Covert Lethality', 'Karyst', 'Nikana Prime'],
    ["Boreal's Contempt", 'Orthos', 'Anku'],
    ["Amar's Contempt", 'Fang', 'Karyst'],
    ["Nira's Contempt", 'Atterax', 'Orthos'],
  ])('a class mod (%s) fits its melee type and no other', (name, fits, other) => {
    expect(modNames('melee', fits)).toContain(name);
    expect(modNames('melee', other)).not.toContain(name);
  });

  it('un mod con nombre de ítem vale para sus variantes y no para un nombre parecido', () => {
    const forItem = (compat: string) => mods.find((mod) => mod.compat_name === compat)!;
    expect(acceptsMod('primary', itemNamed('Latron Prime'), forItem('Latron'))).toBe(true);
    expect(acceptsMod('secondary', itemNamed('Akbronco'), forItem('Bronco'))).toBe(false);
    expect(acceptsMod('warframe', itemNamed('Volt Prime'), forItem('Volt'))).toBe(true);
    expect(acceptsMod('warframe', itemNamed('Volt Prime'), forItem('Frost'))).toBe(false);
  });

  it('un compañero acepta los de su grupo', () => {
    const named = (compat: string) => mods.find((mod) => mod.compat_name === compat)!.name;
    expect(modNames('companion', 'Carrier')).toContain(named('ROBOTIC'));
    expect(modNames('companion', 'Carrier')).not.toContain(named('BEAST'));
    expect(modNames('companion', 'Adarza Kavat')).toContain(named('Kavat'));
    expect(modNames('companion', 'Bhaira Hound')).toContain(named('ROBOTIC'));
  });

  it('todo ítem equipable tiene mods para montar', () => {
    const slots: LoadoutSlot[] = ['warframe', 'primary', 'secondary', 'melee', 'companion', 'companion_weapon'];
    const empty = slots.flatMap((slot) => catalog
      .filter((item) => itemFit(slot, item) === 'fits' && !mods.some((mod) => acceptsMod(slot, item, mod)))
      .map((item) => `${slot}: ${item.name}`));
    expect(empty).toEqual([]);
  });
});

describe('fitsModSlot', () => {
  const volt = mods.filter((mod) => acceptsMod('warframe', itemNamed('Volt'), mod));

  it('las auras van sólo en el slot de aura, y en exilus sólo los mods exilus', () => {
    expect(volt.filter((mod) => fitsModSlot('aura', mod)).every((mod) => mod.compat_name === 'AURA')).toBe(true);
    expect(volt.filter((mod) => fitsModSlot('exilus', mod)).every((mod) => mod.is_exilus)).toBe(true);
    expect(volt.some((mod) => fitsModSlot('general', mod) && mod.compat_name === 'AURA')).toBe(false);
  });
});

describe('acceptsArcane', () => {
  it('cada canal acepta los suyos, y un arco también los de arco', () => {
    const accepted = (slot: LoadoutSlot, name: string) =>
      new Set(arcanes.filter((arcane) => acceptsArcane(slot, itemNamed(name), arcane)).map((arcane) => arcane.compat_name));
    expect(accepted('primary', 'Soma Prime')).toEqual(new Set(['primary']));
    expect(accepted('primary', 'Paris Prime')).toEqual(new Set(['primary', 'bow']));
    expect(accepted('melee', 'Nikana Prime')).toEqual(new Set(['melee']));
  });
});

describe('onePerName', () => {
  // El catálogo ya no trae copias de Serration: las versiones se arman sobre el mod real.
  const serration = mods.find((mod) => mod.name === 'Serration')!;
  const serrations = [{ ...serration, unique_name: 'flawed', is_flawed: true, stats: { ...serration.stats, rank: 3 } }, serration];

  it('de las versiones con el mismo nombre deja la conocida, y si no la no dañada', () => {
    expect(serrations.length).toBeGreaterThan(1);
    expect(onePerName(serrations, (mod) => mod.stats.rank === 10).map((mod) => mod.stats.rank)).toEqual([10]);
    expect(onePerName(serrations, () => false)[0].is_flawed).toBe(false);
  });
});
