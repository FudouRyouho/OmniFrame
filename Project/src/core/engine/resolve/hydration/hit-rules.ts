/**
 * @domain Simulation-v2 / Logic / Hydration
 * @SSoT docs/domains/engine/design/damage-flow-model.md
 */
import type { SimulationEntity } from '../../contracts';
import type { HitRule } from '../../contracts/hit-rules';
import { AbilityRepository } from './AbilityRepository';
import { ArcaneRepository } from './ArcaneRepository';
import type { EntityIntent } from './space';

/** The weapon attributes that hold a status chance, and the rule each one becomes. */
const STATUS_RULES = [
  { attribute: 'WEAPON_SLASH_PROC_ON_IMPACT_CHANCE', id: 'Mod:slash_on_impact', after: 'impact', type: 'slash' },
  { attribute: 'WEAPON_MAGNETIC_PROC_ON_IMPACT_CHANCE', id: 'Mod:magnetic_on_impact', after: 'impact', type: 'magnetic' },
  { attribute: 'WEAPON_SLASH_PROC_ON_CRIT_CHANCE', id: 'Mod:slash_on_critical', after: 'critical', type: 'slash' },
] as const;

/** No weapon has these on its own: the node exists only when a mod declares it. */
export const isStatusRuleToken = (attribute: string): boolean => STATUS_RULES.some((rule) => rule.attribute === attribute);

/** The on-status chance doubles strictly below this modded fire rate. */
const SLOW_FIRE_RATE = 2.5;

function statusRules(entity: SimulationEntity): HitRule[] {
  const fireRate = entity.attributes['WEAPON_ADD_FIRE_RATE']?.final;
  return STATUS_RULES.flatMap(({ attribute, id, after, type }) => {
    const percent = entity.attributes[attribute]?.final ?? 0;
    if (percent <= 0) return [];
    const doubled = after === 'impact' && fireRate !== undefined && fireRate < SLOW_FIRE_RATE;
    return [{ id, chance: Math.min(1, (percent / 100) * (doubled ? 2 : 1)), product: { kind: 'status' as const, after, type } }];
  });
}

/**
 * Cuelga de cada arma las reglas de golpe que la alcanzan. Corre **después** de resolver: cuánto pega un
 * golpe derivado depende del Ability Strength final.
 *
 * El orden es el de los slots de habilidad, y no es cosmético: Melee Duplicate repite lo que nació primero.
 */
export function withHitRules(intents: readonly EntityIntent[], entities: SimulationEntity[]): SimulationEntity[] {
  const rules = new Map<string, HitRule[]>();
  const add = (target: string, rule: HitRule) => rules.set(target, [...(rules.get(target) ?? []), rule]);

  for (const intent of intents) {
    for (const ability of intent.abilities ?? []) {
      for (const { target, rule } of AbilityRepository.getHitRules(ability.uniqueName, intent.entity_id, entities, ability.slot)) add(target, rule);
    }
    for (const arcane of Object.values(intent.arcanes ?? {})) {
      for (const rule of ArcaneRepository.getHitRules(arcane.uniqueName, arcane.rank)) add(intent.entity_id, rule);
    }
  }
  for (const entity of entities) {
    for (const rule of statusRules(entity)) add(entity.id, rule);
  }
  return entities.map((entity) => (rules.has(entity.id) ? { ...entity, hit_rules: rules.get(entity.id) } : entity));
}
