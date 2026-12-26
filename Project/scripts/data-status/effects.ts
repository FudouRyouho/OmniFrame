/** Cuánto de los efectos de una entrada está escrito en su override con `upgrade_type`. */
import { resolveUpgradeEntry } from '@shared/types/modifier'

export type Translation = 'full' | 'partial' | 'none'

/** Un valor de un efecto, tal como lo escriben los overrides de mods, arcanos, perks y shards. */
export interface EffectValue {
  upgrade_type?: string | null
  base_value?: unknown
}

export interface EffectSummary {
  translation: Translation
  /** Todos los efectos conocidos tienen valor y un token que el motor reconoce. */
  isUsable: boolean
  /** Tokens escritos que el motor no reconoce. */
  unrecognizedTokens: string[]
}

/**
 * `expectedCount` son los efectos que nombra el texto del juego: si el override trae menos, está
 * incompleto aunque todo lo que trae tenga token.
 */
export function summarizeEffects(values: EffectValue[], expectedCount = 0): EffectSummary {
  const translated = values.filter(({ upgrade_type: token }) => !!token)
  const isWhole = values.length >= expectedCount && translated.length === values.length
  const recognized = translated.filter(({ upgrade_type: token }) => resolveUpgradeEntry(token))
  return {
    translation: translated.length === 0 ? 'none' : isWhole ? 'full' : 'partial',
    isUsable: isWhole && recognized.length === values.length && values.every(({ base_value: value }) => value != null),
    unrecognizedTokens: translated.filter((value) => !recognized.includes(value)).map(({ upgrade_type: token }) => token!),
  }
}

/** Agrupa por nombre: el catálogo repite el nombre en las versiones dañadas y en las de otros rangos. */
export function groupByName<T extends { name: string }>(rows: T[]): T[][] {
  const groups = new Map<string, T[]>()
  for (const row of rows) groups.set(row.name, [...(groups.get(row.name) ?? []), row])
  return [...groups.values()]
}

/** El primero de `order` que aparece en `values`. */
export const best = <T>(order: readonly T[], values: T[]): T =>
  order.find((candidate) => values.includes(candidate)) ?? order[order.length - 1]
