// API tipada del catálogo; las declaraciones de compatibilidad son locales.
// No describen todos los campos que agrega enrichItems, como weaponClass, upgradeTypes,
// wikiFaction y baseLevel.
import CatalogItems from './types/catalogo-compat.js';

/** Spread cosechado de la wiki: cuánto hay y cuál no tiene ítem que lo reciba. */
export interface HarvestedSpread {
  total: number
  withoutItem: { uniqueName: string; attack: string }[]
}
export default class Items extends CatalogItems {
  harvestedSpread: HarvestedSpread
}
