/** Adds the mods the source stopped publishing, from the committed list in `sources/wiki-only-mods.json` (#145). */
import type { SourceItem } from './runtime-data-artifacts.ts'

export interface WikiOnlyMod {
  /** Variants the source still publishes under the same name, which this entry stands in for. */
  replaces: string[]
  item: SourceItem
}

/** An entry the source publishes again is ignored, so its data wins. */
export function addWikiOnlyMods(sourceItems: SourceItem[], entries: readonly WikiOnlyMod[]): SourceItem[] {
  const published = new Set(sourceItems.map((item) => item.uniqueName))
  const missing = entries.filter(({ item }) => !published.has(item.uniqueName))
  const replaced = new Set(missing.flatMap(({ replaces }) => replaces))
  return [...sourceItems.filter((item) => !replaced.has(item.uniqueName as string)), ...missing.map(({ item }) => item)]
}
