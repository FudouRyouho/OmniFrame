// @vitest-environment node
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { RuntimeDataArtifacts } from '../pipeline/runtime-data-artifacts.ts'
import { persistArtifacts } from '../pipeline/persist-artifacts.ts'

const FILES = [
  'archwing-weapons.json', 'arcanes.json', 'companions.json', 'enemies.json', 'mods.json',
  'passives.json', 'vehicles.json', 'warframes.json', 'weapons.json',
]

const healthy = () =>
  ({
    warframes: [{}], passivesDb: { a: {} }, weapons: [{}], mods: [{}], arcanes: [{}],
    companions: [{}], archwingWeapons: [{}], vehicles: [{}], enemies: [{}],
    necramechCount: 0, archwingCount: 0,
  }) as unknown as RuntimeDataArtifacts

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'persist-artifacts-'))
  for (const file of FILES) await writeFile(path.join(dir, file), 'previous')
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const contents = async () =>
  Object.fromEntries(
    await Promise.all(
      (await readdir(dir)).sort().map(async (f) => [f, await readFile(path.join(dir, f), 'utf8')] as const),
    ),
  )
const untouched = Object.fromEntries([...FILES].sort().map((f) => [f, 'previous']))

describe('persistArtifacts', () => {
  it('replaces every dataset and leaves nothing behind', async () => {
    persistArtifacts(dir, healthy(), 1)
    const written = await contents()
    expect(Object.keys(written)).toEqual([...FILES].sort())
    expect(written['mods.json']).toBe('[\n  {}\n]\n')
  })

  it('writes nothing when a dataset has zero records', async () => {
    expect(() => persistArtifacts(dir, { ...healthy(), enemies: [] }, 1)).toThrow(/zero records.*enemies\.json/)
    expect(await contents()).toEqual(untouched)
  })

  it('writes nothing when no attack received spread', async () => {
    expect(() => persistArtifacts(dir, healthy(), 0)).toThrow(/spread.*weapons\.json/)
    expect(await contents()).toEqual(untouched)
  })
})
