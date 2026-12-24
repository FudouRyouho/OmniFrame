/**
 * Los slots del Arsenal, por pestaña y en el orden del juego. Un slot sin canal en
 * `SLOT_TO_ENSEMBLE_CHANNEL` se muestra, pero sus acciones no están implementadas.
 */
const ICONS = "/assets/ui/Category";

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

const slot = (id: string, label: string, icon: string, actions: readonly ArsenalAction[]): ArsenalSlot => ({
  id, label, icon: `${ICONS}/${icon}.png`, actions,
});

export const ARSENAL_SURFACES: readonly ArsenalSurface[] = [
  {
    id: "loadout",
    label: "Loadout",
    icon: `${ICONS}/Loadout.svg`,
    groups: [{
      slots: [
        slot("warframe", "Warframe", "Warframe", FULL),
        slot("primary_weapon", "Primary", "Primary", GEAR),
        slot("secondary_weapon", "Secondary", "Secondary", GEAR),
        slot("melee_weapon", "Melee", "Melee", GEAR),
        slot("focus", "Focus", "Focus", ["Swap"]),
        slot("parazon", "Parazon", "IconLink256", ["Upgrade"]),
      ],
    }],
  },
  {
    id: "companion",
    label: "Companion",
    icon: `${ICONS}/Sentinel.png`,
    groups: [{
      slots: [
        slot("companion", "Companion", "Sentinel", GEAR),
        slot("companionWeapon", "Companion Weapon", "Primary", GEAR),
      ],
    }],
  },
  {
    id: "vehicles",
    label: "Vehicles",
    icon: `${ICONS}/Archwing.png`,
    groups: [
      {
        title: "Tenno loadout",
        slots: [
          slot("archwing", "Archwing", "Archwing", FULL),
          slot("archgun", "Arch-gun", "Archgun", GEAR),
          slot("archmelee", "Arch-melee", "Archmelee", GEAR),
        ],
      },
      {
        title: "Necramech",
        slots: [
          slot("necramech", "Necramech", "Necramech", FULL),
          slot("necragun", "Necramech Arch-gun", "Archgun", GEAR),
        ],
      },
      { title: "K-Drive", slots: [slot("kdrive", "K-Drive", "IconLink256", GEAR)] },
    ],
  },
];

export const slotsOf = (surface: ArsenalSurface): ArsenalSlot[] => surface.groups.flatMap(({ slots }) => slots);
