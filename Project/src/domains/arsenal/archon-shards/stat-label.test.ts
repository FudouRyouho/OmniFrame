import { describe, expect, it } from 'vitest';
import catalog from '../../../../public/data/archon-shards.json';
import type { ArchonShardStat } from '@shared/types/archon-shard';
import { resolveStatLabel } from './stat-label';

describe('shard labels', () => {
  it('writes the pickup conversion as the game does, with the value in both places', () => {
    const violet = catalog['/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalViolet'];
    const stat = violet.stats.find(({ id }) => id === 'violet-pickup-health-energy-conversion')!;
    // `references/visual/screenshots/archon-shards.png`, Tauforged.
    expect(resolveStatLabel(stat as ArchonShardStat, true)).toBe('Health pickups give +30% Energy. Energy pickups give +30% Health.');
  });

  it('writes the Violet electricity with its per-shard bonus', () => {
    const violet = catalog['/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalViolet'];
    const stat = violet.stats.find(({ id }) => id === 'violet-primary-electricity-damage')!;
    // Captured in game, normal shard.
    expect(resolveStatLabel(stat as ArchonShardStat, false)).toBe(
      'Gain +30% Primary Electricity Damage. Gain an additional +10% per Crimson, Azure, or Violet Archon Shard equipped. Electricity will combine with Mods.',
    );
  });
});
