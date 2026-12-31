/**
 * @domain Shared / Types
 * @SSoT docs/data/schemas/archon-shards/schema.md
 */

import type { ConditionInput } from './condition';

export interface ArchonShardStat {
  id: string;
  label: string;
  value: [number, number]; // [normal, tauforged]
  upgrade_type: string | null;
  condition: ConditionInput | null;
  /** Con esta condición el shard suma su valor una vez más. */
  doubled_when?: ConditionInput;
  /** `value` es por stack y suma hasta esta cantidad. */
  /** One cap for both tiers, or `[normal, tauforged]`. */
  max_stacks?: number | [number, number];
  /** `value` grows once per equipped shard of these types, itself included; by the tier of the shard giving the effect. */
  per_shard?: { value: [number, number]; shards: string[] };
}

export interface ArchonShardEntry {
  name: string;
  image_name: string;
  stats: ArchonShardStat[];
}

export type ArchonShardCatalog = Record<string, ArchonShardEntry>;
