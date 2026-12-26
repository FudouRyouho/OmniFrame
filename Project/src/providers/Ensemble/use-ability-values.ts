import { useMemo } from "react";
import type { AbilityStatEntry } from "@shared/types/ability";
import type { ViewModelContract } from "@shared/view-model";
import { scaleAbilityStat, type AbilityAxes } from "@core/engine/formulas/ability/ability-scaling";
import { useViewModel } from "./use-view-model";

/** Las stats de habilidad del warframe equipado, como factores; `null` si no hay ninguno. */
export function abilityAxesOf({ entities }: ViewModelContract): AbilityAxes | null {
  const stats = entities.find(({ channel }) => channel === "warframe")?.stats;
  if (!stats) return null;
  const share = (id: string) => (stats.find((stat) => stat.id === id)?.value ?? 100) / 100;
  return {
    strength: share("AVATAR_ADD_ABILITY_STRENGTH"),
    duration: share("AVATAR_ADD_ABILITY_DURATION"),
    range: share("AVATAR_ADD_ABILITY_RANGE"),
    efficiency: share("AVATAR_ADD_ABILITY_EFFICIENCY"),
  };
}

/** Lo que vale cada renglón de una habilidad con la build puesta. */
export function useAbilityValues(): ((stat: AbilityStatEntry) => number[]) | undefined {
  const viewModel = useViewModel();
  return useMemo(() => {
    const axes = abilityAxesOf(viewModel);
    return axes ? (stat) => scaleAbilityStat(stat, axes) : undefined;
  }, [viewModel]);
}
