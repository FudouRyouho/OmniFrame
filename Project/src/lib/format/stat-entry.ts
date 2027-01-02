/**
 * @domain Format / Stat projection (React-free)
 * @status en-desarrollo
 *
 * [Stage B — proyector único] SSoT del corte `StatViewModel[] → StatEntry[]`: la única
 * proyección de stats del engine a filas listas para `StatPanel`. Mata los dos gemelos
 * inline (`UpgradeView` D1 y `oracle.ts` D2) que reinventaban este mapeo cada uno.
 *
 * React-free a propósito (vive en `lib/format/*`): D2 es el oráculo CLI y corre en Node.
 *
 * Tres piezas:
 *   - `StatEntry`     — tipo de fila de presentación (SSoT; lo consumen StatPanel + item-details).
 *   - `formatStatValue` — número + unidad → string. Tabla `unit→regla`, locale-free (sin `Intl`).
 *   - `toStatEntries` — proyector. Label por lookup en `stat-presentation`; los tokens de daño
 *     (sin label en el dict) la derivan de `DAMAGE_TYPE_DEFINITIONS` (su SSoT — decisión Stage A).
 */

import { getDamageTypeIconPath, normalizeDamageType, DAMAGE_TYPE_DEFINITIONS, type DamageType } from "@shared/types";
import type { StatViewModel } from "@shared/view-model";
import { getPresentationMeta, type PresentationMeta } from "./stat-presentation";
import { statTips, type StatTip } from "./stat-tips";

/** Fila de presentación. SSoT del tipo — `StatPanel` e `item-details` lo importan. */
export interface StatEntry {
  key: string;
  label: string;
  value: string | number;
  /** Separa secciones visualmente (ej. antes del bloque de daño). */
  isSectionHeader?: boolean;
  valueTone?: "default" | "accent";
  /** What the game says when pointing at the stat. */
  tip?: StatTip;
}

/**
 * Número + unidad → string de presentación. Tabla `unit→regla`, locale-free.
 * (Revisar más adelante — SSoT único a propósito, ver OQ-DATA-10.)
 */
export function formatStatValue(value: number, unit: PresentationMeta["unit"]): string {
  switch (unit) {
    case "%":
      return `${value.toFixed(1)}%`;
    case "x":
      return `${value.toFixed(2)}x`;
    case "s":
      return `${value.toFixed(1)}s`;
    case "":
    default:
      // multishot / magazine / daño: entero si es entero, si no 1 decimal.
      return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }
}

/** El tipo de daño que nombra un token `WEAPON_ADD_<TIPO>_DAMAGE`; `null` si no nombra ninguno. */
export function damageTypeOf(id: string): DamageType | null {
  const m = /^WEAPON_ADD_(.+)_DAMAGE$/.exec(id);
  return m ? normalizeDamageType(m[1]) ?? null : null;
}

/** El icono de la stat: hoy sólo lo tienen los tipos de daño. */
export function statIcon(id: string): string | null {
  const type = damageTypeOf(id);
  return type && getDamageTypeIconPath(type, "colored");
}

/** Token de nodo → label humana. meta.label primero; daño → SSoT; resto → humaniza el token. */
function resolveLabel(id: string, meta: PresentationMeta): string {
  if (meta.label) return meta.label;

  // Tokens de daño (`WEAPON_ADD_<TIPO>_DAMAGE`) sin label en el dict: derivar del SSoT del daño.
  const type = damageTypeOf(id);
  if (type && DAMAGE_TYPE_DEFINITIONS[type].label) return DAMAGE_TYPE_DEFINITIONS[type].label.toUpperCase();

  // Último recurso: humanizar el token (token desconocido / sin meta).
  return id.replace(/_/g, " ").toUpperCase();
}

/** Proyecta el contrato neutro del engine a filas de presentación. */
export function toStatEntries(stats: StatViewModel[]): StatEntry[] {
  return stats.map((s) => {
    const meta = getPresentationMeta(s.id);
    return {
      key: s.id,
      label: resolveLabel(s.id, meta),
      value: formatStatValue(s.value, s.unit),
    };
  });
}

/** La fila que cierra el grupo de daño en el arsenal. */
export const TOTAL_DAMAGE_KEY = "WEAPON_TOTAL_DAMAGE";

/** Bonos que el arsenal del juego no lista como stat: el desglose está en Advanced. */
const ADVANCED_ONLY = new Set(["AVATAR_ADD_FOURTH_ABILITY_STRENGTH", "WEAPON_ADD_HEADSHOT_MULT", "AVATAR_FLAT_ENERGY_REGEN", "AVATAR_FLAT_HEALTH_REGEN", "AVATAR_ADD_SHIELD_RECHARGE_RATE"]);

/**
 * Las filas de la columna de stats del arsenal. Como en el juego, un arma no muestra su daño base:
 * cierra con el total, la suma de los tipos por proyectil multiplicada por el multishot.
 */
export function toArsenalEntries(stats: StatViewModel[]): StatEntry[] {
  const perType = stats.filter(({ id }) => damageTypeOf(id));
  const isWeapon = perType.length > 0 && stats.some(({ id }) => id === "WEAPON_ADD_DAMAGE");
  if (!isWeapon) {
    const tips = statTips(stats);
    return toStatEntries(stats.filter(({ id }) => !ADVANCED_ONLY.has(id)))
      .map((entry) => (tips.has(entry.key) ? { ...entry, tip: tips.get(entry.key) } : entry));
  }

  const shots = stats.find(({ id }) => id === "WEAPON_ADD_MULTISHOT")?.value ?? 1;
  const total = perType.reduce((sum, { value }) => sum + value, 0) * shots;
  return [
    // A damage type at 0 is one the weapon does not deal: the game lists no row for it.
    ...toStatEntries(stats.filter(({ id, value }) =>
      id !== "WEAPON_ADD_DAMAGE" && !ADVANCED_ONLY.has(id) && !(value === 0 && damageTypeOf(id)))),
    { key: TOTAL_DAMAGE_KEY, label: "TOTAL", value: formatStatValue(total, "") },
  ];
}
