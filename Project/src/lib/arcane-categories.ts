/** Las categorías del filtro de arcanos del juego. El catálogo no las trae: salen de lo que da su texto. */
import type { Arcane } from "@shared/types";
import type { ItemCategory } from "@lib/i18n/category-icons";
import { effectText } from "@lib/effect-text";

/** En el orden del juego. Cada patrón describe lo que el arcano da, no lo que lo activa ni lo que cuenta. */
const GRANTS = {
  health: /[+\d] (max )?health\b(?! for)|% health regen|\bheal\b|cannot be hit|avoid death|steal .*defenses/,
  shields: /(restore|applied to)[^.]*shields|% shield recharge/,
  armor: /\+[\d,]+ armor/,
  resistance: /chance to resist|damage (reduction|resistance)/,
  energy: /(gain|replenish) [\d.]+ (maximum )?energy|max energy by|into energy|energy regen|not cost energy|universal orb/,
  abilities: /ability (strength|duration|range|efficiency|damage)(?! modifiers)/,
  "weapon damage": /(?<!ability |critical |critical hit )\bdamage\b(?!\/| reduction| resistance| or | type| dealt)/,
  "weapon stats": /critical (hit )?(chance|damage)|status chance|additional stacks|cold stacks|chance to (apply|inflict|trigger)|status effects to apply|fire rate|attack speed|reload speed|multishot|ammo|initial combo|combo duration|weapon recoil|strike a second time/,
} as const satisfies Partial<Record<ItemCategory, RegExp>>;

export type ArcaneCategory = keyof typeof GRANTS;

export const ARCANE_CATEGORIES = Object.keys(GRANTS) as ArcaneCategory[];

/** Las condiciones: «On Kill:», «While Shields are Active:», «for every 200 current Shields». */
const CONDITIONS = /\b(on|while|when|if|as long as)\b[^:.,]*[:,]|\b(for every|for each|per(?! hit)) [^.,:]*|[\d.]+% of max energy as/g;

export const arcaneCategories = (arcane: Arcane): ArcaneCategory[] => {
  const text = effectText(arcane).toLowerCase().replace(CONDITIONS, " ");
  return ARCANE_CATEGORIES.filter((category) => GRANTS[category].test(text));
};
