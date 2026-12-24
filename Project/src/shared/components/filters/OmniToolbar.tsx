import { Link, useLocation } from "react-router";
import SearchField from "@shared/components/controls/SearchField";
import Select from "@shared/components/controls/Select";
import CategoryFilters from "./CategoryFilters";
import { useFilterContext } from "./context";
import type { FilterCategory, OrderDirection, ToolbarTab } from "./types";

const ORDERS: readonly OrderDirection[] = ["A-Z", "Z-A"];

interface OmniToolbarProps {
  tabs?: ToolbarTab[];
  /** Los filtros, cuando la vista no tiene pestañas. */
  filters?: FilterCategory[];
}

/** La barra de una colección: pestañas, filtros, orden y búsqueda. El estado sale de `FilterContext`. */
const OmniToolbar = ({ tabs = [], filters = [] }: OmniToolbarProps) => {
  const { pathname } = useLocation();
  const { search, setSearch, order, setOrder } = useFilterContext();
  const activeTab = tabs.find(({ path }) => pathname.startsWith(path));
  const categories = activeTab?.filters ?? filters;

  return (
    <>
      {tabs.length > 0 && (
        <nav className="wf-tabs" aria-label="Categorías">
          {tabs.map((tab) => (
            <Link key={tab.path} to={tab.path} aria-current={tab === activeTab ? "page" : undefined}>{tab.label}</Link>
          ))}
        </nav>
      )}
      <div className="wf-toolbar">
        <div className="wf-toolbar__filters">{categories.length > 0 && <CategoryFilters categories={categories} />}</div>
        <Select label="Orden" value={order} options={ORDERS} onChange={setOrder} />
        <SearchField label="Buscar" value={search} onChange={setSearch} />
      </div>
    </>
  );
};

export default OmniToolbar;
