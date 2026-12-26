import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Arcane } from '@shared/types';
import { arcaneCategories } from './arcane-categories';

const arcanes: Arcane[] = JSON.parse(readFileSync('public/data/arcanes.json', 'utf-8'));
const of = (name: string) => arcaneCategories(arcanes.filter((arcane) => arcane.name === name).at(-1)!);

describe('arcaneCategories', () => {
  // Las que se asignaron a mano en el artboard, leyendo el texto de cada uno.
  it.each([
    ['Arcane Grace', ['health']],
    ['Arcane Persistence', ['health']],
    ['Secondary Targe', ['shields']],
    ['Arcane Guardian', ['armor']],
    ['Arcane Warmth', ['resistance']],
    ['Arcane Battery', ['energy']],
    ['Arcane Energize', ['energy']],
    ['Molt Augmented', ['abilities']],
    ...['Arcane Fury', 'Cascadia Empowered', 'Cascadia Flare', 'Secondary Dauntless', 'Secondary Fortifier', 'Secondary Irradiate', 'Secondary Shiver', 'Secondary Surge']
      .map((name): [string, string[]] => [name, ['weapon damage']]),
    ...['Arcane Avenger', 'Arcane Velocity', 'Cascadia Accuracy', 'Cascadia Overcharge', 'Conjunction Voltage', 'Secondary Cryogenic', 'Secondary Encumber', 'Secondary Enervate', 'Secondary Kinship', 'Secondary Outburst']
      .map((name): [string, string[]] => [name, ['weapon stats']]),
    ...['Secondary Deadhead', 'Secondary Dexterity', 'Secondary Merciless']
      .map((name): [string, string[]] => [name, ['weapon damage', 'weapon stats']]),
  ])('%s', (name, expected) => {
    expect(of(name)).toEqual(expected);
  });

  it('lo que activa un arcano, o lo que cuenta, no lo clasifica', () => {
    expect(of('Molt Efficiency')).toEqual(['abilities']); // «While Shields are Active»
    expect(of('Primary Bulwark')).toEqual(['weapon damage']); // «for each unit of armor»
    expect(of('Primary Overcharge')).toEqual(['weapon stats']); // «35% of Max Energy as Multishot»
    expect(of('Arcane Escapist')).toEqual(['health']); // «consume 3 stacks»
  });

  it('el daño crítico es una stat y no daño, y aplicar estados también', () => {
    expect(of('Shotgun Chipflip')).toEqual(['weapon stats']);
    expect(of('Melee Influence')).toEqual(['weapon stats']);
  });

  it('lo que ninguna categoría del juego cubre queda sin categoría', () => {
    expect(of('Arcane Consequence')).toEqual([]); // movilidad
  });
});
