import type { HarvestedSpread } from 'omniframe-items'

import type { WeaponShotType } from '../../src/shared/types/index.ts'

export interface WeaponNormalizationState {
  shotTypes: Set<string>
  /** Ataques que recibieron min/max spread de la cosecha wiki. */
  spreadApplied: number
  /**
   * Claves `AttackName` que la wiki trae con spread y que no casaron con ningún ataque
   * nuestro. Es el modo de falla que importa: un spread que no aterriza no rompe nada
   * visible, simplemente no está — y un número ausente se confunde con "el arma no
   * dispersa". Se reporta ruidoso.
   */
  spreadUnmatched: string[]
  /** `uniqueName` de los ítems cuyo spread ya se cruzó contra sus ataques. */
  spreadMatchedItems: Set<string>
  /** Spread de ítems que se emiten fuera de los datasets de armas: nadie lo cruza con ataques. */
  spreadOutsideWeapons: string[]
}

export function createWeaponNormalizationState(): WeaponNormalizationState {
  return {
    shotTypes: new Set<string>(),
    spreadApplied: 0,
    spreadUnmatched: [],
    spreadMatchedItems: new Set<string>(),
    spreadOutsideWeapons: [],
  }
}

/**
 * Normaliza el shot_type. 
 * Si no viene en el raw, lo marcamos como null para auditoria.
 */
export function normalizeWeaponShotType(
  raw: string | null | undefined,
  state: WeaponNormalizationState
): WeaponShotType | null {
  if (!raw) return null
  state.shotTypes.add(raw)
  return raw as WeaponShotType
}

function warnLostSpread(reason: string, entries: string[]): void {
  if (entries.length === 0) return
  console.warn(
    `[generate-data][weapons] ⚠️ ${entries.length} spread ${reason}:\n` +
      entries.map((entry) => `  · ${entry}`).join('\n'),
  )
}

/** Informativo a propósito: la wiki trae armas que el proyecto no modela, y eso no es una falla. */
export function reportWeaponNormalizationState(state: WeaponNormalizationState, harvested: HarvestedSpread): void {
  const shotTypes = Array.from(state.shotTypes).sort()
  console.log(`[generate-data][weapons] shot_type encontrados: ${shotTypes.join(', ')}`)
  // Cero spread no llega hasta acá: `persistArtifacts` detiene la generación antes.
  console.log(`[generate-data][weapons] spread aplicado a ${state.spreadApplied} ataques`)

  const withoutItem = harvested.withoutItem.map(({ uniqueName, attack }) => `${uniqueName} :: ${attack}`)
  const lost = state.spreadUnmatched.length + state.spreadOutsideWeapons.length + withoutItem.length
  console.log(
    `[generate-data][weapons] spread cosechado: ${harvested.total} · aplicado: ${state.spreadApplied} · sin receptor: ${lost}`,
  )

  warnLostSpread('sin ataque que lo reciba', state.spreadUnmatched)
  warnLostSpread('de ítems que no se emiten como arma', state.spreadOutsideWeapons)
  warnLostSpread('de armas que la fuente no trae', withoutItem)

  const accounted = state.spreadApplied + lost
  if (accounted !== harvested.total) {
    console.warn(
      `[generate-data][weapons] ⚠️ el spread no cierra: ${harvested.total} cosechados, ${accounted} con destino conocido`,
    )
  }
}
