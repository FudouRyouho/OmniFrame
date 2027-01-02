/**
 * Which stats would make a Riven raise the sustained DPS of a build the most (#294). Every valid set of
 * positive lines is tried at its highest roll; a melee has no DPS, so it compares damage per hit at its
 * attack speed. Status damage over time is not part of either number.
 */
import { consume } from '@core/engine/output/consume';
import { CombatCalculator } from '@core/engine/simulate/combat/CombatCalculator';
import { RIVEN_TRAITS, rivenRolls, traitFits, traitRange, type RivenTraitRule } from '@lib/riven';
import { withRiven } from '@shared/riven/riven-mount';
import { RIVEN_MODS } from '@shared/riven/riven-weapons';
import type { RivenClass, RivenTrait, SavedRiven } from '@shared/types/riven';
import type { Scene } from '@shared/types/scene';
import { bearerAt, writeLoadoutBearer, type LoadoutWeaponSlot } from '@shared/types/scene-compose';

export interface BestStatsQuery {
  scene: Scene;
  channel: LoadoutWeaponSlot;
  weapon: string;
  rivenClass: RivenClass;
  isBow?: boolean;
}

export interface BestRiven {
  /** At rank 8, with the first free negative. */
  riven: SavedRiven;
  output: number;
  /** Negative traits that leave the output unchanged; empty when the best has no negative. */
  negatives: string[];
  /** Every set of positive traits with this same output, the one of `riven` first. */
  ties: string[][];
}

const RESULTS = 5;

/** The build without its Riven, and how it scores with one in the slot the Riven would take. */
function scorer({ scene, channel, rivenClass }: BestStatsQuery) {
  const bearer = bearerAt(scene, channel)!;

  return (riven?: SavedRiven): number => {
    const slots = withRiven(bearer.mods ?? {}, {
      uniqueName: RIVEN_MODS[rivenClass],
      level: riven?.rank ?? 0,
      rolls: riven ? rivenRolls(riven, rivenClass) : [],
    });
    const mods = riven ? slots.with : slots.without;
    const entity = consume(writeLoadoutBearer(scene, channel, { ...bearer, mods }), { flags: {} })
      .snapshot().find((candidate) => candidate.channel === channel)!;
    const metrics = CombatCalculator.project(entity, { active_profile_id: 'base', flags: {}, variables: {} });
    return entity.kind === 'melee'
      ? metrics.average_shot * (entity.attributes['MELEE_ADD_ATTACK_SPEED']?.final ?? 1)
      : metrics.sustained_dps;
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

export function bestRivenStats(query: BestStatsQuery): { baseline: number; results: BestRiven[] } {
  const { weapon, rivenClass, isBow = false } = query;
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

  const baseline = score();
  const curses = usable.filter((rule) => rule.only !== 'positive' && !rule.spliced);
  // A negative that costs nothing on its own beats having none: it raises every positive.
  const probe = draft([usable[0], usable[1]]);
  const free = curses.filter((curse) => {
    const line = draft([usable[0], usable[1]], curse).traits[probe.traits.length];
    return score({ ...probe, traits: [line] }) === baseline;
  });

  const found: BestRiven[] = [];
  for (const size of [2, 3]) {
    for (const positives of setsOf(usable.filter((rule) => rule.only !== 'negative'), size)) {
      if (positives.filter((rule) => rule.spliced).length > 1) continue;
      const taken = new Set(positives.map((rule) => rule.id));
      const spare = free.filter((rule) => !taken.has(rule.id));
      // With no free negative left, each one is tried against having none.
      const options = spare.length ? [spare[0]] : [undefined, ...curses.filter((rule) => !taken.has(rule.id))];
      const [best] = options
        .map((curse) => draft(positives, curse))
        .map((riven) => ({ riven, output: score(riven), negatives: spare.map((rule) => rule.id), ties: [[...taken]] }))
        .sort((a, b) => b.output - a.output);
      if (best.output <= baseline) continue;
      // Equal numbers are one result: the criterion does not tell them apart.
      const equal = found.find((result) => Math.abs(result.output - best.output) <= best.output * 1e-9);
      if (equal) {
        equal.ties.push(...best.ties);
        continue;
      }
      found.push(best);
      found.sort((a, b) => b.output - a.output);
      found.length = Math.min(found.length, RESULTS);
    }
  }
  return { baseline, results: found };
}
