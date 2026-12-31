/**
 * Los multiplicadores de habilidad sobre el dato real: warframe y mods equipados, fuerza calculada
 * por el motor y renglones de `ability-stats.override.json`.
 *
 * Los valores esperados salen de la carta y de la fuerza de cada build, a mano. Qué renglón escala el
 * total y cuál el bono sale de la wiki; nada está medido en el juego.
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

type Entry = { groups?: { label?: string; stats: AbilityStatEntry[] }[] };

const source = new NodeAdapter();
await loadEngineData(source);
const warframes = (await source.read('warframes')) as (BaseItem & { abilities: { unique_name: string }[] })[];
const override = (await source.read('ability-stats.override')) as unknown as Record<string, Entry>;

const entryOf = new Map(Object.entries(override).map(([key, entry]) => [key.split('/').at(-1)!, entry]));
const rows = [...new Set(warframes.flatMap((frame) => frame.abilities.map((a) => a.unique_name.split('/').at(-1)!)))]
  .flatMap((ability) => (entryOf.get(ability)?.groups ?? []).flatMap((group) => group.stats.map((stat) => ({ ability, stat }))))
  .filter(({ stat }) => /\|val\d+\|\s*x/i.test(stat.label));

const MODS = '/Lotus/Upgrades/Mods/Warframe';
const INTENSIFY = { uniqueName: `${MODS}/AvatarAbilityStrengthMod`, level: 5 };
const BLIND_RAGE = { uniqueName: `${MODS}/DualStat/CorruptedPowerEfficiencyWarframe`, level: 10 };
const OVEREXTENDED = { uniqueName: `${MODS}/DualStat/CorruptedRangePowerWarframe`, level: 5 };

/** La fuerza sale del motor: se equipa el warframe y los mods como en el arsenal. */
function axesOf(frame: string, mods: { uniqueName: string; level: number }[]) {
  const store = new EnsembleStore();
  store.setItem('warframe', warframes.find((item) => item.name === frame)!.unique_name);
  mods.forEach((mod, slot) => store.setMod('warframe', slot, mod));
  return abilityAxesOf(createViewModelSource(store)())!;
}

function valueOf(frame: string, mods: typeof INTENSIFY[], ability: string, label: string) {
  const { stat } = rows.find((row) => row.ability === ability && row.stat.upgrade_by && row.stat.label.startsWith(`${label}:`))!;
  return scaleAbilityStat(stat, axesOf(frame, mods));
}

/** [warframe, habilidad, renglón, a 130 %, a 229 %, a 70 %] */
const CASES: [string, string, string, number, number, number][] = [
  // Escala el total: la carta por la fuerza.
  ['Banshee', 'SonarAbility', 'Damage Multiplier', 6.5, 11.45, 3.5],
  ['Rhino', 'IronSkinAbility', 'Armor Multiplier', 3.25, 5.725, 1.75],
  ['Wukong', 'MonkeyDeathNewAbility', 'Armor Multiplier', 1.95, 3.435, 1.05],
  ['Cyte-09', 'FrumentariusSniperAbility', 'Damage Multiplier', 1.625, 2.8625, 0.875],
  ['Octavia', 'BardCharmAbility', 'Speed Multiplier', 1.95, 3.435, 1.05],
  ['Nezha', 'NezhaSpearAbility', 'Damage Multiplier', 1.95, 3.435, 1.05],
  // Escala sólo el bono: 1 más el bono por la fuerza.
  ['Saryn', 'ShedAbility', 'Speed Multiplier', 1.65, 2.145, 1.35],
  ['Khora', 'KhoraKavatAbility', 'Speed Multiplier', 1.195, 1.3435, 1.105],
  ['Vauban', 'TrapperMultinadeAbility', 'Damage Multiplier', 1.325, 1.5725, 1.175],
  ['Volt', 'SpeedAbility', 'Speed Multiplier', 1.975, 2.7175, 1.525],
];

describe('multiplicadores de habilidad con el dato real', () => {
  it('el motor calcula la fuerza de las tres builds', () => {
    expect(axesOf('Rhino', [INTENSIFY]).strength).toBeCloseTo(1.3);
    expect(axesOf('Rhino', [INTENSIFY, BLIND_RAGE]).strength).toBeCloseTo(2.29);
    expect(axesOf('Rhino', [INTENSIFY, OVEREXTENDED]).strength).toBeCloseTo(0.7);
  });

  it.each(CASES)('%s · %s · %s', (frame, ability, label, at130, at229, at70) => {
    expect(valueOf(frame, [INTENSIFY], ability, label)[0]).toBeCloseTo(at130);
    expect(valueOf(frame, [INTENSIFY, BLIND_RAGE], ability, label)[0]).toBeCloseTo(at229);
    expect(valueOf(frame, [INTENSIFY, OVEREXTENDED], ability, label)[0]).toBeCloseTo(at70);
  });

  it('un rango escala sus dos extremos', () => {
    const [min, max] = valueOf('Octavia', [INTENSIFY], 'BardAmplifyAbility', 'Damage Multiplier');
    expect(min).toBeCloseTo(0.325);
    expect(max).toBeCloseTo(2.6);
  });

  it('un multiplicador de duración escala con la duración', () => {
    const continuity = { uniqueName: `${MODS}/AvatarAbilityDurationMod`, level: 5 };
    expect(valueOf('Rhino', [continuity], 'RhinoRoarAbility', 'Debuff Duration')[0]).toBeCloseTo(1.3);
  });

  it('los marcados como bono son exactamente éstos', () => {
    const marked = rows.filter(({ stat }) => stat.bonus).map(({ ability, stat }) => `${ability} · ${stat.label.split(':')[0]}`);
    expect(marked.sort()).toEqual([
      'CloneTheDeadAbility · Damage Multiplier',
      'CloneTheDeadAbility · Health Multiplier',
      'CloneTheDeadAbility · Shield Multiplier',
      'GlassRingAbility · Damage Multiplier',
      'GlassShatterAbility · Damage Multiplier',
      'KhoraKavatAbility · Speed Multiplier',
      'RangerStealAbility · Headshot Damage',
      'ShedAbility · Speed Multiplier',
      'SpeedAbility · Speed Multiplier',
      'TrapperMultinadeAbility · Damage Multiplier',
      'TrapperMultinadeAbility · Speed Multiplier',
      'YinYangSwitchAbility · Damage Multiplier',
    ]);
  });

  it('los dos que la wiki no cierra no declaran escalado y quedan en su base', () => {
    const PENDING = [
      ['RangerControlAbility', 'Multiplier Growth'],
      ['YinYangAuraAbility', 'Damage Multiplier'],
    ];
    for (const [ability, label] of PENDING) {
      const found = rows.filter((row) => row.ability === ability && row.stat.label.startsWith(`${label}:`) && !row.stat.upgrade_type);
      expect(found.length, ability).toBeGreaterThan(0);
      expect(found.filter(({ stat }) => stat.upgrade_by), ability).toEqual([]);
    }
  });

  it('ningún multiplicador quedó leído como miles', () => {
    const huge = rows.filter(({ stat }) => [stat.base_value].flat().some((value) => value >= 100));
    expect(huge.map(({ ability }) => ability)).toEqual([]);
  });
});
