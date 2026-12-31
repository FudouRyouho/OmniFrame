/**
 * @domain Engine / Hydration
 * @status en-desarrollo
 */
import { resolveUpgradeEntry, decodeUpgradeValue } from "@shared/types/modifier";
import type { ModifierOperation } from "@shared/types/modifier";
import type { ConditionInput } from "@shared/types/condition";

export interface ShardResolution {
  attr: string;
  op: ModifierOperation;
  target_channel?: string;
  value: number;
  condition?: ConditionInput;
  /** Con esta condición el shard suma su valor una vez más. */
  doubledWhen?: ConditionInput;
  /** `value` es por stack, hasta este tope. */
  maxStacks?: number;
}

/**
 * Repositorio de datos de Archon Shards para el engine.
 * Requiere inicialización explícita via load() antes del primer uso.
 * El catálogo tiene la forma del JSON público: Record<shardType, { stats: ShardStat[] }>.
 */
export class ShardRepository {
  private static catalog: Record<string, any> = {};

  public static load(data: Record<string, any>): void {
    this.catalog = data;
  }

  /**
   * Resuelve un shard equipado a su attr ID, operación, channel y valor final.
   * Devuelve null si el upgrade_type no está en el vocabulario D-6 o si el shard
   * no tiene upgrade_type definido (efectos no modelados aún, ej. energy on spawn).
   */
  public static resolve(
    shardType: string, statId: string, isTau: boolean,
    equipped: readonly { uniqueName: string; isTauforged: boolean }[] = [],
  ): ShardResolution | null {
    const shardEntry = this.catalog[shardType];
    if (!shardEntry) return null;

    const stat = (shardEntry.stats as any[])?.find((s: any) => s.id === statId);
    const entry = resolveUpgradeEntry(stat?.upgrade_type);
    if (!entry) return null;

    const rawValue = Array.isArray(stat.value) ? stat.value[isTau ? 1 : 0] : stat.value;
    const perShard: number = equipped
      .filter((other) => stat.per_shard?.shards.includes(other.uniqueName))
      .reduce((sum, other) => sum + stat.per_shard.value[other.isTauforged ? 1 : 0], 0);
    const value = decodeUpgradeValue(entry, rawValue + perShard);

    return {
      attr: entry.attr, op: entry.op, target_channel: entry.target_channel, value,
      condition: stat.condition ?? undefined,
      doubledWhen: stat.doubled_when,
      maxStacks: Array.isArray(stat.max_stacks) ? stat.max_stacks[isTau ? 1 : 0] : stat.max_stacks,
    };
  }
}
