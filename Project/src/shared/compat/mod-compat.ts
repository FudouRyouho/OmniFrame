/**
 * Qué mods y arcanos acepta cada ítem.
 *
 * `compat_name` nombra una clase (`Rifle`), un grupo (`ROBOTIC`) o un ítem (`Latron`), y la fuente no
 * dice qué clases acepta cada arma. Esa relación vive acá, en una tabla sobre `type`.
 */
import type { Arcane, BaseItem, Mod, Weapon } from '@shared/types';
import type { LoadoutSlot } from '@shared/types/scene-compose';

export type ModSlotKind = 'aura' | 'stance' | 'exilus' | 'general';

const PRIMARY_CLASSES: Record<string, string[]> = {
  Rifle: ['Rifle', 'Assault Rifle', 'Rifle (No Aoe)'],
  Bow: ['Rifle', 'Bow', 'Rifle (No Aoe)'],
  Sniper: ['Rifle', 'Sniper', 'Rifle (No Aoe)'],
  Launcher: ['Rifle'],
  Shotgun: ['Shotgun'],
};

// Melee mods bound to a class name it in plural; `type` holds the weapon's class.
const MELEE_CLASS_COMPAT: Record<string, string> = {
  Dagger: 'Daggers',
  'Dual Daggers': 'Dual Daggers',
  Polearm: 'Polearms',
  Whip: 'Whips',
};

// A stance names its class in plural, and not always the way `type` does.
const STANCE_CLASS: Record<string, string> = {
  'Assault Saw': 'Assault Saw', 'Blade and Whip': 'Blade And Whip', Claws: 'Claws', Dagger: 'Daggers',
  'Dual Daggers': 'Dual Daggers', 'Dual Nikanas': 'Dual Nikanas', 'Dual Swords': 'Dual Swords', Fist: 'Fists',
  Glaive: 'Glaives', Gunblade: 'Gunblade', Hammer: 'Hammers', 'Heavy Blade': 'Heavy Blade',
  'Heavy Scythe': 'Heavy Scythe', Machete: 'Machetes', Nikana: 'Nikanas', Nunchaku: 'Nunchaku',
  Polearm: 'Polearms', Rapier: 'Rapiers', Scythe: 'Scythes', Sparring: 'Sparring', Staff: 'Staves',
  Sword: 'Swords', 'Sword and Shield': 'Sword And Shield', Tonfa: 'Tonfas',
  'Two-Handed Nikana': 'Two-Handed Nikana', Warfan: 'Warfans', Whip: 'Whips',
};

/** Las armas de compañero comparten `type`: su clase sale de los tags, y sin gatillo es cuerpo a cuerpo. */
function companionWeaponClasses(item: BaseItem): string[] {
  const tags = item.tags ?? [];
  if (tags.includes('glaive')) return ['Melee', 'Thrown Melee'];
  if (tags.includes('shotgun')) return ['Shotgun'];
  if (tags.includes('sniper')) return ['Rifle', 'Sniper'];
  const trigger = (item as Weapon).stats?.trigger;
  return trigger ? ['Rifle', 'Assault Rifle'] : ['Melee'];
}

function companionClasses(item: BaseItem): string[] {
  const words = item.name.split(' ');
  if (item.kind === 'sentinel') return ['COMPANION', 'ROBOTIC', 'Sentinel'];
  if (item.kind === 'moa') return ['COMPANION', 'ROBOTIC', 'Moa'];
  if (item.kind === 'hound' || words.includes('Hound')) return ['COMPANION', 'ROBOTIC', 'Hound'];
  return ['COMPANION', 'BEAST', ...words.filter((word) => ['Kavat', 'Kubrow', 'Predasite', 'Vulpaphyla'].includes(word))];
}

function modClasses(slot: LoadoutSlot, item: BaseItem): string[] {
  switch (slot) {
    case 'warframe': return ['WARFRAME', 'AURA'];
    case 'primary': return ['PRIMARY', ...(PRIMARY_CLASSES[item.type ?? ''] ?? [])];
    case 'secondary': return [
      'Pistol', 'Pistol (No Aoe)',
      ...(item.type === 'Throwing' ? ['Thrown'] : []),
      ...(item.name === 'Grimoire' ? ['Tome'] : []),
    ];
    case 'melee': return [
      'Melee',
      ...(item.tags?.includes('glaive') ? ['Thrown Melee'] : []),
      ...(item.type && MELEE_CLASS_COMPAT[item.type] ? [MELEE_CLASS_COMPAT[item.type]] : []),
    ];
    case 'companion': return companionClasses(item);
    case 'companion_weapon': return companionWeaponClasses(item);
  }
}

/** `Latron` vale para `Latron Prime`; `Bronco` no vale para `Akbronco`. */
export const namesItem = (compat: string, item: BaseItem): boolean => ` ${item.name} `.includes(` ${compat.trim()} `);

// The wiki marks these Conclave mods as usable in PvE too, page by page; no dataset field says it.
const PVE_CONCLAVE_MODS = new Set([
  'Agile Aim', 'Air Recon', 'Ambush Optics', 'Brain Storm', 'Broad Eye', 'Deceptive Bond',
  'Directed Convergence', 'Double Tap', 'Double-Barrel Drift', 'Eject Magazine', 'Focused Acceleration',
  'Gun Glide', 'Lock And Load', "Mesa's Waltz", 'Overview', 'Power Of Three', 'Prism Guard', 'Purging Slash',
  'Purifying Flames', 'Recharge Barrier', 'Reflex Draw', 'Rumbled', 'Shrapnel Rounds', 'Singularity',
  'Skull Shots', 'Snap Shot', 'Soft Hands', 'Spring-Loaded Broadhead', 'Spry Sights', 'Strafing Slide',
  'Tactical Reload', 'Twitch',
]);

const isConclaveOnly = (mod: Mod): boolean => mod.unique_name.includes('PvP') && !PVE_CONCLAVE_MODS.has(mod.name);

export function acceptsMod(slot: LoadoutSlot, item: BaseItem, mod: Mod): boolean {
  const compat = mod.compat_name;
  if (!compat) return false;
  if (isConclaveOnly(mod)) return false;
  if (mod.type === 'Stance Mod') return slot === 'melee' && STANCE_CLASS[item.type ?? ''] === compat;
  if (slot === 'companion_weapon' && mod.incompatibility_tags?.includes('SENTINEL_WEAPON')) return false;
  const weaponTags = (item as Weapon).compatibility_tags;
  if (weaponTags && mod.incompatibility_tags?.some((tag) => weaponTags.includes(tag))) return false;
  return modClasses(slot, item).includes(compat) || namesItem(compat, item);
}

const BEAST_NAMES = /\b(beast|claws|kubrow|kavat|predasite|vulpaphyla|helminth)\b/i;

/** De qué compañeros es un mod: nombra el grupo, la especie o uno en particular. `COMPANION` es de todos. */
export function companionGroupsOf(mod: Mod): ('robotic' | 'beast')[] {
  if (mod.type !== 'Companion Mod' || !mod.compat_name) return [];
  if (mod.compat_name === 'COMPANION') return ['robotic', 'beast'];
  return [BEAST_NAMES.test(mod.compat_name) ? 'beast' : 'robotic'];
}

export function fitsModSlot(slotKind: ModSlotKind, mod: Mod): boolean {
  const isAura = mod.compat_name === 'AURA';
  if (slotKind === 'aura') return isAura;
  const isStance = mod.type === 'Stance Mod';
  if (slotKind === 'stance' || isStance) return slotKind === 'stance' && isStance;
  return !isAura && (slotKind === 'general' || mod.is_exilus === true);
}

export function acceptsArcane(slot: LoadoutSlot, item: BaseItem, arcane: Arcane): boolean {
  const accepted = [slot, ...(slot === 'primary' && item.type ? [item.type.toLowerCase()] : [])];
  return accepted.includes(arcane.compat_name ?? '');
}

/**
 * Deja una versión por nombre: el catálogo trae las dañadas y las de otros rangos con el nombre de la
 * normal. Se queda la primera que `isKnown` reconoce; si no hay, la que no está dañada.
 */
export function onePerName<T extends BaseItem & { is_flawed?: boolean }>(items: T[], isKnown: (item: T) => boolean): T[] {
  const rank = (item: T) => (isKnown(item) ? 2 : item.is_flawed ? 0 : 1);
  const best = new Map<string, T>();
  for (const item of items) {
    const current = best.get(item.name);
    if (!current || rank(item) > rank(current)) best.set(item.name, item);
  }
  return [...best.values()];
}
