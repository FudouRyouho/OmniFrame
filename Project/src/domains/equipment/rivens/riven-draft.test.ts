/** The four lines of the editor and the Riven they make (#200). */
import { describe, expect, it } from 'vitest';
import type { SavedRiven } from '@shared/types/riven';
import { draftLines, draftProblem, draftRiven, emptyRiven } from './riven-draft';
import { withRiven } from '@shared/riven/riven-mount';

const saved: SavedRiven = {
  id: 'a', weapon: 'Furis', polarity: 'madurai', rank: 8,
  traits: [{ trait: 'critical-chance', value: 180, curse: false }, { trait: 'multishot', value: 142, curse: false }],
};

describe('draft', () => {
  it('always has three positive lines and the negative last', () => {
    expect(draftLines(saved).map((l) => [l.trait, l.curse])).toEqual([['critical-chance', false], ['multishot', false], [null, false], [null, true]]);
    expect(draftRiven(saved, draftLines(saved), 'pistol')).toEqual(saved);
  });

  it('a line set to min or max follows the range when the layout changes', () => {
    const lines = draftLines(saved);
    lines[0] = { ...lines[0], preset: 'max' };
    const before = draftRiven(saved, lines, 'pistol').traits[0].value;
    lines[3] = { trait: 'zoom', value: null, curse: true, preset: 'min' };
    expect(draftRiven(saved, lines, 'pistol').traits[0].value).toBeGreaterThan(before);
  });

  it('says why it cannot be saved', () => {
    const empty = emptyRiven('Furis');
    expect(draftProblem(empty, draftLines(empty), 'pistol')).toBe('A Riven has at least 2 positive stats.');
    const lines = draftLines(saved);
    lines[2] = { trait: 'heat', value: null, curse: false };
    expect(draftProblem(saved, lines, 'pistol')).toBe('Every stat needs a value.');
    lines[2] = { trait: 'heat', value: 9999, curse: false };
    expect(draftProblem(saved, lines, 'pistol')).toBe('A value is out of its range.');
  });
});

describe('withRiven', () => {
  const mod = (uniqueName: string) => ({ uniqueName, level: 0 });
  const riven = { uniqueName: '/Lotus/Upgrades/Mods/Randomized/LotusPistolRandomModRare', level: 8, rolls: [] };

  it('takes the slot of the Riven already mounted, else the first free one, else the last', () => {
    expect(withRiven({ 0: mod('a'), 3: riven }, riven)).toEqual({ with: { 0: mod('a'), 3: riven }, without: { 0: mod('a') } });
    expect(Object.keys(withRiven({ 0: mod('a') }, riven).with)).toEqual(['0', '1']);
    const full = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i, mod(`${i}`)]));
    expect(withRiven(full, riven).with[7]).toBe(riven);
  });
});
