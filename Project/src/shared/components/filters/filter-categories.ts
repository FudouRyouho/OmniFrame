import type { FilterCategory } from "./types";

/** Los filtros de cada colección. Cada `key` se compara con la taxonomía y los `tags` del ítem. */

export const WARFRAME_FILTERS: FilterCategory[] = [
  { key: "damage", label: "Damage", icon: "/assets/ui/Category/Warframe/Damage.png" },
  { key: "crowd control", label: "Crowd Control", icon: "/assets/ui/Category/Warframe/CrowdControl.png" },
  { key: "support", label: "Support", icon: "/assets/ui/Category/Warframe/Support.png" },
  { key: "survival", label: "Survival", icon: "/assets/ui/Category/Warframe/Survival.png" },
  { key: "stealth", label: "Stealth", icon: "/assets/ui/Category/Warframe/Stealth.png" },
];

export const WEAPON_FILTERS: FilterCategory[] = [
  {
    key: "primary",
    label: "Primary",
    icon: "/assets/ui/Category/Primary.png",
    subcategories: [
      { key: "rifle", label: "Rifle", icon: "/assets/ui/Category/Primary/Rifle.png" },
      { key: "shotgun", label: "Shotgun", icon: "/assets/ui/Category/Primary/Shotgun.png" },
      { key: "bow", label: "Bow", icon: "/assets/ui/Category/Primary/Bow.png" },
      { key: "launcher", label: "Launcher", icon: "/assets/ui/Category/Primary/Launcher.png" },
      { key: "sniper", label: "Sniper", icon: "/assets/ui/Category/Primary/Sniper.png" },
    ],
  },
  {
    key: "secondary",
    label: "Secondary",
    icon: "/assets/ui/Category/Secondary.png",
    subcategories: [
      { key: "pistol", label: "Pistol", icon: "/assets/ui/Category/Secondary/Pistol.png" },
      { key: "dual pistols", label: "Dual Pistols", icon: "/assets/ui/Category/Secondary/SMG.png" },
      { key: "thrown", label: "Thrown", icon: "/assets/ui/Category/Secondary/Throwable.png" },
    ],
  },
  {
    key: "melee",
    label: "Melee",
    icon: "/assets/ui/Category/Melee.png",
    subcategories: [
      { key: "sword", label: "Sword", icon: "/assets/ui/Category/Melee/LightBlade.png" },
      { key: "polearm", label: "Polearm", icon: "/assets/ui/Category/Melee/Polearm.png" },
      { key: "hammer", label: "Hammer", icon: "/assets/ui/Category/Melee/Hammer.png" },
      { key: "dagger", label: "Dagger", icon: "/assets/ui/Category/Melee/LightBlade.png" },
    ],
  },
];

export const COMPANION_FILTERS: FilterCategory[] = [
  {
    key: "robotic",
    label: "Robotic",
    icon: "/assets/ui/Category/Companion/Robotic.png",
    subcategories: [
      { key: "sentinel", label: "Sentinel", icon: "/assets/ui/Category/Sentinel.png" },
      { key: "moa", label: "MOA", icon: "/assets/ui/Category/Companion/MOA.png" },
      { key: "hound", label: "Hound", icon: "/assets/ui/Category/Companion/Hound.png" },
    ],
  },
  {
    key: "beast",
    label: "Beast",
    icon: "/assets/ui/Category/Companion/Beast.png",
    subcategories: [
      { key: "kubrow", label: "Kubrow", icon: "/assets/ui/Category/Companion/Kubrow.png" },
      { key: "predasite", label: "Predasite", icon: "/assets/ui/Category/Companion/Predasite.png" },
      { key: "kavat", label: "Kavat", icon: "/assets/ui/Category/Companion/Kavat.png" },
      { key: "vulpaphyla", label: "Vulpaphyla", icon: "/assets/ui/Category/Companion/Vulpaphyla.png" },
    ],
  },
];

export const MOD_FILTERS: FilterCategory[] = [
  { key: "warframe", label: "Warframe", icon: "/assets/ui/Category/Warframe.png" },
  { key: "aura", label: "Aura", icon: "/assets/ui/Category/Aura.png" },
  { key: "augment", label: "Augment", icon: "/assets/ui/Category/Augment.png" },
  { key: "primary", label: "Primary", icon: "/assets/ui/Category/Primary.png" },
  { key: "secondary", label: "Secondary", icon: "/assets/ui/Category/Secondary.png" },
  { key: "melee", label: "Melee", icon: "/assets/ui/Category/Melee.png" },
  { key: "stance", label: "Stance", icon: "/assets/ui/Category/Stance.png" },
  { key: "exilus", label: "Exilus", icon: "/assets/ui/Category/Exilus.png" },
  { key: "vehicle", label: "Vehicles", icon: "/assets/ui/Category/Archwing.png" },
  { key: "archgun", label: "Archgun", icon: "/assets/ui/Category/Archgun.png" },
  { key: "archmelee", label: "Archmelee", icon: "/assets/ui/Category/Archmelee.png" },
  { key: "companion", label: "Robotic", icon: "/assets/ui/Category/Sentinel.png" },
  { key: "companion", label: "Beast", icon: "/assets/ui/Category/Companion/Beast.png" },
];

export const ARCANE_FILTERS: FilterCategory[] = [
  { key: "warframe", label: "Warframe", icon: "/assets/ui/Category/Warframe.png" },
  { key: "primary", label: "Primary", icon: "/assets/ui/Category/Primary.png" },
  { key: "secondary", label: "Secondary", icon: "/assets/ui/Category/Secondary.png" },
  { key: "melee", label: "Melee", icon: "/assets/ui/Category/Melee.png" },
  { key: "operator", label: "Operator", icon: "/assets/ui/Category/Operator.png" },
  { key: "amp", label: "Amp", icon: "/assets/ui/Category/Amp.png" },
];

export const VEHICLE_FILTERS: FilterCategory[] = [
  { key: "archwing", label: "Archwing", icon: "/assets/ui/Category/Archwing.png" },
  { key: "necramech", label: "Necramech", icon: "/assets/ui/Category/Necramech.png" },
];

export const ARCHWING_WEAPON_FILTERS: FilterCategory[] = [
  { key: "archgun", label: "Arch-Gun", icon: "/assets/ui/Category/Archgun.png" },
  { key: "archmelee", label: "Arch-Melee", icon: "/assets/ui/Category/Archmelee.png" },
];
