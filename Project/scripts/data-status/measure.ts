/**
 * Mide el estado de los datos por dominio. Son cuatro preguntas que no se mezclan: qué existe, qué está
 * completo, qué está traducido a tokens del motor y qué mueve un número.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEngineData } from '@core/engine/bootstrap/engine-data'
import { consume } from '@core/engine/output/consume'
import { AbilityRepository } from '@core/engine/resolve/hydration/AbilityRepository'
import { FACTION_BONUS } from '@core/engine/contracts/damage-multipliers'
import { scene } from '@shared/types/scene-compose'
import { toOverrideAbilityId } from '@shared/data/ability-id'
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter'
import type { Arcane, BaseItem, Mod } from '@shared/types'
import { itemFit } from '@shared/compat/item-compat'
import { best, groupByName, summarizeEffects, type EffectSummary, type EffectValue, type Translation } from './effects.ts'
import { createSupportMeter, modSlots, SUPPORT_ORDER, WEAPON_SLOTS, type EffectSupport, type MountedSupport } from './support.ts'

const PROJECT = fileURLToPath(new URL('../../', import.meta.url))
export const DEFAULT_IMAGES = path.join(PROJECT, 'public/images')
const ASSETS = path.join(PROJECT, 'public/assets')
const MANIFEST = path.join(PROJECT, '../omniframe-items/sources/de-export-manifest.json')

const TRANSLATION_ORDER = ['full', 'partial', 'none'] as const satisfies readonly Translation[]

export interface DomainStatus {
  id: string
  label: string
  /** Qué se cuenta en todas las columnas salvo `rows`. */
  unit: string
  rows: number
  count: number
  /** Lo que publica DE en su manifiesto de imágenes, o `null` si no hay contra qué comparar. */
  published: { total: number; missing: string[] } | null
  complete: { checked: number; incomplete: number; missingFields: Record<string, number> }
  /** `null`: el dato no nombra imágenes. `missing: null`: no está la carpeta y no se pudo medir. */
  images: { total: number; missing: string[] | null } | null
  /** `null`: el dominio no lleva efectos que traducir. */
  translation: (Record<Translation, number> & { withEffects: number; unrecognized: number }) | null
  /** `null`: la vara no aplica. Un dataset que el motor no lee tiene todo en `none`. */
  adoption: (Record<EffectSupport, number> & { measured: number; partial: number }) | null
  consumer: string
}

/** Una entrada con efectos, ya agrupada por nombre. */
export interface EffectEntry {
  name: string
  system: string
  inModel: boolean
  isOffered: boolean
  hasEffects: boolean
  translation: Translation
  support: EffectSupport
  /** Mueve un número, pero le falta algún efecto. */
  isPartial: boolean
  unrecognizedTokens: string[]
}

export interface DataStatus {
  /** Cuándo cambió por última vez la carpeta de imágenes, que es local. `null` si no está. */
  imagesDate: string | null
  domains: DomainStatus[]
  mods: EffectEntry[]
  arcanes: EffectEntry[]
  abilitiesWithDamage: number
  enemies: { factions: Record<string, number>; factionsWithoutEnemies: string[] }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- los JSON crudos no tienen tipo
type Raw = any
type Json = Record<string, Raw>

const lastSegment = (id: string) => id.split('/').pop() ?? id
const isAbsent = (value: unknown) => value == null || value === '' || (Array.isArray(value) && value.length === 0)
const read = (item: Json, field: string): unknown => field.split('.').reduce<Raw>((value, key) => value?.[key], item)

export function missingFieldsOf(items: Json[], fieldsOf: (item: Json) => string[]): DomainStatus['complete'] {
  const missingFields: Record<string, number> = {}
  let incomplete = 0
  for (const item of items) {
    const missing = fieldsOf(item).filter((field) => isAbsent(read(item, field)))
    if (missing.length) incomplete++
    for (const field of missing) missingFields[field] = (missingFields[field] ?? 0) + 1
  }
  return { checked: items.length, incomplete, missingFields }
}

export function imageStatus(items: Json[], folder: string): NonNullable<DomainStatus['images']> {
  if (!existsSync(folder)) return { total: items.length, missing: null }
  const missing = items.filter(({ image_name: image }) => !image || !existsSync(path.join(folder, image)))
  return { total: items.length, missing: missing.map(({ name, image_name: image }) => `${name} (${image ?? 'sin imagen'})`) }
}

const manifestIds: string[] = readFileSync(MANIFEST, 'utf8').trim().split('\n').map((line) => JSON.parse(line).uniqueName).filter(Boolean)

function publishedBy(pattern: RegExp, ids: Iterable<string>, ignored?: RegExp): DomainStatus['published'] {
  const published = manifestIds.filter((id) => pattern.test(id) && !ignored?.test(id))
  const known = new Set(ids)
  return { total: published.length, missing: published.filter((id) => !known.has(id)) }
}

const countBy = <K extends string>(keys: readonly K[], values: K[]) =>
  Object.fromEntries(keys.map((key) => [key, values.filter((value) => value === key).length])) as Record<K, number>

/** Lo que está en el total y no se pudo preguntar cuenta como `none`: no se achica el denominador. */
function supportCounts(values: EffectSupport[], { partial = 0, total = values.length } = {}) {
  const counts = countBy(SUPPORT_ORDER, values)
  return { ...counts, none: total - counts.computed - counts.conditional, measured: total, partial }
}

const effectCounts = (summaries: EffectSummary[], total = summaries.length) => ({
  full: summaries.filter(({ translation }) => translation === 'full').length,
  partial: summaries.filter(({ translation }) => translation === 'partial').length,
  none: summaries.filter(({ translation }) => translation === 'none').length + total - summaries.length,
  withEffects: total,
  unrecognized: summaries.filter(({ unrecognizedTokens }) => unrecognizedTokens.length > 0).length,
})

type MeasuredRow = { name: string; system: string; inModel: boolean; hasEffects: boolean; summary: EffectSummary } & MountedSupport

/** Una entrada por nombre, con lo mejor de sus filas. */
function mergeRows(rows: MeasuredRow[]): EffectEntry[] {
  return groupByName(rows).map((versions) => {
    const support = best(SUPPORT_ORDER, versions.map((row) => row.support))
    const translation = best(TRANSLATION_ORDER, versions.map(({ summary }) => summary.translation))
    return {
      name: versions[0].name,
      system: (versions.find(({ inModel }) => inModel) ?? versions[0]).system,
      inModel: versions.some(({ inModel }) => inModel),
      isOffered: versions.some(({ isOffered }) => isOffered),
      hasEffects: versions.some(({ hasEffects }) => hasEffects),
      translation,
      support,
      isPartial: support !== 'none' && !versions.some((row) => row.support === support && row.summary.isUsable),
      unrecognizedTokens: [...new Set(versions.flatMap(({ summary }) => summary.unrecognizedTokens))],
    }
  })
}

function entryCounts(entries: EffectEntry[]): Pick<DomainStatus, 'translation' | 'adoption'> {
  const withEffects = entries.filter(({ hasEffects }) => hasEffects)
  return {
    translation: {
      ...countBy(TRANSLATION_ORDER, withEffects.map(({ translation }) => translation)),
      withEffects: withEffects.length,
      unrecognized: withEffects.filter(({ unrecognizedTokens }) => unrecognizedTokens.length > 0).length,
    },
    adoption: supportCounts(withEffects.map(({ support }) => support), { partial: withEffects.filter(({ isPartial }) => isPartial).length }),
  }
}

/** El texto del último rango: una línea por efecto. */
const effectLines = (levelStats?: { stats?: string[] | null }[] | null): string[] => levelStats?.at(-1)?.stats ?? []

const overrideValues = (entry?: { stats?: { values?: EffectValue[] }[] }): EffectValue[] =>
  (entry?.stats ?? []).flatMap(({ values }) => values ?? [])

export async function measureDataStatus({ images: imagesDir = DEFAULT_IMAGES } = {}): Promise<DataStatus> {
  const source = new NodeAdapter()
  const load = async (key: string) => (await source.read(key)) as Raw
  await loadEngineData(source)

  const [warframes, weapons, mods, arcanes, companions, vehicles, archwingWeapons, enemies, passives, shards, incarnon] = await Promise.all(
    ['warframes', 'weapons', 'mods', 'arcanes', 'companions', 'vehicles', 'archwing-weapons', 'enemies', 'passives', 'archon-shards', 'incarnon-evolutions.override'].map(load),
  )
  const [modOverrides, arcaneOverrides, abilityOverrides, passiveOverrides] = await Promise.all(
    ['mod-stats.override', 'arcane-stats.override', 'ability-stats.override', 'passives-stats.override'].map(load),
  )

  const meter = createSupportMeter([...warframes, ...weapons, ...companions])
  const idsOf = (items: BaseItem[]) => items.map((item) => item.unique_name)
  const nameCount = (items: { name: string }[]) => groupByName(items).length
  const domains: DomainStatus[] = []

  // ─── Warframes, habilidades y pasivas ─────────────────────────────────────────────────

  domains.push({
    id: 'warframes', label: 'Warframes', unit: 'nombre', rows: warframes.length, count: nameCount(warframes),
    // Al lado de cada warframe DE publica sus armas exaltadas y sus augments.
    published: publishedBy(/^\/Lotus\/Powersuits\/(?!Archwing|EntratiMech|PowersuitAbilities)[^/]+\/[^/]+$/, idsOf(warframes),
      /Augment\w*Card$|DisablePassiveMod$|Weapon|Sword|Pistols|Claws|Staff|Fist|Melee|Bow|Sniper|Book|Revolver/),
    complete: missingFieldsOf(warframes, () => ['stats.health', 'stats.shield', 'stats.armor', 'stats.energy', 'stats.sprint_speed', 'abilities', 'passive', 'aura']),
    images: imageStatus(warframes, imagesDir),
    translation: null,
    adoption: supportCounts(warframes.map((item: BaseItem) => meter.item('warframe', item))),
    consumer: 'motor y arsenal',
  })

  const owners = new Map<string, string>()
  for (const { unique_name: warframe, abilities } of warframes) {
    for (const { unique_name: ability } of abilities) if (!owners.has(ability)) owners.set(ability, warframe)
  }
  const abilities = [...owners].map(([id, warframe]) => {
    const sheet = abilityOverrides[toOverrideAbilityId(id)] ?? {}
    const stats: EffectValue[] = (sheet.groups ?? []).flatMap((group: Json) => group.stats ?? [])
    return { ...sheet, name: sheet.name ?? lastSegment(id), id, warframe, stats }
  })
  const withStats = abilities.filter(({ stats }) => stats.length > 0)
  const abilitySupport = new Map(withStats.map(({ id, warframe }) => [id, meter.ability(warframe, toOverrideAbilityId(id))]))
  const abilitySummaries = withStats.map(({ stats }) => summarizeEffects(stats))
  domains.push({
    id: 'abilities', label: 'Habilidades', unit: 'habilidad', rows: abilities.length, count: abilities.length,
    published: publishedBy(/^\/Lotus\/Powersuits\/(?!Archwing|EntratiMech).+\/Abilities\/[^/]+$|\/PowersuitAbilities\/Helminth/, owners.keys()),
    complete: missingFieldsOf(abilities, () => ['stats', 'description']),
    images: imageStatus(abilities, imagesDir),
    translation: effectCounts(abilitySummaries, abilities.length),
    adoption: supportCounts([...abilitySupport.values()], {
      partial: withStats.filter(({ id }, index) => abilitySupport.get(id) !== 'none' && !abilitySummaries[index].isUsable).length,
      total: abilities.length,
    }),
    consumer: 'motor; el arsenal las muestra, pero no permite activarlas',
  })

  const damageOf = ({ id, warframe }: { id: string; warframe: string }) => {
    const entities = consume(scene({ kind: 'onfoot', warframe: { uniqueName: warframe } })).snapshot()
    const caster = entities.find((entity) => entity.unique_name === warframe)
    return caster ? AbilityRepository.getEmissions(toOverrideAbilityId(id), caster.id, entities) : []
  }
  const abilitiesWithDamage = withStats.filter((ability) => damageOf(ability).length > 0).length

  // `values` falta cuando el texto deja un hueco (`|DAMAGE|`) que ningún dato llena.
  const passiveRows = Object.entries<Json>(passives).map(([id, passive]) => ({
    ...passive, id, name: passive.name as string, values: /\|(?!DT_)\w+\|/.test(passive.description ?? '') ? null : true,
  }))
  const passiveNames = groupByName(passiveRows)
  const passiveEffects = passiveNames.map((versions) =>
    versions.flatMap(({ id }) => (passiveOverrides[id]?.groups ?? []).flatMap((group: Json) => group.stats.flatMap((stat: Json) => stat.values))))
  domains.push({
    id: 'passives', label: 'Pasivas', unit: 'nombre', rows: passiveRows.length, count: passiveNames.length,
    published: null,
    complete: missingFieldsOf(passiveNames.map(([first]) => first), () => ['description', 'values']),
    images: null,
    translation: effectCounts(passiveEffects.map((values) => summarizeEffects(values, 1))),
    adoption: supportCounts([], { total: passiveNames.length }),
    consumer: 'sólo el texto, en la UI: el motor no lee el dataset',
  })

  // ─── Armas ────────────────────────────────────────────────────────────────────────────

  const weaponSlot = (item: BaseItem) => WEAPON_SLOTS.find((slot) => itemFit(slot, item) === 'fits')
  const equippable = weapons.filter(weaponSlot)
  const damageFields = ['stats.total_damage', 'stats.crit_chance', 'stats.crit_mult', 'stats.status_chance', 'stats.fire_rate', 'stats.attacks']
  const gunFields = ['stats.magazine_size', 'stats.reload_time', 'stats.trigger', 'stats.multishot']
  // Un arma de compañero sin gatillo es cuerpo a cuerpo, aunque el catálogo la liste como primaria.
  const isGun = ({ kind, type, stats }: Json) => kind !== 'melee' && (type !== 'Companion Weapon' || !!stats.trigger)
  const weaponSupport = groupByName<BaseItem>(equippable).map((versions) =>
    best(SUPPORT_ORDER, versions.map((item) => meter.item(weaponSlot(item)!, item))))
  domains.push({
    id: 'weapons', label: 'Armas', unit: 'nombre', rows: weapons.length, count: nameCount(weapons),
    published: publishedBy(/^\/Lotus\/Weapons\/(?!CrewShip)/, idsOf([...weapons, ...archwingWeapons, ...vehicles, ...companions]), /Blueprint|Skin$|MeleeTree|Augment|\/Upgrades\//),
    complete: missingFieldsOf(equippable, (item) => [...damageFields, ...(isGun(item) ? gunFields : [])]),
    images: imageStatus(weapons, imagesDir),
    translation: null,
    adoption: supportCounts(weaponSupport, { total: nameCount(weapons) }),
    consumer: 'motor y arsenal; quedan afuera las piezas modulares, los amps y lo que no es un arma',
  })

  const genesis = Object.values<Json>(incarnon).map(({ weapons: ids, evolutions }) => ({
    weapons: (typeof ids === 'string' ? [ids] : Object.values(ids)) as string[], evolutions,
  }))
  const forms = genesis.map(({ weapons: ids }) => meter.incarnonForm(ids).support)
  const iconFolder = path.join(ASSETS, 'incarnon-evolutions')
  domains.push({
    id: 'incarnon-forms', label: 'Incarnon: formas', unit: 'familia', rows: genesis.flatMap(({ weapons: ids }) => ids).length, count: genesis.length,
    published: null,
    complete: missingFieldsOf(genesis, () => ['weapons', 'evolutions.1.incarnon_form', 'evolutions.2', 'evolutions.3', 'evolutions.4']),
    images: imageStatus(genesis.map(({ evolutions }) => evolutions[1]?.incarnon_form ?? {}), iconFolder),
    translation: null,
    adoption: supportCounts(forms),
    consumer: 'motor y arsenal',
  })

  const perks = genesis.flatMap(({ weapons: ids, evolutions }) =>
    Object.entries<Json>(evolutions).filter(([tier]) => tier !== '1').flatMap(([tier, options]) =>
      Object.entries<Json>(options).map(([id, perk]) => ({
        ...perk, id, name: perk.name ?? id, stats: (perk.stats ?? []) as EffectValue[], ...meter.perk(ids, Number(tier), id),
      }))))
  // Una línea sin valor ni token es el encabezado de las que siguen, no un efecto aparte.
  const perkSummaries = perks.map(({ stats }) => summarizeEffects(stats.filter((stat) => stat.base_value != null || stat.upgrade_type)))
  domains.push({
    id: 'incarnon-perks', label: 'Incarnon: perks', unit: 'perk', rows: perks.length, count: perks.length,
    published: null,
    complete: missingFieldsOf(perks, () => ['name', 'stats']),
    images: imageStatus(perks, iconFolder),
    translation: effectCounts(perkSummaries),
    adoption: supportCounts(perks.map(({ support }) => support), {
      partial: perks.filter(({ support }, index) => support !== 'none' && !perkSummaries[index].isUsable).length,
    }),
    consumer: 'motor y arsenal',
  })

  // ─── Mods, arcanos y shards ───────────────────────────────────────────────────────────

  const modEntries = mergeRows(mods.map((mod: Mod): MeasuredRow => {
    const override = modOverrides[mod.unique_name]
    const lines = effectLines(mod.stats?.level_stats)
    const inModel = modSlots(mod).length > 0
    return {
      name: mod.name, inModel, hasEffects: lines.length > 0 || !!override,
      system: mod.unique_name.includes('/PvPMods/') ? 'Conclave' : mod.type ?? 'sin tipo',
      summary: summarizeEffects(overrideValues(override), override && override.stats.length >= lines.length ? 0 : Infinity),
      ...(inModel ? meter.mod(mod) : { support: 'none', isOffered: false }),
    }
  }))
  domains.push({
    id: 'mods', label: 'Mods', unit: 'nombre', rows: mods.length, count: modEntries.length,
    published: publishedBy(/^\/Lotus\/Upgrades\/(Mods|Focus)\//, idsOf(mods), /\/FusionBundles\/|Lens/),
    complete: missingFieldsOf(mods, () => ['polarity', 'rarity', 'compat_name', 'stats.base_drain', 'stats.rank', 'stats.level_stats']),
    images: imageStatus(mods, imagesDir),
    ...entryCounts(modEntries),
    consumer: 'motor y arsenal',
  })

  const arcaneEntries = mergeRows(arcanes.map((arcane: Arcane & Json): MeasuredRow => {
    const override = arcaneOverrides[arcane.unique_name]
    const measured = meter.arcane(arcane)
    return {
      name: arcane.name, inModel: measured.isOffered, system: arcane.type ?? 'sin tipo',
      hasEffects: effectLines(arcane.level_stats).length > 0 || !!override,
      summary: summarizeEffects(overrideValues(override), override ? 0 : Infinity),
      ...measured,
    }
  }))
  domains.push({
    id: 'arcanes', label: 'Arcanos', unit: 'nombre', rows: arcanes.length, count: arcaneEntries.length,
    published: publishedBy(/^\/Lotus\/Upgrades\/CosmeticEnhancers\//, idsOf(arcanes), /\/Peculiars\//),
    complete: missingFieldsOf(arcanes, () => ['rarity', 'max_rank', 'level_stats']),
    images: imageStatus(arcanes, imagesDir),
    ...entryCounts(arcaneEntries),
    consumer: 'motor y arsenal',
  })

  const shardEffects = Object.entries<Json>(shards).flatMap(([uniqueName, shard]) =>
    shard.stats.map((stat: Json) => ({ id: stat.id, support: meter.shard(uniqueName, stat.id), summary: summarizeEffects([{ ...stat, base_value: stat.value }]) })))
  const shardImages = Object.values<Json>(shards).flatMap((shard) => [shard, { ...shard, image_name: `Tauforged${shard.image_name}` }])
  domains.push({
    id: 'archon-shards', label: 'Archon Shards', unit: 'efecto', rows: Object.keys(shards).length, count: shardEffects.length,
    published: publishedBy(/\/NarmerSorties\/ArchonCrystal[A-Z]/, Object.keys(shards), /Mythic$/),
    complete: missingFieldsOf(Object.values(shards), () => ['name', 'image_name', 'stats']),
    images: imageStatus(shardImages, path.join(ASSETS, 'archon-shard')),
    translation: effectCounts(shardEffects.map(({ summary }) => summary)),
    adoption: supportCounts(shardEffects.map(({ support }) => support), {
      partial: shardEffects.filter(({ support, summary }) => support !== 'none' && !summary.isUsable).length,
    }),
    consumer: 'motor y arsenal',
  })

  // ─── Compañeros, vehículos y enemigos ─────────────────────────────────────────────────

  const wholeCompanions = companions.filter((item: BaseItem) => itemFit('companion', item) === 'fits')
  domains.push({
    id: 'companions', label: 'Compañeros', unit: 'nombre', rows: companions.length, count: nameCount(companions),
    published: null,
    complete: missingFieldsOf(wholeCompanions, () => ['stats.health', 'stats.shield', 'stats.armor']),
    images: imageStatus(companions, imagesDir),
    translation: null,
    adoption: supportCounts(wholeCompanions.map((item: BaseItem) => meter.item('companion', item)), { total: nameCount(companions) }),
    consumer: 'motor y arsenal; quedan afuera las piezas modulares',
  })

  const pilotable = vehicles.filter(({ category }: Json) => category !== 'Railjack')
  domains.push({
    id: 'vehicles', label: 'Vehículos', unit: 'nombre', rows: vehicles.length, count: nameCount(vehicles),
    published: null,
    complete: missingFieldsOf(pilotable, () => ['stats.health', 'stats.shield', 'stats.armor', 'abilities']),
    images: imageStatus(vehicles, imagesDir),
    translation: null, adoption: supportCounts([], { total: nameCount(vehicles) }),
    consumer: 'sólo el catálogo de la UI: el motor no lee el dataset',
  })

  domains.push({
    id: 'archwing-weapons', label: 'Armas de archwing', unit: 'nombre', rows: archwingWeapons.length, count: nameCount(archwingWeapons),
    published: null,
    complete: missingFieldsOf(archwingWeapons, (item) => [...damageFields, ...(item.kind === 'archgun' ? gunFields : [])]),
    images: imageStatus(archwingWeapons, imagesDir),
    translation: null, adoption: supportCounts([], { total: nameCount(archwingWeapons) }),
    consumer: 'sólo el catálogo de la UI: el motor no lee el dataset',
  })

  const factions: Record<string, number> = {}
  for (const { faction } of enemies) factions[faction] = (factions[faction] ?? 0) + 1
  const knownFactions = new Set(Object.values(FACTION_BONUS).flatMap((bonus) => Object.keys(bonus ?? {})))
  domains.push({
    id: 'enemies', label: 'Enemigos', unit: 'nombre', rows: enemies.length, count: nameCount(enemies),
    published: null,
    complete: missingFieldsOf(enemies, () => ['faction', 'base_level', 'health']),
    images: null,
    translation: null, adoption: null,
    consumer: 'el motor, como objetivo de la escena; el arsenal no permite elegir uno',
  })

  return {
    imagesDate: existsSync(imagesDir) ? statSync(imagesDir).mtime.toISOString().slice(0, 10) : null,
    domains, mods: modEntries, arcanes: arcaneEntries, abilitiesWithDamage,
    enemies: { factions, factionsWithoutEnemies: [...knownFactions].filter((faction) => !factions[faction]).sort() },
  }
}
