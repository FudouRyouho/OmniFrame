import { createContext, useContext, useState, type ReactNode } from "react";
import type { FilterState } from "@shared/components/filters/types";
import type { ItemOrder } from "@lib/item-orders";

const ArsenalSwapContext = createContext<FilterState | null>(null);

export const ArsenalSwapProvider = ({ children }: { children: ReactNode }) => {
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
    <ArsenalSwapContext.Provider
      value={{ 
        search, setSearch, 
        order, setOrder,
        category, setCategory,
        family, setFamily,
        resetFilters
      }}
    >
      {children}
    </ArsenalSwapContext.Provider>
  );
};


export const useArsenalSwap = () => {
  const ctx = useContext(ArsenalSwapContext);
  if (!ctx) {
    throw new Error("useArsenalSwap must be used within a ArsenalSwapProvider");
  }
  return ctx;
};
