/** Mods DE stopped publishing are added from the committed list, and DE wins again if it publishes them (#145). */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { SourceItem } from './runtime-data-artifacts.ts'
import { addWikiOnlyMods } from './wiki-only-mods.ts'

const mod = (uniqueName: string, maxRank: number) => ({ uniqueName, name: uniqueName, category: 'Mods', maxRank }) as unknown as SourceItem
const names = (items: SourceItem[]) => items.map((item) => item.uniqueName)

describe('wiki-only mods', () => {
  const entries = [{ replaces: ['/Beginner'], item: mod('/Full', 5) }]

  it('adds the mod and drops the variant it replaces', () => {
    assert.deepEqual(names(addWikiOnlyMods([mod('/Beginner', 3), mod('/Other', 3)], entries)), ['/Other', '/Full'])
  })

  it('leaves the source alone when it publishes the mod again', () => {
    const source = [mod('/Beginner', 3), mod('/Full', 10)]
    assert.deepEqual(addWikiOnlyMods(source, entries), source)
  })
})
