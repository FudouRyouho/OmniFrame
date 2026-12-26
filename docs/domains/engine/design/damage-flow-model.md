---
Estado: "referencia"
Rol: "Flujo del daño (instancia→daño→estado) y qué golpes nacen de otro golpe. El núcleo normativo vive en arch-decisions §14; lo gated, en decision-frontier §4."
Impacto_ID: "E-DamageFlow"
Fidelidad_Fisica: "Project/src/core/engine/formulas/status/"
Fecha_de_creacion: "2026-07-10"
Fecha_de_actualizacion: "2026-12-26"
Dependencias:
  - "docs/domains/engine/design/arch-decisions.md"
  - "docs/domains/engine/design/damage-status-model.md"
---

# Modelo de flujo del daño

> **El SSoT del marco es [`arch-decisions.md`](./arch-decisions.md) §14**; lo gated vive en
> [`../../../governance/decision-frontier.md`](../../../governance/decision-frontier.md) §4. Acá queda
> **qué hace nacer un golpe**: las reglas que construyen Toxic Lash, Xata's Whisper y Melee Duplicate. **No duplicar §14**:
> si el marco evoluciona, se edita §14.

## El marco en una línea

El daño **no pertenece** a weapon ni a enemy — **viaja**: `instancia (source) → daño → tipo de daño →
estado del daño (target)`. Source y target son agnósticos entre sí hasta el punto de **resolución**. Tres
capas antes fundidas en `EntityState`: **LEY** (qué hace N stacks, pura, `formulas/status/`) · **ESTADO**
(este target tiene N stacks, portado-por-entidad) · **RESOLUCIÓN** (este hit contra ese estado + defensas,
el *pairing*). El vínculo tipo↔efecto se parte en **Arista 1** (identidad tipo→proc, 1:1, vocabulario) y
**Arista 2** (aplicación ¿proquea?, NO 1:1, mayormente C2). Detalle y consecuencias: **§14**.

## Qué se implementó (§6-SÍ)

Extracción de **Familia A** (`f(n) = first + perAdd × max(0, n−1)`, clamp opcional) a
`formulas/status/stack-debuff.ts`; `EntityState` → orquestador; LEY + ESTADO keyeados por **efecto**
(corrosion/infection/ignite/disruption). Tests falsables en `status-family-a.test.ts` (función pura +
regresión + suite enumerada vs wiki + key-por-efecto). Ver §14 para el detalle completo.

## Qué hace nacer un golpe

Un golpe del arma puede hacer nacer otros. Se describe con datos (`contracts/hit-rules.ts`): **suceso →
regla → producto**. Ninguna habilidad tiene código propio; si alguna necesita un `if` con su nombre, lo que
está mal es el contrato.

| | Toxic Lash | Xata's Whisper | Melee Duplicate |
|---|---|---|---|
| Disparo | todo golpe | todo golpe | crítico amarillo |
| Producto | 30 % de lo emitido, 60 % en melee, como Toxin | 26 %, como Void | repite un golpe |
| Estado | garantizado | con la chance del arma | el de lo que repite |
| Crítico | el de su golpe | el de su golpe | ver abajo |
| Dato | `extra_hit` en `ability-stats.override.json` | ídem | `repeats_hit` en `arcane-stats.override.json` |

**El orden dentro de un disparo**, golpe por golpe (`TimelineSimulator`):

1. El golpe pega y deja sus estados.
2. Nacen los derivados. Cada uno se resuelve contra el enemigo **ya modificado**: el primer Viral de un golpe
   duplica su propia Toxic Lash.
3. Sigue el próximo proyectil, que también encuentra lo anterior.

**El emisor (Roar) entra una vez por nacimiento:** una en el golpe, dos en Toxic Lash, tres en su tick. En un
golpe común, dos en el tick. `DamageInstance.emitterFactor` lo lleva una sola vez y cada nacimiento multiplica.

**Un derivado no hace nacer otro.** Las reglas se aplican sólo a los golpes del arma, así que la cadena termina
por construcción. Una regla que pueda redispararse va a necesitar un freno declarado.

**Melee Duplicate repite lo primero que nació, y el golpe sólo si no nació nada.** Es lo medido: con Toxic Lash
activa, el número repetido es el de Toxic Lash y el del golpe no. La wiki lo lista como bug y agrega que, con dos
habilidades, manda la del slot más temprano. Consecuencia: con Xata's Whisper activa el arcano rinde menos, porque
repite un 26 % en vez del golpe entero. Al repetir el golpe, el crítico se vuelve a tirar.

**Contra lo medido** ([`extra-hit.md`](../../../../references/ingame-tests/extra-hit.md)), cociente entre
Toxic Lash y su golpe:

| Caso | Motor | Juego | Diferencia |
|---|---|---|---|
| Charger, sin Roar | 1,112 | 1,127 | 1,4 % |
| Charger, con Roar | 2,163 | 2,192 | 1,3 % |
| Arid Butcher, sin Roar | 1,301 | 1,327 | 2,0 % |
| Arid Butcher, con Roar | 2,584 | 2,586 | 0,1 % |

El juego da siempre un poco más y no se sabe por qué. El tick no arrastra ese error: 4,5 y 8,41 veces la Toxic
Lash que lo puso, igual que en el juego.

**Sin modelar o sin confirmar:**

- El doble contra Scaldra (`pending.md` P-11).
- Toxic Lash con arma de fuego: el 30 % sale del dato y de la wiki, sin medición propia.
- Xata's Whisper: que Roar entre dos veces lo dice la wiki para los mods de facción; no está medido.
- Roar siempre activo: el factor queda fijo al salir el golpe. Que un buff entre o caiga a mitad del DoT
  necesita ventanas de tiempo, que la simulación no tiene.
- El promedio (`CombatCalculator.project`) no incluye golpes derivados.

## Vínculos

- [`arch-decisions.md`](./arch-decisions.md) **§14** (el marco, SSoT) · §8 (C1/C2) · §13 (`EnemySnapshot`,
  el pairing del lado entrada — espejo del estado del daño del lado salida) · §4 (double-dip ②/③).
- [`../../../governance/decision-frontier.md`](../../../governance/decision-frontier.md) §4 — lo gated.
- [`damage-status-model.md`](./damage-status-model.md) §Checkpoint 3 = Familia C (DoT-tick), fuera de este trabajo.
- `references/wiki/mechanics/status-effects.md` — fórmulas por tipo/efecto.
