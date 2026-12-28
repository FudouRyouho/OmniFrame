// StanceScraper — Module:Stances/data holds, besides each stance, the default combo a weapon type
// uses without one (the entry named after its own `WeaponType`). Only the first neutral hit is kept:
// the damage multiplier of each impact. Keyed by weapon type (= `weaponClass`).
import { getLuaData, convertLuaDataToJson } from './luaData.mjs'

const URL = 'https://wiki.warframe.com/w/Module:Stances/data?action=edit'

export default class StanceScraper {
  async scrape() {
    const table = await convertLuaDataToJson(await getLuaData(URL), 'Stances')
    const out = {}
    for (const [name, raw] of Object.entries(table)) {
      if (raw?.WeaponType !== name) continue
      const damage = raw.Neutral?.Attacks?.[0]?.Dmg?.[0]
      if (damage > 0) out[name] = { stancelessMultiplier: damage / 100 }
    }
    if (Object.keys(out).length === 0) throw new Error(`${URL} has no weapon type combo`)
    return out
  }
}
