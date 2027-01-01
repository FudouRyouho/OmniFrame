/** El slot de stance: cada clase cuerpo a cuerpo ofrece las suyas, y ningún otro slot las acepta (#157). */
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import type { Mod, Weapon } from '@shared/types';
import { acceptsMod, fitsModSlot } from './mod-compat';

const read = <T>(name: string): T[] => JSON.parse(fs.readFileSync(`public/data/${name}.json`, 'utf8'));

const weapons = read<Weapon>('weapons');
const mods = read<Mod>('mods');
const stances = mods.filter((mod) => mod.type === 'Stance Mod');
const stancesFor = (weapon: Weapon) => stances.filter((mod) => acceptsMod('melee', weapon, mod));
const named = (name: string) => weapons.find((weapon) => weapon.name === name)!;

describe('stances', () => {
  it('un arma ofrece las de su clase y no las de otra', () => {
    const offered = stancesFor(named('Nikana Prime')).map((mod) => mod.compat_name);
    expect(offered.length).toBeGreaterThan(0);
    expect(new Set(offered)).toEqual(new Set(['Nikanas']));
  });

  it('toda clase de melee tiene al menos una', () => {
    // Un Zaw se arma por piezas y `Melee` no es una clase: ninguno de los dos la dice.
    const without = weapons
      .filter((weapon) => weapon.kind === 'melee' && weapon.type !== 'Zaw Component' && weapon.type !== 'Melee')
      .filter((weapon) => stancesFor(weapon).length === 0)
      .map((weapon) => weapon.type);
    expect([...new Set(without)]).toEqual([]);
  });

  it('las de Conclave no se ofrecen', () => {
    expect(stancesFor(named('Nikana Prime')).filter((mod) => mod.unique_name.includes('PvP'))).toEqual([]);
  });

  it('sólo entran en el slot de stance, y nada más entra en él', () => {
    const stance = stancesFor(named('Nikana Prime'))[0];
    const reach = mods.find((mod) => mod.name === 'Reach')!;
    expect(fitsModSlot('stance', stance)).toBe(true);
    expect(fitsModSlot('general', stance)).toBe(false);
    expect(fitsModSlot('exilus', stance)).toBe(false);
    expect(fitsModSlot('stance', reach)).toBe(false);
  });
});
