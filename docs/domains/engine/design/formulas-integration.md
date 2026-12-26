---
Estado: "referencia"
Rol: "Estado e integración de formulas/ como SSoT matemático del engine"
Impacto_ID: "E-Formulas"
Fidelidad_Fisica: "Project/src/core/engine/formulas/"
Fecha_de_creacion: "2026-05-27"
Fecha_de_actualizacion: "2026-12-26"
Dependencias:
  - "docs/domains/engine/design/simulation-architecture.md"
  - "docs/domains/engine/engine-audit.md"
  - "docs/domains/engine/design/vocabulary.md"
Dependidos: []
---

# formulas/ — SSoT matemático del engine: estado e integración

`core/engine/formulas/` es la **matemática pura** del motor: funciones deterministas, sin estado
ni dependencias del engine. El diseño (`simulation-architecture.md §C1`) es que `resolve/` y
`simulate/combat/` la **orquesten**, no que reimplementen la matemática.

**Deuda estructural:** durante v2, `resolve/` y `combat/` reimplementaron parte de la matemática
inline en vez de consumir `formulas/`. La meta es **conectar, no reescribir** — el código de
`formulas/` es correcto; el trabajo es reemplazar cada copia inline por una llamada.

---

## 1. Consumo actual (estado real)

| Fórmula (`formulas/`) | Consumidor | Estado |
|---|---|---|
| `weapon/stat-accumulator::resolveStatValue` (envuelve `common/scaling-base::applyAdditiveBonus`) | `resolve/SimulationEngine.calculateCurrentValue` | ✅ integrado — **pipeline de producción vivo (C1)** |
| `common/crit-base::{resolveCritTier, averageCritMultiplier}` | `simulate/combat/AtomicSimulator` | ✅ integrado — y **en producción por D2** (ver abajo) |
| resto de `formulas/` | — | sin consumir |

**C2 tiene consumidor de producción — es D2, no D1.** Hay **dos** caminos vivos, y confundirlos es lo
que hace parecer que todo lo que se construye en `combat/` es invisible:

```
D1 (UI)      useViewModel → consume(intention) → MutatorBridge → StaticHydrator + SimulationEngine
                                                                                        → { entities }   ← C1 solo
D2 (oráculo) oracle metrics → acquire.ts → computeCombatMetrics → CombatCalculator      (target-agnostic)
                                                                → TimelineSimulator     (vs_target)      ← C1 + C2
```

`MutatorBridge` sigue sin llamar a `CombatCalculator` ni a `TimelineSimulator`: **el que está fuera es
D1**, no C2. `computeCombatMetrics` (`engine/output/combat-metrics.ts`) es el contrato de salida
cristalizado por `DC-OQ-ENGINE-8`, y su consumidor de producción es
`scripts/oracle/internal/acquire.ts` — ese mismo DC ya lo registraba. La diferencia **ordena
trabajo**, no es de vocabulario: la decisión de orden que se sigue de ella vive en `DC-2`.

**Qué falta de verdad: D1.** Y no está gated por `formulas/` ni por `combat/` — está gated por la
cadencia melee (`current-state.md`, fila *Cadencia melee en C2*, 🔴): `TimelineSimulator` lee
`WEAPON_ADD_FIRE_RATE` fijo, nodo que una melee no materializa, y cae al default `|| 1`. El swing time
base por stance **no existe en ninguna fuente del pipeline**, así que conectar D1 hoy pondría un número
creíble y falso delante del usuario. En D2 lo mira quien construye el motor; en D1, quien usa la app.

---

## 2. Duplicación vigente

**Una: la partición entero/fracción del multishot, escrita dos veces.**

| Dónde | Qué hace |
|---|---|
| `simulate/combat/AtomicSimulator.calculatePelletCount` | `{ base: floor(m), extra_prob: m − floor(m) }` — lo consume el roll RNG del propio `AtomicSimulator` |
| `formulas/weapon/weapon-multishot.ts` | `calculateMultishot` produce `guaranteed`/`chanceExtra` con **la misma operación**, y antes **recompone** `base × (1 + pct)` — que ya es trabajo del grafo (`WEAPON_ADD_MULTISHOT` → `instance.multishot`) |

Es **drift convergente**, no copia: dos implementaciones nacidas de necesidades distintas, y por eso el
origen no dice cuál sobrevive. Hoy la duplicación es **latente, no activa** — `weapon-multishot.ts` no
tiene ningún consumidor (`weapon-crit.ts` tampoco), así que las dos ramas todavía no pueden divergir en
producción.

**No confundir con el eje esperado-vs-RNG.** Que `AtomicSimulator` parta el valor para tirar el dado y
que `CombatCalculator` use `instance.multishot` como valor esperado **no** es duplicación: son los dos
modos legítimos del mismo dato.

**Cómo se reconcilia:** con el molde de §4 — una fórmula terminal no se enchufa entera al grafo, se
extrae su primitiva componible y la composición final queda en el grafo. Aplicado acá sobrevive **una**
primitiva —partir entero/fracción, lo único que el grafo no hace—; la composición no vuelve, e
`isContinuous` es dato del arma, no fórmula. Mismo corte para `weapon-crit.ts`, wrapper sobre un
`crit-base` que `AtomicSimulator` ya consume directo. **Gate:** el mismo de §6 — un consumidor C2 de
producción.

El caso CO —inline vs. `weapon-condition-overload.ts`— **no** es duplicación: el motor consume
`coBonusPct` (SSoT), el enum `CoBehavior` es único en `@shared/types/modifier`, y
`applyConditionOverload` (terminal) queda reservada para C2. Es el patrón de referencia grafo↔fórmula
(ver §4 y `arch-decisions.md §9`).

> Las duplicaciones históricas de crit (`AtomicSimulator`) y escala aditiva (`SimulationEngine`) ya
> se resolvieron al conectar `crit-base` y `scaling-base`.

**Reconciliación — `chance × peso` unificado sobre `expectedProcEvents`.** El "3×" era
1 canónica + 1 muerta + 1 inline:
- `status/proc-population.ts::expectedProcEvents` = la **ley única del esperado** (usa `procWeightByType`). La
  corrida usa `rollProcs`, del mismo archivo y con el mismo peso por tipo (`damage-status-model.md` §Las
  tres formas de definir la aplicación).
- `CombatCalculator.project` **reconciliado**: el loop inline (`status_map[id] = chance × dmg/total`,
  keyed por token) se reemplazó por `expectedProcEvents(instance.damageByType, instance.statusChance, 0)`
  — alimentada por la Instancia (seam C1→C2). **Fix de
  paso:** el inline dividía por `total_base_damage` (falloff-scaled) con numeradores crudos → los pesos
  sumaban >1 a `falloff<1`; la ley los deriva de `damageByType` crudo (falloff-independiente, correcto —
  el falloff escala daño, no la chance de proc). `status_map` pasa a keyed por `DamageType`; sin
  consumidor downstream ni test → seguro.
- `weapon-status.ts::calculateWeaponStatus` = **código muerto** (0 llamadores) → **ELIMINADO**.

> **SUGERENCIA (trazabilidad, NO ejecutada) — materializar el status-spec en la Instancia.** Hoy ambos
> proyectores derivan el `chance×peso` on-the-fly llamando a `expectedProcEvents(instance.damageByType,…)`.
> Un campo `procWeights`/`statusSpec` materializado **una vez en `deriveInstance`** haría el seam
> **observable/asertable** — un punto de inspección único donde vive el spec, en vez de recomputarse
> transitorio dentro de cada proyector. Motivo = **trazabilidad interna, no caching**: un fallo silencioso
> en la derivación (como el bug de falloff que vivió enterrado en el loop inline de `CombatCalculator`, sin
> artefacto contra el cual contrastar) tendría dónde saltar. **Condición para que valga:** el campo debe ser
> el **único camino** (los proyectores LEEN el campo, no recomputan al lado) — si no, es cache que puede
> driftar y da falsa confianza. **Diferido — consumidor conocido, HOW no.** La ley ya es **única** (`expectedProcEvents`, ambos proyectores
> la llaman — sin duplicación-de-ley que prevenir) → el valor es **solo observabilidad**, no arquitectura. El
> consumidor nace en el **oráculo/CLI (D2)**: cuando D necesite la distribución de proc por tipo como salida
> (WHERE conocido, HOW no), el campo `procWeights` en `deriveInstance` se materializa **ahí**, como parte de
> cablear ese consumo — no antes, no como test. El `HitContext` re-empacado a mano en `TimelineSimulator`
> (subset de la Instancia) viaja con el mismo trigger.

---

## 3. Inventario (25 archivos)

| Archivo | Contenido | Vocabulario | Estado / acción |
|---|---|---|---|
| `common/crit-base.ts` | crit chance, tier, avg multiplier | agnóstico | ✅ consumido por `AtomicSimulator` |
| `common/scaling-base.ts` | `applyAdditiveBonus`, `round2`, `clamp` | agnóstico | ✅ consumido (transitivo) vía `stat-accumulator` ← `SimulationEngine` |
| `common/status-base.ts` | `PRIMARY_ELEMENTS`, `ELEMENT_COMBINATIONS`, `procWeightByType` | `DamageType` (pre-D-6: "heat", "cold") | migrar vocab a D-6 (§5) |
| `weapon/weapon-crit.ts` | `calculateWeaponCrit` (delega a crit-base) | agnóstico | sin consumidor; **no basta con conectarlo** — es un wrapper sobre un `crit-base` que `AtomicSimulator` ya consume directo (§2) |
| `weapon/weapon-multishot.ts` | `calculateMultishot`, `expectedHitInstances`, `beamTickScaleFactor` | agnóstico | sin consumidor; **duplica la partición entero/fracción de `AtomicSimulator` y recompone lo que el grafo ya compuso — colapsar antes de conectar (§2)** |
| `weapon/weapon-condition-overload.ts` | `applyConditionOverload`, `coBonusPct` | agnóstico | ✅ `coBonusPct` consumido por `SimulationEngine` (§4); `applyConditionOverload` reservado para C2 |
| `weapon/melee-combo.ts` | `meleeComboMult` (combo melee heavy) | agnóstico | ✅ consumido por `SimulationEngine`/`StaticHydrator` |
| `weapon/sniper-combo.ts` | `sniperComboMult` (combo sniper) | agnóstico | ✅ consumido por `SimulationEngine`/`StaticHydrator` |
| `weapon/stat-accumulator.ts` | `resolveStatValue` (fórmula de referencia D-6 / §4.1) + `globalDamageBucketFactor` | agnóstico (`node`/`base`/`bucket`/`pool`) | ✅ consumido por `SimulationEngine.calculateCurrentValue` — **pipeline de producción vivo (C1)**; extraído P2a (identidad) |
| `weapon/dps.ts` | `averageShot`, `weaponDps` (burst/sustained), `finalReloadTime` | agnóstico | ✅ consumido por `CombatCalculator` (combat/, **fuera** del pipeline vivo — §1) |
| `status/stack-debuff.ts` | Familia A (`stackDebuffValue`, `infectionLaw`/`disruptionLaw`/`corrosionLaw`) **+ la ley de aplicación** (`applyStackProc`: sobre-cap suma o reemplaza, nunca rechaza — `arch-decisions §17`) | efecto (snake_case: corrosion/infection/ignite/disruption) | ✅ el valor lo consume `EntityState.getDamageMultiplier`/`getEffectiveArmor` (`arch-decisions §14`); la aplicación, los cinco behaviors de stack |
| `status/proc-selection.ts` | `procWeightByType` (LEY de selección, migrada de `common/status-base.ts`) | `DamageType` (D-6) | ✅ **wired** vía `proc-population.ts` ← `TimelineSimulator` + `CombatCalculator` (modelo unificado; overlap `weapon-status` reconciliado + eliminado, §2) |
| `status/dot-tick.ts` | `dotTickValue`, valor de un tick DoT (Familia C, parte no-faction/no-timeline) | `DotType` (⊂ `DamageType`, sin disolver — deuda G2) | ✅ **wired** vía `behaviors` (bleed/poison/ignite computan `tickValue`); `StatusEngine.projectHeatTick` **eliminado** con el rediseño |
| `status/dot-base-scaling.ts` | `scaleDotBase` — `modded_base` del DoT = innato × factor Serration (evita el double-count del compuesto) | `DamageType` | ✅ consumido por `deriveInstance` (seam C1→C2; fix `dot_scaling` validado in-game) |
| `status/dot-timeline.ts` | `tickTimes` — usado por el `advance` de los DoT behaviors; `pulseTotal`/`damageInWindow` aún sin consumidor de producción | `DotPulse` | ✅ **wired** — `behaviors.makeDotBehavior` (bleed/poison) usa `tickTimes` en su `advance`; Electricity/Gas fuera a propósito (frontera 3) |
| `status/proc-population.ts` | `expectedProcEvents` — estados esperados · `rollProcs` — los de una corrida | `ProcEvent`/`DamageType` | ✅ **wired** ← **`CombatCalculator.project`** (esperado) y `TimelineSimulator` (corrida); overlap con `weapon-status.ts` **reconciliado** (ver §2) |
| `status/dot-population.ts` | `dotPulseFromProcEvent` — glue `ProcEvent → DotPulse` pre-escalado | `DotPulse` | ⚠️ **sin llamador de producción, pero es el que sobrevive** (deuda G3): `behaviors.makeDotBehavior` construye el **mismo** pulso inline —`(t, amount)` donde éste lee `(event.timestamp, event.expected)`—, así que la copia es el inline. El colapso pide **generalizar la firma**: `ProcEvent` entero exige más de lo que el constructor usa (`type` viaja sin leerse) |
| `status/effect-behavior.ts` | `EffectBehavior<S>` (interfaz del modelo unificado) + `HitContext`/`EmittedDamage`/`ResolutionModifier`/`Layer` | `StatusEffect`/`DamageType` | ✅ **wired** — contrato consumido por `behaviors` + `EntityState` (rediseño) |
| `status/behaviors.ts` | fórmulas-estrategia por efecto + registro `EFFECT_BEHAVIORS` (reusa `dot-tick`/`dot-timeline`/`stack-debuff`) | `StatusEffect`/`DamageType` | ✅ **wired** ← `EntityState` itera (los 6 efectos con LEY) |
| `enemy/enemy-scaling.ts` | `scaleHealth`, `scaleArmor`, `scaleMult` + coefs curva-S | agnóstico (`faction: string`) | ✅ consumido por `ItemRepository.normalizeEnemy` (el orquestador del frame-0); **movido de `EnemyRepository` (P1)** |
| `enemy/armor-mitigation.ts` | `damageReductionFromArmor` (√3a/100) | agnóstico | ✅ consumido por `resolveHit` (checkpoint 2 de la reconciliación) y por la lente `enemy` del oráculo; ⚠️ **migrar a scope `entity/`** con 2º consumidor DR (player/companion) — ver §7 |
| `enemy/effective-health.ts` | `effectiveHealthVsEnemy` — `Σ_capa cantidad×factor` sobre `LAYER_STACK`, con `factor(health)=1/(1−DR)`, componiendo la DR adoptada | **enemigo** | ✅ consumido por la lente `enemy` del oráculo. Ya **no enumera** capas: suma las de `contracts/layers.ts` (#55 — faltaba `overguard` y sumó cero mientras la capa valía cero). `armor` entra aparte porque no es capa; `health` obligatorio, el resto opcional en 0 |
| `enemy/ehp.ts` | `effectiveHealthFromArmor` — `Health×(Armor+300)/300` (EHP lineal, diminishing sólo en el DR%) | **jugador** — mal ubicada bajo `enemy/`, y su docstring lo declara (`@domain … / Player / EHP`) | primitiva DISPONIBLE (piso wiki); **sin consumidor**; migración en §7 |
| `ability/ability-crit.ts` | `calculateGyreCrit`, `hasAbilityCritException` | agnóstico | ✅ **wired** ← `AbilityRepository.getEmissions` (#9). No es fórmula genérica: es la excepción de **una** warframe (Gyre), aproximación v1 (+10% flat) — el mecanismo real es condition-scaled, sin verificar (#33) |
| `ability/ability-status.ts` | `describeAbilityStatus`, `formatAbilityStatusLabel` | `DamageType` | ⚠️ **destino no definido** — mitad tipos vivos (compone vía `status-base`, wired) y mitad **presentación** (`formatAbilityStatusLabel`), cuyo hogar natural es el proyector (`lib/format`). No lo bloquea nada; nadie le asignó lugar |

`enemy/` es el primer scope de **entidad-target** (el resto son `common` agnóstico + fuentes del
atacante: `weapon`/`ability`). Las tablas de coeficientes de la curva-S se co-locan con su ley (son
parámetros intrínsecos, no datos de un dominio externo — mismo criterio que `status-base`).

---

## 4. Patrón de referencia: cómo el grafo consume una fórmula (CO, resuelto)

CO es el ejemplo canónico de integración grafo↔fórmula, útil como molde para las pendientes. La
tensión: `applyConditionOverload` es una **fórmula terminal** (recibe daño base + aditivos +
behavior, devuelve daño final), mientras el grafo de `SimulationEngine` es **bucket-incremental**.
No encaja como `applyAdditiveBonus` (primitiva componible de un paso).

La resolución partió la fórmula en dos niveles y consumió solo el que sirve al grafo C1:

- **`coBonusPct(mod, N)` — primitiva** (`perStatusBonus × stacks × N`): el grafo la consume
  (reemplazó el `Π` inline). Componible.
- **`applyConditionOverload(...)` — fórmula terminal**: reservada para C2/combat (daño cerrado); el
  grafo de buckets **no** la llama.
- El **ruteo de bucket** (`adding`→`mods_add_pct` / `multiplying`→`multiplicative` / `none`→no
  aplica) es responsabilidad del grafo (`co_behavior` de la entidad), no de la fórmula.

Además se cerró el vocabulario duplicado: `CoBehavior` quedó **SSoT única** en
`@shared/types/modifier` (consumida por el contrato del engine y por la fórmula pura). La primera
versión usaba un `CONTEXT_SCALE` genérico + `context_variables: string[]` posicional; se reemplazó
por una operation de familia (`CONDITION_OVERLOAD`) con factores nombrados (`co_factors`). Detalle
en `arch-decisions.md §9`.

**Lección para las integraciones pendientes:** una fórmula terminal no se enchufa entera al grafo —
se extrae su primitiva componible; la composición final es del grafo, no de la fórmula.

---

## 5. Vocabulario: token D-6 ↔ `DamageType` canónico

**Dirección resuelta (trazabilidad del dato):** el vocabulario CANÓNICO de tipos de daño
es `@shared/types/damage.ts` (`DAMAGE_TYPES`/`isDamageType`/`normalizeDamageType`; SSoT =
`docs/semantic/damage-types.md`). El espacio-token del engine (`WEAPON_ADD_*_DAMAGE`) pasa a ser una
**proyección derivada**, no una sombra mantenida a mano:

- `contracts/damage-logic.ts` deriva `WEAPON_DAMAGE_TOKENS` de `DAMAGE_TYPES` y expone el par puro
  invertible `damageTokenFromType`/`damageTypeFromToken`. La tabla `WEAPON_DAMAGE_TOKEN_TO_TYPE`
  (17 entradas) fue **retirada**; `DOT_TYPE_TOKEN` (EntityState) también (se deriva, `DotType ⊂ DamageType`).
- `ItemRepository.mapDamage` (NACE) consume `normalizeDamageType` (valida + resuelve alias fire→heat) en
  vez del transform a ciegas — una key no-`DamageType` (`cinematic`/`shieldDrain`) ya no genera token
  fantasma que inflaba `damage_sum`.

**Deduplicación de la ley elemental — RESUELTA.** La LEY de combinación elemental vive **una sola vez**:
`ELEMENT_COMBINATIONS`/`PRIMARY_ELEMENTS`/`resolveElementalCombination` en `common/status-base.ts`
(type-space, SSoT). `DamageCombiner` (`resolve/hydration/`, token-space, camino VIVO) la **consume** vía el
puente token↔type de `contracts/damage-logic.ts` — ya no re-declara la tabla. `status-base.ts` deja de
estar huérfano: es la fuente que alimenta el path vivo (además del muerto `ability-status`).

**Residual (Tier C, NO duplicación — extracción):** el **algoritmo** de combinación
(`DamageCombiner.combine`, pairing por slots) sigue inline en una clase de hydration, no como primitiva
citada de `formulas/`; y `PHYSICAL_TYPES` (token-space) vive en `DamageCombiner.ts` en vez de derivarse del
`family` del canónico (`DAMAGE_TYPE_DEFINITIONS`). Extraerlo es debate propio (entrelazado con qué se hace
con la capa de fórmulas muerta, §6), no de pasada.

---

## 6. Bloqueado por datos / sistemas ausentes

- `ability/*` — **no está bloqueado por el Ability System.** El verbo **muta-state está construido**:
  `AbilityRepository` (`resolve/hydration/`) consume el `upgrade_type` de una habilidad activa y emite
  el buff cross-entity sobre la arista `source_entity` — `rhino.test.ts` verde al decimal (Roar
  `+127% = 50×2.54`), `volt.test.ts` repartiendo tres buffs a tres destinos. Lo que falta son sus fases
  siguientes (F2 corpus por verbo, F3 emite-instancia), y **ninguna bloquea a estos dos archivos**:
  sus destinos están en la tabla de arriba. Ver `../../../governance/current-state.md`.
- Conexión de `weapon-crit` / `weapon-multishot` — el gate no es "que C2 tenga consumidor": lo tiene
  (D2, §1). Es que **ninguno de los dos archivos tiene consumidor propio** — `AtomicSimulator` parte el
  multishot inline y consume `crit-base` directo, así que la reconciliación de §4 no tiene quién la
  fuerce todavía.

---

## 7. Migración pendiente: DR y EHP a scope `entity/` (gate = 2º consumidor)

`enemy/armor-mitigation.ts::damageReductionFromArmor` vive bajo `enemy/` sólo porque el único caso
ejercitado hoy es el enemigo (`√3a/100`). Conceptualmente **DR no es enemy-specific**: es una
primitiva del **ciclo de la entidad, indiferente a dónde aplica**. Cuando exista un 2º consumidor
de DR (player `armor/(armor+300)`, companion, …) se verifica si sube a un scope `entity/` derivando
por entidad (`entity → player | enemy | companion`), y si el primitivo debe componer una tabla de
datos intrínseca como los coeficientes de `enemy-scaling`. **Sin framework polimórfico hasta
entonces (YAGNI).** El nombre `damageReductionFromArmor` se conserva por ahora.

**El mismo eje ya está partido en EHP — y ahí las dos leyes están escritas.** `enemy/` contiene las dos
primitivas de Effective Health, con fórmula distinta por entidad:

| Archivo | Ley | Entidad |
|---|---|---|
| `ehp.ts` | `Health × (Armor+300)/300` — equivale a `DR = Armor/(Armor+300)` | **jugador** |
| `effective-health.ts` | `Health/(1−DR) + Shields`, con la DR adoptada `√3a/100` | enemigo |

`ehp.ts` está mal ubicada y su propio docstring lo declara. **Ninguna de las dos tiene consumidor**, así
que la divergencia es latente: el riesgo no es un número mal hoy, es que el primer consumidor de EHP
tome la primitiva equivocada por el nombre de la carpeta — que es exactamente lo que el docstring de
`ehp.ts` advierte (*"NO usar esto para EHP de enemigo"*).

Por eso el veredicto no es "conectar" sino **EHP como primitiva de entidad: compone igual y despacha a
la ley de DR de quien la pide.** Es la aplicación directa de *neutral en composición ≠ neutral en
fórmula* (`arch-decisions.md §20`), y comparte el gate de arriba — el 2º consumidor.

---

## 8. Reconciliación de `resolveHit` (Checkpoint 1) — nota cruzada

`resolveHit` (`simulate/combat/CombatSimulator.ts`, sigue **fuera** del pipeline de producción, ver §1)
recibió dos checkpoints de reconciliación:

- **Checkpoint 1** — la matriz ③ (facción×elemento) pasó del lookup muerto `DAMAGE_EFFICIENCY` al
  accessor `targetFactionMult` sobre el dato `FACTION_BONUS` (`contracts/damage-multipliers.ts` — **no**
  `formulas/`, es lookup no cómputo).
- **Checkpoint 2** — la DR pasó de la vieja `netArmor/(netArmor+300)` a `formulas/enemy/
  armor-mitigation.ts::damageReductionFromArmor` (la misma `√3a/100` de P1); el `armorBypass`-por-elemento
  se **sunseteó** (sin evidencia post-U36, artefacto del modelo per-clase muerto).

Detalle completo y evidencia en `damage-status-model.md §Reconciliación de resolveHit`. El pool②/faction²
en DoT ya no cuelga de `StatusEngine` (eliminado): es el **contexto que el tick evalúa al emitir** en el
modelo unificado, gated por poblar el pool② (ver `status.md §Deudas`).
