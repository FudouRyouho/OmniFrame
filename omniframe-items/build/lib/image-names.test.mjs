import assert from 'node:assert/strict'
import test from 'node:test'

import { dedupImageNames } from './image-names.ts'

const item = (uniqueName, category, imageName = 'Aiming.jpg') => ({ name: uniqueName, uniqueName, category, imageName })

function dedup(items, textures) {
  const data = { Primary: [], Mods: [] }
  for (const i of items) data[i.category].push(i)
  const manifest = Object.entries(textures).map(([uniqueName, hash]) => ({ uniqueName, textureLocation: `/x/Aiming.jpg!${hash}` }))
  dedupImageNames(data, manifest, { failedImage: ['fallida'] }, [])
  return Object.fromEntries(Object.values(data).flat().map((i) => [i.uniqueName, i.imageName]))
}

test('tres mods con el mismo basename y distinta textura quedan con tres nombres', () => {
  const names = dedup([item('shotgun', 'Mods'), item('rifle', 'Mods'), item('pistol', 'Mods')], { shotgun: 'a', rifle: 'b', pistol: 'c' })
  assert.deepEqual(names, { shotgun: 'Aiming.jpg', rifle: 'AimingMods.jpg', pistol: 'AimingMods2.jpg' })
})

test('los que comparten textura siguen compartiendo archivo, también el renombrado', () => {
  const names = dedup(
    [item('a1', 'Mods'), item('a2', 'Mods'), item('b1', 'Mods'), item('b2', 'Mods')],
    { a1: 'a', a2: 'a', b1: 'b', b2: 'b' },
  )
  assert.deepEqual(names, { a1: 'Aiming.jpg', a2: 'Aiming.jpg', b1: 'AimingMods.jpg', b2: 'AimingMods.jpg' })
})

test('un nombre renombrado no pisa uno que ya venía de la fuente', () => {
  const names = dedup([item('a', 'Mods'), item('b', 'Mods'), item('own', 'Mods', 'AimingMods.jpg')], { a: 'a', b: 'b', own: 'c' })
  assert.deepEqual(names, { a: 'Aiming.jpg', b: 'AimingMods2.jpg', own: 'AimingMods.jpg' })
})

test('entre categorías gana la de mayor prioridad, y una imagen fallida va a missing.png', () => {
  const names = dedup([item('mod', 'Mods'), item('gun', 'Primary'), item('fallida', 'Mods')], { mod: 'a', gun: 'b' })
  assert.deepEqual(names, { gun: 'Aiming.jpg', mod: 'AimingMods.jpg', fallida: 'missing.png' })
})
