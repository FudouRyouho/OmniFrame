import type { BaseItem } from "@shared/types";
import Button from "@shared/components/controls/Button";
import TintedIcon from "@shared/components/TintedIcon";
import UnavailableHint from "@shared/components/UnavailableHint";
import type { ArsenalSlot } from "./arsenal-slots";

interface SlotRowProps {
  slot: ArsenalSlot;
  item?: BaseItem;
  isSelected: boolean;
  actions: { label: string; hint?: string; isDisabled: boolean; onSelect: () => void }[];
  onSelect: () => void;
}

/** Un slot del Arsenal. El elegido crece, muestra su ítem y deja sus acciones al lado. */
const SlotRow = ({ slot, item, isSelected, actions, onSelect }: SlotRowProps) => (
  <div className="wf-equip">
    <button type="button" aria-pressed={isSelected} onClick={onSelect}>
      <span>
        <b>{item?.name ?? slot.label}</b>
        <small>{item ? "Max Rank" : "Empty"}</small>
      </span>
      {!item && <TintedIcon src={slot.icon} />}
      {isSelected && item?.image && <img src={item.image} alt="" />}
    </button>
    {isSelected && (
      <div className="wf-actions" role="group" aria-label={`Acciones de ${slot.label}`}>
        {actions.map(({ label, hint, isDisabled, onSelect: onAction }) => (
          <UnavailableHint key={label} hint={hint}>
            <Button disabled={isDisabled} onClick={onAction}>{label}</Button>
          </UnavailableHint>
        ))}
      </div>
    )}
  </div>
);

export default SlotRow;
