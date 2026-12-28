import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import StanceScraper from './StanceScraper.mjs'

afterEach(() => mock.restoreAll())

async function scrape(lua) {
  mock.method(globalThis, 'fetch', async () => new Response(`<textarea id="wpTextbox1">${lua}</textarea>`))
  return new StanceScraper().scrape()
}

test('keeps the damage per impact of the first neutral hit of each weapon type', async () => {
  const stances = await scrape(`return {
    Scythe = { WeaponType = "Scythe", Neutral = { Attacks = { { Dmg = { 200 }, Hits = { 1 } }, { Dmg = { 100 }, Hits = { 1 } } } } },
    Rapier = { WeaponType = "Rapier", Neutral = { Attacks = { { Dmg = { 50 }, Hits = { 2 } } } } },
    ["Reaping Spiral"] = { WeaponType = "Scythe", Neutral = { Attacks = { { Dmg = { 999 }, Hits = { 1 } } } } },
    Bayonet = { WeaponType = "Bayonet", Slide = { Attacks = { { Dmg = { 200 }, Hits = { 1 } } } } },
  }`)
  assert.deepEqual(stances, { Scythe: { stancelessMultiplier: 2 }, Rapier: { stancelessMultiplier: 0.5 } })
})

test('fails instead of publishing nothing when the module has no weapon type combos', async () => {
  await assert.rejects(scrape('return { ["Reaping Spiral"] = { WeaponType = "Scythe" } }'), /no weapon type combo/)
})
