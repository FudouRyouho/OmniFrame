/**
 * Precision Intensify (#201): fuerza sólo para la cuarta habilidad. Medido en el juego con Roar en la cuarta por
 * Helminth: 30 % × (2,25 + 0,90). Acá se reproduce poniendo en la cuarta posición el Roar de Rhino (50 %).
 */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { AbilityRepository } from '@core/engine/resolve/hydration/AbilityRepository';
import { RHINO, RHINO_ROAR, TIBERON_PRIME } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { resolveScene } from './view-model-source';
import { createMountSupport } from './mount-support';
import { abilityResolverOf } from './use-ability-values';

await loadEngineData(new NodeAdapter());

const PRECISION_INTENSIFY = '/Lotus/Upgrades/Mods/Warframe/AvatarAbilityFourStrengthMod';
const ability = (name: string) => `/Lotus/Powersuits/PowersuitAbilities/${name}`;

function rhino({ mounted = true, abilities = [] as { uniqueName: string; slot?: number }[] } = {}) {
  const store = new EnsembleStore();
  store.setItem('warframe', RHINO);
  store.setItem('primary', TIBERON_PRIME);
  if (mounted) store.setMod('warframe', 0, { uniqueName: PRECISION_INTENSIFY, level: 5 });
  store.setAbilities(abilities);
  return store.getState();
}

const built = (scene: ReturnType<typeof rhino>) => consume(scene, { flags: {} });
const roarBonus = (scene: ReturnType<typeof rhino>) => built(scene).weapon(TIBERON_PRIME).node('GAMEPLAY_MULT_FACTION_DAMAGE').mods_add_pct;

describe('fuerza de la cuarta habilidad', () => {
  it('el mod se da por computado', () => {
    expect(createMountSupport()(RHINO, { kind: 'mod', slot: 'warframe', uniqueName: PRECISION_INTENSIFY, level: 5 })).toBe('computed');
  });

  it('no cambia la Ability Strength del warframe', () => {
    expect(built(rhino()).weapon(RHINO).node('AVATAR_ADD_ABILITY_STRENGTH').final).toBe(100);
  });

  it('un buff en la cuarta posición la suma a la fuerza, y en otra posición no', () => {
    expect(roarBonus(rhino({ abilities: [{ uniqueName: RHINO_ROAR, slot: 3 }] }))).toBeCloseTo(95, 5);
    expect(roarBonus(rhino({ abilities: [{ uniqueName: RHINO_ROAR, slot: 2 }] }))).toBeCloseTo(50, 5);
    expect(roarBonus(rhino({ mounted: false, abilities: [{ uniqueName: RHINO_ROAR, slot: 3 }] }))).toBeCloseTo(50, 5);
  });

  it('el daño de la cuarta la usa', () => {
    const entities = built(rhino()).snapshot();
    const caster = entities.find((e) => e.unique_name === RHINO)!;
    const total = (slot?: number) => AbilityRepository.getEmissions(ability('RhinoStompAbility'), caster.id, entities, slot)
      .reduce((sum, { instance }) => sum + Object.values(instance.damageByType).reduce((a, b) => a + (b ?? 0), 0), 0);
    expect(total()).toBeGreaterThan(0);
    expect(total(3)).toBeCloseTo(total() * 1.9, 5);
  });

  it('un golpe derivado de la cuarta la usa', () => {
    const share = (slot: number) => built(rhino({ abilities: [{ uniqueName: ability('WeaponPoisonAbility'), slot }] }))
      .snapshot().find((e) => e.unique_name === TIBERON_PRIME)!.hit_rules![0].product;
    const [fourth, second] = [share(3), share(1)];
    if (fourth.kind !== 'share' || second.kind !== 'share') throw new Error('se esperaba un golpe derivado');
    expect(fourth.share).toBeCloseTo(second.share * 1.9, 5);
  });

  it('sólo los números de la cuarta tarjeta la usan', () => {
    const resolve = abilityResolverOf(resolveScene(rhino()))!;
    const stat = { label: 'Radius: |val1|', base_value: 100, upgrade_by: 'AVATAR_ABILITY_STRENGTH' as const };
    expect(resolve(stat, 3)).toEqual([190]);
    expect(resolve(stat, 2)).toEqual([100]);
    expect(resolve(stat)).toEqual([100]);
  });
});
