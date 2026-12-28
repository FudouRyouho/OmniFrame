import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { CATEGORIES } from '../../contract.mjs'

const run = promisify(execFile)
const root = new URL('../../', import.meta.url)

const item = (category) => ({ uniqueName: `/${category}`, name: category, category })
const healthy = () => ({
  ...Object.fromEntries(CATEGORIES.map((c) => [`data/json/${c}.json`, [item(c)]])),
  'data/abilities.json': [{ name: 'Slash Dash' }],
  'data/weapons.json': { '/Primary': { weaponClass: 'Rifle' } },
  'data/mods.json': { '/Mods': { maxRank: 5 } },
  'data/warframes.json': {
    '/Warframes': { energy: 100, initialEnergy: 50, maxRank: 30, playstyle: [], themes: 'x' },
  },
  'data/arcanes.json': { '/Arcanes': { upgradeTypes: [] } },
  'data/enemies.json': { Enemy: { wikiFaction: 'Grineer' } },
  'data/stances.json': { Sword: { stancelessMultiplier: 1 } },
  'data/cache/.export.json': {},
})

// Loads the real modules from a throwaway copy, so the test never touches the package data.
async function load(t, files) {
  const dir = await mkdtemp(join(tmpdir(), 'input-contract-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  for (const module of ['index.mjs', 'enrich.mjs', 'contract.mjs']) {
    await copyFile(new URL(module, root), join(dir, module))
  }
  for (const [path, content] of Object.entries(files)) {
    if (content === undefined) continue
    await mkdir(dirname(join(dir, path)), { recursive: true })
    await writeFile(join(dir, path), typeof content === 'string' ? content : JSON.stringify(content))
  }
  const script = `import Items from ${JSON.stringify(pathToFileURL(join(dir, 'index.mjs')).href)}
const items = new Items()
console.log(JSON.stringify({ items: Array.from(items), harvestedSpread: items.harvestedSpread }))`
  return run(process.execPath, ['--input-type=module', '-e', script]).then(
    (ok) => ({ code: 0, ...JSON.parse(ok.stdout), stderr: ok.stderr }),
    (error) => ({ code: error.code, items: [], stderr: error.stderr }),
  )
}

async function rejects(t, path, content, problem) {
  const result = await load(t, { ...healthy(), [path]: content })
  assert.equal(result.code, 1)
  assert.match(result.stderr, problem)
  assert.match(result.stderr, new RegExp(path.split('/').pop().replace('.', '\\.')))
  assert.match(result.stderr, /Run `pnpm run build(:raw)?` in omniframe-items\//)
  assert.doesNotMatch(result.stderr, /\n\s+at /, 'the message must not come with a stack trace')
}

test('healthy inputs load and are enriched', async (t) => {
  const result = await load(t, healthy())
  assert.equal(result.code, 0, result.stderr)
  assert.equal(result.items.length, CATEGORIES.length)
  assert.equal(result.items.find((i) => i.category === 'Primary').weaponClass, 'Rifle')
  assert.equal(result.items.find((i) => i.category === 'Enemy').wikiFaction, 'Grineer')
})

test('harvested spread that no item can receive is exposed', async (t) => {
  const cone = { min: 1, max: 2 }
  const result = await load(t, {
    ...healthy(),
    'data/weapons.json': {
      '/Primary': { weaponClass: 'Rifle', attackSpread: { Shot: cone, Burst: cone } },
      '/Exalted': { weaponClass: 'Bow', attackSpread: { Charged: cone, Uncharged: cone } },
      '/NoSpread': { weaponClass: 'Sword' },
    },
  })
  assert.equal(result.code, 0, result.stderr)
  assert.deepEqual(result.harvestedSpread, {
    total: 4,
    withoutItem: [
      { uniqueName: '/Exalted', attack: 'Charged' },
      { uniqueName: '/Exalted', attack: 'Uncharged' },
    ],
  })
})

for (const name of ['abilities', 'weapons', 'mods', 'warframes', 'arcanes', 'enemies']) {
  test(`a missing wiki cache fails: ${name}`, (t) => rejects(t, `data/${name}.json`, undefined, /missing input/i))
}
test('a missing category fails', (t) => rejects(t, 'data/json/Mods.json', undefined, /missing input/i))
test('a corrupt category fails', (t) => rejects(t, 'data/json/Mods.json', '[{', /not valid JSON/))
test('a corrupt cache fails', (t) => rejects(t, 'data/mods.json', '{', /not valid JSON/))
test('an empty category fails', (t) => rejects(t, 'data/json/Node.json', [], /zero records/))
test('an empty cache fails', (t) => rejects(t, 'data/weapons.json', {}, /zero records/))
test('the wrong container fails', (t) => rejects(t, 'data/weapons.json', [{}], /expected an object/))
test('a category record without a consumed field fails', (t) =>
  rejects(t, 'data/json/Primary.json', [{ uniqueName: '/x', category: 'Primary' }], /without `name`/))
test('a cache record without a consumed field fails', (t) =>
  rejects(t, 'data/weapons.json', { '/x': {} }, /without `weaponClass`/))

test('a missing optional input is reported, not fatal', async (t) => {
  const result = await load(t, { ...healthy(), 'data/cache/.export.json': undefined })
  assert.equal(result.code, 0, result.stderr)
  assert.match(result.stderr, /optional input .*\.export\.json/i)
})

test('a corrupt optional input fails', (t) => rejects(t, 'data/cache/.export.json', '{', /not valid JSON/))
