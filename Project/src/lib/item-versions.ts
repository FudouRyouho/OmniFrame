import type { BaseItem, Mod } from "@shared/types";
import { namesItem, onePerName } from "@shared/compat/mod-compat";

/** Las palabras que distinguen una versión de otra del mismo ítem. */
const VERSION_WORDS =
  /\b(prime|umbra|prisma|vandal|wraith|kuva|tenet|coda|mk1|dex|mara|telos|synoid|vaykor|secura|rakta|sancti|carmine)\b-?/gi;

const rootOf = (name: string) => name.replace(VERSION_WORDS, "").replace(/\s+/g, " ").trim().toLowerCase();

/** El ítem y sus otras versiones, la normal primero. Vacío si no tiene ninguna otra. */
export function versionsOf(item: BaseItem, catalog: BaseItem[]): BaseItem[] {
  const root = rootOf(item.name);
  const found = onePerName(catalog.filter(({ name }) => rootOf(name) === root), ({ unique_name: id }) => id === item.unique_name);
  if (found.length < 2) return [];
  return found.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
}

/** Los mods hechos para este ítem: lo nombran a él o a su versión normal, no a su clase. */
export const modsFor = (item: BaseItem, mods: Mod[]): Mod[] =>
  onePerName(mods.filter(({ compat_name: compat }) => !!compat && namesItem(compat, item)), () => false)
    .sort((a, b) => a.name.localeCompare(b.name));
