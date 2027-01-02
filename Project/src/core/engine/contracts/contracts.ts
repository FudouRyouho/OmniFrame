/**
 * @domain Engine / Contracts
 *
 * Cortes de frontera (DTOs) entre capas: entrada A1, gemelo B,
 * intención A2, salida C y salida C→D.
 */

import type { ShotTiming } from "../formulas/weapon/dps";
import type { ItemDomain, ItemKind, ItemFamily } from '@shared/types/base';
import type { CoBehavior } from '@shared/types/modifier';
import type { DamageType } from '@shared/types';
import type { EntityId, AttributeId, AttributeNode } from './primitives';
import type { HitRule } from './hit-rules';

export type { CoBehavior };

export interface SimulationEntity {
  id: EntityId;
  unique_name: string;
  channel?: string; // EquipmentChannel name ('warframe' | 'primary' | 'secondary' | 'melee' | ...)

  // Taxonomía (Sincronizada con SSoT) — SÓLO para participantes que son ítems del arsenal.
  // Un enemigo no tiene ninguna de las tres: no está en el vocabulario `ItemDomain` y no debería
  // estarlo (agregar 'enemy' ahí sería declarar que un enemigo es un ítem del pipeline).
  domain?: ItemDomain;
  kind?: ItemKind;
  family?: ItemFamily;
  /** What kind of weapon this is (`Rifle`, `Shotgun`, `Sniper`…), the dataset `type`. */
  weapon_class?: string;

  /**
   * Facción canónica (`docs/semantic/factions.md`) — el ESPEJO de `domain`/`kind`/`family` del lado
   * hostil: un ítem del arsenal no tiene facción, un enemigo no tiene domain. La lee `resolveHit`
   * vía `targetFactionMult` (matriz ③), y por eso es **campo y no tag**: `tags` contesta *qué es*
   * esto en una lista de strings, mientras que ésta se consulta POR VALOR (`FACTION_BONUS[token][f]`).
   * Vivía como `tags[1]`, donde leerla obligaba a confiar en una posición.
   */
  faction?: string;

  /**
   * Qué unidad ES, cuando eso cambia qué ley recibe (`contracts/unit-class.ts`). **Campo y no tag**,
   * por el mismo motivo que `faction`: se consulta POR VALOR (`RECEIVER_MAX_STACKS[clase]`), no por
   * presencia en una lista. Ausente = no tiene regla propia, que es el caso de casi toda entidad.
   *
   * **Es distinto de `channel`**, que declara qué física base le toca: el acólito lleva
   * `channel: 'enemy'` y **debe** llevarlo —sin él no tiene vitales— mientras recibe otra ley de
   * status. Dos preguntas, dos campos.
   *
   * **Escalar, RESUELTO (#38).** Era conjunto "por delante de su caso", con la revisión condicionada a
   * cómo entrara Eximus: si terminaba siendo identidad de la fila, un Kuva Bombard Eximus sería dos
   * clases y un escalar tendría que elegir. No fue así — §22 fija que Eximus **se decide al
   * instanciar**, y el canal construido es `HostileIntent.isEximus` (la pregunta del escenario), no
   * este campo. Ningún portador conocido porta dos clases; el array era forma sin caso.
   */
  unit_class?: string;

  /** Carga y espera entre disparos del ataque hidratado. Sólo en armas de fuego. */
  shot_timing?: ShotTiming;
  persistence: 'PE' | 'TE'; // Pure Entity | Transient Entity
  tags: string[];
  /**
   * Marcas de ruteo — **a qué destinos responde** la entidad, no qué es. Distinto de `tags`, que
   * arrastra la taxonomía del ítem (`[domain, kind, family, …]`) y por eso sólo puede contestar
   * "qué es esto"; una marca la puede portar cualquier participante, venga o no del loadout.
   *
   * POR QUÉ EXISTE. `resolveFamilyEntities` ruteaba por `domain`: un buff `AVATAR_*` alcanzaba a
   * `domain === 'warframe'` y nada más. Un compañero, un specter o un objetivo de defensa nunca
   * podrían recibirlo — no por una decisión, sino porque no son ítems del loadout. El ruteo
   * preguntaba *qué es* la entidad cuando la pregunta del juego es *a quién alcanza* el efecto.
   *
   * **SOLO RUTEO.** Las leyes físicas (vitales, mitigación, gate) se eligen por `channel`, que es la
   * clase de unidad — ver `contracts/unit-class.ts`. Consultar `routes` para eso hacía que el
   * compañero heredara la física del warframe por portar la marca que **necesita** para el ruteo.
   */
  routes?: string[];
  /**
   * De quién cuelga este participante (`arch-decisions §18`, árbol de propiedad). Ausente = de la
   * raíz —el Jugador, que no se materializa—. Lo declara el espacio, viaja en el intent y **el motor
   * no lo lee**: es del ruteo, que necesita separar "las armas del warframe" de "el arma del
   * compañero" cuando ambas portan la marca `weapon`.
   */
  owner?: EntityId;
  attributes: Record<AttributeId, AttributeNode>;
  // Ruteo CO/GunCO YA RESUELTO al perfil activo de ESTA entidad (StaticHydrator lo baja
  // de innate_dna.co_behavior[perfil]). El motor lo consume directo — no vuelve a mirar el
  // perfil ni un active_profile_id global (que es único para toda la sim y no modela el
  // perfil por-arma). Ausente = gap. Ver arch-decisions §9.
  co_behavior?: CoBehavior;
  /** Qué hace nacer cada golpe de esta arma. Ausente = nada (`hit-rules.ts`). */
  hit_rules?: HitRule[];
  innate_dna?: MutatedDNA;
  /** Melee without a stance: damage per impact of its class's first neutral hit. */
  stanceless_multiplier?: number;
  /**
   * Enriquecimiento C1→C2 para el escalado de DoT (`simulation-architecture §2.0.1`;
   * `references/wiki/mechanics/status-effects.md §Procs de tipo DoT` + `ingame-tests/dot-scaling.md`).
   * El DoT NO escala con el daño COMPUESTO (que incluye mods de elemento) sino con el **base innato ×
   * base-damage-mods**; y el `own_element` sale de los mods del propio elemento. Ambos se pierden al
   * componer (`DamageCombiner` los descarta) — C1 los preserva acá para que C2 no los reconstruya.
   */
  dot_scaling?: {
    /** Σ del daño innato (pre-combine, pre-Serration). × serrationMult = `modded_base` del DoT. */
    innateBaseTotal: number;
    /** Σ % de mods del propio elemento por tipo (Hellfire→heat). Físicos NO cuentan; Slash → ausente. */
    ownElementBonusPct: Partial<Record<DamageType, number>>;
  };
  /**
   * Con qué se armó la base de cada tipo de daño, por token. Sin esto no se puede escribir su fórmula:
   * los mods de elemento entran en la composición y no dejan modifier.
   */
  damage_shares?: Record<AttributeId, { innate: number; mods: { percentage: number; origin?: string }[] }>;
}

export interface MutatedDNA {
  /**
   * El **puntero al catálogo**, no una identidad de participante. Se llamaba `entity_id` y estaba
   * tipado `EntityId`, y las dos cosas mentían: un molde describe *qué es* algo y por definición no
   * distingue dos instancias suyas. Mientras la entidad copiaba este campo como su `id`, dos
   * participantes del mismo ítem nacían iguales (`OQ-ENGINE-36`). Quién es lo acuña el espacio.
   */
  unique_name: string;
  /** Ver `SimulationEntity.domain`: sólo los participantes que son ítems del arsenal la tienen. */
  domain?: ItemDomain;
  kind?: ItemKind;
  family?: ItemFamily;
  /** Ver `SimulationEntity.weapon_class`. */
  weapon_class?: string;
  /** Ver `SimulationEntity.faction`: el espejo del lado hostil de `domain`/`kind`/`family`. */
  faction?: string;
  /** Ver `SimulationEntity.unit_class`: qué unidad es, cuando eso cambia qué ley recibe. */
  unit_class?: string;
  tags: string[];
  profiles: Record<string, Record<AttributeId, number>>; // 'base', 'alt', 'incarnon'
  // Keyed por profile_name (igual que profiles) — el behavior es por-ataque, no por-arma.
  // Ausencia de entrada = gap: sin clasificar, el engine NO asume adding. Espejo cualitativo
  // de profiles (que es cuantitativo). Reemplaza el muerto `behaviors: string[]` (engine v1,
  // prototipo prematuro de CO con la granularidad y el tipo inversos — purgado 2026-07-03).
  co_behavior?: Record<string, CoBehavior>;
  stanceless_multiplier?: number;
}

export interface SimulationContext {
  active_profile_id: string; // 'base' | 'alt' | 'incarnon'
  flags: Record<string, boolean>;
  variables: Record<string, number>;
  // `laws` RETIRADO (§17, ver `primitives.ts`). La Escena ya lo excluía; el contexto lo transportaba
  // cuatro saltos hasta un campo que —tras mover los parámetros junto a su fórmula— nadie leía.
  target?: {
    id: string;
    attributes: Record<string, number>;
  };
}

/** Los cuatro acumuladores de un nodo. */
export type NodeBucket = 'base_flat' | 'mods_add_pct' | 'total_flat' | 'multiplicative';

export interface TraceStep {
  pass: number;
  source: string;
  operation: string;
  impact: number;
  resulting_value: number;
  condition_met?: boolean;
  context_value?: number;
  /** La pieza de la escena que lo pone (`contracts/origin.ts`). Ausente = intrínseco del arma. */
  origin?: string;
  /** El acumulador del nodo que movió, y cuánto: la suma o, en `multiplicative`, el factor. */
  moved?: { bucket: NodeBucket; amount: number };
}

export interface TraceResponse {
  entity_id: EntityId;
  attribute_id: AttributeId;
  trace: TraceStep[];
}
