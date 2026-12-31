/**
 * @domain Engine / Contracts
 * @SSoT references/ingame-tests/extra-hit.md
 *
 * Los tokens de Status Damage: un pool aditivo de porcentajes que sólo lee el tick.
 *
 * El nodo nace cuando algo lo declara y con base 0, así que sus tokens escriben en `total_flat`
 * (`UPGRADE_MAP`, op `ADD_FLAT`): un `%` sobre base 0 daría siempre 0.
 */
import type { DamageType } from "@shared/types";
import type { AttributeNode } from "./primitives";

/** El que vale para todos los estados. */
export const STATUS_DAMAGE_TOKEN = "WEAPON_ADD_STATUS_DAMAGE";

/** El bono de duración de estado: un pool aditivo de porcentajes, con la misma forma que el de daño. */
export const STATUS_DURATION_TOKEN = "WEAPON_ADD_STATUS_DURATION";

/** Los que valen para un solo tipo. Se suman al general, no lo multiplican (medido, Test 2). */
const TYPED_STATUS_DAMAGE_TOKENS: Readonly<Record<string, DamageType>> = {
  GAMEPLAY_ADD_TOXIN_STATUS_DAMAGE: "toxin",
};

export const isStatusDamageToken = (token: string): boolean =>
  token === STATUS_DAMAGE_TOKEN || token in TYPED_STATUS_DAMAGE_TOKENS;

export const isStatusDurationToken = (token: string): boolean => token === STATUS_DURATION_TOKEN;

/** Los bonos por tipo que trae el emisor. Vacío si no declara ninguno. */
export function typedStatusDamage(attrs: Record<string, AttributeNode>): Partial<Record<DamageType, number>> {
  const bonuses: Partial<Record<DamageType, number>> = {};
  for (const [token, type] of Object.entries(TYPED_STATUS_DAMAGE_TOKENS)) {
    if (attrs[token]) bonuses[type] = attrs[token].final;
  }
  return bonuses;
}
