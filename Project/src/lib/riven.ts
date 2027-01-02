/**
 * Rules of a typed-in Riven: what each trait can roll, what the card writes and what reaches the engine.
 * @SSoT references/wiki/mods/riven-mods.md
 */
import type { RivenClass, RivenTrait, SavedRiven } from '@shared/types/riven';
import type { ModRoll } from '@shared/types/scene';

type Coefficients = readonly [rifle: number | null, shotgun: number | null, pistol: number | null, archgun: number | null, melee: number | null];

export interface RivenTraitRule {
  id: string;
  label: string;
  /** Label on a melee card, when it differs. */
  meleeLabel?: string;
  coefficients: Coefficients;
  /** `upgrade_type` of the engine; `null` when it has none. */
  token: string | null;
  meleeToken?: string;
  /** The engine has the token but does not compute it yet. */
  notComputed?: boolean;
  unit?: 'flat' | 'multiplier';
  only?: 'positive' | 'negative';
  spliced?: boolean;
  /** The card writes the opposite sign of the line it is on. */
  inverted?: boolean;
}

const all = (b: number): Coefficients => [b, b, b, b, b];
const ranged = (b: number): Coefficients => [b, b, b, b, null];
const melee = (b: number): Coefficients => [null, null, null, null, b];
const faction = (id: string, label: string, token: string | null, spliced?: boolean): RivenTraitRule =>
  ({ id, label, coefficients: all(0.005), token, unit: 'multiplier', spliced });
const element = (id: string, label: string): RivenTraitRule =>
  ({ id, label, coefficients: [0.01, 0.01, 0.01, 0.0133, 0.01], token: `WEAPON_ADD_${id.toUpperCase()}_DAMAGE`, only: 'positive' });
const physical = (id: string, label: string, b: readonly [number, number, number, number, number]): RivenTraitRule =>
  ({ id, label, coefficients: b, token: `WEAPON_ADD_${id.toUpperCase()}_DAMAGE` });
const combined = (id: string, label: string): RivenTraitRule =>
  ({ id, label, coefficients: all(0.01), token: `WEAPON_ADD_${id.toUpperCase()}_DAMAGE`, spliced: true });

export const RIVEN_TRAITS: readonly RivenTraitRule[] = [
  { id: 'damage', label: 'Damage', meleeLabel: 'Melee Damage', coefficients: [0.0183333, 0.0183, 0.0244, 0.0111, 0.0183], token: 'WEAPON_ADD_DAMAGE', only: 'positive' },
  { id: 'multishot', label: 'Multishot', coefficients: [0.01, 0.0133, 0.0133, 0.0067, null], token: 'WEAPON_ADD_MULTISHOT' },
  { id: 'critical-chance', label: 'Critical Chance', coefficients: [0.016666, 0.01, 0.016666, 0.0111, 0.02], token: 'WEAPON_ADD_CRIT_CHANCE' },
  { id: 'slide-critical-chance', label: 'Critical Chance for Slide Attack', coefficients: melee(0.013334), token: null },
  { id: 'critical-damage', label: 'Critical Damage', coefficients: [0.013333, 0.01, 0.01, 0.0089, 0.01], token: 'WEAPON_ADD_CRIT_MULT' },
  { id: 'status-chance', label: 'Status Chance', coefficients: [0.01, 0.01, 0.01, 0.0067, 0.01], token: 'WEAPON_ADD_STATUS_CHANCE' },
  { id: 'status-duration', label: 'Status Duration', coefficients: all(0.01111), token: 'WEAPON_ADD_STATUS_DURATION' },
  { id: 'fire-rate', label: 'Fire Rate', meleeLabel: 'Attack Speed', coefficients: [0.00667, 0.01, 0.0083, 0.00667, 0.0061], token: 'WEAPON_ADD_FIRE_RATE', meleeToken: 'MELEE_ADD_ATTACK_SPEED' },
  { id: 'magazine', label: 'Magazine Capacity', coefficients: [0.005555, 0.005555, 0.005555, 0.0067, null], token: 'WEAPON_ADD_MAGAZINE_MAX' },
  { id: 'reload', label: 'Reload Speed', coefficients: [0.005555, 0.005555, 0.005555, 0.0111, null], token: 'WEAPON_ADD_RELOAD_SPEED' },
  physical('impact', 'Impact', [0.013333, 0.013333, 0.013333, 0.01, 0.0133]),
  physical('puncture', 'Puncture', [0.01333, 0.01333, 0.01333, 0.01, 0.0133]),
  physical('slash', 'Slash', [0.013333, 0.013333, 0.013333, 0.01, 0.0133]),
  element('heat', 'Heat'),
  element('cold', 'Cold'),
  element('electricity', 'Electricity'),
  element('toxin', 'Toxin'),
  faction('vs-grineer', 'Damage vs. Grineer', 'GAMEPLAY_MULT_FACTION_DAMAGE'),
  faction('vs-corpus', 'Damage vs. Corpus', 'GAMEPLAY_MULT_FACTION_DAMAGE'),
  faction('vs-infested', 'Damage vs. Infested', 'GAMEPLAY_MULT_FACTION_DAMAGE'),
  { id: 'punch-through', label: 'Punch Through', coefficients: ranged(0.03), token: 'WEAPON_FLAT_PUNCH_THROUGH', unit: 'flat', only: 'positive' },
  { id: 'range', label: 'Range', coefficients: melee(0.02158), token: 'WEAPON_ADD_RANGE', unit: 'flat' },
  { id: 'initial-combo', label: 'Initial Combo', coefficients: melee(0.27224), token: 'WEAPON_BASE_COMBO_INITIAL', unit: 'flat' },
  { id: 'combo-duration', label: 'Combo Duration', coefficients: melee(0.09), token: 'WEAPON_BASE_COMBO_DURATION', unit: 'flat', notComputed: true },
  { id: 'additional-combo-chance', label: 'Additional Combo Count Chance', coefficients: melee(0.00653), token: 'WEAPON_ADD_COMBO_COUNT_CHANCE', only: 'positive', notComputed: true },
  { id: 'combo-chance', label: 'Chance to Gain Combo Count', coefficients: melee(-0.01165), token: 'WEAPON_ADD_COMBO_COUNT_CHANCE', only: 'negative', notComputed: true },
  { id: 'heavy-efficiency', label: 'Heavy Attack Efficiency', coefficients: melee(0.00816), token: 'WEAPON_ADD_HEAVY_EFFICIENCY', notComputed: true },
  { id: 'finisher-damage', label: 'Finisher Damage', coefficients: melee(0.0133), token: 'WEAPON_ADD_FINISHER_DAMAGE', notComputed: true },
  { id: 'ammo-maximum', label: 'Ammo Maximum', coefficients: [0.00555, 0.01, 0.01, 0.0111, null], token: 'WEAPON_ADD_AMMO_MAX', notComputed: true },
  { id: 'projectile-speed', label: 'Projectile Speed', coefficients: [0.01, 0.01, 0.01, null, null], token: 'WEAPON_ADD_PROJECTILE_SPEED', notComputed: true },
  { id: 'recoil', label: 'Weapon Recoil', coefficients: ranged(-0.01), token: 'WEAPON_ADD_RECOIL', inverted: true },
  { id: 'zoom', label: 'Zoom', coefficients: [0.006666, 0.004666, 0.0089, 0.006666, null], token: 'WEAPON_ADD_ZOOM', notComputed: true },
  { id: 'ammo-efficiency', label: 'Ammo Efficiency', coefficients: ranged(-0.005), token: 'WEAPON_ADD_AMMO_EFFICIENCY', spliced: true, notComputed: true },
  combined('blast', 'Blast'),
  combined('corrosive', 'Corrosive'),
  combined('gas', 'Gas'),
  combined('magnetic', 'Magnetic'),
  combined('radiation', 'Radiation'),
  combined('viral', 'Viral'),
  faction('vs-orokin', 'Damage vs. Orokin', 'GAMEPLAY_MULT_FACTION_DAMAGE', true),
  faction('vs-scaldra', 'Damage vs. Scaldra', 'GAMEPLAY_MULT_FACTION_DAMAGE', true),
  faction('vs-techrot', 'Damage vs. Techrot', 'GAMEPLAY_MULT_FACTION_DAMAGE', true),
  { id: 'heavy-wind-up', label: 'Heavy Attack Wind Up Speed', coefficients: melee(0.0133), token: 'WEAPON_ADD_HEAVY_CHARGE_SPEED', spliced: true, notComputed: true },
  { id: 'heavy-damage', label: 'Melee Damage On Heavy Attack', coefficients: melee(0.0133), token: null, spliced: true },
  { id: 'parry-angle', label: 'Parry Angle', coefficients: melee(0.009), token: null, spliced: true },
  { id: 'holstered-reload', label: 'Reload While Holstered', coefficients: [0.01, 0.01, 0.01, null, null], token: null, spliced: true },
  { id: 'slam-damage', label: 'Slam Attack Damage', coefficients: melee(0.0133), token: 'WEAPON_ADD_SLAM_DAMAGE', spliced: true, notComputed: true },
  { id: 'status-damage', label: 'Status Damage', coefficients: all(0.01), token: 'WEAPON_ADD_STATUS_DAMAGE', spliced: true },
  { id: 'weakpoint-damage', label: 'Weakpoint Damage', coefficients: ranged(0.025), token: null, spliced: true },
  { id: 'weakpoint-critical-chance', label: 'Weakpoint Critical Chance', coefficients: ranged(0.0275), token: null, spliced: true },
];

const CLASSES: readonly RivenClass[] = ['rifle', 'shotgun', 'pistol', 'archgun', 'melee'];
/** `[positives, curses]` → multiplier of the positive lines and of the negative one. */
const ATTENUATION: Record<string, readonly [number, number]> = { '2-0': [0.99, 0], '2-1': [1.2375, -0.495], '3-0': [0.75, 0], '3-1': [0.9375, -0.75] };
const DISPOSITION = 1.2;

export const traitRule = (id: string): RivenTraitRule => {
  const rule = RIVEN_TRAITS.find((candidate) => candidate.id === id);
  if (!rule) throw new Error(`Unknown Riven trait: ${id}`);
  return rule;
};

export const traitFits = (rule: RivenTraitRule, rivenClass: RivenClass): boolean => rule.coefficients[CLASSES.indexOf(rivenClass)] !== null;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Magnitude a line can roll at rank 8, `[lowest, highest]`. A bow doubles fire rate. */
export function traitRange(riven: SavedRiven, line: RivenTrait, rivenClass: RivenClass, isBow = false): [number, number] {
  const rule = traitRule(line.trait);
  const curses = riven.traits.filter((t) => t.curse).length;
  const positives = riven.traits.length - curses;
  const layout = `${Math.min(3, Math.max(2, positives))}-${Math.min(1, curses)}`;
  const attenuation = ATTENUATION[layout][line.curse ? 1 : 0];
  const b = rule.coefficients[CLASSES.indexOf(rivenClass)] ?? 0;
  const scale = rule.unit === 'flat' ? 1 : 100;
  const bow = isBow && rule.id === 'fire-rate' ? 2 : 1;
  const middle = Math.abs(b * 90 * DISPOSITION * attenuation) * scale;
  return [round1(middle * 0.9) * bow, round1(middle * 1.1) * bow];
}

/** A value stored at rank 8, at the rank of the card. */
export const atRank = (value: number, rank: number): number => (value * (rank + 1)) / 9;
/** What the card shows at its rank, back to rank 8. */
export const fromRank = (value: number, rank: number): number => (value * 9) / (rank + 1);

const sign = (line: RivenTrait): 1 | -1 => ((line.curse ? -1 : 1) * (traitRule(line.trait).inverted ? -1 : 1)) as 1 | -1;

/** The number the card writes: signed, or the multiplier of a faction trait. */
function cardValue(line: RivenTrait, rank: number): number {
  const magnitude = atRank(line.value, rank);
  return traitRule(line.trait).unit === 'multiplier' ? 1 + (sign(line) * magnitude) / 100 : sign(line) * magnitude;
}

export function rivenText(riven: SavedRiven, rivenClass: RivenClass): string[] {
  return riven.traits.map((line) => {
    const rule = traitRule(line.trait);
    const label = (rivenClass === 'melee' && rule.meleeLabel) || rule.label;
    const value = cardValue(line, riven.rank);
    if (rule.unit === 'multiplier') return `x${Math.round(value * 100) / 100} ${label}`;
    return `${sign(line) > 0 ? '+' : '-'}${round1(Math.abs(value))}${rule.unit === 'flat' ? '' : '%'} ${label}`;
  });
}

/** The values the build keeps. A trait without a token does not reach the engine. */
export function rivenRolls(riven: SavedRiven, rivenClass: RivenClass = 'rifle'): ModRoll[] {
  return riven.traits.flatMap((line) => {
    const rule = traitRule(line.trait);
    const token = (rivenClass === 'melee' && rule.meleeToken) || rule.token;
    return token ? [{ upgrade_type: token, value: Math.round(cardValue(line, riven.rank) * 1000) / 1000 }] : [];
  });
}

export type RivenProblem = 'positives' | 'curses' | 'duplicate' | 'curse' | 'spliced' | 'class' | 'range';

/** Why a Riven cannot be saved; empty when it can. */
export function rivenProblems(riven: SavedRiven, rivenClass: RivenClass, isBow = false): RivenProblem[] {
  const rules = riven.traits.map((line) => ({ line, rule: traitRule(line.trait) }));
  const positives = rules.filter(({ line }) => !line.curse).length;
  const problems = new Set<RivenProblem>();
  if (positives < 2 || positives > 3) problems.add('positives');
  if (riven.traits.length - positives > 1) problems.add('curses');
  if (new Set(riven.traits.map((line) => line.trait)).size !== riven.traits.length) problems.add('duplicate');
  if (rules.filter(({ rule }) => rule.spliced).length > 1) problems.add('spliced');
  for (const { line, rule } of rules) {
    if (line.curse ? rule.only === 'positive' || rule.spliced : rule.only === 'negative') problems.add('curse');
    if (!traitFits(rule, rivenClass)) {
      problems.add('class');
      continue;
    }
    // Compared as the card shows it: one decimal at its rank.
    const [low, high] = traitRange(riven, line, rivenClass, isBow);
    const shown = round1(atRank(line.value, riven.rank));
    if (shown < round1(atRank(low, riven.rank)) || shown > round1(atRank(high, riven.rank))) problems.add('range');
  }
  return [...problems];
}
