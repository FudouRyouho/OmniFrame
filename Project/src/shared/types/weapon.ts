import type { BaseItem, ItemKind } from './base'
import type { CombatStats } from './stats'

export type WeaponCategory = 'primary' | 'secondary' | 'melee'

export interface Weapon extends BaseItem {
  domain: 'weapon';
  kind: ItemKind; // Generalizado para soportar archguns, sentinel weapons, etc.
  product_category?: string;
  is_prime: boolean;
  tradable: boolean;
  
  // Módulo de estadísticas normalizado
  stats: CombatStats;

  // Metadata adicional
  introduced?: string;
  wikia_thumbnail?: string;
  wikia_url?: string;
  /** Weapon marks a mod can veto through its `incompatibility_tags`. */
  compatibility_tags?: string[];
  /** Weapon family of the wiki, shared by its variants; a Riven fits all of them. */
  variant_family?: string;
}

