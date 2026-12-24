/** Lo que la carta de un mod muestra, derivado de su dato. Los marcos y las medidas viven en `styles/mods.css`. */
import type { Mod } from "@shared/types";

const RARITY_FRAMES = ["common", "uncommon", "rare", "legendary"] as const;
/** Clases con marco propio; el resto usa el de su rareza. */
const CLASS_FRAMES = ["galvanized", "amalgam", "archon", "riven"] as const;

export type ModFrame = (typeof RARITY_FRAMES)[number] | (typeof CLASS_FRAMES)[number];

export const modFrame = (mod: Mod): ModFrame => {
  const modClass = mod.mod_class?.toLowerCase();
  const rarity = mod.rarity?.toLowerCase();
  return CLASS_FRAMES.find((frame) => frame === modClass) ?? RARITY_FRAMES.find((frame) => frame === rarity) ?? "common";
};

/** Costo a rango máximo, o la capacidad que da un aura o una stance. */
export const drainValue = ({ stats }: Mod): number => Math.abs(stats.base_drain ?? 0) + (stats.rank ?? 0);

export type PolarityFit = "match" | "clash";

/** Cómo le queda el mod a un slot; sin polaridad en uno de los dos no hay diferencia. */
export const polarityFit = (mod: Mod, slotPolarity?: string | null): PolarityFit | undefined => {
  if (!slotPolarity || !polarityGlyph(mod.polarity)) return undefined;
  return slotPolarity === mod.polarity || (slotPolarity === "omni" && mod.polarity !== "umbra") ? "match" : "clash";
};

/** El costo que escribe la carta. Lo que da capacidad lleva `^`; el slot lo cambia según su polaridad. */
export const modDrain = (mod: Mod, slotPolarity?: string | null): string => {
  const value = drainValue(mod);
  const fit = polarityFit(mod, slotPolarity);
  if ((mod.stats.base_drain ?? 0) < 0) {
    return `^${fit === "match" ? value * 2 : fit === "clash" ? Math.round(value * 0.75) : value}`;
  }
  return `${fit === "match" ? Math.ceil(value / 2) : fit === "clash" ? value + Math.round(value / 4) : value}`;
};

/** El set sale de la ruta del mod: el catálogo no lo trae como campo. */
export const modSet = (mod: Mod): string | null => mod.unique_name.match(/\/Mods\/Sets\/([^/]+)\//)?.[1] ?? null;

/** Sets que usan el emblema de otro. */
const SHARED_SET_EMBLEMS: Record<string, string> = { Alliance: "Umbra", Sacrifice: "Umbra" };

export const setEmblemPath = (set: string): string => `/images/${SHARED_SET_EMBLEMS[set] ?? set}Header.png`;

export type ModEmblem = "aura" | "exilus";

export const modEmblem = (mod: Mod): ModEmblem | null => {
  if (mod.compat_name === "AURA") return "aura";
  return mod.is_exilus ? "exilus" : null;
};

/** Las líneas del efecto a rango máximo; `null` es la raya que separa bloques. */
export const statLines = (mod: Mod): (string | null)[] =>
  (mod.stats.level_stats?.at(-1)?.stats ?? [])
    .flatMap((stat) => stat.replaceAll("<LOWER_IS_BETTER>", "").split(/\\n|\n/))
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line === "<LINE_SEPARATOR>" ? null : line));

/** Código de cada polaridad en `WarframeIcons.woff`. La universal no tiene ícono en esa fuente. */
const POLARITY_GLYPHS: Record<string, string> = {
  madurai: "\uea02",
  vazarin: "\uea03",
  zenurik: "\uea04",
  penjaga: "\uea05",
  naramon: "\uea06",
  umbra: "\uea07",
  unairu: "\uea08",
};

export const polarityGlyph = (polarity?: string | null): string | null => POLARITY_GLYPHS[polarity ?? ""] ?? null;
