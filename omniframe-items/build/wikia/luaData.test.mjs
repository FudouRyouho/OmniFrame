import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertLuaDataToJson } from './luaData.mjs'

// Sin PATH no hay binario `lua` que valga: la conversión tiene que bastarse con las dependencias.
process.env.PATH = ''

test('convierte un módulo Lua sin depender del binario del sistema', async () => {
  const data = await convertLuaDataToJson('return { Lanka = { Name = "Lanka", Speeds = { 1, 2 } } }', 'Weapon')
  assert.deepEqual(data, { Lanka: { Name: 'Lanka', Speeds: [1, 2] } })
})

test('conserva math.huge como Infinity', async () => {
  const data = await convertLuaDataToJson('return { FireRate = math.huge }', 'Weapon')
  assert.equal(data.FireRate, Infinity)
})

for (const [caso, source] of [
  ['vacío', ''],
  ['con error de sintaxis', 'return {'],
  ['que no devuelve una tabla', 'return 1'],
]) {
  test(`un módulo ${caso} falla y nombra el módulo`, async () => {
    await assert.rejects(convertLuaDataToJson(source, 'Weapon'), /Weapon/)
  })
}
