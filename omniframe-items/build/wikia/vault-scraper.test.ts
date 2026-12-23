import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

// Sustituye node-fetch (CJS) en la caché de require ANTES de importar VaultScraper → network.
// Así corre el VaultScraper real, su `get` real y el parser real, sin red ni inyección en el código.
const require = createRequire(import.meta.url)
const fetchPath = require.resolve('node-fetch')

const tabs = [
  ['Vaulted Items', '<span data-param-name="Ash Prime">Ash&nbsp;Prime</span>', '2017-05-30'],
  ['Formerly Vaulted', '<span data-param-name="Nyx Prime">Nyx Prime</span>', '2016-08-23'],
  ['Not Yet Vaulted', '<a>Citrine Prime</a>', '2026-09-23'],
  ['Never Vaulted', '<a>Braton Prime</a>', '2013-07-13'],
]
const html = tabs.map(([title, name, date]) => `
  <div class="tabbertab" data-title="${title}"><table data-tableid="CollectedPrimes">
    <tr><th>Item Name</th><th>Date</th></tr><tr><td>${name}</td><td>${date}</td></tr>
  </table></div>`).join('')

type Call = { url: string; init: { agent?: unknown; headers?: Record<string, string> } }
const calls: Call[] = []
let respuesta: { ok: boolean; status: number; statusText: string; text: () => Promise<string> } = {
  ok: true, status: 200, statusText: 'OK', text: async () => html,
}
const fakeFetch = async (url: string, init: Call['init']) => {
  calls.push({ url, init })
  return respuesta
}
require.cache[fetchPath] = { id: fetchPath, filename: fetchPath, loaded: true, exports: Object.assign(fakeFetch, { default: fakeFetch }) } as unknown as NodeJS.Module

const { default: VaultScraper } = await import('../../harvest/build/wikia/scrapers/VaultScraper')

test('VaultScraper real pide la URL exacta una sola vez, sin proxy, y entrega las cuatro pestañas parseadas', async () => {
  calls.length = 0
  const data = await new VaultScraper().scrape()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://wiki.warframe.com/w/Prime_Vault')
  assert.equal(calls[0].init.agent, undefined)
  assert.deepEqual(data, [
    ...['Excalibur Prime', 'Lato Prime', 'Skana Prime'].map(name => ({ name, vaulted: true })),
    { name: 'Ash Prime', vaulted: true, vaultDate: '2017-05-30', estimatedVaultDate: '2017-05-30' },
    { name: 'Nyx Prime', vaulted: true, vaultDate: '2016-08-23', estimatedVaultDate: '2016-08-23' },
    { name: 'Citrine Prime', vaulted: false },
    { name: 'Braton Prime', vaulted: false },
  ])
  assert.ok(calls.every(c => !/thumbnail|\.(png|jpg|webp)/i.test(c.url)))
})

test('VaultScraper propaga el error HTTP de get y no parsea nada', async () => {
  calls.length = 0
  const previa = respuesta
  respuesta = { ok: false, status: 503, statusText: 'Service Unavailable', text: async () => html }
  try {
    await assert.rejects(new VaultScraper().scrape(), /503 Service Unavailable/)
    assert.equal(calls.length, 1)
  } finally { respuesta = previa }
})

test('VaultScraper rechaza una página sin las pestañas esperadas (falla en vez de devolver vacío)', async () => {
  const previa = respuesta
  respuesta = { ok: true, status: 200, statusText: 'OK', text: async () => '<html></html>' }
  try {
    await assert.rejects(new VaultScraper().scrape(), /Vaulted Items: se esperaba una tabla/)
  } finally { respuesta = previa }
})

test('dos VaultScraper concurrentes reciben el resultado completo, piden dos veces y no tocan el prototipo', { timeout: 10_000 }, async () => {
  calls.length = 0
  const scrapeAntes = VaultScraper.prototype.scrape
  const previa = respuesta
  // Barrera: ninguna respuesta se entrega hasta que las dos instancias están dentro de `text()`;
  // si las promesas no se solaparan, la barrera nunca abriría y el test caducaría por timeout.
  let enVuelo = 0
  let abrir!: () => void
  const barrera = new Promise<void>(resolve => { abrir = resolve })
  let referenciaDurante: unknown
  respuesta = {
    ok: true, status: 200, statusText: 'OK',
    text: async () => {
      enVuelo++
      referenciaDurante = VaultScraper.prototype.scrape
      if (enVuelo === 2) abrir()
      await barrera
      return html
    },
  }
  try {
    const a = new VaultScraper()
    const b = new VaultScraper()
    const [da, db] = await Promise.all([a.scrape(), b.scrape()])
    assert.equal(enVuelo, 2)
    assert.equal(referenciaDurante, scrapeAntes)
    assert.equal(VaultScraper.prototype.scrape, scrapeAntes)
    assert.equal(calls.length, 2)
    assert.ok(calls.every(c => c.url === 'https://wiki.warframe.com/w/Prime_Vault'))
    const esperado = [
      ...['Excalibur Prime', 'Lato Prime', 'Skana Prime'].map(name => ({ name, vaulted: true })),
      { name: 'Ash Prime', vaulted: true, vaultDate: '2017-05-30', estimatedVaultDate: '2017-05-30' },
      { name: 'Nyx Prime', vaulted: true, vaultDate: '2016-08-23', estimatedVaultDate: '2016-08-23' },
      { name: 'Citrine Prime', vaulted: false },
      { name: 'Braton Prime', vaulted: false },
    ]
    assert.deepEqual(da, esperado)
    assert.deepEqual(db, esperado)
  } finally { respuesta = previa }
})
