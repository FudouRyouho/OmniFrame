import { createContext, useContext, useState, type ReactNode } from "react";
import type { FilterState } from "@shared/components/filters/types";
import type { ItemOrder } from "@lib/item-orders";

const EquipmentContext = createContext<FilterState | null>(null);

export const EquipmentProvider = ({ children }: { children: ReactNode }) => {
  const [search, setSearch] = useState("");
  const [order, setOrder] = useState<ItemOrder>("Name");
  const [category, setCategory] = useState<string>("all");
  const [family, setFamily] = useState<string>("all");

  const resetFilters = () => {
    setSearch("");
    setOrder("Name");
    setCategory("all");
    setFamily("all");
  };

  return (
    <EquipmentContext.Provider
      value={{ 
        search, setSearch, 
        order, setOrder,
        category, setCategory,
        family, setFamily,
        resetFilters
      }}
    >
      {children}
    </EquipmentContext.Provider>
  );
};


export const useEquipment = () => {
    const ctx = useContext(EquipmentContext);
    if (!ctx) throw new Error("useEquipment must be used within EquipmentProvider");
    return ctx;
};
