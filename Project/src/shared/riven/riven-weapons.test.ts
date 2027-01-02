/** Which weapons take a Riven, and of which class (#200). */
import { describe, expect, it } from 'vitest';
import type { Weapon } from '@shared/types';
import { rivenFamilies } from './riven-weapons';

const weapon = (name: string, kind: string, type: string, variant_family?: string) =>
  ({ name, kind, type, variant_family, unique_name: `/${name}` }) as unknown as Weapon;

describe('rivenFamilies', () => {
  const families = rivenFamilies([
    weapon('Mk1-Furis', 'secondary', 'Pistol', 'Furis'),
    weapon('Furis', 'secondary', 'Pistol', 'Furis'),
    weapon('Paris Prime', 'primary', 'Bow', 'Paris'),
    weapon('Boar', 'primary', 'Shotgun', 'Boar'),
    weapon('Skana', 'melee', 'Sword', 'Skana'),
    weapon('Loose Part', 'secondary', 'Kitgun Component', 'Part'),
    weapon('No Family', 'secondary', 'Pistol'),
  ]);

  it('lists one entry by family, sorted, with the weapon that names it', () => {
    expect(families.map((f) => [f.family, f.weapon.name])).toEqual([['Boar', 'Boar'], ['Furis', 'Furis'], ['Paris', 'Paris Prime'], ['Skana', 'Skana']]);
  });

  it('gives each its class, channel and bow mark', () => {
    expect(families.map((f) => [f.rivenClass, f.channel, f.isBow])).toEqual([
      ['shotgun', 'primary', false], ['pistol', 'secondary', false], ['rifle', 'primary', true], ['melee', 'melee', false],
    ]);
  });
});
