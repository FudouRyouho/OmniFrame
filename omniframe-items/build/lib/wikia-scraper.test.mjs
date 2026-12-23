// Run with tsx. Needs no network: the module downloads and the image lookup are faked.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import https from 'node:https'

const { default: WikiaDataScraper, readImageUrls, imageQueryUrl } = await import('../../harvest/build/wikia/WikiaDataScraper.ts')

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

// The image lookup goes through node-fetch, which `fakeWiki` does not reach: its DNS resolution is made to fail.
test('a failed image lookup fails the scrape', async (t) => {
  fakeWiki(t, { module: 'return { A = { Name = "A", Image = "a.png" } }' })
  const request = https.request
  const lookup = (_host, _options, done) => done(new Error('simulated outage'))
  t.mock.method(https, 'request', (options, ...rest) => request({ ...options, lookup }, ...rest))
  await assert.rejects(scraper().scrape(), /wiki\.warframe\.com\/api\.php.*simulated outage/)
})

const answer = (pages, extra = {}) => ({ batchcomplete: '', query: { pages }, ...extra })
const found = { 1: { title: 'File:a.png', imageinfo: [{ url: 'https://x/a.png' }] } }

test('image answers give one URL per file the wiki has, and skip the ones it does not', () => {
  assert.deepEqual(readImageUrls(
    [answer({ ...found, '-1': { title: 'File:none.png', missing: '' } })],
    [['File:a.png', 'File:none.png']],
  ), {
    'a.png': 'https://x/a.png',
  })
})

for (const [name, body] of [
  ['an API error', { error: { code: 'ratelimited' } }],
  ['a truncated answer', answer(found, { continue: { iistart: 'x' } })],
  ['an answer without pages', { batchcomplete: '' }],
  ['an existing file without its URL', answer({ 2: { title: 'File:b.png' } })],
]) {
  test(`${name} fails instead of losing images`, () => {
    assert.throws(() => readImageUrls([body], [['File:a.png']]), /Image URL answer incomplete/)
  })
}

test('a requested title that the wiki did not answer for fails', () => {
  assert.throws(() => readImageUrls([answer(found)], [['File:a.png', 'File:b.png']]), /no answer for File:b\.png/)
})

test('a title the wiki normalised counts as answered', () => {
  const body = answer(found)
  body.query.normalized = [{ from: 'File:a_.png', to: 'File:a.png' }]
  assert.doesNotThrow(() => readImageUrls([body], [['File:a_.png']]))
})

test('file names with reserved characters reach the wiki whole', () => {
  const titles = ['File:Ack&Brunt.png', 'File:A+B #1.png', 'File:c.png']
  assert.equal(new URL(imageQueryUrl(titles)).searchParams.get('titles'), titles.join('|'))
})
