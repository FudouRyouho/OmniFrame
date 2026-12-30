/** Los umbrales `with_<stat>_over|below_N` se cumplen o no según la build, sin que nadie encienda nada (#197). */
import { describe, it, expect } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { consume } from '../output/consume';
import { thresholdMet } from '../resolve/thresholds';
import { modSlots, onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const VALKYR_PRIME = '/Lotus/Powersuits/Berserker/ValkyrPrime';
const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';
const PRIMED_FLOW = '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarPowerMaxModExpert';
const VIOLET = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalViolet';
const AZURE = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalBoreal';
const TOPAZ = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalOrange';
const ATOMOS = '/Lotus/Weapons/Grineer/Pistols/HeatGun/GrnHeatGun';

const violet = (isTauforged = false) => ({ uniqueName: VIOLET, effectId: 'violet-melee-critical-damage-on-energy', isTauforged });
const energy = { uniqueName: AZURE, effectId: 'azure-energy-max', isTauforged: false };

/** 175 de energía sin nada; 498,75 con Primed Flow; 548,75 sumando el shard de energía. */
const build = (shards: ReturnType<typeof violet>[], primedFlow = false) => onfoot({
  warframe: {
    uniqueName: VALKYR_PRIME, rank: 30, shards,
    mods: primedFlow ? modSlots({ 0: { itemId: PRIMED_FLOW, level: 10 } }) : {},
  },
  melee: { uniqueName: SKANA, rank: 30, mods: {} },
}, []);

const critMult = (scene: ReturnType<typeof build>, atRest = false) =>
  consume(scene, atRest ? { flags: {} } : undefined).weapon(SKANA).node('WEAPON_ADD_CRIT_MULT').final;

describe('umbrales que salen de la build', () => {
  it('over es estricto: con 500 no alcanza y con 501 sí', () => {
    expect(thresholdMet({ comparison: 'over', limit: 500 }, 500)).toBe(false);
    expect(thresholdMet({ comparison: 'over', limit: 500 }, 501)).toBe(true);
    expect(thresholdMet({ comparison: 'below', limit: 50 }, 50)).toBe(false);
    expect(thresholdMet({ comparison: 'below', limit: 50 }, 49)).toBe(true);
  });

  it('el shard violeta suma 25 % (37,5 % Tauforged) hasta 500 de energía', () => {
    expect(critMult(build([violet()]))).toBeCloseTo(1.875, 4);
    expect(critMult(build([violet(true)], true))).toBeCloseTo(2.0625, 4);
  });

  it('y el doble por encima de 500, con las condicionales encendidas o no', () => {
    expect(critMult(build([violet(), energy], true))).toBeCloseTo(2.25, 4);
    expect(critMult(build([violet(), energy], true), true)).toBeCloseTo(2.25, 4);
    expect(critMult(build([violet(true), energy], true))).toBeCloseTo(2.625, 4);
  });

  it('un perk con el umbral sin cumplir no suma, pero sigue contando como algo que el motor computa', () => {
    const scene = onfoot({ secondary: { uniqueName: ATOMOS, rank: 30, mods: {}, evolutionPerks: { 2: 'paladin_virtue' } } }, []);
    const bonus = (assumeThresholds: boolean) =>
      consume(scene, undefined, { assumeThresholds }).weapon(ATOMOS).node('WEAPON_ADD_CRIT_MULT').base_flat;
    expect(bonus(false)).toBeCloseTo(0, 5);
    expect(bonus(true)).toBeCloseTo(1, 5);
  });

  it('la condición de un shard llega al modifier: en reposo un bono por muerte no suma', () => {
    const heatKill = { uniqueName: TOPAZ, effectId: 'topaz-secondary-crit-on-heat-kill', isTauforged: false };
    const scene = onfoot({
      warframe: { uniqueName: VALKYR_PRIME, rank: 30, mods: {}, shards: [heatKill] },
      secondary: { uniqueName: ATOMOS, rank: 30, mods: {} },
    }, []);
    const bonus = (context?: { flags: Record<string, boolean> }) => {
      const node = consume(scene, context).weapon(ATOMOS).node('WEAPON_ADD_CRIT_CHANCE');
      return node.final - node.base;
    };
    expect(bonus({ flags: {} })).toBeCloseTo(0, 5);
    expect(bonus()).toBeGreaterThan(0);
  });
});
