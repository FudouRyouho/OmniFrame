/**
 * @domain Engine / Contracts
 *
 * De qué pieza de la escena sale un número: el participante que la porta, qué es y en qué slot está.
 *
 * Existe aparte de `source_id`, que dice QUÉ es la fuente y no cuál: cuatro Emerald iguales, o el mismo
 * arcano en dos armas, comparten uno. El motor lo transporta y no decide nada con él.
 */
import type { EntityId } from './primitives';

export type OriginKind = 'mod' | 'arcane' | 'perk' | 'shard' | 'ability';

export interface Origin {
  bearer: EntityId;
  kind: OriginKind;
  /** Índice del slot; en un perk, su tier. */
  slot: number;
}

export const originId = ({ bearer, kind, slot }: Origin): string => `${bearer}:${kind}:${slot}`;
