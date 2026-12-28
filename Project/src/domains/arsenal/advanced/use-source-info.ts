import { useMemo } from "react";
import type { Arcane, ArchonShardCatalog, Mod } from "@shared/types";
import type { Scene } from "@shared/types/scene";
import { bearerAt } from "@shared/types/scene-compose";
import { useCatalog } from "@shared/hooks/data/use-catalog";
import { useItems } from "@shared/hooks/data/use-items";
import type { Warframe } from "@shared/types/warframe";
import { toOverrideAbilityId } from "@shared/data/ability-id";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { useEnsemble } from "@providers/Ensemble/EnsembleProvider";
import type { BuildSource } from "@providers/Ensemble/use-build-breakdown";
import { resolveStatLabel } from "../archon-shards/stat-label";
import { perkLines, tierName } from "../incarnon/perk-text";
import { findEntryForWeapon, useIncarnorCatalog, type IncarnorCatalog } from "../incarnon/use-incarnon-catalog";

export interface SourceInfo {
  name: string;
  lines: string[];
}

interface Catalogs {
  items: Map<string, Mod | Arcane>;
  shards: ArchonShardCatalog | null;
  perks: IncarnorCatalog | null;
  warframe?: Warframe;
}

const lastSegment = (uniqueName: string) => uniqueName.split("/").at(-1)!;

function describe({ bearer, kind, slot, uniqueName }: BuildSource, scene: Scene, { items, shards, perks, warframe }: Catalogs): SourceInfo {
  const unknown = { name: lastSegment(uniqueName), lines: [] };
  switch (kind) {
    case "mod": {
      const mod = items.get(uniqueName) as Mod | undefined;
      const levels = mod?.stats?.level_stats;
      return mod ? { name: mod.name, lines: (levels?.[bearerAt(scene, bearer)?.mods?.[slot]?.level ?? 0] ?? levels?.at(-1))?.stats ?? [] } : unknown;
    }
    case "arcane": {
      const arcane = items.get(uniqueName) as Arcane | undefined;
      return arcane ? { name: arcane.name, lines: arcane.level_stats[bearerAt(scene, bearer)?.arcanes?.[slot]?.rank ?? 0]?.stats ?? [] } : unknown;
    }
    case "shard": {
      const mounted = bearerAt(scene, "warframe")?.shards?.[slot];
      const entry = shards?.[uniqueName];
      const effect = entry?.stats.find(({ id }) => id === mounted?.effectId);
      return entry && mounted && effect ? { name: entry.name, lines: [resolveStatLabel(effect.label, effect.value, mounted.isTauforged)] } : unknown;
    }
    case "perk": {
      const weaponId = bearerAt(scene, bearer)?.uniqueName;
      const entry = perks && weaponId ? findEntryForWeapon(perks, weaponId) : null;
      const perk = entry?.evolutions[slot]?.[uniqueName];
      return entry && perk && weaponId ? { name: perk.name ?? tierName(String(slot)), lines: perkLines(entry, weaponId, perk) } : unknown;
    }
    case "ability": {
      const ability = warframe?.abilities.find((candidate) => toOverrideAbilityId(candidate.unique_name) === uniqueName);
      return ability ? { name: ability.name, lines: [ability.description] } : unknown;
    }
  }
}

/** El nombre y el texto de cada pieza de la build, al rango en que está puesta. */
export function useSourceInfo(sources: BuildSource[]): Map<string, SourceInfo> {
  const scene = useEnsemble();
  const { data: mods } = useItems("mod");
  const { data: arcanes } = useItems("arcane");
  const shards = useCatalog<ArchonShardCatalog>("archon-shards");
  const perks = useIncarnorCatalog();
  const warframe = useEquippedItems().warframe as Warframe | undefined;
  const items = useMemo(() => new Map([...mods, ...arcanes].map((item) => [item.unique_name, item as Mod | Arcane])), [mods, arcanes]);

  return useMemo(
    () => new Map(sources.map((source) => [source.id, describe(source, scene, { items, shards, perks, warframe })])),
    [sources, scene, items, shards, perks, warframe],
  );
}
