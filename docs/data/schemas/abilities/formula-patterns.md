---
Estado: "referencia"
Rol: "Los patrones de fórmula que una carta de habilidad puede declarar, y cuáles resuelve el motor"
Impacto_ID: "data-abilities-formulas"
Fidelidad_Fisica: "Project/src/core/engine/"
Fecha_de_creacion: "2026-04-18"
Fecha_de_actualizacion: "2026-12-30"
---

# Ability Formula Patterns

Dos cosas distintas que este doc mantiene separadas a propósito: **lo que la carta declara** (el
vocabulario del schema, poblado desde `references/game-ui/*.md`) y **lo que el motor resuelve** hoy.
No coinciden, y confundirlas hace que un agente asuma que un patrón está calculado cuando sólo está
anotado.

## Patrones y su estado en el motor

| Patrón | Fórmula | Resuelto por |
|---|---|---|
| **Lineal** | `variable * baseValue` | ✅ la carta y el grafo. `AbilityRepository` traduce `upgrade_by` a un nodo del warframe (`ABILITY_SCALE_NODE`) y emite un `Modifier` con esa arista |
| **Fijo** | `baseValue` | ✅ trivial: sin `upgrade_by`, el valor no escala |
| **Caps** | `clamp(val, min, max)` | ✅ en la carta. Sólo dos stats declaran su tope: sin él, una reducción de daño puede pasar del 100 % |
| **Inverse** | `baseValue / variable` | ✅ en la carta. Ningún stat lo declara todavía |
| **Energía (Uso)** | `(2 - EFF) * baseValue`, mínimo 25 % | ✅ en la carta |
| **Energía (Drain)** | `(2 - EFF) * baseValue / DUR`, entre 25 % y 175 % | ✅ en la carta |
| **Multiplicador** | `baseValue * variable`; con `bonus`, `1 + (baseValue - 1) * variable` | ✅ en la carta. `bonus` marca el `x` que es 1 más un bono (`1,5x` = +50 %). La clasificación sale de la wiki, sin medir en el juego |
| **Cross-stat** | lee otro stat del portador, no un eje de habilidad | ❌ **ninguna existe todavía**; Iron Skin es la primera prevista |

**La carta** es `scaleAbilityStat` (`formulas/ability/ability-scaling.ts`): cuánto vale cada renglón con la build
puesta, para mostrarlo. No aplica buffs ni crea golpes; eso es del grafo y de las instancias.

**El corte exacto del grafo.** `ABILITY_SCALE_NODE` mapea tres tokens —`AVATAR_ABILITY_STRENGTH`, `_RANGE`,
`_DURATION`. `AVATAR_ABILITY_EFFICIENCY`, `ENERGY_COST` y `ENERGY_DRAIN` **existen en el tipo y en el
dato** (232 y 27 usos en `ability-stats.override.json`) pero no tienen nodo destino: el grafo no
los consume. Todo lo que escala por eficiencia es display puro.

## Cross-stat — por qué es su propia categoría

Un patrón cross-stat no escala por un eje de habilidad sino por **otro atributo del portador**:
Iron Skin es `overguard = (1200 + armor × 2.5) × strength`, que lee la armadura del warframe. No hay
`upgrade_by` que exprese eso — el vocabulario de la carta sólo sabe decir "escala con Strength".
Por eso requiere **fórmula dedicada**, no una arista más del grafo
([`gap-map.md`](../../../domains/engine/test/gap-map.md) lo tiene como `it.todo` en `rhino.test.ts`).

## Reglas de interpretación

1. **Declaración**: el schema declara `base_value`, `upgrade_by` (cómo escala en la carta) y
   `upgrade_type` (a qué nodo aterriza). Un stat **sin `upgrade_type` es display puro** y el motor lo
   omite al aplicar buffs: `upgrade_by` solo alcanza para escalar el número de la carta.
2. **Resolución**: el orden de operaciones es responsabilidad del motor (`core/engine`), nunca del
   dato. Lo que el motor no implementa, no pasa: queda anotado y visible, no calculado.
3. **Fuentes**: las fórmulas salen de la lógica de la comunidad documentada en `references/`.

---

### Mantenimiento

Ampliar el diccionario de fórmulas (patrones por target, combo o armadura dinámica) exige análisis
previo en gobernanza. Agregar un token nuevo a `ABILITY_SCALE_NODE` es lo que convierte un patrón de
"declarado" en "resuelto" — cuando eso pase, la tabla de arriba se actualiza en el mismo paso.
