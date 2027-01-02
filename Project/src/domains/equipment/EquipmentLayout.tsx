import { Outlet } from "react-router";
import { EquipmentProvider, useEquipment } from "./context/EquipmentContext";
import { useShell } from "@providers/Shell/shell-context";
import OmniToolbar from "@shared/components/filters/OmniToolbar";
import { FilterProvider } from "@shared/components/filters/context";
import type { ToolbarTab } from "@shared/components/filters/types";
import {
  ARCANE_FILTERS,
  ARCHWING_WEAPON_FILTERS,
  COMPANION_FILTERS,
  MOD_FILTERS,
  VEHICLE_FILTERS,
  WARFRAME_FILTERS,
  WEAPON_FILTERS,
} from "@shared/components/filters/filter-categories";

const BASE = "/equipment";

const tabs: ToolbarTab[] = [
  { path: `${BASE}/warframes`, label: "Warframes", filters: WARFRAME_FILTERS },
  { path: `${BASE}/weapons`, label: "Weapons", filters: WEAPON_FILTERS },
  { path: `${BASE}/companions`, label: "Companions", filters: COMPANION_FILTERS },
  { path: `${BASE}/mods`, label: "Mods", filters: MOD_FILTERS, orders: ["Name", "Drain", "Polarity", "Rarity"] },
  { path: `${BASE}/arcanes`, label: "Arcanes", filters: ARCANE_FILTERS, orders: ["Name", "Rarity"] },
  { path: `${BASE}/vehicles`, label: "Vehicles", filters: VEHICLE_FILTERS },
  { path: `${BASE}/archwing-weapons`, label: "Archwing Weapons", filters: ARCHWING_WEAPON_FILTERS },
  { path: `${BASE}/rivens`, label: "Rivens", filters: [], isPlain: true },
];

const EquipmentLayoutContent = () => {
  const equipmentState = useEquipment();
  const { isDetail } = useShell();

  return (
    <FilterProvider value={equipmentState}>
      <div className="h-full flex flex-col overflow-hidden px-[55px] pt-3">
        {!isDetail && <OmniToolbar tabs={tabs} />}
        <div className="flex-1 overflow-hidden">
          <Outlet />
        </div>
      </div>
    </FilterProvider>
  );
};

const EquipmentLayout = () => {
  return (
    <EquipmentProvider>
      <EquipmentLayoutContent />
    </EquipmentProvider>
  );
};

export default EquipmentLayout;
