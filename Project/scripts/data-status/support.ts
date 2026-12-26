/**
 * Qué mueve un número en el motor. La vara es la de la app (`createEffectProbe`): acá sólo se decide
 * sobre qué portadores se le pregunta.
 */
import { EnsembleStore } from '@core/intention/ensemble-store'
import { createEffectProbe, type EffectSupport } from '@core/engine/output/effect-support'
import { createMountSupport } from '@providers/Ensemble/mount-support'
import { itemFit } from '@shared/compat/item-compat'
import { acceptsArcane, acceptsMod } from '@shared/compat/mod-compat'
import type { Arcane, BaseItem, Mod } from '@shared/types'
import { onPlayer, withAbilities, type LoadoutSlot, type LoadoutWeaponSlot } from '@shared/types/scene-compose'
import { best } from './effects.ts'

export type { EffectSupport }

export const SUPPORT_ORDER = ['computed', 'conditional', 'none'] as const satisfies readonly EffectSupport[]

export const LOADOUT_SLOTS = ['warframe', 'primary', 'secondary', 'melee', 'companion', 'companion_weapon'] as const satisfies readonly LoadoutSlot[]
export const WEAPON_SLOTS = ['primary', 'secondary', 'melee', 'companion_weapon'] as const satisfies readonly LoadoutWeaponSlot[]

const CARRIER = '/Lotus/Types/Sentinels/SentinelPowersuits/CarrierPowerSuit'

/** Los slots donde va cada tipo de mod. Uno que no está acá es de un sistema que el motor no simula. */
const MOD_SLOTS: Record<string, LoadoutSlot[]> = {
  'Warframe Mod': ['warframe'],
  'Primary Mod': ['primary'],
  'Shotgun Mod': ['primary'],
  'Secondary Mod': ['secondary'],
  'Melee Mod': ['melee'],
  'Companion Mod': ['companion', 'companion_weapon'],
}

/** Los de Conclave son del modo PvP. */
export const modSlots = (mod: Mod): LoadoutSlot[] =>
  mod.unique_name.includes('/PvPMods/') ? [] : MOD_SLOTS[mod.type ?? ''] ?? []

/** Uno por clase de ítem: preguntar por cada portador da las mismas respuestas y tarda tres veces más. */
function onePerClass(items: BaseItem[]): BaseItem[] {
  const byClass = new Map(items.map((item) => [`${item.kind}|${item.type}|${[...(item.tags ?? [])].sort().join()}`, item]))
  return [...byClass.values()]
}

export interface MountedSupport {
  support: EffectSupport
  /** El arsenal ofrece montarlo en algún ítem. */
  isOffered: boolean
}

export function createSupportMeter(catalog: BaseItem[]) {
  const mountSupport = createMountSupport()
  const bearers = Object.fromEntries(
    LOADOUT_SLOTS.map((slot) => [slot, catalog.filter((item) => itemFit(slot, item) === 'fits')]),
  ) as Record<LoadoutSlot, BaseItem[]>

  /** La mejor respuesta entre los portadores: se deja de preguntar cuando ya se computa. */
  function bestSupport<S extends LoadoutSlot>(
    slots: readonly S[],
    accepts: (slot: S, item: BaseItem) => boolean,
    ask: (slot: S, bearer: BaseItem) => EffectSupport,
  ): MountedSupport {
    let support: EffectSupport = 'none'
    let isOffered = false
    for (const slot of slots) {
      for (const bearer of onePerClass(bearers[slot].filter((item) => accepts(slot, item)))) {
        isOffered = true
        support = best(SUPPORT_ORDER, [support, ask(slot, bearer)])
        if (support === 'computed') return { support, isOffered }
      }
    }
    return { support, isOffered }
  }

  return {
    bearers,

    /** Sin un portador que lo acepte se pregunta igual, sobre el primer ítem de cada slot. */
    mod(mod: Mod): MountedSupport {
      const slots = modSlots(mod)
      const ask = (slot: LoadoutSlot, bearer: BaseItem) =>
        mountSupport(bearer.unique_name, { kind: 'mod', slot, uniqueName: mod.unique_name, level: mod.stats?.rank ?? 0 })
      const found = bestSupport(slots, (slot, item) => acceptsMod(slot, item, mod), ask)
      return found.isOffered ? found : { support: best(SUPPORT_ORDER, slots.map((slot) => ask(slot, bearers[slot][0]))), isOffered: false }
    },

    arcane: (arcane: Arcane): MountedSupport =>
      bestSupport(
        ['warframe', 'primary', 'secondary', 'melee'] as const,
        (slot, item) => acceptsArcane(slot, item, arcane),
        (slot, bearer) => mountSupport(bearer.unique_name, { kind: 'arcane', slot, uniqueName: arcane.unique_name, rank: arcane.max_rank ?? 0 }),
      ),

    perk: (weapons: string[], tier: number, perkId: string): MountedSupport =>
      bestSupport(
        WEAPON_SLOTS,
        (_slot, item) => weapons.includes(item.unique_name),
        (slot, bearer) => mountSupport(bearer.unique_name, { kind: 'perk', slot, tier, perkId }),
      ),

    /** La forma Incarnon es un perfil de ataque, no un perk. */
    incarnonForm: (weapons: string[]): MountedSupport =>
      bestSupport(
        WEAPON_SLOTS,
        (_slot, item) => weapons.includes(item.unique_name),
        (slot, bearer) => {
          const store = new EnsembleStore()
          store.setItem(slot, bearer.unique_name)
          const probe = createEffectProbe(store.getState())
          store.setActiveProfile(slot, 'incarnon_form')
          return probe(store.getState())
        },
      ),

    shard: (uniqueName: string, effectId: string): EffectSupport =>
      mountSupport(bearers.warframe[0].unique_name, {
        kind: 'shard', slot: 'warframe', shard: { uniqueName, effectId, isTauforged: false },
      }),

    /** Equipar el ítem: si el motor lo conoce, la escena gana un participante con sus stats. */
    item(slot: LoadoutSlot, item: BaseItem): EffectSupport {
      const store = new EnsembleStore()
      if (slot === 'companion_weapon') store.setItem('companion', CARRIER)
      const probe = createEffectProbe(store.getState())
      store.setItem(slot, item.unique_name)
      return probe(store.getState())
    },

    /** Activar la habilidad en su warframe, con un arma de cada canal para los buffs que caen en ellas. */
    ability(warframe: string, abilityId: string): EffectSupport {
      const store = new EnsembleStore()
      store.setItem('warframe', warframe)
      for (const slot of ['primary', 'secondary', 'melee'] as const) store.setItem(slot, bearers[slot][0].unique_name)
      const scene = store.getState()
      return createEffectProbe(scene)(onPlayer(scene, (player) => withAbilities(player, [{ uniqueName: abilityId }])))
    },
  }
}
