/**
 * The Rivens of the weapon on screen, as entries of its mod list: the saved ones of its family and the
 * empty card that starts a new one (#200).
 */
import { useEffect, useMemo, useState } from "react";
import type { BaseItem, Mod, Weapon } from "@shared/types";
import type { ModIntent } from "@shared/types/scene";
import type { LoadoutBearers, LoadoutSlot } from "@shared/types/scene-compose";
import { traitRule } from "@lib/riven";
import { loadRivens } from "@lib/riven-storage";
import { rivenCard } from "@shared/riven/riven-card";
import { isRivenMod, rivenEditPath, rivenMount } from "@shared/riven/riven-mount";
import { RIVEN_MODS, rivenFamilies } from "@shared/riven/riven-weapons";
import type { Offer } from "./upgrade-offers";

const EMPTY_KEY = "riven:new";
const keyOf = (mount: ModIntent) => (mount.rivenId ? `riven:${mount.rivenId}` : EMPTY_KEY);

/** What identifies a mounted mod in the list: Rivens share their catalog name, so they go by their own id. */
export const listKey = (mount: { uniqueName: string } | undefined): string | undefined =>
  mount && (isRivenMod(mount.uniqueName) ? keyOf(mount as ModIntent) : mount.uniqueName);

export function useRivenOffers(
  channel: LoadoutSlot,
  bearerItem: BaseItem | null | undefined,
  bearer: LoadoutBearers[LoadoutSlot],
  mods: readonly Mod[],
  write: (index: number, mod: ModIntent) => void,
) {
  const [saved] = useState(() => loadRivens());
  const entry = useMemo(() => (bearerItem ? rivenFamilies([bearerItem as Weapon]).find((e) => e.channel === channel) : undefined), [bearerItem, channel]);
  const catalog = entry && mods.find((mod) => mod.unique_name === RIVEN_MODS[entry.rivenClass]);
  const rivens = useMemo(() => saved.filter((riven) => riven.weapon === entry?.family), [saved, entry]);

  // A Riven edited since it was mounted: the build takes its new values.
  useEffect(() => {
    if (!entry) return;
    for (const [index, mount] of Object.entries(bearer.mods ?? {}) as [string, ModIntent][]) {
      const riven = rivens.find((candidate) => candidate.id === mount.rivenId);
      if (!riven) continue;
      const next = rivenMount(riven, entry.rivenClass);
      if (JSON.stringify([next.level, next.polarity, next.rolls]) !== JSON.stringify([mount.level, mount.polarity, mount.rolls])) {
        write(Number(index), next);
      }
    }
  }, [entry, rivens, bearer, write]);

  return useMemo(() => {
    if (!entry || !catalog) return { offers: [] as Offer[], mounts: new Map<string, ModIntent>(), editPath: () => undefined, family: undefined };
    const empty: Mod = {
      ...catalog,
      unique_name: EMPTY_KEY,
      stats: { ...catalog.stats, level_stats: [{ stats: ["Equip to edit"] }] },
    };
    const mounts = new Map<string, ModIntent>([[EMPTY_KEY, { uniqueName: catalog.unique_name, level: 0, rolls: [] }]]);
    const offers: Offer[] = rivens.map((riven) => {
      mounts.set(`riven:${riven.id}`, rivenMount(riven, entry.rivenClass));
      const missing = riven.traits.map((line) => traitRule(line.trait)).filter((rule) => rule.notComputed || !rule.token).map((rule) => rule.label);
      return { item: { ...rivenCard(catalog, riven, entry.rivenClass), unique_name: `riven:${riven.id}` }, support: "computed", missing };
    });
    offers.push({ item: empty, support: "computed" });
    const editPath = (mount: ModIntent) => rivenEditPath(mount, rivens, entry.family);
    return { offers, mounts, editPath, family: entry.family };
  }, [entry, catalog, rivens]);
}
