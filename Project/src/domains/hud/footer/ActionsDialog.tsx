import { useEffect, useState } from "react";
import { bearerAt, type LoadoutWeaponSlot } from "@shared/types/scene-compose";
import { getDamageTypeIconPath, type DamageType } from "@shared/types";
import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { useMenu } from "@providers/Menu/menu-context";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";

/** Los elementos que puede traer un arma adversaria. */
const ELEMENTS: DamageType[] = ["impact", "heat", "cold", "electricity", "toxin", "magnetic", "radiation"];
const MIN_PERCENT = 25;
const MAX_PERCENT = 60;
const label = (element: string) => element[0].toUpperCase() + element.slice(1);

interface ActionsDialogProps {
  slot: LoadoutWeaponSlot;
  /** Only adversary weapons carry a valence bonus. */
  hasValence: boolean;
  /** Opens the editor of the mounted Riven. */
  onRiven?: () => void;
  onClose: () => void;
}

/** El Actions del juego sobre la pantalla atenuada. La columna de stats queda a la vista. */
const ActionsDialog = ({ slot, hasValence, onRiven, onClose }: ActionsDialogProps) => {
  const { registerDialog, unregisterDialog } = useMenu();
  const { setValence } = useEnsembleActions();
  const valence = bearerAt(useEnsemble(), slot)?.valence;
  const [showsValence, setShowsValence] = useState(false);
  const [percent, setPercent] = useState(valence?.percent ?? MAX_PERCENT);

  useEffect(() => {
    registerDialog();
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unregisterDialog();
    };
  }, [onClose, registerDialog, unregisterDialog]);

  return (
    <div className="wf-actions-dialog" role="dialog" aria-modal="true" aria-label="Actions" data-valence={showsValence || undefined}>
      {showsValence ? (
        <section className="wf-valence" aria-label="Valence Bonus">
          <h2>Valence Bonus</h2>
          <p>Element</p>
          <div className="wf-valence__elements" role="group" aria-label="Element">
            {ELEMENTS.map((element) => (
              <button key={element} type="button" autoFocus={element === (valence?.element ?? ELEMENTS[0])} aria-pressed={valence?.element === element}
                onClick={() => setValence(slot, { element, percent })}>
                <img src={getDamageTypeIconPath(element, "colored") ?? undefined} alt="" width={20} height={20} />
                {label(element)}
              </button>
            ))}
          </div>
          <label>
            <span>Bonus</span> <output aria-hidden="true">{percent}%</output>
            <input type="range" min={MIN_PERCENT} max={MAX_PERCENT} step={0.1} value={percent} aria-label="Bonus"
              onChange={(event) => {
                const next = Number(event.target.value);
                setPercent(next);
                if (valence) setValence(slot, { element: valence.element, percent: next });
              }} />
          </label>
          <div className="wf-valence__end">
            <Button disabled={!valence} onClick={() => setValence(slot, null)}>Remove</Button>
            <Button onClick={() => setShowsValence(false)}>Done</Button>
          </div>
        </section>
      ) : (
        <div className="wf-actions-dialog__tiles">
          {["Auto Install", "Upgraded", "Polarization", "Swap Polarity"].map((action) => (
            <UnavailableHint key={action} hint={NOT_IMPLEMENTED}>
              <button type="button" className="wf-action" disabled>{action}</button>
            </UnavailableHint>
          ))}
          {hasValence && (
            <button type="button" className="wf-action" autoFocus onClick={() => setShowsValence(true)}>
              Valence Fusion
              <small>{valence ? `${label(valence.element)} ${valence.percent}%` : "No bonus"}</small>
            </button>
          )}
          {onRiven && (
            <button type="button" className="wf-action" autoFocus={!hasValence} onClick={onRiven}>
              Riven
              <small>Edit stats</small>
            </button>
          )}
        </div>
      )}
      <div className="wf-actions-dialog__exit"><Button onClick={onClose}>Exit</Button></div>
    </div>
  );
};

export default ActionsDialog;
