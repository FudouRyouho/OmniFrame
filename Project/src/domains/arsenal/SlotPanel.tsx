import { useNavigate } from "react-router";
import { bearerAt, type LoadoutSlot } from "@shared/types/scene-compose";
import { isWarframe, type BaseItem } from "@shared/types";
import { useEnsemble } from "@providers/Ensemble/EnsembleProvider";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useAbilityValues } from "@providers/Ensemble/use-ability-values";
import { toStatEntries } from "@lib/format/stat-entry";
import { FormattedText } from "@lib/presentation/FormattedText";
import StatTable from "@shared/components/items/specs/StatTable";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import AbilityBar from "@shared/components/items/specs/AbilityBar";
import ShardPreview from "./archon-shards/ShardPreview";
import EvolutionRing from "./incarnon/EvolutionRing";
import type { ArsenalSlot } from "./arsenal-slots";

interface SlotPanelProps {
  slot: ArsenalSlot;
  channel?: LoadoutSlot;
  item?: BaseItem;
}

/** Qué hay en el slot elegido. Los números son los que resolvió el motor, con la build puesta. */
const SlotPanel = ({ slot, channel, item }: SlotPanelProps) => {
  const navigate = useNavigate();
  const { entities } = useViewModel();
  const abilityValues = useAbilityValues();
  const scene = useEnsemble();
  const entity = channel && entities.find((candidate) => candidate.channel === channel);
  const weapon =
    channel === "primary" || channel === "secondary" || channel === "melee" ? bearerAt(scene, channel) : undefined;

  return (
    <aside className="wf-arsenal__panel" aria-label={item?.name ?? slot.label}>
      <h2>{item?.name ?? slot.label}</h2>
      <div className="wf-about">
        <b>{item ? "Max Rank" : "Empty"}</b>
        <p>{item ? <FormattedText text={item.description ?? ""} /> : channel ? "Nothing equipped." : NOT_IMPLEMENTED}</p>
      </div>
      <div className="wf-arsenal__low">
        {channel === "warframe" && <ShardPreview />}
        {item && isWarframe(item) && <AbilityBar warframe={item} resolve={abilityValues} />}
        {weapon && <EvolutionRing weapon={weapon} onSelect={() => void navigate(`/arsenal/incarnon/${slot.id}`)} />}
        {entity && <StatTable stats={toStatEntries(entity.stats)} />}
      </div>
    </aside>
  );
};

export default SlotPanel;
