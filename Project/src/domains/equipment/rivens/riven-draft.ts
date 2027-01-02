/** What the editor holds while a Riven is typed in, before it is saved (#200). */
import type { RivenClass, SavedRiven } from '@shared/types/riven';
import { atRank, rivenProblems, traitRange } from '@lib/riven';

export interface DraftLine {
  trait: string | null;
  /** Magnitude at rank 8. */
  value: number | null;
  curse: boolean;
  /** Set with Min or Max: the value follows the range. */
  preset?: 'min' | 'max';
  /** What is being typed, kept as written. */
  text?: string;
}

export const emptyLine = (curse: boolean): DraftLine => ({ trait: null, value: null, curse });

export const emptyRiven = (weapon: string): SavedRiven => ({ id: '', weapon, polarity: 'madurai', rank: 8, traits: [] });

/** Three positive lines and then the negative one, always. */
export function draftLines(riven: SavedRiven): DraftLine[] {
  const positives: DraftLine[] = riven.traits.filter((line) => !line.curse).slice(0, 3);
  while (positives.length < 3) positives.push(emptyLine(false));
  return [...positives, riven.traits.find((line) => line.curse) ?? emptyLine(true)];
}

/** The Riven the lines make. A line without a stat is left out. */
export function draftRiven(base: SavedRiven, lines: readonly DraftLine[], rivenClass: RivenClass, isBow = false): SavedRiven {
  const chosen = lines.filter((line): line is DraftLine & { trait: string } => line.trait !== null);
  const layout = { ...base, traits: chosen.map(({ trait, curse }) => ({ trait, curse, value: 0 })) };
  const traits = chosen.map((line, index) => {
    const value = line.preset
      ? traitRange(layout, layout.traits[index], rivenClass, isBow)[line.preset === 'min' ? 0 : 1]
      : line.value ?? 0;
    return { trait: line.trait, value, curse: line.curse };
  });
  return { ...base, traits };
}

/** Why Save is off, or nothing. */
export function draftProblem(base: SavedRiven, lines: readonly DraftLine[], rivenClass: RivenClass, isBow = false): string {
  const problems = rivenProblems(draftRiven(base, lines, rivenClass, isBow), rivenClass, isBow);
  if (problems.includes('positives')) return 'A Riven has at least 2 positive stats.';
  if (lines.some((line) => line.trait && !line.preset && line.value === null)) return 'Every stat needs a value.';
  if (problems.includes('range')) return 'A value is out of its range.';
  return problems.length ? 'These stats cannot be on the same Riven.' : '';
}

/** What the field of a line shows. */
export const fieldText = (line: DraftLine, value: number | undefined, rank: number): string =>
  line.text ?? (value === undefined || (line.value === null && !line.preset) ? '' : String(Math.round(atRank(value, rank) * 10) / 10));
