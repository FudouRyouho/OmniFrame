import { useState, useMemo } from "react";
import { isMod, type BaseItem, type ItemKind, type ItemFamily, type Mod } from "@shared/types";
import { companionGroupsOf } from "@shared/compat/mod-compat";
import { compareItems, type ItemOrder } from "@lib/item-orders";

type CategoryFilter = ItemKind | string;
type FamilyFilter = ItemFamily | string;

// The game lists scythes apart from staves and polearms, so these groups read the weapon type:
// the `polearm` tag puts all four together.
const MELEE_GROUPS: Record<string, string[]> = {
  polearm: ["Polearm", "Staff"],
  scythe: ["Scythe", "Heavy Scythe"],
};

// A mod says what it is in `type`, `compat_name` and its flags; its `tags` are empty.
const ofType = (...types: string[]) => (mod: Mod) => types.includes(mod.type ?? "");
const GENERIC_WARFRAME = ["WARFRAME", "AURA", "ANY"];
const MOD_GROUPS: Record<string, (mod: Mod) => boolean> = {
  warframe: ofType("Warframe Mod"),
  aura: (mod) => mod.compat_name === "AURA",
  augment: (mod) => mod.is_weapon_augment === true
    || (mod.type === "Warframe Mod" && !!mod.compat_name && !GENERIC_WARFRAME.includes(mod.compat_name)),
  primary: ofType("Primary Mod", "Shotgun Mod", "Rifle Riven Mod", "Shotgun Riven Mod"),
  secondary: ofType("Secondary Mod", "Pistol Riven Mod", "Kitgun Riven Mod"),
  melee: ofType("Melee Mod", "Melee Riven Mod", "Zaw Riven Mod"),
  stance: ofType("Stance Mod"),
  exilus: (mod) => mod.is_exilus === true,
  vehicle: ofType("Archwing Mod", "Necramech Mod", "K-Drive Mod"),
  archgun: ofType("Arch-Gun Mod", "Arch-Gun Riven Mod"),
  archmelee: ofType("Arch-Melee Mod"),
};

interface UseItemsFiltersProps {
  items: BaseItem[];
  initial_category?: CategoryFilter;
  initial_family?: FamilyFilter;
  search?: string;
  order?: ItemOrder;
  exclude_kinds?: ItemKind[];
  exclude_families?: ItemFamily[];
}


export const useItemsFilters = ({
  items,
  initial_category = "all",
  initial_family = "all",
  search: externalSearch = "",
  order: externalOrder = "Name",
  exclude_kinds = [],
  exclude_families = [],
}: UseItemsFiltersProps) => {
  const [selected, setSelected] = useState<BaseItem | null>(null);

  const filteredItems = useMemo(() => {
    const query = externalSearch.trim().toLowerCase();

    // Función de coincidencia semántica
    const matchSemantic = (filter: string, item: any) => {
      if (!filter || filter === "all") return true;
      
      const filterStr = filter.toLowerCase();

      // 1. Match estricto (Pilares Taxonómicos)
      if (item.kind && item.kind.toLowerCase() === filterStr) return true;
      if (item.family && item.family.toLowerCase() === filterStr) return true;
      if (item.domain && item.domain.toLowerCase() === filterStr) return true;

      if (item.kind === "melee" && filterStr in MELEE_GROUPS) return MELEE_GROUPS[filterStr].includes(item.type);

      if (isMod(item) && filterStr in MOD_GROUPS) return MOD_GROUPS[filterStr](item);

      // 2. Match con Playstyle (Warframes)
      if (item.playstyle && Array.isArray(item.playstyle)) {
        if (item.playstyle.some((p: string) => p.toLowerCase() === filterStr)) return true;
      }

      // 3. Match con Compatibilidad (Mods/Arcanos)
      if (item.compat_name) {
        const compat = item.compat_name.toLowerCase();
        if (compat === filterStr) return true;
        
        // Agrupaciones para Arcanos
        if (filterStr === "primary" && (compat === "shotgun" || compat === "bow")) return true;
        if (filterStr === "melee" && compat === "zaw") return true;
        if (filterStr === "operator" && compat === "amp") return true;
      }
      if (isMod(item) && companionGroupsOf(item).some((group) => group === filterStr)) return true;
      if (item.mod_class && item.mod_class.toLowerCase() === filterStr) return true;

      // 4. Match con Tags
      if (item.tags && Array.isArray(item.tags)) {
        if (item.tags.some((t: string) => t.toLowerCase() === filterStr || t.toLowerCase().includes(filterStr))) return true;
      }

      // 5. Hardcodes / Edge cases semánticos
      if (filterStr === "vehicle" && (item.tags?.includes("archwing") || item.tags?.includes("necramech"))) return true;
      if (filterStr === "beast" && (item.tags?.includes("kavat") || item.tags?.includes("kubrow") || item.tags?.includes("predasite") || item.tags?.includes("vulpaphyla"))) return true;
      if (filterStr === "robotic" && (item.tags?.includes("sentinel") || item.tags?.includes("hound") || item.tags?.includes("moa"))) return true;

      if (filterStr === "light blade" && (item.tags?.includes("sword") || item.tags?.includes("dagger"))) return true;
      if (filterStr === "2h blade" && item.tags?.includes("sword")) return true;
      if (filterStr === "hammer" && item.tags?.includes("hammer")) return true;

      return false;
    };

    const base = items.filter((item) => {
      // Búsqueda de texto
      const matchSearch = !query || item.name.toLowerCase().includes(query);
      
      // Exclusiones Taxonómicas (Estas se mantienen estrictas)
      const matchExcludeKind = exclude_kinds.length === 0 || !exclude_kinds.includes(item.kind);
      const matchExcludeFamily = exclude_families.length === 0 
        || (item.family && !exclude_families.includes(item.family)) 
        || !item.family;

      // Coincidencias Semánticas
      const matchCategory = matchSemantic(initial_category, item);
      const matchFamily = matchSemantic(initial_family, item);

      return matchCategory && matchFamily && matchSearch && matchExcludeKind && matchExcludeFamily;
    });

    return base.sort(compareItems(externalOrder));
  }, [items, initial_category, initial_family, externalSearch, externalOrder, exclude_kinds, exclude_families]);

  return {
    category: initial_category,
    family: initial_family,
    search: externalSearch,
    order: externalOrder,
    selected,
    filteredItems,
    setSelected,
  };
};
