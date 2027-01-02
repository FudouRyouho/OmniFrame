/** A saved Riven as the mod card draws it. */
import type { Mod } from '@shared/types';
import type { RivenClass, SavedRiven } from '@shared/types/riven';
import { rivenText } from '@lib/riven';

export const rivenCard = (catalog: Mod, riven: SavedRiven, rivenClass: RivenClass): Mod => ({
  ...catalog,
  name: `${riven.weapon} Riven`,
  polarity: riven.polarity as Mod['polarity'],
  compat_name: rivenClass.toUpperCase(),
  stats: {
    ...catalog.stats,
    base_drain: 10,
    rank: riven.rank,
    level_stats: [{ stats: riven.traits.length ? rivenText(riven, rivenClass) : ['No stats yet'] }],
  },
});
