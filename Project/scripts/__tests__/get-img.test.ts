/**
 * @domain Tooling / Imágenes de ítems
 *
 * Corre la CLI contra un servidor local que hace de DE. Lo que importa: que salga de la fuente y no del
 * clon, que una imagen que cambió no quede vieja, y que nada falte en silencio (#100).
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const GET_IMG = fileURLToPath(new URL('../get-img.mjs', import.meta.url))
const sharp = createRequire(new URL('../../../omniframe-items/package.json', import.meta.url))('sharp')

const solid = (r: number): Promise<Buffer> =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: { r, g: 0, b: 0 } } }).png().toBuffer()

let root: string
let server: http.Server
let served: Map<string, Buffer>
let requests: string[]

const write = (name: string, value: unknown) => writeFileSync(path.join(root, 'data', name), JSON.stringify(value))
const image = (name: string) => path.join(root, 'images', name)

function setManifest(entries: Record<string, string>) {
  const lines = Object.entries(entries).map(([uniqueName, textureLocation]) => JSON.stringify({ uniqueName, textureLocation }))
  writeFileSync(path.join(root, 'manifest.json'), ['{"manifestHash":"x"}', ...lines, ''].join('\n'))
}

function getImages(...flags: string[]): Promise<{ code: number; output: string }> {
  const args = [
    GET_IMG, '--data', path.join(root, 'data'), '--out', path.join(root, 'images'), '--cache', path.join(root, 'cache'),
    '--manifest', path.join(root, 'manifest.json'), '--base-url', `http://127.0.0.1:${(server.address() as AddressInfo).port}`, ...flags,
  ]
  return new Promise((resolve) => {
    execFile(process.execPath, args, (error, stdout, stderr) =>
      resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr }))
  })
}

beforeEach(async () => {
  root = mkdtempSync(path.join(tmpdir(), 'get-img-'))
  mkdirSync(path.join(root, 'data'))
  mkdirSync(path.join(root, 'images'))
  requests = []
  served = new Map([['/a.png!v1', await solid(10)], ['/b.png!v1', await solid(200)]])
  server = http.createServer((request, response) => {
    requests.push(request.url!)
    const body = served.get(request.url!)
    response.statusCode = body ? 200 : 404
    response.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  write('weapons.json', [{ unique_name: '/A', name: 'A', image_name: 'A.png' }])
  write('archon-shards.json', { '/B': { name: 'B', image_name: 'B.png' } })
  setManifest({ '/A': '/a.png!v1', '/B': '/b.png!v1' })
})
afterEach(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  rmSync(root, { recursive: true, force: true })
})

// Cada prueba lanza varios procesos: con la máquina cargada, los 5 s por defecto no alcanzan.
describe('get-img', { timeout: 60_000 }, () => {
  it('trae de DE las imágenes que nombran los datasets, sean lista o mapa', async () => {
    expect((await getImages()).code).toBe(0)
    expect(existsSync(image('A.png'))).toBe(true)
    expect(existsSync(image('B.png'))).toBe(true)
  })

  it('la segunda vez no descarga nada y da lo mismo', async () => {
    await getImages()
    const first = readFileSync(image('A.png'))
    requests = []
    const { output } = await getImages()
    expect(requests).toEqual([])
    expect(output).toContain('sin cambios: 2')
    expect(readFileSync(image('A.png')).equals(first)).toBe(true)
  })

  it('reemplaza la imagen que DE cambió', async () => {
    await getImages()
    const first = readFileSync(image('A.png'))
    served.set('/a.png!v2', await solid(90))
    setManifest({ '/A': '/a.png!v2', '/B': '/b.png!v1' })
    const { output } = await getImages()
    expect(output).toContain('actualizadas: 1')
    expect(readFileSync(image('A.png')).equals(first)).toBe(false)
  })

  it('con DE caído usa la copia guardada y lo dice', async () => {
    await getImages()
    rmSync(image('A.png'))
    setManifest({ '/A': '/a.png!perdida', '/B': '/b.png!v1' })
    const { code, output } = await getImages()
    expect(code).toBe(0)
    expect(output).toContain('se usó la copia guardada: 1 — A.png')
    expect(existsSync(image('A.png'))).toBe(true)
  })

  it('una descarga fallida sin copia da error, conserva lo que había y trae el resto', async () => {
    writeFileSync(image('A.png'), 'anterior')
    served.delete('/a.png!v1')
    const { code, output } = await getImages('--clean')
    expect(code).toBe(1)
    expect(output).toContain('descargas fallidas: 1 — A.png (HTTP 404')
    expect(readFileSync(image('A.png'), 'utf8')).toBe('anterior')
    expect(existsSync(image('B.png'))).toBe(true)
  })

  it('trae los iconos de habilidades aunque el override las nombre con otra ruta que DE', async () => {
    write('ability-stats.override.json', {
      $schema: './ability-stats.schema.json',
      '/Lotus/Powersuits/PowersuitAbilities/HookAbility': { image_name: 'Hook.png' },
      '/Lotus/Powersuits/Archwing/ArchwingAbilities/HookAbility': { image_name: 'ArchwingHook.png' },
      '/Lotus/Powersuits/PowersuitAbilities/TwinAbility': { image_name: 'Twin.png' },
      '/Lotus/Powersuits/PowersuitAbilities/ModAbility': { image_name: 'Mod.png' },
    })
    setManifest({
      '/A': '/a.png!v1', '/B': '/b.png!v1',
      '/Lotus/Powersuits/Berserker/Abilities/HookAbility': '/a.png!v1',
      '/Lotus/Powersuits/Archwing/ArchwingAbilities/HookAbility': '/b.png!v1',
      '/Lotus/Powersuits/One/Abilities/TwinAbility': '/a.png!v1',
      '/Lotus/Powersuits/Two/Abilities/TwinAbility': '/b.png!v1',
      '/Lotus/Upgrades/Mods/ModAbility': '/a.png!v1',
    })
    const { code, output } = await getImages()
    expect(code).toBe(0)
    expect(readFileSync(image('Hook.png')).equals(readFileSync(image('A.png')))).toBe(true)
    expect(readFileSync(image('ArchwingHook.png')).equals(readFileSync(image('B.png')))).toBe(true)
    // Dos habilidades posibles, o algo que no es una habilidad: no se adivina.
    expect(output).toContain('referencias sin imagen: 2 — Twin.png, Mod.png')
  })

  it('informa las referencias sin imagen, y --strict las vuelve error', async () => {
    write('ability-stats.override.json', { '/X': { image_name: 'Icono.png' } })
    const lenient = await getImages()
    expect(lenient.code).toBe(0)
    expect(lenient.output).toContain('referencias sin imagen: 1 — Icono.png')
    expect((await getImages('--strict')).code).toBe(1)
  })

  it('--clean borra sólo lo que ningún JSON nombra, y nunca sin referencias', async () => {
    write('ability-stats.override.json', { '/X': { image_name: 'Icono.png' } })
    writeFileSync(image('Icono.png'), 'local')
    writeFileSync(image('Vieja.png'), 'vieja')
    await getImages()
    expect(existsSync(image('Vieja.png'))).toBe(true)
    await getImages('--clean')
    expect(existsSync(image('Vieja.png'))).toBe(false)
    expect(existsSync(image('Icono.png'))).toBe(true)
    for (const name of ['weapons.json', 'archon-shards.json', 'ability-stats.override.json']) write(name, [])
    expect((await getImages('--clean')).code).toBe(1)
    expect(existsSync(image('Icono.png'))).toBe(true)
  })
})
