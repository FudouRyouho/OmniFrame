/**
 * @domain Features / Arsenal / Archon Shards
 * @SSoT docs/data/schemas/archon-shards/schema.md
 */
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { useArsenalUiSession } from "@domains/arsenal/state/use-arsenal-ui-session";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useAbilityValues } from "@providers/Ensemble/use-ability-values";
import { mountSupport } from "@providers/Ensemble/mount-support";
import { useCatalog } from "@shared/hooks/data/use-catalog";
import { isWarframe, type ArchonShardCatalog } from "@shared/types";
import { bearerAt } from "@shared/types/scene-compose";
import type { ShardIntent } from "@shared/types/scene";
import StatTable from "@shared/components/items/specs/StatTable";
import CustomPopover from "@shared/components/CustomPopover";
import UnavailableHint, { HintText, NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { toArsenalEntries } from "@lib/format/stat-entry";
import { archonShardImageUrl } from "@lib/image-url";
import AbilityBar from "@shared/components/items/specs/AbilityBar";
import SocketFrame from "./SocketFrame";
import { resolveStatLabel } from "./stat-label";

const SOCKETS = [0, 1, 2, 3, 4];

/** Effects a warframe cannot take for lack of the pool they add to. */
const NEEDS_POOL: Partial<Record<string, { stat: "shield" | "energy"; hint: string }>> = {
  AVATAR_FLAT_SHIELD_MAX: { stat: "shield", hint: "Este warframe no tiene escudos" },
  AVATAR_FLAT_ENERGY_MAX: { stat: "energy", hint: "Este warframe no usa energía" },
};

interface Kind {
  uniqueName: string;
  isTauforged: boolean;
}

/**
 * La pantalla de Archon Shards, con el reparto de la del juego. Se elige un slot, un tipo y uno de sus
 * efectos; clic derecho o Suprimir quitan. Los shards ocupan los primeros lugares libres.
 */
export default function ArchonShardSelectionView() {
  const { arsenalUi, selectArchonShardSlot } = useArsenalUiSession();
  const warframe = bearerAt(useEnsemble(), "warframe");
  const { setShard } = useEnsembleActions();
  const { entities } = useViewModel();
  const abilityValues = useAbilityValues();
  const frame = useEquippedItems().warframe;
  const catalog = useCatalog<ArchonShardCatalog>("archon-shards");

  const shards = warframe?.shards ?? [];
  const selected = arsenalUi.selectedArchonShardSlotIndex ?? 0;
  const current: (typeof shards)[number] | undefined = shards[selected];
  const [picked, setPicked] = useState<Kind | null>(null);
  const [message, setMessage] = useState("");

  if (!warframe) return <p className="wf-none">No hay ningún warframe equipado</p>;
  if (!catalog) return null;

  const kind = picked ?? current ?? { uniqueName: Object.keys(catalog)[0], isTauforged: false };
  const entry = catalog[kind.uniqueName];
  const entity = entities.find(({ channel }) => channel === "warframe");

  /** An effect the engine does not compute is marked and can still be equipped. */
  const unsupported = (shard: ShardIntent) =>
    mountSupport(warframe.uniqueName, { kind: "shard", slot: "warframe", shard }) === "none";
  /** Why a shard does nothing here, if it does nothing. */
  const missing = (shard: ShardIntent) => {
    const upgradeType = catalog[shard.uniqueName]?.stats.find(({ id }) => id === shard.effectId)?.upgrade_type;
    const pool = upgradeType ? NEEDS_POOL[upgradeType] : undefined;
    if (pool && frame && isWarframe(frame) && frame.stats[pool.stat] === 0) return pool.hint;
    return unsupported(shard) ? NOT_IMPLEMENTED : undefined;
  };

  const select = (index: number) => {
    selectArchonShardSlot(index);
    // Un slot ocupado muestra lo suyo; uno vacío conserva el tipo que se estaba mirando.
    setPicked(shards[index] ? null : kind);
  };
  const equip = (effectId: string) => {
    setShard(selected, { uniqueName: kind.uniqueName, isTauforged: kind.isTauforged, effectId });
    selectArchonShardSlot(Math.min(selected, shards.length));
    setPicked(null);
    setMessage("Shard equipado");
  };
  const remove = (index: number) => {
    if (!shards[index]) return;
    setPicked(kind);
    setShard(index, null);
    setMessage("Shard quitado");
  };

  return (
    <div className="wf-shardview">
      {frame?.image && <img className="wf-shardview__body" src={frame.image} alt="" />}

      <div className="wf-hextabs">
        <UnavailableHint hint={NOT_IMPLEMENTED}><button type="button" disabled><span>Helminth</span></button></UnavailableHint>
        <button type="button" aria-current="page"><span>Archon Shards</span></button>
      </div>

      <div className="wf-shardpick" role="group" aria-label="Tipo de shard">
        {[false, true].flatMap((isTauforged) =>
          Object.entries(catalog).map(([uniqueName, { name, image_name }]) => {
            const label = `${isTauforged ? "Tauforged " : ""}${name}`;
            return (
              <CustomPopover key={label} popover={<HintText>{label}</HintText>} placement="bottom">
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={kind.uniqueName === uniqueName && kind.isTauforged === isTauforged}
                  onClick={() => setPicked({ uniqueName, isTauforged })}
                >
                  <img src={archonShardImageUrl(image_name, isTauforged)} alt="" />
                </button>
              </CustomPopover>
            );
          }),
        )}
      </div>

      <div role="group" aria-label="Slots">
        {SOCKETS.map((index) => {
          const shard = shards[index];
          const shardEntry = shard && catalog[shard.uniqueName];
          const effect = shardEntry?.stats.find(({ id }) => id === shard.effectId);
          const label = effect && resolveStatLabel(effect.label, effect.value, shard.isTauforged);
          const hint = shard && effect ? missing(shard) : undefined;
          return (
            <button
              key={index}
              type="button"
              className="wf-socket"
              data-empty={!shard || undefined}
              data-unsupported={hint ? true : undefined}
              aria-description={hint}
              aria-pressed={index === selected}
              aria-label={`Slot ${index + 1}: ${label ? `${label}. Clic derecho o Supr: quitar` : "vacío"}`}
              onClick={() => select(index)}
              onContextMenu={(event: MouseEvent) => {
                event.preventDefault();
                remove(index);
              }}
              onKeyDown={(event: KeyboardEvent) => (event.key === "Delete" || event.key === "Backspace") && remove(index)}
            >
              <SocketFrame />
              {shardEntry && <img src={archonShardImageUrl(shardEntry.image_name, shard.isTauforged)} alt="" />}
              <span>{label ?? "Empty"}</span>
            </button>
          );
        })}
      </div>

      <section className="wf-effects" aria-label="Efectos">
        <h2>{kind.isTauforged && "Tauforged "}{entry.name}</h2>
        {entry.stats.map(({ id, label, value }) => {
          const hint = missing({ uniqueName: kind.uniqueName, isTauforged: kind.isTauforged, effectId: id });
          const isOn = current?.effectId === id && current.isTauforged === kind.isTauforged;
          const button = (
            <button
              key={id}
              type="button"
              data-unsupported={hint ? true : undefined}
              aria-description={hint}
              aria-pressed={isOn}
              onClick={() => equip(id)}
            >
              {resolveStatLabel(label, value, kind.isTauforged)}
            </button>
          );
          return hint
            ? <CustomPopover key={id} popover={<HintText>{hint}</HintText>} placement="right">{button}</CustomPopover>
            : button;
        })}
      </section>

      <div className="wf-shardview__stats">
        {frame && isWarframe(frame) && <AbilityBar warframe={frame} resolve={abilityValues} />}
        {entity && <StatTable stats={toArsenalEntries(entity.stats)} />}
      </div>
      <p className="wf-shardview__say" role="status">{message}</p>
    </div>
  );
}
