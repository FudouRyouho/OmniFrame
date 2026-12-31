import type { ArchonShardStat } from "@shared/types/archon-shard";

/** Texto de un efecto de shard con el valor de su variante. */
export const resolveStatLabel = (
  { label, value, per_shard, max_stacks }: Pick<ArchonShardStat, "label" | "value" | "per_shard" | "max_stacks">,
  isTauforged: boolean,
): string => {
  const tier = isTauforged ? 1 : 0;
  const stacks = Array.isArray(max_stacks) ? max_stacks[tier] : max_stacks;
  return label
    .replaceAll("|val1|", String(value[tier]))
    .replaceAll("|val2|", String(per_shard?.value[tier] ?? ""))
    .replaceAll("|max|", String(value[tier] * (stacks ?? 0)));
};
