import { test } from 'node:test'
import assert from 'node:assert/strict'

import { CATEGORIES, checkCategories, checkRawInputs } from '../../contract.mjs'

const emitted = () =>
  Object.fromEntries(
    CATEGORIES.filter((c) => c !== 'Enemy').map((c) => [c, [{ uniqueName: '/x', name: 'x', category: c }]]),
  )

test('raw inputs with records pass, and the declared empty one is allowed', () => {
  assert.doesNotThrow(() => checkRawInputs({ manifest: [{}], 'wikia.ducats': [] }))
})

test('a raw input with zero records fails and is named', () => {
  assert.throws(() => checkRawInputs({ 'api.Weapons': [] }), /zero records: api\.Weapons\. Run `pnpm run build:raw`/)
})

test('a raw input that never arrived fails', () => {
  assert.throws(() => checkRawInputs({ relics: undefined }), /zero records: relics/)
})

test('healthy categories pass', () => {
  assert.doesNotThrow(() => checkCategories(emitted()))
})

test('a category the parser did not produce fails', () => {
  const data = emitted()
  delete data.Mods
  assert.throws(() => checkCategories(data), /Missing input: Mods\.json/)
})

test('a category without a consumed field fails', () => {
  assert.throws(() => checkCategories({ ...emitted(), Mods: [{ name: 'x', category: 'Mods' }] }), /without `uniqueName`: Mods\.json/)
})
