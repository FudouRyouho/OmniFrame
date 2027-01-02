import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import WeaponScraper from './WeaponScraper.mjs'

afterEach(() => mock.restoreAll())

const weapon = (InternalName, Slot, Class, [MinSpread, MaxSpread]) => ({
  InternalName, Slot, Class, Attacks: [{ AttackName: 'Normal Attack', MinSpread, MaxSpread }],
})

const toLua = (value) => {
  if (Array.isArray(value)) return `{ ${value.map(toLua).join(', ')} }`
  if (value && typeof value === 'object') {
    return `{ ${Object.entries(value).map(([key, v]) => `[${JSON.stringify(key)}] = ${toLua(v)}`).join(', ')} }`
  }
  return JSON.stringify(value)
}

// Serves each submodule as the wiki does: the Lua source inside the edit page.
async function scrape(submodules) {
  mock.method(globalThis, 'fetch', async (url) => {
    const name = String(url).match(/data\/(\w+)/)[1]
    const source = `return ${toLua(submodules[name] ?? {})}`
    return new Response(`<textarea id="wpTextbox1">${source}</textarea>`)
  })
  const warn = mock.method(console, 'warn', () => {})
  const weapons = await new WeaponScraper().scrape()
  return { weapons, warnings: warn.mock.calls.map((call) => call.arguments.join(' ')) }
}

const expected = (weaponClass, min, max) => ({ weaponClass, attackSpread: { 'Normal Attack': { min, max } } })

test('an archgun keeps its Archwing variant, not the Atmosphere one', async () => {
  const { weapons, warnings } = await scrape({
    archwing: {
      Cyngas: weapon('/Cyngas', 'Archgun', 'Archgun', [0, 8]),
      'Cyngas (Atmosphere)': weapon('/Cyngas', 'Archgun (Atmosphere)', 'Rifle', [0, 6]),
      'Prisma Dual Decurions': weapon('/PrismaDecurions', 'Archgun', 'Archgun', [0.5, 12]),
      'Prisma Dual Decurions (Atmosphere)': weapon('/PrismaDecurions', 'Archgun (Atmosphere)', 'Dual Pistols', [0, 0]),
    },
  })
  assert.deepEqual(weapons, {
    '/Cyngas': expected('Archgun', 0, 8),
    '/PrismaDecurions': expected('Archgun', 0.5, 12),
  })
  assert.deepEqual(warnings, [])
})

test('the variant does not depend on the name that sorts last', async () => {
  const { weapons } = await scrape({
    archwing: {
      'A (Atmosphere)': weapon('/Gun', 'Archgun (Atmosphere)', 'Rifle', [1, 2]),
      Z: weapon('/Gun', 'Archgun', 'Archgun', [3, 4]),
    },
  })
  assert.deepEqual(weapons, { '/Gun': expected('Archgun', 3, 4) })
})

test('a kitgun chamber keeps Secondary and a bayonet keeps Primary', async () => {
  const { weapons, warnings } = await scrape({
    modular: {
      'Catchmoon (Primary)': weapon('/Catchmoon', 'Primary', 'Shotgun', [3, 6]),
      'Catchmoon (Secondary)': weapon('/Catchmoon', 'Secondary', 'Pistol', [12, 22]),
    },
    melee: { 'Vinquibus (Melee)': weapon('/Vinquibus', 'Melee', 'Bayonet', [9, 9]) },
    primary: { 'Vinquibus (Primary)': weapon('/Vinquibus', 'Primary', 'Rifle', [2, 5]) },
  })
  assert.deepEqual(weapons, {
    '/Catchmoon': expected('Pistol', 12, 22),
    '/Vinquibus': expected('Rifle', 2, 5),
  })
  assert.deepEqual(warnings, [])
})

test('the Atmosphere variant is used when it is the only one', async () => {
  const { weapons } = await scrape({
    archwing: { 'Corvas Prime (Atmosphere)': weapon('/CorvasPrime', 'Archgun (Atmosphere)', 'Shotgun', [0, 0]) },
  })
  assert.deepEqual(weapons, { '/CorvasPrime': expected('Shotgun', 0, 0) })
})

test('a repetition the rule cannot settle keeps the first and is reported when values differ', async () => {
  const { weapons, warnings } = await scrape({
    archwing: {
      Corvas: weapon('/Corvas', 'Archgun', 'Archgun', [0, 0]),
      'Corvas Prime': weapon('/Corvas', 'Archgun', 'Archgun', [1, 2]),
      Mystery: weapon('/Mystery', 'Primary', 'Rifle', [1, 1]),
      'Mystery (New)': weapon('/Mystery', 'Brand New Slot', 'Rifle', [2, 2]),
    },
  })
  assert.deepEqual(weapons['/Corvas'], expected('Archgun', 0, 0))
  assert.deepEqual(weapons['/Mystery'], expected('Rifle', 1, 1))
  assert.equal(warnings.length, 2)
  assert.match(warnings[0], /\/Corvas.*Corvas.*Corvas Prime/)
  assert.match(warnings[1], /\/Mystery.*Mystery.*Mystery \(New\)/)
})

test('a tie with equal values is not reported', async () => {
  const { warnings } = await scrape({
    archwing: {
      Corvas: weapon('/Corvas', 'Archgun', 'Archgun', [0, 0]),
      'Corvas Prime': weapon('/Corvas', 'Archgun', 'Archgun', [0, 0]),
    },
  })
  assert.deepEqual(warnings, [])
})

test('a weapon carries the family the wiki files its variants under', async () => {
  const { weapons } = await scrape({
    secondary: { 'Mk1-Furis': { ...weapon('/Mk1Furis', 'Secondary', 'Dual Pistols', [1, 2]), Family: 'Furis' } },
  })
  assert.equal(weapons['/Mk1Furis'].variantFamily, 'Furis')
})
