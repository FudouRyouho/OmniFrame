/**
 * Topaz shard: max health per enemy killed with Blast, 1 (2 Tauforged) up to 300 (450) per shard, added
 * after all bonuses (`references/wiki/archon-shards/archon-shard.wikitext`).
 */
import { describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { SimulationContext } from '../contracts';
import { consume } from '../output/consume';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const VOLT = '/Lotus/Powersuits/Volt/Volt';
const VITALITY = '/Lotus/Upgrades/Mods/Warframe/AvatarHealthMaxMod';
const EFFECT = 'topaz-health-on-blast-kill';
const shard = (isTauforged = false) => ({ uniqueName: '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalOrange', effectId: EFFECT, isTauforged });
const kills = (count: number) => ({ flags: { on_blast_kill: true }, variables: { [`stack_decay:shard:${EFFECT}`]: count } });

function health(shards: ReturnType<typeof shard>[], context?: Partial<SimulationContext>, mods = {}) {
  const build = onfoot({ warframe: { uniqueName: VOLT, rank: 30, mods, shards } }, []);
  return consume(build, context).snapshot().find((e) => e.unique_name === VOLT)!.attributes.AVATAR_ADD_HEALTH_MAX.final;
}

describe('Topaz shard: health per Blast kill', () => {
  const bonus = (shards: ReturnType<typeof shard>[], context?: Partial<SimulationContext>) => health(shards, context) - health([], context);

  it('fills each shard to its own cap: 300, or 450 Tauforged', () => {
    expect(bonus([shard()])).toBeCloseTo(300);
    expect(bonus([shard(true)])).toBeCloseTo(450);
    expect(bonus([1, 2, 3, 4, 5].map(() => shard(true)))).toBeCloseTo(2250);
  });

  it('adds 1 or 2 per declared kill, each shard on its own cap', () => {
    expect(bonus([shard()], kills(100))).toBeCloseTo(100);
    expect(bonus([shard(true)], kills(100))).toBeCloseTo(200);
    expect(bonus([shard(), shard(true)], kills(260))).toBeCloseTo(260 + 450);
  });

  it('is not multiplied by health mods', () => {
    const mods = { 0: { uniqueName: VITALITY, level: 10 } };
    expect(health([shard()], undefined, mods) - health([], undefined, mods)).toBeCloseTo(300);
  });
});
