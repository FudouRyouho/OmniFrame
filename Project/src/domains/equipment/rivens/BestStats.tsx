import { useState } from "react";
import { traitRule } from "@lib/riven";
import { bestRivenStats, type BestRiven } from "@providers/Ensemble/riven-best-stats";
import type { RivenFamily } from "@shared/riven/riven-weapons";
import type { SavedRiven } from "@shared/types/riven";
import { useRivenSource } from "./use-riven-source";

interface BestStatsProps {
  entry: RivenFamily;
  onPick: (riven: SavedRiven) => void;
  /** Set once a result was loaded: brings back what the form had. */
  onUndo?: () => void;
}

/** The Rivens that would raise this build the most. */
const BestStats = ({ entry, onPick, onUndo }: BestStatsProps) => {
  const { scene, weapon, isFromBuild } = useRivenSource(entry);
  const [search, setSearch] = useState<ReturnType<typeof bestRivenStats> | null>(null);
  const [isBusy, setBusy] = useState(false);
  const isMelee = entry.rivenClass === "melee";
  const measure = isMelee ? "damage per hit at attack speed" : "sustained DPS";

  const run = () => {
    setBusy(true);
    // The search blocks for about a second: let the button say so first.
    setTimeout(() => {
      setSearch(bestRivenStats({ scene, channel: entry.channel, weapon: entry.family, rivenClass: entry.rivenClass, isBow: entry.isBow }));
      setBusy(false);
    }, 30);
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

  return (
    <section className="wf-rivenbest" aria-label="Best stats">
      <div>
        <button type="button" className="wf-button" disabled={isBusy} onClick={run}>{isBusy ? "Calculating…" : "Best stats"}</button>
        {onUndo && <button type="button" className="wf-button" onClick={onUndo}>Undo</button>}
      </div>
      {search && (
        <>
          <p>By {measure} at rank 8, on {isFromBuild ? `your ${weapon.name} build` : `a base ${weapon.name}`} without the Riven.</p>
          <p>
            Status damage over time is not counted.
            {weapon.compatibility_tags?.includes("BATTERY") && " Reload is computed wrong on battery weapons."}
          </p>
          {search.results.length === 0 && <p>No stat raises this build.</p>}
          <ol>
            {search.results.map((result) => {
              const { positives, negative } = describe(result);
              return (
                <li key={positives}>
                  <button type="button" onClick={() => onPick(result.riven)}>
                    <b>+{Math.round((result.output / search.baseline - 1) * 100)}%</b>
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
