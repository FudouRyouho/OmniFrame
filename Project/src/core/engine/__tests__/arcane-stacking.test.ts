/**
 * Arcanos de los acólitos: Deadhead, Merciless y Dexterity (#225).
 *
 * A rango 5 los seis llegan a +360 % de daño con los stacks al tope, sumado con los mods de daño base
 * (confirmado por el usuario). La segunda línea de cada uno sólo aparece a rango 5.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import type { SimulationContext } from '../contracts';
import { scene, player, withArcanes } from '@shared/types/scene-compose';
import { consume } from '../output/consume';
import { arcaneSlots, laetum, soma, LAETUM, SOMA_PRIME } from '../fixtures/builds';

import arcaneStats from '../../../../public/data/arcane-stats.override.json';

await loadEngineData(new NodeAdapter());

type ArcaneEntry = { stats: { values: { base_value: number[] }[] }[] };

const BASE = '/Lotus/Upgrades/CosmeticEnhancers/Offensive/';

// [nombre, slot, sufijo del id, por stack a rango 0, por stack a rango 5, tope de stacks]
const ARCANES = [
  ['Primary Deadhead', 'primary', 'PrimaryDamageOnNoMelee', 20, 120, 3],
  ['Primary Dexterity', 'primary', 'PrimaryDamageOnMeleeKill', 10, 60, 6],
  ['Primary Merciless', 'primary', 'PrimaryDamageOnKill', 5, 30, 12],
  ['Secondary Deadhead', 'secondary', 'SecondaryDamageOnNoMelee', 20, 120, 3],
  ['Secondary Dexterity', 'secondary', 'SecondaryDamageOnMeleeKill', 10, 60, 6],
  ['Secondary Merciless', 'secondary', 'SecondaryDamageOnKill', 5, 30, 12],
] as const;

type Slot = 'primary' | 'secondary';

const weapon = (slot: Slot) =>
  slot === 'primary' ? { build: () => soma(), id: SOMA_PRIME } : { build: () => laetum(), id: LAETUM };

/** El `mods_add_pct` que el arcano suma a un nodo, contra la misma build sin él. */
function added(slot: Slot, suffix: string, rank: number, node: string, context?: Partial<SimulationContext>) {
  const { build, id } = weapon(slot);
  // La build sin arcano no tiene nodo para los stats que sólo trae el arcano.
  const read = (s: ReturnType<typeof build>) => {
    const entity = consume(s, context).snapshot().find((e) => e.unique_name === id);
    return entity?.attributes[node]?.mods_add_pct ?? 0;
  };
  const equipped = scene(withArcanes(player(build()), slot, arcaneSlots({ 0: { itemId: BASE + suffix, rank } })));
  return read(equipped) - read(build());
}

const atStacks = (suffix: string, stacks: number) => ({ variables: { [`stack_decay:${BASE}${suffix}`]: stacks } });

describe.each(ARCANES)('%s', (_name, slot, suffix, perStackR0, perStackR5, maxStacks) => {
  const damage = (rank: number, context?: Partial<SimulationContext>) =>
    added(slot, suffix, rank, 'WEAPON_ADD_DAMAGE', context);

  it('no suma nada en reposo', () => {
    expect(damage(5, { flags: {} })).toBeCloseTo(0, 5);
  });

  it('suma de a un stack y se detiene en el tope', () => {
    expect(damage(5, atStacks(suffix, 1))).toBeCloseTo(perStackR5, 5);
    expect(damage(0, atStacks(suffix, 1))).toBeCloseTo(perStackR0, 5);
    expect(damage(5, atStacks(suffix, 99))).toBeCloseTo(perStackR5 * maxStacks, 5);
  });

  it('llega al tope con las condicionales encendidas', () => {
    expect(damage(5)).toBeCloseTo(360, 5);
  });
});

describe('Segunda línea de los arcanos de acólito: sólo a rango 5', () => {
  it.each([
    ['primary', 'PrimaryDamageOnKill', 'WEAPON_ADD_RELOAD_SPEED', 30],
    ['secondary', 'SecondaryDamageOnKill', 'WEAPON_ADD_RELOAD_SPEED', 30],
    ['primary', 'PrimaryDamageOnNoMelee', 'WEAPON_ADD_RECOIL', -50],
    ['secondary', 'SecondaryDamageOnNoMelee', 'WEAPON_ADD_RECOIL', -50],
  ] as const)('%s %s on %s', (slot, suffix, node, value) => {
    expect(added(slot, suffix, 4, node, { flags: {} })).toBeCloseTo(0, 5);
    expect(added(slot, suffix, 5, node, { flags: {} })).toBeCloseTo(value, 5);
  });

  // Headshot y combo duration todavía no tienen nodo en el arma: sólo se puede comprobar el dato.
  it.each(ARCANES)('%s declara su segunda línea sólo a rango 5', (_name, _slot, suffix) => {
    const [, ...extra] = (arcaneStats as unknown as Record<string, ArcaneEntry>)[BASE + suffix].stats;
    for (const stat of extra) {
      expect(stat.values[0].base_value.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
      expect(stat.values[0].base_value[5]).not.toBe(0);
    }
  });
});
