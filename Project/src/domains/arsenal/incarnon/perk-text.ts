import type { IncarnorEntry, IncarnorPerk } from "./use-incarnon-catalog";

export const ROMAN = ["", "I", "II", "III", "IV", "V"];

export const tierName = (tier: string) => `Evolution ${ROMAN[Number(tier)]}`;

/** Con qué clave (`base`, `prime`…) aparece el arma en su entrada; varios perks cambian de valor por versión. */
const variantOf = ({ weapons }: IncarnorEntry, weaponId: string): string | undefined =>
  typeof weapons === "string" ? undefined : Object.keys(weapons).find((variant) => weapons[variant] === weaponId);

/** Los efectos de un perk, con los valores que tiene en esta arma. */
export function perkLines(entry: IncarnorEntry, weaponId: string, perk: IncarnorPerk): string[] {
  const variant = variantOf(entry, weaponId);
  return perk.stats.map(({ label, base_value: value }) => {
    const resolved = typeof value === "object" ? value[variant ?? "base"] : value;
    return label.replace("|val1|", String(resolved ?? "?"));
  });
}
