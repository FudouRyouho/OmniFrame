import { useMemo } from "react";
import type { AbilityStatEntry } from "@shared/types/ability";
import type { ViewModelContract } from "@shared/view-model";
import { FOURTH_ABILITY_SLOT, scaleAbilityStat, type AbilityAxes } from "@core/engine/formulas/ability/ability-scaling";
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

/** Resuelve cada renglón con esa build; la cuarta habilidad suma su fuerza propia. */
export function abilityResolverOf(viewModel: ViewModelContract) {
  const axes = abilityAxesOf(viewModel);
  if (!axes) return undefined;
  const stats = viewModel.entities.find(({ channel }) => channel === "warframe")?.stats;
  const fourth = (stats?.find((stat) => stat.id === "AVATAR_ADD_FOURTH_ABILITY_STRENGTH")?.value ?? 0) / 100;
  const fourthAxes = { ...axes, strength: axes.strength + fourth };
  return (stat: AbilityStatEntry, slot?: number) => scaleAbilityStat(stat, slot === FOURTH_ABILITY_SLOT ? fourthAxes : axes);
}

/** Lo que vale cada renglón de una habilidad con la build puesta. */
export function useAbilityValues() {
  const viewModel = useViewModel();
  return useMemo(() => abilityResolverOf(viewModel), [viewModel]);
}
