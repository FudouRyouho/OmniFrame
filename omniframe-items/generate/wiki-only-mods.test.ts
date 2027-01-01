/** Mods DE stopped publishing are added from the committed list, and DE wins again if it publishes them (#145). */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { SourceItem } from './runtime-data-artifacts.ts'
import { addWikiOnlyMods } from './wiki-only-mods.ts'

const mod = (uniqueName: string, maxRank: number) => ({ uniqueName, name: uniqueName, category: 'Mods', maxRank }) as unknown as SourceItem

describe('wiki-only mods', () => {
  it('adds a mod the source does not publish', () => {
    assert.deepEqual(addWikiOnlyMods([mod('/Other', 3)], [mod('/Full', 5)]).map((item) => item.uniqueName), ['/Other', '/Full'])
  })

  it('leaves the source alone when it publishes the mod again', () => {
    const source = [mod('/Full', 10)]
    assert.deepEqual(addWikiOnlyMods(source, [mod('/Full', 5)]), source)
  })
})
