import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { ArsenalProvider, useArsenal } from "../context/ArsenalContext";
import { StatPanel } from "@shared/components/items/specs/StatPanel";
import { toStatEntries } from "@lib/format/stat-entry";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useItems } from "@shared/hooks/data/use-items";
import type { BaseItem, Mod, Arcane, Warframe } from "@shared/types";
import ArcaneCard from "@shared/components/items/cards/ArcaneCard";
import ModCard from "@shared/components/items/cards/ModCard";
import ModSlot from "@shared/components/slots/ModSlot";
import { bearerAt, type LoadoutSlot } from "@shared/types/scene-compose";
import { acceptsArcane, acceptsMod, fitsModSlot, onePerName } from "@shared/compat/mod-compat";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { mountSupport, type EffectSupport, type Mountable } from "@providers/Ensemble/mount-support";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { UPGRADE_SLOTS, type UpgradeSlot } from "./upgrade-slots";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "../slot-channel";

/**
 * UpgradeView — la pantalla de mods del arsenal, con el reparto de la del juego
 * (`references/visual/screenshots/arsenal-upgrade.png`): stats a la izquierda, slots al centro,
 * arcanos a la derecha y los mods disponibles abajo.
 *
 * Clic en un slot lo selecciona; clic en un mod lo monta ahí.
 *
 * Conexiones: las stats llegan por la Capa D (`useViewModel`); lo montado en cada slot se lee y se
 * escribe en la build (`useEnsemble`), que es lo que esta pantalla edita.
 */

const CONDITIONAL_HINT = "Condicional: su bono no se suma en el arsenal";
const EQUIPPED_HINT = "Ya está equipado";

/** Lo que se monta al elegir `item`, siempre a rango máximo. */
const toMountable = (slot: LoadoutSlot, item: BaseItem): Extract<Mountable, { kind: "mod" | "arcane" }> =>
  item.domain === "arcane" && slot !== "companion"
    ? { kind: "arcane", slot, uniqueName: item.unique_name, rank: (item as Arcane).max_rank ?? 0 }
    : { kind: "mod", slot, uniqueName: item.unique_name, level: (item as Mod).stats?.rank ?? 0 };

const UpgradeContent = () => {
  const { category } = useParams<{ category: string }>();
  const { activeSlot, setActiveSlot } = useArsenal();
  const { setMod, setArcane } = useEnsembleActions();
  const scene = useEnsemble();

  // Las stats que resolvió el motor para la build actual.
  const { entities } = useViewModel();

  // Catálogos (isla DataRegistry — mismo origen que los overrides del motor; el unique_name
  // debe coincidir para que el modifier resuelva). Mods y arcanos son canales distintos.
  const { data: mods, isLoading: modsLoading } = useItems("mod");
  const { data: arcanes, isLoading: arcanesLoading } = useItems("arcane");
  const [search, setSearch] = useState("");

  // slot.id de la ruta (`primary_weapon`, …) → canal del ensemble (SSoT compartido).
  const channel = category ? SLOT_TO_ENSEMBLE_CHANNEL[category] : undefined;

  const activeEntity = channel
    ? entities.find((e) => e.channel === channel) ?? null
    : null;

  const slotDefs = channel ? UPGRADE_SLOTS[channel] : [];
  const activeDef = slotDefs.find(({ uid }) => uid === activeSlot);
  const activeIsArcane = activeDef?.kind === "arcane";
  const bearerItem = useEquippedItems()[channel ?? "warframe"];

  // StatViewModel[] → StatEntry[] vía el proyector único (lib/format). Mata el mapeo inline.
  const simStats = activeEntity ? toStatEntries(activeEntity.stats) : [];

  const itemById = useMemo(
    () => new Map([...mods, ...arcanes].map((item) => [item.unique_name, item])),
    [mods, arcanes],
  );

  // Lo que acepta el slot activo, con lo que el motor puede computar primero.
  const offers = useMemo(() => {
    if (!channel || !bearerItem || !activeDef) return [];
    const supportOf = (item: BaseItem): EffectSupport => mountSupport(bearerItem.unique_name, toMountable(channel, item));
    const accepted =
      activeDef.kind === "arcane"
        ? (arcanes as Arcane[]).filter((arcane) => acceptsArcane(channel, bearerItem, arcane))
        : activeDef.kind === "mod"
          ? (mods as Mod[]).filter((mod) => acceptsMod(channel, bearerItem, mod) && fitsModSlot(activeDef.accepts, mod))
          : [];
    return onePerName<BaseItem>(accepted, (item) => supportOf(item) !== "none")
      .map((item) => ({ item, support: supportOf(item) }))
      .sort((a, b) =>
        Number(a.support === "none") - Number(b.support === "none") || a.item.name.localeCompare(b.item.name));
  }, [channel, bearerItem, activeDef, arcanes, mods]);

  const query = search.trim().toLowerCase();
  const filtered = offers.filter(({ item }) => item.name.toLowerCase().includes(query));

  if (!channel) {
    return (
      <div className="h-full w-full flex items-center justify-center text-ui-primary/50 uppercase tracking-[0.2em] text-sm">
        Slot no reconocido: {category}
      </div>
    );
  }

  const bearer = bearerAt(scene, channel);
  if (!bearer) {
    return (
      <div className="h-full w-full flex items-center justify-center text-ui-primary/50 uppercase tracking-[0.2em] text-sm">
        No hay ningún ítem equipado en este slot
      </div>
    );
  }

  const isLoading = activeIsArcane ? arcanesLoading : modsLoading;

  const equip = (item: BaseItem) => {
    if (!activeDef) return;
    const mountable = toMountable(channel, item);
    if (mountable.kind === "arcane" && activeDef.kind === "arcane") {
      setArcane(mountable.slot, activeDef.index, { uniqueName: item.unique_name, rank: mountable.rank });
    } else if (mountable.kind === "mod" && activeDef.kind === "mod") {
      setMod(channel, activeDef.index, { uniqueName: item.unique_name, level: mountable.level });
    }
  };

  const clear = (slot: UpgradeSlot) => {
    if (slot.kind === "mod") setMod(channel, slot.index, null);
    if (slot.kind === "arcane" && channel !== "companion") setArcane(channel, slot.index, null);
  };

  const equippedIn = (slot: UpgradeSlot): string | undefined => {
    if (slot.kind === "mod") return bearer.mods?.[slot.index]?.uniqueName;
    if (slot.kind === "arcane") return bearer.arcanes?.[slot.index]?.uniqueName;
  };

  const equippedElsewhere = new Set(
    slotDefs.filter((slot) => slot.kind === activeDef?.kind && slot !== activeDef).map(equippedIn),
  );

  const renderSlot = (slot: UpgradeSlot) => {
    const { uid, label } = slot;
    if (slot.kind === "unavailable") {
      return (
        <div key={uid} className="omni-upgrade__slot opacity-40">
          <UnavailableHint hint={NOT_IMPLEMENTED}><ModSlot label={label} /></UnavailableHint>
        </div>
      );
    }

    const equipped = equippedIn(slot);
    const item = equipped ? itemById.get(equipped) : undefined;
    const isActive = activeSlot === uid;
    const select = () => setActiveSlot(uid);
    const emblem = slot.kind === "mod" && slot.accepts !== "general" ? slot.accepts : undefined;
    const polarity = emblem === "aura" ? (bearerItem as Warframe | undefined)?.aura : undefined;

    return (
      <div key={uid} className="omni-upgrade__slot">
        {item?.domain === "mod" ? (
          <ModCard item={item as Mod} isSelected={isActive} onClick={select} />
        ) : item ? (
          <ArcaneCard item={item as Arcane} isSelected={isActive} onClick={select} />
        ) : (
          <button type="button" className="block w-full" aria-label={label} aria-pressed={isActive} onClick={select}>
            {slot.kind === "arcane" ? (
              <span className={`grid aspect-square place-content-center border text-xs ${isActive ? "border-ui-accent text-ui-accent" : "border-ui-primary/40 text-ui-primary/60"}`}>
                {label}
              </span>
            ) : (
              <ModSlot emblem={emblem} polarity={polarity} isSelected={isActive} />
            )}
          </button>
        )}
        {equipped && (
          <button
            type="button"
            className="absolute -left-1 -top-1 z-10 grid size-6 place-content-center border border-ui-primary/40 bg-ui-shade/80 text-sm text-ui-primary hover:border-ui-accent hover:text-ui-accent"
            aria-label={`Quitar ${item?.name ?? label}`}
            onClick={() => clear(slot)}
          >
            ×
          </button>
        )}
      </div>
    );
  };

  const renderOffer = ({ item, support }: (typeof offers)[number]) => {
    const isRepeated = equippedElsewhere.has(item.unique_name);
    const hint =
      support === "none" ? NOT_IMPLEMENTED
        : isRepeated ? EQUIPPED_HINT
          : support === "conditional" ? CONDITIONAL_HINT
            : undefined;
    const common = { isDisabled: support === "none" || isRepeated, hint, onClick: equip };
    return item.domain === "arcane" ? (
      <ArcaneCard key={item.unique_name} item={item as Arcane} {...common} />
    ) : (
      <ModCard key={item.unique_name} item={item as Mod} isNotImplemented={support === "none"} {...common} />
    );
  };

  const isGeneral = (slot: UpgradeSlot) => slot.kind === "mod" && slot.accepts === "general";
  const generalSlots = slotDefs.filter(isGeneral);
  const specialSlots = slotDefs.filter((slot) => slot.kind !== "arcane" && !isGeneral(slot));
  const arcaneSlots = slotDefs.filter((slot) => slot.kind === "arcane");
  // Un Exilus solo acompaña al arcano; con Aura o Stance forma la fila de arriba.
  const sideSlots = specialSlots.length === 1 ? specialSlots : [];
  const topSlots = specialSlots.length > 1 ? specialSlots : [];

  return (
    <div className="omni-upgrade flex h-full w-full flex-col gap-3 overflow-hidden bg-ui-shade/40 p-4">
      <h1 className="text-lg font-bold uppercase tracking-[0.2em] text-ui-primary">
        Upgrades / {bearerItem?.name}
      </h1>

      <main className="flex min-h-0 flex-1 gap-6">
        <aside className="w-[280px] shrink-0 overflow-y-auto pr-3 custom-scrollbar">
          <StatPanel stats={simStats} title="Attributes" />
        </aside>

        <section aria-label="Slots" className="flex min-w-0 flex-1 flex-col items-center gap-[1.4vh] overflow-auto p-3 custom-scrollbar">
          {topSlots.length > 0 && <div className="omni-upgrade__row">{topSlots.map(renderSlot)}</div>}
          <div className="omni-upgrade__row" data-count={generalSlots.length}>{generalSlots.map(renderSlot)}</div>
        </section>

        {arcaneSlots.length > 0 && (
          <section aria-label="Arcanes" className="flex shrink-0 flex-col items-center gap-4 p-3">
            {arcaneSlots.map((slot) => <div key={slot.uid} className="[--card:7rem]">{renderSlot(slot)}</div>)}
            {sideSlots.map(renderSlot)}
          </section>
        )}
      </main>

      <section aria-label="Disponibles" className="shrink-0">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={!activeDef ? "Seleccioná un slot primero" : activeIsArcane ? "Buscar arcano…" : "Buscar mod…"}
          disabled={!activeDef}
          className="w-[280px] border-b border-ui-primary/40 bg-ui-shade/40 px-3 py-1.5 text-sm outline-none focus:border-ui-accent disabled:opacity-40"
        />
        <div
          className="omni-upgrade__mods h-[31vh] custom-scrollbar"
          data-arcanes={activeIsArcane || undefined}
          onWheel={(e) => { e.currentTarget.scrollLeft += e.deltaY; }}
        >
          {isLoading ? <p className="text-sm text-ui-primary/40">Cargando…</p> : filtered.map(renderOffer)}
        </div>
      </section>
    </div>
  );
};

export default function UpgradeView() {
  return (
    <ArsenalProvider>
      <UpgradeContent />
    </ArsenalProvider>
  );
}
