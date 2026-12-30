/**
 * Archon Shard topacio: crítico de secundaria por muerte con tope (#228).
 *
 * +1 % (1,5 % tauforged) por muerte, máximo 50 % (75 %), y cada shard suma por separado
 * (`references/wiki/archon-shards/archon-shard.wikitext`).
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import type { SimulationContext } from '../contracts';
import { consume } from '../output/consume';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const TOPAZ = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalOrange';
const VALKYR_PRIME = '/Lotus/Powersuits/Berserker/ValkyrPrime';
const ATOMOS = '/Lotus/Weapons/Grineer/Pistols/HeatGun/GrnHeatGun';

const STACKS = 'stack_decay:shard:topaz-secondary-crit-on-heat-kill';
const shard = (isTauforged = false) => ({ uniqueName: TOPAZ, effectId: 'topaz-secondary-crit-on-heat-kill', isTauforged });

/** Cuánto crítico relativo suman los shards sobre la base de la secundaria. */
function bonusPct(shards: ReturnType<typeof shard>[], context?: Partial<SimulationContext>): number {
  const scene = onfoot({
    warframe: { uniqueName: VALKYR_PRIME, rank: 30, mods: {}, shards },
    secondary: { uniqueName: ATOMOS, rank: 30, mods: {} },
  }, []);
  const node = consume(scene, context).weapon(ATOMOS).node('WEAPON_ADD_CRIT_CHANCE');
  return (node.final / node.base - 1) * 100;
}

const active = (stacks: number) => ({ flags: { on_heat_status_kill: true }, variables: { [STACKS]: stacks } });

describe('Shard topacio — crítico por muerte', () => {
  it('en modo estático llena el tope: 50 %, 75 % tauforged', () => {
    expect(bonusPct([shard()])).toBeCloseTo(50, 4);
    expect(bonusPct([shard(true)])).toBeCloseTo(75, 4);
  });

  it('con las muertes declaradas suma por muerte y respeta el tope', () => {
    expect(bonusPct([shard()], active(10))).toBeCloseTo(10, 4);
    expect(bonusPct([shard()], active(80))).toBeCloseTo(50, 4);
  });

  it('cada shard suma por separado: un normal y un tauforged llegan a 125 %', () => {
    expect(bonusPct([shard(), shard(true)], active(10))).toBeCloseTo(25, 4);
    expect(bonusPct([shard(), shard(true)])).toBeCloseTo(125, 4);
  });
});
