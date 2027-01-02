/** Lo que el arsenal habilita es lo que el motor computa, preguntado al motor. */
import { describe, it, expect } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport, type Mountable } from './mount-support';

await loadEngineData(new NodeAdapter());

const SOMA_PRIME = '/Lotus/Weapons/Tenno/LongGuns/PrimeSoma/PrimeSomaRifle';
const VOLT = '/Lotus/Powersuits/Volt/Volt';
const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword';
const INAROS = '/Lotus/Powersuits/Sandman/Sandman';
const mod = (slot: 'warframe' | 'primary' | 'melee', path: string, level = 10): Mountable =>
  ({ kind: 'mod', slot, uniqueName: `/Lotus/Upgrades/Mods/${path}`, level });

describe('createMountSupport', () => {
  const supportOf = createMountSupport();

  it('un mod que mueve una stat está computado', () => {
    expect(supportOf(SOMA_PRIME, mod('primary', 'Rifle/WeaponDamageAmountMod'))).toBe('computed');
  });

  it('un bono con condición es condicional', () => {
    expect(supportOf(SOMA_PRIME, mod('primary', 'Rifle/Event/CritChanceWhileAimingRifleMod', 5))).toBe('conditional');
  });

  it('un mod que no está en el catálogo no está implementado', () => {
    expect(supportOf(SOMA_PRIME, mod('primary', 'Rifle/Intermediate/WeaponDamageAmountModIntermediate', 5))).toBe('none');
  });

  it('un porcentaje sobre una base cero está computado aunque el resultado no cambie', () => {
    expect(supportOf(INAROS, mod('warframe', 'Warframe/AvatarShieldMaxMod'))).toBe('computed');
  });

  it('un aura que cae en el arma está computada', () => {
    expect(supportOf(VOLT, mod('warframe', 'Aura/PlayerMeleeAuraMod', 5))).toBe('computed');
  });

  it.each(['PlayerShellDamageAuraMod', 'PlayerSniperDamageAuraMod', 'PlayerRifleDamageAuraMod'])(
    'un aura de clase se prueba contra un arma de su clase: %s',
    (aura) => {
      expect(supportOf(VOLT, mod('warframe', `Aura/${aura}`, 5))).toBe('computed');
    },
  );

  it.each(['WeaponGlaiveOnKillBuffSecondary', 'WeaponGlaiveOnSixKillsBuffSecondary'])(
    'un mod de melee que bufa la secundaria es condicional: %s',
    (path) => {
      expect(supportOf(SKANA, mod('melee', `Melee/${path}`, 5))).toBe('conditional');
    },
  );

  it('un efecto sobre el enemigo es condicional: no cambia los números propios', () => {
    expect(supportOf(VOLT, mod('warframe', 'Aura/EnemyArmorReductionAuraMod', 5))).toBe('conditional');
  });
});
