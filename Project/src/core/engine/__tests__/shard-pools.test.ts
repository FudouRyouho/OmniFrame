/**
 * A warframe without shields or without energy gets none from an Azure shard
 * (`references/wiki/archon-shards/archon-shard.wikitext`, "Not eligible").
 */
import { describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { breakDownBuild } from '@core/engine/output/build-breakdown';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const AZURE = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalBoreal';
const INAROS = '/Lotus/Powersuits/Sandman/Sandman';
const HILDRYN = '/Lotus/Powersuits/IronFrame/IronFrame';
const VOLT = '/Lotus/Powersuits/Volt/Volt';

function pool(warframe: string, effectId: string, attribute: string) {
  const store = new EnsembleStore();
  store.setItem('warframe', warframe);
  store.setShard(0, { uniqueName: AZURE, effectId, isTauforged: true });
  const entity = breakDownBuild(store.getState(), { conditionals: false }).entities.find((e) => e.slot === 'warframe')!;
  return entity.stats.find((stat) => stat.attribute === attribute)!.value;
}

describe('Azure shards on a warframe without the pool', () => {
  it('gives no shields to a warframe without shields', () => {
    expect(pool(INAROS, 'azure-shield-capacity', 'AVATAR_ADD_SHIELD_MAX')).toBe(0);
    expect(pool(VOLT, 'azure-shield-capacity', 'AVATAR_ADD_SHIELD_MAX')).toBeGreaterThan(225);
  });

  it('gives no energy to a warframe without energy', () => {
    expect(pool(HILDRYN, 'azure-energy-max', 'AVATAR_ADD_ENERGY_MAX')).toBe(0);
    expect(pool(VOLT, 'azure-energy-max', 'AVATAR_ADD_ENERGY_MAX')).toBeGreaterThan(75);
  });
});
