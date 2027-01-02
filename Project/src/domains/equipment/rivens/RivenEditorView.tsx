import { useMemo, useState, type CSSProperties } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { EnsembleStore } from "@core/intention/ensemble-store";
import { bearerAt, writeLoadoutBearer, type LoadoutSlot } from "@shared/types/scene-compose";
import type { RivenClass, SavedRiven } from "@shared/types/riven";
import type { Weapon } from "@shared/types";
import { ModCardFace } from "@shared/components/items/cards/ModCard";
import StatTable from "@shared/components/items/specs/StatTable";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { toArsenalEntries } from "@lib/format/stat-entry";
import { atRank, fromRank, RIVEN_TRAITS, rivenRolls, traitFits, traitRange, traitRule } from "@lib/riven";
import { deleteRiven, loadRivens, saveRiven } from "@lib/riven-storage";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { rivenMount } from "@shared/riven/riven-mount";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { resolveScene } from "@providers/Ensemble/view-model-source";
import { rivenCard } from "@shared/riven/riven-card";
import { draftLines, draftProblem, draftRiven, emptyLine, emptyRiven, fieldText, withRiven, type DraftLine } from "./riven-draft";
import { RIVEN_MODS, type RivenFamily } from "@shared/riven/riven-weapons";
import { useRivenCatalog } from "./use-riven-catalog";

const POLARITIES = ["madurai", "vazarin", "naramon"];
const REMOVE_ICON = { "--i": "url(/assets/ui/CheckmarkFail.png)" } as CSSProperties;

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** The weapon's stats without and with the Riven: in the build that holds it, or alone. */
function useRivenStats(entry: RivenFamily, riven: SavedRiven) {
  const scene = useEnsemble();
  const equipped = useEquippedItems()[entry.channel] as Weapon | null | undefined;
  const isFromBuild = equipped?.variant_family === entry.family;

  return useMemo(() => {
    let source = scene;
    if (!isFromBuild) {
      const store = new EnsembleStore();
      store.setItem(entry.channel, entry.weapon.unique_name);
      source = store.getState();
    }
    const bearer = bearerAt(source, entry.channel);
    if (!bearer) return null;
    const mods = withRiven(bearer.mods ?? {}, {
      uniqueName: RIVEN_MODS[entry.rivenClass],
      level: riven.rank,
      rolls: rivenRolls(riven, entry.rivenClass),
      polarity: riven.polarity,
    });
    const statsWith = (next: typeof mods.with) => toArsenalEntries(
      resolveScene(writeLoadoutBearer(source, entry.channel, { ...bearer, mods: next })).entities
        .find((entity) => entity.channel === entry.channel)?.stats ?? [],
    );
    const weaponName = isFromBuild ? equipped!.name : entry.weapon.name;
    return {
      basis: isFromBuild ? `${weaponName} build: without the Riven, then with it` : `Base ${weaponName}: without the Riven, then with it`,
      without: statsWith(mods.without),
      with: statsWith(mods.with),
    };
  }, [scene, isFromBuild, equipped, entry, riven]);
}

interface LineRowProps {
  line: DraftLine;
  index: number;
  riven: SavedRiven;
  rivenClass: RivenClass;
  isBow: boolean;
  onChange: (line: DraftLine) => void;
}

const LineRow = ({ line, index, riven, rivenClass, isBow, onChange }: LineRowProps) => {
  const rule = line.trait ? traitRule(line.trait) : null;
  const current = riven.traits.find((trait) => trait.trait === line.trait);
  const range = current && traitRange(riven, current, rivenClass, isBow);
  const name = line.curse ? "Negative stat" : `Positive stat ${index + 1}`;
  const unit = rule?.unit ? "" : "%";

  // A trait is picked once, only one can be spliced, and some never roll as negative (or as positive).
  const splicedElsewhere = riven.traits.some((trait) => trait.trait !== line.trait && traitRule(trait.trait).spliced);
  const options = RIVEN_TRAITS.filter((option) =>
    traitFits(option, rivenClass)
    && (option.id === line.trait || !riven.traits.some((trait) => trait.trait === option.id))
    && (line.curse ? option.only !== "positive" && !option.spliced : option.only !== "negative")
    && !(option.spliced && splicedElsewhere));
  const label = (id: string) => (rivenClass === "melee" && traitRule(id).meleeLabel) || traitRule(id).label;
  const asOption = ({ id }: { id: string }) => <option key={id} value={id}>{label(id)}</option>;

  const sign = rule ? ((line.curse ? -1 : 1) * (rule.inverted ? -1 : 1) > 0 ? "+" : "-") : line.curse ? "-" : "+";
  const text = fieldText(line, current?.value, riven.rank);
  const shownRange = range?.map((value) => oneDecimal(atRank(value, riven.rank)));
  const isOff = !!shownRange && text !== "" && (Number(text) < shownRange[0] || Number(text) > shownRange[1]);

  return (
    <div className={`wf-rivenline${line.curse ? " is-curse" : ""}${rule ? "" : " is-empty"}`}>
      <select
        aria-label={name}
        value={line.trait ?? ""}
        onChange={(event) => onChange(event.target.value
          ? { trait: event.target.value, value: null, curse: line.curse, preset: "min" }
          : emptyLine(line.curse))}
      >
        <option value="">No stat</option>
        {options.filter((option) => !option.spliced).map(asOption)}
        {options.some((option) => option.spliced) && <optgroup label="Spliced">{options.filter((option) => option.spliced).map(asOption)}</optgroup>}
      </select>
      <b>{sign}</b>
      <input
        type="number"
        min="0"
        step="0.1"
        aria-label={`${name} value`}
        disabled={!rule}
        value={text}
        onChange={(event) => {
          const typed = event.target.value;
          onChange({ ...line, preset: undefined, text: typed, value: typed === "" ? null : fromRank(Math.abs(Number(typed)), riven.rank) });
        }}
      />
      <span>{unit}</span>
      {(["min", "max"] as const).map((preset) => (
        <button
          key={preset}
          type="button"
          className="wf-button"
          disabled={!rule}
          aria-pressed={line.preset === preset}
          onClick={() => onChange({ ...line, preset, text: undefined })}
        >
          {preset}
        </button>
      ))}
      <button type="button" className="wf-remove" disabled={!rule} aria-label={`Clear ${name.toLowerCase()}`} onClick={() => onChange(emptyLine(line.curse))}>
        <i style={REMOVE_ICON} aria-hidden />
      </button>
      {shownRange ? (
        <p className={isOff ? "is-off" : undefined}>
          {isOff ? "Out of range" : "Range"} at rank {riven.rank}: {shownRange[0]}{unit} to {shownRange[1]}{unit}
          {(rule!.notComputed || !rule!.token) && <b>{NOT_IMPLEMENTED}</b>}
        </p>
      ) : <p>{line.curse ? "Negative stat, optional" : "Positive stat"}</p>}
    </div>
  );
};

const Editor = ({ entry, initial, card }: { entry: RivenFamily; initial: SavedRiven; card: Parameters<typeof rivenCard>[0] }) => {
  const navigate = useNavigate();
  const { setMod } = useEnsembleActions();
  // Opened from an empty card of a build: the first save links that slot to the Riven.
  const slot = (useLocation().state as { mount?: { channel: LoadoutSlot; index: number } } | null)?.mount;
  const [stored, setStored] = useState(initial);
  const [base, setBase] = useState(initial);
  const [lines, setLines] = useState(() => draftLines(initial));
  const [confirming, setConfirming] = useState(false);

  const riven = useMemo(() => draftRiven(base, lines, entry.rivenClass, entry.isBow), [base, lines, entry]);
  const stats = useRivenStats(entry, riven);
  const problem = draftProblem(base, lines, entry.rivenClass, entry.isBow);
  const isChanged = JSON.stringify(riven) !== JSON.stringify(stored);

  const save = () => {
    const saved = { ...riven, id: riven.id || `riven-${Date.now().toString(36)}` };
    saveRiven(saved);
    setStored(saved);
    setBase(saved);
    if (!initial.id && slot) setMod(slot.channel, slot.index, rivenMount(saved, entry.rivenClass));
    if (!initial.id) navigate(`/equipment/rivens/${saved.id}`, { replace: true });
  };

  return (
    <div className="wf-riveneditor">
      <aside className="wf-riveneditor__stats">
        {stats && (
          <>
            <p>{stats.basis}</p>
            <StatTable stats={stats.without} preview={stats.with} />
          </>
        )}
      </aside>
      <div className="wf-riveneditor__card">
        <ModCardFace mod={rivenCard(card, riven, entry.rivenClass)} isExpanded />
      </div>
      <section className="wf-rivenform" aria-label="Riven">
        <div className="wf-rivenform__meta">
          <label>
            Polarity
            <select value={base.polarity} onChange={(event) => setBase({ ...base, polarity: event.target.value })}>
              {POLARITIES.map((polarity) => <option key={polarity} value={polarity}>{polarity}</option>)}
            </select>
          </label>
          <label>
            Rank {base.rank}/8
            <input
              type="range"
              min="0"
              max="8"
              step="1"
              value={base.rank}
              onChange={(event) => {
                setBase({ ...base, rank: Number(event.target.value) });
                // The value stays; what the field shows changes with the rank.
                setLines(lines.map((line) => ({ ...line, text: undefined })));
              }}
            />
          </label>
        </div>
        {lines.map((line, index) => (
          <LineRow
            key={index}
            line={line}
            index={index}
            riven={riven}
            rivenClass={entry.rivenClass}
            isBow={entry.isBow}
            onChange={(next) => setLines(lines.map((current, i) => (i === index ? next : current)))}
          />
        ))}
        <p className="wf-rivenform__why" role="status">{problem}</p>
      </section>
      <div className="wf-riveneditor__actions">
        {stored.id && (
          <button
            type="button"
            className="wf-button"
            onBlur={() => setConfirming(false)}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              deleteRiven(stored.id);
              navigate("/equipment/rivens");
            }}
          >
            {confirming ? "Confirm delete" : "Delete"}
          </button>
        )}
        <button type="button" className="wf-button" disabled={!!problem || !isChanged} onClick={save}>Save</button>
      </div>
    </div>
  );
};

/** One Riven: its stats on the weapon, its card and the four lines typed from the game. */
const RivenEditorView = () => {
  const { id } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const { families, modById, isLoading } = useRivenCatalog();
  const [saved] = useState(() => loadRivens());

  if (isLoading) return <p className="p-6 text-2xl">Cargando…</p>;

  const initial = id === "new"
    ? emptyRiven(search.get("weapon") ?? "")
    : saved.find((riven) => riven.id === id) ?? loadRivens().find((riven) => riven.id === id);
  const entry = families.find((candidate) => candidate.family === initial?.weapon);
  const card = entry && modById.get(RIVEN_MODS[entry.rivenClass]);
  if (!initial || !entry || !card) return <p className="grid h-full place-content-center text-xl">Riven not found</p>;

  return <Editor key={id} entry={entry} initial={initial} card={card} />;
};

export default RivenEditorView;
