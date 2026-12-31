import { describe, expect, it } from 'vitest';
import type { Warframe } from '@shared/types';
import { abilityEntries } from './ability-entries';

const frame = (stats: { label: string; base_value: number | [number, number] }[], passive = 'Up to |PERCENT|%.') =>
  ({
    passive_description: passive,
    abilities: [{ name: 'Hysteria', description: 'Claws.', image_name: 'Hysteria.png', stats: { groups: [{ label: 'CLAWS', stats }] } }],
  }) as unknown as Warframe;

describe('abilityEntries', () => {
  it('separa etiqueta, tipos de daño y valor', () => {
    const [, { groups }] = abilityEntries(frame([
      { label: 'Damage: <DT_SLASH> <DT_PUNCTURE> |val1|', base_value: 250 },
      { label: 'Drain / Second: <ENERGY> |val1|', base_value: 5 },
      { label: 'Damage Reduction: |val1| - |val2|%', base_value: [40, 85] },
    ]));
    expect(groups[0].title).toBe('CLAWS');
    expect(groups[0].rows.map(({ label, value }) => [label, value])).toEqual([
      ['Damage', '250'], ['Drain / Second', '5'], ['Damage Reduction', '40 - 85%'],
    ]);
    expect(groups[0].rows[0].damageTypes).toHaveLength(2);
  });

  it('una pasiva con valores sin resolver queda sin texto', () => {
    expect(abilityEntries(frame([]))[0]).toMatchObject({ name: 'Passive', text: '' });
    expect(abilityEntries(frame([], 'Regains health.'))[0].text).toBe('Regains health.');
  });

  it('llena los huecos de la pasiva en orden, con el resolutor de la build', () => {
    const warframe = {
      ...frame([], '<DT_SLASH> lasts |DURATION|s and gains |SPEED|%.'),
      passive_stats: [{ label: 'DURATION: |val1|', base_value: 45 }, { label: 'SPEED: |val1|', base_value: 15 }],
    } as unknown as Warframe;
    expect(abilityEntries(warframe)[0].text).toBe('<DT_SLASH> lasts 45s and gains 15%.');
    expect(abilityEntries(warframe, ({ base_value }) => [(base_value as number) * 1.3])[0].text)
      .toBe('<DT_SLASH> lasts 58.5s and gains 19.5%.');
  });
});
