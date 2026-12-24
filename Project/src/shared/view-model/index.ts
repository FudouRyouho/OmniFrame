/**
 * @domain ViewModelContract — cut C→D (salida del motor, display-only / C1)
 *
 * Contrato consumer-shaped que la Capa D consume: la "hoja del arsenal" (qué
 * vale cada atributo). Presentation-neutral — lleva el token + el valor crudo +
 * la unidad por separado; la label y el nombre se componen en el borde vía
 * `lib/i18n`, y el formateo (ej. "47.0%") lo hace `lib/*`. NO es pasamanos
 * (no re-exporta el AttributeNode) ni pre-formateado (no hornea strings).
 *
 * `project()` es z2: función pura, React-free, compartida por D1 (UI) y D2 (CLI).
 *
 * Deuda liviana (deliberada): `project()` importa `type SimulationEntity` de
 * `@core` (solo el tipo → erased en runtime, sin ciclo `@core ↔ @shared`). El
 * smell direccional vive aquí por simplicidad hasta nombrar la capa z2 real.
 * Ver `docs/governance/open-questions.md` (OQ-ENGINE-FUTURE) y `closed-decisions.md` (DC-OQ-ENGINE-8).
 */
import type { SimulationEntity } from '@core/engine/contracts';
import type { ItemDomain, ItemKind, ItemFamily } from '@shared/types/base';
import { getPresentationMeta } from '@lib/format/stat-presentation';

export interface StatViewModel {
  /** Token del atributo (ej. `WEAPON_CRIT_CHANCE`). La label la compone i18n en el borde. */
  id: string;
  /** Valor resuelto, crudo. El formateo (toFixed, etc.) vive en `lib/*`. */
  value: number;
  unit: '%' | 'x' | 's' | '';
  category?: 'primary' | 'offensive' | 'utility' | 'elemental';
}

export interface EntityViewModel {
  /**
   * **Quién es**: la coordenada del participante en la escena (`squad.0.primary`, `hostile.1`). Es la
   * clave estable para apuntar a UNO en particular, y la que consume `consume().at(id)`.
   *
   * ⚠️ NO es lo que toma `consume().weapon(…)`, que selecciona por molde — la distinción importa
   * desde que dos participantes pueden compartir `unique_name` (`OQ-ENGINE-36`).
   */
  id: string;
  /** Canal del ensemble — lookup estable para la UI ('warframe' | 'primary' | …). */
  channel?: string;
  /** **Qué es**: el puntero al catálogo. El nombre legible lo resuelve i18n/data en el borde. */
  unique_name: string;
  /**
   * Taxonomía de arsenal — **sólo la portan los participantes que son ítems del loadout**. Un enemigo
   * participa del espacio sin ser un ítem del pipeline y entra con las tres ausentes (espejo de
   * `SimulationEntity.domain`, que ya era opcional).
   *
   * Eran obligatorias y el contrato quedó **más estricto que sus consumidores**: el único lector real
   * (`UpgradeView.tsx`) ya usaba optional chaining.
   */
  domain?: ItemDomain;
  kind?: ItemKind;
  family?: ItemFamily;
  stats: StatViewModel[];
}

export interface ViewModelContract {
  entities: EntityViewModel[];
}

/** Los canales que la UI cuenta como loadout activo. */
const MAIN_CHANNELS = ['warframe', 'primary', 'secondary', 'melee'];

/** Cuántos de los cuatro canales principales tienen un ítem. */
export function countActiveChannels(entities: EntityViewModel[]): number {
  return entities.filter(({ channel }) => channel !== undefined && MAIN_CHANNELS.includes(channel)).length;
}

/**
 * Proyecta la salida nativa de C (`snapshot(): SimulationEntity[]`) al contrato
 * de display. Pura y total: tira los 4 buckets internos del nodo y queda el
 * `final` + unidad + categoría por entidad. [D-7 Fase 4] unit/category ya NO viajan
 * en el nodo (el engine es puro) — se adjuntan acá por lookup keyed en el token,
 * vía `lib/format/stat-presentation`. La label NO va en el contrato: la adjunta el
 * proyector de presentación (`lib/format/stat-entry` → `toStatEntries`) en su borde.
 */
export function project(snapshot: SimulationEntity[]): ViewModelContract {
  return {
    entities: snapshot.map((entity) => ({
      id: entity.id,
      channel: entity.channel,
      unique_name: entity.unique_name,
      domain: entity.domain,
      kind: entity.kind,
      family: entity.family,
      stats: Object.entries(entity.attributes).map(([id, node]) => {
        const meta = getPresentationMeta(id);
        return {
          id,
          value: node.final,
          unit: meta.unit,
          category: meta.category,
        };
      }),
    })),
  };
}
