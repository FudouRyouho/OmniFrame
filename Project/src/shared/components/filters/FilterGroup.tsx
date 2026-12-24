import { useState, type CSSProperties } from "react";
import type { FilterCategory } from "./types";

interface FilterGroupProps {
  label: string;
  categories: FilterCategory[];
  selected: string;
  onSelect: (key: string) => void;
}

/** Una fila de filtros. Arriba dice el nombre del que está bajo el mouse o, si no, el del elegido. */
const FilterGroup = ({ label, categories, selected, onSelect }: FilterGroupProps) => {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <div className="wf-filters" role="group" aria-label={label}>
      <p aria-hidden="true">{hovered ?? categories.find(({ key }) => key === selected)?.label}</p>
      {categories.map((category) => (
        <button
          key={category.label}
          type="button"
          className="wf-filter"
          aria-label={category.label}
          aria-pressed={category.key === selected}
          onClick={() => onSelect(category.key)}
          onMouseEnter={() => setHovered(category.label)}
          onMouseLeave={() => setHovered(null)}
        >
          <i className="wf-icon" style={{ "--icon": `url("${category.icon}")` } as CSSProperties} />
        </button>
      ))}
    </div>
  );
};

export default FilterGroup;
