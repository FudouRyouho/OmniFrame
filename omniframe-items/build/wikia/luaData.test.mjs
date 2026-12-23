import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertLuaDataToJson, getLuaData } from './luaData.mjs'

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

const URL_MODULO = 'https://wiki.example/Module:X/data?action=edit'

for (const [caso, respuesta] of [
  ['la red falla', async () => { throw new Error('ETIMEDOUT') }],
  ['el servidor responde error', async () => new Response('', { status: 503 })],
  ['la página no trae el módulo', async () => new Response('<html></html>')],
]) {
  test(`si ${caso}, la descarga falla y nombra la URL`, async (t) => {
    t.mock.method(globalThis, 'fetch', respuesta)
    await assert.rejects(getLuaData(URL_MODULO), /Module:X\/data/)
  })
}

test('devuelve el código del módulo cuando la página lo trae', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<textarea id="wpTextbox1">return {}</textarea>'))
  assert.equal(await getLuaData(URL_MODULO), 'return {}')
})
