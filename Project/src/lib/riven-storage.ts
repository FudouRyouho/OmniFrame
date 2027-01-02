/**
 * Saved Rivens in the browser. Prototype storage: one JSON list, without migration or import (#200).
 */
import type { SavedRiven } from '@shared/types/riven';
import { RIVEN_TRAITS } from './riven';

export const RIVEN_STORAGE_KEY = 'omniframe.rivens.v1';

type RivenStorage = Pick<Storage, 'getItem' | 'setItem'>;

function readList(storage: RivenStorage): unknown[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(RIVEN_STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const isReadable = (entry: unknown): entry is SavedRiven => {
  const riven = entry as Partial<SavedRiven> | null;
  return typeof riven?.id === 'string' && typeof riven.weapon === 'string' && typeof riven.rank === 'number'
    && Array.isArray(riven.traits) && riven.traits.every((line) => RIVEN_TRAITS.some((rule) => rule.id === line?.trait));
};

const idOf = (entry: unknown) => (entry as Partial<SavedRiven> | null)?.id;
const write = (list: unknown[], storage: RivenStorage) => storage.setItem(RIVEN_STORAGE_KEY, JSON.stringify(list));

export const loadRivens = (storage: RivenStorage = localStorage): SavedRiven[] => readList(storage).filter(isReadable);

/** Replaces the Riven with the same id, or adds it. */
export function saveRiven(riven: SavedRiven, storage: RivenStorage = localStorage): void {
  const list = readList(storage);
  const index = list.findIndex((entry) => idOf(entry) === riven.id);
  write(index < 0 ? [...list, riven] : list.map((entry, i) => (i === index ? riven : entry)), storage);
}

export function deleteRiven(id: string, storage: RivenStorage = localStorage): void {
  write(readList(storage).filter((entry) => idOf(entry) !== id), storage);
}
