/** Los órdenes de las listas de ítems. Cada uno desempata por nombre. */
import type { Arcane, BaseItem, Mod } from "@shared/types";
import { drainValue } from "@lib/mod-card";

export type ItemOrder = "Name" | "Mastery rank" | "Drain" | "Polarity" | "Rarity";

export const POLARITIES = ["madurai", "vazarin", "naramon", "zenurik", "umbra", "penjaga", "unairu"];
const RARITIES = ["common", "uncommon", "rare", "legendary"];

const isMod = (item: BaseItem): item is Mod => item.domain === "mod";
const rarityOf = (item: BaseItem) => (item as Mod | Arcane).rarity?.toLowerCase() ?? "";

const RANKING: Record<ItemOrder, (item: BaseItem) => number> = {
  Name: () => 0,
  "Mastery rank": (item) => -(item.mastery_req ?? 0),
  Drain: (item) => (isMod(item) ? -drainValue(item) : 0),
  Polarity: (item) => (isMod(item) ? (POLARITIES.indexOf(item.polarity ?? "") + 1 || POLARITIES.length + 1) : 0),
  Rarity: (item) => -RARITIES.indexOf(rarityOf(item)),
};

export const compareItems = (order: ItemOrder) => (a: BaseItem, b: BaseItem) =>
  RANKING[order](a) - RANKING[order](b) || a.name.localeCompare(b.name);
