/**
 * Los renglones de habilidad que no declaraban con qué stat escalan: warframe y mods equipados,
 * ejes calculados por el motor y renglones de `ability-stats.override.json`.
 *
 * El stat de cada renglón sale de `Module:Maximization/data` y de las páginas de cada habilidad en la
 * wiki; nada está medido en el juego.
 */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { scaleAbilityStat } from '@core/engine/formulas/ability/ability-scaling';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { AbilityStatEntry } from '@shared/types/ability';
import type { BaseItem } from '@shared/types';
import { createViewModelSource } from './view-model-source';
import { abilityAxesOf } from './use-ability-values';

type Entry = { groups?: { stats: AbilityStatEntry[] }[] };

const source = new NodeAdapter();
await loadEngineData(source);
const warframes = (await source.read('warframes')) as BaseItem[];
const override = (await source.read('ability-stats.override')) as unknown as Record<string, Entry>;
const entryOf = new Map(Object.entries(override).map(([key, entry]) => [key.split('/').at(-1)!, entry]));

const MODS = '/Lotus/Upgrades/Mods/Warframe';
const INTENSIFY = { uniqueName: `${MODS}/AvatarAbilityStrengthMod`, level: 5 };
const CONTINUITY = { uniqueName: `${MODS}/AvatarAbilityDurationMod`, level: 5 };
const STRETCH = { uniqueName: `${MODS}/AvatarAbilityRangeMod`, level: 5 };
const STREAMLINE = { uniqueName: `${MODS}/AvatarAbilityEfficiencyMod`, level: 5 };

function axesOf(frame: string, mods: { uniqueName: string; level: number }[]) {
  const store = new EnsembleStore();
  store.setItem('warframe', warframes.find((item) => item.name === frame)!.unique_name);
  mods.forEach((mod, slot) => store.setMod('warframe', slot, mod));
  return abilityAxesOf(createViewModelSource(store)())!;
}

function valueOf(frame: string, mods: typeof INTENSIFY[], ability: string, label: string) {
  const stat = entryOf.get(ability)!.groups!.flatMap((group) => group.stats)
    .find((row) => row.label.startsWith(`${label}:`))!;
  return scaleAbilityStat(stat, axesOf(frame, mods));
}

/** [warframe, mod, habilidad, renglón, valor con el mod] */
const CASES: [string, typeof INTENSIFY, string, string, number][] = [
  // Fuerza: 130 %.
  ['Qorvex', INTENSIFY, 'ConcretePillarAbility', 'Damage', 1300],
  ['Citrine', INTENSIFY, 'GeodeShardsAbility', 'Health Orb Drop', 65],
  ['Koumei', INTENSIFY, 'KoumeiBlockAbility', 'Heal Multiplier', 1.3],
  // Duración: 130 %.
  ['Qorvex', CONTINUITY, 'ConcretePillarAbility', 'Duration', 45.5],
  // Alcance: 145 %.
  ['Equinox', STRETCH, 'YinYangAuraAbility', 'Radius', 23.2],
  // Eficiencia: 130 %, así que el costo queda en 70 %.
  ['Qorvex', STREAMLINE, 'ConcreteLaserAbility', 'Drain', 70],
  ['Mesa', STREAMLINE, 'GunFuAbility', 'Drain', 17.5],
];

describe('renglones que no declaraban su stat, con el dato real', () => {
  it.each(CASES)('%s · %#', (frame, mod, ability, label, expected) => {
    expect(valueOf(frame, [mod], ability, label)[0]).toBeCloseTo(expected);
  });

  it('los topes se respetan', () => {
    expect(valueOf('Atlas', [INTENSIFY], 'BrawlerGazeAbility', 'Rumbler Heal')).toEqual([100]);
    expect(valueOf('Trinity', [CONTINUITY], 'EnergyVampireAbility', 'Pulse Interval')).toEqual([2.25]);
  });
});
