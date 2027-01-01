/** Mods de los que el motor computa sólo una parte (#158). */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport, missingEffects } from './mount-support';

await loadEngineData(new NodeAdapter());

const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';
const mods: { unique_name: string; name: string; stats: { rank: number } }[] = JSON.parse(fs.readFileSync('public/data/mods.json', 'utf8'));
const missingOf = (name: string) => {
  const mod = mods.find((m) => m.name === name)!;
  return missingEffects(SKANA, { kind: 'mod', slot: 'melee', uniqueName: mod.unique_name, level: mod.stats.rank });
};

describe('efectos que un mod declara y el motor no computa', () => {
  it('un mod a medias dice qué línea falta, con su valor', () => {
    expect(missingOf('Quickening')).toEqual([expect.stringMatching(/^\+\d+% Combo Count Chance$/i)]);
  });

  it('un mod completo no falta en nada', () => {
    expect(missingOf('Pressure Point')).toEqual([]);
    expect(missingOf('Buzz Kill')).toEqual([]);
  });
});

describe('mods con una línea que no estaba declarada (#219)', () => {
  const RIFLE_SLOTS = { 'Crack Shot': ['secondary', '/Lotus/Weapons/Tenno/Pistol/HeavyPistol'], 'Auger Strike': ['melee', SKANA] } as const;
  it.each([
    ['Crack Shot', '+180% Weak Point Damage'],
    ['Auger Strike', 'Increase max stacks of Puncture Status by +1'],
  ] as const)('%s avisa que no computa %s', (name, line) => {
    const mod = mods.find((m) => m.name === name)!;
    const [slot, bearer] = RIFLE_SLOTS[name];
    expect(missingEffects(bearer, { kind: 'mod', slot, uniqueName: mod.unique_name, level: mod.stats.rank })).toEqual([line]);
  });
});

describe('Spectral Serration (#219)', () => {
  const RIFLE = '/Lotus/Weapons/Tenno/Rifle/Rifle';
  const mod = mods.find((m) => m.name === 'Spectral Serration')!;
  const item = { kind: 'mod', slot: 'primary', uniqueName: mod.unique_name, level: mod.stats.rank } as const;

  it('es un bono condicional y completo', () => {
    expect(createMountSupport()(RIFLE, item)).toBe('conditional');
    expect(missingEffects(RIFLE, item)).toEqual([]);
  });
});
