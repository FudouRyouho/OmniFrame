# Ammo — Mecánica de munición

> Estado: activo
> Rol: los tres ejes del sistema de munición (cargador, reserva, pickup), ammo efficiency, ammo economy y el caso batería
> Fuente de verdad de: independencia cargador↔reserva, fórmula de ammo efficiency y su stacking, fórmula de ammo economy, cantidades por pickup y su drop chance por tamaño de escuadra, los **ammo regen rates** de las armas de batería, qué no recibe cada bonus
> No usar para: el catálogo completo de ammo pickup overrides por arma (~150 entradas en el patch history del raw) · los bonus por mod (viven en la página de cada mod)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Ammo
> Fuente actualizada: 2026-07-24
> Raw: ammo.wikitext

## Tres ejes independientes

| Eje | Qué es | Stat de arsenal |
|---|---|---|
| **Magazine Capacity** | lo que el arma carga antes de recargar | *(clip size)* |
| **Ammo Maximum** | la reserva total que se puede llevar | `Ammo Maximum` |
| **Ammo Pickup** | cuánto repone **un** pickup — propiedad **por arma** desde la v32 | `Ammo from Pickups` |

**Melee son las únicas armas que no usan munición.** En la UI la munición aparece abajo a la derecha
como `cargador / reserva`.

### Qué NO recibe cada bonus

- **Ammo Maximum no aumenta Magazine Capacity**, y viceversa.
- Los bonus de **Magazine Capacity** no afectan a las armas que tiran **directo de la reserva**: arcos
  y Epitaph.
- **Ammo Maximum** no hace nada en armas **sin pool de munición**: armas de batería, y archguns en
  Archwing o en manos de un Necramech.

> El valor de `Ammo Maximum` por arma se ve en la UI y en la wiki (`Weapon Comparison`), pero **no lo
> expone la API de datos** (sólo magazine). Por eso no hay catálogo de reservas en el dataset.

Los enemigos **no llevan cuenta de munición y nunca se quedan sin ella** — pero sus armas sí tienen
cargador y sí recargan.

### Fuentes

| Eje | Mods |
|---|---|
| **+ Magazine** | Ammo Stock (Primed) · Magazine Warp (Primed) · Slip Magazine (Primed) · Magazine Extension · Atomic Fallout · Magnetic Capacity · Shotgun Elementalist · Wildfire · Ice Storm · Stockpiled Blight · Combo Fury · Tainted Mag · Tainted Clip · Burdened Magazine |
| **− Magazine** | Depleted Reload |
| **+ Ammo Maximum** | Ammo Case · Ammo Chain (Primed) · Ammo Drum · Trick Mag · Shell Compression |
| Conclave | Maximum / Loaded / Full Capacity · Hydraulic Gauge / Chamber / Barrel |

Un cargador chico baja mucho el **DPS sostenido** respecto del burst, porque recargar lleva tiempo
(→ [`reload.md`](reload.md) §DPS sostenido).

## Pickups

| Tipo (color) | Repone |
|---|---|
| **Primary** (morado) | **80** rifles de asalto, armas continuas, ballestas · **60** spearguns · **40** escopetas automáticas · **15** escopetas semi-auto, snipers y arcos · **varía** en lanzadores |
| **Secondary** (naranja) | **40** la mayoría · **20** shotgun sidearms |
| **Heavy** (amarillo) | **1000** de archgun atmosférico, o **resetea el cooldown** del Archweapon Deployer si no está equipada |
| **Universal** (azul) | **1×** el Ammo Pickup de **todos** los tipos, y **no** resetea el Deployer |

**Las AoE tienden a tener un Ammo Pickup base más bajo.** La v32 introdujo *overrides* por arma que
llegan a **1 munición por pickup** (Kuva Bramma, Kuva Ogris, Kuva Zarr, Lenz, Proboscis Cernos) — el
catálogo completo está en el patch history del raw.

El pack **Universal** no aparece en juego normal: sólo en Arena, Conclave y Simulacrum. Las excepciones
—más chicas y con acentos rojos— son Transmutation Probe (Lavos), Dispensary (Protea) y el Universal
Ammo de Shadowgraph (Follie).

### Drop chance — escala con el tamaño de la escuadra

| Escuadra | Normal | Landscape |
|---|---|---|
| 1 jugador | 45% | 60% |
| 2 jugadores | 37.5% | 52.5% |
| 3 jugadores | 30% | 45% |
| 4 jugadores | 22.5% | 37.5% |

En la mayoría de enemigos, **cada tirada de la drop table da como máximo un pickup**. Los **Eximus**
tienen drop **garantizado** de Primary o Secondary (misma chance cada uno), y eso **no reemplaza** su
chance normal.

### Scavenger y mutación

Cada tipo de munición tiene su aura **Scavenger** (Rifle / Shotgun / Sniper / Pistol), que aumenta lo
que se recibe del pickup (*Ammo Recovery*). Si el resultado no es entero, el pickup **redondea al azar
hacia arriba o hacia abajo**.

Los mods de **mutación** convierten los pickups de *otro* tipo al del arma activa, **siempre que el
otro pool esté lleno**. Desde la v32 convierten al **50%** del Ammo Pickup (Vigilante Supplies, al
**30%**).

```text
Ammo mutado = ROUND([Ammo Pickup − 1] × Ammo Mutation) + 1
```

- La mutación **no puede superar 100%**, aun combinando fuentes; el mínimo generado es **1** con
  cualquier fuente de mutación (en armas con Ammo Pickup de 1 no sirve pasar del mínimo).
- El resultado es siempre lo esperable **o exactamente 1 más**; la mutación se aplica **antes** que
  Ammo Recovery, que amplifica la ganancia extra. Beneficia más a armas con Ammo Pickup bajo: con Ammo
  Pickup 4 y 50% de mutación se mutan **3** en vez de 2.

> En esa misma revisión, **Primary y Secondary Merciless perdieron su bonus de +100% de Ammo
> Maximum**. Ya no son fuente de reserva.

## Armas de batería

Usan una batería **autorecargable** en vez de reserva: al dejar de disparar hay un retardo corto y
después regeneran solas, sin recarga manual.

> **Sí les afecta Magazine Capacity. Ammo Maximum y Ammo Pickup, no.**

El `Recharge Rate` —que la fórmula de recarga de batería usa y **ningún mod modifica**
(→ [`reload.md`](reload.md))— sólo está publicado en el patch history de la v32.0.2, donde DE revirtió
los recortes que había hecho en la v32:

| Arma | Ammo regen rate |
|---|---|
| Basmu | 42/s |
| Flux Rifle · Cycron · Tenet Cycron | 40/s |
| Fulmin | 30/s |
| Shedu | 28/s |
| Bubonico | 9/s |

## Ammo Efficiency

> *"Ammo Efficiency reduces the amount of ammo consumed per shot fired."*

No es una chance de no consumir: reduce el **costo por disparo**, que **no tiene por qué ser entero**.

```text
Costo de munición modificado = Costo base × (1 − Ammo Efficiency Bonus)
Tamaño de cargador modificado = Cargador / Costo modificado
```

Con +50%, un arma de 1 munición por disparo pasa a **0.5**. El HUD muestra siempre enteros: son el
**techo** de los valores reales, que el juego lleva con decimales. Si al cargador le queda entre 0 y 1,
se redondea a 1 y permite otro disparo aunque el costo sea mayor que lo que queda; el conteo real
queda **negativo** (*ammo debt*) y se **descuenta del cargador nuevo** al recargar. Por eso el número
de disparos por cargador es el **piso o el techo** del valor modificado, alternando según la deuda
previa.

Ejemplos textuales de la wiki: Vectis (cargador de 1) con +25% → costo 0.75: dispara 1.er tiro (queda
0.25, se muestra 1), 2.º (queda −0.5, deuda 0.5; tras recargar queda 0.5, se muestra 1), 3.º (deuda
0.25; queda 0.75) y 4.º (queda 0): el ciclo se repite cada cuatro disparos. Con +65% y cargador de 8:
`8 / (1 − 0.65) = 22.86` → **22 o 23** disparos.

75% de efficiency ⇒ se gasta munición **cada cuatro disparos**. Las fuentes que otorgan **Infinite
Ammo** mientras dura el buff equivalen a **+100%** de efficiency.

> **Stacking: aditivo entre todas las fuentes, con un tope duro de +75%.** Las fuentes que dan Infinite
> Ammo (marcadas con `*` en el raw) quedan fuera del tope. Ni Ammo Efficiency ni Infinite Ammo afectan
> el consumo de las armas **Incarnon transformadas**. El tope (**Update 44 / hotfix 44.1.3**) aplica a
> **todo equipo que use munición**, incluidos Necramechs y Amps.
>
> La captura anterior decía que Energized Munitions stackea multiplicativamente; esa excepción ya no
> figura en la página.

### Fuentes, con su condición

Desde 44.1.3 las fuentes que daban "100% de efficiency" se reescribieron como **Infinite Ammo**
(sin cambiar la mecánica):

| Fuente | Condición y valor |
|---|---|
| Velox / Velox Prime | **20%** pasivo (**40%** con Protea) |
| AX-52 | **75%** disparando desde la cadera (antes 60%) |
| Athodai | **Infinite Ammo** por **8 s** al matar con headshot (Prime: **12 s**) |
| Knell / Knell Prime | **Infinite Ammo** por **2 s** al headshot |
| Dual Toxocyst | **Infinite Ammo** por **3 s** al headshot |
| Perigale (y Prime) | **Infinite Ammo** por **4 s** con 4 headshots consecutivos o kill por headshot |
| Magnus Prime · Akmagnus Prime | **4%** de chance al impactar → **Infinite Ammo** por **4 s** |
| Vasto Incarnon (*Reaper's Plenty*) | **Infinite Ammo** por **2 s** al headshot |
| Riven Splicer | **45%** de Ammo Efficiency pasivo como rasgo spliced posible (valor base) |

Cambios del hotfix **44.1.3** a otras fuentes:

| Fuente | Antes | Ahora |
|---|---|---|
| Eternal Logistics (Void Sling) | +72% de efficiency de Amp, 8 s | **+75%** |
| Arcane Pistoleer (weak point kill, pistola) | 60% de chance de +102% (+17% sin rango), 12 s | 60% (10% sin rango) de chance de **Infinite Ammo**, 12 s |
| Brain Storm (Grakata, headshot) | +100% (25% sin rango) por 0.5 s | 40% (10%) de chance de **Infinite Ammo** por 2 s (0.5 s) |
| Skull Shots (Viper, headshot) | 100% (25% sin rango) por 2.0 s | 40% (10%) de chance de **Infinite Ammo** por 2.0 s (0.5 s) |
| Incarnon *Enough for Everyone* (Bronco) | +80% con 6 enemigos a 6 m | **+75%** |
| Incarnon *Crimson Overture* (Dera, Boltor) | +20% por kill, 5 s, hasta 4× | **+25%** por kill, 5 s, hasta **3×** |
| Lyon *Flowing Slayer* (Descendia) | +90% deslizando/agachado, −30% si no | **+75%** / **−25%** |

Además: mods Zazvat-Kar, Vikla-Safor · arcanos Akimbo Slip Shot, Primary Compression, Primary Crux,
Zid-An Haras · el nodo Focus Void Fuel · la habilidad Energized Munitions · Incarnon Genesis con efecto
propio (Braton *Daring Reverie* +50% con habilidad canalizada, Lex *Trusty Sidearm* +60%, Lato
*Marksman's Gain* 20% de chance de +50% por 6 s, Felarx *Ruptured Plentitude* +70% por 20 s al atravesar
3 enemigos, y otros). Buffs de misión: **Lohk Surge** (Infinite Ammo y +50% de fire rate) y el buff de
Reactant de Void Fissure (Infinite Ammo y +25% de daño).

## Ammo Economy

Medida metagame de **cuánto daño rinde un arma por munición**.

```text
Time To Deplete Ammo = (Modded Ammo Capacity / Modded Magazine Size)
                       × ( Modded Reload Time + Modded Magazine Size / Modded Fire Rate )
```

```text
Average Shot = Modded Multishot
               × [ Normal Shot   × (1 − (Modded Crit Chance mod 1))
                 + Critical Shot ×      (Modded Crit Chance mod 1)  ]
```

> `mod` es la operación **módulo** — es como la wiki modela la crit chance por encima del 100%: la
> parte entera son multiplicadores de crit garantizados y el resto es la probabilidad del siguiente
> tier (→ [`critical-hits.md`](critical-hits.md)). El cálculo completo vive en `Damage#Gun Damage Per
> Second`.

> **Cuanto más tarda en agotarse la reserva y más alto el daño promedio por munición, mejor la ammo
> economy.**

Pesa sobre todo en armas de **cadencia alta**. Y hay una asimetría que la wiki señala explícitamente:

- un mod de **daño** (Serration) sube el DPS **y** el daño por munición;
- un mod de **cadencia** (Speed Trigger) sube **sólo** el DPS.

De ahí que contra enemigos que aguantan muchos disparos convenga resignar cadencia por daño.

## Bugs conocidos

Los Synovia de Eidolon, los contenedores de Landscape y los Aurax Atloc Raknoid siguen dropeando packs
de munición **pre-v32** (los tipos Rifle / Shotgun / Sniper / Secondary que fueron eliminados). Los
Primary viejos igual reponen todos los tipos de primaria.

## Fuentes

- https://wiki.warframe.com/w/Ammo
- [`reload.md`](reload.md) · [`critical-hits.md`](critical-hits.md)
