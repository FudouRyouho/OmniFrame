# Melee Influence — qué hereda lo que se propaga

> Rol: tests in-game sobre **qué recibe un enemigo cercano** cuando Melee Influence propaga un estado, y
> cuántas veces entra Roar en cada paso.
> Fuente de verdad de: la relación `golpe propagado ÷ golpe directo` y `tick ÷ golpe directo` de Electricity (empírico).
> Última actualización: 2026-12-26
>
> **Confirma:** `wiki/arcanes/melee-influence.md` — se propaga el daño del elemento en el golpe original, y el
> bucket del emisor entra dos veces en el golpe propagado.
> **Acota:** [`pending.md`](pending.md) §P-11 — el doble contra Scaldra no es propio de Toxic Lash.
> **Cierra:** no se propagan los estados que el enemigo ya tenía (Test 4), y el tick de un estado propagado parte del
> golpe propagado, no del directo (Test 5).
> **Abierto:** cuántas veces entra Roar en el tick propagado, y si Tau se propaga → [`pending.md`](pending.md) §P-12.

**Método:** números leídos cuadro a cuadro de cinco videos a 60 fps. Con 20 enemigos los números se tapan entre
sí: cada golpe propagado se emparejó con el directo de la misma pasada **por su cociente**, no siguiendo a un
enemigo. Sólo se anotan los que se leen enteros.

## Build (todas las tiradas)

- **Citrine Prime:** Brief Respite, Primed Sure Footed, Catalyzing Shields, Primed Flow, Prismatic Companion,
  Recrystalize, Archon Continuity, Blind Rage, Equilibrium, Archon Stretch; arcanos Arcane Impetus y Molt
  Augmented. Roar por Helminth. Sin fragmentos que afecten habilidades y **sin compañero**.
- **Tenet Agendus** (bono de Electricity 57,9 %): Final Harbinger, Discipline's Merit, Galvanized Steel, Galvanized
  Elementalist, Condition Overload, Primed Reach, Gladiator Might, Organ Shatter, Berserker Fury; riven con +2,4
  Range, +101,6 % Status Damage, +56,4 % Attack Speed y −169,2 % Impact; arcano Melee Influence rango 5.
- **Hoja del arma:** Electricity 290,6 · crítico 50,4 % a 5x · status 28 % · heavy 1162. El riven deja el Impact en 0.
- **Epitaph Prime** (Tests 4 y 5, para poner otros estados): Pistol Pestilence, Jolt, Lethal Torrent, Sure Shot, Barrel
  Diffusion, Perpetual Agony, Primed Heated Charge, Magnetic Might; arcano Secondary Encumber. Status 155 %, multishot 2,8.

**Enemigo:** Scaldra Dedicant Eximus, Steel Path. Nivel 230 en los Tests 1 a 3 (20 enemigos) y 205 en los Tests 4 y 5.

---

## Test 1 — Sin Roar → **el golpe propagado es el directo ×2** (2026-12-26)

| Golpe directo | Propagado | Cociente | × parte |
|---|---|---|---|
| 262 | 524 | 2,000 | **2,000** |
| 779 | 1558 | 2,000 | **2,000** |
| 4248 | 12138 | 2,857 | ×0,7 = **2,000** |
| 35722 | 102065 | 2,857 | ×0,7 = **2,000** |
| 5682 | 16234 | 2,857 | ×0,7 = **2,000** |
| 2399 | 6855 | 2,857 | ×0,7 = **2,000** |

- Sólo se propagan los golpes que **pusieron** Electricity. En la misma pasada, los que no la pusieron no aparecen
  propagados.
- El número propagado es **el mismo en todos los enemigos** que comparten defensa.
- Los golpes de una pasada caen ×0,6 de un enemigo al siguiente (`9470 → 5682`, `8881 → 5329 → 3197`): es Follow Through.

**De dónde salen el 2 y el 0,7:** de la parte del cuerpo. En un mismo instante, los ticks de Electricity salen
con tres valores en proporción exacta:

| ×0,7 | ×1 | ×2 |
|---|---|---|
| 34 | 48 | 96 |
| 62621 | 89458 | 178917 |
| 20635 | 29478 | 58956 |
| 12381 | 17687 | 35374 |

El golpe directo pega en una parte de ×1 o de ×0,7 y el propagado siempre rinde como en una de ×2. La wiki le da
×2 a la capa de Efervon del Dedicant. **Que esa sea la parte es una lectura, no una medición.**

## Test 2 — Con Roar → **una vez más en el propagado, y otra en el tick** (2026-12-26)

| Roar en el HUD | Golpe directo | Parte | Propagado | `propagado × parte ÷ (2 × directo)` |
|---|---|---|---|---|
| 69 % | 224 | ×1 | 758 | **1,692** |
| 69 % | 70 | ×1 | 236 | **1,686** |
| 69 % | 61 | ×0,7 | 295 | **1,693** |
| 73 % | 328 | ×1 | 1133 | **1,727** |
| 84 % | 2901 | ×1 | 10701 | **1,844** |
| 84 % | 1740 | ×1 | 6421 | **1,845** |

Roar ya está en el golpe directo, así que en el propagado entra **dos** veces.

**El tick del golpe directo**, antes de que se active el arcano, con Roar 69 %:

| Golpe directo | Parte | Tick (×1) | `tick × parte ÷ directo` |
|---|---|---|---|
| 8881 | ×1 | 29478 | **3,319** |
| 5329 | ×1 | 17687 | **3,319** |
| 3197 | ×1 | 10613 | **3,320** |
| 1946 | ×0,7 | 9229 | **3,320** |
| 604 | ×0,7 | 2866 | **3,322** |

```
tick ÷ golpe = 0,5 × (1 + 0,80 + 1,016) × (410,5 ÷ 295,1) × Roar = 1,959 × 1,694 = 3,319
```

- **El tick usa toda la base del arma, 410,5, aunque el riven anule el Impact.** Son 120 de Impact más 290,5 de
  Electricity. Con sólo la Electricity daría `2,38`, un 28 % abajo.
- `295,1` es la Electricity cuantizada: 23 partes de 1/32 de la base.
- Galvanized Elementalist (+80 %) y el riven (+101,6 %) **suman** en Status Damage.

## Test 3 — Con Roar y Prismatic Gem → **lo propagado sigue siendo sólo Electricity** (2026-12-26)

La gema pone Heat, Cold, Electricity, Toxin y Corrosive en el enemigo golpeado.

- Todos los golpes propagados legibles llevan un único ícono, Electricity.
- Con el arcano activo, un Blitz Eximus tiene los cinco estados y a la vez otros (Shock, Leech, Energy Leech)
  muestran sólo Electricity, con 9 a 18 stacks.
- El mismo golpe da `1133` en un enemigo y `11331` en otro: ×10, como corresponde a una armadura al tope (90 %)
  contra un Overguard, que no tiene armadura.

**Lectura:** apunta a que se propaga lo que puso **el golpe**, no lo que el enemigo ya tenía. Lo cierra el Test 4.

## Test 4 — Estados puestos antes con la Epitaph → **no se propagan** (2026-12-26)

Se rocía al grupo con la Epitaph y, con el arcano ya activo y Roar 60 %, se pega una pasada con la Agendus.

| Enemigo | Antes de la pasada | Después |
|---|---|---|
| Shock Eximus | Heat 2, Cold 3, Blast, Corrosive | Heat 2, Cold 3, Blast, Corrosive, **Electricity 4** |
| Jade Light Eximus | Heat 3, Cold 3, Radiation, Corrosive | Heat 3, Cold 3, Radiation, Corrosive, **Electricity 4** |

- Cada uno recibió cuatro Electricity y **ningún otro contador subió**. El Shock tampoco ganó la Radiation del Jade
  Light, ni éste el Blast del Shock.
- Todos los golpes propagados llevan sólo el ícono de Electricity.
- El propagado vuelve a dar `2 × Roar`: 60172 → 192190, 10745 → 34319 y 3239 → 10346, los tres `2 × 1,597`.

## Test 5 — El tick de un estado propagado → **nace del golpe propagado** (2026-12-26)

Sin Roar y con sólo tres enemigos vivos, cada número de tick es la suma de los estados de **un** enemigo. Con la fórmula
del Test 2 sin Roar, `k = 0,5 × 2,816 × 410,5 ÷ 295,1 = 1,959`:

```
tick de un golpe directo     = k × golpe directo
tick de un golpe propagado   = k × golpe propagado = 2k × golpe directo
```

| Enemigo | Golpes directos | Golpes propagados | Calculado | Leído |
|---|---|---|---|---|
| Arctic | 1468, 38 | 1922 | 6715 | **6715** |
| Arctic, lo que sumó la pasada siguiente | 367 | 440, 1922 | 5346 | **5347** |
| Leech, lo que sumó la pasada siguiente | 220 | 734, 1922 | 5634 | **5634** |
| Energy Leech, en la parte de ×2 | 961, 961 | 2935 | 19033 | **19031** |
| Energy Leech, en la parte de ×2 | 961 | 2935, 734, 440 | 23633 | **23632** |

- **La parte del cuerpo entra dos veces en el tick:** una en el golpe del que nace y otra donde pega. Un estado
  propagado que pega en la parte de ×2 rinde `4k`, contra `k` de uno directo que pega en una de ×1.
- El tick no hereda sólo el estado: hereda **el daño del golpe que lo puso**, con todos sus multiplicadores.
- Cada tick le pega también a los enemigos cercanos con la suma entera. El daño total crece con los estados
  acumulados **y** con la cantidad de enemigos juntos.

## Lo que no se pudo leer

- **Roar en el tick propagado.** La wiki dice que entra tres veces. Con Roar hay demasiados enemigos en pantalla para
  separar la suma de uno solo.
- **Los 100 millones** que se vieron en partida no aparecen: el tick más alto leído en los Tests 1 a 3 es `949293`.
