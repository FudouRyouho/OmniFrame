/**
 * @domain Simulation-v2 / Logic / Simulator
 */
import { effectiveCadence, finalReloadTime } from "../../formulas/weapon/dps";
import type { SimulationEntity, SimulationContext } from "../../contracts";
import type { Layer } from "../../contracts/layers";
import { CombatSimulator, type EmittedHit } from "./CombatSimulator";
import { forcedStatuses, hitsBornFrom } from "./derived-hits";
import { RngProvider } from "./RngProvider";
import { EntityState } from "../EntityState";
import { advanceAndResolve } from "../advance";
import { effectOfDamageType } from "@shared/types";
import { rollProcs } from "../../formulas/status/proc-population";
import type { HitContext } from "../../formulas/status/effect-behavior";
import { deriveInstance, scaleInstance } from "./damage-instance";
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
  /** Disparos o golpes efectuados en toda la ventana. */
  shots_fired: number;
}

/** Holgura de coma flotante para comparar instantes. */
const EPSILON = 1e-9;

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
    
    // ⚠️ **El reloj asume que el emisor es un arma**: una habilidad tiene cast time, cooldown y duración,
    // no cadencia, y hoy ninguna entra acá.
    // Aproximación para melee: la velocidad de ataque se toma como golpes por segundo. El tiempo propio de
    // cada combo de stance no está en ninguna fuente y falta medirlo (#192).
    const attackSpeed = weapon.attributes["MELEE_ADD_ATTACK_SPEED"]?.final;
    const fireRate = attackSpeed ?? (weapon.attributes["WEAPON_ADD_FIRE_RATE"]?.final || 1);
    const reloadTime = finalReloadTime(
      weapon.innate_dna?.profiles?.['base']?.['reload_time'] ?? 1,
      weapon.attributes["WEAPON_ADD_RELOAD_SPEED"]?.final ?? 100,
    );
    const baseFireRate = attackSpeed ?? (weapon.attributes["WEAPON_ADD_FIRE_RATE"]?.base || fireRate);
    const cadence = effectiveCadence(fireRate, baseFireRate, reloadTime, attackSpeed ? undefined : weapon.shot_timing);
    const timeStep = 1 / cadence.shotsPerSecond;
    // Una melee no tiene cargador; un arco ya cuenta su recarga en la cadencia.
    const magazine = attackSpeed || cadence.wait === 'reload'
      ? 0
      : Math.floor(weapon.attributes["WEAPON_ADD_MAGAZINE_MAX"]?.final ?? 0);
    /** El instante del disparo `n` (desde 0): cada cargador vaciado suma una recarga. */
    const shotTime = (n: number) => n * timeStep + (magazine > 0 ? Math.floor(n / magazine) * reloadTime : 0);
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
    const rules = weapon.hit_rules ?? [];
    const firstShot = scaleInstance(instance, 1 + (instance.firstShotBonusPct ?? 0) / 100);

    /**
     * Un golpe llega al enemigo: pega, y recién entonces deja sus estados. Del arma o derivado, es el
     * MISMO camino, y el que sigue ya encuentra lo que éste dejó (medido: el primer Viral de un golpe
     * duplica su propia Toxic Lash — `ingame-tests/extra-hit.md`).
     */
    const land = (hit: EmittedHit, t: number): void => {
      const resolution = CombatSimulator.resolveHit(hit.damage, state, t);

      // EL HIT ESCRIBE POR EL MISMO CAMINO QUE EL DoT: `state.receive(capa, daño)`, dueño del derrame
      // entre capas. La resolución ya devuelve la partición completa (`by_layer`).
      for (const [layer, dmg] of Object.entries(resolution.by_layer) as Array<[Layer, number]>) {
        if (dmg > 0) state.receive(layer, dmg, t);
      }
      state.clampVitals();
      for (const [type, dmg] of Object.entries(resolution.breakdown) as Array<[DamageType, number]>) {
        ledger.add(hit.rule ? "derived" : "hit", weapon.id, type, dmg, hit.rule);
      }

      // El DoT parte de la base del golpe que lo puso —sin los mods de elemento, que entran aparte
      // (`ingame-tests/dot-scaling.md`)— y cada tick es otro nacimiento: el emisor entra otra vez.
      const context: HitContext = {
        moddedBase: hit.dotBase * instance.emitterFactor,
        statusDamageBonusPct: instance.statusDamageBonusPct,
        statusDurationBonusPct: instance.statusDurationBonusPct,
        typedStatusDamagePct: instance.typedStatusDamagePct,
        elementBonusPct: instance.ownElementBonusPct,
        // Lo único del contexto que no es output del emisor: sus desvíos de ley. Viaja con la instancia
        // porque el cap es **del que aplica** — con dos emisores, un mismo contador y caps distintos.
        lawDeviations: instance.lawDeviations,
        origin: { source: weapon.id, hit: hitCount++, ...(hit.rule ? { rule: hit.rule } : {}) },
      };
      // Cada golpe tira sus propios estados al SC nominal, sin dividir (post-27.2). Efecto sin modelar = no-op.
      const rolled = rollProcs(hit.damage, hit.statusChance, () => rng.next());
      const forced = forcedStatuses(rules, rolled, hit.crit_tier, () => rng.next(), instance.critChance);
      for (const type of [...rolled, ...forced]) {
        const effect = effectOfDamageType(type);
        if (effect) state.applyProc(effect, context, 1, t);
      }
    };

    // Bucle Temporal
    const step = 0.1;
    while (currentTime <= simDuration + 0.001 && !state.isDead()) {
      const before = ledger.total;

      // 1. Procesar DoTs del intervalo previo
      for (const { emission, damage } of advanceAndResolve(state, currentTime, step)) {
        ledger.add("tick", emission.origin?.source ?? null, emission.as, damage, emission.origin?.rule);
      }

      // 2. Los disparos cuyo instante cae antes del próximo paso: cada disparo declara su momento, no lo
      // adivina el reloj. A un cadáver no se le dispara.
      for (
        let t = shotTime(shotsFired);
        !state.isDead() && t < currentTime + step - EPSILON && t <= burstDuration + EPSILON;
        t = shotTime(shotsFired)
      ) {
        // A weapon that reloads after every shot always fires a fresh magazine.
        const fresh = cadence.wait === 'reload' || (magazine > 0 && shotsFired % magazine === 0);
        const fired = fresh ? firstShot : instance;
        shotsFired++;
        // Golpe por golpe, y detrás de cada uno lo que hace nacer. Estocástico pero reproducible por `rng`.
        for (const hit of CombatSimulator.emitHits(fired, state, t, rng)) {
          land(hit, t);
          for (const born of hitsBornFrom(hit, rules, fired, state, t, rng)) land(born, t);
        }
        if (state.isDead()) {
          // Piso = 1 ciclo de disparo: un one-shot mata en `timeStep`, no en 0, que rompería `total/ttk`.
          ttk = Math.max(t, timeStep);
          shotsToKill = shotsFired;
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

      // Lo mató un tick.
      if (state.isDead() && ttk === null) {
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
      shots_fired: shotsFired,
    };
  }
}
