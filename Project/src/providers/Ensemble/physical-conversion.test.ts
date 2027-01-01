/**
 * The beast claw Conditioning mods turn all base physical damage into one type. Claws are not in the
 * catalogue yet, so the mods are mounted on a melee weapon to read their effect (#219).
 */
import { describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { breakDownBuild } from '@core/engine/output/build-breakdown';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport } from './mount-support';

await loadEngineData(new NodeAdapter());

const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';
const conditioning = (name: string) => `/Lotus/Upgrades/Mods/Sentinel/Kubrow/BeastWeapon/Beast${name}ConditioningMod`;
const SLASH_MOD = '/Lotus/Upgrades/Mods/Melee/WeaponEventSlashDamageMod';

const hit = (...mods: string[]) => {
  const store = new EnsembleStore();
  store.setItem('melee', SKANA);
  mods.forEach((uniqueName, index) => store.setMod('melee', index, { uniqueName, level: 0 }));
  const entity = breakDownBuild(store.getState(), { conditionals: false }).entities.find(({ slot }) => slot === 'melee')!;
  return entity.instances![0].damage!;
};
const physical = (damage: ReturnType<typeof hit>) => (damage.impact ?? 0) + (damage.puncture ?? 0) + (damage.slash ?? 0);

describe('physical damage conversion', () => {
  const plain = hit();

  it.each([['Precision', 'slash'], ['Brute', 'impact'], ['Disabling', 'puncture']] as const)(
    '%s Conditioning moves every base physical type to %s',
    (name, type) => {
      const converted = hit(conditioning(name));
      const others = (['impact', 'puncture', 'slash'] as const).filter((other) => other !== type);
      // The same mod also adds melee damage, so the total is compared as a ratio.
      expect(others.map((other) => converted[other] ?? 0)).toEqual([0, 0]);
      expect(converted[type]! / physical(converted)).toBeCloseTo(1);
      expect(physical(plain)).toBeGreaterThan(plain[type]!);
    },
  );

  it('a physical mod scales the converted type', () => {
    const converted = hit(conditioning('Precision'));
    const boosted = hit(conditioning('Precision'), SLASH_MOD);
    const bonus = hit(SLASH_MOD).slash! / plain.slash!;
    expect(bonus).toBeGreaterThan(1);
    expect(boosted.slash! / converted.slash!).toBeCloseTo(bonus);
  });

  it('counts as computed', () => {
    expect(createMountSupport()(SKANA, { kind: 'mod', slot: 'melee', uniqueName: conditioning('Precision'), level: 0 })).toBe('computed');
  });
});
