/**
 * Lo diferido de habilidades, pasivas y aumentos (#249) sobre el dato real: cada entrada de
 * `ability-deferred.json` llega al tooltip de algún warframe.
 */
import { describe, expect, it } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { abilityEntries } from '@lib/ability-entries';
import type { Warframe } from '@shared/types';
import { DataRegistry } from './DataRegistry';

const warframes = await new DataRegistry(new NodeAdapter()).getDataset<Warframe>('warframes');

const notesOf = (frame: string, ability: string) =>
  abilityEntries(warframes.find((item) => item.name === frame)!).find((entry) => entry.name === ability)!.notes
    .filter((note) => !note.startsWith('Activación'));

/** `warframe · habilidad · estado` de todo lo marcado, sin repetir las versiones Prime. */
const marked = [...new Set(warframes.flatMap((warframe) => abilityEntries(warframe).flatMap((entry) =>
  entry.notes.filter((note) => !note.startsWith('Activación')).map((note) => `${warframe.name.replace(/ Prime$/, '')} · ${entry.name} · ${note.split(':')[0]}`))))];

describe('lo diferido de las habilidades', () => {
  it('marca lo parcial, lo no implementado y los aumentos', () => {
    expect(notesOf('Mirage', 'Sleight Of Hand')).toEqual([
      'Parcial · No implementado: trampas en objetos, un efecto distinto según el objeto.',
      'Explosive Legerdemain · No implementado: convertir los pickups en minas.',
    ]);
    expect(notesOf('Limbo', 'Banish')).toEqual(['No implementado: envío y retorno entre planos.']);
    expect(notesOf('Rhino', 'Iron Skin')).toEqual([]);
  });

  it('las versiones Prime llevan las mismas marcas', () => {
    expect(notesOf('Limbo Prime', 'Passive')).toEqual(notesOf('Limbo', 'Passive'));
    expect(notesOf('Limbo Prime', 'Passive')).toHaveLength(1);
  });

  it('están las 8 diferidas, las 11 parciales y los 3 aumentos', () => {
    const count = (test: (note: string) => boolean) => marked.filter((line) => test(line.split(' · ').slice(2).join(' · '))).length;
    expect(count((note) => note === 'No implementado')).toBe(8);
    expect(count((note) => note === 'Parcial · No implementado')).toBe(11 + 1); // Sirius & Orion son dos warframes
    expect(count((note) => !note.startsWith('Parcial') && note !== 'No implementado')).toBe(3);
  });
});
