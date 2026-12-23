/**
 * @domain Shared / Data
 *
 * `warframes.json` nombra cada habilidad con la ruta de DE (`<Warframe>/Abilities/X`) y el override con la
 * suya (`PowersuitAbilities/X`). Si no se unen, la vista queda sin nombre, icono ni stats (#101).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DataSource } from '@shared/data/DataSource';
import type { Warframe } from '@shared/types';
import { DataRegistry } from './DataRegistry';

const entry = (name: string) => ({ name, description: '', image_name: `${name}.png`, groups: [] });

const registryWith = (files: Record<string, unknown>) =>
  new DataRegistry({ read: async (key: string) => files[key] ?? {} } as unknown as DataSource);

const warframeWith = (...ids: string[]) => [{ unique_name: '/W', name: 'W', abilities: ids.map((id) => ({ unique_name: id })) }];

const readData = (key: string) => JSON.parse(readFileSync(new URL(`../../../public/data/${key}.json`, import.meta.url), 'utf8'));

describe('DataRegistry — habilidades', () => {
  it('une la habilidad con su ficha aunque la ruta sea otra', async () => {
    const [warframe] = await registryWith({
      warframes: warframeWith('/Lotus/Powersuits/Berserker/Abilities/HookAbility'),
      'ability-stats.override': {
        '/Lotus/Powersuits/Archwing/ArchwingAbilities/HookAbility': entry('ArchwingHook'),
        '/Lotus/Powersuits/PowersuitAbilities/HookAbility': entry('Hook'),
      },
    }).getDataset<Warframe>('warframes');
    expect(warframe.abilities[0]).toMatchObject({ name: 'Hook', image_name: 'Hook.png', stats: { name: 'Hook' } });
  });

  it('la ruta exacta gana, y sin ficha la habilidad queda como vino', async () => {
    const exact = '/Lotus/Powersuits/Archwing/ArchwingAbilities/HookAbility';
    const unknown = '/Lotus/Powersuits/New/Abilities/NewAbility';
    const [warframe] = await registryWith({
      warframes: warframeWith(exact, unknown),
      'ability-stats.override': { [exact]: entry('ArchwingHook'), '/Lotus/Powersuits/PowersuitAbilities/HookAbility': entry('Hook') },
    }).getDataset<Warframe>('warframes');
    expect(warframe.abilities[0].name).toBe('ArchwingHook');
    expect(warframe.abilities[1]).toEqual({ unique_name: unknown });
  });

  it('con los datos reales, Ash muestra sus cuatro habilidades', async () => {
    const files = Object.fromEntries(['warframes', 'ability-stats.override', 'passives'].map((key) => [key, readData(key)]));
    const warframes = await registryWith(files).getDataset<Warframe>('warframes');
    const ash = warframes.find((warframe) => warframe.name === 'Ash')!;
    expect(ash.abilities.map((ability) => ability.name)).toEqual(['Shuriken', 'Smoke Screen', 'Teleport', 'Blade Storm']);
    expect(ash.abilities.every((ability) => ability.image_name)).toBe(true);
  });
});
