/**
 * Los slots del Arsenal, por pestaña y en el orden del juego. Un slot sin canal en
 * `SLOT_TO_ENSEMBLE_CHANNEL` se muestra, pero sus acciones no están implementadas.
 */
import { categoryOf, type ItemCategory } from "@lib/i18n/category-icons";

export type ArsenalAction = "Swap" | "Upgrade" | "Abilities";

export interface ArsenalSlot {
  id: string;
  label: string;
  icon: string;
  actions: readonly ArsenalAction[];
}

export interface ArsenalSurface {
  id: "loadout" | "companion" | "vehicles";
  label: string;
  icon: string;
  groups: { title?: string; slots: ArsenalSlot[] }[];
}

const GEAR = ["Swap", "Upgrade"] as const;
const FULL = ["Swap", "Upgrade", "Abilities"] as const;

const slot = (id: string, label: string, category: ItemCategory, actions: readonly ArsenalAction[]): ArsenalSlot => ({
  id, label, icon: categoryOf(category).icon, actions,
});

export const ARSENAL_SURFACES: readonly ArsenalSurface[] = [
  {
    id: "loadout",
    label: "Loadout",
    icon: categoryOf("loadout").icon,
    groups: [{
      slots: [
        slot("warframe", "Warframe", "warframe", FULL),
        slot("primary_weapon", "Primary", "primary", GEAR),
        slot("secondary_weapon", "Secondary", "secondary", GEAR),
        slot("melee_weapon", "Melee", "melee", GEAR),
        slot("focus", "Focus", "focus", ["Swap"]),
        slot("parazon", "Parazon", "parazon", ["Upgrade"]),
      ],
    }],
  },
  {
    id: "companion",
    label: "Companion",
    icon: categoryOf("companion").icon,
    groups: [{
      slots: [
        slot("companion", "Companion", "companion", GEAR),
        slot("companionWeapon", "Companion Weapon", "primary", GEAR),
      ],
    }],
  },
  {
    id: "vehicles",
    label: "Vehicles",
    icon: categoryOf("vehicle").icon,
    groups: [
      {
        title: "Tenno loadout",
        slots: [
          slot("archwing", "Archwing", "archwing", FULL),
          slot("archgun", "Arch-gun", "archgun", GEAR),
          slot("archmelee", "Arch-melee", "archmelee", GEAR),
        ],
      },
      {
        title: "Necramech",
        slots: [
          slot("necramech", "Necramech", "necramech", FULL),
          slot("necragun", "Necramech Arch-gun", "archgun", GEAR),
        ],
      },
      { title: "K-Drive", slots: [slot("kdrive", "K-Drive", "kdrive", GEAR)] },
    ],
  },
];

export const slotsOf = (surface: ArsenalSurface): ArsenalSlot[] => surface.groups.flatMap(({ slots }) => slots);
