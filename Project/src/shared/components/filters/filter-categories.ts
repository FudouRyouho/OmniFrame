import { categoryOf, type ItemCategory } from "@lib/i18n/category-icons";
import type { FilterCategory } from "./types";

/** Los filtros de cada colección. Cada `key` se compara con la taxonomía y los `tags` del ítem. */

const pick = (...keys: ItemCategory[]): FilterCategory[] => keys.map(categoryOf);
const group = (key: ItemCategory, ...subcategories: ItemCategory[]): FilterCategory => ({
  ...categoryOf(key),
  subcategories: pick(...subcategories),
});

export const WARFRAME_FILTERS = pick("damage", "crowd control", "support", "survival", "stealth");

export const WEAPON_FILTERS = [
  group("primary", "rifle", "shotgun", "bow", "launcher", "sniper"),
  group("secondary", "pistol", "dual pistols", "thrown"),
  group("melee", "sword", "polearm", "scythe", "hammer", "dagger"),
];

export const COMPANION_FILTERS = [
  group("robotic", "sentinel", "moa", "hound"),
  group("beast", "kubrow", "predasite", "kavat", "vulpaphyla"),
];

export const MOD_FILTERS: FilterCategory[] = [
  ...pick(
    "warframe", "aura", "augment", "primary", "secondary", "melee", "stance", "exilus", "vehicle", "archgun", "archmelee",
  ),
  // Entre los mods, el grupo robótico lleva el ícono del Sentinel.
  { ...categoryOf("robotic"), icon: categoryOf("sentinel").icon },
  ...pick("beast"),
];

export const ARCANE_FILTERS = pick("warframe", "primary", "secondary", "melee", "operator", "amp");

export const VEHICLE_FILTERS = pick("archwing", "necramech");

export const ARCHWING_WEAPON_FILTERS = pick("archgun", "archmelee");
