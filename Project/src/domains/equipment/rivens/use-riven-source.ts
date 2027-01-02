import { useMemo } from "react";
import { EnsembleStore } from "@core/intention/ensemble-store";
import { useEnsemble } from "@providers/Ensemble/EnsembleProvider";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import type { RivenFamily } from "@shared/riven/riven-weapons";
import type { Weapon } from "@shared/types";

/** What a Riven is judged on: the equipped build when its weapon is of the family, else the base weapon. */
export function useRivenSource(entry: RivenFamily) {
  const scene = useEnsemble();
  const equipped = useEquippedItems()[entry.channel] as Weapon | null | undefined;
  const isFromBuild = equipped?.variant_family === entry.family;

  return useMemo(() => {
    if (isFromBuild) return { scene, weapon: equipped!, isFromBuild };
    const store = new EnsembleStore();
    store.setItem(entry.channel, entry.weapon.unique_name);
    return { scene: store.getState(), weapon: entry.weapon, isFromBuild };
  }, [scene, isFromBuild, equipped, entry]);
}
