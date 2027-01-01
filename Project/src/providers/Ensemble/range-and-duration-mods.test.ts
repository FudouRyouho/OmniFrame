/** Reach, Lasting Sting and Energy Siphon change a number of the build (#226). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { createEffectProbe } from '@core/engine/output/effect-support';
import { RHINO } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';
const MODS = {
  reach: ['melee', '/Lotus/Upgrades/Mods/Melee/WeaponMeleeRangeIncMod', 3],
  lastingSting: ['melee', '/Lotus/Upgrades/Mods/Melee/WeaponProcTimeMod', 10],
  energySiphon: ['warframe', '/Lotus/Upgrades/Mods/Aura/PlayerEnergyRegenAuraMod', 5],
} as const;

const support = ([slot, uniqueName, level]: (typeof MODS)[keyof typeof MODS]) => {
  const build = (mounted: boolean) => {
    const store = new EnsembleStore();
    store.setItem('warframe', RHINO);
    store.setItem('melee', SKANA);
    if (mounted) store.setMod(slot, 0, { uniqueName, level });
    return store.getState();
  };
  return createEffectProbe(build(false))(build(true));
};

describe('range, status duration and energy regen mods', () => {
  it.each(Object.entries(MODS))('%s changes the build', (_, mod) => {
    expect(support(mod)).toBe('computed');
  });
});
