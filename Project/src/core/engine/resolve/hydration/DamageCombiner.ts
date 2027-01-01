/**
 * @domain Simulation-v2 / Logic / Damage
 * @status en-desarrollo
 */

import { damageTypeFromToken, damageTokenFromType } from "../../contracts/damage-logic";
import { PRIMARY_ELEMENTS, resolveElementalCombination } from "../../formulas/common/status-base";

export interface ElementalMod {
  type: string; // AttributeId / token D-6 (e.g. "WEAPON_ADD_HEAT_DAMAGE")
  percentage: number; // e.g. 90 for +90%
  index: number;
  origin?: string; // Qué pieza de la escena lo pone (`contracts/origin.ts`)
}

/** Con qué se armó un tipo de daño: lo que el arma trae y los mods que suman a él. */
export interface DamageShare {
  value: number;
  innate: number;
  mods: ElementalMod[];
}

export const PHYSICAL_TYPES = ["WEAPON_ADD_IMPACT_DAMAGE", "WEAPON_ADD_PUNCTURE_DAMAGE", "WEAPON_ADD_SLASH_DAMAGE"];

/** The physical type a conversion token turns all base physical damage into. */
export function conversionTarget(token: string): string | undefined {
  const name = /^WEAPON_CONVERT_PHYSICAL_TO_(IMPACT|PUNCTURE|SLASH)$/.exec(token)?.[1];
  return name && `WEAPON_ADD_${name}_DAMAGE`;
}

/** Moves the base physical damage to one type; the total stays. */
export function convertPhysical(damage: Record<string, number>, target: string): Record<string, number> {
  const physical = PHYSICAL_TYPES.reduce((sum, type) => sum + (damage[type] ?? 0), 0);
  const rest = Object.fromEntries(Object.entries(damage).filter(([type]) => !PHYSICAL_TYPES.includes(type)));
  return physical > 0 ? { ...rest, [target]: physical } : rest;
}

/** Adaptadores token↔type sobre la ley SSoT (`formulas/common/status-base`). */
function isPrimaryElement(token: string): boolean {
  const type = damageTypeFromToken(token);
  return type !== null && PRIMARY_ELEMENTS.has(type);
}

function combineElementTokens(tokenA: string, tokenB: string): string | null {
  const a = damageTypeFromToken(tokenA);
  const b = damageTypeFromToken(tokenB);
  if (!a || !b) return null;
  const result = resolveElementalCombination(new Set([a, b]));
  return result ? damageTokenFromType(result) : null;
}

/** Innate elements, and whatever combines like them, pair in this order (`damage-types.wikitext`, "HCET"). */
export const INNATE_ORDER = ['HEAT', 'COLD', 'ELECTRICITY', 'TOXIN'].map((type) => `WEAPON_ADD_${type}_DAMAGE`);

export class DamageCombiner {
  /**
   * Combina elementos primarios basándose en la jerarquía de slots de Warframe.
   */
  public static combine(
    innateDamage: Record<string, number>,
    mods: ElementalMod[],
    /** Elements that add to the base like a mod and combine like an innate one. */
    innateLike: ElementalMod[] = [],
  ): Record<string, DamageShare> {
    const finalDamage: Record<string, DamageShare> = {};
    const add = (type: string, value: number, innate: number, from: ElementalMod[]) => {
      const share = finalDamage[type] ??= { value: 0, innate: 0, mods: [] };
      share.value += value;
      share.innate += innate;
      share.mods.push(...from);
    };
    const innateCopy = { ...innateDamage };
    
    // Calcular el daño base total para escalar los mods elementales. Escala en BASE-UNITS a propósito:
    // el Step 1 (Serration, pool WEAPON_ADD_DAMAGE) se aplica DOWNSTREAM al resolver el nodo, no acá —
    // Base×elem%×(1+Serration) ≡ Modified_Base×elem% (double-dip, arch §16 / DC-OQ-ENGINE-1). Cruzar
    // con calculating-bonuses Step 1/2 sin esto parece "falta Modified_Base": no falta, viaja en el pool.
    const totalBaseDamage = Object.values(innateDamage).reduce((acc, val) => acc + val, 0);

    // 1. Clasificar mods por índice
    const sortedMods = [...mods].sort((a, b) => a.index - b.index);
    
    // 2. Cola de elementos primarios para combinación
    const primaryQueue: (DamageShare & { type: string })[] = [];
    
    sortedMods.forEach(mod => {
      // -- LEY FÍSICA --
      if (PHYSICAL_TYPES.includes(mod.type)) {
        // Los mods físicos solo escalan su tipo innato: Innate_Type * (Percentage / 100)
        const innateVal = innateDamage[mod.type] || 0;
        add(mod.type, (innateVal * mod.percentage) / 100, 0, [mod]);
        return;
      }

      // -- LEY ELEMENTAL --
      if (isPrimaryElement(mod.type)) {
        let innate = 0;
        
        // Si el arma tiene el mismo tipo innato, se "fusiona" en este slot
        if (innateCopy[mod.type] !== undefined) {
          innate = innateCopy[mod.type]!;
          delete innateCopy[mod.type];
        }
        primaryQueue.push({ type: mod.type, value: (totalBaseDamage * mod.percentage) / 100 + innate, innate, mods: [mod] });
      } else {
        // Elementos ya combinados escalan del daño base total
        add(mod.type, (totalBaseDamage * mod.percentage) / 100, 0, [mod]);
      }
    });

    // 3. Consolidar elementos duplicados (Ej. dos mods de Toxina se suman antes de combinar)
    // en el orden de su primera aparición, que es el que decide con quién combinan
    const consolidatedQueue: typeof primaryQueue = [];
    for (const p of primaryQueue) {
      const same = consolidatedQueue.find(q => q.type === p.type);
      if (!same) { consolidatedQueue.push({ ...p }); continue; }
      same.value += p.value;
      same.innate += p.innate;
      same.mods = [...same.mods, ...p.mods];
    }

    // Añadir el daño innato al final si no fue absorbido
    const tail: typeof primaryQueue = [];
    Object.entries(innateCopy).forEach(([type, value]) => {
      if (isPrimaryElement(type)) {
        tail.push({ type, value, innate: value, mods: [] });
      } else {
        add(type, value, value, []);
      }
    });
    for (const element of innateLike) {
      const value = (totalBaseDamage * element.percentage) / 100;
      const same = consolidatedQueue.find(q => q.type === element.type) ?? tail.find(q => q.type === element.type);
      if (!same) { tail.push({ type: element.type, value, innate: 0, mods: [element] }); continue; }
      same.value += value;
      same.mods = [...same.mods, element];
    }
    // Only what joins the innate ones needs the order imposed: the item data already lists its own.
    if (innateLike.length > 0) tail.sort((a, b) => INNATE_ORDER.indexOf(a.type) - INNATE_ORDER.indexOf(b.type));
    consolidatedQueue.push(...tail);

    // 4. Algoritmo de Combinación de Pares
    let i = 0;
    while (i < consolidatedQueue.length) {
      const first = consolidatedQueue[i];
      const second = consolidatedQueue[i + 1];

      if (second) {
        const resultType = combineElementTokens(first.type, second.type);

        if (resultType) {
          add(resultType, first.value + second.value, first.innate + second.innate, [...first.mods, ...second.mods]);
          i += 2;
          continue;
        }
      }
      
      add(first.type, first.value, first.innate, first.mods);
      i++;
    }

    return finalDamage;
  }
}
