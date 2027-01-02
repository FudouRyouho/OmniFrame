import { useEffect, useRef, useState } from "react";
import { traitRule } from "@lib/riven";
import {
  FIGHT_SECONDS, searchRivenStats, type BestRiven, type BestStatsResult, type Objective, type Score,
} from "@providers/Ensemble/riven-best-stats";
import type { RivenFamily } from "@shared/riven/riven-weapons";
import type { SavedRiven } from "@shared/types/riven";
import { useRivenSource } from "./use-riven-source";

interface BestStatsProps {
  entry: RivenFamily;
  onPick: (riven: SavedRiven) => void;
  /** Set once a result was loaded: brings back what the form had. */
  onUndo?: () => void;
}

const AVATARS = "/Lotus/Types/Enemies/";
const ENEMIES = [
  { name: "Heavy Gunner (Grineer)", uniqueName: `${AVATARS}Grineer/AIWeek/Avatars/HeavyFemaleGrineerAvatar` },
  { name: "Corpus Tech (Corpus)", uniqueName: `${AVATARS}Corpus/Spaceman/AIWeek/DeployableSpacemanAvatar` },
  { name: "Ancient Healer (Infested)", uniqueName: `${AVATARS}Infested/AiWeek/Ancients/HealingAncientAvatar` },
];
/** How long one slice of the search holds the screen, in ms. */
const SLICE = 50;

/** The Rivens that would do the most for this build. */
const BestStats = ({ entry, onPick, onUndo }: BestStatsProps) => {
  const { scene, weapon, isFromBuild } = useRivenSource(entry);
  const [kind, setKind] = useState<Objective["kind"]>("sustained");
  const [enemy, setEnemy] = useState(ENEMIES[0].uniqueName);
  const [level, setLevel] = useState("100");
  const [progress, setProgress] = useState<number | null>(null);
  // The result keeps what it was asked for: the controls may change after it.
  const [search, setSearch] = useState<(BestStatsResult & { asked: Objective }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const isMelee = entry.rivenClass === "melee";
  const isBusy = progress !== null;

  const run = () => {
    const asked: Objective = kind === "ttk" ? { kind, enemy, level: Math.max(1, Number(level) || 1) } : { kind };
    const steps = searchRivenStats({
      scene, channel: entry.channel, weapon: entry.family, rivenClass: entry.rivenClass, isBow: entry.isBow, objective: asked,
    });
    // Run in slices so the screen keeps answering and shows how far it got.
    const slice = () => {
      const until = performance.now() + SLICE;
      let step = steps.next();
      while (!step.done && performance.now() < until) step = steps.next();
      if (step.done) {
        setSearch({ ...step.value, asked });
        setProgress(null);
      } else {
        setProgress(step.value);
        timer.current = setTimeout(slice);
      }
    };
    setSearch(null);
    setProgress(0);
    timer.current = setTimeout(slice, 30);
  };

  const labelOf = (id: string) => (isMelee && traitRule(id).meleeLabel) || traitRule(id).label;
  // Sets that differ in one trait are written once: "Damage + Multishot + Heat / Cold".
  const positivesOf = ([first, ...others]: string[][]) => {
    const shared = first.filter((id) => others.every((set) => set.includes(id)));
    const sets = [first, ...others];
    const rest = sets.map((set) => set.filter((id) => !shared.includes(id)));
    const names = (ids: string[]) => ids.map(labelOf).join(" + ");
    if (!others.length) return names(first);
    if (rest.every((set) => set.length === 1)) return [...shared.map(labelOf), rest.flat().map(labelOf).join(" / ")].join(" + ");
    if (sets.length < 3) return sets.map(names).join(" or ");
    // Many sets: name the pool they come from instead of writing each one.
    const pool = [...new Set(rest.flat())];
    const limit = pool.filter((id) => traitRule(id).spliced).length > 1 ? " (1 spliced at most)" : "";
    return [...shared.map(labelOf), `${rest[0].length} of ${pool.map(labelOf).join(" / ")}${limit}`].join(" + ");
  };
  const describe = ({ riven, negatives, ties }: BestRiven) => {
    const positives = positivesOf(ties);
    const curse = riven.traits.find((line) => line.curse);
    // Every negative of the list gives the same result.
    const tied = negatives.length ? negatives : curse ? [curse.trait] : [];
    return { positives, negative: tied.length ? `Negative: ${tied.map(labelOf).join(", ")}` : "No negative" };
  };

  const dealt = (damage = 0) => `${Math.round(damage).toLocaleString("en-US")} damage in ${FIGHT_SECONDS} s`;
  const fightOf = ({ ttk, damage }: Score) => (ttk === undefined ? dealt(damage) : `${ttk.toFixed(1)} s`);
  const measureOf = (asked: Objective) => {
    if (asked.kind === "ttk") return `time to kill a level ${asked.level} ${ENEMIES.find((e) => e.uniqueName === asked.enemy)!.name}`;
    if (isMelee) return "damage per hit at attack speed";
    return `${asked.kind} DPS`;
  };

  return (
    <section className="wf-rivenbest" aria-label="Best stats">
      <div>
        <label>
          Maximize
          <select value={kind} disabled={isBusy} onChange={(event) => setKind(event.target.value as Objective["kind"])}>
            <option value="sustained">{isMelee ? "Damage per hit" : "Sustained DPS"}</option>
            {!isMelee && <option value="burst">Burst DPS</option>}
            <option value="ttk">Time to kill</option>
          </select>
        </label>
        {kind === "ttk" && (
          <>
            <label>
              Enemy
              <select value={enemy} disabled={isBusy} onChange={(event) => setEnemy(event.target.value)}>
                {ENEMIES.map((option) => <option key={option.uniqueName} value={option.uniqueName}>{option.name}</option>)}
              </select>
            </label>
            <label>
              Level
              <input type="number" min="1" value={level} disabled={isBusy} onChange={(event) => setLevel(event.target.value)} />
            </label>
          </>
        )}
        <button type="button" className="wf-button" disabled={isBusy} onClick={run}>
          {isBusy ? `Calculating… ${Math.round(progress * 100)}%` : "Best stats"}
        </button>
        {onUndo && <button type="button" className="wf-button" onClick={onUndo}>Undo</button>}
      </div>
      {search && (
        <>
          <p>By {measureOf(search.asked)} at rank 8, on {isFromBuild ? `your ${weapon.name} build` : `a base ${weapon.name}`} without the Riven.</p>
          {search.asked.kind === "ttk"
            ? <p>Without the Riven: {fightOf(search.baseline)}. Faction damage stats are left out.</p>
            : <p>Status damage over time is not counted.</p>}
          {search.asked.kind !== "burst" && weapon.compatibility_tags?.includes("BATTERY") && <p>Reload is computed wrong on battery weapons.</p>}
          {search.results.length === 0 && <p>No stat raises this build.</p>}
          <ol>
            {search.results.map((result) => {
              const { positives, negative } = describe(result);
              return (
                <li key={positives}>
                  <button type="button" onClick={() => onPick(result.riven)}>
                    <b>{search.asked.kind === "ttk" ? fightOf(result) : `+${Math.round((result.output / search.baseline.output - 1) * 100)}%`}</b>
                    <span>{positives}</span>
                    <small>{negative}</small>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
};

export default BestStats;
