// Run with tsx. Needs no network: the module downloads are faked and everything else must fail.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { default: WikiaDataScraper } = await import('../../harvest/build/wikia/WikiaDataScraper.ts')

const page = (lua) => new Response(`<textarea id="wpTextbox1">${lua}</textarea>`)
const things = 'return { A = { Name = "A" } }'

function fakeWiki(t, { blueprints = 'return { Blueprints = {} }', module = things } = {}) {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const source = String(url).includes('Blueprints') ? blueprints : module
    if (source === null) throw new TypeError('fetch failed')
    return page(source)
  })
}

const scraper = (transform = async (thing) => ({ name: thing.Name })) =>
  new WikiaDataScraper('https://example.test/Module:Things', 'Thing', transform)

// Order matters: the blueprints are cached after their first successful load.
test('a failed blueprints download fails the scrape', async (t) => {
  fakeWiki(t, { blueprints: null })
  await assert.rejects(scraper().scrape(), /Module:Blueprints/)
})

test('a transform error fails the scrape instead of returning part of the data', async (t) => {
  fakeWiki(t)
  await assert.rejects(
    scraper(async () => {
      throw new Error('bad thing')
    }).scrape(),
    /bad thing/,
  )
})

test('a scrape that yields nothing fails', async (t) => {
  fakeWiki(t)
  await assert.rejects(scraper(async () => undefined).scrape(), /scraped no Thing/)
})

test('a healthy scrape returns the transformed things', async (t) => {
  fakeWiki(t)
  assert.deepEqual(await scraper().scrape(), [{ name: 'A' }])
})

test('a failed image lookup fails the scrape', { skip: !process.env.OFFLINE }, async (t) => {
  fakeWiki(t, { module: 'return { A = { Name = "A", Image = "a.png" } }' })
  await assert.rejects(scraper().scrape(), /wiki\.warframe\.com\/api\.php/)
})
