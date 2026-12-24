import React from "react";
import { useFilterContext } from "../../filters/context";
import { useItemsFilters } from "@domains/equipment/hooks/use-items-filters";
import { useLocation } from "react-router";
import { useItems } from "@shared/hooks/data/use-items";
import type { BaseItem, ItemSource } from "@shared/types";
import ItemsView from "./ItemsView";
import ArcanesView from "./ArcanesView";
import ModsView from "./ModsView";

interface ViewConfig {
  categories: any;
  View: React.ComponentType<any>;
}

const viewConfigs: Record<string, ViewConfig> = {
  // Entidades principales
  warframe: { categories: "warframe", View: ItemsView },
  weapon: { categories: ["primary", "secondary", "melee"], View: ItemsView },
  arcane: { categories: "arcane", View: ArcanesView },
  mod: { categories: "mod", View: ModsView },
  // Antes que `companion`: la ruta se resuelve por prefijo.
  companionWeapon: {
    categories: ["primary", "secondary", "melee"],
    View: ItemsView,
  },
  companion: { categories: "companion", View: ItemsView },
  vehicle: { categories: ["necramech", "archwing"], View: ItemsView },
  "archwing-weapon": {
    categories: ["archgun", "archmelee"],
    View: ItemsView,
  },

  // Categorías de Arsenal (Granulares)
  primary: { categories: "primary", View: ItemsView },
  secondary: { categories: "secondary", View: ItemsView },
  melee: { categories: "melee", View: ItemsView },
};

interface OmniViewProps {
  onClick: (item: any) => void;
  basePath: string;
  forcedCategory?: string;
  /** Reemplaza el origen de la vista: qué categorías se cargan y cuáles de sus ítems se ofrecen. */
  source?: { categories: ItemSource[]; accepts: (item: BaseItem) => boolean };
  /** Por qué no se puede elegir un ítem, si no se puede. */
  unavailableHint?: (item: BaseItem) => string | undefined;
  [key: string]: any;
}

/**
 * OmniView — Orquestador central de vistas de ítems (@shared).
 * Resuelve la categoría basada en la URL, carga los datos y renderiza la vista correspondiente.
 */
export const OmniView = ({
  onClick,
  basePath,
  forcedCategory,
  source,
  unavailableHint,
  ...props
}: OmniViewProps) => {
  const { pathname } = useLocation();
  const filterState = useFilterContext();

  // Prioridad: 1. forcedCategory, 2. Inferencia por URL
  const activeKey =
    forcedCategory ||
    Object.keys(viewConfigs).find((key) =>
      pathname.startsWith(`${basePath}/${key}`),
    );

  const config = activeKey ? viewConfigs[activeKey] : null;

  // Resetear filtros cuando cambia la categoría (ej: de weapons a warframes)
  React.useEffect(() => {
    if (activeKey) {
      filterState.setCategory("all");
      filterState.setFamily("all");
      filterState.setSearch("");
      filterState.setOrder("Name");
    }
  }, [activeKey]);

  // Carga de datos centralizada
  const { data, isLoading } = useItems(source?.categories ?? config?.categories ?? []);

  const accepts = source?.accepts;
  const offered = React.useMemo(() => (accepts ? data.filter(accepts) : data), [accepts, data]);

  const { filteredItems } = useItemsFilters({
    items: offered,
    initial_category: filterState.category as any,
    initial_family: filterState.family as any,
    search: filterState.search,
    order: filterState.order,
  });

  // Lo que no se puede elegir va siempre al final.
  const items = React.useMemo(
    () => (unavailableHint
      ? [...filteredItems].sort((a, b) => Number(!!unavailableHint(a)) - Number(!!unavailableHint(b)))
      : filteredItems),
    [filteredItems, unavailableHint],
  );

  if (!config) {
    return (
      <div className="h-full flex items-center justify-center opacity-20 text-[11px] uppercase tracking-[0.3em]">
        Select a category
      </div>
    );
  }

  const { View } = config;

  return (
    <View
      items={items}
      isLoading={isLoading}
      onClick={onClick}
      unavailableHint={unavailableHint}
      {...props}
    />
  );
};

export default OmniView;
