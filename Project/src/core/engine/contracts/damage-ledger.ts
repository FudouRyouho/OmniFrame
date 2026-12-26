/**
 * @domain Engine / Contracts
 * @SSoT docs/domains/engine/design/damage-status-model.md §El proceso del status
 *
 * De quién es cada daño de una corrida. El motor lo entrega separado; qué se muestra lo decide quien
 * lo consume.
 */
import type { DamageType } from '@shared/types';
import type { EntityId } from './primitives';

/**
 * El golpe del que nace un estado. Es una referencia y no una copia: dice a quién preguntarle, no qué
 * contestó.
 */
export interface HitOrigin {
  /** Qué participante lo emitió. */
  source: EntityId;
  /** Qué golpe de la corrida. Ausente donde varios se consolidan en un solo total (Heat). */
  hit?: number;
  /** La regla que lo hizo nacer (`hit-rules.ts`). Ausente = es un golpe del arma. */
  rule?: string;
}

/** Un golpe del emisor, uno que nació de ese golpe, o el pulso de un estado que puso cualquiera de los dos. */
export type DamageKind = 'hit' | 'derived' | 'tick';

/** La parte del daño total que comparte clase, emisor, regla y tipo. Sumadas dan el total. */
export interface DamageShare {
  kind: DamageKind;
  /** `null` = lo alimentaron varios emisores y el estado no los distingue. */
  source: EntityId | null;
  /** La regla que hizo nacer el golpe, o el golpe que puso el estado. */
  rule?: string;
  /** El tipo con el que resolvió: un sangrado de Slash figura como `true`. */
  type: DamageType;
  damage: number;
}

/** Acumula el daño de una corrida sin perder de quién es. */
export class DamageLedger {
  private readonly shares = new Map<string, DamageShare>();

  public add(kind: DamageKind, source: EntityId | null, type: DamageType, damage: number, rule?: string): void {
    const key = JSON.stringify([kind, source, type, rule]);
    const share = this.shares.get(key);
    if (share) share.damage += damage;
    else this.shares.set(key, { kind, source, type, damage, ...(rule ? { rule } : {}) });
  }

  public get total(): number {
    return this.list().reduce((sum, s) => sum + s.damage, 0);
  }

  public list(): DamageShare[] {
    return [...this.shares.values()];
  }
}
