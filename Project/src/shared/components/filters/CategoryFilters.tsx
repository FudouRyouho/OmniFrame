import { useFilterContext } from "./context";
import FilterGroup from "./FilterGroup";
import type { FilterCategory } from "./types";

const ALL: FilterCategory = { key: "all", label: "All", icon: "/assets/ui/Category/All.png" };

/** Los filtros de una colección; el segundo nivel aparece con su categoría elegida. */
const CategoryFilters = ({ categories }: { categories: FilterCategory[] }) => {
  const { category, setCategory, family, setFamily } = useFilterContext();
  const parent = categories.find(({ key }) => key === category);

  return (
    <>
      <FilterGroup
        label="Categoría"
        categories={[ALL, ...categories]}
        selected={category}
        onSelect={(key) => {
          setCategory(key);
          setFamily("all");
        }}
      />
      {parent?.subcategories && (
        <FilterGroup label={parent.label} categories={[ALL, ...parent.subcategories]} selected={family} onSelect={setFamily} />
      )}
    </>
  );
};

export default CategoryFilters;
