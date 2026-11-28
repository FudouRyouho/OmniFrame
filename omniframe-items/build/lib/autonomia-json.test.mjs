import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const root = new URL('../../../', import.meta.url)

test('el fósil conserva el snapshot y emite la serialización histórica sin el clon', async () => {
  const { copyFossilEnemies } = await import('./fossil-enemies.mjs')
  const dir = await mkdtemp(join(tmpdir(), 'omniframe-fossil-'))
  try {
    const target = join(dir, 'Enemy.json')
    await copyFossilEnemies(target)
    const snapshot = await readFile(new URL('omniframe-items/snapshots/Enemy.json', root))
    assert.equal(createHash('sha256').update(snapshot).digest('hex'), '4583d4bd324e717c381a8a144d33e0d44c96f616fbfa12d8e7aab88d07cfde59')
    assert.equal(await readFile(target, 'utf8'), JSON.stringify(JSON.parse(snapshot.toString('utf8'))))
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('los paquetes y sus tipos no dependen del enlace al clon', async () => {
  for (const file of ['Project/package.json', 'omniframe-items/package.json']) {
    const pkg = JSON.parse(await readFile(new URL(file, root), 'utf8'))
    assert.equal(pkg.dependencies?.['@wfcd/items'], undefined)
    assert.equal(pkg.devDependencies?.['@wfcd/items'], undefined)
  }
  assert.doesNotMatch(await readFile(new URL('omniframe-items/index.d.ts', root), 'utf8'), /@wfcd\/items/)
})
