import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import type { Arcane, BaseItem, Mod } from "@shared/types";
import ArcaneCard from "@shared/components/items/cards/ArcaneCard";
import ModCard from "@shared/components/items/cards/ModCard";
import ArcaneSlot from "@shared/components/slots/ArcaneSlot";
import ModSlot from "@shared/components/slots/ModSlot";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import type { UpgradeSlot } from "./upgrade-slots";

const REMOVE_HINT = "Clic derecho o Supr: quitar";

interface SlotPlaceProps {
  slot: UpgradeSlot;
  item?: BaseItem;
  polarity?: string | null;
  isSelected: boolean;
  /** Mientras se arrastra algo: si este slot lo acepta, y si está debajo. */
  drop?: "no" | "yes" | "over";
  onSelect: () => void;
  onClear: () => void;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
}

/** Un slot de la pantalla de Upgrade, vacío o con lo que tiene montado. */
const SlotPlace = ({ slot, item, polarity, isSelected, drop, onSelect, onClear, onPointerDown }: SlotPlaceProps) => {
  if (slot.kind === "unavailable") {
    return (
      <div className="wf-place" data-unavailable>
        <UnavailableHint hint={NOT_IMPLEMENTED}><ModSlot label={slot.label} /></UnavailableHint>
      </div>
    );
  }

  const clear = (event: MouseEvent | KeyboardEvent) => {
    event.preventDefault();
    if (!item) return;
    const place = event.currentTarget;
    onClear();
    // La carta desaparece con el foco puesto: pasa al slot vacío que queda en su lugar.
    requestAnimationFrame(() => place.querySelector("button")?.focus());
  };
  const emblem = slot.kind === "mod" && slot.accepts !== "general" ? slot.accepts : undefined;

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
      {item?.domain === "mod" ? (
        <ModCard item={item as Mod} isMounted slotPolarity={polarity} isSelected={isSelected} hint={REMOVE_HINT} onClick={onSelect} />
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
            : <ModSlot emblem={emblem} polarity={polarity} isSelected={isSelected} />}
        </button>
      )}
    </div>
  );
};

export default SlotPlace;
