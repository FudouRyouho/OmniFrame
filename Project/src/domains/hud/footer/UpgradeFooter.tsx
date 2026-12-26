import { useNavigate } from "react-router";
import { bearerAt } from "@shared/types/scene-compose";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { useShell } from "@providers/Shell/shell-context";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";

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

  const removeAll = () => {
    if (!channel) return;
    mods.forEach((index) => setMod(channel, index, null));
    if (channel !== "companion") arcanes.forEach((index) => setArcane(channel, index, null));
  };

  return (
    <>
      <Button disabled={!bearer} onClick={() => navigate(`/arsenal/advanced/${entityId}`)}>Advanced</Button>
      {["Actions", "Mods"].map((action) => (
        <UnavailableHint key={action} hint={NOT_IMPLEMENTED}><Button disabled>{action}</Button></UnavailableHint>
      ))}
      <Button disabled={mods.length + arcanes.length === 0} onClick={removeAll}>Remove all</Button>
    </>
  );
};

export default UpgradeFooter;
