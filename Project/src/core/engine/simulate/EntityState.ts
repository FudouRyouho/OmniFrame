import type { SimulationEntity } from "../contracts";
import type { StatusEffect } from "@shared/types";
import { EFFECT_BEHAVIORS } from "../formulas/status/behaviors";
import type { EffectBehavior, HitContext, Layer, ProcContext, ReceiverContext, EmittedDamage } from "../formulas/status/effect-behavior";
// NO importa `CombatSimulator`: el estado ya no invoca al resolvedor de lo que él mismo emite. La
// composición «avanzar → resolver → recibir» vive en `../advance.ts`, que es el dueño del bucle.
import { LAYER_STACK } from "../contracts/layers";
import { PLAYER_VITAL_CHANNELS, byChannel, forChannels } from "../contracts/unit-class";
import { gateLawFor } from "../formulas/defense/shield-gate";
import { damageToDeplete, shieldDamageReductionFor } from "../formulas/defense/shield-mitigation";

/**
 * EntityState — estado dinámico de un enemigo durante la simulación temporal. **Modelo unificado de
 * proc** (`damage-status-model.md §Modelo unificado de proc`): un contenedor único `effectStates`
 * (Map por efecto, OPACO a core) + iteración sobre el registro `EFFECT_BEHAVIORS`. Core no conoce el
 * comportamiento de cada efecto — lo delega a su fórmula; solo itera. **Y ya no resuelve**: `advance`
 * devuelve las emisiones y quien es dueño del bucle las resuelve y se las devuelve por `receive`
 * (`../advance.ts`).
 *
 * EL ESTADO NACE DE LA FOTO DE t=0 (`simulation-architecture.md` §El escenario consolidado): recibe la
 * **entidad resuelta de C1**, no un objeto paralelo. Antes recibía un `ScaledEnemy` que C1 nunca vio, y
 * eso era medible — un debuff `ENEMY_*` compuesto en el escenario no llegaba al daño: C1 resolvía un
 * Bombard con armadura 2214 (Corrosive Projection) mientras C2 medía contra el enemigo del `--vs`.
 *
 * DEUDA DE NORTE (O1, decision-frontier.md) — CERRADA: el ESTADO era portado-por-entidad mientras la
 * LEY (`formulas/status/`) ya era agnóstica a source/target. Lo que amarraba este contenedor a
 * "enemigo" era `base: ScaledEnemy`; de sus cuatro únicos usos (health/shields/armor + facción) los
 * cuatro estaban ya en la entidad resuelta. Hoy la clase no sabe de qué lado está su portador **y su
 * nombre tampoco lo dice** — `EnemyState` lo decía, y era la mitad de vocabulario que faltaba
 * (`vocabulary.md §2`, `L-12`).
 *
 * **Es el estado base de UNA ENTIDAD**, y esa es la carga del nombre: si un portador trae una
 * particularidad, extiende este conjunto en vez de fundar otro. La suite lo ejerce con tres clases a
 * la vez (`__tests__/state-neutrality.test.ts`): un warframe del catálogo por el camino real, un
 * compañero y un hostil, **recibiendo leyes distintas del mismo contenedor**.
 *
 * ⚠️ **No confundir con `NeutralState`**, que el corpus reserva para otra cosa: la base de la que
 * derivarían los estados **por naturaleza del nodo** —source / target / minion / object— y que sigue
 * sin construir (`decision-frontier §4` G-b, `arch-decisions §15`). Los dos ejes son ortogonales: acá
 * la extensión es por **portador**, allá por **rol en el flujo del daño**. En aquella propuesta esta
 * clase figura como uno de los derivados, no como la base.
 *
 * **Y por eso vive en la raíz de `simulate/`, no en `enemies/`.** Esa carpeta particiona por
 * **entidad** y `combat/` por **proceso** — dos ejes, y este archivo no entra en ninguno: es la
 * maquinaria de C2 que no pertenece a ninguna entidad, igual que `advance.ts`, el bucle que lo
 * avanza. La regla de la carpeta queda legible sin nota al pie: **la raíz de `simulate/` es lo que no
 * es de nadie**; `enemies/` es lo que sí es del enemigo (`EnemyRepository`, cuyo dato es
 * `enemies.json`; `EnemySnapshot`, que hoy lee el target).
 *
 * ⚠️ Y no contradice a `formulas/{enemy,warframe}/`, que particiona por entidad **a propósito**: allá
 * `DC-OQ-ENGINE-22` midió que las leyes de mitigación *"no comparten forma algebraica"*, así que cada
 * clase conserva la suya. Acá el contenedor **es uno solo y lo comparten tres portadores**. Misma
 * medición, conclusión opuesta — y es la conclusión la que decide dónde va cada archivo.
 */
/** Valor resuelto de un nodo, o 0 si el participante no lo tiene (sin shields, sin armadura). */
const nodeFinal = (entity: SimulationEntity, id: string): number => entity.attributes[id]?.final ?? 0;

export interface Vitals { health: number; armor: number; shields: number; overguard: number }

/**
 * Los tres vitales POR CLASE DE UNIDAD. Un participante no nombra sus vitales igual según de qué lado
 * esté: el hostil los lleva `ENEMY_*` y el avatar `AVATAR_*` — y son los mismos tres vitales, no stats
 * distintos. La clase la resuelve el **canal** que el espacio ya le puso, no la marca de ruteo:
 * `contracts/unit-class.ts` explica por qué son dos preguntas distintas. Un arma no figura, y es
 * correcto: no tiene vitales.
 *
 * **El compañero SÍ entra acá** —lleva los mismos `AVATAR_*` y el test lo fija (300 de armor base)—,
 * a diferencia de la mitigación, donde la fuente no dice qué ley le toca.
 */
const VITAL_TOKENS: Record<string, { health: string; armor: string; shields: string; overguard?: string }> = {
  // `overguard` sólo en `enemy`: es el único origen construido (#38, camino Eximus). El lado avatar
  // (Iron Skin, Warding Halo) es un origen DISTINTO — cross-stat-derivation.test.ts ya resuelve
  // `AVATAR_ADD_OVERGUARD` en el grafo (C1), pero el puente nodo→capa (C2) no está construido acá.
  enemy: {
    health: "ENEMY_ADD_HEALTH_MAX", armor: "ENEMY_ADD_ARMOUR", shields: "ENEMY_ADD_SHIELD_MAX",
    overguard: "ENEMY_ADD_OVERGUARD_MAX",
  },
  ...forChannels(PLAYER_VITAL_CHANNELS, {
    health: "AVATAR_ADD_HEALTH_MAX", armor: "AVATAR_ADD_ARMOUR", shields: "AVATAR_ADD_SHIELD_MAX",
  }),
};

/**
 * Los tres vitales de un participante, tal como el escenario los consolidó. SSoT de **qué nodos son
 * los vitales**: el estado los lee para arrancar y la salida los lee para presentar, y si cada uno
 * nombrara los suyos podrían divergir sin que nada lo note.
 *
 * Leía la familia `ENEMY_*` fija, y eso hacía que la neutralidad del contenedor fuera de forma y no de
 * vocabulario: un warframe —que declara `AVATAR_ADD_HEALTH_MAX`— devolvía `0/0/0` y nacía `isDead()`,
 * **en silencio**. Ahora una familia sin entrada **tira**: un participante que no puede portar vitales
 * no debe llegar acá, y si llega es un bug que tiene que sonar.
 */
export function vitalsOf(entity: SimulationEntity): Vitals {
  const t = byChannel(VITAL_TOKENS, entity.channel);
  if (!t) {
    throw new Error(
      `[estado] el participante "${entity.id}" (${entity.unique_name}) no declara ninguna clase con ` +
        `vitales — canal: ${entity.channel ?? "ninguno"}. Clases conocidas: ` +
        `${Object.keys(VITAL_TOKENS).join(", ")}.`,
    );
  }
  return {
    health:    nodeFinal(entity, t.health),
    armor:     nodeFinal(entity, t.armor),
    shields:   nodeFinal(entity, t.shields),
    overguard: t.overguard ? nodeFinal(entity, t.overguard) : 0,
  };
}

export class EntityState {
  public current_health: number;
  public current_shields: number;
  /**
   * `current_overguard` — nace de `vitals.overguard` (frame-0, como health/shields). Origen
   * construido para **uno** de los tres caminos que `contracts/layers.ts` nombra: la clase Eximus
   * (#38, `HostileIntent.isEximus` → `normalizeEnemy` → `ENEMY_ADD_OVERGUARD_MAX`). La habilidad del
   * jugador (Iron Skin, Warding Halo) y "un enemigo se lo da a otro" siguen sin construir — sin
   * ninguno de los tres, el nodo está ausente y `vitalsOf` cae a 0, igual que antes.
   *
   * `current_overshield` sigue sin origen modelado: nace de una restauración que excede el máximo,
   * y ese camino no está construido. La LEY de cómo se consumen las dos SÍ está.
   */
  public current_overguard: number;
  public current_overshield = 0;
  /**
   * Las marcas que este target **adquirió** — lo que le pasó, contra `entity.unit_class` que dice lo
   * que es. Hoy sólo la de Hydroid (`HYDROID_MARK`), que sube el strip inicial de Corrosive — #8.
   *
   * **Vive acá y no en `SimulationEntity` porque es estado de C2, no dato del molde**: la escribe un
   * evento de combate (*"Hydroid dañó a este enemigo"*), mientras `unit_class` se puebla en hidratación
   * desde el catálogo. Nace vacía por el mismo motivo que las dos capas de arriba: **el origen no está
   * modelado**. Escribirla en producción pide o bien identidad del source en la instancia —que hoy se
   * descarta a propósito (`damage-instance.ts`: *"sin nada del emisor adentro: ni su identidad"*)— o
   * bien la proyección estática del source-state que ya usa Roar (*"si está en la escena, se asume
   * activo"*, `AbilityRepository`). Ninguno de los dos se construye acá: lo que este archivo aporta es
   * la LEY y su canal, declarando la marca como se declara el Overguard — #33 lleva el poblador.
   */
  public marks: readonly string[] = [];
  /** Estado de proc por efecto — opaco a core (cada behavior modela su `S` distinto). */
  public effectStates: Map<StatusEffect, unknown>;

  /** El participante tal como el escenario lo consolidó. Reemplaza al `ScaledEnemy` paralelo. */
  public entity: SimulationEntity;

  /**
   * Armadura de la foto de t=0 — el piso sobre el que los efectos aplican su `armorMult`. Se congela
   * en el constructor y NO se relee: lo que compuso el escenario (mods, auras) es frame-0, y lo que
   * pasa DURANTE es de los efectos. Es la misma línea que `arch-decisions §19` traza entre las dos.
   */
  private readonly base_armor: number;

  constructor(entity: SimulationEntity) {
    this.entity = entity;
    const vitals = vitalsOf(entity);
    this.current_health   = vitals.health;
    this.current_shields  = vitals.shields;
    this.base_armor       = vitals.armor;
    this.current_overguard = vitals.overguard;
    this.effectStates = new Map();
  }

  /**
   * Facción canónica del portador, para la matriz ③. Sale del campo de la entidad y no de `tags`:
   * ver `SimulationEntity.faction`. Vacía = sin bonus (`targetFactionMult` devuelve 1).
   */
  public get faction(): string {
    return this.entity.faction ?? "";
  }

  /**
   * Lo que este portador aporta a la resolución de un parámetro de ley — el lado receptor de
   * `arch-decisions §17`.
   *
   * **Se computa al llamar, no se guarda**, y desde #8 eso dejó de ser indiferente: `unit_class` no
   * cambia en `t` pero `marks` sí —una marca se adquiere en mitad del combate—, así que congelarlo
   * daría un contexto viejo. Con `layers_present` (#11) deja de ser una precaución y pasa a ser la
   * única forma correcta: una capa **se agota dentro del propio tick**, y el cap que declara vuelve al
   * default en ese mismo instante.
   *
   * **Declara las capas que tiene, no las que alguna ley mira.** `health` y `shield` casi siempre
   * figuran y ninguna tabla las nombra — igual que la entidad declara todas sus clases y sólo algunas
   * tienen fila. Filtrar acá por "cuáles importan" metería el conocimiento de las leyes en el
   * contenedor, que es exactamente lo que `arch-decisions §17` le saca.
   */
  public receiverContext(): ReceiverContext {
    const amounts = this.layerAmounts;
    return {
      unit_class: this.entity.unit_class,
      marks: this.marks,
      layers_present: LAYER_STACK.filter((l) => amounts[l] > 0),
    };
  }

  /**
   * Aplica un proc de un efecto (o `amount` fraccional, EV). Rutea a su behavior; efecto sin modelar
   * = no-op.
   *
   * **El contenedor se pasa a sí mismo y sigue sin conocer ninguna ley:** arma el contexto de los dos
   * dueños y el behavior resuelve. Antes recibía el `hit` y lo reenviaba tal cual, con lo que el
   * receptor —que es quien invoca— era el único de los dos lados que no llegaba.
   */
  public applyProc(effect: StatusEffect, hit: HitContext, amount: number, currentTime: number = 0) {
    const behavior = EFFECT_BEHAVIORS[effect];
    if (!behavior) return;
    const ctx: ProcContext = { hit, receiver: this.receiverContext() };
    this.effectStates.set(effect, behavior.applyProc(this.effectStates.get(effect), ctx, amount, currentTime));
  }

  /**
   * Avanza el estado en `[currentTime, +dt)` y **devuelve** lo que los efectos emitieron. No resuelve
   * ni escribe capas: eso lo hace quien es dueño del bucle (`simulate/advance.ts`).
   *
   * Antes esta misma función resolvía adentro, pasándose a sí misma al resolvedor —que a su vez la
   * volvía a leer para mitigar y elegir capa—. La causa y el efecto quedaban en el mismo lugar. Que
   * `advance` de un behavior ya devolviera `{state, damage}` mostraba la forma correcta desde abajo:
   * acá se extiende al contenedor.
   */
  public advance(currentTime: number, dt: number): EmittedDamage[] {
    const emitted: EmittedDamage[] = [];
    for (const [effect, behavior] of this.activeBehaviors()) {
      const { state, damage } = behavior.advance(this.effectStates.get(effect), currentTime, dt);
      this.effectStates.set(effect, state);
      emitted.push(...damage);
    }
    return emitted;
  }

  /**
   * Cuánto queda en cada capa — lo que `layerFor` necesita para elegir a quién le toca. Las capas sin
   * origen modelado valen 0 y por eso nunca son elegidas: existir no es lo mismo que participar.
   */
  public get layerAmounts(): Record<Layer, number> {
    return {
      overguard:  this.current_overguard,
      overshield: this.current_overshield,
      shield:     this.current_shields,
      health:     this.current_health,
    };
  }

  /**
   * Piso de la salud. El derrame y el corte viven en `receive`; esto sólo evita que el contenedor
   * arrastre un negativo que nadie declaró.
   *
   * ⚠️ **El derrame ya NO es "la ley del hostil"** —como decía este comentario hasta que se midió—:
   * los dos lados gatean, con mecánicas distintas. El jugador corta entero; el enemigo deja pasar el
   * 5% durante 0.1 s (`shield.md §El gate del enemigo es otra mecánica`). Lo que sigue faltando es el
   * gate del **Overguard**, que existe sólo del lado jugador (0.5 s) y no está implementado.
   */
  public clampVitals() {
    if (this.current_health < 0) this.current_health = 0;
  }

  /** Escribe una capa por su nombre. El espejo de `layerAmounts`, que sólo lee. */
  public setLayer(layer: Layer, value: number) {
    if (layer === "overguard")  this.current_overguard  = value;
    if (layer === "overshield") this.current_overshield = value;
    if (layer === "shield")     this.current_shields    = value;
    if (layer === "health")     this.current_health     = value;
  }

  /**
   * EL TERCER VERBO DE LA CAPA. Absorber y atravesar ya estaban; **cerrar** no: la capa se agota y
   * en vez de derramar el exceso, **abre una ventana** (`time-model.md §7`). Un gate no extiende la
   * salud —que es lo que las capas hacen—, la protege absolutamente, y por eso no entraba en el
   * modelo de derrame.
   *
   * Se implementa como LEY con parámetros resueltos por clase (`formulas/defense/shield-gate.ts`):
   * el jugador corta entero, el enemigo deja pasar el 5% durante 0.1 s. **No es el mismo gate con
   * otros números — la fuente los declara como mecánicas distintas.**
   */
  private gateUntil: number | null = null;

  /** ¿Hay ventana de gate abierta en `t`? Lectura por MUESTREO, no por evento (`§20`). */
  public isGated(currentTime: number): boolean {
    return this.gateUntil !== null && currentTime < this.gateUntil;
  }

  /**
   * Repone shields, y con eso trae el **cierre conjuntivo** de `time-model.md §3`: la ventana cierra
   * por tiempo **o** porque se repuso shield, lo que ocurra primero — *"recuperar shields durante la
   * invulnerabilidad la termina de inmediato: cualquier cantidad, de cualquier fuente, incluida la
   * regeneración natural"*.
   *
   * **Ya no acumula un contador.** Existía un `shieldsReplenished` para alimentar la duración del
   * gate, siguiendo la prosa de la wiki (*"repuestos desde el último gate"*); la fuente primaria dice
   * otra cosa —*"the amount of Shields you had **upon Shield Break**"*— y esa no necesita estado: el
   * número está en la capa, justo antes de restarlo.
   */
  public replenishShields(amount: number, currentTime = 0) {
    if (amount <= 0) return;
    this.current_shields += amount;
    if (this.isGated(currentTime)) this.gateUntil = null;
  }

  public receive(layer: Layer, damage: number, currentTime = 0) {
    const law = gateLawFor(this.entity.channel);

    // Ventana abierta: sólo pasa la fracción que la clase declare (jugador 0, enemigo 5%).
    let remaining = this.isGated(currentTime) && law ? damage * law.leakFraction : damage;

    // La DR de escudo es del PORTADOR y sólo de las capas de escudo (`shield.md`: el Tenno la tiene,
    // el compañero **no**, el enemigo tampoco). El Overguard no la comparte: es otra capa con sus
    // propias reglas.
    const shieldDR = shieldDamageReductionFor(this.entity.channel);

    for (const l of LAYER_STACK.slice(LAYER_STACK.indexOf(layer))) {
      if (remaining <= 0) return;
      if (l === "health") { this.current_health -= remaining; return; }
      const available = this.layerAmounts[l];
      if (available <= 0) continue;

      // **Un DR de capa protege a esa capa, no a la siguiente.** Por eso la capa se mide en puntos y
      // el evento en daño: `cost` es cuánto daño cuesta vaciarla, y lo que sobra sigue de largo
      // **sin** arrastrar esta mitigación. Con DR 0 (enemigo, compañero, Overguard) `cost ===
      // available` y el camino es el de siempre.
      const dr = (l === "shield" || l === "overshield") ? shieldDR : 0;
      const cost = damageToDeplete(available, dr);
      const absorbed = Math.min(cost, remaining);
      this.setLayer(l, available - absorbed * (1 - dr));
      remaining -= absorbed;

      // La capa se AGOTÓ en este evento (tenía algo, quedó en cero) → cierra, y el exceso no derrama.
      // La duración la fija `available`: el shield que había **al romperse**, que es el argumento
      // que la fuente primaria declara. Por eso no hace falta estado acumulado.
      if (law && remaining > 0 && l === "shield") {
        this.gateUntil = currentTime + law.duration(available);
        remaining *= law.leakFraction;
      }
    }
  }

  /** Multiplicador de la capa golpeada = producto de los `layerMult` de los efectos activos (Viral/Magnetic). */
  public getDamageMultiplier(layer: Layer, currentTime: number = 0): number {
    let mult = 1.0;
    for (const [effect, behavior] of this.activeBehaviors()) {
      const m = behavior.resolutionModifier?.(this.effectStates.get(effect), currentTime, this.receiverContext()).layerMult?.[layer];
      if (m !== undefined) mult *= m;
    }
    return mult;
  }

  /**
   * Bonos al crit del ATACANTE según los efectos presentes en este target (`DC-OQ-ENGINE-12`).
   * Suma los `critModifier` de los efectos activos: Weakened (Puncture) → +crit chance (%),
   * Freeze (Cold) → +crit damage (×). Se lee LIVE por hit en `CombatSimulator.emitHits`.
   */
  public getCritBonuses(currentTime: number = 0): { critChanceAdd: number; critMultAdd: number } {
    let critChanceAdd = 0;
    let critMultAdd = 0;
    for (const [effect, behavior] of this.activeBehaviors()) {
      const c = behavior.critModifier?.(this.effectStates.get(effect), currentTime);
      if (c?.critChanceAdd) critChanceAdd += c.critChanceAdd;
      if (c?.critMultAdd) critMultAdd += c.critMultAdd;
    }
    return { critChanceAdd, critMultAdd };
  }

  /** Armor efectivo = base × producto de los `armorMult` de los efectos activos (Corrosion, Heat-ramp). */
  public getEffectiveArmor(currentTime: number): number {
    let armor = this.base_armor;
    for (const [effect, behavior] of this.activeBehaviors()) {
      const m = behavior.resolutionModifier?.(this.effectStates.get(effect), currentTime, this.receiverContext()).armorMult;
      if (m !== undefined) armor *= m;
    }
    return Math.max(0, armor);
  }

  /** Efectos con estado presente (algún proc aplicado). */
  public activeEffects(): StatusEffect[] {
    return [...this.effectStates.keys()];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private *activeBehaviors(): Generator<[StatusEffect, EffectBehavior<any>]> {
    for (const [effect, state] of this.effectStates) {
      const behavior = EFFECT_BEHAVIORS[effect];
      if (behavior && state !== undefined) yield [effect, behavior];
    }
  }

  public isDead(): boolean {
    return this.current_health <= 0;
  }

  /**
   * ⚠️ **Copia LAS CUATRO capas, no dos.** Cuando la pila pasó de `{shields, health}` a las cuatro de
   * `contracts/layers.ts`, este método siguió copiando las dos viejas: un clon nacía con el Overguard
   * y el Overshield en cero. No era un bug activo —no tiene llamadores— pero sí una trampa cargada
   * para el primero que lo usara, y del tipo que no falla: devuelve un estado plausible.
   *
   * Se recorre `LAYER_STACK` en vez de listar los campos, para que agregar una capa no vuelva a
   * dejar este método atrás.
   */
  public clone(): EntityState {
    const c = new EntityState(this.entity);
    for (const l of LAYER_STACK) c.setLayer(l, this.layerAmounts[l]);
    // Los estados son inmutables (copy-on-write en applyProc/advance) → copiar el Map alcanza.
    c.effectStates = new Map(this.effectStates);
    return c;
  }
}
