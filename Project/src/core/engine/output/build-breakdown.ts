/**
 * De dónde sale cada número de la build y cuánto aporta cada pieza: lo que muestra la vista Advanced.
 *
 * Ninguna de las dos cosas se calcula con una fórmula propia. Los términos salen del trace del motor,
 * y el aporte, de simular la misma escena sin la pieza. Un bono nuevo aparece solo.
 */
import { AbilityRepository } from '../resolve/hydration/AbilityRepository';
import type { EffectiveCadence } from "../formulas/weapon/dps";
import type { Scene, SlotMap } from '@shared/types/scene';
import { bearerAt, writeLoadoutBearer, type LoadoutBearers, type LoadoutSlot, type LoadoutWeaponSlot } from '@shared/types/scene-compose';
import type { AttributeId, EntityId, NodeBucket, SimulationContext, SimulationEntity, TraceStep } from '../contracts';
import { GLOBAL_DAMAGE_POOLS, isWeaponDamageToken } from '../contracts/damage-logic';
import { originId, type OriginKind } from '../contracts/origin';
import { CombatCalculator } from '../simulate/combat/CombatCalculator';
import { deriveInstance } from '../simulate/combat/damage-instance';
import { consume } from './consume';
import { listInstances, possibleStatusTypes, abilityInstances } from './build-instances';
import type { BuildInstance } from '../contracts/build-instance';
import { ItemRepository } from '../resolve/hydration/ItemRepository';

/** Una pieza montada en la build. `id` es su coordenada: dos piezas iguales tienen dos. */
export interface BuildSource {
  id: string;
  bearer: LoadoutSlot;
  kind: OriginKind;
  slot: number;
  /** El ítem. En un perk, su id dentro de la evolución. */
  uniqueName: string;
}

export interface FormulaTerm {
  bucket: NodeBucket | 'share';
  /** Suma, o factor en `multiplicative`. En `share`, % del daño base del arma que va a ese tipo. */
  amount: number;
  /** `BuildSource.id`. Ausente = lo trae el arma o la mecánica. */
  source?: string;
}

/** `((base + Σ base_flat) × (1 + Σ mods_add_pct / 100) + Σ total_flat) × Π multiplicative × Π scaledBy` */
export interface StatFormula {
  attribute: AttributeId;
  /** Para un tipo de daño, lo que trae el arma; sus términos `share` completan la base. */
  base: number;
  terms: FormulaTerm[];
  /** Pools de la misma entidad que lo multiplican: Serration y Roar sobre cada tipo de daño. */
  scaledBy: AttributeId[];
  value: number;
}

/** Lo que rinde un arma sin enemigo y sin contar los DoT. */
export interface DamagePath {
  /** Suma de los tipos de daño. */
  total: number;
  averageCrit: number;
  /** `total × averageCrit × multishot` */
  averageShot: number;
  /** Un arma de fuego. La melee no lo lleva: faltan los tiempos de cada golpe del combo. */
  gun?: { burst: number; sustained: number; reloadTime: number; cadence: EffectiveCadence };
}

export interface EntityBreakdown {
  id: EntityId;
  slot: LoadoutSlot;
  uniqueName: string;
  stats: StatFormula[];
  /** Del daño por tipo al daño por segundo. Sólo en armas. */
  path?: DamagePath;
  /** Cuántos tipos de estado se suponen en el objetivo: los del daño del arma. Sólo en armas y con condiciones. */
  assumedStatusTypes?: number;
  /** What one hit of a weapon produces (`listInstances`). */
  instances?: BuildInstance[];
  /** What the equipped abilities deal. Apart from `instances`: no view lists them yet (#213). */
  abilityInstances?: BuildInstance[];
}

export interface SourceContribution extends BuildSource {
  /** Dónde escribe un término. Vacío = el motor no usa nada de la pieza con esta build. */
  landsIn: { entity: EntityId; attribute: AttributeId }[];
  /**
   * Por arma cuyo DPS cambia, cuánto lo multiplica. `Infinity` si sin ella no hay DPS. Vale también en una
   * melee, cuyo DPS no se conoce: lo que falta es igual con la pieza y sin ella.
   */
  dps: Record<EntityId, number>;
}

export interface BuildBreakdown {
  entities: EntityBreakdown[];
  sources: SourceContribution[];
}

export interface BreakdownOptions {
  /** Cada condición y cada buff con stacks al máximo, o todo en reposo. */
  conditionals: boolean;
}

const SLOTS: readonly LoadoutSlot[] = ['warframe', 'companion', 'primary', 'secondary', 'melee', 'companion_weapon'];
const entityIdOf = (slot: LoadoutSlot): EntityId => `squad.0.${slot}`;
/** Diferencia relativa por debajo de la cual es ruido de coma flotante. */
const NOISE = 1e-9;

/** Todo lo montado, portador por portador y en el orden de los slots. */
export function buildSources(scene: Scene): BuildSource[] {
  return SLOTS.flatMap((bearer) => {
    const item = bearerAt(scene, bearer) as Partial<LoadoutBearers['warframe'] & LoadoutBearers['primary']> | undefined;
    if (!item) return [];
    const list = (kind: OriginKind, mounted: SlotMap<{ uniqueName: string }> | { uniqueName: string }[] | undefined) =>
      Object.entries(mounted ?? {}).filter(([, piece]) => piece?.uniqueName).map(([key, { uniqueName }]): BuildSource => {
        const slot = Number(key);
        return { id: originId({ bearer: entityIdOf(bearer), kind, slot }), bearer, kind, slot, uniqueName };
      });
    const perks = Object.fromEntries(Object.entries(item.evolutionPerks ?? {}).map(([tier, id]) => [tier, { uniqueName: id }]));
    return [
      ...list('mod', item.mods), ...list('arcane', item.arcanes), ...list('perk', perks),
      ...list('shard', item.shards), ...list('ability', item.abilities),
    ];
  });
}

const FIELD = { mod: 'mods', arcane: 'arcanes', perk: 'evolutionPerks', shard: 'shards', ability: 'abilities' } as const;

/** La misma escena sin una pieza. Los slots vecinos conservan su índice, que decide cómo combinan los elementos. */
function withoutSource(scene: Scene, { bearer, kind, slot }: BuildSource): Scene {
  const item = bearerAt(scene, bearer) as unknown as Record<string, unknown>;
  const mounted = item[FIELD[kind]] as object;
  const rest = Array.isArray(mounted)
    ? mounted.filter((_, index) => index !== slot)
    : Object.fromEntries(Object.entries(mounted).filter(([key]) => Number(key) !== slot));
  return writeLoadoutBearer(scene, bearer, { ...item, [FIELD[kind]]: rest } as never);
}

const AT_REST: Partial<SimulationContext> = { flags: {} };
const conditionalsWith = (statusTypes: number): Partial<SimulationContext> => ({ variables: { status_type_count: statusTypes } });

const statusTypesOf = (weapon: SimulationEntity): number =>
  possibleStatusTypes(listInstances([weapon]), weapon.id).length;

const metricsOf = (weapon: SimulationEntity) =>
  CombatCalculator.project(weapon, { active_profile_id: 'base', flags: {}, variables: {} });

/** El DPS; en una melee, el daño por golpe a su velocidad de ataque, que sólo sirve para comparar. */
const outputOf = (weapon: SimulationEntity): number =>
  weapon.kind === 'melee'
    ? metricsOf(weapon).average_shot * (weapon.attributes['MELEE_ADD_ATTACK_SPEED']?.final ?? 1)
    : metricsOf(weapon).burst_dps;

function pathOf(weapon: SimulationEntity): DamagePath {
  const metrics = metricsOf(weapon);
  return {
    total: deriveInstance(weapon).moddedBase,
    averageCrit: metrics.average_crit_multiplier,
    averageShot: metrics.average_shot,
    ...(weapon.kind === 'melee' ? {} : {
      gun: {
        burst: metrics.burst_dps, sustained: metrics.sustained_dps, reloadTime: metrics.reload_time,
        cadence: metrics.cadence,
      },
    }),
  };
}

const isWeapon = (entity: SimulationEntity): boolean => entity.domain === 'weapon';

/** Los ataques de una melee que se listan junto al normal, por el nombre de su perfil. */
const MELEE_ATTACKS = {
  slide_attack: 'Slide Attack',
  slam_attack: 'Slam Attack',
  heavy_attack: 'Heavy Attack',
  heavy_slam_attack: 'Heavy Slam Attack',
} as const;

/** Las instancias de esos ataques: la misma escena resuelta con cada perfil activo. */
function meleeAttacks(scene: Scene, weapon: SimulationEntity, context: Partial<SimulationContext>): BuildInstance[] {
  const slot = weapon.channel as LoadoutWeaponSlot;
  const bearer = bearerAt(scene, slot);
  if (weapon.kind !== 'melee' || !bearer) return [];
  const profiles = ItemRepository.getDNA(weapon.unique_name)?.profiles ?? {};

  return Object.entries(MELEE_ATTACKS).flatMap(([profile, attack]) => {
    if (!profiles[profile]) return [];
    const target = writeLoadoutBearer(scene, slot, { ...bearer, activeProfile: profile });
    const resolved = consume(target, context).snapshot().find(({ id }) => id === weapon.id)!;
    // El multiplicador sin stance es del golpe normal.
    return listInstances([{ ...resolved, stanceless_multiplier: undefined }]).map((instance) => ({
      ...instance,
      attack,
      id: `${instance.id}@${profile}`,
      ...(instance.parent ? { parent: `${instance.parent}@${profile}` } : {}),
    }));
  });
}

export function breakDownBuild(scene: Scene, { conditionals }: BreakdownOptions): BuildBreakdown {
  // Condition Overload cuenta los tipos de estado del objetivo, y cada arma aplica los suyos. Se fijan
  // una vez con la build entera: sacar un mod de Heat no le quita Heat al objetivo que se supone.
  const byStatusTypes = new Map<number, SimulationEntity[]>();
  const plain = consume(scene, conditionals ? {} : AT_REST).snapshot().filter((entity) => entity.channel !== 'enemy');
  const assumed = new Map(plain.map((entity) => [entity.id, conditionals && isWeapon(entity) ? statusTypesOf(entity) : 0]));
  for (const entity of plain) {
    const count = assumed.get(entity.id)!;
    byStatusTypes.set(count, [...(byStatusTypes.get(count) ?? []), entity]);
  }

  /** Las entidades de una escena, cada una resuelta contra el objetivo que le toca. */
  const resolveAll = (target: Scene, trace: boolean) => [...byStatusTypes].flatMap(([count, group]) => {
    const result = consume(target, conditionals ? conditionalsWith(count) : AT_REST, { trace });
    const ids = new Set(group.map(({ id }) => id));
    return result.snapshot().filter(({ id }) => ids.has(id)).map((entity) => ({ entity, probe: result.at(entity.id) }));
  });

  const resolved = resolveAll(scene, true);
  const everyEntity = resolved.map(({ entity }) => entity);
  /** What the abilities of a participant deal. Which augments are mounted is not read yet. */
  const abilitiesOf = (entity: SimulationEntity): BuildInstance[] => {
    const bearer = bearerAt(scene, entity.channel as LoadoutSlot);
    const abilities = bearer && 'abilities' in bearer ? bearer.abilities ?? [] : [];
    return abilities.flatMap((ability) => abilityInstances(
      entity.id, ability.uniqueName,
      AbilityRepository.getEmissions(ability.uniqueName, entity.id, everyEntity, ability.slot),
    ));
  };
  const entities = resolved.map(({ entity, probe }): EntityBreakdown => ({
    id: entity.id,
    slot: entity.channel as LoadoutSlot,
    uniqueName: entity.unique_name,
    stats: Object.keys(entity.attributes).map((attribute) => formulaOf(entity, attribute, probe.trace(attribute))),
    ...(isWeapon(entity) ? {
      path: pathOf(entity),
      instances: [
        ...listInstances([entity]),
        ...meleeAttacks(scene, entity, conditionals ? conditionalsWith(assumed.get(entity.id)!) : AT_REST),
      ],
    } : {}),
    abilityInstances: abilitiesOf(entity),
    ...(assumed.get(entity.id) ? { assumedStatusTypes: assumed.get(entity.id) } : {}),
  }));

  const output = new Map(resolved.filter(({ entity }) => isWeapon(entity)).map(({ entity }) => [entity.id, outputOf(entity)]));
  const sources = buildSources(scene).map((source): SourceContribution => {
    const landsIn = entities.flatMap(({ id, stats }) =>
      stats.filter(({ terms }) => terms.some((term) => term.source === source.id)).map(({ attribute }) => ({ entity: id, attribute })));
    // Sin término en ningún lado no hay nada que medir, y simular es lo caro.
    if (landsIn.length === 0) return { ...source, landsIn, dps: {} };
    const dps: SourceContribution['dps'] = {};
    for (const { entity } of resolveAll(withoutSource(scene, source), false)) {
      if (!isWeapon(entity)) continue;
      const ratio = output.get(entity.id)! / outputOf(entity);
      if (Math.abs(ratio - 1) > NOISE) dps[entity.id] = ratio;
    }
    return { ...source, landsIn, dps };
  });

  return { entities, sources };
}

function formulaOf(entity: SimulationEntity, attribute: AttributeId, trace: TraceStep[]): StatFormula {
  const node = entity.attributes[attribute];
  const share = entity.damage_shares?.[attribute];
  const terms = trace.flatMap(({ moved, origin }): FormulaTerm[] =>
    moved ? [{ bucket: moved.bucket, amount: moved.amount, ...(origin ? { source: origin } : {}) }] : []);
  return {
    attribute,
    base: share ? share.innate : node.base,
    terms: share
      ? [...share.mods.map(({ percentage, origin }): FormulaTerm => ({ bucket: 'share', amount: percentage, ...(origin ? { source: origin } : {}) })), ...terms]
      : terms,
    scaledBy: isWeaponDamageToken(attribute) ? GLOBAL_DAMAGE_POOLS.filter((pool) => entity.attributes[pool]) : [],
    value: node.final,
  };
}
