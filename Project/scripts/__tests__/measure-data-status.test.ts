/**
 * @domain Tooling / Estado de los datos
 *
 * Un medidor que cuenta de más es peor que no tenerlo: lo que se prueba es que lo parcial, lo que falta y
 * lo que el motor no lee nunca sumen como hecho.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { groupByName, summarizeEffects } from '../data-status/effects.ts'
import { imageStatus, measureDataStatus, missingFieldsOf, type DataStatus } from '../data-status/measure.ts'
import { renderMarkdown } from '../data-status/render.ts'

const PROJECT = fileURLToPath(new URL('../../', import.meta.url))
const known = { upgrade_type: 'WEAPON_ADD_DAMAGE', base_value: [10, 20] }
const unknown = { upgrade_type: 'WEAPON_SYNDICATE_POWER', base_value: 1 }
const untranslated = { upgrade_type: null, base_value: 5 }

let folder: string | undefined
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true })
  folder = undefined
})

describe('efectos traducidos', () => {
  it('distingue entero, parcial y sin traducir', () => {
    expect(summarizeEffects([known])).toEqual({ translation: 'full', isUsable: true, unrecognizedTokens: [] })
    expect(summarizeEffects([known, untranslated])).toMatchObject({ translation: 'partial', isUsable: false })
    expect(summarizeEffects([untranslated]).translation).toBe('none')
    expect(summarizeEffects([]).translation).toBe('none')
  })

  it('es parcial si el texto del juego nombra más efectos que el override', () => {
    expect(summarizeEffects([known], 2)).toMatchObject({ translation: 'partial', isUsable: false })
  })

  it('un token que el motor no reconoce está traducido, pero no se puede usar', () => {
    expect(summarizeEffects([known, unknown])).toEqual({
      translation: 'full', isUsable: false, unrecognizedTokens: ['WEAPON_SYNDICATE_POWER'],
    })
  })

  it('un token sin valor tampoco se puede usar', () => {
    expect(summarizeEffects([{ ...known, base_value: null }])).toMatchObject({ translation: 'full', isUsable: false })
  })
})

describe('filas y campos', () => {
  it('agrupa las versiones con el mismo nombre', () => {
    expect(groupByName([{ name: 'a', id: 1 }, { name: 'b', id: 2 }, { name: 'a', id: 3 }]).map((rows) => rows.length)).toEqual([2, 1])
  })

  it('un cero es un valor; null, vacío y ausente son faltantes', () => {
    const items = [{ stats: { shield: 0 }, tags: ['x'] }, { stats: { shield: null }, tags: [] }, { tags: ['x'] }]
    expect(missingFieldsOf(items, () => ['stats.shield', 'tags'])).toEqual({
      checked: 3, incomplete: 2, missingFields: { 'stats.shield': 2, tags: 1 },
    })
  })

  it('nombra las imágenes que no están, y sin carpeta dice que no midió', () => {
    folder = mkdtempSync(path.join(tmpdir(), 'images-'))
    writeFileSync(path.join(folder, 'a.png'), '')
    const items = [{ name: 'A', image_name: 'a.png' }, { name: 'B', image_name: 'b.png' }, { name: 'C' }]
    expect(imageStatus(items, folder)).toEqual({ total: 3, missing: ['B (b.png)', 'C (sin imagen)'] })
    expect(imageStatus(items, path.join(folder, 'nada'))).toEqual({ total: 3, missing: null })
  })
})

describe('medición del dataset', () => {
  let status: DataStatus
  const domain = (id: string) => status.domains.find((candidate) => candidate.id === id)!
  const mod = (name: string) => status.mods.find((entry) => entry.name === name)

  beforeAll(async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    status = await measureDataStatus({ images: path.join(tmpdir(), 'sin-imagenes') })
    warn.mockRestore()
  }, 180_000)

  it('cada columna suma su total y nada supera al suyo', () => {
    for (const { id, translation, adoption, complete, rows, count } of status.domains) {
      if (translation) expect(translation.full + translation.partial + translation.none, id).toBe(translation.withEffects)
      if (adoption) {
        expect(adoption.computed + adoption.conditional + adoption.none, id).toBe(adoption.measured)
        expect(adoption.partial, id).toBeLessThanOrEqual(adoption.computed + adoption.conditional)
      }
      expect(complete.incomplete, id).toBeLessThanOrEqual(complete.checked)
      expect(Math.min(rows, count), id).toBeGreaterThan(0)
    }
  })

  it('responde lo mismo que la app sobre mods conocidos', () => {
    expect(mod('Serration')).toMatchObject({ inModel: true, isOffered: true, translation: 'full', support: 'computed', isPartial: false })
    expect(mod('Scattered Justice')).toMatchObject({ support: 'computed', isPartial: true })
    expect(mod('Bane Of Grineer')).toMatchObject({ translation: 'full', support: 'none' })
  })

  it('lo que está fuera del modelo no mueve ningún número y sigue en el total', () => {
    const outside = status.mods.filter(({ inModel, hasEffects }) => !inModel && hasEffects)
    expect(outside.length).toBeGreaterThan(0)
    expect(outside.every(({ support }) => support === 'none')).toBe(true)
    expect(domain('mods').adoption!.measured).toBe(status.mods.filter(({ hasEffects }) => hasEffects).length)
  })

  it('un dataset que el motor no lee queda en cero, no sin medir', () => {
    for (const id of ['passives', 'vehicles', 'archwing-weapons']) {
      expect(domain(id).adoption).toMatchObject({ computed: 0, conditional: 0, none: domain(id).count })
    }
  })

  it('la tabla escribe esos números y marca lo que no se midió', () => {
    const lines = renderMarkdown({ ...status, measuredAt: '2026-01-01', commit: 'abc1234' }).split('\n')
    expect(lines[0]).toContain('`abc1234`')
    const row = lines.find((line) => line.startsWith('| Mods |'))!
    const { translation, count, rows } = domain('mods')
    expect(row).toContain(`${count} (${rows} filas)`)
    expect(row).toContain(`${translation!.full} de ${translation!.withEffects}`)
    expect(row).toContain('sin medir')
  })
})

describe('CLI', () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', './scripts/data-status/register-aliases.mjs', 'scripts/measure-data-status.ts', ...args], {
      cwd: PROJECT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    })

  it('corre con Node solo y escribe JSON', () => {
    const { status: code, stdout, stderr } = run('--json')
    expect(code, stderr).toBe(0)
    expect(JSON.parse(stdout).domains).toHaveLength(13)
  }, 180_000)

  it('rechaza una opción que no conoce', () => {
    expect(run('--nada').status).not.toBe(0)
  }, 60_000)
})
