import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = new URL('../../', import.meta.url)

const healthy = {
  Ability: [{ name: 'Slash Dash' }],
  Weapon: { '/w': { weaponClass: 'Rifle' } },
  Mod: { '/m': { maxRank: 5 } },
  Warframe: { '/f': { energy: 100, initialEnergy: 50, maxRank: 30, playstyle: [], themes: 'x' } },
  Arcane: { '/a': { upgradeTypes: [] } },
  Enemy: { Lancer: { wikiFaction: 'Grineer' } },
  Stance: { Sword: { stancelessMultiplier: 1 } },
}
const FILES = ['abilities', 'arcanes', 'enemies', 'mods', 'stances', 'warframes', 'weapons']

// Runs the real build.mjs against fake scrapers, with a previous harvest already on disk.
async function build(t, results, failing) {
  const dir = await mkdtemp(join(tmpdir(), 'wiki-build-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  for (const module of ['contract.mjs', 'build/build.mjs', 'build/lib/input-shape.mjs', 'build/lib/stamp.mjs']) {
    await mkdir(dirname(join(dir, module)), { recursive: true })
    await copyFile(new URL(module, root), join(dir, module))
  }
  await mkdir(join(dir, 'build/wikia'), { recursive: true })
  await mkdir(join(dir, 'data'), { recursive: true })
  for (const file of FILES) await writeFile(join(dir, 'data', `${file}.json`), 'previous')
  for (const [name, result] of Object.entries(results)) {
    const body = name === failing ? "throw new Error('wiki is down')" : `return ${JSON.stringify(result)}`
    await writeFile(join(dir, `build/wikia/${name}Scraper.mjs`), `export default class { async scrape() { ${body} } }\n`)
  }
  const outcome = await run(process.execPath, [join(dir, 'build/build.mjs')]).then(
    (ok) => ({ code: 0, stderr: ok.stderr }),
    (error) => ({ code: error.code, stderr: error.stderr }),
  )
  const data = {}
  for (const entry of await readdir(join(dir, 'data'), { withFileTypes: true })) {
    if (entry.isFile()) data[entry.name] = await readFile(join(dir, 'data', entry.name), 'utf8')
  }
  return { ...outcome, data }
}

function assertUntouched(result, problem) {
  assert.equal(result.code, 1)
  assert.match(result.stderr, problem)
  assert.doesNotMatch(result.stderr, /\n\s+at /, 'the message must not come with a stack trace')
  assert.deepEqual(result.data, Object.fromEntries(FILES.map((f) => [`${f}.json`, 'previous'])))
}

test('a healthy harvest replaces every cache and leaves nothing behind', async (t) => {
  const result = await build(t, healthy)
  assert.equal(result.code, 0, result.stderr)
  assert.deepEqual(Object.keys(result.data).sort(), FILES.map((f) => `${f}.json`))
  assert.equal(result.data['mods.json'], `${JSON.stringify(healthy.Mod, null, 2)}\n`)
})

test('a scraper failing midway writes nothing', async (t) => {
  assertUntouched(await build(t, healthy, 'Enemy'), /wiki is down/)
})

test('a harvest with zero records writes nothing', async (t) => {
  assertUntouched(await build(t, { ...healthy, Enemy: {} }), /zero records.*enemies\.json/)
})

test('a harvest without a consumed field writes nothing', async (t) => {
  assertUntouched(await build(t, { ...healthy, Arcane: { '/a': {} } }), /without `upgradeTypes`.*arcanes\.json/)
})
