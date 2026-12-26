/**
 * @domain Simulation-v2 / Logic / Combat
 * @status en-desarrollo
 */
import type { EntityState } from "../EntityState";
import type { DamageInstance } from "./damage-instance";
import { targetFactionMult } from "../../contracts/damage-multipliers";
import { damageReductionFromArmor } from "../../formulas/enemy/armor-mitigation";
import { tennoDamageReductionFromArmor } from "../../formulas/warframe/armor-mitigation";
import { AtomicSimulator } from "./AtomicSimulator";
import { RngProvider } from "./RngProvider";
import { bypassesArmorAndMatrix } from "../../contracts/damage-logic";
import { layerFor, type Layer } from "../../contracts/layers";
import type { DamageType } from "@shared/types";
import { TENNO_CHANNELS, byChannel, forChannels } from "../../contracts/unit-class";

/**
 * La ley de mitigación por armadura **por clase de unidad**. Las dos fórmulas conviven publicadas
 * en `references/wiki/mechanics/armor.md` y no comparten forma algebraica, así que esto es una
 * selección, no un parámetro. La clase la resuelve el **canal** del participante, no su marca de
 * ruteo — `contracts/unit-class.ts` explica por qué son dos preguntas distintas.
 */
/**
 * ⚠️ **El compañero NO tiene entrada, y es deliberado.** `references/wiki/mechanics/armor.md` no dice
 * qué fórmula de DR le corresponde —lo menciona sólo como fuente de mods—, así que darle la del Tenno
 * sería inventar la ley, que es justo lo que este `throw` existe para impedir. Hoy no lo alcanza nadie:
 * sólo se pregunta por el **target**, y no modelamos daño hacia el lado jugador
 * (`simulation-architecture.md` §Los dos pobladores no son espejos). Cuando se modele, tiene que sonar.
 */
const ARMOR_MITIGATION_BY_CLASS: Record<string, (armor: number) => number> = {
  enemy: damageReductionFromArmor,                              // `0.9·√(a/2700)` ≡ `√(3a)/100` — provisional, `OQ-ENGINE-15`
  ...forChannels(TENNO_CHANNELS, tennoDamageReductionFromArmor), // `a/(a+300)`
};

/**
 * Elige la ley de mitigación del portador. Una clase sin entrada **tira**: mitigar con la ley
 * equivocada devuelve un número creíble y falso —exactamente el modo de falla que ya costó una
 * medición— y un participante que llega hasta acá sin declarar su clase es un bug que tiene que sonar.
 */
function armorMitigationFor(target: EntityState): (armor: number) => number {
  const law = byChannel(ARMOR_MITIGATION_BY_CLASS, target.entity.channel);
  if (!law) {
    throw new Error(
      `[resolución] el participante "${target.entity.id}" no declara ninguna clase con ley de ` +
        `mitigación — canal: ${target.entity.channel ?? "ninguno"}. ` +
        `Clases conocidas: ${Object.keys(ARMOR_MITIGATION_BY_CLASS).join(", ")}.`,
    );
  }
  return law;
}

/** El daño de un hit, particionado por tipo — la forma que `resolveHit` consume. */
export type DamageByType = Partial<Record<DamageType, number>>;

export interface HitResolution {
  total_damage: number;
  /** Daño por capa de la pila — la partición completa (`contracts/layers.ts`). */
  by_layer: Partial<Record<Layer, number>>;
  /** Atajos de las dos capas con origen modelado. Derivados de `by_layer`, no fuentes propias. */
  shield_damage: number;
  health_damage: number;
  /** Daño final por tipo. Keyeado por `DamageType` — no tiene consumidores fuera de este módulo. */
  breakdown: Partial<Record<DamageType, number>>;
}

/** Un golpe que salió y todavía no miró al enemigo: del arma, o nacido de otro (`derived-hits.ts`). */
export interface EmittedHit {
  /** Con mods, crítico y el multiplicador del emisor. */
  damage: DamageByType;
  /** De dónde parten los ticks de los estados que ponga: su base, con el mismo crítico y emisor. */
  dotBase: number;
  /** 0..1. */
  statusChance: number;
  /** 0 = blanco, 1 = amarillo… `null` cuando el crítico va promediado y no hay nivel que nombrar. */
  crit_tier: number | null;
  /** La regla que lo hizo nacer. Ausente = es un golpe del arma. */
  rule?: string;
}

/**
 * CombatSimulator - Resuelve la interacción física entre Daño y Resistencia del Objetivo.
 */
export class CombatSimulator {
  /**
   * Los golpes de un disparo, uno por proyectil. Sólo los emite: quién los resuelve y qué dejan en el
   * enemigo es de quien los recibe.
   *
   * Es un generador porque **cada golpe se tira contra el enemigo como está en ese momento**: si el
   * anterior le dejó Puncture o Cold, éste ya sale con ese crítico (`DC-OQ-ENGINE-12`).
   *
   * Por encima de `HYBRID_THRESHOLD` proyectiles el crítico va promediado; cuántos salieron, no.
   */
  public static *emitHits(
    instance: DamageInstance, targetState: EntityState, currentTime: number = 0, rng: RngProvider = new RngProvider(),
  ): Generator<EmittedHit> {
    const averaged = instance.multishot > AtomicSimulator.HYBRID_THRESHOLD;
    const pellets = AtomicSimulator.rollPelletCount(instance.multishot, rng);
    for (let i = 0; i < pellets; i++) {
      yield averaged
        ? this.averageHit(instance, targetState, currentTime)
        : this.emitHit(instance, targetState, currentTime, rng);
    }
  }

  /** Un golpe solo, con su propia tirada de crítico. */
  public static emitHit(
    instance: DamageInstance, targetState: EntityState, currentTime: number, rng: RngProvider,
  ): EmittedHit {
    const { critChance, critMult } = this.critAgainst(instance, targetState, currentTime);
    const tier = AtomicSimulator.rollCritTier(critChance, rng);
    return this.withCrit(instance, 1 + tier * (critMult - 1), tier);
  }

  private static averageHit(instance: DamageInstance, targetState: EntityState, currentTime: number): EmittedHit {
    const { critChance, critMult } = this.critAgainst(instance, targetState, currentTime);
    return this.withCrit(instance, AtomicSimulator.calculateAverageMultiplier(critChance, critMult), null);
  }

  /** El crítico del arma más lo que le suma un enemigo debilitado: Puncture la chance, Cold el daño. */
  private static critAgainst(instance: DamageInstance, targetState: EntityState, currentTime: number) {
    const bonus = targetState.getCritBonuses(currentTime);
    return { critChance: instance.critChance + bonus.critChanceAdd, critMult: instance.critMult + bonus.critMultAdd };
  }

  private static withCrit(instance: DamageInstance, multiplier: number, tier: number | null): EmittedHit {
    const damage: DamageByType = {};
    for (const [type, dmg] of Object.entries(instance.damageByType) as Array<[DamageType, number]>) {
      damage[type] = dmg * multiplier;
    }
    return {
      damage,
      // `damageByType` ya trae el emisor adentro; la base del DoT, no.
      dotBase: instance.dotModdedBase * multiplier * instance.emitterFactor,
      statusChance: instance.statusChance,
      crit_tier: tier,
    };
  }

  /**
   * Resuelve UN evento de daño (un `DamageType`) contra el estado actual del target — el átomo de
   * RESOLUCIÓN, **AGNÓSTICO AL ORIGEN**: lo comparten el hit directo (`resolveHit`, una vez por tipo)
   * y el tick de un proc DoT (`EntityState`, que emite `EmittedDamage{value, as}`). Todas las reglas se
   * derivan del CANÓNICO keyeadas por el **tipo**: bypass de shields (Toxin), bypass de armor/matriz③
   * de True (`as:'true'` del bleed), DR, y el multiplicador de capa (Viral/Magnetic).
   * La emisión declara CON QUÉ tipo resuelve — sin opt ad-hoc. Ver `contracts/damage-logic.ts`.
   *
   * ⚠️ **Recibía un token y ahora recibe un tipo**, que es lo que "agnóstico al origen" quería decir y
   * no cumplía: mientras la llave llevara el nombre de una familia de emisor, las tres leyes de acá
   * abajo fallaban en silencio para cualquier emisor que no fuera un arma. Ver la partición de los dos
   * trabajos en `damage-logic.ts`.
   * GAP deliberado: NO se modela la **cuantización** (`escala = base/32`, redondeo pre-multiplicadores;
   * `enemy-resistances.md §Orden de composición`) — error < 1 dígito %, no vale la complejidad hoy.
   */
  public static resolveDamageEvent(
    type: DamageType,
    damage: number,
    targetState: EntityState,
    currentTime: number = 0,
  ): { layer: Layer; finalDamage: number } {
    const effectiveArmor = targetState.getEffectiveArmor(currentTime);
    // True (el tipo con el que emite el tick de bleed): bypasea armor/matriz③, NO el layer-mult.
    const bypassArmorMatrix = bypassesArmorAndMatrix(type);

    // La capa la elige la PILA, preguntándole a cada una si deja pasar este daño — no el daño
    // declarando qué saltea (`contracts/layers.ts`: la tabla es de la capa).
    const layer = layerFor(type, targetState.layerAmounts);
    const stateMultiplier = targetState.getDamageMultiplier(layer, currentTime);
    const typeMultiplier = bypassArmorMatrix ? 1 : targetFactionMult(type, targetState.faction);
    // El armor sólo mitiga la salud: no toca shields (`damage-calculation.md`) ni Overguard, al que
    // *"no le aplica la DR del armor"* (`overguard.md §Qué reducción de daño le aplica — y cuál no`).
    const dr = (!bypassArmorMatrix && layer === "health" && effectiveArmor > 0)
      ? armorMitigationFor(targetState)(effectiveArmor)
      : 0;

    return { layer, finalDamage: damage * stateMultiplier * typeMultiplier * (1 - dr) };
  }

  /**
   * Resuelve un único impacto (todos los tipos de daño de un hit) contra el estado actual de un
   * enemigo. Delega la resolución por-tipo a `resolveDamageEvent`.
   */
  public static resolveHit(damageMap: DamageByType, targetState: EntityState, currentTime: number = 0): HitResolution {
    const breakdown: Partial<Record<DamageType, number>> = {};
    const by_layer: Partial<Record<Layer, number>> = {};
    let total = 0;

    (Object.entries(damageMap) as Array<[DamageType, number]>).forEach(([type, damage]) => {
      const { layer, finalDamage } = this.resolveDamageEvent(type, damage, targetState, currentTime);
      by_layer[layer] = (by_layer[layer] ?? 0) + finalDamage;
      total += finalDamage;
      breakdown[type] = finalDamage;
    });

    return {
      total_damage: total,
      by_layer,
      shield_damage: by_layer.shield ?? 0,
      health_damage: by_layer.health ?? 0,
      breakdown
    };
  }
}
