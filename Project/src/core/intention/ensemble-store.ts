/**
 * @domain Core / Capa A — intención
 * @SSoT docs/domains/engine/design/simulation-architecture.md
 *
 * El contenedor de la build: guarda una `Scene` y avisa cuando cambia. No conoce React ni el motor.
 * La UI lo usa por un adaptador (`@providers/Ensemble/EnsembleProvider`); otro framework escribiría
 * el suyo sobre `getState` y `subscribe`.
 */
import { EMPTY_SCENE, type Scene, type ModIntent, type ArcaneIntent, type ShardIntent, type AbilityIntent, type WeaponIntent } from '@shared/types/scene';
import {
  bearerAt, writeLoadoutBearer,
  type LoadoutBearers, type LoadoutSlot, type LoadoutWeaponSlot,
} from '@shared/types/scene-compose';

type Listener = (scene: Scene) => void;

const MAX_ITEM_RANK = 30;

/** Copia de `map` con la clave escrita, o sin ella si `value` es `null`. */
function withEntry<T>(map: Record<number, T> | undefined, key: number, value: T | null): Record<number, T> {
  const next = { ...map };
  if (value === null) delete next[key];
  else next[key] = value;
  return next;
}

export class EnsembleStore {
  private state: Scene = structuredClone(EMPTY_SCENE);
  private listeners = new Set<Listener>();

  /** La escena actual. Cada cambio la reemplaza por otra: comparar referencias alcanza para detectarlo. */
  getState(): Scene {
    return this.state;
  }

  /** Avisa en cada cambio. Devuelve la función que cancela el aviso. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Equipa un ítem, o vacía el canal con `null`. Un ítem distinto entra con los slots vacíos: lo
   * montado pertenece al ítem anterior.
   */
  setItem(slot: LoadoutSlot, uniqueName: string | null): void {
    if (bearerAt(this.state, slot)?.uniqueName === (uniqueName ?? undefined)) return;
    if (uniqueName === null) {
      this.commit(writeLoadoutBearer(this.state, slot, null));
      return;
    }
    const isWeapon = slot !== 'warframe' && slot !== 'companion';
    this.commit(writeLoadoutBearer(this.state, slot, {
      uniqueName,
      rank: MAX_ITEM_RANK,
      ...(isWeapon ? { activeProfile: 'base' } : {}),
    }));
  }

  setMod(slot: LoadoutSlot, index: number, mod: ModIntent | null): void {
    this.update(slot, (bearer) => ({ ...bearer, mods: withEntry(bearer.mods, index, mod) }));
  }

  /** Un compañero no tiene slots de arcano en el juego, y el motor rechaza la escena que los declara. */
  setArcane(slot: Exclude<LoadoutSlot, 'companion'>, index: number, arcane: ArcaneIntent | null): void {
    this.update(slot, (bearer) => ({ ...bearer, arcanes: withEntry(bearer.arcanes, index, arcane) }));
  }

  /**
   * Escribe o quita un shard del warframe. `Scene` los guarda en una lista sin huecos: un índice más
   * allá del final ocupa el primer lugar libre.
   */
  setShard(index: number, shard: ShardIntent | null): void {
    this.update('warframe', (warframe) => {
      const shards = [...(warframe.shards ?? [])];
      if (shard) shards.splice(index, 1, shard);
      else shards.splice(index, 1);
      return { ...warframe, shards };
    });
  }

  /**
   * Las habilidades activas del warframe. Entran en el orden de sus slots, que es el orden en que nacen
   * sus golpes derivados: quien llama manda la lista entera.
   */
  setAbilities(abilities: AbilityIntent[]): void {
    this.update('warframe', (warframe) => ({ ...warframe, abilities }));
  }

  /** Elige el perk de un tier de evolución, o lo quita con `null`. */
  setEvolutionPerk(slot: LoadoutWeaponSlot, tier: number, perkId: string | null): void {
    this.update(slot, (weapon) => ({ ...weapon, evolutionPerks: withEntry(weapon.evolutionPerks, tier, perkId) }));
  }

  /** El bono de valencia de un arma adversaria, o lo quita con `null`. */
  setValence(slot: LoadoutWeaponSlot, valence: WeaponIntent['valence'] | null): void {
    this.update(slot, (weapon) => {
      const next = { ...weapon };
      if (valence) next.valence = valence;
      else delete next.valence;
      return next;
    });
  }

  /** Cambia el perfil de ataque activo: `'base'`, `'incarnon_form'`… */
  setActiveProfile(slot: LoadoutWeaponSlot, profileId: string): void {
    this.update(slot, (weapon) => ({ ...weapon, activeProfile: profileId }));
  }

  clear(): void {
    this.commit(structuredClone(EMPTY_SCENE));
  }

  private update<S extends LoadoutSlot>(slot: S, change: (bearer: LoadoutBearers[S]) => LoadoutBearers[S]): void {
    const bearer = bearerAt(this.state, slot);
    if (!bearer) throw new Error(`[EnsembleStore] no hay ningún ítem en "${slot}" sobre el que montar.`);
    this.commit(writeLoadoutBearer(this.state, slot, change(bearer)));
  }

  private commit(scene: Scene): void {
    this.state = scene;
    this.listeners.forEach((listener) => listener(scene));
  }
}

/** La build de la app: una sola para todo su ciclo de vida. */
export const ensembleStore = new EnsembleStore();
