/**
 * @domain Features / Arsenal
 * @SSoT docs/domains/ui-ux/shell-status.md
 * @status en-desarrollo
 *
 * El Arsenal, con el reparto de la pantalla del juego: los slots a la izquierda, el ítem elegido en el
 * centro y sus datos a la derecha.
 */
import { useNavigate } from "react-router";
import { useArsenalUiSession } from "./state/use-arsenal-ui-session";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import type { BaseItem } from "@shared/types";
import TintedIcon from "@shared/components/TintedIcon";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import { ARSENAL_SURFACES, slotsOf, type ArsenalAction, type ArsenalSlot } from "./arsenal-slots";
import SlotPanel from "./SlotPanel";
import SlotRow from "./SlotRow";

const ACTION_ROUTES: Partial<Record<ArsenalAction, string>> = { Swap: "swap", Upgrade: "upgrade" };

export default function ArsenalView() {
  const navigate = useNavigate();
  const { entities } = useViewModel();
  const equipped = useEquippedItems();
  const { arsenalUi, selectSlot } = useArsenalUiSession();

  const surface =
    ARSENAL_SURFACES.find((candidate) => slotsOf(candidate).some(({ id }) => id === arsenalUi.selectedSlotId)) ??
    ARSENAL_SURFACES[0];
  const selected = slotsOf(surface).find(({ id }) => id === arsenalUi.selectedSlotId) ?? slotsOf(surface)[0];

  const itemIn = ({ id }: ArsenalSlot): BaseItem | undefined => {
    const channel = SLOT_TO_ENSEMBLE_CHANNEL[id];
    return channel && equipped[channel];
  };
  const selectedItem = itemIn(selected);
  const selectedChannel = SLOT_TO_ENSEMBLE_CHANNEL[selected.id];

  const actionsOf = (slot: ArsenalSlot) =>
    slot.actions.map((label) => {
      const channel = SLOT_TO_ENSEMBLE_CHANNEL[slot.id];
      const route = channel && ACTION_ROUTES[label];
      // El arma de compañero cuelga del compañero: sin él no hay dónde equiparla.
      const canSwap = channel !== "companion_weapon" || entities.some((entity) => entity.channel === "companion");
      return {
        label,
        hint: route ? undefined : NOT_IMPLEMENTED,
        isDisabled: !route || (label === "Swap" ? !canSwap : !itemIn(slot)),
        onSelect: () => void navigate(`/arsenal/${route}/${slot.id}`),
      };
    });

  return (
    <div className="wf-arsenal">
      <div className="wf-arsenal__side">
        <UnavailableHint hint={NOT_IMPLEMENTED}>
          <button type="button" className="wf-loadname" disabled>Default Loadout</button>
        </UnavailableHint>

        <div className="wf-surfaces" role="group" aria-label="Loadouts">
          {ARSENAL_SURFACES.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              aria-label={candidate.label}
              aria-pressed={candidate === surface}
              title={candidate.label}
              onClick={() => selectSlot(slotsOf(candidate)[0].id)}
            >
              <TintedIcon src={candidate.icon} />
            </button>
          ))}
        </div>

        <div className="wf-arsenal__list">
          {surface.groups.map(({ title, slots }) => (
            <section key={title ?? surface.id} aria-label={title ?? surface.label}>
              {title && <h2 className="wf-rule">{title}</h2>}
              {slots.map((slot) => (
                <SlotRow
                  key={slot.id}
                  slot={slot}
                  item={itemIn(slot)}
                  isSelected={slot === selected}
                  actions={actionsOf(slot)}
                  onSelect={() => selectSlot(slot.id)}
                />
              ))}
            </section>
          ))}
        </div>
      </div>

      <div className="wf-model" data-body={selectedItem?.domain === "warframe" || undefined} aria-hidden="true">
        {selectedItem?.image ? <img src={selectedItem.image} alt="" /> : <TintedIcon src={selected.icon} />}
      </div>

      <SlotPanel key={selected.id} slot={selected} channel={selectedChannel} item={selectedItem} />
    </div>
  );
}
