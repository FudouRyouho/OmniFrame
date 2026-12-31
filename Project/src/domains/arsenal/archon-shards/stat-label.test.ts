import { describe, expect, it } from 'vitest';
import catalog from '../../../../public/data/archon-shards.json';
import { resolveStatLabel } from './stat-label';

describe('shard labels', () => {
  it('writes the pickup conversion as the game does, with the value in both places', () => {
    const violet = catalog['/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalViolet'];
    const { label, value } = violet.stats.find(({ id }) => id === 'violet-pickup-health-energy-conversion')!;
    // `references/visual/screenshots/archon-shards.png`, Tauforged.
    expect(resolveStatLabel(label, value as [number, number], true)).toBe('Health pickups give +30% Energy. Energy pickups give +30% Health.');
  });
});
