/**
 * Los topes de habilidad (#254) sobre el dato real, con una fuerza de 300 % que los supera a todos.
 *
 * Los topes salen de `Module:Maximization/data` y de las páginas de la wiki; nada está medido en el juego.
 */
import { describe, expect, it } from 'vitest';
import { scaleAbilityStat } from '@core/engine/formulas/ability/ability-scaling';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { AbilityStatEntry } from '@shared/types/ability';

type Entry = { groups: { stats: AbilityStatEntry[] }[] };

const override = (await new NodeAdapter().read('ability-stats.override')) as unknown as Record<string, Entry>;
const entryOf = new Map(Object.entries(override).map(([key, entry]) => [key.split('/').at(-1)!, entry]));

const AXES = { strength: 3, duration: 1, range: 1, efficiency: 1 };

/** Los valores de cada renglón con esa etiqueta: el de la habilidad y, si lo repite, el del aumento. */
const valuesOf = (ability: string, label: string) =>
  entryOf.get(ability)!.groups.flatMap((group) => group.stats)
    .filter((row) => row.label.startsWith(`${label}:`))
    .map((row) => scaleAbilityStat(row, AXES));

describe('topes de habilidad', () => {
  it.each([
    ['EmberImmolationAbility', 'Damage Reduction', [[50, 90], [25, 45]]],
    ['GlassShatterAbility', 'Damage Reduction', [[90]]],
    ['DaggerAbility', 'Defense Reduction', [[100]]],
    ['ShieldBashAbility', 'Speed Decrease', [[75]]],
    ['RunnerPlatingAbility', 'Damage Reduction', [[50, 100]]],
    ['ChoirEruptAbility', 'Damage Reduction', [[50]]],
    ['SiriusFieldAbility', 'Damage Reduction', [[45, 75]]],
  ])('%s · %s', (ability, label, expected) => {
    expect(valuesOf(ability, label)).toEqual(expected);
  });
});
