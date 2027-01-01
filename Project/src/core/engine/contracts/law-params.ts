/**
 * @domain Engine / Contracts — los parámetros de ley que un portador puede desviar
 * @SSoT docs/domains/engine/design/vocabulary.md
 *
 * **Qué es este módulo y qué NO es.** Es el índice de *qué tokens declaran una desviación de
 * parámetro* — nada más. El **default** de cada parámetro sigue viviendo con su fórmula
 * (`formulas/status/stack-debuff.ts`, `formulas/defense/shield-gate.ts`), y cómo se resuelve una
 * desviación es la primitiva (`formulas/common/param-deviation.ts`). Acá no hay valores: si aparece
 * un número en este archivo, algo se colapsó de vuelta a la tabla plana que `arch-decisions §17`
 * desarmó.
 *
 * **Por qué hace falta un índice.** La hidratación tiene que saber **antes de resolver** que un
 * modifier apunta a un parámetro de ley y no a un atributo, porque un parámetro **no tiene nodo
 * sembrado**: nace sólo cuando alguien lo declara (`vocabulary.md §6`, regla dura sobre callar ≠
 * declarar un valor neutro). Sembrarlo en toda arma haría que cada arma declare *"desvío 0"*, que es
 * una afirmación distinta de *"no hablo"*.
 */

import type { AttributeNode } from "./primitives";
import { modifies, type ParamDeviation } from "../formulas/common/param-deviation";

/**
 * El parámetro que un token desvía, en notación `<ley>.<parámetro>`.
 *
 * Es el nombre **del parámetro**, no del token: dos fuentes distintas pueden desviar el mismo, y es
 * ahí donde se encuentran. Crece de a un miembro por parámetro con desviación conocida — no por
 * anticipación.
 */
export type LawParam = "corrosive.maxStacks" | "weakened.maxStacks";

/**
 * Token → parámetro que desvía. **Un token de esta tabla materializa nodo en su destino**; los que no
 * están acá y no tienen nodo se quedan en *acuñado sin nodo* y el tripwire los reporta, que es el
 * comportamiento que hay que preservar (`upgrade-tokens.md` §Acuñado sin nodo).
 *
 * El verbo de la desviación **no está acá**: sale de la operación del token (`FLAT` → `add`), y el
 * dueño lo decide de dónde se lee el nodo — no el token (`vocabulary.md §6`, regla dura 2: el Emerald
 * y la Decaying Dragon Key se equipan las dos en el jugador y desvían lados opuestos).
 */
export const LAW_PARAM_TOKENS: Readonly<Record<string, LawParam>> = {
  GAMEPLAY_FLAT_CORROSIVE_MAX_STACKS: "corrosive.maxStacks",
  WEAPON_FLAT_PUNCTURE_MAX_STACKS: "weakened.maxStacks",
};

/** ¿Este token declara una desviación de parámetro en vez de un atributo? */
export function lawParamOf(token: string): LawParam | undefined {
  return LAW_PARAM_TOKENS[token];
}

/**
 * **DÓNDE NACE EL NODO — en el arma y en quien lo declara.**
 *
 * El nodo se siembra en la entidad que el ruteo eligió, y para la familia `GAMEPLAY_` eso es **el
 * arma** (`FAMILY_ROUTE`) — sesgo preexistente del ruteo, no de este índice: `roar.wikitext` declara
 * *"bonus damage to all weapons and abilities"* y el motor aterriza el nodo sólo en las armas.
 *
 * Una habilidad no tiene nodo propio: `AbilityRepository.getEmissions` lee el desvío del **lanzador**, que
 * lo conserva además de bajarlo a sus armas, así que no depende de que haya una equipada.
 */

/**
 * Las desviaciones que una instancia trae **del emisor**, por parámetro.
 *
 * Es lo que `arch-decisions §17` pedía y la instancia no llevaba: su *output* (`moddedBase`,
 * `statusDamageBonusPct`, `elementBonusPct`) ya viajaba, sus **desvíos de ley** no, *"así que
 * `applyProc` toma el cap de una constante de módulo"*. ⚠️ No es persistencia: el estado del receptor
 * sigue sin recordar quién puso cada stack (`time-model.md` §Evaluado y descartado — lo refutado es
 * que el estado persista al emisor; esto es un **argumento** de la aplicación).
 */
export type EmitterDeviations = Partial<Record<LawParam, readonly ParamDeviation[]>>;

/**
 * Los desvíos que un emisor declara, leyendo sus nodos de parámetro de ley. **Pura** — no sabe si
 * `attrs` es la propia entidad (arma, vía `deriveInstance`) o un peer leído por otra (habilidad, vía
 * `AbilityRepository.getEmissions`); ese acoplamiento es del caller, no de acá (§18: el dueño decide
 * de dónde se lee el nodo, no el token). Extraída de `deriveInstance` — comportamiento idéntico.
 */
export function emitterLawDeviations(attrs: Record<string, AttributeNode>): EmitterDeviations {
  const deviations: EmitterDeviations = {};
  for (const [token, param] of Object.entries(LAW_PARAM_TOKENS)) {
    const node = attrs[token];
    if (!node) continue;
    deviations[param] = [modifies.add(node.final)];
  }
  return deviations;
}
