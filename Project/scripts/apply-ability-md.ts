#!/usr/bin/env tsx
/**
 * apply-ability-md.ts
 * Parsea uno o más .md de references/game-ui/ y aplica el resultado
 * a ability-stats.override.json, preservando name/description/image_name.
 *
 * Uso:
 *   tsx scripts/apply-ability-md.ts references/game-ui/Chroma.md
 *   tsx scripts/apply-ability-md.ts references/game-ui/Chroma.md references/game-ui/Ember.md
 *   tsx scripts/apply-ability-md.ts references/game-ui/*.md
 */

import fs   from 'node:fs'
import path from 'node:path'

// ── Types (inline — sin depender de src/) ─────────────────────────────────────

interface AbilityStatEntry {
  label: string
  base_value: number | [number, number]
  upgrade_by?: string
  /** Uno o varios nodos destino — un renglón de la UI puede cubrir N stats. */
  upgrade_type?: string | string[]
  damage_split?: Record<string, number>
  status_chance?: number
  extra_hit?: { status: string; melee?: number }
  cap?: number | number[]
  helminth_base?: number
  forced_procs?: string[]
  bonus?: boolean
}

// `exclusive` se deriva del nivel de header (`###` = grupo exclusivo, `references/game-ui/
// README.md:16-17`) — ver el branch de abajo. `default_active` sigue sin derivarse: no hay señal en
// la fuente que lo distinga (a diferencia de `###`/`####`), a diferencia de `@shared/types/ability.ts`
// que sí declara el campo.
interface AbilityGroup {
  id?: string
  label?: string
  exclusive?: boolean
  stats: AbilityStatEntry[]
}

type ParsedOutput = Record<string, { groups: AbilityGroup[] }>

type OverrideEntry = {
  name?: string
  description?: string
  image_name?: string
  groups?: AbilityGroup[]
}

// ── Token aliases ─────────────────────────────────────────────────────────────

const UPGRADE_BY_ALIASES: Record<string, string> = {
  STRENGTH:   'AVATAR_ABILITY_STRENGTH',
  RANGE:      'AVATAR_ABILITY_RANGE',
  DURATION:   'AVATAR_ABILITY_DURATION',
  EFFICIENCY: 'ENERGY_COST',
  DRAIN:      'ENERGY_DRAIN',
}

function resolveUpgradeBy(token: string): string {
  return UPGRADE_BY_ALIASES[token] ?? token
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseEuNumber(s: string): number {
  return parseFloat(s.replace(/\./g, '').replace(',', '.'))
}

function toKebab(s: string): string {
  return s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
}

// ── Stat line parser ──────────────────────────────────────────────────────────

function parseStat(line: string): AbilityStatEntry | null {
  const importantMatch = line.match(/\/\/!\s*(.*)$/)
  if (importantMatch) {
    console.warn(`  [!] ${importantMatch[1].trim()}`)
  }

  const clean = line.replace(/\s*\/\/.*$/, '').trim()
  const colonIdx = clean.indexOf(':')
  if (colonIdx === -1) return null

  const labelPrefix = clean.slice(0, colonIdx).trim()
  let rest = clean.slice(colonIdx + 1).trim()
  if (!rest) return null

  // `<split:slash=1/3,impact=2/3/>` and `<status:0.1/>`: per-line data the game UI does not show.
  // `<extra-hit:guaranteed,melee=2/>`: a share of every weapon hit, dealt as a new hit.
  const annotations: Pick<AbilityStatEntry, 'damage_split' | 'status_chance' | 'extra_hit' | 'cap' | 'bonus' | 'helminth_base' | 'forced_procs'> = {}
  const toShare = (text = '') => { const [num, den] = text.split('/'); return Number(num) / Number(den ?? 1) }
  rest = rest.replace(/<(split|status|extra-hit|cap|helminth|forced):([^>]*?)\/>/g, (_, key: string, value: string) => {
    if (key === 'split') {
      annotations.damage_split = Object.fromEntries(value.split(',').map(part => {
        const [type, share] = part.split('=')
        return [type.trim(), toShare(share)]
      }))
    } else if (key === 'extra-hit') {
      const [status, melee] = value.split(',').map(part => part.trim())
      if (status !== 'guaranteed' && status !== 'weapon') throw new Error(`extra-hit inválido en "${labelPrefix}": ${value}`)
      annotations.extra_hit = { status, ...(melee ? { melee: toShare(melee.replace('melee=', '')) } : {}) }
    } else if (key === 'forced') {
      // `<forced:slash/>`: statuses applied on top of the status chance (#188).
      annotations.forced_procs = value.split(',').map(type => type.trim())
    } else if (key === 'helminth') {
      annotations.helminth_base = Number(value)
    } else if (key === 'cap') {
      const [first, last] = value.split('-').map(Number)
      annotations.cap = last === undefined ? first : [first, last]
    } else if (Number.isFinite(toShare(value))) {
      annotations.status_chance = toShare(value)
    } else {
      console.warn(`  [!] status inválido en "${labelPrefix}": ${value}`)
    }
    return ''
  }).trim()

  // `<bonus/>`: the card writes `1,5x` meaning +50%, so only what is above 1 scales.
  if (rest.includes('<bonus/>')) {
    annotations.bonus = true
    rest = rest.replace('<bonus/>', '').trim()
  }

  // N tokens por línea — ver el comentario extenso en `parse-ability-md.ts` (misma lógica,
  // duplicada inline en ambos scripts por diseño: no dependen de `src/`).
  let upgradeType: string | string[] | undefined
  const utMatches = [...rest.matchAll(/\$\$(\S+)/g)]
  if (utMatches.length > 0) {
    upgradeType = utMatches.length === 1 ? utMatches[0][1] : utMatches.map(m => m[1])
    utMatches.forEach(m => { rest = rest.replace(m[0], '') })
    rest = rest.trim()
  }

  let upgradeBy: string | undefined
  const allUb = [...rest.matchAll(/\$([A-Z_]+)/g)]
  if (allUb.length > 1) {
    console.warn(`  [!] double scaling en "${labelPrefix}": ${allUb.map(m => m[0]).join(' ')} — solo se toma el primero`)
  }
  if (allUb.length >= 1) {
    upgradeBy = resolveUpgradeBy(allUb[0][1])
    rest = rest.replace(/\s*\$[A-Z_]+/g, '').trim()
  }

  const iconMatch = rest.match(/^(<[^>]+>\s*)+/)
  const iconStr   = iconMatch ? iconMatch[0].trimEnd() + ' ' : ''
  const valueStr  = iconMatch ? rest.slice(iconMatch[0].length).trim() : rest.trim()
  // Icono postfijo (`25x <KOUMEI_DICE_1>`): se queda detrás del valor, que multiplica por lo que represente.
  const tail      = valueStr.match(/\s*<[A-Z0-9_]+>$/)?.[0] ?? ''
  const numStr    = valueStr.slice(0, valueStr.length - tail.length)

  const extras = {
    ...(upgradeBy   ? { upgrade_by:   upgradeBy   } : {}),
    ...(upgradeType ? { upgrade_type: upgradeType } : {}),
    ...annotations,
  }

  // Signo y unidad compuesta — dos formas que el corpus ya usaba y estos regex no leían (#31):
  //
  // `-?` — la UI publica las bajas como negativo (`Hit Chance: -50%`, `Time / Kill: -4s`). Sin el
  //   signo el match fallaba, `parseStat` devolvía null, y si era la única stat del grupo entonces
  //   `flushGroup` descartaba el grupo entero: así desaparecieron `Titania` DUST y ENTANGLE del
  //   override, sin que ningún gate lo notara.
  // `(?:\s*\/\s*[a-zA-Z]+)?` — la unidad puede ser compuesta (`48m/s`, `1% / s`, `10%/s`). La clase
  //   `[a-zA-Z%°]` cortaba en la barra y el match moría contra el `$` final. 10 stats más, ninguna
  //   listada en el issue: aparecieron barriendo los 63 `.md` en vez de los 5 que lo originaron.
  //
  // Lo que sigue devolviendo null es captura mal formateada: el warn de `parseMd` la nombra.
  const minMax = numStr.match(/^(-?\d[\d.,]*)\s*-\s*(-?\d[\d.,]*)([a-zA-Z%°]*(?:\s*\/\s*[a-zA-Z]+)?)$/)
  if (minMax) {
    return {
      label:      `${labelPrefix}: ${iconStr}|val1| - |val2|${minMax[3]}${tail}`.trimEnd(),
      base_value: [parseEuNumber(minMax[1]), parseEuNumber(minMax[2])],
      ...extras,
    }
  }

  const simple = numStr.match(/^(-?\d[\d.,]*)([a-zA-Z%°]*(?:\s*\/\s*[a-zA-Z]+)?)$/)
  if (!simple) return null

  return {
    label:      `${labelPrefix}: ${iconStr}|val1|${simple[2]}${tail}`.trimEnd(),
    base_value: parseEuNumber(simple[1]),
    ...extras,
  }
}

// ── State machine ─────────────────────────────────────────────────────────────

function parseMd(content: string): ParsedOutput {
  const output: ParsedOutput = {}
  let abilityKey: string | null = null
  let groups: AbilityGroup[]    = []
  let group:  AbilityGroup | null = null
  let skip = false

  function flushGroup() {
    if (group && group.stats.length > 0) groups.push(group)
    group = null
  }

  function flushAbility() {
    if (!abilityKey) return
    flushGroup()
    if (groups.length > 0) output[abilityKey] = { groups }
    abilityKey = null; groups = []; skip = false
  }

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trimEnd()
    if (!line.trim()) continue

    if (/^\s*\/\/!/.test(line)) {
      console.warn(`  [!] ${line.replace(/^\s*\/\/!\s*/, '')}`)
      continue
    }
    if (/^\s*\/\//.test(line)) continue
    if (line.startsWith('# ')) continue
    if (line.startsWith('##!')) { skip = true; continue }
    if (line.startsWith('##P')) { flushAbility(); skip = true; continue }

    if (/^## /.test(line)) {
      flushAbility()
      abilityKey = line.slice(3).trim()
      group = { stats: [] }
      skip = false
      continue
    }

    if (skip || !abilityKey) continue

    // `references/game-ui/README.md:16-17` — `###` = grupo exclusivo, `####` = augment no-exclusivo.
    if (/^### /.test(line)) {
      flushGroup()
      const lbl = line.slice(4).trim()
      group = { id: toKebab(lbl), label: lbl, exclusive: true, stats: [] }
      continue
    }

    if (/^#### /.test(line)) {
      flushGroup()
      const lbl = line.slice(5).trim()
      group = { id: toKebab(lbl), label: lbl, stats: [] }
      continue
    }

    if (!group) continue
    const stat = parseStat(line)
    if (stat) group.stats.push(stat)
    // Una línea con un número que no salió stat es una pérdida, no un no-evento. Antes se
    // descartaba sin decir nada: el grupo entero podía no llegar al override y `validate:docs`,
    // `tsc -b` y la suite salían verdes igual, porque ninguno asserta "el override tiene todos los
    // grupos que el `.md` declara". El warn no arregla la línea — la hace visible, que es lo que
    // faltaba para que el gap se descubra al correr el script y no barriendo el corpus a mano (#31).
    else if (/\d/.test(line)) console.warn(`  [!] línea no parseada, stat perdido: ${line.trim()}`)
  }

  flushAbility()
  return output
}

// ── Merge ─────────────────────────────────────────────────────────────────────

const OVERRIDE_PATH = path.resolve('public/data/ability-stats.override.json')

function loadOverride(): Record<string, OverrideEntry> {
  return JSON.parse(fs.readFileSync(OVERRIDE_PATH, 'utf-8'))
}

function saveOverride(data: Record<string, OverrideEntry>) {
  fs.writeFileSync(OVERRIDE_PATH, JSON.stringify(data, null, 2) + '\n')
}

// ── CLI ───────────────────────────────────────────────────────────────────────

// The guide lives next to the cards, so a `*.md` glob brings it along; its examples are not abilities.
const inputs = process.argv.slice(2).filter(file => path.basename(file) !== 'README.md')
if (inputs.length === 0) {
  console.error('Uso: tsx scripts/apply-ability-md.ts <Warframe.md> [...]')
  process.exit(1)
}

const override = loadOverride()
let totalNew = 0, totalUpdated = 0, totalStats = 0

for (const inputPath of inputs) {
  const resolved = path.resolve(inputPath)
  const src      = path.basename(resolved)
  console.log(`\n── ${src}`)

  const content = fs.readFileSync(resolved, 'utf-8')
  const parsed  = parseMd(content)

  for (const [key, { groups }] of Object.entries(parsed)) {
    const tail     = key.split('/').pop()!
    const isNew    = !override[key]
    const statCount = groups.reduce((n, g) => n + g.stats.length, 0)

    if (isNew) {
      override[key] = { groups }
      totalNew++
    } else {
      override[key] = { ...override[key], groups }
      totalUpdated++
    }

    totalStats += statCount
    console.log(`  ${isNew ? 'NEW' : 'UPD'} ${tail} — ${statCount} stats`)
  }
}

saveOverride(override)
console.log(`\n✓ ${totalNew} nuevas, ${totalUpdated} actualizadas, ${totalStats} stats totales`)
