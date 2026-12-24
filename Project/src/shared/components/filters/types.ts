export interface FilterCategory {
  key: string;
  label: string;
  icon: string;
  subcategories?: FilterCategory[];
}

export type OrderDirection = "A-Z" | "Z-A";

/**
 * Estado core que cualquier Toolbar debe manejar.
 */
export interface FilterState {
  search: string;
  setSearch: (s: string) => void;
  order: OrderDirection;
  setOrder: (o: OrderDirection) => void;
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
}
