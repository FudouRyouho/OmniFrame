/** Headshot multiplier bonuses land on a weapon node; the engine does not model the head itself yet (#241, #83). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { SOMA_PRIME } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { createMountSupport } from './mount-support';

await loadEngineData(new NodeAdapter());

const DEADHEAD = '/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryDamageOnNoMelee';

const headshotBonus = (level?: number) => {
  const store = new EnsembleStore();
  store.setItem('primary', SOMA_PRIME);
  if (level !== undefined) store.setArcane('primary', 0, { uniqueName: DEADHEAD, rank: level });
  return consume(store.getState(), { flags: {} }).snapshot()
    .find((entity) => entity.unique_name === SOMA_PRIME)!.attributes.WEAPON_ADD_HEADSHOT_MULT?.final;
};

describe('headshot multiplier', () => {
  it('a rank 5 Deadhead adds its bonus', () => {
    expect(headshotBonus(5)).toBe(30);
  });

  it('lower ranks add nothing', () => {
    expect(headshotBonus(4) ?? 0).toBe(0);
    expect(headshotBonus()).toBeUndefined();
  });

  it('the arcane counts as computed: one of its lines always applies', () => {
    expect(createMountSupport()(SOMA_PRIME, { kind: 'arcane', slot: 'primary', uniqueName: DEADHEAD, rank: 5 })).toBe('computed');
  });
});
