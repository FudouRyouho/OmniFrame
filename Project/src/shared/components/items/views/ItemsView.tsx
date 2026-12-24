import type { BaseItem } from "@shared/types";
import ItemCard from "@shared/components/items/cards/ItemCard";
import ItemsGrid from "../ItemsGrid";

interface ItemsViewProps {
  items: BaseItem[];
  isLoading: boolean;
  onClick: (item: BaseItem) => void;
  /** El `unique_name` del ítem que ya está puesto. */
  equipped?: string;
  unavailableHint?: (item: BaseItem) => string | undefined;
}

/** La colección de todo lo que se muestra con la carta del inventario. */
const ItemsView = ({ items, isLoading, onClick, equipped, unavailableHint }: ItemsViewProps) => (
  <div className="h-full overflow-hidden">
    <ItemsGrid
      items={items}
      isLoading={isLoading}
      onClick={onClick}
      layout={{ minColumnWidth: 190, gap: 17 }}
      renderItem={(item) => (
        <ItemCard
          key={item.id}
          item={item}
          isEquipped={item.unique_name === equipped}
          hint={unavailableHint?.(item)}
          onClick={onClick}
        />
      )}
    />
  </div>
);

export default ItemsView;
