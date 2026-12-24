/**
 * @domain Shared / Types / Arcane
 * @SSoT docs/semantic/damage-types.md
 */
import type { ArcaneCategory, ArcaneCompatName } from 'omniframe-items/dataset';
import type { BaseItem } from './base';

export type { ArcaneCategory, ArcaneCompatName };

export interface Arcane extends BaseItem {
  kind: 'arcane';
  type: string | null;
  category: ArcaneCategory;
  compat_name: ArcaneCompatName | null;
  rarity: string | null;
  tradable: boolean;
  image_name: string;
  max_rank: number;
  level_stats: { stats: string[] }[];
}
