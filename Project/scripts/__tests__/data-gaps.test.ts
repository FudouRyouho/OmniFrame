/**
 * @domain Tooling / Datos faltantes
 *
 * Un dato que falta no frena al resto, pero tampoco puede faltar en silencio (#102).
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { findDataGaps, readOverrides, reportDataGaps, type OverrideFiles } from '../pipeline/data-gaps.ts'
import { createSourceChangeAuditReport, writeSourceChangeAuditReport } from '../pipeline/source-change-audit.ts'

type Artifacts = Parameters<typeof findDataGaps>[1]

const DATA = fileURLToPath(new URL('../../public/data', import.meta.url))
const ABILITY = '/Lotus/Powersuits/PowersuitAbilities/HookAbility'

const artifacts = (changes: object = {}) =>
  ({
    warframes: [{ name: 'Valkyr', abilities: [{ unique_name: '/Lotus/Powersuits/Berserker/Abilities/HookAbility' }] }],
    weapons: [{ unique_name: '/gun', name: 'Lanka', stats: { attacks: [{ name: 'Charged Shot' }] } }],
    archwingWeapons: [], mods: [{ unique_name: '/mod' }], arcanes: [], passivesDb: { '/passive': {} }, enemies: [],
    ...changes,
  }) as unknown as Artifacts

const overrides = (changes: Partial<OverrideFiles> = {}): OverrideFiles => ({
  'weapon-stats': { '/gun': { _name: 'Lanka', attacks: { 'Charged Shot': { punch_through: 5 } } }, _PENDIENTE: { attacks: { X: {} } } },
  'mod-stats': { $schema: 'x', '/mod': { name: 'Mod' } },
  'arcane-stats': {}, 'enemy-stats': {}, 'passives-stats': { '/passive': {} },
  'incarnon-evolutions': { lanka: { weapons: '/gun' } },
  'ability-stats': { [ABILITY]: { name: 'Hook', groups: [{ stats: [] }] } },
  ...changes,
})

let dir: string | undefined
afterEach(() => {
  vi.restoreAllMocks()
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = undefined
})

describe('datos faltantes', () => {
  it('sin faltantes no informa nada; las notas del override no cuentan', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const gaps = findDataGaps(overrides(), artifacts())
    reportDataGaps(gaps)
    expect(gaps).toEqual([])
    expect(warn).not.toHaveBeenCalled()
  })

  it('nombra el arma y el ataque que un override corrige y ya no existe', () => {
    const weapon = { unique_name: '/gun', name: 'Lanka', stats: { attacks: [{ name: 'Uncharged Shot' }] } }
    expect(findDataGaps(overrides(), artifacts({ weapons: [weapon] }))).toEqual([
      { kind: 'override-without-attack', file: 'weapon-stats.override.json', id: '/gun', name: 'Lanka — Charged Shot' },
    ])
  })

  it('informa todos los ítems perdidos, no sólo el primero', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const gaps = findDataGaps(overrides(), artifacts({ weapons: [], mods: [], passivesDb: {} }))
    expect(gaps.map((gap) => `${gap.file} ${gap.name}`)).toEqual([
      'weapon-stats.override.json Lanka', 'mod-stats.override.json Mod', 'passives-stats.override.json passive',
      'incarnon-evolutions.override.json lanka',
    ])
    reportDataGaps(gaps)
    const output = warn.mock.calls.flat().join('\n')
    for (const gap of gaps) expect(output).toContain(`${gap.name} (${gap.file})`)
  })

  it('informa una sola vez la habilidad sin ficha que comparten varios warframes', () => {
    const shared = { abilities: [{ unique_name: '/Lotus/Powersuits/New/Abilities/NewAbility' }] }
    const gaps = findDataGaps(overrides(), artifacts({ warframes: [{ name: 'New', ...shared }, { name: 'New Prime', ...shared }] }))
    expect(gaps.map((gap) => gap.name)).toEqual(['New — NewAbility'])
  })

  it('una ficha sin stats se informa aparte, con el nombre de la habilidad', () => {
    const gaps = findDataGaps(overrides({ 'ability-stats': { [ABILITY]: { name: 'Hook', groups: [] } } }), artifacts())
    expect(gaps).toEqual([
      {
        kind: 'ability-without-stats', file: 'ability-stats.override.json',
        id: '/Lotus/Powersuits/Berserker/Abilities/HookAbility', name: 'Valkyr — Hook',
      },
    ])
  })

  it('con los datos reales, todo override de arma encuentra su ataque y toda habilidad su ficha', async () => {
    const read = async (name: string) => JSON.parse(await readFile(path.join(DATA, `${name}.json`), 'utf8'))
    const [warframes, weapons, archwingWeapons, mods, arcanes, passivesDb, enemies] = await Promise.all(
      ['warframes', 'weapons', 'archwing-weapons', 'mods', 'arcanes', 'passives', 'enemies'].map(read),
    )
    const gaps = findDataGaps(await readOverrides(DATA), { warframes, weapons, archwingWeapons, mods, arcanes, passivesDb, enemies })
    expect(gaps.filter((gap) => gap.file === 'weapon-stats.override.json' || gap.kind === 'ability-without-entry')).toEqual([])
  })

  it('un override ilegible es un error que nombra el archivo', async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'data-gaps-'))
    for (const [name, value] of Object.entries(overrides())) writeFileSync(path.join(dir, `${name}.override.json`), JSON.stringify(value))
    await expect(readOverrides(dir)).resolves.toEqual(overrides())
    writeFileSync(path.join(dir, 'mod-stats.override.json'), '{')
    await expect(readOverrides(dir)).rejects.toThrow(/mod-stats\.override\.json/)
  })

  it('el informe versionado guarda los faltantes y los nombres de lo que se fue', async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'data-gaps-'))
    const reportFilePath = path.join(dir, 'report.json')
    const entry = (name: string) => ({ uniqueName: `/${name}`, name, kind: 'mod', category: 'Mods', payload: {} })
    const dataGaps = findDataGaps(overrides(), artifacts({ mods: [] }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const first = await createSourceChangeAuditReport({ reportFilePath, sourceItems: [], generatedEntries: [entry('A'), entry('B')], dataGaps })
    await writeSourceChangeAuditReport(reportFilePath, first)
    const second = await createSourceChangeAuditReport({ reportFilePath, sourceItems: [], generatedEntries: [entry('A')], dataGaps })
    expect(first.delta.removedNames).toEqual([])
    expect(second.delta).toMatchObject({ removedItems: 1, removedNames: ['B'], possibleChanges: 1 })
    expect(second.dataGaps).toEqual(dataGaps)
  })
})
