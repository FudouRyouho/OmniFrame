/** Adds the mods the source stopped publishing, from the committed list in `sources/wiki-only-mods.json` (#145). */
import type { SourceItem } from './runtime-data-artifacts.ts'

/** An entry the source publishes again is ignored, so its data wins. */
export function addWikiOnlyMods(sourceItems: SourceItem[], entries: readonly SourceItem[]): SourceItem[] {
  const published = new Set(sourceItems.map((item) => item.uniqueName))
  return [...sourceItems, ...entries.filter((item) => !published.has(item.uniqueName))]
}
