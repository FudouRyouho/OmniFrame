/**
 * @domain Engine / Formulas / Weapon / DPS del Arsenal
 * @SSoT references/wiki/mechanics/calculating-bonuses.md §DPS Formulas del Arsenal
 *
 * Fórmulas de DPS del Arsenal (Average Shot / Burst / Sustained). Extraídas de `CombatCalculator`
 * (P4, identidad — matemática idéntica, verificada equivalente a la wiki). Puras: reciben valores ya
 * resueltos (crit, multishot, cadencia, mag, reload); no leen entidades ni contexto.
 */

/** Average Shot: daño total × multiplicador de crit promedio × multishot. */
export function averageShot(totalDamage: number, avgCritMult: number, multishot: number): number {
  return totalDamage * avgCritMult * multishot;
}

/** Ley de recarga: `TiempoFinal = Base / (ReloadTotal/100)` — `reloadBonusPct` llega como el TOTAL ya
 *  sumado (100 = sin bonus, 200 = +100%), NO el delta. Sin `1 +` (eso lo double-contaría). */
export function finalReloadTime(baseReload: number, reloadBonusPct: number): number {
  return baseReload / (reloadBonusPct / 100);
}

/** Lo que, además de la cadencia, decide cada cuánto sale un disparo. */
export interface ShotTiming {
  /** Tiempo de carga sin mods, en segundos. */
  chargeTime: number;
  /** Arcos: recargan después de cada disparo. */
  reloadsEachShot: boolean;
  /** La cadencia del arsenal no separa los disparos (Lanka). */
  ignoresFireRate: boolean;
}

export interface EffectiveCadence {
  shotsPerSecond: number;
  /** Tiempo de carga ya modificado por la cadencia. */
  chargeTime: number;
  /** Qué separa un disparo del siguiente, además de la carga. */
  wait: 'fire-rate' | 'reload' | 'none';
}

/**
 * `1 / (carga + espera)`, como `Module:Weapons` (`InterShotTime`, `EffectiveFireRate`) de la wiki.
 * Los mods de cadencia acortan la carga en la misma proporción en que suben la cadencia.
 * @SSoT references/wiki/mechanics/damage-calculation.md §Effective Fire Rate
 */
export function effectiveCadence(
  fireRate: number, baseFireRate: number, reloadTime: number, timing?: ShotTiming,
): EffectiveCadence {
  const chargeTime = timing?.chargeTime ? timing.chargeTime * (baseFireRate / fireRate) : 0;
  const wait = timing?.reloadsEachShot ? 'reload' : timing?.ignoresFireRate && chargeTime ? 'none' : 'fire-rate';
  const interval = wait === 'reload' ? reloadTime : wait === 'none' ? 0 : 1 / fireRate;
  return { shotsPerSecond: 1 / (chargeTime + interval), chargeTime, wait };
}

export interface DpsInputs {
  /** Average Shot (ya con crit + multishot). */
  damagePerShot: number;
  fireRate: number;
  magSize: number;
  multishot: number;
  reloadTime: number;
}

/**
 * Burst = AverageShot × FireRate. Sustained = TotalMagDamage / (TiempoDeVaciado + Recarga).
 * (Equivalente a la forma `Burst × Shots/(Shots + FR×Reload)` de la wiki.)
 */
export function weaponDps(i: DpsInputs): { burst: number; sustained: number } {
  const burst = i.damagePerShot * i.fireRate;
  const shotsInMag = i.magSize;
  const timeToEmpty = shotsInMag / i.fireRate;
  const sustained = (i.damagePerShot * shotsInMag) / (timeToEmpty + i.reloadTime);
  return { burst, sustained };
}
