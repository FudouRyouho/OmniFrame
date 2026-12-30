/** Un mod veta marcas del arma (`AOE`, `SINGLESHOT`…): el arsenal no se lo ofrece (#157). */
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import type { Mod, Weapon } from '@shared/types';
import { acceptsMod } from './mod-compat';

const read = <T>(name: string): T[] => JSON.parse(fs.readFileSync(`public/data/${name}.json`, 'utf8'));

describe('marcas de incompatibilidad del arma', () => {
  const weapons = read<Weapon>('weapons');
  const mods = read<Mod>('mods');
  const offered = (name: string) =>
    mods.filter((mod) => acceptsMod('primary', weapons.find((w) => w.name === name)!, mod)).map((mod) => mod.name);

  it('un arma de área no ofrece el mod que veta AOE', () => {
    expect(offered('Acceltra Prime')).not.toContain('Mending Shot');
    expect(offered('Braton Prime')).toContain('Mending Shot');
  });

  it('el tipo corregido trae los mods de su clase', () => {
    expect(offered('Coda Bubonico')).toContain('Point Blank');
    expect(offered('Perigale Prime')).toContain('Vigilante Armaments');
  });
});
