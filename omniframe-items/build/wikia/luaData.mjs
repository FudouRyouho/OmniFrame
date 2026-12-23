// Maquinaria Lua genérica de omniframe-items — propia, NO importada de @wfcd/items.
// Baja cualquier `Module:X/data?action=edit` de la wiki y lo convierte a JSON vía Lua
// embebido (`wasmoon`) + JSON.lua: no requiere un binario `lua` en el sistema. Es la base reusable de todo scraper de módulo Lua
// (hoy habilidades; mañana enemigos — ver OQ-DATA-16).
//
// Difiere del original del fork en plomería:
//   - fetch global (Node ≥18) en vez de node-fetch
//   - JSON.lua por path absoluto (import.meta.url), no relativo al cwd
// y en que un módulo vacío, roto o que no devuelve una tabla lanza en vez de devolver {}:
// una cosecha a medias no puede terminar en verde.
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { load } from 'cheerio'
import { LuaFactory } from 'wasmoon'

const JSON_LUA = fileURLToPath(new URL('./JSON.lua', import.meta.url))

export const getLuaData = async (url) => {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const source = load(await response.text())('#wpTextbox1').text()
    if (!source.trim()) throw new Error('the page has no module source')
    return source
  } catch (err) {
    throw new Error(`Failed to download Lua module ${url}: ${err.message}. Check the wiki is reachable and run the build again.`, { cause: err })
  }
}

export const convertLuaDataToJson = async (luaData, luaDataName) => {
  if (!luaData.trim()) throw new Error(`Empty Lua module for ${luaDataName}`)

  const factory = new LuaFactory()
  const lua = await factory.createEngine()
  try {
    await factory.mountFile('JSON.lua', await fs.readFile(JSON_LUA))
    await lua.doString('JSON = assert(loadfile "JSON.lua")()')
    lua.global.set('source', luaData)
    const json = await lua.doString(`
      local data = assert(load(source))()
      assert(type(data) == 'table', 'module did not return a table')
      return JSON:encode(data)
    `)
    return JSON.parse(json)
  } catch (err) {
    throw new Error(`Failed to read Lua module for ${luaDataName}: ${err.message}`, { cause: err })
  } finally {
    lua.global.close()
  }
}
