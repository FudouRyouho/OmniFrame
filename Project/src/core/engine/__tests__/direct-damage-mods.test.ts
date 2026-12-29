/**
 * Mods that add a damage type on their own, plus a second stat (#219).
 */
import { describe, it, expect } from 'vitest';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { WeaponIntent } from '@shared/types/scene';
import { consume } from '../output/consume';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const SOBEK = '/Lotus/Weapons/Grineer/KuvaLich/LongGuns/Sobek/KuvaSobek';
const NUKOR = '/Lotus/Weapons/Grineer/KuvaLich/Secondaries/Nukor/KuvaNukor';
const MODS = '/Lotus/Upgrades/Mods';

const attributes = (uniqueName: string, mod: string, level: number, extra: Partial<WeaponIntent> = {}) =>
  consume(onfoot({ primary: { uniqueName, rank: 40, mods: { 0: { uniqueName: `${MODS}/${mod}`, level } }, ...extra } }, []))
    .snapshot().find((e) => e.unique_name === uniqueName)!.attributes;

describe('Direct damage mods', () => {
  // Arsenal reading (2026-12-28): Magnetic 39.6 becomes 109.5 and Fire Rate 2.5 becomes 3.5.
  it('Magnetic Strafe on a Kuva Sobek matches the arsenal', () => {
    const got = attributes(SOBEK, 'Shotgun/DualStat/MagneticFireRateShotgunMod', 3, { valence: { element: 'magnetic', percent: 51.4 } });
    expect(Math.abs(got.WEAPON_ADD_MAGNETIC_DAMAGE.final - 109.5)).toBeLessThan(0.6);
    expect(got.WEAPON_ADD_FIRE_RATE.final).toBeCloseTo(3.5, 1);
  });

  // Each one mounted at max rank on the same weapon: the share of the base damage its card says.
  it.each([
    ['Archwing/Rifle/ArchwingEventCorrosiveAmmoMaxRifleMod', 3, 'CORROSIVE', 60],
    ['Sentinel/Kubrow/DualStat/KubrowCorrosiveEventMeleeMod', 3, 'CORROSIVE', 60],
    ['Pistol/DualStat/CorrosiveCritChancePistolMod', 3, 'CORROSIVE', 60],
    ['Rifle/DualStat/CorrosiveFireRateRifleMod', 3, 'CORROSIVE', 60],
    ['Shotgun/DualStat/CorrosiveCritDamageShotgunMod', 3, 'CORROSIVE', 60],
    ['Archwing/Melee/ArchwingEventCorrosiveMeleeDamageMeleeMod', 3, 'CORROSIVE', 60],
    ['Melee/DualStat/CorrosiveRangeMeleeMod', 3, 'CORROSIVE', 60],
    ['Rifle/DualStat/MagneticClipRifleMod', 3, 'MAGNETIC', 60],
    ['Sentinel/Kubrow/DualStat/KubrowMagneticEventMeleeMod', 3, 'MAGNETIC', 60],
    ['Melee/DualStat/MagneticAttackSpeedMeleeMod', 3, 'MAGNETIC', 60],
    ['Archwing/Melee/ArchwingEventMagneticCritDamageMeleeMod', 3, 'MAGNETIC', 60],
    ['Archwing/Rifle/ArchwingEventMagneticFireRateRifleMod', 3, 'MAGNETIC', 60],
    ['Sentinel/Kubrow/DualStat/KubrowRadiationEventMeleeMod', 3, 'RADIATION', 60],
    ['Pistol/WeaponPistolWeakpointDamageMod', 5, 'COLD', 60],
    ['Rifle/WeaponRifleWeakpointDamageMod', 5, 'ELECTRICITY', 60],
    ['Shotgun/WeaponShotgunWeakpointDamageMod', 5, 'TOXIN', 60],
    ['Archwing/Rifle/Expert/ArchwingWeaponFireDamageModExpert', 10, 'HEAT', 187],
    ['Archwing/Rifle/Expert/ArchwingWeaponElectricityDamageModExpert', 10, 'ELECTRICITY', 187],
    ['Archwing/Rifle/Expert/ArchwingWeaponFreezeDamageModExpert', 10, 'COLD', 187],
  ])('%s', (mod, level, type, percent) => {
    // Kuva Nukor: 21 innate Radiation.
    const innate = type === 'RADIATION' ? 21 : 0;
    // Caustic Severity also adds 40% Melee Damage, which scales the element it brings.
    const damage = mod.includes('CorrosiveMeleeDamage') ? 1.4 : 1;
    expect(attributes(NUKOR, mod, level)[`WEAPON_ADD_${type}_DAMAGE`]?.final).toBeCloseTo(innate + (21 * damage * percent) / 100, 1);
  });
});
