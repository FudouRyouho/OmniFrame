import { TOTAL_DAMAGE_KEY, type StatEntry } from "./stat-entry";
import { getPresentationMeta } from "./stat-presentation";

export interface StatGroup {
  title?: "Ability" | "Damage";
  rows: StatEntry[];
}

const titleOf = ({ key }: StatEntry): StatGroup["title"] => {
  if (key.startsWith("AVATAR_ADD_ABILITY_")) return "Ability";
  if (key === TOTAL_DAMAGE_KEY) return "Damage";
  const { category } = getPresentationMeta(key);
  return key.startsWith("WEAPON_") && (category === "primary" || category === "elemental") ? "Damage" : undefined;
};

/** Reparte las stats como el juego: las generales primero; las de habilidad y las de daño, con título. */
export const groupStats = (stats: StatEntry[]): StatGroup[] =>
  ([undefined, "Ability", "Damage"] as const)
    .map((title) => ({
      title,
      rows: stats
        .filter((entry) => titleOf(entry) === title)
        // «ABILITY RANGE» bajo el título «Ability» repite la palabra.
        .map((entry) => (title === "Ability" ? { ...entry, label: entry.label.replace(/^ABILITY /, "") } : entry)),
    }))
    .filter(({ rows }) => rows.length > 0);
