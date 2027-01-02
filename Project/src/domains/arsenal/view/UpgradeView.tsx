import { useCallback, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { ModIntent } from "@shared/types/scene";
import { isRivenMod } from "@shared/riven/riven-mount";
import { isWarframe, type Arcane, type BaseItem, type Mod } from "@shared/types";
import { bearerAt, writeLoadoutBearer, type LoadoutBearers, type LoadoutSlot } from "@shared/types/scene-compose";
import { acceptsArcane, acceptsMod, onePerName } from "@shared/compat/mod-compat";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import { useItems } from "@shared/hooks/data/use-items";
import ArcaneCard from "@shared/components/items/cards/ArcaneCard";
import ModCard from "@shared/components/items/cards/ModCard";
import StatTable from "@shared/components/items/specs/StatTable";
import SearchField from "@shared/components/controls/SearchField";
import Select from "@shared/components/controls/Select";
import FilterGroup from "@shared/components/filters/FilterGroup";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { toArsenalEntries } from "@lib/format/stat-entry";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useAbilityValues } from "@providers/Ensemble/use-ability-values";
import { resolveScene } from "@providers/Ensemble/view-model-source";
import { missingEffects, mountSupport } from "@providers/Ensemble/mount-support";
import AbilityBar from "@shared/components/items/specs/AbilityBar";
import SlotPlace from "./SlotPlace";
import { Capacity, ConfigTabs, RankBonuses } from "./UpgradeFrame";
import type { ItemOrder } from "@lib/item-orders";
import { ALL, arrangeOffers, filtersFor, OFFER_ORDERS, type Offer, type OfferKind } from "./upgrade-offers";
import { useCardDrag } from "./use-card-drag";
import { listKey, useRivenOffers } from "./use-riven-offers";
import { fitsSlot, slotFor, UPGRADE_SLOTS, type UpgradeSlot } from "./upgrade-slots";

/** La zona de la lista, donde se suelta un mod para quitarlo. */
const OFFERS_ZONE = "offers";
const CONDITIONAL_HINT = "Condicional: su bono no se suma en el arsenal";

type Mount = ModIntent | { uniqueName: string; rank: number };

/** Lo que se guarda al montar un ítem de la lista: siempre a rango máximo. */
const maxed = (item: Mod | Arcane): Mount =>
  item.domain === "arcane"
    ? { uniqueName: item.unique_name, rank: (item as Arcane).max_rank ?? 0 }
    : { uniqueName: item.unique_name, level: (item as Mod).stats?.rank ?? 0 };

interface UpgradeBoardProps {
  channel: LoadoutSlot;
  bearer: LoadoutBearers[LoadoutSlot];
}

/**
 * La pantalla de mods, con el reparto de la del juego (`references/visual/screenshots/arsenal-upgrade.png`).
 *
 * Un clic en la lista monta en el slot elegido o en el primero libre; también se arrastra. Clic derecho o
 * Suprimir quitan. Las stats son las que resolvió el motor, y al señalar un mod, las que resolvería con él.
 */
const UpgradeBoard = ({ channel, bearer }: UpgradeBoardProps) => {
  const scene = useEnsemble();
  const { setMod, setArcane } = useEnsembleActions();
  const { entities } = useViewModel();
  const abilityValues = useAbilityValues();
  const bearerItem = useEquippedItems()[channel];
  const { data: mods, isLoading: modsLoading } = useItems("mod");
  const { data: arcanes, isLoading: arcanesLoading } = useItems("arcane");

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // Cada lista recuerda su filtro y su orden.
  const [choices, setChoices] = useState<Record<OfferKind, { filter: string; order: ItemOrder }>>({
    mod: { filter: ALL, order: "Drain" },
    arcane: { filter: ALL, order: "Name" },
  });
  const [pointed, setPointed] = useState<Mod | Arcane | null>(null);
  const [message, setMessage] = useState("");

  const slots = UPGRADE_SLOTS[channel];
  const selected = slots.find(({ uid }) => uid === selectedUid);
  const showsArcanes = selected?.kind === "arcane";
  const listed: OfferKind = showsArcanes ? "arcane" : "mod";
  const { filter, order } = choices[listed];
  const choose = (change: Partial<{ filter: string; order: ItemOrder }>) =>
    setChoices((all) => ({ ...all, [listed]: { ...all[listed], ...change } }));

  const navigate = useNavigate();
  const writeRiven = useCallback((index: number, mod: ModIntent) => setMod(channel, index, mod), [setMod, channel]);
  const rivens = useRivenOffers(channel, bearerItem, bearer, mods as Mod[], writeRiven);
  /** What an entry of the list mounts. */
  const mountOf = (item: Mod | Arcane): Mount => rivens.mounts.get(item.unique_name) ?? maxed(item);

  const itemById = useMemo(
    () => new Map<string, BaseItem>([...mods, ...arcanes, ...rivens.offers.map(({ item }) => item)].map((item) => [item.unique_name, item])),
    [mods, arcanes, rivens.offers],
  );

  const mountedIn = (slot: UpgradeSlot): Mount | undefined => {
    if (slot.kind === "mod") return bearer.mods?.[slot.index];
    if (slot.kind === "arcane") return bearer.arcanes?.[slot.index];
  };
  // A mounted Riven that was deleted keeps its values in the build, and shows as the empty card.
  const itemIn = (slot: UpgradeSlot) => {
    const key = listKey(mountedIn(slot));
    return itemById.get(key ?? "") ?? (key?.startsWith("riven:") ? itemById.get("riven:new") : undefined);
  };

  const write = (slot: UpgradeSlot, mount: Mount | null) => {
    if (slot.kind === "mod") {
      setMod(channel, slot.index, mount as ModIntent | null);
    }
    if (slot.kind === "arcane" && channel !== "companion") {
      setArcane(channel, slot.index, mount as { uniqueName: string; rank: number } | null);
    }
  };

  // Todo lo que acepta el ítem, con lo que el motor puede computar de cada uno.
  const catalog = useMemo((): Offer[] => {
    if (!bearerItem) return [];
    const offersOf = (items: (Mod | Arcane)[], supportOf: (item: Mod | Arcane) => Offer["support"]) =>
      onePerName(items.filter((item) => !isRivenMod(item.unique_name)), (item) => supportOf(item) !== "none").map((item) => ({ item, support: supportOf(item) }));

    if (showsArcanes) {
      if (channel === "companion") return [];
      return offersOf(
        (arcanes as Arcane[]).filter((arcane) => acceptsArcane(channel, bearerItem, arcane)),
        (item) => mountSupport(bearerItem.unique_name, { kind: "arcane", slot: channel, uniqueName: item.unique_name, rank: (item as Arcane).max_rank ?? 0 }),
      );
    }
    const asMount = (item: Mod | Arcane) =>
      ({ kind: "mod", slot: channel, uniqueName: item.unique_name, level: (item as Mod).stats?.rank ?? 0 }) as const;
    return offersOf(
      (mods as Mod[]).filter((mod) => acceptsMod(channel, bearerItem, mod)),
      (item) => mountSupport(bearerItem.unique_name, asMount(item)),
    ).map((offer) => offer.support === "none"
      ? offer
      : { ...offer, missing: missingEffects(bearerItem.unique_name, asMount(offer.item)) });
  }, [channel, bearerItem, showsArcanes, arcanes, mods]);

  const mounted = new Set(slots.map((slot) => listKey(mountedIn(slot))));
  const offers = [...catalog, ...(showsArcanes ? [] : rivens.offers)].filter(({ item }) =>
    !mounted.has(item.unique_name) && (selected ? fitsSlot(selected, item) : slots.some((slot) => fitsSlot(slot, item))));
  const filters = filtersFor(listed, offers);
  // Al cambiar de slot, el filtro elegido puede no aplicar: ahí se ve todo.
  const activeFilter = filters.some(({ key }) => key === filter) ? filter : ALL;
  const shown = arrangeOffers(offers, { query, filter: activeFilter, order });

  const targetFor = (item: BaseItem) => slotFor(slots, item, selected, (slot) => !mountedIn(slot));

  const statsOf = (source: typeof entities) =>
    toArsenalEntries(source.find((entity) => entity.channel === channel)?.stats ?? []);
  const preview = useMemo(() => {
    const target = pointed && slotFor(slots, pointed, selected, (slot) => slot.kind === "mod"
      ? !bearer.mods?.[slot.index]
      : slot.kind === "arcane" && !bearer.arcanes?.[slot.index]);
    if (!pointed || !target) return undefined;
    const key = target.kind === "mod" ? "mods" : "arcanes";
    const kept = key === "mods" && rivens.mounts.has(pointed.unique_name)
      ? Object.fromEntries(Object.entries(bearer.mods ?? {}).filter(([, mod]) => !isRivenMod(mod.uniqueName)))
      : bearer[key];
    const next = { ...bearer, [key]: { ...kept, [target.index]: mountOf(pointed) } };
    return resolveScene(writeLoadoutBearer(scene, channel, next)).entities;
  }, [pointed, selected, slots, bearer, scene, channel, rivens.mounts]);

  const mount = (item: Mod | Arcane, slot = targetFor(item)) => {
    if (!slot) return setMessage("No hay un slot libre. Elegí uno para reemplazarlo.");
    // A weapon takes one Riven: mounting one from the list removes the other. Moving a slot never adds one.
    if (rivens.mounts.has(item.unique_name)) {
      for (const other of slots) {
        const held = mountedIn(other);
        if (other !== slot && other.kind === "mod" && held && isRivenMod(held.uniqueName)) write(other, null);
      }
    }
    write(slot, mountOf(item));
    setPointed(null);
    setMessage(`${item.name} equipado`);
  };

  const clear = (slot: UpgradeSlot) => {
    setMessage(`${itemIn(slot)?.name ?? slot.label} quitado`);
    write(slot, null);
  };

  /** Si el otro slot está ocupado se intercambian, siempre que el de origen acepte lo que recibe. */
  const move = (from: UpgradeSlot, to: UpgradeSlot) => {
    const moving = mountedIn(from);
    const replaced = itemIn(to);
    if (from === to || !moving) return;
    const swapped = replaced && fitsSlot(from, replaced) ? mountedIn(to) : undefined;
    write(from, swapped ?? null);
    write(to, moving);
  };

  const { dragged, zone, start: startDrag } = useCardDrag<{ item: BaseItem; from?: UpgradeSlot }>(({ item, from }, target) => {
    const slot = slots.find(({ uid }) => uid === target);
    if (!slot) {
      if (from) clear(from);
    } else if (!fitsSlot(slot, item)) {
      setMessage(`${item.name} no entra en ese slot`);
    } else if (from) {
      move(from, slot);
    } else {
      mount(item as Mod | Arcane, slot);
    }
  });
  const dropStateOf = (slot: UpgradeSlot) => {
    if (!dragged) return undefined;
    if (!fitsSlot(slot, dragged.item)) return "no";
    return zone === slot.uid ? "over" : "yes";
  };

  const editRivenIn = (slot: UpgradeSlot) => {
    const held = slot.kind === "mod" ? bearer.mods?.[slot.index] : undefined;
    const path = held && isRivenMod(held.uniqueName) ? rivens.editPath(held) : undefined;
    if (!path || slot.kind !== "mod") return undefined;
    return () => navigate(path, { state: { mount: { channel, index: slot.index } } });
  };

  const renderSlot = (slot: UpgradeSlot) => {
    const item = itemIn(slot);
    const isAura = slot.kind === "mod" && slot.accepts === "aura";
    // The only slot that holds something the engine does not compute, so the mounted card says so.
    const isNotImplemented = !!item && !!bearerItem && slot.kind === "mod" && slot.accepts === "stance"
      && mountSupport(bearerItem.unique_name, { kind: "mod", slot: channel, uniqueName: item.unique_name, level: (item as Mod).stats?.rank ?? 0 }) === "none";
    return (
      <SlotPlace
        isNotImplemented={isNotImplemented}
        key={slot.uid}
        slot={slot}
        item={item}
        polarity={isAura && bearerItem && isWarframe(bearerItem) ? bearerItem.aura : undefined}
        isSelected={slot === selected}
        drop={dropStateOf(slot)}
        onSelect={() => setSelectedUid(slot === selected ? null : slot.uid)}
        onClear={() => clear(slot)}
        onEditRiven={editRivenIn(slot)}
        onPointerDown={(event) => item && startDrag(event, { item, from: slot })}
      />
    );
  };

  const renderOffer = ({ item, support, missing }: Offer) => {
    const isUnsupported = support === "none";
    const partial = missing?.length ? `Parcial: no computa ${missing.join("; ")}` : undefined;
    const caveats = [partial, support === "conditional" ? CONDITIONAL_HINT : undefined].filter(Boolean).join(". ");
    // A stance with no data still decides the weapon's move set: it is marked, and it can be equipped.
    const isBlocked = isUnsupported && (item as Mod).type !== "Stance Mod";
    const common = {
      isDisabled: isBlocked,
      hint: isUnsupported ? NOT_IMPLEMENTED : caveats || undefined,
      onClick: () => mount(item),
    };
    const point = isUnsupported ? undefined : () => setPointed(item);
    const unpoint = () => setPointed(null);
    return (
      <div
        key={item.unique_name}
        onMouseEnter={point}
        onMouseLeave={unpoint}
        onFocus={point}
        onBlur={unpoint}
        onPointerDown={isBlocked ? undefined : (event) => startDrag(event, { item })}
      >
        {item.domain === "arcane"
          ? <ArcaneCard item={item as Arcane} {...common} />
          : <ModCard item={item as Mod} isNotImplemented={isUnsupported} isPartial={!!partial} {...common} />}
      </div>
    );
  };

  const isGeneral = (slot: UpgradeSlot) => slot.kind === "mod" && slot.accepts === "general";
  const generalSlots = slots.filter(isGeneral);
  const specialSlots = slots.filter((slot) => slot.kind !== "arcane" && !isGeneral(slot));
  const arcaneSlots = slots.filter((slot) => slot.kind === "arcane");
  // Un Exilus solo acompaña al arcano; con Aura o Stance forma la fila de arriba.
  const [topSlots, sideSlots] = specialSlots.length > 1 ? [specialSlots, []] : [[], specialSlots];

  return (
    <div className="wf-upgrade">
      <div className="wf-upgrade__board">
        <aside className="wf-upgrade__side">
          <Capacity />
          <StatTable stats={statsOf(entities)} preview={preview && statsOf(preview)} onSearch={(words) => setQuery(words === query ? "" : words)} />
          <RankBonuses />
          {bearerItem && isWarframe(bearerItem) && <AbilityBar warframe={bearerItem} resolve={abilityValues} />}
        </aside>
        <div className="wf-upgrade__center">
          <ConfigTabs />
          <div className="wf-upgrade__slots">
            <section aria-label="Slots">
              {topSlots.length > 0 && <div className="wf-slots">{topSlots.map(renderSlot)}</div>}
              <div className="wf-slots" data-count={generalSlots.length}>{generalSlots.map(renderSlot)}</div>
            </section>
            {arcaneSlots.length > 0 && (
              <section aria-label="Arcanes">{[...arcaneSlots, ...sideSlots].map(renderSlot)}</section>
            )}
          </div>
          <p className="wf-upgrade__message" role="status">{message}</p>
        </div>
      </div>

      <div className="wf-upgrade__bar">
        <SearchField label="Buscar" value={query} onChange={setQuery} />
        {filters.length > 1
          ? <FilterGroup label="Filtros" categories={filters} selected={activeFilter} onSelect={(key) => choose({ filter: key })} />
          : <span />}
        <Select label="Orden" value={order} options={OFFER_ORDERS[listed]} onChange={(next) => choose({ order: next })} />
      </div>
      <section
        className="wf-offers"
        aria-label="Disponibles"
        data-arcanes={showsArcanes || undefined}
        onWheel={(event) => { event.currentTarget.scrollLeft += event.deltaY; }}
        data-zone={OFFERS_ZONE}
        data-drop={dragged?.from && zone === OFFERS_ZONE ? "over" : undefined}
      >
        {(showsArcanes ? arcanesLoading : modsLoading) ? <p>Cargando…</p>
          : shown.length > 0 ? shown.map(renderOffer)
            : <p>Nada coincide con este slot, filtro y búsqueda.</p>}
      </section>
    </div>
  );
};

const UpgradeView = () => {
  const { category } = useParams<{ category: string }>();
  const scene = useEnsemble();
  const channel = category ? SLOT_TO_ENSEMBLE_CHANNEL[category] : undefined;
  const bearer = channel && bearerAt(scene, channel);

  if (!channel || !bearer) {
    return (
      <p className="grid h-full place-content-center text-xl">
        {channel ? "No hay ningún ítem equipado en este slot" : `Slot no reconocido: ${category}`}
      </p>
    );
  }
  return <UpgradeBoard key={channel} channel={channel} bearer={bearer} />;
};

export default UpgradeView;
