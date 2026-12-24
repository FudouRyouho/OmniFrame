/** La lista de disponibles de Upgrade: sus filtros y sus órdenes. */
import type { Arcane, Mod } from "@shared/types";
import type { FilterCategory } from "@shared/components/filters/types";
import type { EffectSupport } from "@providers/Ensemble/mount-support";
import { drainValue, modEmblem, polarityGlyph, statLines } from "@lib/mod-card";

export interface Offer {
  item: Mod | Arcane;
  support: EffectSupport;
}

export const OFFER_ORDERS = ["Drain", "Name", "Polarity", "Rarity"] as const;
export type OfferOrder = (typeof OFFER_ORDERS)[number];

const ALL = "all";
const POLARITIES = ["madurai", "vazarin", "naramon", "zenurik", "umbra", "penjaga", "unairu"];
const RARITIES = ["common", "uncommon", "rare", "legendary"];

const OFFER_FILTERS: FilterCategory[] = [
  { key: ALL, label: "All", icon: "/assets/ui/Category/All.png" },
  { key: "aura", label: "Aura", icon: "/assets/ui/Category/Aura.png" },
  { key: "augment", label: "Augment", icon: "/assets/ui/Category/Augment.png" },
  { key: "exilus", label: "Exilus", icon: "/assets/ui/Category/Exilus.png" },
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

const RANKING: Record<OfferOrder, (item: Mod | Arcane) => number> = {
  Drain: (item) => (isMod(item) ? -drainValue(item) : 0),
  Name: () => 0,
  Polarity: (item) => (isMod(item) ? (POLARITIES.indexOf(item.polarity ?? "") + 1 || POLARITIES.length + 1) : 0),
  Rarity: (item) => -RARITIES.indexOf(item.rarity?.toLowerCase() ?? ""),
};

/** Lo que el motor no computa va siempre al final. */
export function arrangeOffers(offers: Offer[], { query, filter, order }: { query: string; filter: string; order: OfferOrder }): Offer[] {
  const text = query.trim().toLowerCase();
  const rank = RANKING[order];
  return offers
    .filter(({ item }) => item.name.toLowerCase().includes(text) && matchesFilter(item, filter))
    .sort((a, b) =>
      Number(a.support === "none") - Number(b.support === "none")
      || rank(a.item) - rank(b.item)
      || a.item.name.localeCompare(b.item.name));
}
