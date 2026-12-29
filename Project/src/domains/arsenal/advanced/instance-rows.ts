/**
 * Orders and names the instances the engine lists for a weapon. Nothing is calculated here but their sums.
 */
import type { BuildInstance } from "@providers/Ensemble/use-build-breakdown";

type DamageKey = keyof NonNullable<BuildInstance["damage"]>;

export interface InstanceRow {
  id: string;
  kind: BuildInstance["kind"];
  name: string;
  /** How many births it is from the hit of the weapon. */
  depth: number;
  from?: string;
  /** What triggers it. A row born from a triggered one is triggered too. */
  condition?: string;
  parts: [DamageKey, number][];
  total: number;
  crit?: number;
  /** Chance per hit, in percent. */
  statuses: [DamageKey, number][];
}

const title = (word: string) => word[0].toUpperCase() + word.slice(1);
const conditionText = (condition: BuildInstance["condition"]) => condition && [condition].flat().join(", ").replaceAll("_", " ");

export function instanceRows(instances: readonly BuildInstance[], nameOf: (cause: string) => string): InstanceRow[] {
  const rowOf = (instance: BuildInstance, parent?: InstanceRow): InstanceRow => {
    const parts = (Object.entries(instance.damage ?? {}) as [DamageKey, number][]).filter(([, value]) => value > 0);
    const name = instance.kind === "hit" ? instance.attack ?? "Hit"
      : instance.kind === "tick" ? `${title(instance.cause!.split(":")[1])} Status`
      : nameOf(instance.cause!);
    const condition = conditionText(instance.condition) ?? parent?.condition;
    return {
      id: instance.id,
      kind: instance.kind,
      name,
      depth: parent ? parent.depth + 1 : 0,
      ...(parent ? { from: parent.name } : {}),
      ...(condition ? { condition } : {}),
      parts,
      total: parts.reduce((sum, [, value]) => sum + value, 0),
      ...(instance.critMultiplier ? { crit: instance.critMultiplier } : {}),
      statuses: instance.statuses.filter(({ perHit }) => perHit > 0).map(({ type, perHit }) => [type as DamageKey, perHit * 100]),
    };
  };
  const bornOf = (parent?: InstanceRow): InstanceRow[] => instances
    .filter((instance) => instance.parent === parent?.id)
    .flatMap((instance) => {
      const row = rowOf(instance, parent);
      return [row, ...bornOf(row)];
    });
  return bornOf();
}

const KINDS = [["hit", "Hit"], ["derived", "Derived"], ["tick", "Ticks / s"]] as const;

/** What one hit is worth by kind, without the rows that wait for a trigger. */
export function instanceTotals(rows: readonly InstanceRow[]): [string, number][] {
  return KINDS.map(([kind, label]): [string, number] => [
    label, rows.filter((row) => row.kind === kind && !row.condition).reduce((sum, row) => sum + row.total, 0),
  ]).filter(([, total]) => total > 0);
}
