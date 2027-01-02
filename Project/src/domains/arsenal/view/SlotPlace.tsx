import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import type { Arcane, BaseItem, Mod } from "@shared/types";
import ArcaneCard from "@shared/components/items/cards/ArcaneCard";
import ModCard from "@shared/components/items/cards/ModCard";
import ArcaneSlot from "@shared/components/slots/ArcaneSlot";
import ModSlot from "@shared/components/slots/ModSlot";
import type { UpgradeSlot } from "./upgrade-slots";

const REMOVE_HINT = "Clic derecho o Supr: quitar";

interface SlotPlaceProps {
  slot: UpgradeSlot;
  item?: BaseItem;
  polarity?: string | null;
  isSelected: boolean;
  isNotImplemented?: boolean;
  /** Mientras se arrastra algo: si este slot lo acepta, y si está debajo. */
  drop?: "no" | "yes" | "over";
  onSelect: () => void;
  onClear: () => void;
  /** Only a mounted Riven has an editor. */
  onEditRiven?: () => void;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
}

/** Un slot de la pantalla de Upgrade, vacío o con lo que tiene montado. */
const SlotPlace = ({ slot, item, polarity, isSelected, isNotImplemented, drop, onSelect, onClear, onEditRiven, onPointerDown }: SlotPlaceProps) => {
  const clear = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault();
    if (!item) return;
    const place = event.currentTarget;
    onClear();
    // La carta desaparece con el foco puesto: pasa al slot vacío que queda en su lugar.
    requestAnimationFrame(() => place.querySelector("button")?.focus());
  };
  const emblem = slot.kind === "mod" && (slot.accepts === "aura" || slot.accepts === "exilus") ? slot.accepts : undefined;
  // La stance no tiene emblema propio en el slot: se nombra.
  const label = slot.kind === "mod" && slot.accepts === "stance" ? slot.label : undefined;

  return (
    <div
      className="wf-place"
      data-kind={slot.kind}
      data-zone={slot.uid}
      data-drop={drop}
      onContextMenu={clear}
      onKeyDown={(event) => (event.key === "Delete" || event.key === "Backspace") && clear(event)}
      onPointerDown={onPointerDown}
    >
      {item && onEditRiven && (
        <button type="button" className="wf-rivenedit" aria-label="Edit Riven" onPointerDown={(event) => event.stopPropagation()} onClick={onEditRiven}>
          Edit
        </button>
      )}
      {item?.domain === "mod" ? (
        <ModCard item={item as Mod} isMounted isNotImplemented={isNotImplemented} slotPolarity={polarity} isSelected={isSelected} hint={REMOVE_HINT} onClick={onSelect} />
      ) : item ? (
        <ArcaneCard item={item as Arcane} isSelected={isSelected} hint={REMOVE_HINT} onClick={onSelect} />
      ) : (
        <button
          type="button"
          className={slot.kind === "arcane" ? "wf-arcane" : "block w-full"}
          data-empty
          aria-label={slot.label}
          aria-pressed={isSelected}
          onClick={onSelect}
        >
          {slot.kind === "arcane"
            ? <ArcaneSlot label={slot.label} />
            : <ModSlot emblem={emblem} label={label} polarity={polarity} isSelected={isSelected} />}
        </button>
      )}
    </div>
  );
};

export default SlotPlace;
