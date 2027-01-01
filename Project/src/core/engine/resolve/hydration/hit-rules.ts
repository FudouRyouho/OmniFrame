/**
 * @domain Simulation-v2 / Logic / Hydration
 * @SSoT docs/domains/engine/design/damage-flow-model.md
 */
import type { SimulationEntity } from '../../contracts';
import type { HitRule } from '../../contracts/hit-rules';
import { AbilityRepository } from './AbilityRepository';
import { ArcaneRepository } from './ArcaneRepository';
import type { EntityIntent } from './space';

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
  return entities.map((entity) => (rules.has(entity.id) ? { ...entity, hit_rules: rules.get(entity.id) } : entity));
}
