import { useNavigate } from "react-router";
import { useEnsemble } from "@providers/Ensemble/EnsembleProvider";
import { useCatalog } from "@shared/hooks/data/use-catalog";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText } from "@shared/components/UnavailableHint";
import { archonShardImageUrl } from "@lib/image-url";
import { bearerAt } from "@shared/types/scene-compose";
import type { ArchonShardCatalog } from "@shared/types";
import { useArsenalUiSession } from "../state/use-arsenal-ui-session";
import { resolveStatLabel } from "./stat-label";

const SLOT_COUNT = 5;

/** Los cinco shards en V. Cada uno abre la pantalla de su slot. */
const ShardPreview = () => {
  const navigate = useNavigate();
  const { selectArchonShardSlot } = useArsenalUiSession();
  const warframe = bearerAt(useEnsemble(), "warframe");
  const catalog = useCatalog<ArchonShardCatalog>("archon-shards");

  const open = (index: number) => {
    selectArchonShardSlot(index);
    void navigate("/arsenal/archon-shards");
  };

  return (
    <div className="wf-shards" role="group" aria-label="Archon Shards">
      {Array.from({ length: SLOT_COUNT }, (_, index) => {
        const shard = warframe?.shards?.[index];
        const entry = shard && catalog?.[shard.uniqueName];
        const effect = shard && entry?.stats.find(({ id }) => id === shard.effectId);
        return (
          <CustomPopover
            key={index}
            placement="top"
            disabled={!effect}
            popover={effect && <HintText>{resolveStatLabel(effect.label, effect.value, shard.isTauforged)}</HintText>}
          >
            <button
              type="button"
              disabled={!warframe}
              aria-label={`Shard slot ${index + 1} (${shard ? "equipado" : "vacío"})`}
              onClick={() => open(index)}
            >
              <svg viewBox="0 0 64 70" aria-hidden="true"><path d="M32 2 61 18V52L32 68 3 52V18Z" /></svg>
              {entry && <img src={archonShardImageUrl(entry.image_name, shard.isTauforged)} alt="" />}
            </button>
          </CustomPopover>
        );
      })}
    </div>
  );
};

export default ShardPreview;
