/**
 * @domain Engine / C2 — la composición «avanzar → resolver → recibir»
 * @SSoT docs/domains/engine/design/damage-status-model.md §Modelo unificado de proc
 *
 * **Por qué esto no vive dentro del estado.** Antes sí: `EntityState.processDots` avanzaba los
 * efectos, resolvía lo emitido pasándose a sí mismo al resolvedor —que volvía a leerlo para mitigar
 * y elegir capa— y se escribía el resultado. Causa y efecto en el mismo lugar, y un ciclo de imports
 * real entre el contenedor y el resolvedor.
 *
 * La forma correcta ya estaba escrita una capa más abajo: `EffectBehavior.advance` **devuelve**
 * `{state, damage}` en vez de aplicar. Acá se extiende al contenedor — el estado avanza y **entrega**
 * lo que emitió; quien es dueño del bucle resuelve y le devuelve el resultado por `receive`.
 *
 * Lo que queda del lado del estado es leer y escribirse **desde afuera**. Lo que queda acá es el
 * único lugar donde el ciclo de vida de un tick se compone entero.
 */
import type { EntityState } from "./EntityState";
import { CombatSimulator } from "./combat/CombatSimulator";
import type { EmittedDamage } from "../formulas/status/effect-behavior";

/** Un tick ya cobrado: lo que emitió y cuánto daño hizo. */
export interface ResolvedTick { emission: EmittedDamage; damage: number; }

/**
 * Avanza el estado en `[currentTime, +dt)` y aplica lo que sus efectos emitieron, resolviendo cada
 * emisión por el **mismo camino que un hit directo** (`resolveDamageEvent`) — un tick de DoT no es
 * una excepción del pipeline, es una instancia más que nace del target.
 *
 * ⚠️ Acá había un `damageTokenFromType(res.as)`: la emisión **ya declaraba su tipo** y tenía que
 * disfrazarlo de token de arma para que el resolvedor la aceptara — un DoT que nace del target
 * hablando en vocabulario de arma. Con la resolución keyeada por tipo, `res.as` pasa directo. El
 * envoltorio no era un detalle de estilo: era la traducción que ocultaba que la llave tenía dueño.
 *
 * Devuelve los ticks que cobró. Si uno mata, los que faltaban no se cobran: no pegaron.
 */
export function advanceAndResolve(state: EntityState, currentTime: number, dt: number): ResolvedTick[] {
  const resolved: ResolvedTick[] = [];
  for (const res of state.advance(currentTime, dt)) {
    if (state.isDead()) break;
    const { layer, finalDamage } = CombatSimulator.resolveDamageEvent(
      res.as, res.value, state, currentTime,
    );
    state.receive(layer, finalDamage, currentTime);
    resolved.push({ emission: res, damage: finalDamage });
  }
  state.clampVitals();
  return resolved;
}
