/**
 * @domain Simulation-v2 / Logic / Simulator
 */
import type { SimulationEntity, SimulationContext } from "../../contracts";
import type { Layer } from "../../contracts/layers";
import { CombatSimulator } from "./CombatSimulator";
import { RngProvider } from "./RngProvider";
import { EntityState } from "../EntityState";
import { advanceAndResolve } from "../advance";
import { effectOfDamageType } from "@shared/types";
import { rollProcs } from "../../formulas/status/proc-population";
import type { HitContext } from "../../formulas/status/effect-behavior";
import { deriveInstance } from "./damage-instance";
import { DamageLedger, type DamageShare } from "../../contracts/damage-ledger";
import type { DamageType } from "@shared/types";

/**
 * Un tick del timeline: el estado del RECEPTOR tras resolver el disparo de ese instante.
 *
 * Los campos de estado son entidad-neutrales —espejo exacto de `EntityState.current_health` y
 * `getEffectiveArmor()`— porque desde el rename `EnemyState` → `EntityState` el receptor no es
 * necesariamente un enemigo. Antes se llamaban `enemy_*` y un comentario acá justificaba no
 * renombrarlos "porque son contrato de salida con lectores fuera del engine": medido, no los hay.
 * `TimelineEvent` no se nombra en ningún otro archivo de `src/`, nadie lee `.events`, y el único
 * consumidor de `simulateBurst` (`output/combat-metrics.ts`) descarta el array entero — sólo lee
 * `ttk`, `shots_to_kill` y `total_damage`. El rename se hizo en el lugar, sin borde de proyección
 * que coordinar (#2).
 */
export interface TimelineEvent {
  time: number;
  /** Lo que recibió en este paso: golpes y ticks. */
  damage: number;
  cumulative_damage: number;
  current_health: number;
  effective_armor: number;
  stacks: Record<string, number>;
}

export interface SimulationResult {
  events: TimelineEvent[];
  ttk: number | null; // Time to Kill en segundos (nunca 0: piso = 1 ciclo de disparo)
  shots_to_kill: number | null; // disparos efectuados hasta detectar la muerte
  /** Golpes y ticks. */
  total_damage: number;
  /** El mismo total, separado por clase, emisor y tipo. */
  damage_by_source: DamageShare[];
}

/**
 * TimelineSimulator - Proyecta el combate como una serie temporal de eventos.
 */
export class TimelineSimulator {
  /**
   * Simula una ráfaga y luego observa el sangrado post-disparo.
   *
   * ⚠️ `context` NO TIENE UN SOLO LECTOR acá. Al retirar `laws` (§17) quedó visible que ese parámetro
   * existía únicamente para transportarlas: `flags`, `variables` y `active_profile_id` no se leen en
   * ninguna línea de la timeline. No es un hueco — es el corte C1→C2 funcionando: los flags gatean
   * modificadores durante la RESOLUCIÓN, y C2 recibe los nodos ya resueltos (`.final`). Lo que llega
   * acá es el resultado, no la condición.
   *
   * Se conserva la firma en vez de purgarla porque el caller (`combat-metrics.ts`) la propaga desde su
   * propio contrato, y decidir si C2 debe o no ver el contexto es una pregunta de diseño abierta —
   * la reversión del strip y las ventanas de tiempo pueden necesitarlo. Queda declarado, no disimulado.
   */
  public static simulateBurst(
    weapon: SimulationEntity,
    target: SimulationEntity,
    simDuration: number,
    burstDuration: number = simDuration,
    _context?: Partial<SimulationContext>,
    rng: RngProvider = new RngProvider()
  ): SimulationResult {
    const state = new EntityState(target);
    const events: TimelineEvent[] = [];
    
    // ⚠️ **El reloj asume que el emisor es un arma** — eje nuevo sobre una deuda ya registrada
    // (`status.md §El reloj del timeline…`, que la mira por otro lado: la detección de disparo por
    // módulo con tolerancia). Una habilidad no tiene cadencia: tiene cast time, cooldown y duración,
    // y ninguno de los tres es `1/fireRate`. Hoy no muerde porque ninguna habilidad pasa por ESTE
    // reloj — `getEmissions` sí emite en producción (el oracle CLI, `acquire.ts`), pero como foto
    // estática sin loop, nunca como `weapon` de `TimelineSimulator`. El día que una habilidad entre acá,
    // este `|| 1` le da una cadencia de 1/s inventada en vez de sonar.
    const fireRate = weapon.attributes["WEAPON_ADD_FIRE_RATE"]?.final || 1;
    const timeStep = 1 / fireRate;
    let currentTime = 0;
    const ledger = new DamageLedger();
    let hitCount = 0;
    let ttk: number | null = null;
    let shotsFired = 0;
    let shotsToKill: number | null = null;

    // La Instancia (①②) — derivada UNA vez del entity de C1; C2 la CONSUME (seam, `damage-instance.ts`),
    // no re-extrae de `attributes`. Contexto FROZEN source-side (estático por burst en este modelo). Cada
    // behavior computa su snapshot del `HitContext` (subset de la Instancia) al aplicar el proc.
    const instance = deriveInstance(weapon);
    const damageBreakdown = instance.damageByType;
    const statusChance = instance.statusChance;
    // El DoT usa el `dotModdedBase` (base innato × Serration, SIN mods de elemento) y el `ownElementBonusPct`
    // (mods del propio elemento) — NO el daño compuesto. Ver `damage-instance.ts` + `ingame-tests/dot-scaling.md`.
    const hitContext: HitContext = {
      moddedBase: instance.dotModdedBase,
      statusDamageBonusPct: instance.statusDamageBonusPct,
      typedStatusDamagePct: instance.typedStatusDamagePct,
      elementBonusPct: instance.ownElementBonusPct,
      // Lo único del contexto que no es output del emisor: sus desvíos de ley. Viaja con la instancia
      // porque el cap es **del que aplica** — con dos emisores, un mismo contador y caps distintos.
      lawDeviations: instance.lawDeviations,
    };

    // Bucle Temporal
    const step = 0.1;
    while (currentTime <= simDuration + 0.001 && !state.isDead()) {
      const before = ledger.total;

      // 1. Procesar DoTs del intervalo previo
      for (const { emission, damage } of advanceAndResolve(state, currentTime, step)) {
        ledger.add("tick", emission.origin?.source ?? null, emission.as, damage);
      }

      // 2. ¿Hay disparo en este momento? 
      // Calculado como: ¿El tiempo actual coincide con un múltiplo del intervalo de disparo?
      // Un tick pudo matarlo recién: a un cadáver no se le dispara.
      const isFiring = !state.isDead() && currentTime <= burstDuration &&
                      (currentTime === 0 || Math.abs((currentTime % timeStep)) < 0.01 || Math.abs((currentTime % timeStep) - timeStep) < 0.01);
      
      if (isFiring) {
        shotsFired++;
        // Resolución del ataque = MISMO camino que un hit directo (`CombatSimulator.simulateAttack`:
        // híbrido atómico/bulk, con multishot+crit YA adentro). `simulateBurst` ya no reimplementa la
        // resolución ni re-multiplica post-hoc — camino único (ver `status.md §C2`, nota "camino de
        // resolución unificado"). Con multishot ≤ HYBRID_THRESHOLD (casi toda arma real) el modo es
        // atómico → el timeline es estocástico pero reproducible por `rng` (seed fijo).
        const resolution = CombatSimulator.simulateAttack(instance, state, currentTime, rng);

        // EL HIT ESCRIBE POR EL MISMO CAMINO QUE EL DoT: `state.receive(capa, daño)`.
        //
        // Acá vivía un segundo derrame, escrito a mano (`if (state.current_shields > 0)` … y el
        // excedente a `current_health`), y **conocía sólo dos de las cuatro capas de la pila**. La
        // divergencia era medible: 210 de daño contra un target con `overguard 500` lo absorbía el
        // Overguard por el camino del DoT y **lo atravesaba** por éste, pegando a la salud. No era un
        // bug activo —ningún build del catálogo tiene Overguard— pero sí una ley escrita dos veces, y
        // las leyes duplicadas divergen: es cuestión de cuándo, no de si.
        //
        // La resolución ya devuelve la partición completa (`by_layer`); `receive` es dueño del
        // derrame. `shield_damage`/`health_damage` quedan como atajos de lectura, no como el camino.
        for (const [layer, dmg] of Object.entries(resolution.by_layer) as Array<[Layer, number]>) {
          if (dmg > 0) state.receive(layer, dmg, currentTime);
        }
        state.clampVitals();

        for (const [type, dmg] of Object.entries(resolution.breakdown) as Array<[DamageType, number]>) {
          ledger.add("hit", weapon.id, type, dmg);
        }

        // Cada proyectil tira sus propios estados al SC nominal, sin dividir (post-27.2), y le pasa a
        // cada uno SU crítico: el tick lo hereda del golpe que lo puso
        // (`ingame-tests/melee-influence.md` Test 5). El tipo mapea a su efecto
        // (`effectOfDamageType`, canónico) y `applyProc` rutea al behavior. Efecto sin modelar = no-op.
        for (const hit of resolution.hits) {
          const context: HitContext = {
            ...hitContext,
            moddedBase: hitContext.moddedBase * hit.crit_multiplier,
            origin: { source: weapon.id, hit: hitCount++ },
          };
          for (const type of rollProcs(damageBreakdown, statusChance, () => rng.next())) {
            const effect = effectOfDamageType(type);
            if (effect) state.applyProc(effect, context, 1, currentTime);
          }
        }
      }

      // 3. Registrar Evento
      events.push({
        time: currentTime,
        damage: ledger.total - before,
        cumulative_damage: ledger.total,
        current_health: Math.max(0, state.current_health),
        effective_armor: state.getEffectiveArmor(currentTime),
        stacks: Object.fromEntries(state.activeEffects().map((e) => [e, 1])),
      });

      if (state.isDead() && ttk === null) {
        // Piso = 1 ciclo de disparo: un one-shot mata en `timeStep`, no en 0. El reloj discreto pone
        // el primer disparo en t=0; sin el piso, `ttk=0` mentiría y rompería cualquier `total/ttk`.
        ttk = Math.max(currentTime, timeStep);
        shotsToKill = shotsFired;
      }

      // Avanzar el reloj
      currentTime += step;
    }

    return {
      events,
      ttk,
      shots_to_kill: shotsToKill,
      total_damage: ledger.total,
      damage_by_source: ledger.list(),
    };
  }
}
