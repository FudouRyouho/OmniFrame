/**
 * Mods with a plain stat that had no override entry (#219): mounting one must move its attribute.
 */
import { describe, it, expect } from 'vitest';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { consume } from '../output/consume';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const MODS = '/Lotus/Upgrades/Mods';
const RHINO = '/Lotus/Powersuits/Rhino/Rhino';
const BRATON = '/Lotus/Weapons/Tenno/Rifle/Rifle';
const NUKOR = '/Lotus/Weapons/Grineer/KuvaLich/Secondaries/Nukor/KuvaNukor';

/** The final value of an attribute, bare and with the mod at the given rank. */
const read = (bearer: string, token: string, mod?: { uniqueName: string; level: number }) => {
  const intent = { uniqueName: bearer, rank: 30, ...(mod ? { mods: { 0: mod } } : {}) };
  const slot = bearer === RHINO ? 'warframe' : bearer === NUKOR ? 'secondary' : 'primary';
  return consume(onfoot({ [slot]: intent }, [])).snapshot().find((e) => e.unique_name === bearer)!.attributes[token]?.final;
};

describe('Plain stat mods', () => {
  it.each([
    ['DualSource/Pistol/MultishotDodgeMod', 5, NUKOR, 'WEAPON_ADD_MULTISHOT', 2.1],
    ['Warframe/Kahl/KahlAvatarAbilityDurationMod', 10, RHINO, 'AVATAR_ADD_ABILITY_DURATION', 1.55],
    ['Warframe/Kahl/KahlAvatarHealthMaxMod', 10, RHINO, 'AVATAR_ADD_HEALTH_MAX', 2],
    ['Sets/Alliance/PistolAllianceModB', 10, NUKOR, 'WEAPON_ADD_FIRE_RATE', 2.32],
    ['Sets/Alliance/PistolAllianceModA', 10, NUKOR, 'WEAPON_ADD_DAMAGE', 3.2],
    ['Pistol/DualStat/CriticalDamagePunchThroughMod', 5, NUKOR, 'WEAPON_ADD_CRIT_MULT', 1.45],
    ['Shotgun/Expert/WeaponCritChanceModExpert', 10, NUKOR, 'WEAPON_ADD_CRIT_CHANCE', 2.65],
    ['Warframe/Expert/AvatarShieldMaxModExpert', 10, RHINO, 'AVATAR_ADD_SHIELD_MAX', 2.8],
    ['Warframe/AvatarHealthRegenMaxMod', 10, RHINO, 'AVATAR_ADD_HEALTH_MAX', 1.75],
    ['Pistol/PistolSemiAutoFantasyMod', 5, NUKOR, 'WEAPON_ADD_DAMAGE', 4],
    ['Rifle/RifleSemiAutoFantasyMod', 5, BRATON, 'WEAPON_ADD_DAMAGE', 3.4],
    ['Shotgun/ShotgunSemiAutoFantasyMod', 5, BRATON, 'WEAPON_ADD_DAMAGE', 3.4],
  ] as const)('%s', (mod, level, bearer, token, factor) => {
    const bare = read(bearer, token)!;
    expect(read(bearer, token, { uniqueName: `${MODS}/${mod}`, level })).toBeCloseTo(bare * factor, 1);
  });
});
