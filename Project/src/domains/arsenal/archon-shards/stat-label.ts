import type { ArchonShardStat } from "@shared/types/archon-shard";

/** Texto de un efecto de shard con el valor de su variante. */
export const resolveStatLabel = (
  { label, value, per_shard }: Pick<ArchonShardStat, "label" | "value" | "per_shard">,
  isTauforged: boolean,
): string => {
  const tier = isTauforged ? 1 : 0;
  return label.replaceAll("|val1|", String(value[tier])).replaceAll("|val2|", String(per_shard?.value[tier] ?? ""));
};
