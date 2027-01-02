/**
 * A status that a hit can add because of what it already did: a critical (Hunter Munitions) or another
 * status (Internal Bleeding, Hemorrhage, Magnetic Welt). Wiki rules, not measured in game.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { DamageType } from '@shared/types';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../../bootstrap/engine-data';
import type { AttributeNode, SimulationEntity } from '../../contracts';
import type { HitRule } from '../../contracts/hit-rules';
import { listInstances } from '../../output/build-instances';
import { consume } from '../../output/consume';
import { forcedStatuses } from '../../simulate/combat/derived-hits';
import { RngProvider } from '../../simulate/combat/RngProvider';
import { TimelineSimulator } from '../../simulate/combat/TimelineSimulator';
import { syntheticHostile } from '../hostile-entity';

const source = new NodeAdapter();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const BRATON = '/Lotus/Weapons/Tenno/Rifle/Rifle'; // fire rate 8.75
const VECTIS = '/Lotus/Weapons/Tenno/Rifle/TennoSniperRifle'; // 1.5
const LEX = '/Lotus/Weapons/Tenno/Pistol/HeavyPistol'; // 1.08
const HEK = '/Lotus/Weapons/Tenno/Shotgun/QuadShotgun'; // 2.17

function weapon(slot: 'primary' | 'secondary', uniqueName: string, ...names: string[]) {
  const store = new EnsembleStore();
  store.setItem(slot, uniqueName);
  names.forEach((name, index) => {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod(slot, index, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  return consume(store.getState()).snapshot().find((entity) => entity.channel === slot)!;
}

const products = (rules: readonly HitRule[] | undefined) =>
  (rules ?? []).map(({ chance, product }) => ({ chance, ...product }));

describe('rules a mounted mod hangs on its weapon', () => {
  it.each([
    ['Internal Bleeding', 'primary', BRATON, 0.35, 'impact', 'slash'],
    ['Internal Bleeding', 'primary', VECTIS, 0.7, 'impact', 'slash'],
    ['Hemorrhage', 'secondary', LEX, 0.7, 'impact', 'slash'],
    ['Magnetic Welt', 'primary', HEK, 0.7, 'impact', 'magnetic'],
    ['Hunter Munitions', 'primary', BRATON, 0.3, 'critical', 'slash'],
  ] as const)('%s on %s %s', (name, slot, bearer, chance, after, type) => {
    const rules = products(weapon(slot, bearer, name).hit_rules);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ kind: 'status', after, type });
    expect(rules[0].chance).toBeCloseTo(chance);
  });

  it('a weapon without them has none', () => {
    expect(weapon('primary', BRATON).hit_rules).toBeUndefined();
  });
});

const onImpact: HitRule = { id: 'Mod:impact', chance: 1, product: { kind: 'status', after: 'impact', type: 'slash' } };
const onCritical: HitRule = { id: 'Mod:crit', chance: 1, product: { kind: 'status', after: 'critical', type: 'slash' } };

describe('forcedStatuses, for one damage instance', () => {
  const run = (rules: HitRule[], rolled: DamageType[], critTier = 0) =>
    forcedStatuses(rules, rolled, critTier, () => 0);

  it('adds the status once, however many times the trigger landed', () => {
    expect(run([onImpact], ['impact', 'impact'])).toEqual(['slash']);
  });

  it('needs its trigger', () => {
    expect(run([onImpact], ['heat'])).toEqual([]);
    expect(run([onCritical], ['impact'], 0)).toEqual([]);
    expect(run([onCritical], [], 2)).toEqual(['slash']);
  });

  it('an on-status rule does not add to a status the instance already has; a critical one does', () => {
    expect(run([onImpact], ['impact', 'slash'])).toEqual([]);
    expect(run([onCritical], ['slash'], 1)).toEqual(['slash']);
  });

  it('two rules never force the same status twice', () => {
    expect(run([onImpact, onCritical], ['impact'], 1)).toEqual(['slash']);
    expect(run([onCritical, onImpact], ['impact'], 1)).toEqual(['slash']);
  });
});

describe('listed instances', () => {
  const slashPerHit = (entity: ReturnType<typeof weapon>) =>
    listInstances([entity]).find((i) => i.id === `${entity.id}:hit`)!.statuses.find((s) => s.type === 'slash')?.perHit ?? 0;

  it('Internal Bleeding raises the expected Slash of a hit and keeps its tick', () => {
    const bare = weapon('primary', VECTIS);
    const modded = weapon('primary', VECTIS, 'Internal Bleeding');
    expect(slashPerHit(modded)).toBeGreaterThan(slashPerHit(bare));
    expect(listInstances([modded]).some((i) => i.id === `${modded.id}:hit/tick:slash`)).toBe(true);
  });
});

describe('in the timeline', () => {
  const node = (value: number): AttributeNode => ({
    base: value, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
  });
  /** 100 Impact, one shot a second, one status per hit. */
  const hammer = (rules: HitRule[]) => ({
    id: 'gun', unique_name: 'gun', persistence: 'PE', tags: [], hit_rules: rules,
    attributes: {
      WEAPON_ADD_IMPACT_DAMAGE: node(100), WEAPON_ADD_STATUS_CHANCE: node(100), WEAPON_ADD_CRIT_CHANCE: node(0),
      WEAPON_ADD_CRIT_MULT: node(1), WEAPON_ADD_MULTISHOT: node(1), WEAPON_ADD_FIRE_RATE: node(1),
    },
  }) as unknown as SimulationEntity;
  const ticks = (rules: HitRule[]) =>
    TimelineSimulator.simulateBurst(hammer(rules), syntheticHostile({ health: 1e9 }), 3.05, 3.05, undefined, new RngProvider(42))
      .damage_by_source.filter((s) => s.kind === 'tick').reduce((sum, s) => sum + s.damage, 0);

  it('a forced Slash ticks', () => {
    expect(ticks([])).toBe(0);
    expect(ticks([onImpact])).toBeGreaterThan(0);
  });
});

describe('a repeated hit keeps the status chance of what it repeats', () => {
  const node = (value: number): AttributeNode => ({
    base: value, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
  });

  it('a share with a guaranteed status is repeated with it', () => {
    const entity = {
      id: 'gun', unique_name: 'gun', domain: 'weapon', persistence: 'PE', tags: [],
      attributes: { WEAPON_ADD_IMPACT_DAMAGE: node(100), WEAPON_ADD_STATUS_CHANCE: node(20) },
      hit_rules: [
        { id: 'Ability:share', chance: 1, product: { kind: 'share', type: 'toxin', share: 0.5, status: 'guaranteed' } },
        { id: 'Arcane:repeat', chance: 1, product: { kind: 'repeat' } },
      ],
    } as unknown as SimulationEntity;
    const repeated = listInstances([entity]).find((i) => i.id === 'gun:hit/Arcane:repeat')!;
    expect(repeated.statuses).toEqual([{ type: 'toxin', perHit: 1 }]);
  });
});
