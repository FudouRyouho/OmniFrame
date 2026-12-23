import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { describeInput, writeInputReport } from './input-shape.mjs'

test('a list reports volume and how often each field is present, with its types', () => {
  assert.deepEqual(describeInput([{ name: 'a', level: 1 }, { name: 'b' }]), {
    type: 'array',
    count: 2,
    records: { object: 2 },
    fields: { level: { present: 1, types: ['number'] }, name: { present: 2, types: ['string'] } },
  })
})

test('a keyed map is measured by its values', () => {
  const shape = describeInput({ '/a': { name: 'a' }, '/b': { name: null } })
  assert.equal(shape.type, 'object')
  assert.equal(shape.count, 2)
  assert.deepEqual(shape.fields.name, { present: 2, types: ['null', 'string'] })
})

test('empty and missing inputs are told apart', () => {
  assert.deepEqual(describeInput([]), { type: 'array', count: 0, records: {}, fields: {} })
  assert.deepEqual(describeInput(undefined), { type: 'undefined', count: 0, records: {}, fields: {} })
})

test('the report is written with every input and its declared limitation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'input-shape-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = pathToFileURL(join(dir, 'reports', 'inputs.json'))
  const lines = []

  await writeInputReport(file, { mods: [{ a: 1 }], enemy: [] }, { enemy: 'frozen copy' }, (l) => lines.push(l))

  const report = JSON.parse(await readFile(file, 'utf8'))
  assert.deepEqual(Object.keys(report), ['enemy', 'mods'])
  assert.equal(report.enemy.limitation, 'frozen copy')
  assert.equal(report.mods.count, 1)
  assert.equal(report.mods.limitation, undefined)
  assert.deepEqual(lines, ['· input enemy: 0 records — limitation: frozen copy', '· input mods: 1 records'])
})
