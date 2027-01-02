/** Riven rules against the ranges table of references/wiki/mods/riven-mods.md (rank 8). */
import { describe, expect, it } from 'vitest';
import type { RivenTrait, SavedRiven } from '@shared/types/riven';
import { RIVEN_TRAITS, rivenProblems, rivenRolls, rivenText, traitRange } from './riven';

const line = (trait: string, value = 0, curse = false): RivenTrait => ({ trait, value, curse });
const riven = (traits: RivenTrait[], rank = 8): SavedRiven => ({ id: 'a', weapon: 'Furis', polarity: 'madurai', rank, traits });
const twoAndCurse = (trait: string) => riven([line(trait), line('heat'), line('zoom', 0, true)]);
const threeAndCurse = (trait: string) => riven([line(trait), line('heat'), line('cold'), line('zoom', 0, true)]);

describe('traitRange', () => {
  it.each([
    ['rifle', 'critical-chance', [200.5, 245]],
    ['pistol', 'multishot', [160, 195.5]],
    ['melee', 'range', [2.6, 3.2]],
    ['melee', 'initial-combo', [32.7, 40]],
  ] as const)('%s %s with two positives and a negative', (rivenClass, trait, expected) => {
    const subject = riven([line(trait), line('heat'), line('status-chance', 0, true)]);
    expect(traitRange(subject, subject.traits[0], rivenClass)).toEqual(expected);
  });

  it('a third positive shrinks every range', () => {
    const subject = threeAndCurse('vs-grineer');
    expect(traitRange(subject, subject.traits[0], 'rifle')).toEqual([45.6, 55.7]);
  });

  it('the negative line rolls its own magnitude', () => {
    const subject = riven([line('heat'), line('cold'), line('ammo-maximum', 0, true)]);
    expect(traitRange(subject, subject.traits[2], 'rifle')).toEqual([26.7, 32.6]);
  });

  it('a bow doubles fire rate', () => {
    const subject = twoAndCurse('fire-rate');
    const [low, high] = traitRange(subject, subject.traits[0], 'rifle');
    expect(traitRange(subject, subject.traits[0], 'rifle', true)).toEqual([low * 2, high * 2]);
  });
});

describe('rivenText and rivenRolls', () => {
  it('scales with the rank of the card', () => {
    const subject = riven([line('critical-chance', 225)], 0);
    expect(rivenText(subject, 'pistol')).toEqual(['+25% Critical Chance']);
    expect(rivenRolls(subject)).toEqual([{ upgrade_type: 'WEAPON_ADD_CRIT_CHANCE', value: 25 }]);
  });

  it('takes the sign from the trait and the line', () => {
    const subject = riven([line('recoil', 90), line('ammo-efficiency', 50), line('zoom', 40, true)]);
    expect(rivenText(subject, 'pistol')).toEqual(['-90% Weapon Recoil', '+50% Ammo Efficiency', '-40% Zoom']);
  });

  it('writes a faction trait as a multiplier and a flat one without percent', () => {
    const subject = riven([line('vs-grineer', 50), line('punch-through', 2.5), line('vs-corpus', 40, true)]);
    expect(rivenText(subject, 'rifle')).toEqual(['x1.5 Damage vs. Grineer', '+2.5 Punch Through', 'x0.6 Damage vs. Corpus']);
    // The engine does not tell factions apart yet.
    expect(rivenRolls(subject).map((roll) => roll.upgrade_type)).toEqual(['WEAPON_FLAT_PUNCH_THROUGH']);
  });

  it('names melee traits as the melee card does', () => {
    expect(rivenText(riven([line('damage', 10), line('fire-rate', 10)]), 'melee')).toEqual(['+10% Melee Damage', '+10% Attack Speed']);
    expect(rivenRolls(riven([line('fire-rate', 10)]), 'melee')[0].upgrade_type).toBe('MELEE_ADD_ATTACK_SPEED');
  });

  it('leaves out what has no token', () => {
    expect(rivenRolls(riven([line('weakpoint-damage', 100)]))).toEqual([]);
  });
});

describe('rivenProblems', () => {
  const valid = riven([line('critical-chance', 180), line('multishot', 142)]);

  it('accepts a Riven inside its ranges', () => {
    expect(rivenProblems(valid, 'pistol')).toEqual([]);
  });

  it.each([
    ['one positive', riven([line('critical-chance', 180)]), 'positives'],
    ['a value out of range', riven([line('critical-chance', 9999), line('multishot', 142)]), 'range'],
    ['a trait twice', riven([line('multishot', 142), line('multishot', 142)]), 'duplicate'],
    ['a positive-only trait as negative', riven([line('critical-chance', 220), line('multishot', 178), line('heat', 59, true)]), 'curse'],
    ['two spliced traits', riven([line('viral', 142), line('blast', 142)]), 'spliced'],
    ['a trait of another class', riven([line('initial-combo', 30), line('multishot', 142)]), 'class'],
  ])('rejects %s', (_, subject, problem) => {
    expect(rivenProblems(subject, 'pistol')).toContain(problem);
  });

  it('accepts at a low rank the rounded number the card shows', () => {
    // 195.5 is the top at rank 8: at rank 0 the card shows 21.7, which is 195.7 once stored.
    const low = riven([line('critical-chance', 220), line('multishot', 195.7), line('zoom', 50, true)], 0);
    expect(rivenProblems(low, 'pistol')).toEqual([]);
  });
});

it('every trait has its own id', () => {
  expect(new Set(RIVEN_TRAITS.map((t) => t.id)).size).toBe(RIVEN_TRAITS.length);
});
