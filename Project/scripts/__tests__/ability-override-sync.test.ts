/**
 * @domain Tooling / Corpus de habilidades
 *
 * El override sale de las fichas de `references/game-ui/` (#224): regenerarlo sobre una copia no tiene que
 * cambiar nada. Si falla, correr `pnpm run apply:ability` con la ficha tocada, o llevar a la ficha lo que
 * se editó a mano en el JSON.
 */
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PROJECT = path.resolve(__dirname, '../..')
const SCRIPT = path.join(PROJECT, 'scripts/apply-ability-md.ts')
const OVERRIDE = 'public/data/ability-stats.override.json'
const CARDS = path.resolve(PROJECT, '../references/game-ui')

const read = (file: string) => JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, unknown>

/** Aplica las fichas sobre una copia del override y devuelve cómo quedó. */
function regenerate(cards: string[]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ability-override-'))
  try {
    fs.mkdirSync(path.join(dir, 'public/data'), { recursive: true })
    fs.copyFileSync(path.join(PROJECT, OVERRIDE), path.join(dir, OVERRIDE))
    // `tsx` resuelto desde el proyecto: el script corre parado en la copia, donde no hay `node_modules`.
    const run = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), SCRIPT, ...cards], {
      cwd: dir,
      encoding: 'utf-8',
    })
    if (run.status !== 0) throw new Error(`apply-ability-md.ts falló (${run.status}):\n${run.stderr}`)
    return read(path.join(dir, OVERRIDE))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

const cards = fs.readdirSync(CARDS).filter((name) => name.endsWith('.md')).map((name) => path.join(CARDS, name))

/** Las habilidades que difieren, para que el fallo las nombre en vez de volcar el archivo. */
function drift(next: Record<string, unknown>, current: Record<string, unknown>) {
  return [...new Set([...Object.keys(next), ...Object.keys(current)])]
    .filter((key) => JSON.stringify(next[key]) !== JSON.stringify(current[key]))
}

describe('el override de habilidades y sus fichas', () => {
  const current = read(path.join(PROJECT, OVERRIDE))

  it('no difieren, y el README de las fichas no cuenta como una', () => {
    expect(cards.some((card) => card.endsWith('README.md'))).toBe(true)
    expect(drift(regenerate(cards), current)).toEqual([])
  }, 120_000)
})
