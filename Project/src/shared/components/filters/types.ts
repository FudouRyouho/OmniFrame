import type { ItemOrder } from "@lib/item-orders";

export interface FilterCategory {
  key: string;
  label: string;
  icon?: string;
  /** Carácter de `WarframeIcons`, para lo que no tiene imagen. */
  glyph?: string;
  subcategories?: FilterCategory[];
}

/**
 * Estado core que cualquier Toolbar debe manejar.
 */
export interface FilterState {
  search: string;
  setSearch: (s: string) => void;
  order: ItemOrder;
  setOrder: (o: ItemOrder) => void;
  category: string;
  setCategory: (c: string) => void;
  family: string;
  setFamily: (f: string) => void;
  resetFilters: () => void;
}


/**
 * Configuración para una pestaña de navegación en la Toolbar.
 */
export interface ToolbarTab {
  path: string;
  label: string;
  filters: FilterCategory[];
  /** Sin esto se ordena por nombre o por rango de maestría. */
  orders?: readonly ItemOrder[];
  /** Only the tab: the view has nothing to filter, sort or search. */
  isPlain?: boolean;
}
