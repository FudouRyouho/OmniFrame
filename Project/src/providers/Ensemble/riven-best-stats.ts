/**
 * Which stats would make a Riven do the most for a build (#294, #296). Every valid set of positive
 * lines is tried at its highest roll.
 *
 * Sustained and burst DPS are closed forms that leave out status damage over time; a melee has neither,
 * so both are its damage per hit at its attack speed. Against an enemy the clock runs with a few seeds
 * for every set and with many for the best ones, always the same seeds, so builds are compared on equal
 * luck.
 */
import { consume } from '@core/engine/output/consume';
import { computeCombatMetrics } from '@core/engine/output/combat-metrics';
import { CombatCalculator } from '@core/engine/simulate/combat/CombatCalculator';
import { RIVEN_TRAITS, rivenRolls, traitFits, traitRange, type RivenTraitRule } from '@lib/riven';
import { withRiven } from '@shared/riven/riven-mount';
import { RIVEN_MODS } from '@shared/riven/riven-weapons';
import type { RivenClass, RivenTrait, SavedRiven } from '@shared/types/riven';
import type { Scene } from '@shared/types/scene';
import { bearerAt, writeLoadoutBearer, type LoadoutWeaponSlot } from '@shared/types/scene-compose';

/** What the search raises: a DPS of the arsenal, or how fast an enemy dies. */
export type Objective =
  | { kind: 'sustained' | 'burst' }
  | { kind: 'ttk'; enemy: string; level: number };

export interface BestStatsQuery {
  scene: Scene;
  channel: LoadoutWeaponSlot;
  weapon: string;
  rivenClass: RivenClass;
  isBow?: boolean;
  /** Sustained DPS when not said. */
  objective?: Objective;
}

export interface Score {
  /** Higher is better. Against an enemy: damage dealt over the time it took, or over the whole window. */
  output: number;
  /** Against an enemy that died in every run: the mean time to kill, in seconds. */
  ttk?: number;
  /** Against an enemy: the mean damage dealt. */
  damage?: number;
}

export interface BestRiven extends Score {
  /** At rank 8, with the first of its negatives. */
  riven: SavedRiven;
  /** Negative traits that give this same result; empty when the best has no negative. */
  negatives: string[];
  /** Every set of positive traits with this same result, the one of `riven` first. */
  ties: string[][];
}

export interface BestStatsResult {
  baseline: Score;
  results: BestRiven[];
}

export const FIGHT_SECONDS = 30;
const RESULTS = 5;
/** Against an enemy: seeds for every set, and for the sets that reach the second pass. */
const QUICK_SEEDS = 3;
const FINE_SEEDS = 40;
const FINALISTS = 30;

const isSame = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-9;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** The build without its Riven, and how it scores with one in the slot the Riven would take. */
function scorer({ scene, channel, rivenClass, objective = { kind: 'sustained' } }: BestStatsQuery) {
  const bearer = bearerAt(scene, channel)!;
  const fight = objective.kind === 'ttk'
    ? { ...scene, hostile: [{ uniqueName: objective.enemy, level: objective.level }] }
    : scene;

  return (riven: SavedRiven | undefined, seeds: number): Score => {
    const slots = withRiven(bearer.mods ?? {}, {
      uniqueName: RIVEN_MODS[rivenClass],
      level: riven?.rank ?? 0,
      rolls: riven ? rivenRolls(riven, rivenClass) : [],
    });
    const mods = riven ? slots.with : slots.without;
    const snapshot = consume(writeLoadoutBearer(fight, channel, { ...bearer, mods }), { flags: {} }).snapshot();
    const entity = snapshot.find((candidate) => candidate.channel === channel)!;
    const context = { active_profile_id: 'base', flags: {}, variables: {} };

    if (objective.kind !== 'ttk') {
      const metrics = CombatCalculator.project(entity, context);
      if (entity.kind === 'melee') return { output: metrics.average_shot * (entity.attributes['MELEE_ADD_ATTACK_SPEED']?.final ?? 1) };
      return { output: objective.kind === 'burst' ? metrics.burst_dps : metrics.sustained_dps };
    }

    const enemy = snapshot.find((candidate) => candidate.domain === undefined)!;
    const runs = Array.from({ length: seeds }, (_, seed) =>
      computeCombatMetrics(entity, enemy, context, FIGHT_SECONDS, seed + 1).vs_target);
    const times = runs.flatMap((run) => (run.ttk === null ? [] : [run.ttk]));
    return {
      output: mean(runs.map((run) => run.effective_dps)),
      damage: mean(runs.map((run) => run.total_damage)),
      ...(times.length === runs.length ? { ttk: mean(times) } : {}),
    };
  };
}

function* setsOf<T>(items: readonly T[], size: number, from = 0): Generator<T[]> {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= items.length - size; i++) {
    for (const rest of setsOf(items, size - 1, i + 1)) yield [items[i], ...rest];
  }
}

interface Candidate extends Score {
  positives: RivenTraitRule[];
  riven: SavedRiven;
  negatives: string[];
}

/**
 * The search, one evaluation at a time: it yields how far it got, from 0 to 1, so a screen can keep
 * answering while it runs, and returns the result.
 */
export function* searchRivenStats(query: BestStatsQuery): Generator<number, BestStatsResult> {
  const { weapon, rivenClass, isBow = false } = query;
  const isFight = query.objective?.kind === 'ttk';
  const quick = isFight ? QUICK_SEEDS : 1;
  const score = scorer(query);
  const usable = RIVEN_TRAITS.filter((rule) => rule.token && !rule.notComputed && traitFits(rule, rivenClass));
  const draft = (positives: RivenTraitRule[], curse?: RivenTraitRule): SavedRiven => {
    const blank: SavedRiven = {
      id: '', weapon, polarity: 'madurai', rank: 8,
      traits: [
        ...positives.map((rule) => ({ trait: rule.id, value: 0, curse: false })),
        ...(curse ? [{ trait: curse.id, value: 0, curse: true }] : []),
      ],
    };
    // A positive takes its highest roll; the negative, the one that takes least.
    const rolled = (line: RivenTrait) => traitRange(blank, line, rivenClass, isBow)[line.curse ? 0 : 1];
    return { ...blank, traits: blank.traits.map((line) => ({ ...line, value: rolled(line) })) };
  };

  const curses = usable.filter((rule) => rule.only !== 'positive' && !rule.spliced);
  // A negative that costs nothing on its own beats having none: it raises every positive.
  const nothing = score(undefined, quick).output;
  const probe = draft([usable[0], usable[1]]);
  const free = curses.filter((curse) => {
    const line = draft([usable[0], usable[1]], curse).traits[probe.traits.length];
    return score({ ...probe, traits: [line] }, quick).output === nothing;
  });

  const sets = [2, 3]
    .flatMap((size) => [...setsOf(usable.filter((rule) => rule.only !== 'negative'), size)])
    .filter((positives) => positives.filter((rule) => rule.spliced).length <= 1);

  /** The best negative for a set of positives among the given ones. */
  const withBest = (positives: RivenTraitRule[], options: (RivenTraitRule | undefined)[]): Candidate => {
    const tried = options
      .map((curse) => {
        const riven = draft(positives, curse);
        return { curse, riven, ...score(riven, quick) };
      })
      .sort((a, b) => b.output - a.output);
    const [first] = tried;
    const { riven, output, ttk, damage } = first;
    return {
      riven, output, ttk, damage, positives,
      negatives: tried.flatMap((other) => (other.curse && isSame(other.output, output) ? [other.curse.id] : [])),
    };
  };
  const spareFor = (positives: RivenTraitRule[]) => free.filter((rule) => !positives.includes(rule));
  const allFor = (positives: RivenTraitRule[]) => [undefined, ...curses.filter((rule) => !positives.includes(rule))];

  // The fight costs more, so it ranks the sets first and looks for the best negative of the leaders.
  let candidates: Candidate[] = [];
  for (const [index, positives] of sets.entries()) {
    const spare = spareFor(positives);
    if (isFight) candidates.push(withBest(positives, [spare[0]]));
    else {
      const best = withBest(positives, spare.length ? [spare[0]] : allFor(positives));
      // Free negatives are known without trying each one.
      candidates.push(spare.length ? { ...best, negatives: spare.map((rule) => rule.id) } : best);
    }
    yield ((index + 1) / sets.length) * (isFight ? 0.6 : 1);
  }
  candidates.sort((a, b) => b.output - a.output);

  if (isFight) {
    const leaders = candidates.slice(0, FINALISTS);
    candidates = [];
    for (const [index, { positives }] of leaders.entries()) {
      candidates.push(withBest(positives, allFor(positives)));
      yield 0.6 + ((index + 1) / leaders.length) * 0.15;
    }
    for (const [index, candidate] of candidates.entries()) {
      candidates[index] = { ...candidate, ttk: undefined, ...score(candidate.riven, FINE_SEEDS) };
      yield 0.75 + ((index + 1) / candidates.length) * 0.25;
    }
    candidates.sort((a, b) => b.output - a.output);
  }

  const baseline = score(undefined, isFight ? FINE_SEEDS : 1);
  const results: BestRiven[] = [];
  for (const { positives, ...candidate } of candidates) {
    if (candidate.output <= baseline.output) continue;
    const ids = positives.map((rule) => rule.id);
    // Equal numbers are one result: the criterion does not tell them apart.
    const equal = results.find((result) => isSame(candidate.output, result.output));
    if (equal) equal.ties.push(ids);
    else if (results.length < RESULTS) results.push({ ...candidate, ties: [ids] });
  }
  return { baseline, results };
}

/** The search in one go. */
export function bestRivenStats(query: BestStatsQuery): BestStatsResult {
  const search = searchRivenStats(query);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}
