import { useParams } from "react-router";
import { ArsenalSwapProvider, useArsenalSwap } from "./ArsenalSwapContext";
import { FilterProvider } from "@shared/components/filters/context";
import OmniToolbar from "@shared/components/filters/OmniToolbar";
import OmniView from "@shared/components/items/views/OmniView";
import { useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "../slot-channel";

// Toolbars específicas (reutilizadas)
import WarframesToolbar from "@shared/components/filters/toolbars/WarframesToolbar";
import WeaponsToolbar from "@shared/components/filters/toolbars/WeaponsToolbar";
import ModsToolbar from "@shared/components/filters/toolbars/ModsToolbar";
// ... otras que se necesiten en el futuro

/**
 * ArsenalSwapView — Vista de intercambio de ítems para el Arsenal.
 */
const ArsenalSwapContent = () => {
  const { category } = useParams<{ category: string }>();
  const swapState = useArsenalSwap();
  const { setItem } = useEnsembleActions();

  const BASE = "/arsenal/swap";

  const toolbarMap: Record<string, React.ReactNode> = {
    [`${BASE}/warframe`]: <WarframesToolbar />,
    [`${BASE}/primary`]: <WeaponsToolbar />,
    [`${BASE}/secondary`]: <WeaponsToolbar />,
    [`${BASE}/melee`]: <WeaponsToolbar />,
    [`${BASE}/mods`]: <ModsToolbar />,
  };

  return (
    <FilterProvider value={swapState}>
      <div className="h-full w-full flex flex-col px-4 py-3 gap-4 overflow-hidden">
        <OmniToolbar showTabs={false} toolbarMap={toolbarMap} />

        <div className="flex-1 overflow-hidden">
          <OmniView
            basePath="/arsenal/swap"
            onClick={(item: any) => {
              const channel = category ? SLOT_TO_ENSEMBLE_CHANNEL[category] : undefined;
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
