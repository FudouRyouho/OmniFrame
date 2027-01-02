/** Saved Rivens live in one JSON list of the browser storage (#200). */
import { describe, expect, it } from 'vitest';
import type { SavedRiven } from '@shared/types/riven';
import { RIVEN_STORAGE_KEY, deleteRiven, loadRivens, saveRiven } from './riven-storage';

const memory = (initial?: string) => {
  let stored = initial ?? null;
  return { getItem: () => stored, setItem: (_: string, value: string) => { stored = value; } };
};
const riven = (id: string, rank = 8): SavedRiven => ({
  id, weapon: 'Furis', polarity: 'madurai', rank,
  traits: [{ trait: 'critical-chance', value: 180, curse: false }, { trait: 'multishot', value: 142, curse: false }],
});

describe('riven storage', () => {
  it('uses the agreed key', () => {
    expect(RIVEN_STORAGE_KEY).toBe('omniframe.rivens.v1');
  });

  it('adds, replaces by id and deletes', () => {
    const storage = memory();
    saveRiven(riven('a'), storage);
    saveRiven(riven('b'), storage);
    saveRiven(riven('a', 3), storage);
    expect(loadRivens(storage).map((r) => [r.id, r.rank])).toEqual([['a', 3], ['b', 8]]);
    deleteRiven('a', storage);
    expect(loadRivens(storage)).toEqual([riven('b')]);
  });

  it.each([['nothing saved', undefined], ['text that is not JSON', '{'], ['JSON that is not a list', '{"a":1}']])('reads an empty list with %s', (_, initial) => {
    expect(loadRivens(memory(initial))).toEqual([]);
  });

  it('hides an entry it cannot read and keeps it on the next write', () => {
    const unknown = { ...riven('old'), traits: [{ trait: 'gone', value: 1, curse: false }] };
    const storage = memory(JSON.stringify([unknown, null]));
    saveRiven(riven('a'), storage);
    expect(loadRivens(storage)).toEqual([riven('a')]);
    expect(JSON.parse(storage.getItem()!)).toContainEqual(unknown);
  });
});
