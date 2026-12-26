/**
 * Los números de la carta de una habilidad, movidos por las stats del warframe. No crea golpes ni aplica
 * buffs: sólo dice cuánto vale cada renglón con la build puesta.
 *
 * @SSoT docs/data/schemas/abilities/formula-patterns.md
 */
import type { AbilityStatEntry, AbilityUpgradeBy } from '@shared/types/ability';

/** Las cuatro stats de habilidad, donde 1 es el 100 %. */
export interface AbilityAxes {
  strength: number;
  duration: number;
  range: number;
  efficiency: number;
}

/** El costo nunca baja de la cuarta parte; el drenaje, además, no pasa del 175 % de su base. */
const MIN_ENERGY = 0.25;
const MAX_DRAIN = 1.75;

const FACTORS: Record<AbilityUpgradeBy, (axes: AbilityAxes) => number> = {
  AVATAR_ABILITY_STRENGTH: ({ strength }) => strength,
  AVATAR_ABILITY_DURATION: ({ duration }) => duration,
  AVATAR_ABILITY_RANGE: ({ range }) => range,
  AVATAR_ABILITY_EFFICIENCY: ({ efficiency }) => efficiency,
  ENERGY_COST: ({ efficiency }) => Math.max(MIN_ENERGY, 2 - efficiency),
  ENERGY_DRAIN: ({ efficiency, duration }) => Math.min(MAX_DRAIN, Math.max(MIN_ENERGY, (2 - efficiency) / duration)),
};

/** `|val1|x`: la carta escribe el total (`1,75x`) y no el bono (`+75%`). */
export const isMultiplierLabel = (label = ''): boolean => /\|val\d+\|\s*x/i.test(label);

const asList = <T>(value: T | readonly T[]): readonly T[] => (Array.isArray(value) ? value : [value]) as readonly T[];
const at = (limit: number | readonly number[] | undefined, index: number) => (limit === undefined ? undefined : asList(limit)[index] ?? asList(limit)[0]);

/**
 * Los valores de un renglón: uno, o los dos de un rango.
 *
 * Un multiplicador escala su bono y no el total, pero la carta no dice cuáles son un bono. Sólo se sabe de
 * los que declaran `upgrade_type`; los demás quedan en su base antes que mostrar un número inventado.
 */
export function scaleAbilityStat(stat: AbilityStatEntry, axes: AbilityAxes): number[] {
  const values = asList<number>(stat.base_value);
  const multiplies = isMultiplierLabel(stat.label);
  if (!stat.upgrade_by || (multiplies && !stat.upgrade_type)) return [...values];

  const product = asList(stat.upgrade_by).reduce((total, axis) => total * FACTORS[axis](axes), 1);
  const factor = stat.inverse ? 1 / product : product;
  return values.map((base, index) => {
    const scaled = multiplies ? 1 + (base - 1) * factor : base * factor;
    return Math.max(at(stat.floor, index) ?? -Infinity, Math.min(at(stat.cap, index) ?? Infinity, scaled));
  });
}
