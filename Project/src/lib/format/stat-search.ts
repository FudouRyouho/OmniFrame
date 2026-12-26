/** Qué escribe cada stat en el buscador de mods: las palabras que ellos usan para nombrarla. */
import type { DamageType } from "@shared/types";
import { damageTypeOf } from "./stat-entry";

/** Ningún mod da un elemento combinado: se buscan los dos que lo forman. */
const DAMAGE_WORDS: Partial<Record<DamageType, string>> = {
  impact: "Impact", puncture: "Puncture", slash: "Slash",
  heat: "Heat", cold: "Cold", electricity: "Electricity", toxin: "Toxin",
  blast: "Heat|Cold", radiation: "Heat|Electricity", gas: "Heat|Toxin",
  magnetic: "Cold|Electricity", viral: "Cold|Toxin", corrosive: "Electricity|Toxin",
};

const STAT_WORDS: Record<string, string> = {
  WEAPON_ADD_CRIT_CHANCE: "Critical Chance",
  WEAPON_ADD_CRIT_MULT: "Critical Damage",
  WEAPON_ADD_STATUS_CHANCE: "Status Chance",
  WEAPON_ADD_STATUS_DURATION: "Status Duration",
  WEAPON_ADD_FIRE_RATE: "Fire Rate",
  MELEE_ADD_ATTACK_SPEED: "Attack Speed",
  WEAPON_ADD_MULTISHOT: "Multishot",
  WEAPON_ADD_MAGAZINE_MAX: "Magazine Capacity",
  WEAPON_ADD_AMMO_MAX: "Ammo Maximum",
  WEAPON_ADD_RELOAD_SPEED: "Reload Speed",
  WEAPON_ADD_ACCURACY: "Accuracy",
  WEAPON_ADD_RECOIL: "Recoil",
  WEAPON_ADD_PROJECTILE_SPEED: "Projectile Speed",
  WEAPON_ADD_ZOOM: "Zoom",
  WEAPON_ADD_COMBO_DURATION: "Combo Duration",
  WEAPON_FLAT_PUNCH_THROUGH: "Punch Through",
  GAMEPLAY_MULT_FACTION_DAMAGE: "Damage to",
  AVATAR_ADD_HEALTH_MAX: "Health",
  AVATAR_ADD_SHIELD_MAX: "Shield",
  AVATAR_ADD_ENERGY_MAX: "Energy",
  AVATAR_ADD_ARMOUR: "Armor",
  AVATAR_ADD_SPRINT_SPEED: "Sprint Speed",
  AVATAR_ADD_ABILITY_STRENGTH: "Ability Strength",
  AVATAR_ADD_ABILITY_DURATION: "Ability Duration",
  AVATAR_ADD_ABILITY_RANGE: "Ability Range",
  AVATAR_ADD_ABILITY_EFFICIENCY: "Ability Efficiency",
};

export const SEARCHABLE_STATS = Object.keys(STAT_WORDS);

export const searchFor = (key: string): string | undefined => {
  const type = damageTypeOf(key);
  return type ? DAMAGE_WORDS[type] : STAT_WORDS[key];
};

/** Si el texto tiene alguna de las alternativas, separadas por `|`. Una vacía, mientras se escribe, no cuenta. */
export const matchesQuery = (text: string, query: string): boolean => {
  const wanted = query.toLowerCase().split("|").map((word) => word.trim()).filter(Boolean);
  return wanted.length === 0 || wanted.some((word) => text.toLowerCase().includes(word));
};
