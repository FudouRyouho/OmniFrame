/**
 * @domain Simulation-v2 / Logic / Combat
 * @SSoT docs/domains/engine/design/damage-flow-model.md
 */
import type { DamageType } from '@shared/types';
import type { HitRule, ShareProduct } from '../../contracts/hit-rules';
import type { EntityState } from '../EntityState';
import type { DamageInstance } from './damage-instance';
import { CombatSimulator, type EmittedHit } from './CombatSimulator';
import type { RngProvider } from './RngProvider';

/**
 * Los golpes que nacen de `hit`, en orden. Es un generador para que quien los recibe aplique cada uno
 * antes de pedir el siguiente: lo que nace después ya encuentra al enemigo modificado.
 *
 * Las partes van antes que las repeticiones, porque repetir necesita saber qué nació.
 */
export function* hitsBornFrom(
  hit: EmittedHit, rules: readonly HitRule[], instance: DamageInstance,
  target: EntityState, t: number, rng: RngProvider,
): Generator<EmittedHit> {
  const fires = (rule: HitRule) =>
    (rule.crit_tier === undefined || rule.crit_tier === hit.crit_tier) && rng.roll(rule.chance);

  let first: EmittedHit | undefined;
  for (const { rule, product } of sharesOf(rules)) {
    if (!fires(rule)) continue;
    const born = shareOf(hit, rule.id, product, instance);
    first ??= born;
    yield born;
  }
  for (const rule of rules) {
    if (rule.product.kind !== 'repeat' || !fires(rule)) continue;
    yield { ...(first ?? CombatSimulator.emitHit(instance, target, t, rng)), rule: rule.id };
  }
}

/**
 * The statuses the rules add to one damage instance, on top of the `rolled` ones.
 *
 * An on-status rule never adds a status the instance already has; a critical one stacks with a rolled
 * status (the wiki pages of both families). `critChance` covers an averaged hit, which has no tier.
 */
export function forcedStatuses(
  rules: readonly HitRule[], rolled: readonly DamageType[], critTier: number | null,
  next: () => number, critChance = 0,
): DamageType[] {
  const forced: DamageType[] = [];
  for (const { chance, product } of rules) {
    if (product.kind !== 'status' || forced.includes(product.type)) continue;
    let odds = chance;
    if (product.after === 'critical') {
      odds *= critTier === null ? Math.min(1, critChance / 100) : Number(critTier > 0);
    } else if (!rolled.includes(product.after) || rolled.includes(product.type)) {
      continue;
    }
    if (odds > 0 && next() < odds) forced.push(product.type);
  }
  return forced;
}

const sharesOf = (rules: readonly HitRule[]) =>
  rules.flatMap((rule) => (rule.product.kind === 'share' ? [{ rule, product: rule.product }] : []));

export function shareOf(hit: EmittedHit, rule: string, product: ShareProduct, instance: DamageInstance): EmittedHit {
  const parent = Object.values(hit.damage).reduce((sum, dmg) => sum + (dmg ?? 0), 0);
  // El emisor entra una vez por nacimiento: el golpe ya lo trae, y acá entra de nuevo.
  const damage = parent * product.share * instance.emitterFactor;
  return {
    rule,
    damage: { [product.type]: damage },
    dotBase: damage,
    statusChance: product.status === 'guaranteed' ? 1 : instance.statusChance,
    crit_tier: hit.crit_tier,
  };
}
