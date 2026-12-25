import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * El engine calcula con `mod-stats.override.json` y la ficha muestra el texto de DE: si DE cambia un
 * valor, los dos se separan en silencio. Se comparan sólo las líneas cuyo texto coincide con la
 * etiqueta del override. El signo no: el override lo lleva en el valor y el texto, en la etiqueta.
 */
interface ModOverride {
  name: string
  stats: { label: string; values: { base_value: number | number[] | null }[] }[]
}
interface ModData {
  unique_name: string
  stats: { level_stats?: { stats: string[] }[] | null }
}

const read = (file: string) => JSON.parse(readFileSync(new URL(`../../public/data/${file}`, import.meta.url), 'utf8'))

/** Overrides redondean a un decimal; DE publica algunos rangos con más. */
const ROUNDING = 0.11
const plain = (text: string) => text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
const linesOf = (stats: string[]) => stats.flatMap((stat) => stat.split(/\\n|\n/)).map(plain).filter(Boolean)
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Valores por rango que publica DE para esa etiqueta, o `null` si ninguna línea coincide en todos. */
function officialValues(label: string, levels: string[][]): number[] | null {
  const pattern = new RegExp(`^${plain(label).split('|val1|').map(escapeRegExp).join('([\\d.,]+)')}$`)
  for (let line = 0; line < levels[0].length; line++) {
    const matches = levels.map((lines) => lines[line]?.match(pattern))
    if (matches.every((match) => match?.[1])) return matches.map((match) => Number(match![1].replaceAll(',', '')))
  }
  return null
}

function compareWithOfficial(overrides: Record<string, ModOverride>, mods: ModData[]) {
  let compared = 0
  const stale: string[] = []
  for (const mod of mods) {
    const levels = (mod.stats.level_stats ?? []).map((level) => linesOf(level.stats))
    if (!levels.length) continue
    for (const { label, values } of overrides[mod.unique_name]?.stats ?? []) {
      const base = values.length === 1 ? values[0].base_value : null
      const official = base === null ? null : officialValues(label, levels)
      if (!official) continue
      compared++
      const own = [base!].flat()
      if (own.length !== official.length || own.some((value, rank) => Math.abs(Math.abs(value) - official[rank]) > ROUNDING)) {
        stale.push(`${overrides[mod.unique_name].name} — ${label}: ${own.at(-1)} ≠ ${official.at(-1)}`)
      }
    }
  }
  return { compared, stale }
}

describe('valores de los overrides de mods contra el texto de DE', () => {
  const override = (base_value: number[]) => ({ '/X': { name: 'Mod', stats: [{ label: '-|val1|% Impact', values: [{ base_value }] }] } })
  const mods = [{ unique_name: '/X', stats: { level_stats: [{ stats: ['-10% <DT_IMPACT_COLOR>Impact'] }, { stats: ['-20% <DT_IMPACT_COLOR>Impact'] }] } }]

  it('detecta un valor viejo en cualquier rango y no confunde el signo', () => {
    expect(compareWithOfficial(override([-10, -20]), mods)).toEqual({ compared: 1, stale: [] })
    expect(compareWithOfficial(override([-5, -20]), mods).stale).toHaveLength(1)
  })

  it('con los datos reales, el engine calcula con el número que muestra la ficha', () => {
    const { compared, stale } = compareWithOfficial(read('mod-stats.override.json'), read('mods.json'))
    // Que la comparación no quede vacía si cambia el formato del texto.
    expect(compared).toBeGreaterThan(800)
    expect(stale).toEqual([])
  })

  // U45 added a second effect to these mods (#148): the engine needs both lines, not only the physical one.
  it.each([
    ['Buzz Kill', 'WEAPON_ADD_STATUS_DURATION'],
    ['Fanged Fusillade', 'WEAPON_ADD_STATUS_DURATION'],
    ['Maim', 'WEAPON_ADD_STATUS_DURATION'],
    ['Sweeping Serration', 'WEAPON_ADD_STATUS_DURATION'],
    ['Crash Course', 'WEAPON_ADD_DAMAGE'],
    ['Full Contact', 'WEAPON_ADD_DAMAGE'],
    ['Pummel', 'WEAPON_ADD_DAMAGE'],
    ['Collision Force', 'WEAPON_ADD_DAMAGE'],
    ['Rending Strike', 'WEAPON_ADD_PUNCTURE_DAMAGE'],
  ])('%s declares its second effect as %s, with the published values', (name, token) => {
    const overrides: Record<string, ModOverride> = read('mod-stats.override.json')
    const [id, entry] = Object.entries(overrides).find(([, mod]) => mod.name === name)!
    const official: ModData = read('mods.json').find((mod: ModData) => mod.unique_name === id)
    const tokens = entry.stats.flatMap((stat) => stat.values.map((value) => (value as { upgrade_type?: string }).upgrade_type))

    expect(tokens).toContain(token)
    expect(compareWithOfficial({ [id]: entry }, [official])).toEqual({ compared: 2, stale: [] })
  })
})
