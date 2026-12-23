# Melee Influence

> Estado: activo
> Rol: arcano melee — un proc de Electricity concede un buff temporal que propaga los status elementales del melee a los enemigos alrededor del golpeado
> Fuente de verdad de: escalado por rank, status propagables, cálculo del daño propagado, armas con proc eléctrico forzado, bugs
> No usar para: catálogo de armas compatibles fuera de la lista de proc eléctrico forzado
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Melee_Influence
> Fuente actualizada: 2026-08-02
> Raw: melee-influence.wikitext

## Qué es

Un proc de **Electricity** de melee tiene un **20% de chance** de conceder un **buff temporal** que
hace que los status elementales del melee **se propaguen** a los enemigos alrededor del objetivo.
El buff **no puede refrescar su duración** mientras está activo.

La chance es fija en 20% en todos los ranks; lo que escala es radio y duración.

## Escalado por rank

| Rank | Chance | Radio | Duración |
|---|---|---|---|
| 0 | 20% | 10m | 3s |
| 1 | 20% | 12m | 6s |
| 2 | 20% | 14m | 9s |
| 3 | 20% | 16m | 12s |
| 4 | 20% | 18m | 15s |
| 5 | 20% | 20m | 18s |

**El radio se mide desde la posición del enemigo golpeado**, no desde el jugador. Por eso las armas
arrojadizas (Xoris) y las gunblades (Redeemer) se benefician especialmente.

## Status propagables

- **Elementales primarios:** Cold, Electricity, Heat, Toxin.
- **Elementales secundarios:** Blast, Corrosive, Gas, Magnetic, Radiation, Viral.

**No propaga:** los físicos (Impact, Puncture, Slash), Void, Tau, ni los de control —
Knockdown, Stagger, Ragdoll, Lifted, Microwave.

## Daño propagado

Cuando un status elemental se propaga, los enemigos afectados también reciben **daño igual al de ese
elemento en el ataque original**. Está basado en la cantidad de daño elemental coincidente **después
de la cuantización**, incluidos efectos como Condition Overload y el multiplicador de crítico.

Ejemplo de la wiki: un ataque melee de 100 de daño físico base con Shocking Touch y Magnetic Rush
que proccea Magnetic: cada otro enemigo en el rango de Melee Influence recibe **60 de daño Magnetic**
y un status Magnetic.

Procar **varios elementos a la vez** muestra la **suma** del daño propagado.

### Tips

Puede convenir concentrar un solo tipo elemental, porque agregar más reduce la probabilidad de que
dispare el elemento de mayor daño del arma. Pero también puede convenir usar varios: los procs de
Viral pueden multiplicar el daño de procs Electricity posteriores, y más tipos de status significan
más bonus de Condition Overload.

### Ejemplo desarrollado (Skana)

Skana con Pressure Point, Vicious Frost, Virulent Scourge y Voltaic Strike:

| Proc que ocurre | Daño a todos en rango | Proc aplicado |
|---|---|---|
| Electricity | `120 × (1 + 1.2) × 0.6` | Electricity, `120 × (1 + 1.2) × (1 + 0.6) ÷ 2` por tick |
| Viral | `120 × (1 + 1.2) × (0.6 + 0.6)` | Viral |
| Slash | **nada** | — |
| Electricity + Viral | ambos montos de arriba | Viral + Electricity (mismo tick de arriba) |

### Faction Damage Bonus se aplica más de una vez

Por la naturaleza del bonus de facción, se aplica **dos veces** sobre el daño de Melee Influence y
**tres veces** sobre los procs de daño que causa.

Ejemplo de la wiki: melee de 100 de base con Shocking Touch y **+55% de faction bonus** → **294** de
daño de hit, con **228** de daño de proc de Electricity. Si Influence proccea, los procs propagados
hacen **353** de daño.

> ⚠️ La versión anterior de este documento consignaba *"294 daño directo, procs 211.2
> Electricity/tick"*. El `211.2` **no aparece en el raw** y no se pudo respaldar; los valores de
> arriba son los que la página trae hoy.

## Restricciones de disparo

- Sólo dispara desde **golpes melee directos**. Los efectos secundarios no cuentan: la rotura de
  Magnetic, los campos de toxina del Dual Ichor Incarnon.
- Los **proyectiles** de melee que atraviesan Electric Shield, el disparo alternativo del Mutalist
  Quanta o Conductive Sphere **sí** lo activan — con ejemplos como Nepheri, Hate Incarnon Genesis,
  Ceramic Dagger Incarnon Genesis o los proyectiles del Syam. **No funciona con Glaives.**
- Un **finisher** con proc elemental forzado no propaga daño de finisher: 0% del daño infligido está
  compuesto por el status elemental que procó.
- El AoE **ignora el Rift Plane**: alcanza a todos los enemigos en rango sin importar el plano desde
  el que se atacó.

## Sinergias

- El daño propagado está afectado por **Condition Overload** y por el **multiplicador de crítico**. El
  bonus de CO se cuenta sobre los status del **objetivo directamente golpeado** por el ataque que
  causó la propagación; los status que tengan los enemigos que reciben el daño **no** entran en ese
  cálculo.
- El daño elemental ganado por habilidades (p. ej. Smite Infusion) **también se propaga**.

## Armas con proc eléctrico forzado

Armas con status de Electricity garantizado o probable **independiente de sus tipos de daño
elemental**, capaces de activar el arcano. Los slam attacks incluyen cualquier combo de stance que
termine en slam.

| Arma | Cómo |
|---|---|
| Prova / Prova Vandal | slam (100%) y Static Discharge (chance) |
| Xoris | detonación en vuelo (100%) |
| Falcor | detonación en vuelo y lanzamiento cargado (100%) |
| Arca Titron | slam (chance), slam con Slam Capacitor (100%), heavy slam (100%) |
| Obex / Prisma Obex | slam (chance) |
| Ohma / Prisma Ohma | slam (chance) |
| Lacera / Ceti Lacera | slam (chance) |
| Galvacord | slam (chance) |
| Rumblejack | slam (100%), heavy slam (chance) — su finisher único **no** puede procar el arcano |
| Lecta / Secura Lecta | slam (chance), heavy slam (chance) |
| Ninkondi | slam (chance), heavy slam (chance) |
| Korumm | combo de bloqueo único (100%) |

## Bugs conocidos

> Clasificados como **bugs** por la wiki, no como comportamiento diseñado.

- Los golpes que matan de un solo hit **no** activan el arcano ni se benefician de él.
- Melee Influence funciona con **Unattributed Damage Sources**: ciertas habilidades, decrees y armas
  se benefician de él sin poder hacerlo normalmente. Ejemplos: **Electro Pulse**, **Synergized
  Prospectus** (sólo en clientes), **Breach Surge** (sólo en clientes), **Elemental Ward** de Cold y
  el Decree *Wyrmling's Aid*.

## Adquisición

Recompensa por matar a **The Fragmented** en Effervo (Deimos), a los **Whispers** en misiones de
Albrecht's Laboratories y a los **Gruzzlings** en misiones no-Disruption de esas mismas. Se compra a
**Bird 3** de Cavia por 7.500 de standing, con rango **Scholar (4)**.

## Fuentes

- https://wiki.warframe.com/w/Melee_Influence
