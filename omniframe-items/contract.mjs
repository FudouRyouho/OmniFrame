// What the pipeline requires from its inputs (#121). One place, independent of how the harvest parsers
// are organised. A required shape lists only the fields our code reads and that were present in every
// record when measured (see INPUTS.md).
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'

const ITEM_FIELDS = ['uniqueName', 'name', 'category']

/** Categories the raw harvest emits and the loader requires. */
export const CATEGORIES = [
  'Primary', 'Secondary', 'Melee', 'Misc', 'SentinelWeapons',
  'Arch-Gun', 'Arch-Melee',
  'Archwing', 'Railjack',
  'Warframes',
  'Pets', 'Sentinels',
  'Mods', 'Arcanes',
  'Enemy',
  'Node',
]

export const CATEGORY_SHAPE = { container: 'array', fields: ITEM_FIELDS }

/** Wiki caches: `data/<name>.json`, written by `pnpm run build`. */
export const WIKI_SHAPES = {
  abilities: { container: 'array', fields: ['name'] },
  weapons: { container: 'object', fields: ['weaponClass'] },
  mods: { container: 'object', fields: ['maxRank'] },
  warframes: { container: 'object', fields: ['energy', 'initialEnergy', 'maxRank', 'playstyle', 'themes'] },
  arcanes: { container: 'object', fields: ['upgradeTypes'] },
  enemies: { container: 'object', fields: ['wikiFaction'] },
  stances: { container: 'object', fields: ['stancelessMultiplier'] },
}

export class InputError extends Error {
  constructor(problem, file, command) {
    super(`${problem}: ${file}. Run \`${command}\` in omniframe-items/.`)
    this.name = 'InputError'
    // The message is the whole diagnosis: a stack trace would bury it.
    this.stack = `${this.name}: ${this.message}`
  }
}

function parse(file, command) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return undefined
    throw new InputError(`Unreadable input (${error.code})`, file, command)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new InputError('Input is not valid JSON', file, command)
  }
}

export function readRequired(file, shape, command) {
  const data = parse(file, command)
  if (data === undefined) throw new InputError('Missing input', file, command)
  return checkShape(data, shape, file, command)
}

export function checkShape(data, { container, fields }, file, command) {
  const isList = Array.isArray(data)
  if (data === null || typeof data !== 'object' || isList !== (container === 'array')) {
    throw new InputError(`Input has the wrong shape, expected an ${container}`, file, command)
  }
  const records = isList ? data : Object.values(data)
  if (records.length === 0) throw new InputError('Input has zero records', file, command)
  for (const field of fields) {
    const missing = records.filter((record) => record?.[field] === undefined).length
    if (missing) {
      throw new InputError(`Input has ${missing} of ${records.length} records without \`${field}\``, file, command)
    }
  }
  return data
}

/** An optional input may be absent, and says so; present but broken still fails. */
export function readOptional(file, fallback, command) {
  const data = parse(file, command)
  if (data !== undefined) return data
  console.warn(`⚠️  omniframe-items: optional input not found: ${file}`)
  return fallback
}

/**
 * All or nothing: every file is written aside first and only then swapped in, so a failure while
 * writing leaves the previous files as they were. The swaps themselves are not one atomic step.
 */
export function writeAll(files) {
  const staged = files.map(([file, content]) => [`${file}.tmp`, file, content])
  try {
    for (const [temp, , content] of staged) writeFileSync(temp, content)
    for (const [temp, file] of staged) renameSync(temp, file)
  } finally {
    for (const [temp] of staged) rmSync(temp, { force: true })
  }
}

/** Raw inputs that are empty on purpose. */
export const EMPTY_ON_PURPOSE = { 'wikia.ducats': 'the trimmed scraper does not request ducats' }

/** Zero records is a failure. Takes the raw harvest inputs by name, before they are parsed. */
export function checkRawInputs(inputs) {
  for (const [name, data] of Object.entries(inputs)) {
    if (EMPTY_ON_PURPOSE[name]) continue
    const count = data && typeof data === 'object' ? Object.keys(data).length : 0
    if (!count) throw new InputError('Input has zero records', name, 'pnpm run build:raw')
  }
}

/** What the parser produced, checked before any of it is written. `Enemy` is a copied snapshot. */
export function checkCategories(categories) {
  for (const name of CATEGORIES) {
    if (name === 'Enemy') continue
    const file = `${name}.json`
    if (!categories[name]) throw new InputError('Missing input', file, 'pnpm run build:raw')
    checkShape(categories[name], CATEGORY_SHAPE, file, 'pnpm run build:raw')
  }
}
