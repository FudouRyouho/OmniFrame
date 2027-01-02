import { useMemo } from 'react';
import type { Mod, Weapon } from '@shared/types';
import { useItems } from '@shared/hooks/data/use-items';
import { rivenFamilies } from '@shared/riven/riven-weapons';

/** The families that take a Riven and the catalog mods that draw their cards. */
export function useRivenCatalog() {
  const weapons = useItems(['primary', 'secondary', 'melee']);
  const mods = useItems('mod');
  const families = useMemo(() => rivenFamilies(weapons.data as Weapon[]), [weapons.data]);
  const modById = useMemo(() => new Map((mods.data as Mod[]).map((mod) => [mod.unique_name, mod])), [mods.data]);
  return { families, modById, isLoading: weapons.isLoading || mods.isLoading };
}
