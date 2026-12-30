/**
 * Archon Shards de daño de habilidad (#228).
 *
 * El bono multiplica a Ability Strength y se suma entre shards
 * (`references/wiki/archon-shards/archon-shard.md`). El nodo sólo existe si un shard lo declara.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import type { SimulationContext } from '../contracts';
import { scene, player, withShards } from '@shared/types/scene-compose';
import { consume } from '../output/consume';
import { AbilityRepository } from '../resolve/hydration/AbilityRepository';
import { ashShuriken, ASH } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const SHURIKEN = '/Lotus/Powersuits/PowersuitAbilities/GlaiveAbility';
const CRYSTAL = '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystal';

const VIOLET = { uniqueName: `${CRYSTAL}Violet`, effectId: 'violet-electricity-ability-damage', isTauforged: false };
const TOPAZ = { uniqueName: `${CRYSTAL}Orange`, effectId: 'topaz-radiation-ability-damage', isTauforged: true };
const EMERALD = { uniqueName: `${CRYSTAL}Green`, effectId: 'emerald-ability-damage-on-corrosive', isTauforged: false };

type Shard = typeof VIOLET;

function shuriken(shards: Shard[], opts: { strength?: boolean; context?: Partial<SimulationContext> } = {}) {
  const build = scene(withShards(player(ashShuriken({ strength: opts.strength })), shards));
  const entities = consume(build, opts.context).snapshot();
  const caster = entities.find((e) => e.unique_name === ASH)!;
  const [emission] = AbilityRepository.getEmissions(SHURIKEN, caster.id, entities);
  return { damage: emission.instance.damageByType.slash!, caster };
}

describe('Shards de daño de habilidad', () => {
  it.each([[VIOLET, 825], [TOPAZ, 862.5], [EMERALD, 825]])('$effectId cambia el daño de la habilidad', (shard, expected) => {
    expect(shuriken([shard]).damage).toBeCloseTo(expected, 5);
  });

  it('entre shards distintos se suman: 10 % + 15 %', () => {
    expect(shuriken([VIOLET, TOPAZ]).damage).toBeCloseTo(937.5, 5);
  });

  it('multiplica a Ability Strength, no se le suma', () => {
    const strengthOnly = shuriken([], { strength: true }).damage;
    expect(shuriken([VIOLET], { strength: true }).damage).toBeCloseTo(strengthOnly * 1.1, 5);
  });

  it('en reposo no suma', () => {
    expect(shuriken([VIOLET], { context: { flags: {} } }).damage).toBeCloseTo(750, 5);
  });

  it('sin shard no aparece el nodo', () => {
    expect(shuriken([]).caster.attributes.AVATAR_ADD_ABILITY_DAMAGE).toBeUndefined();
  });
});
