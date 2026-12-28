/**
 * El nombre y el ícono de cada categoría. Es la única fuente: quien muestre una categoría los toma de
 * acá y no escribe la ruta. Cada clave es la que compara el filtro contra el ítem.
 */
const icon = (file: string) => `/assets/ui/Category/${file}`;

const CATEGORIES = {
  all: { label: "All", icon: icon("All.png") },
  loadout: { label: "Loadout", icon: icon("Loadout.svg") },

  warframe: { label: "Warframe", icon: icon("Warframe.png") },
  damage: { label: "Damage", icon: icon("Warframe/Damage.png") },
  "crowd control": { label: "Crowd Control", icon: icon("Warframe/CrowdControl.png") },
  support: { label: "Support", icon: icon("Warframe/Support.png") },
  survival: { label: "Survival", icon: icon("Warframe/Survival.png") },
  stealth: { label: "Stealth", icon: icon("Warframe/Stealth.png") },

  primary: { label: "Primary", icon: icon("Primary.png") },
  rifle: { label: "Rifle", icon: icon("Primary/Rifle.png") },
  shotgun: { label: "Shotgun", icon: icon("Primary/Shotgun.png") },
  bow: { label: "Bow", icon: icon("Primary/Bow.png") },
  launcher: { label: "Launcher", icon: icon("Primary/Launcher.png") },
  sniper: { label: "Sniper", icon: icon("Primary/Sniper.png") },

  secondary: { label: "Secondary", icon: icon("Secondary.png") },
  pistol: { label: "Pistol", icon: icon("Secondary/Pistol.png") },
  "dual pistols": { label: "Dual Pistols", icon: icon("Secondary/SMG.png") },
  thrown: { label: "Thrown", icon: icon("Secondary/Throwable.png") },

  melee: { label: "Melee", icon: icon("Melee.png") },
  sword: { label: "Sword", icon: icon("Melee/LightBlade.png") },
  polearm: { label: "Polearm", icon: icon("Melee/Polearm.png") },
  scythe: { label: "Scythe", icon: icon("Melee/Scythe.png") },
  hammer: { label: "Hammer", icon: icon("Melee/Hammer.png") },
  dagger: { label: "Dagger", icon: icon("Melee/LightBlade.png") },

  companion: { label: "Companion", icon: icon("Sentinel.png") },
  robotic: { label: "Robotic", icon: icon("Companion/Robotic.png") },
  sentinel: { label: "Sentinel", icon: icon("Sentinel.png") },
  moa: { label: "MOA", icon: icon("Companion/MOA.png") },
  // El archivo todavía no existe.
  hound: { label: "Hound", icon: icon("Companion/Hound.png") },
  beast: { label: "Beast", icon: icon("Companion/Beast.png") },
  kubrow: { label: "Kubrow", icon: icon("Companion/Kubrow.png") },
  predasite: { label: "Predasite", icon: icon("Companion/Predasite.png") },
  kavat: { label: "Kavat", icon: icon("Companion/Kavat.png") },
  vulpaphyla: { label: "Vulpaphyla", icon: icon("Companion/Vulpaphyla.png") },

  mod: { label: "Mod", icon: icon("Mod.png") },
  aura: { label: "Aura", icon: icon("Aura.png") },
  augment: { label: "Augment", icon: icon("Augment.png") },
  stance: { label: "Stance", icon: icon("Stance.png") },
  exilus: { label: "Exilus", icon: icon("Exilus.png") },

  health: { label: "Health", icon: icon("IconArcaneHealth256.png") },
  shields: { label: "Shields", icon: icon("IconArcaneShields256.png") },
  armor: { label: "Armor", icon: icon("IconArcaneArmor256.png") },
  resistance: { label: "Resistance", icon: icon("IconArcaneResistance256.png") },
  energy: { label: "Energy", icon: icon("IconArcaneEnergy256.png") },
  abilities: { label: "Abilities", icon: icon("IconArcaneAbilities256.png") },
  "weapon damage": { label: "Weapon Damage", icon: icon("IconArcaneWeaponDamage256.png") },
  "weapon stats": { label: "Weapon Stats", icon: icon("IconArcaneWeaponStats256.png") },

  vehicle: { label: "Vehicles", icon: icon("Archwing.png") },
  archwing: { label: "Archwing", icon: icon("Archwing.png") },
  archgun: { label: "Arch-Gun", icon: icon("Archgun.png") },
  archmelee: { label: "Arch-Melee", icon: icon("Archmelee.png") },
  necramech: { label: "Necramech", icon: icon("Necramech.png") },
  // K-Drive y Parazon no tienen ícono propio: usan el del enlace.
  kdrive: { label: "K-Drive", icon: icon("IconLink256.png") },
  parazon: { label: "Parazon", icon: icon("IconLink256.png") },
  railjack: { label: "Railjack", icon: icon("Railjack.png") },

  operator: { label: "Operator", icon: icon("Operator.png") },
  amp: { label: "Amp", icon: icon("Amp.png") },
  focus: { label: "Focus", icon: icon("Focus.png") },
} satisfies Record<string, { label: string; icon: string }>;

export type ItemCategory = keyof typeof CATEGORIES;

export const ITEM_CATEGORIES = Object.keys(CATEGORIES) as ItemCategory[];

export const categoryOf = (key: ItemCategory): { key: ItemCategory; label: string; icon: string } => ({ key, ...CATEGORIES[key] });
