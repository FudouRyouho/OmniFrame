/** Removes the copies of a mod that the wiki does not list, from the committed list in `sources/unlisted-variants.json` (#270). */
import type { SourceItem } from './runtime-data-artifacts.ts'

export function dropUnlistedVariants(sourceItems: SourceItem[], uniqueNames: readonly string[]): SourceItem[] {
  const unlisted = new Set(uniqueNames)
  return sourceItems.filter((item) => !unlisted.has(String(item.uniqueName)))
}
