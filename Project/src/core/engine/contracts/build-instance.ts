/**
 * @domain Engine / Contracts
 *
 * One damage instance a build produces, approximated from its stats: no clock, no dice, no enemy state.
 */
import type { DamageType } from '@shared/types';
import type { ConditionInput } from '@shared/types/condition';

export interface BuildInstance {
  id: string;
  kind: 'hit' | 'derived' | 'tick' | 'ability';
  /** Which attack of the weapon it belongs to. Absent = the normal one. */
  attack?: string;
  /** Coordinate of the participant that deals it. */
  source: string;
  /** What makes it happen: a hit rule (`Ability:…`, `Arcane:…`) or `Status:<type>`. */
  cause?: string;
  /** The instance it is born from. */
  parent?: string;
  /** When it is active. */
  condition?: ConditionInput;
  /** Without critical. Absent = not implemented. */
  damage?: Partial<Record<DamageType, number>>;
  critMultiplier?: number;
  statuses: { type: DamageType; perHit: number }[];
}
