// AbilityScraper — cosecha Module:Ability/data + Module:Ability/data/stats de la wiki.
// Relocalizado del fork a omniframe-items (OQ-DATA-16). Imports ajustados a la
// maquinaria Lua propia; lógica de scrape intacta.
import { getLuaData, convertLuaDataToJson } from './luaData.mjs'
import transformAbility from './transformAbility.mjs'

const abilityUrl = 'https://wiki.warframe.com/w/Module:Ability/data?action=edit'
const abilityStatsUrl = 'https://wiki.warframe.com/w/Module:Ability/data/stats?action=edit'

/**
 * Scrapes Module:Ability/data and Module:Ability/data/stats from the Warframe Wiki.
 * The stats module is indexed by ability uniqueName and contains numeric gameplay stats
 * (damage, range, duration, etc.) with their scaling modifiers.
 */
export default class AbilityScraper {
  async scrape() {
    // Fetch both modules in parallel
    const [luaData, statsLuaData] = await Promise.all([
      getLuaData(abilityUrl),
      getLuaData(abilityStatsUrl),
    ])

    const parsed = await convertLuaDataToJson(luaData, 'Ability')
    const abilityTable = parsed.Ability ?? parsed

    // Parse stats module — indexed by uniqueName.
    const statsMap = await convertLuaDataToJson(statsLuaData, 'AbilityStats')

    const abilities = []
    await Promise.all(
      Object.entries(abilityTable).map(async ([name, raw]) => {
        if (!raw || typeof raw !== 'object') return
        if (!raw.Name) raw.Name = name

        // Attach raw stats array if we have a uniqueName to look up
        const uniqueName = raw.InternalName
        if (uniqueName && statsMap[uniqueName]) {
          raw._stats = statsMap[uniqueName]
        }

        const transformed = await transformAbility(raw, {})
        if (transformed) abilities.push(transformed)
      })
    )

    abilities.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    return abilities
  }
}
