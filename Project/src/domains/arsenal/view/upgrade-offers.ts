/** La lista de disponibles de Upgrade: sus filtros y sus órdenes. */
import type { Arcane, Mod } from "@shared/types";
import type { FilterCategory } from "@shared/components/filters/types";
import type { EffectSupport } from "@providers/Ensemble/mount-support";
import { categoryOf } from "@lib/i18n/category-icons";
import { arcaneCategories, ARCANE_CATEGORIES, type ArcaneCategory } from "@lib/arcane-categories";
import { effectText } from "@lib/effect-text";
import { matchesQuery } from "@lib/format/stat-search";
import { compareItems, POLARITIES, type ItemOrder } from "@lib/item-orders";
import { modEmblem, polarityGlyph, statLines } from "@lib/mod-card";

export interface Offer {
  item: Mod | Arcane;
  support: EffectSupport;
  /** Líneas del mod que el motor no computa, aunque compute otras. */
  missing?: string[];
}

/** Mods y arcanos se listan por separado, cada uno con lo que le aplica. */
export type OfferKind = "mod" | "arcane";

export const OFFER_ORDERS: Record<OfferKind, readonly ItemOrder[]> = {
  mod: ["Drain", "Name", "Polarity", "Rarity"],
  arcane: ["Name", "Rarity"],
};

export const ALL = "all";

const OFFER_FILTERS: Record<OfferKind, FilterCategory[]> = {
  mod: [
    ...([ALL, "aura", "augment", "exilus"] as const).map(categoryOf),
    ...POLARITIES.map((key) => ({ key, label: key, glyph: polarityGlyph(key) ?? undefined })),
  ],
  arcane: [ALL, ...ARCANE_CATEGORIES].map((key) => categoryOf(key as typeof ALL | ArcaneCategory)),
};

const isMod = (item: Mod | Arcane): item is Mod => item.domain === "mod";

function matchesFilter(item: Mod | Arcane, filter: string): boolean {
  if (filter === ALL) return true;
  if (!isMod(item)) return arcaneCategories(item).some((category) => category === filter);
  if (filter === "augment") return statLines(item)[0]?.includes("Augment:") ?? false;
  return modEmblem(item) === filter || item.polarity === filter;
}

/** Los filtros que dejarían algo a la vista. */
export const filtersFor = (kind: OfferKind, offers: Offer[]): FilterCategory[] =>
  OFFER_FILTERS[kind].filter(({ key }) => key === ALL || offers.some(({ item }) => matchesFilter(item, key)));

/** Lo que el motor no computa va siempre al final. */
export function arrangeOffers(offers: Offer[], { query, filter, order }: { query: string; filter: string; order: ItemOrder }): Offer[] {
  const compare = compareItems(order);
  return offers
    .filter(({ item }) => matchesQuery(`${item.name} ${effectText(item)}`, query) && matchesFilter(item, filter))
    .sort((a, b) =>
      Number(a.support === "none") - Number(b.support === "none") || compare(a.item, b.item));
}
