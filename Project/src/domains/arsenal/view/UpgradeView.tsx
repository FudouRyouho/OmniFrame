import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { ArsenalProvider, useArsenal } from "../context/ArsenalContext";
import { StatPanel } from "@shared/components/items/specs/StatPanel";
import { toStatEntries } from "@lib/format/stat-entry";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useItems } from "@shared/hooks/data/use-items";
import type { BaseItem, Mod, Arcane } from "@shared/types";
import { bearerAt, type LoadoutSlot } from "@shared/types/scene-compose";
import { acceptsArcane, acceptsMod, fitsModSlot, onePerName } from "@shared/compat/mod-compat";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { mountSupport, type EffectSupport, type Mountable } from "@providers/Ensemble/mount-support";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { UPGRADE_SLOTS, type UpgradeSlot } from "./upgrade-slots";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "../slot-channel";

/**
 * UpgradeView — Vista de Modding del Arsenal (UI MÍNIMA FUNCIONAL).
 *
 * Decisión 2026-06-12 (function-first): se reemplazó la réplica 1:1 de la pantalla
 * de modding de Warframe (grid 2×4 + ModSlot SVG + cards canvas de OmniView) por una
 * superficie plana — botones de slot + lista buscable — para validar el loop funcional
 * equip → engine → stat sin pelear con el visual frágil. El 1:1 vive en OQ-DATA-10
 * (UI/UX), diferido. No anclar contratos a esta UI (ver feedback-ui-no-es-biblia-derivar-de-d2).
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

  // unique_name → nombre (mods + arcanos), para mostrar qué hay equipado en cada slot.
  const nameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of mods) m.set(x.unique_name, x.name);
    for (const x of arcanes) m.set(x.unique_name, x.name);
    return m;
  }, [mods, arcanes]);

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

  return (
    <div className="h-full w-full flex flex-col p-6 gap-4 overflow-hidden bg-black/40">
      <header className="border-b border-ui-primary/20 pb-3">
        <h1 className="text-xl font-bold uppercase tracking-[0.2em] text-ui-primary">
          {category} — Upgrade
        </h1>
        <p className="text-[11px] text-ui-primary/40">
          Canal: {channel} · UI mínima funcional (1:1 diferido — OQ-DATA-10)
        </p>
      </header>

      <main className="flex-1 flex gap-6 min-h-0">
        {/* Stats resueltos por el motor */}
        <aside className="w-[280px] shrink-0 overflow-y-auto pr-3 border-r border-ui-primary/10 custom-scrollbar">
          <StatPanel stats={simStats} title="Attributes" />
        </aside>

        {/* Slots como botones planos */}
        <section className="w-[280px] shrink-0 overflow-y-auto custom-scrollbar">
          <h2 className="text-[11px] uppercase tracking-[0.2em] text-ui-primary/60 mb-2">Slots</h2>
          <div className="flex flex-col gap-1">
            {slotDefs.map((slot) => {
              const { uid, label } = slot;
              if (slot.kind === "unavailable") {
                return (
                  <UnavailableHint key={uid} hint={NOT_IMPLEMENTED}>
                    <div aria-disabled className="flex gap-2 px-3 py-2 border border-ui-primary/20 text-sm opacity-30 cursor-not-allowed">
                      <span className="text-[11px] uppercase w-16 shrink-0">{label}</span>
                    </div>
                  </UnavailableHint>
                );
              }
              const equipped = equippedIn(slot);
              const isActive = activeSlot === uid;
              return (
                <div
                  key={uid}
                  className={`flex items-center justify-between gap-2 px-3 py-2 border text-sm cursor-pointer transition-colors ${
                    isActive
                      ? "border-ui-accent bg-ui-accent/10"
                      : "border-ui-primary/20 hover:border-ui-primary/40"
                  }`}
                  onClick={() => setActiveSlot(uid)}
                >
                  <span className="text-ui-primary/50 text-[11px] uppercase w-16 shrink-0">
                    {label}
                  </span>
                  <span className="flex-1 truncate">
                    {equipped ? (
                      nameById.get(equipped) ?? equipped
                    ) : (
                      <span className="opacity-30">vacío</span>
                    )}
                  </span>
                  {equipped && (
                    <button
                      type="button"
                      className="text-ui-primary/40 hover:text-ui-accent px-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        clear(slot);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Picker: lista buscable plana (mods o arcanos según el slot activo) */}
        <section className="flex-1 flex flex-col min-h-0">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              !activeSlot
                ? "Seleccioná un slot primero"
                : activeIsArcane
                  ? "Buscar arcano…"
                  : "Buscar mod…"
            }
            disabled={!activeSlot}
            className="mb-2 px-3 py-2 bg-black/40 border border-ui-primary/20 text-sm outline-none focus:border-ui-accent disabled:opacity-30"
          />
          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col gap-px">
            {isLoading && <p className="text-ui-primary/40 text-sm p-2">Cargando…</p>}
            {!isLoading &&
              filtered.map(({ item, support }) => {
                const isRepeated = equippedElsewhere.has(item.unique_name);
                const isDisabled = support === "none" || isRepeated;
                const hint =
                  support === "none" ? NOT_IMPLEMENTED
                    : isRepeated ? EQUIPPED_HINT
                      : support === "conditional" ? CONDITIONAL_HINT
                        : undefined;
                return (
                  <UnavailableHint key={item.unique_name} hint={hint}>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => equip(item)}
                      className="w-full text-left px-3 py-1.5 text-sm border-l-2 border-transparent hover:border-ui-accent hover:bg-white/5 disabled:opacity-30 disabled:pointer-events-none"
                    >
                      {item.name}
                      {support === "conditional" && <span className="ml-2 text-[10px] uppercase text-ui-primary/40">condicional</span>}
                    </button>
                  </UnavailableHint>
                );
              })}
          </div>
        </section>
      </main>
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
