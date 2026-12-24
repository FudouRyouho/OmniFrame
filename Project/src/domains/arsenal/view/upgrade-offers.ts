/** La lista de disponibles de Upgrade: sus filtros y sus órdenes. */
import type { Arcane, Mod } from "@shared/types";
import type { FilterCategory } from "@shared/components/filters/types";
import type { EffectSupport } from "@providers/Ensemble/mount-support";
import { categoryOf } from "@lib/i18n/category-icons";
import { compareItems, POLARITIES, type ItemOrder } from "@lib/item-orders";
import { modEmblem, polarityGlyph, statLines } from "@lib/mod-card";

export interface Offer {
  item: Mod | Arcane;
  support: EffectSupport;
}

export const OFFER_ORDERS: readonly ItemOrder[] = ["Drain", "Name", "Polarity", "Rarity"];

const ALL = "all";

const OFFER_FILTERS: FilterCategory[] = [
  ...([ALL, "aura", "augment", "exilus"] as const).map(categoryOf),
  ...POLARITIES.map((key) => ({ key, label: key, glyph: polarityGlyph(key) ?? undefined })),
];

const isMod = (item: Mod | Arcane): item is Mod => item.domain === "mod";

function matchesFilter(item: Mod | Arcane, filter: string): boolean {
  if (filter === ALL) return true;
  if (!isMod(item)) return false;
  if (filter === "augment") return statLines(item)[0]?.includes("Augment:") ?? false;
  return modEmblem(item) === filter || item.polarity === filter;
}

/** Los filtros que dejarían algo a la vista. */
export const filtersFor = (offers: Offer[]): FilterCategory[] =>
  OFFER_FILTERS.filter(({ key }) => key === ALL || offers.some(({ item }) => matchesFilter(item, key)));

/** Lo que el motor no computa va siempre al final. */
export function arrangeOffers(offers: Offer[], { query, filter, order }: { query: string; filter: string; order: ItemOrder }): Offer[] {
  const text = query.trim().toLowerCase();
  const compare = compareItems(order);
  return offers
    .filter(({ item }) => item.name.toLowerCase().includes(text) && matchesFilter(item, filter))
    .sort((a, b) =>
      Number(a.support === "none") - Number(b.support === "none") || compare(a.item, b.item));
}
