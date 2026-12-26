/**
 * Status Damage montado de verdad: el mod o el shard entra por la escena y se mira el tick. Antes el
 * bono sólo se probaba entregándolo a mano, y ningún arma tenía el nodo donde aterrizarlo (#198).
 *
 * @see references/ingame-tests/extra-hit.md
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import { consume } from '../output/consume';
import { deriveInstance } from '../simulate/combat/damage-instance';
import { makeIsolatedTarget } from './status/harness';
import { onfoot, NIKANA_PRIME, RHINO, TIBERON_PRIME } from '../fixtures/builds';
import type { ModIntent, Scene, SlotMap } from '@shared/types/scene';

await loadEngineData(new NodeAdapter());

const MELEE_ELEMENTALIST = '/Lotus/Upgrades/Mods/Melee/MeleeStatusDamageDuoMod';
const GALVANIZED_ELEMENTALIST = '/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeStatusChanceSPMod';
const RIFLE_ELEMENTALIST = '/Lotus/Upgrades/Mods/Rifle/RifleStatusDamageDuoMod';
const EMERALD_TOXIN = {
  uniqueName: '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalGreen',
  effectId: 'emerald-toxin-status-damage',
  isTauforged: true,
};

/** El arma de la escena, en reposo. */
const weaponOf = (build: Scene) =>
  consume(build, { flags: {} }).snapshot().find((entity) => entity.domain === 'weapon')!;

const melee = (mods: SlotMap<ModIntent>, shards = 0) => {
  const scene = onfoot({
    warframe: { uniqueName: RHINO, rank: 30, shards: Array.from({ length: shards }, () => ({ ...EMERALD_TOXIN })) },
    melee: { uniqueName: NIKANA_PRIME, rank: 30, activeProfile: 'base', mods },
  });
  return weaponOf(scene);
};

/** Lo que saca de la vida un proc, con todos sus ticks. */
const dotOf = (weapon: ReturnType<typeof melee>, effect: 'bleed' | 'poison') => {
  const i = deriveInstance(weapon);
  const target = makeIsolatedTarget({ health: 1e9 });
  target.applyProc(effect, {
    moddedBase: i.dotModdedBase, statusDamageBonusPct: i.statusDamageBonusPct,
    typedStatusDamagePct: i.typedStatusDamagePct, elementBonusPct: i.ownElementBonusPct,
  }, 1, 0);
  let total = 0;
  for (let t = 0; t < 8; t++) total += target.advance(t, 1).reduce((sum, d) => sum + d.value, 0);
  return total;
};

describe('Status Damage llega al tick', () => {
  const bare = melee({});

  it('un arma sin bonos no tiene el nodo y da el tick base', () => {
    expect(bare.attributes['WEAPON_ADD_STATUS_DAMAGE']).toBeUndefined();
    expect(deriveInstance(bare).statusDamageBonusPct).toBe(0);
    expect(dotOf(bare, 'bleed')).toBeGreaterThan(0);
  });

  it('Melee Elementalist multiplica el tick por 1,9', () => {
    const modded = melee({ 0: { uniqueName: MELEE_ELEMENTALIST, level: 5 } });
    expect(modded.attributes['WEAPON_ADD_STATUS_DAMAGE'].final).toBe(90);
    expect(dotOf(modded, 'bleed') / dotOf(bare, 'bleed')).toBeCloseTo(1.9, 6);
  });

  it('dos mods suman entre sí', () => {
    const modded = melee({
      0: { uniqueName: MELEE_ELEMENTALIST, level: 5 },
      1: { uniqueName: GALVANIZED_ELEMENTALIST, level: 10 },
    });
    expect(deriveInstance(modded).statusDamageBonusPct).toBe(170);
  });

  it('en un rifle también, y su Punch Through entra aparte', () => {
    const rifle = weaponOf(onfoot({
      primary: { uniqueName: TIBERON_PRIME, rank: 30, activeProfile: 'base', mods: { 0: { uniqueName: RIFLE_ELEMENTALIST, level: 5 } } },
    }));
    expect(deriveInstance(rifle).statusDamageBonusPct).toBe(90);
    expect(rifle.attributes['WEAPON_FLAT_PUNCH_THROUGH'].final).toBeCloseTo(0.6, 6);
  });
});

describe('Emerald Archon Shard: sólo el tick de Toxin', () => {
  it('medido: Galvanized Elementalist y cuatro Tauforged dan × 3,6, y Slash se queda en × 1,8', () => {
    const bare = melee({});
    const build = melee({ 0: { uniqueName: GALVANIZED_ELEMENTALIST, level: 10 } }, 4);
    expect(deriveInstance(build).typedStatusDamagePct).toEqual({ toxin: 180 });
    expect(dotOf(build, 'poison') / dotOf(bare, 'poison')).toBeCloseTo(3.6, 6);
    expect(dotOf(build, 'bleed') / dotOf(bare, 'bleed')).toBeCloseTo(1.8, 6);
  });

  it('sin shards la instancia no declara nada', () => {
    expect(deriveInstance(melee({})).typedStatusDamagePct).toBeUndefined();
  });
});
