/**
 * Capa D: qué parte de lo que el arsenal ofrece puede computar el motor. La UI lo usa para
 * deshabilitar lo que no movería ningún número, en vez de ofrecerlo como si funcionara.
 */
import { EnsembleStore } from '@core/intention/ensemble-store';
import { changedAttributes, createEffectProbe, type EffectSupport } from '@core/engine/output/effect-support';
import { ModRepository } from '@core/engine/resolve/hydration/ModRepository';
import { resolveUpgradeEntry } from '@shared/types/modifier';
import type { Scene, ShardIntent } from '@shared/types/scene';
import type { LoadoutSlot, LoadoutWeaponSlot } from '@shared/types/scene-compose';

export type { EffectSupport };

export type Mountable =
  | { kind: 'mod'; slot: LoadoutSlot; uniqueName: string; level: number }
  | { kind: 'arcane'; slot: Exclude<LoadoutSlot, 'companion'>; uniqueName: string; rank: number }
  | { kind: 'shard'; slot: 'warframe'; shard: ShardIntent }
  | { kind: 'perk'; slot: LoadoutWeaponSlot; tier: number; perkId: string };

const REFERENCE_ITEMS: Record<LoadoutSlot, string> = {
  warframe: '/Lotus/Powersuits/Volt/Volt',
  primary: '/Lotus/Weapons/Tenno/Rifle/Rifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
  companion: '/Lotus/Types/Sentinels/SentinelPowersuits/CarrierPowerSuit',
  companion_weapon: '/Lotus/Types/Sentinels/SentinelWeapons/SentShotgun',
};

/**
 * Con quién se simula cada portador. Hay efectos que caen en otro ítem que el que los porta —un aura
 * que sube el daño de la melee—, y sin destino parecerían no implementados.
 */
const SIMULATED_WITH: Record<LoadoutSlot, LoadoutSlot[]> = {
  warframe: ['warframe', 'primary', 'secondary', 'melee', 'companion'],
  primary: ['warframe', 'primary'],
  secondary: ['warframe', 'secondary'],
  // Una melee puede bufar la secundaria (Combo Fury).
  melee: ['warframe', 'secondary', 'melee'],
  companion: ['warframe', 'companion', 'companion_weapon'],
  companion_weapon: ['warframe', 'companion', 'companion_weapon'],
};

/** Las clases que el fusil de referencia no cubre, para las auras que sólo llegan a una. */
const REFERENCE_CLASS_PRIMARY: Record<string, string> = {
  Shotgun: '/Lotus/Weapons/Tenno/Shotgun/Shotgun',
  Sniper: '/Lotus/Weapons/Tenno/Rifle/TennoSniperRifle',
};

function referencePrimary(item: Mountable): string {
  if (item.kind !== 'mod') return REFERENCE_ITEMS.primary;
  const classes = ModRepository.getDeclaredStats(item.uniqueName).flatMap((stat) => stat.weapon_classes ?? []);
  if (classes.length === 0 || classes.includes('Rifle')) return REFERENCE_ITEMS.primary;
  return REFERENCE_CLASS_PRIMARY[classes[0]] ?? REFERENCE_ITEMS.primary;
}

/** Y un enemigo, para los efectos que caen sobre él. */
const REFERENCE_ENEMY = { uniqueName: '/Lotus/Types/Enemies/Grineer/AIWeek/Avatars/RocketBombardAvatar', level: 100 };

const sceneOf = (store: EnsembleStore): Scene => ({ ...store.getState(), hostile: [REFERENCE_ENEMY] });

function referenceStore(slot: LoadoutSlot, bearer: string, primary: string): EnsembleStore {
  const store = new EnsembleStore();
  const references = { ...REFERENCE_ITEMS, primary };
  for (const channel of SIMULATED_WITH[slot]) {
    store.setItem(channel, channel === slot ? bearer : references[channel]);
  }
  return store;
}

function mount(store: EnsembleStore, item: Mountable): void {
  switch (item.kind) {
    case 'mod': return store.setMod(item.slot, 0, { uniqueName: item.uniqueName, level: item.level });
    case 'arcane': return store.setArcane(item.slot, 0, { uniqueName: item.uniqueName, rank: item.rank });
    case 'shard': return store.setShard(0, item.shard);
    case 'perk': return store.setEvolutionPerk(item.slot, item.tier, item.perkId);
  }
}

/** Devuelve la consulta. Recuerda las respuestas: dependen del ítem portador, no del resto de la build. */
export function createMountSupport(): (bearer: string, item: Mountable) => EffectSupport {
  const probes = new Map<string, ReturnType<typeof createEffectProbe>>();
  const answers = new Map<string, EffectSupport>();
  return (bearer, item) => {
    const key = `${bearer}|${JSON.stringify(item)}`;
    const known = answers.get(key);
    if (known) return known;

    const primary = referencePrimary(item);
    const store = referenceStore(item.slot, bearer, primary);
    const probeKey = `${item.slot}|${bearer}|${primary}`;
    const probe = probes.get(probeKey) ?? createEffectProbe(sceneOf(store));
    probes.set(probeKey, probe);
    mount(store, item);
    const answer = probe(sceneOf(store));
    answers.set(key, answer);
    return answer;
  };
}

const missing = new Map<string, string[]>();

/** Las líneas de un mod que no mueven ningún número, con el valor de su rango. */
export function missingEffects(bearer: string, item: Extract<Mountable, { kind: 'mod' }>): string[] {
  const declared = ModRepository.getDeclaredStats(item.uniqueName);
  // Con un solo efecto no hay parte que falte: o se computa o el mod sale como no implementado.
  if (declared.length < 2) return [];
  const key = `${bearer}|${JSON.stringify(item)}`;
  const known = missing.get(key);
  if (known) return known;

  const store = referenceStore(item.slot, bearer, referencePrimary(item));
  const base = sceneOf(store);
  mount(store, item);
  const changed = changedAttributes(base, sceneOf(store));
  const answer = declared
    .filter(({ values }) => !values.some(({ upgrade_type }) => {
      const entry = resolveUpgradeEntry(upgrade_type);
      return entry && changed.has(entry.attr);
    }))
    .map(({ label, values }) => label.replace(/\|val(\d+)\|/g, (_, n) => {
      const value = values[Number(n) - 1]?.base_value;
      return String(Math.abs(Number(Array.isArray(value) ? value[item.level] ?? value.at(-1) : value)));
    }));
  missing.set(key, answer);
  return answer;
}

/** La consulta de la app: comparte las respuestas entre pantallas. */
export const mountSupport = createMountSupport();
