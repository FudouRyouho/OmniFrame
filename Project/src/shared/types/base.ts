/**
 * @domain Shared / Types / Base
 * @SSoT docs/semantic/damage-types.md
 */

import type { Mod } from './mod';
import type { Warframe } from './warframe';
import type { Weapon } from './weapon';
import type { ItemDomain, ItemFamily, ItemKind, PolarityType } from 'omniframe-items/dataset';

export type { ItemDomain, ItemFamily, ItemKind };

export type ItemSource = ItemKind | 'all' | 'companion';


/**
 * Interfaz Base para todas las entidades de OmniFrame.
 * Los campos domain, kind y family son inyectados determinísticamente por el pipeline.
 */
export interface BaseItem {
  id: string;
  name: string;
  /**
   * URL resuelta de la imagen. **No viene del dato**: la inyecta `hydrateImageFromImageName`
   * (`DataRegistry`) a partir de `image_name`. Opcional porque los artefactos de `public/data` no
   * la traen — resolver la URL es responsabilidad de la capa de presentación.
   */
  image?: string | null;
  image_name: string;
  unique_name: string;
  description: string;
  
  // Taxonomía (4 Pilares)
  domain: ItemDomain;
  kind: ItemKind;
  family?: ItemFamily;
  
  // Trazabilidad y Metadata Raw
  category: string; // Valor crudo del data-source (ex-Kind/Category contaminado)
  type?: string | null;
  
  mastery_req: number;
  polarities?: PolarityType[];
  tags?: string[];
}

// Type guards actualizados por Domain

export const isWeapon = (item: BaseItem): item is Weapon =>
  item.domain === 'weapon' || item.domain === 'vehicle'; // Incluimos vehículos por herencia de combate

export const isWarframe = (item: BaseItem): item is Warframe =>
  item.domain === 'warframe';

export const isMod = (item: BaseItem): item is Mod =>
  item.domain === 'mod';

