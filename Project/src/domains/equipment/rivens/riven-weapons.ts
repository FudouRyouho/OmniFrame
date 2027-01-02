/** The weapon families a Riven can be for, read from the weapon catalog (#200). */
import type { Weapon } from '@shared/types';
import type { RivenClass } from '@shared/types/riven';

export type RivenChannel = 'primary' | 'secondary' | 'melee';

export interface RivenFamily {
  family: string;
  /** The weapon the stats use when no build holds one of the family. */
  weapon: Weapon;
  rivenClass: RivenClass;
  channel: RivenChannel;
  isBow: boolean;
}

// Types outside this table (parts, amps, companion weapons) take no Riven here.
const GUN_CLASSES: Record<string, RivenClass> = {
  Rifle: 'rifle', Bow: 'rifle', Sniper: 'rifle', Launcher: 'rifle', Shotgun: 'shotgun',
  Pistol: 'pistol', 'Dual Pistols': 'pistol', Throwing: 'pistol',
};

export const RIVEN_MODS: Record<RivenClass, string> = {
  rifle: '/Lotus/Upgrades/Mods/Randomized/LotusRifleRandomModRare',
  shotgun: '/Lotus/Upgrades/Mods/Randomized/LotusShotgunRandomModRare',
  pistol: '/Lotus/Upgrades/Mods/Randomized/LotusPistolRandomModRare',
  archgun: '/Lotus/Upgrades/Mods/Randomized/LotusArchgunRandomModRare',
  melee: '/Lotus/Upgrades/Mods/Randomized/PlayerMeleeWeaponRandomModRare',
};

export function rivenFamilies(weapons: readonly Weapon[]): RivenFamily[] {
  const families = new Map<string, RivenFamily>();
  for (const weapon of weapons) {
    const channel = weapon.kind as string;
    const family = weapon.variant_family;
    if (!family || (channel !== 'primary' && channel !== 'secondary' && channel !== 'melee')) continue;
    const rivenClass = channel === 'melee' ? 'melee' : GUN_CLASSES[weapon.type ?? ''];
    if (!rivenClass || (families.has(family) && weapon.name !== family)) continue;
    families.set(family, { family, weapon, rivenClass, channel, isBow: weapon.type === 'Bow' });
  }
  return [...families.values()].sort((a, b) => a.family.localeCompare(b.family));
}
