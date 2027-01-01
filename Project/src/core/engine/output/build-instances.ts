/**
 * The instances each weapon of a resolved build produces. Pure: it reads the entities of C1 and applies the
 * same laws the timeline does (`shareOf`, `dotTickValue`), on the hit without critical.
 */
import type { DamageType } from '@shared/types';
import type { SimulationEntity } from '../contracts';
import type { BuildInstance } from '../contracts/build-instance';
import { deriveInstance, type DamageInstance } from '../simulate/combat/damage-instance';
import { shareOf } from '../simulate/combat/derived-hits';
import type { EmittedHit } from '../simulate/combat/CombatSimulator';
import { expectedProcEvents } from '../formulas/status/proc-population';
import { DOT_COEF, dotTickValue, type DotType } from '../formulas/status/dot-tick';

/** An instance and what its ticks start from. */
interface Born {
  instance: BuildInstance;
  dotBase: number;
}

const statusesOf = (damage: BuildInstance['damage'], chance: number): BuildInstance['statuses'] =>
  expectedProcEvents(damage!, chance, 0).map(({ type, expected }) => ({ type, perHit: expected }));

function hitsOf(entity: SimulationEntity, weapon: DamageInstance): Born[] {
  const hit: Born = {
    instance: {
      id: `${entity.id}:hit`,
      kind: 'hit',
      source: entity.id,
      damage: weapon.damageByType,
      critMultiplier: weapon.critMult,
      statuses: statusesOf(weapon.damageByType, weapon.statusChance),
    },
    dotBase: weapon.dotModdedBase * weapon.emitterFactor,
  };
  const emitted: EmittedHit = {
    damage: weapon.damageByType, dotBase: hit.dotBase, statusChance: weapon.statusChance, crit_tier: 0,
  };

  const derived = (cause: string, from: Born, damage: BuildInstance['damage'], chance: number, dotBase: number): Born => ({
    instance: {
      id: `${hit.instance.id}/${cause}`,
      kind: 'derived',
      source: entity.id,
      cause,
      parent: from.instance.id,
      damage,
      critMultiplier: weapon.critMult,
      statuses: statusesOf(damage, chance),
    },
    dotBase,
  });

  const shares: Born[] = [];
  const repeats: Born[] = [];
  for (const rule of entity.hit_rules ?? []) {
    if (rule.product.kind !== 'share') continue;
    const born = shareOf(emitted, rule.id, rule.product, weapon);
    shares.push(derived(rule.id, hit, born.damage, born.statusChance, born.dotBase));
  }
  for (const rule of entity.hit_rules ?? []) {
    if (rule.product.kind !== 'repeat') continue;
    const first = shares[0] ?? hit;
    const chance = first.instance.statuses.reduce((sum, { perHit }) => sum + perHit, 0);
    const repeated = derived(rule.id, hit, first.instance.damage, chance, first.dotBase);
    if (rule.crit_tier !== undefined) repeated.instance.condition = 'on_critical_hit';
    repeats.push(repeated);
  }
  return [hit, ...shares, ...repeats];
}

/**
 * One instance per damage line of an ability. Without ticks: an ability's damage over time has no measured
 * law yet. Forced statuses add to the ones its chance gives.
 */
export function abilityInstances(
  source: string, abilityId: string, emissions: readonly { label: string; instance: DamageInstance }[],
): BuildInstance[] {
  return emissions.map(({ label, instance }) => ({
    id: `${source}:ability:${abilityId}:${label}`,
    kind: 'ability',
    source,
    cause: `Ability:${abilityId}`,
    damage: instance.damageByType,
    critMultiplier: instance.critMult,
    statuses: [
      ...statusesOf(instance.damageByType, instance.statusChance),
      ...(instance.forcedProcs ?? []).map((type) => ({ type, perHit: 1 })),
    ],
  }));
}

const isDot = (type: DamageType): type is DotType => type in DOT_COEF;

function ticksOf({ instance, dotBase }: Born, weapon: DamageInstance): BuildInstance[] {
  return instance.statuses.flatMap(({ type }) => {
    if (!isDot(type)) return [];
    const statusDamage = weapon.statusDamageBonusPct + (weapon.typedStatusDamagePct?.[type] ?? 0);
    // Each tick is another birth: the emitter enters again.
    const value = dotTickValue(type, dotBase * weapon.emitterFactor, weapon.ownElementBonusPct[type] ?? 0, statusDamage);
    return [{
      id: `${instance.id}/tick:${type}`,
      kind: 'tick' as const,
      source: instance.source,
      cause: `Status:${type}`,
      parent: instance.id,
      ...(instance.condition ? { condition: instance.condition } : {}),
      damage: { [type === 'slash' ? 'true' : type]: value },
      critMultiplier: instance.critMultiplier,
      statuses: [],
    }];
  });
}

// The arsenal shows the hit unmultiplied: the class multiplier applies when the hit is dealt. Stances
// cannot be equipped yet, so every melee hit listed here is a stanceless one.
function stanceless(weapon: DamageInstance, multiplier = 1): DamageInstance {
  if (multiplier === 1) return weapon;
  const scaled = Object.entries(weapon.damageByType).map(([type, value]) => [type, value! * multiplier]);
  return { ...weapon, damageByType: Object.fromEntries(scaled), dotModdedBase: weapon.dotModdedBase * multiplier };
}

export function listInstances(entities: readonly SimulationEntity[]): BuildInstance[] {
  return entities
    .filter((entity) => entity.domain === 'weapon')
    .flatMap((entity) => {
      const weapon = stanceless(deriveInstance(entity), entity.stanceless_multiplier);
      if (weapon.moddedBase <= 0) return [];
      const hits = hitsOf(entity, weapon);
      return [...hits.map((born) => born.instance), ...hits.flatMap((born) => ticksOf(born, weapon))];
    });
}

/** The statuses a participant can put on its target: what every one of its instances can put. */
export function possibleStatusTypes(instances: readonly BuildInstance[], source: string): DamageType[] {
  const types = instances.filter((i) => i.source === source).flatMap((i) => i.statuses.map((s) => s.type));
  return [...new Set(types)];
}
