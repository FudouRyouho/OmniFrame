import type { Arcane, Mod } from "@shared/types";

/** Lo que hace un mod o un arcano a rango máximo, en una línea y sin las marcas del juego. */
export const effectText = (item: Mod | Arcane): string => {
  const levels = item.domain === "mod" ? (item as Mod).stats.level_stats : (item as Arcane).level_stats;
  return (levels?.at(-1)?.stats ?? []).join(" ").replace(/<\w+>|\\n|\s+/g, " ").replace(/ {2,}/g, " ").trim();
};
