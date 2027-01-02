/** How a saved Riven sits in a build: the build keeps a copy of its values (#200). */
import type { RivenClass, SavedRiven } from '@shared/types/riven';
import type { ModIntent, SlotMap } from '@shared/types/scene';
import { rivenRolls } from '@lib/riven';
import { RIVEN_MODS } from './riven-weapons';

export const rivenMount = (riven: SavedRiven, rivenClass: RivenClass): ModIntent => ({
  uniqueName: RIVEN_MODS[rivenClass],
  level: riven.rank,
  rolls: rivenRolls(riven, rivenClass),
  polarity: riven.polarity,
  rivenId: riven.id,
});

export const isRivenMod = (uniqueName: string): boolean => uniqueName.includes('/Mods/Randomized/');

/** The editor of a mounted Riven; an empty or deleted one starts a new Riven of the family. */
export const rivenEditPath = (mount: ModIntent, saved: readonly SavedRiven[], family: string): string =>
  saved.some((riven) => riven.id === mount.rivenId)
    ? `/equipment/rivens/${mount.rivenId}`
    : `/equipment/rivens/new?weapon=${encodeURIComponent(family)}`;

const GENERAL_SLOTS = 8;

/** The mods of a weapon with and without a Riven, which takes the slot of the one already there. */
export function withRiven(mods: SlotMap<ModIntent>, riven: ModIntent): { with: SlotMap<ModIntent>; without: SlotMap<ModIntent> } {
  const entries = Object.entries(mods) as [string, ModIntent][];
  const without = Object.fromEntries(entries.filter(([, mod]) => !isRivenMod(mod.uniqueName))) as SlotMap<ModIntent>;
  const mounted = entries.find(([, mod]) => isRivenMod(mod.uniqueName))?.[0];
  const free = Array.from({ length: GENERAL_SLOTS }, (_, i) => i).find((i) => !(i in without));
  const slot = Number(mounted ?? free ?? GENERAL_SLOTS - 1);
  return { with: { ...without, [slot]: riven }, without };
}
