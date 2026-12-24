/** Versiones y mods propios contra el catálogo real. */
import { describe, expect, it } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { BaseItem, Mod } from '@shared/types';
import { modsFor, versionsOf } from './item-versions';

const source = new NodeAdapter();
const [warframes, weapons, companions, mods] = (await Promise.all(
  ['warframes', 'weapons', 'companions', 'mods'].map((name) => source.read(name)),
)) as [BaseItem[], BaseItem[], BaseItem[], Mod[]];

const versions = (catalog: BaseItem[], name: string) =>
  versionsOf(catalog.find((item) => item.name === name)!, catalog).map((item) => item.name);
const own = (catalog: BaseItem[], name: string) =>
  modsFor(catalog.find((item) => item.name === name)!, mods).map((mod) => mod.name);

describe('versionsOf', () => {
  it('reúne las versiones, la normal primero, desde cualquiera de ellas', () => {
    expect(versions(weapons, 'Prisma Tetra')).toEqual(['Tetra', 'Tenet Tetra', 'Prisma Tetra']);
    expect(versions(weapons, 'Braton')).toEqual(['Braton', 'Mk1-Braton', 'Braton Prime', 'Braton Vandal']);
    expect(versions(warframes, 'Valkyr Prime')).toEqual(['Valkyr', 'Valkyr Prime']);
    expect(versions(companions, 'Carrier')).toEqual(['Carrier', 'Carrier Prime']);
  });

  it('un nombre parecido no es una versión, y sin otras no hay lista', () => {
    expect(versions(weapons, 'Bronco')).not.toContain('Akbronco');
    expect(versions(weapons, 'Laetum')).toEqual([]);
  });
});

describe('modsFor', () => {
  it('son los que nombran al ítem, no los de su clase', () => {
    expect(own(weapons, 'Tenet Tetra')).toEqual(['Focused Acceleration', 'Kinetic Ricochet']);
    expect(own(companions, 'Carrier Prime')).toEqual(['Ammo Case', 'Looter']);
    expect(own(warframes, 'Valkyr Prime')).toContain('Eternal War');
    expect(own(weapons, 'Laetum')).not.toContain('Hornet Strike');
  });
});
