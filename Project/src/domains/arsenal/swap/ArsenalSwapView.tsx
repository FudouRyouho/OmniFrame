import { useMemo } from "react";
import { useParams } from "react-router";
import { ArsenalSwapProvider, useArsenalSwap } from "./ArsenalSwapContext";
import { FilterProvider } from "@shared/components/filters/context";
import OmniToolbar from "@shared/components/filters/OmniToolbar";
import OmniView from "@shared/components/items/views/OmniView";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { itemFit } from "@shared/compat/item-compat";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import type { BaseItem, ItemSource } from "@shared/types";
import { bearerAt, type LoadoutSlot } from "@shared/types/scene-compose";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import { COMPANION_FILTERS, WARFRAME_FILTERS, WEAPON_FILTERS } from "@shared/components/filters/filter-categories";
import type { FilterCategory } from "@shared/components/filters/types";

/** Qué se carga en cada canal. Las piezas de zaw están catalogadas como secundarias. */
const CATEGORIES: Record<LoadoutSlot, ItemSource[]> = {
  warframe: ["warframe"],
  primary: ["primary"],
  secondary: ["secondary"],
  melee: ["melee", "secondary"],
  companion: ["companion"],
  companion_weapon: ["primary", "secondary", "melee"],
};

const weaponFilters = (kind: string) => WEAPON_FILTERS.find(({ key }) => key === kind)?.subcategories;

/** El canal ya fija la clase de arma, así que sólo se filtra por tipo. */
const FILTERS: Partial<Record<LoadoutSlot, FilterCategory[]>> = {
  warframe: WARFRAME_FILTERS,
  primary: weaponFilters("primary"),
  secondary: weaponFilters("secondary"),
  melee: weaponFilters("melee"),
  companion: COMPANION_FILTERS,
};

const partHint = (channel: LoadoutSlot) => (item: BaseItem) =>
  itemFit(channel, item) === "part" ? NOT_IMPLEMENTED : undefined;

/**
 * ArsenalSwapView — Vista de intercambio de ítems para el Arsenal.
 */
const ArsenalSwapContent = () => {
  const { category } = useParams<{ category: string }>();
  const swapState = useArsenalSwap();
  const { setItem } = useEnsembleActions();
  const scene = useEnsemble();

  const channel = category ? SLOT_TO_ENSEMBLE_CHANNEL[category] : undefined;
  const source = useMemo(
    () => channel && { categories: CATEGORIES[channel], accepts: (item: BaseItem) => itemFit(channel, item) !== "no" },
    [channel],
  );
  const unavailableHint = useMemo(() => channel && partHint(channel), [channel]);

  return (
    <FilterProvider value={swapState}>
      <div className="h-full w-full flex flex-col px-[55px] pt-3 overflow-hidden">
        <OmniToolbar filters={channel && FILTERS[channel]} />

        <div className="flex-1 overflow-hidden">
          <OmniView
            basePath="/arsenal/swap"
            source={source}
            unavailableHint={unavailableHint}
            equipped={channel && bearerAt(scene, channel)?.uniqueName}
            onClick={(item: BaseItem) => {
              if (channel) {
                // Registrar la elección en la build (Capa A)
                setItem(channel, item.unique_name);
              }
              window.history.back();
            }}
          />
        </div>
      </div>
    </FilterProvider>
  );
};

export default function ArsenalSwapView() {
  return (
    <ArsenalSwapProvider>
      <ArsenalSwapContent />
    </ArsenalSwapProvider>
  );
}
