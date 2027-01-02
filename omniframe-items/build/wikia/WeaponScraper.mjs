// WeaponScraper — recupera de Module:Weapons/data lo que Project consume y la cadena
// Public Export → warframe-items no entrega. Keyed por InternalName (= uniqueName).
//
// Cuatro campos, por razones distintas:
//   - `variantFamily` (= raw.Family): el export no dice qué armas son variantes de otra, y un Riven
//     sirve para toda la familia. `family` ya nombra la clase del ítem en nuestro dataset.
//   - `compatibilityTags`: las marcas del arma que un mod puede vetar (`AOE`, `SINGLESHOT`…).
//   - `weaponClass` (= raw.Class): pristino dejó de cosecharlo. Resuelve la Restricción 3
//     (weaponClass → tags). Ver OQ-DATA-16.
//   - `attackSpread`: el export NUNCA lo tuvo. Publica `Accuracy` (un escalar derivado)
//     pero no el par min/max del que sale — y el par es lo que el engine necesita para
//     modelar precisión, porque `Accuracy = 100 / ((Min+Max)/2)` pierde la dispersión.
//     Este módulo es la única fuente conocida que lo publica descompuesto.
//     Ver `docs/domains/source/wiki-modules.md` y OQ-ENGINE-7.
//
// El módulo se parte en submódulos por slot. Sigue siendo lean: no pisamos attacks/tags/
// polarities, que pristino sí provee de su core — `attackSpread` viaja aparte, como mapa
// AttackName→{min,max}, y el join contra `attacks[]` lo hace el pipeline de Project.
// El mapa se keyea por nombre porque es el único identificador que ambos lados comparten
// (verificado: 0 AttackName duplicados dentro de un arma).
import { isDeepStrictEqual } from 'node:util'

import { getLuaData, convertLuaDataToJson } from './luaData.mjs'

const BASE = 'https://wiki.warframe.com/w/Module:Weapons/data'
const SUFFIX = '?action=edit'
const SUBMODULES = ['archwing', 'companion', 'melee', 'misc', 'modular', 'primary', 'secondary', 'railjack']

// Un ataque sin ninguno de los dos no aporta: el AoE no lo usa ("areas of effect are not
// affected by accuracy modifiers"), y ausente ≠ 0 — 0 sería puntería perfecta.
function extractSpread(attacks) {
  if (!Array.isArray(attacks)) return null

  const out = {}
  for (const attack of attacks) {
    if (!attack || typeof attack !== 'object') continue
    const { AttackName, MinSpread, MaxSpread } = attack
    if (typeof AttackName !== 'string') continue
    if (typeof MinSpread !== 'number' && typeof MaxSpread !== 'number') continue
    out[AttackName] = {
      min: typeof MinSpread === 'number' ? MinSpread : null,
      max: typeof MaxSpread === 'number' ? MaxSpread : null,
    }
  }

  return Object.keys(out).length > 0 ? out : null
}

// La wiki repite el InternalName cuando un arma tiene variantes, y `Slot` es lo que las distingue.
// Gana la que corresponde al ítem que emitimos: el archgun en Archwing (su daño y la precisión de DE
// son los de esa variante) y la cámara de kitgun como secundaria. Ver
// `docs/domains/source/wiki-modules.md`.
const SLOT_PRIORITY = ['Archgun', 'Secondary', 'Primary', 'Melee', 'Archgun (Atmosphere)']

function extractFields(raw) {
  const fields = {}
  const weaponClass = raw.Class || raw.Type
  if (weaponClass) fields.weaponClass = weaponClass
  // Groups a weapon with its variants (Mk1, Prime…): a Riven fits the whole family (#200).
  if (raw.Family) fields.variantFamily = raw.Family
  if (raw.CompatibilityTags?.length) fields.compatibilityTags = raw.CompatibilityTags
  const attackSpread = extractSpread(raw.Attacks)
  if (attackSpread) fields.attackSpread = attackSpread
  return fields
}

// Sin un único Slot conocido que gane, la regla no decide: queda la primera y se avisa si difieren.
function pickVariant(internalName, variants) {
  const rank = ({ slot }) => {
    const index = SLOT_PRIORITY.indexOf(slot)
    return index === -1 ? SLOT_PRIORITY.length : index
  }
  const winner = variants.reduce((best, variant) => (rank(variant) < rank(best) ? variant : best))

  const unsettled = variants.filter(
    (variant) =>
      variant !== winner &&
      (rank(variant) === rank(winner) || rank(variant) === SLOT_PRIORITY.length) &&
      !isDeepStrictEqual(variant.fields, winner.fields),
  )
  if (unsettled.length > 0) {
    console.warn(
      `⚠️ ${internalName}: se usa "${winner.name}", pero la regla por Slot no la distingue de ` +
        unsettled.map(({ name }) => `"${name}"`).join(', '),
    )
  }
  return winner.fields
}

export default class WeaponScraper {
  async scrape() {
    const variantsByInternalName = new Map()
    for (const sub of SUBMODULES) {
      const parsed = await convertLuaDataToJson(await getLuaData(`${BASE}/${sub}${SUFFIX}`), 'Weapon')
      const table = parsed?.Weapons ?? parsed ?? {}
      for (const [name, raw] of Object.entries(table)) {
        if (!raw || typeof raw !== 'object' || !raw.InternalName) continue

        const fields = extractFields(raw)
        if (Object.keys(fields).length === 0) continue

        const variants = variantsByInternalName.get(raw.InternalName) ?? []
        variants.push({ name, slot: raw.Slot, fields })
        variantsByInternalName.set(raw.InternalName, variants)
      }
    }
    return Object.fromEntries(
      Array.from(variantsByInternalName, ([internalName, variants]) => [internalName, pickVariant(internalName, variants)]),
    )
  }
}
