import { describe, expect, it } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { Mod } from '@shared/types';
import { modDrain, modEmblem, modFrame, modSet, polarityFit, polarityGlyph, statLines } from './mod-card';

const mods = (await new NodeAdapter().read('mods')) as Mod[];
const modNamed = (name: string) => mods.find((mod) => mod.name === name)!;

describe('modFrame', () => {
  it.each([
    ['Vitality', 'common'],
    ['Killing Blow', 'uncommon'],
    ['Astral Bond', 'rare'],
    ['Primed Pressure Point', 'legendary'],
    ['Galvanized Scope', 'galvanized'],
    ['Amalgam Argonak Metal Auger', 'amalgam'],
    ['Archon Vitality', 'archon'],
    ['Melee Riven Mod', 'riven'],
  ])('%s usa el marco %s', (name, frame) => {
    expect(modFrame(modNamed(name))).toBe(frame);
  });

  it('las clases sin marco propio usan el de su rareza', () => {
    const requiem = mods.find((mod) => String(mod.mod_class) === 'Requiem')!;
    expect(modFrame(requiem)).toBe(requiem.rarity!.toLowerCase());
  });
});

describe('modDrain', () => {
  it('suma el rango máximo al costo base', () => {
    expect(modDrain(modNamed('Vitality'))).toBe('12');
  });

  it('un aura da capacidad en vez de gastarla', () => {
    expect(modDrain(modNamed('Growing Power'))).toBe('^7');
  });

  it.each([
    ['Vitality', 'vazarin', '6', 'match'],
    ['Vitality', 'madurai', '15', 'clash'],
    ['Growing Power', 'madurai', '^14', 'match'],
    ['Growing Power', 'naramon', '^5', 'clash'],
    ['Growing Power', 'omni', '^14', 'match'],
    ['Growing Power', null, '^7', undefined],
  ])('%s en un slot %s', (name, polarity, drain, fit) => {
    expect(modDrain(modNamed(name), polarity)).toBe(drain);
    expect(polarityFit(modNamed(name), polarity)).toBe(fit);
  });
});

describe('modSet', () => {
  it('sale de la ruta del mod', () => {
    expect(modSet(modNamed('Hunter Munitions'))).toBe('Hunter');
    expect(modSet(modNamed('Vitality'))).toBeNull();
  });
});

describe('modEmblem', () => {
  it('distingue aura y exilus', () => {
    expect(modEmblem(modNamed('Growing Power'))).toBe('aura');
    expect(modEmblem(modNamed('Power Drift'))).toBe('exilus');
    expect(modEmblem(modNamed('Vitality'))).toBeNull();
  });
});

describe('statLines', () => {
  it('usa el último rango', () => {
    expect(statLines(modNamed('Vitality'))).toEqual(['+100% Health']);
  });

  it('parte los saltos de línea y marca los separadores con null', () => {
    expect(statLines(modNamed('Amalgam Argonak Metal Auger'))).toEqual([
      '+3 Punch Through',
      'Damage from Daggers reduces Armor by 6.',
      null,
      'Enemies are revealed by Punch Through.',
    ]);
  });

  it('ninguna línea del catálogo conserva las marcas que resuelve', () => {
    const lines = mods.flatMap(statLines).filter((line) => line !== null);
    expect(lines.filter((line) => /\\n|<LINE_SEPARATOR>|<LOWER_IS_BETTER>/.test(line))).toEqual([]);
  });
});

describe('polarityGlyph', () => {
  it('toda polaridad con ícono en la fuente tiene el suyo', () => {
    const glyphs = ['madurai', 'vazarin', 'naramon', 'zenurik', 'unairu', 'penjaga', 'umbra'].map(polarityGlyph);
    expect(glyphs).not.toContain(null);
    expect(new Set(glyphs).size).toBe(7);
    expect(polarityGlyph('omni')).toBeNull();
    expect(polarityGlyph(null)).toBeNull();
  });
});
