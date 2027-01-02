/**
 * The instances each weapon of a resolved build produces. Pure: it reads the entities of C1 and applies the
 * same laws the timeline does (`shareOf`, `dotTickValue`), on the hit without critical.
 */
import type { DamageType } from '@shared/types';
import type { SimulationEntity } from '../contracts';
import type { BuildInstance } from '../contracts/build-instance';
import { deriveInstance, scaleInstance, type DamageInstance } from '../simulate/combat/damage-instance';
import { shareOf } from '../simulate/combat/derived-hits';
import type { EmittedHit } from '../simulate/combat/CombatSimulator';
import { expectedProcEvents } from '../formulas/status/proc-population';
import { DOT_COEF, dotTickValue, type DotType } from '../formulas/status/dot-tick';

/** An instance and what its ticks start from. */
interface Born {
  instance: BuildInstance;
  dotBase: number;
  /** The status chance this hit rolls with, before any forced status. */
  chance: number;
}

const statusesOf = (damage: BuildInstance['damage'], chance: number): BuildInstance['statuses'] =>
  expectedProcEvents(damage!, chance, 0).map(({ type, expected }) => ({ type, perHit: expected }));

/** The chance that none of the statuses a hit rolls is one of `types`. */
function noneRolled(damage: BuildInstance['damage'], chance: number, types: readonly DamageType[]): number {
  const weight = expectedProcEvents(damage!, 1, 0)
    .reduce((sum, { type, expected }) => sum + (types.includes(type) ? expected : 0), 0);
  const guaranteed = Math.floor(chance);
  return (1 - weight) ** guaranteed * (1 - (chance - guaranteed) * weight);
}

/** `statuses` plus what the status rules are expected to add to them. */
function withForced(
  statuses: BuildInstance['statuses'], damage: BuildInstance['damage'], chance: number,
  rules: SimulationEntity['hit_rules'], critChance: number,
): BuildInstance['statuses'] {
  const missing = new Map<DamageType, number>();
  for (const { chance: odds, product } of rules ?? []) {
    if (product.kind !== 'status') continue;
    const trigger = product.after === 'critical'
      ? Math.min(1, critChance / 100)
      // Its trigger landed and the status it adds did not.
      : noneRolled(damage, chance, [product.type]) - noneRolled(damage, chance, [product.type, product.after]);
    missing.set(product.type, (missing.get(product.type) ?? 1) * (1 - odds * trigger));
  }
  const total = new Map(statuses.map(({ type, perHit }) => [type, perHit]));
  for (const [type, none] of missing) {
    if (none < 1) total.set(type, (total.get(type) ?? 0) + 1 - none);
  }
  return [...total].map(([type, perHit]) => ({ type, perHit }));
}

function hitsOf(entity: SimulationEntity, weapon: DamageInstance): Born[] {
  const forced = (damage: BuildInstance['damage'], chance: number) =>
    withForced(statusesOf(damage, chance), damage, chance, entity.hit_rules, weapon.critChance);
  const hit: Born = {
    instance: {
      id: `${entity.id}:hit`,
      kind: 'hit',
      source: entity.id,
      damage: weapon.damageByType,
      critMultiplier: weapon.critMult,
      statuses: forced(weapon.damageByType, weapon.statusChance),
    },
    dotBase: weapon.dotModdedBase * weapon.emitterFactor,
    chance: weapon.statusChance,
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
      statuses: forced(damage, chance),
    },
    dotBase,
    chance,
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
    // What it repeats is what that hit rolls; forced statuses are drawn again.
    const repeated = derived(rule.id, hit, first.instance.damage, first.chance, first.dotBase);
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
const stanceless = (weapon: DamageInstance, multiplier = 1) => scaleInstance(weapon, multiplier);

/** The buffed hit of a fresh magazine and its ticks, listed apart because only one shot gets it. */
function firstShotOf(entity: SimulationEntity, weapon: DamageInstance): BuildInstance[] {
  if (!weapon.firstShotBonusPct) return [];
  const [born] = hitsOf(entity, scaleInstance(weapon, 1 + weapon.firstShotBonusPct / 100));
  const instance: BuildInstance = { ...born.instance, id: `${entity.id}:first-shot`, condition: 'on_first_shot_in_magazine' };
  return [instance, ...ticksOf({ ...born, instance }, weapon)];
}

export function listInstances(entities: readonly SimulationEntity[]): BuildInstance[] {
  return entities
    .filter((entity) => entity.domain === 'weapon')
    .flatMap((entity) => {
      const weapon = stanceless(deriveInstance(entity), entity.stanceless_multiplier);
      if (weapon.moddedBase <= 0) return [];
      const hits = hitsOf(entity, weapon);
      return [...hits.map((born) => born.instance), ...hits.flatMap((born) => ticksOf(born, weapon)), ...firstShotOf(entity, weapon)];
    });
}

/** The statuses a participant can put on its target: what every one of its instances can put. */
export function possibleStatusTypes(instances: readonly BuildInstance[], source: string): DamageType[] {
  const types = instances.filter((i) => i.source === source).flatMap((i) => i.statuses.map((s) => s.type));
  return [...new Set(types)];
}
