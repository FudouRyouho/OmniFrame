import type { BaseItem } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText } from "@shared/components/UnavailableHint";
import { ItemTip } from "./ItemTip";

interface ItemCardProps {
  item: BaseItem;
  isEquipped?: boolean;
  onClick?: (item: BaseItem) => void;
  /** Por qué no se puede elegir este ítem, si no se puede. */
  hint?: string;
}

/** Siempre al costado: si no entra a lo alto se corre, en vez de saltar arriba y tapar la barra. */
const BESIDE = {
  modifiers: [
    { name: "flip", options: { fallbackPlacements: ["left-start"], altAxis: false } },
    { name: "preventOverflow", options: { padding: 8 } },
  ],
};

/** La carta del inventario: warframes, armas, compañeros y vehículos. */
const ItemCard = ({ item, isEquipped = false, onClick, hint }: ItemCardProps) => (
  <CustomPopover popover={hint ? <HintText>{hint}</HintText> : <ItemTip item={item} />} maxWidth="none" popperOptions={BESIDE}>
    <button
      type="button"
      className="wf-tile"
      aria-current={isEquipped || undefined}
      aria-disabled={hint ? true : undefined}
      onClick={hint ? undefined : () => onClick?.(item)}
    >
      {item.image && <img src={item.image} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
      {isEquipped && <strong>Equipped</strong>}
      <span>{item.name}</span>
    </button>
  </CustomPopover>
);

export default ItemCard;
