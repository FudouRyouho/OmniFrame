/** La medición como tablas Markdown. Los números salen de `measure.ts`; acá sólo se escriben. */
import type { DataStatus, DomainStatus, EffectEntry } from './measure.ts'

export interface Snapshot extends DataStatus {
  measuredAt: string
  /** `null` fuera de un repositorio de git. */
  commit: string | null
}

const percent = (part: number, total: number) => (total === 0 ? '—' : `${Math.floor((100 * part) / total)} %`)
const share = (part: number, total: number) => `${part} de ${total} (${percent(part, total)})`
/** El porcentaje es sólo de lo entero; lo parcial va aparte. */
const wholeAndPartial = (whole: number, partial: number, total: number) =>
  `${share(whole, total)}${partial ? ` + ${partial} parciales` : ''}`

const table = (headers: string[], rows: (string | number)[][]): string =>
  [headers, headers.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

const existing = ({ rows, count }: DomainStatus) => (rows === count ? `${count}` : `${count} (${rows} filas)`)
const published = ({ published: source }: DomainStatus) =>
  source ? share(source.total - source.missing.length, source.total) : 'sin denominador'
const complete = ({ complete: { checked, incomplete } }: DomainStatus) => share(checked - incomplete, checked)
const images = ({ images: found }: DomainStatus) =>
  !found ? 'el dato no la nombra' : found.missing ? share(found.total - found.missing.length, found.total) : 'sin medir'
const translated = ({ translation }: DomainStatus) =>
  translation ? wholeAndPartial(translation.full, translation.partial, translation.withEffects) : 'no lleva'
const adopted = ({ adoption }: DomainStatus) =>
  adoption ? wholeAndPartial(adoption.computed + adoption.conditional - adoption.partial, adoption.partial, adoption.measured) : 'no aplica'

function scopeRows(entries: EffectEntry[]): (string | number)[][] {
  const withEffects = entries.filter(({ hasEffects }) => hasEffects)
  const row = (label: string, group: EffectEntry[]) => [
    label, group.length,
    ...(['full', 'partial', 'none'] as const).map((state) => group.filter(({ translation }) => translation === state).length),
    group.filter(({ support }) => support !== 'none').length,
  ]
  const outside = withEffects.filter(({ inModel }) => !inModel)
  const systems = [...new Set(outside.map(({ system }) => system))]
    .map((system) => row(system, outside.filter((entry) => entry.system === system)))
    .sort((a, b) => Number(b[1]) - Number(a[1]))
  return [row('**Dentro del modelo**', withEffects.filter(({ inModel }) => inModel)), row('**Fuera del modelo**', outside), ...systems]
}

const SCOPE_HEADERS = ['Grupo', 'Con efectos', 'Traducidos', 'Parciales', 'Sin traducir', 'Mueven un número']

const listed = (names: string[], limit = 6) =>
  names.slice(0, limit).join(', ') + (names.length > limit ? ` y ${names.length - limit} más` : '')

function translatedWithoutEffect(entries: EffectEntry[]) {
  const idle = entries.filter(({ inModel, translation, support }) => inModel && translation !== 'none' && support === 'none')
  return { total: idle.length, unrecognized: idle.filter(({ unrecognizedTokens }) => unrecognizedTokens.length > 0).length }
}

export function renderMarkdown(status: Snapshot): string {
  const { domains, mods, arcanes, enemies } = status
  const incomplete = domains.filter(({ complete: { incomplete: count } }) => count > 0)
  const unpublished = domains.filter(({ published: source }) => source?.missing.length)
  const idleMods = translatedWithoutEffect(mods)
  const idleArcanes = translatedWithoutEffect(arcanes)
  const notOffered = mods.filter(({ inModel, isOffered }) => inModel && !isOffered)

  return [
    `Medido el ${status.measuredAt} sobre ${status.commit ? `\`${status.commit}\`` : 'un árbol sin git'}. ` +
      (status.imagesDate ? `Carpeta local de imágenes: ${status.imagesDate}.` : 'Sin carpeta de imágenes: esa columna no se midió.'),
    '',
    table(
      ['Dominio', 'Se cuenta por', 'Existe', 'De lo que publica DE', 'Completo (filas)', 'Con imagen (filas)', 'Traducido', 'Adoptado por el motor'],
      domains.map((domain) => [
        domain.label, domain.unit, existing(domain), published(domain), complete(domain), images(domain), translated(domain), adopted(domain),
      ]),
    ),
    '',
    '### Adopción',
    '',
    table(
      ['Dominio', 'En reposo', 'Con condición', 'Nada', 'Quién usa el dato'],
      domains.map(({ label, adoption, consumer }) =>
        [label, ...(adoption ? [adoption.computed, adoption.conditional, adoption.none] : ['—', '—', '—']), consumer]),
    ),
    '',
    `- El motor calcula el daño de ${status.abilitiesWithDamage} habilidades (\`getEmissions\`), pero sólo lo consumen los tests: no cuentan como adoptadas.`,
    `- Traducidos, dentro del modelo y sin efecto en el motor: ${idleMods.total} mods (${idleMods.unrecognized} con un token que el motor no reconoce) y ${idleArcanes.total} arcanos (${idleArcanes.unrecognized}).`,
    `- Mods dentro del modelo que el arsenal no ofrece en ningún ítem: ${notOffered.length}.`,
    '',
    '### Mods por sistema (nombres con efectos)',
    '',
    table(SCOPE_HEADERS, scopeRows(mods)),
    '',
    '### Arcanos por sistema (nombres con efectos)',
    '',
    table(SCOPE_HEADERS, scopeRows(arcanes)),
    '',
    '### Campos esenciales que faltan (filas)',
    '',
    ...incomplete.map(({ label, complete: { missingFields } }) =>
      `- **${label}:** ${Object.entries(missingFields).map(([field, count]) => `\`${field}\` ${count}`).join(' · ')}`),
    '',
    '### Lo que DE publica y el dataset no trae',
    '',
    ...unpublished.map(({ label, published: source }) =>
      `- **${label}** (${source!.missing.length}): ${listed(source!.missing.map((id) => `\`${id.split('/').pop()}\``))}`),
    `- **Enemigos:** ninguno de ${listed(enemies.factionsWithoutEnemies, 20)}, facciones que el motor sí conoce.`,
    '',
  ].join('\n')
}
