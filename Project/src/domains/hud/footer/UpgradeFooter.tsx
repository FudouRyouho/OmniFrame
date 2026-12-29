import { useState } from "react";
import { useNavigate } from "react-router";
import { bearerAt } from "@shared/types/scene-compose";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { useShell } from "@providers/Shell/shell-context";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import ActionsDialog from "./ActionsDialog";

const indexes = (mounted?: Record<number, unknown>) => Object.keys(mounted ?? {}).map(Number);

const UpgradeFooter = () => {
  const navigate = useNavigate();
  const { entityId } = useShell();
  const scene = useEnsemble();
  const { setMod, setArcane } = useEnsembleActions();
  const channel = entityId ? SLOT_TO_ENSEMBLE_CHANNEL[entityId] : undefined;
  const bearer = channel && bearerAt(scene, channel);
  const mods = indexes(bearer?.mods);
  const arcanes = indexes(bearer?.arcanes);

  const equipped = useEquippedItems();
  // Only the adversary weapons (Kuva, Tenet, Coda) have an action that changes the build.
  const weaponSlot = channel && channel !== "warframe" && channel !== "companion" ? channel : undefined;
  const hasValence = !!weaponSlot && /\b(Kuva|Tenet|Coda)\b/.test(equipped[weaponSlot]?.name ?? "");
  const [actionsOpen, setActionsOpen] = useState(false);

  const removeAll = () => {
    if (!channel) return;
    mods.forEach((index) => setMod(channel, index, null));
    if (channel !== "companion") arcanes.forEach((index) => setArcane(channel, index, null));
  };

  return (
    <>
      <Button disabled={!bearer} onClick={() => navigate(`/arsenal/advanced/${entityId}`)}>Advanced</Button>
      {hasValence
        ? <Button aria-haspopup="dialog" onClick={() => setActionsOpen(true)}>Actions</Button>
        : <UnavailableHint hint={NOT_IMPLEMENTED}><Button disabled>Actions</Button></UnavailableHint>}
      {actionsOpen && hasValence && weaponSlot && <ActionsDialog slot={weaponSlot} onClose={() => setActionsOpen(false)} />}
      <UnavailableHint hint={NOT_IMPLEMENTED}><Button disabled>Mods</Button></UnavailableHint>
      <Button disabled={mods.length + arcanes.length === 0} onClick={removeAll}>Remove all</Button>
    </>
  );
};

export default UpgradeFooter;
