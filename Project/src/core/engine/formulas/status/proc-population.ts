/**
 * @domain Engine / Formulas / Status / ProcPopulation
 * @SSoT docs/domains/engine/design/damage-status-model.md §Población/RNG — modelo resuelto
 *
 * Eje Población del frame de C2: `esperado = forzado × chance × peso` (ya lineal — el `forzado`
 * es el multiplicador de daño-por-tick que vive en `dot-tick.ts`, esto cubre `chance × peso`).
 * Generador de eventos ESPERADOS, agnóstico a DoT vs stack-debuff (arch-decisions §14): la tabla
 * tipo→proc no distingue familia, el output es una lista `(tipo, timestamp)` — el consumidor
 * (`dot-population.ts` hoy; stack-debuff cuando su brecha se resuelva) decide qué hacer con ella.
 *
 * Colapsa los "2 niveles" del modelo (por-pellet + por-hit-a-SC>100%) en UNA sola llamada: se usa
 * `statusChance` CRUDO, sin cap a 100% ni split en slots discretos. Por identidad de Wald,
 * `E[N]=chance` sin importar la distribución exacta de slots — el generador discreto exacto
 * (`OQ-ENGINE-19`) es irrelevante acá, no bloquea.
 *
 * `rollProcs` es la otra respuesta: qué salió en UNA corrida. Comparten el peso por tipo y nada más —
 * ninguna alimenta a la otra (`damage-status-model.md` §Las tres formas de definir la aplicación).
 */

import type { DamageType } from "@shared/types";
import { procWeightByType } from "./proc-selection";

/** Un proc ESPERADO (no un draw sampleado): tipo, cuándo, y su peso esperado. */
export interface ProcEvent {
	type: DamageType;
	/** Momento del pellet/hit que lo origina — SIN delay al primer tick (eso es DoT-side). */
	timestamp: number;
	/** `E[count]` de este tipo en este evento = `statusChance × procWeight`. Ya compute-once. */
	expected: number;
}

/**
 * Un pellet/hit → los eventos esperados por tipo de daño presente en `damageBreakdown`.
 * `statusChance` es la fracción cruda del arma (p.ej. 2.34 para 234%) — sin dividir por pellet
 * (post-27.2 el dato base de multishot ya viene ajustado, `damage-status-model.md §Población/RNG`).
 */
export function expectedProcEvents(
	damageBreakdown: Partial<Record<DamageType, number>>,
	statusChance: number,
	timestamp: number,
): ProcEvent[] {
	const weights = procWeightByType(damageBreakdown);
	const events: ProcEvent[] = [];
	for (const [type, weight] of Object.entries(weights) as Array<[DamageType, number | undefined]>) {
		if (!weight) continue;
		const expected = statusChance * weight;
		// **Ausencia ≠ 0** — la misma ley que gatea `flight != null` en projectile speed y que
		// `vocabulary.md §6` fija para los parámetros (*callar ≠ declarar un valor neutro*), acá del
		// lado del estado. Sin esto el filtro era sólo por peso, así que un emisor con `statusChance:
		// 0` emitía un evento por cada tipo presente **con esperanza cero**, y `applyProc` los aplicaba:
		// el receptor terminaba con `{ignite:{pool:0,…}, corrosion:{count:0}}` sin que ningún número se
		// moviera. Latente en la aritmética y **falso en la lectura** — `activeBehaviors()` los itera en
		// cada `advance` y `effectStates.has(...)` contestaba que sí a un efecto que nunca ocurrió.
		//
		// Se gatea acá y **no** en `applyProc` a propósito: la pregunta *"¿hubo proc?"* es del poblador,
		// que es quien conoce la chance; `applyProc` aplica lo que le den —incluidos los `expected`
		// fraccionales que este mismo modelo EV produce— y no tiene con qué distinguir un 0 legítimo.
		//
		// ⚠️ **El gate es `=== 0`, no `<= 0`, y eso deja pasar el negativo — medido y deliberado.**
		// Barrido: `sc=0` mono y multi → 0 eventos ✅ · `sc=1e-12` → 1 evento (correcto: declaró algo) ·
		// `peso 0` → 0 ✅ · **`sc=-0.5` → 1 evento con `expected: -0.5`**, que llegaría a `applyProc` como
		// amount negativo. Hoy **no es alcanzable**: cero mods del dataset restan `WEAPON_ADD_STATUS_CHANCE`
		// (medido sobre `mod-stats.override.json`), y los Rivens —única fuente plausible— no están
		// modelados. No se clampa porque un SC negativo sería un bug de composición río arriba, y
		// silenciarlo acá lo volvería un número creíble y falso: exactamente el modo de falla que este
		// gate vino a cerrar. Si aparece, tiene que sonar.
		if (expected === 0) continue;
		events.push({ type, timestamp, expected });
	}
	return events;
}

/**
 * Un golpe → los estados que puso en esta corrida, uno por elemento de la lista. El mismo tipo puede
 * repetirse: cada uno se sortea aparte, también los garantizados.
 *
 * Cuántos salen usa la misma regla que el multishot —la parte entera es segura, el resto es la chance
 * de uno más—. Es una **hipótesis**: la wiki confirma el mecanismo y no la cuenta (`OQ-ENGINE-19`).
 *
 * `next` devuelve un número en `[0, 1)`; se recibe para que la fórmula no dependa del generador.
 */
export function rollProcs(
	damageBreakdown: Partial<Record<DamageType, number>>,
	statusChance: number,
	next: () => number,
): DamageType[] {
	const weights = Object.entries(procWeightByType(damageBreakdown)) as Array<[DamageType, number]>;
	if (weights.length === 0 || statusChance === 0) return [];

	const guaranteed = Math.floor(statusChance);
	const extra = next() < statusChance - guaranteed ? 1 : 0;
	return Array.from({ length: guaranteed + extra }, () => {
		let left = next();
		for (const [type, weight] of weights) {
			if (left < weight) return type;
			left -= weight;
		}
		// El redondeo puede dejar los pesos una pizca por debajo de 1.
		return weights[weights.length - 1][0];
	});
}
