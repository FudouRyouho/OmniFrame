/**
 * @domain Engine / Formulas / Defense — shield recharge of a player unit
 * @SSoT references/wiki/mechanics/shield.md §Recarga
 */

/** Seconds without damage before partially depleted shields start recharging. */
export const SHIELD_RECHARGE_DELAY = 1;

/** Shields per second. `bonus` is the recharge stat as a share: 1 = unmodded. */
export function shieldRechargeRate(maxShields: number, bonus: number): number {
  return (15 + 0.05 * maxShields) * bonus;
}
