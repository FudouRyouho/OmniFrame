/** Los mods de Conclave sólo se usan en PvP: el arsenal no los ofrece (#157). */
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import type { Mod, Weapon } from '@shared/types';
import { acceptsMod } from './mod-compat';

const read = <T>(name: string): T[] => JSON.parse(fs.readFileSync(`public/data/${name}.json`, 'utf8'));

describe('mods de Conclave', () => {
  const braton = read<Weapon>('weapons').find((w) => w.name === 'Braton Prime')!;
  const mods = read<Mod>('mods').filter((mod) => acceptsMod('primary', braton, mod));

  const names = mods.map((mod) => mod.name);

  it('un rifle no ofrece los exclusivos de Conclave', () => {
    expect(names).not.toContain('Loose Hatch');
    expect(names).not.toContain('Lucky Shot');
  });

  it('pero sí los que también se usan en PvE', () => {
    expect(names).toEqual(expect.arrayContaining(['Agile Aim', 'Gun Glide', 'Tactical Reload', 'Serration']));
  });
});
