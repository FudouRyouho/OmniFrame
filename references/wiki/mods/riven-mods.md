# Riven Mods — el sistema de Rivens tras el retiro de la Disposición

> Estado: activo
> Rol: sistema de Riven Mods — cómo se computan los rangos de stat, cuántos stats lleva un Riven, Trait Locking, Splicing y a qué clases de arma aplica
> Fuente de verdad de: la fórmula de valor de un atributo y sus multiplicadores `L` · los coeficientes base por clase de arma · los rangos resultantes por clase · los costos de Cycling y de Trait Locking · las recetas de Splicing y su matriz por clase · el retiro de la Disposición (Hotfix 44.1.3)
> No usar para: la lista de desafíos de desvelado y sus complicaciones · las fuentes de obtención y precios · Transmutation · el historial de parches (todo eso vive en el raw sin destilar) · el modelado hacia el engine
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Riven_Mods
> Fuente actualizada: 2026-11-24
> Raw: riven-mods.wikitext · riven-splicer.wikitext

`riven-splicer.wikitext` (https://wiki.warframe.com/w/Riven_Splicer, tocada por la wiki el 2026-10-24) es **fuente citada**: su dueño es este documento y no lleva `.md` propio. Es la página del recurso *Riven Splicer*; **transcluye** de `Riven Mods` las secciones `Spliceable_Details` y `Spliceable_Stats` (las mismas que se destilan en §Splicing) y aporta dos datos propios: cómo se obtiene el recurso y el texto del parche 44.1.

## El cambio: la Disposición ya no existe

Hotfix 44.1.3 (2026-10-22), texto del parche tal como lo publica la página de Update 44 (`../sources/update-44.wikitext`, sección *Hotfix 44.1.3*, "Riven Mod Changes"):

> First introduced alongside the launch of Rivens in 2016, Riven Dispositions were internal multipliers that guided how strong Rivens would be on individual weapons — ranging from 0.5 on popular weapons, up to 1.55 on those lesser-used.
>
> The intent of these Dispositions was to incentivize players to use less powerful weapons, but ultimately we saw that investment was still focused on making powerful weapons more powerful. Incarnons were a more successful attempt at breathing life into older outdated weapons, and the overlapping of these systems only multiplied their power further.
>
> With all that in mind, we are making the following change:
> * Removed Riven Dispositions.
>   * All Rivens now use the same multiplier for their possible value ranges, the equivalent of 1.2 Disposition in the old system.
>   * For more information on the history behind this decision, please review our Dev Workshop.
> * Restored the ability to trade Riven Mods.

La página `Riven Mods` **ya refleja el cambio**: lo declara en el recuadro de cabecera ("`Riven Disposition` has been retired. All weapons no longer have varying Dispositions and have been normalized to ●●●●○ (1.20x), meaning all Rivens now share the same range of stat values") y lo usa como constante en la fórmula (§Fórmula del valor). Los rangos de §Rangos por clase están calculados con ese 1.2. No queda en la página contenido dependiente de una Disposición por arma, así que este documento no lleva marcas `⚠️`.

El parche de U44 también trae, por arma, una lista "Disposition Changes" (rifle, shotgun, secondary, melee, archgun) con la forma `antes->1.2`; está en `../sources/update-44.wikitext` y no se destila acá.

## A qué clases de arma aplica

Riven Mods son mods para armas primarias, secundarias, melee, archguns y armas robóticas. Cada Riven sirve a **una sola arma y sus variantes**; la clase que fija el generador de stats es una de las columnas de las tablas de abajo:

| Clase del Riven (sin desvelar) | Equipable en | Columna de coeficientes |
|---|---|---|
| Rifle | primarias que no son shotgun | Rifle |
| Shotgun | sólo shotguns | Shotgun |
| Pistol | secundarias | Pistol / Kitgun |
| Kitgun | primarias **o** secundarias (kitgun) | Pistol / Kitgun (la wiki anota que usa la tabla de stats secundaria incluso en kitguns primarios) |
| Melee | armas melee | Melee / Zaw |
| Zaw | armas melee | Melee / Zaw |
| Archgun | sólo archguns | Archgun |
| Robótica | cualquier arma robótica | la de su arma asociada (Deconstructor = Melee, Sweeper = Shotgun, …) |

- Variantes que comparten Riven: MK1, Prime, Vandal, Wraith, Dex, Prisma, Mara y Syndicate. Son armas **separadas** (no comparten) las Mutalist Cernos/Quanta frente a las normales, los Dual Sidearms frente a los Single Sidearms, y algunas melee como Dex Dakra/Dakra Prime o Nikana/Dragon Nikana.
- No se generan Rivens para armas exaltadas. El arma del Riven se fija al **desvelarlo**.
- Un Riven tiene entre dos y cuatro atributos: **dos o tres positivos y, como máximo, uno negativo**. Polaridad al azar entre Madurai, Naramon o Vazarin; requisito de Mastery Rank entre 8 y 16; rank máximo 8.
- Atributos "vintage" de companions (Zoom, Weapon Recoil, Ammo Maximum): no se obtienen por Cycling, sólo por comercio, y por tanto tampoco los stats spliced que se forman con ellos. En melee, el mismo tratamiento lo reciben Combo Duration, Critical Chance for Slide Attack, Finisher Damage, Heavy Attack Efficiency, Initial Combo y Chance to Gain Combo Count.

## Fórmula del valor de un atributo

Para atributos ordinarios de rifle, shotgun y pistol (la wiki la presenta como la forma matemática del cálculo, hecho en aritmética float de 32 bits paso a paso):

```
v = b × 10 × (r + 1) × D × L × W
W = 0.9 + 0.2·u
```

| Símbolo | Significado según la wiki |
|---|---|
| `v` | modificador del atributo antes de la conversión de display y el redondeo |
| `b` | coeficiente base del atributo para la clase del Riven (tablas de §Coeficientes) |
| `r` | rank del Riven, de 0 a 8; el factor 10 es una constante de escala fija |
| `D` | constante de Disposición = **`1.2`** (la misma para todo arma) |
| `L` | multiplicador de bonus/malus según cuántos stats positivos y negativos lleva (tabla siguiente) |
| `u` | valor de calidad normalizado del atributo, `0 ≤ u ≤ 1` |
| `W` | multiplicador de variación, de 0.9 a 1.1 (`u = 0.5` → `W = 1`) |

Antes del redondeo de display, los modificadores porcentuales usan `100·v`%, **salvo Ammo Efficiency y Chance to Gain Combo Count, que usan `−100·v`%**. El daño por facción usa `×(1 + v)`.

En la sección de atributos la wiki lo resume así: el valor real se elige al azar entre el 90% y el 110% del valor base, multiplicado por la constante de Disposición por defecto de 1.2x y luego por el bonus o malus ponderado de la tabla siguiente.

### Multiplicadores `L` (bonus y malus)

| Tipo de stats | Bonus (`L` de los positivos) | Malus / negativo / maldición |
|---|---|---|
| 2 bonus, 0 malus | 0.99 | — (0) |
| 2 bonus, 1 malus | 1.2375 | −0.495 |
| 3 bonus, 0 malus | 0.75 | — (0) |
| 3 bonus, 1 malus | 0.9375 | −0.75 |

### Coeficientes base `b` — 32 atributos ordinarios

Prefijo/núcleo y sufijo son las sílabas con que el nombre del Riven delata el atributo. Notas: ⁽1⁾ sólo valores positivos (nunca es un rasgo negativo) · ⁽2⁾ las armas sin más de 25% de un tipo de daño físico normalmente no pueden tirar ese atributo (p. ej. un Riven de Simulor nunca lleva ± Slash; hay excepciones caso por caso) · ⁽3⁾ sólo valores negativos (nunca es un rasgo positivo). La tabla de valores base de la página no marca Initial Combo con ⁽1⁾, pero la de coeficientes sí; se copia la de coeficientes.

| Efecto | Prefijo/núcleo | Sufijo | Rifle | Shotgun | Pistol / Kitgun | Archgun | Melee / Zaw |
|---|---|---|---|---|---|---|---|
| Additional Combo Count Chance ⁽1⁾ | Laci | Nus | — | — | — | — | 0.00653 |
| Chance to Gain Combo Count ⁽3⁾ | — | — | — | — | — | — | -0.01165 |
| Ammo Maximum | Ampi | Bin | 0.00555 | 0.01 | 0.01 | 0.0111 | — |
| Damage vs. Corpus | Manti | Tron | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Damage vs. Grineer | Argi | Con | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Damage vs. Infested | Pura | Ada | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Cold Damage ⁽1⁾ | Geli | Do | 0.01 | 0.01 | 0.01 | 0.0133 | 0.01 |
| Combo Duration | Tempi | Nem | — | — | — | — | 0.09 |
| Critical Chance / Critical Chance (x2 for Heavy Attacks) | Crita | Cron | 0.016666 | 0.01 | 0.016666 | 0.0111 | 0.02 |
| Critical Chance for Slide Attack | Pleci | Nent | — | — | — | — | 0.013334 |
| Critical Damage | Acri | Tis | 0.013333 | 0.01 | 0.01 | 0.0089 | 0.01 |
| Damage / Melee Damage ⁽1⁾ | Visi | Ata | 0.0183333 | 0.0183 | 0.0244 | 0.0111 | 0.0183 |
| Electricity Damage ⁽1⁾ | Vexi | Tio | 0.01 | 0.01 | 0.01 | 0.0133 | 0.01 |
| Heat Damage ⁽1⁾ | Igni | Pha | 0.01 | 0.01 | 0.01 | 0.0133 | 0.01 |
| Finisher Damage | Exi | Cta | — | — | — | — | 0.0133 |
| Fire Rate (x2 for Bows) / Attack Speed | Croni | Dra | 0.00667 | 0.01 | 0.0083 | 0.00667 | 0.0061 |
| Projectile Speed | Conci | Nak | 0.01 | 0.01 | 0.01 | — | — |
| Initial Combo ⁽1⁾ | Para | Um | — | — | — | — | 0.27224 |
| Impact Damage ⁽2⁾ | Magna | Ton | 0.013333 | 0.013333 | 0.013333 | 0.01 | 0.0133 |
| Magazine Capacity | Arma | Tin | 0.005555 | 0.005555 | 0.005555 | 0.0067 | — |
| Heavy Attack Efficiency | Forti | Us | — | — | — | — | 0.00816 |
| Multishot | Sati | Can | 0.01 | 0.0133 | 0.0133 | 0.0067 | — |
| Toxin Damage ⁽1⁾ | Toxi | Tox | 0.01 | 0.01 | 0.01 | 0.0133 | 0.01 |
| Punch Through ⁽1⁾ | Lexi | Nok | 0.03 | 0.03 | 0.03 | 0.03 | — |
| Puncture Damage ⁽2⁾ | Insi | Cak | 0.01333 | 0.01333 | 0.01333 | 0.01 | 0.0133 |
| Reload Speed | Feva | Tak | 0.005555 | 0.005555 | 0.005555 | 0.0111 | — |
| Range | Locti | Tor | — | — | — | — | 0.02158 |
| Slash Damage ⁽2⁾ | Sci | Sus | 0.013333 | 0.013333 | 0.013333 | 0.01 | 0.0133 |
| Status Chance | Hexa | Dex | 0.01 | 0.01 | 0.01 | 0.0067 | 0.01 |
| Status Duration | Deci | Des | 0.01111 | 0.01111 | 0.01111 | 0.01111 | 0.01111 |
| Weapon Recoil | Zeti | Mag | -0.01 | -0.01 | -0.01 | -0.01 | — |
| Zoom | Hera | Lis | 0.006666 | 0.004666 | 0.0089 | 0.006666 | — |

La wiki publica además una tabla de "valor base a rank 8" (`b × 10 × 9`, sin `D`, `L` ni `W`; p. ej. Ammo Maximum de rifle 49.95%, Critical Chance de rifle 149.99%, Initial Combo de melee 24.5); no se duplica porque se deriva de la tabla de arriba.

### Coeficientes base `b` — 18 atributos spliced

Los atributos spliced son **siempre positivos**. Nota: ⁽1⁾ Parry Angle: el bonus es un porcentaje aunque el juego no lo muestre como tal.


| Efecto | Prefijo/núcleo | Sufijo | Rifle | Shotgun | Pistol / Kitgun | Archgun | Melee / Zaw |
|---|---|---|---|---|---|---|---|
| Ammo Efficiency | Parci | Pia | -0.005 | -0.005 | -0.005 | -0.005 | — |
| Blast Damage | Fraga | Tus | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Corrosive Damage | Cori | Or | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Damage vs. Orokin | Effi | Tas | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Damage vs. Scaldra | Exsi | Llo | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Damage vs. Techrot | Muti | Gia | 0.005 | 0.005 | 0.005 | 0.005 | 0.005 |
| Gas Damage | Cali | Fel | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Heavy Attack Wind Up Speed | Veri | Lus | — | — | — | — | 0.0133 |
| Magnetic Damage | Magni | Bra | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Melee Damage On Heavy Attack | Robi | Ndo | — | — | — | — | 0.0133 |
| Parry Angle ⁽1⁾ | Defi | So | — | — | — | — | 0.009 |
| Radiation Damage | Radi | Lo | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Reload While Holstered | Auxi | Rro | 0.01 | 0.01 | 0.01 | — | — |
| Slam Attack Damage | Proci | Lam | — | — | — | — | 0.0133 |
| Status Damage | Plaga | Mna | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Viral Damage | Cari | Sco | 0.01 | 0.01 | 0.01 | 0.01 | 0.01 |
| Weakpoint Damage | Eni | Vo | 0.025 | 0.025 | 0.025 | 0.025 | — |
| Weakpoint Critical Chance | Exiti | Eus | 0.0275 | 0.0275 | 0.0275 | 0.0275 | — |

Las armas robóticas usan los coeficientes de su clase asociada. Nombres con que la wiki lista los spliced: *Ammo Efficiency*, *Blast / Corrosive / Gas / Magnetic / Radiation / Viral Damage*, *Damage vs. Orokin / Scaldra / Techrot*, *Heavy Attack Wind Up Speed*, *Melee Damage On Heavy Attack*, *Parry Angle*, *Reload While Holstered*, *Slam Attack Damage*, *Status Damage*, *Weakpoint Damage*, *Weakpoint Critical Chance*.

## Rangos por clase (a Disposición 1.2, rank 8)

Tabla de resumen de la página: el rango posible de cada atributo según el layout del Riven. Columnas: `+3 −1` y `+2 −1` = tres o dos positivos más un negativo; `+3 −0` y `+2 −0` = sin negativo; las dos de la derecha son el valor del atributo **cuando es el negativo**. Un `—` significa que no aplica (p. ej. elemental y Punch Through nunca son negativos). La wiki declara que están calculadas con la Disposición ●●●●○ (1.20x). Los valores son los de la página, tal cual (incluidos los redondeos dispares entre filas).

### Rifle

**Normal**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Maximum | 50.6% — 61.8% | 66.8% — 81.6% | 40.5% — 49.5% | 53.4% — 65.3% | -40.5% — -49.5% | -26.7% — -32.6% |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | x0.55 — x0.64 | x0.71 — x0.76 |
| Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Critical Chance | 151.9% — 185.6% | 200.5% — 245.0% | 121.5% — 148.5% | 160.4% — 196.0% | -121.5% — -148.5% | -80.2% — -98.0% |
| Critical Damage | 121.5% — 148.5% | 160.4% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.2% — -78.4% |
| Damage | 167.1% — 204.2% | 220.5% — 269.5% | 133.7% — 163.4% | 176.4% — 215.6% | -133.7% — -163.4% | -88.2% — -107.8% |
| Rate of Fire | 60.8% — 74.3% | 80.2% — 98.1% | 48.6% — 59.4% | 64.2% — 78.5% | -48.6% — -59.4% | -32.1% — -39.2% |
| Projectile Speed | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Physical Damage | 121.5% — 148.5% | 160.3% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.1% — -78.4% |
| Magazine Capacity | 50.6% — 61.9% | 66.82% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Multishot | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Punch Through | 2.7m — 3.3m | 3.6m — 4.4m | 2.2m — 2.7m | 2.9m — 3.5m | — | — |
| Reload Speed | 50.6% — 61.9% | 66.8% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Status Chance | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Status Duration | 101.2% — 123.7% | 133.6% — 163.3% | 81.0% — 99.0% | 106.9% — 130.7% | -81.0% — -99.0% | -53.5% — -65.3% |
| Recoil | -91.1% — -111.4% | -120.3% — -147.0% | -72.9% — -89.1% | -96.2% — -117.6% | +72.9% — +89.1% | +48.1% — +58.8% |
| Zoom | 60.7% — 74.2% | 80.2% — 98.0% | 48.6% — 59.4% | 64.1% — 78.4% | -48.6% — -59.4% | -32.1% — -39.2% |

**Spliced**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Efficiency | 45.6% — 55.7% | 60.1% — 73.5% | 36.5% — 44.6% | 48.1% — 58.8% | — | — |
| Combined Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | — | — |
| Reload While Holstered | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Status Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Weakpoint Damage | 227.8% — 278.4% | 300.7% — 367.5% | 182.3% — 222.8% | 240.6% — 294.0% | — | — |
| Weakpoint Critical Chance | 250.6% — 306.3% | 330.8% — 404.3% | 200.5% — 245.0% | 264.6% — 323.4% | — | — |

### Shotgun

**Normal**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Maximum | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | x0.55 — x0.64 | x0.71 — x0.76 |
| Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Critical Chance | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Critical Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Damage | 166.8% — 203.8% | 220.1% — 269.0% | 133.4% — 163.1% | 176.1% — 215.2% | -133.4% — -163.1% | -88.1% — -107.6% |
| Rate of Fire | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Projectile Speed | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Physical Damage | 121.5% — 148.5% | 160.3% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.1% — -78.4% |
| Magazine Capacity | 50.6% — 61.9% | 66.8% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Multishot | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | -97.0% — -118.5% | -64.0% — -78.2% |
| Punch Through | 2.7m — 3.3m | 3.6m — 4.4m | 2.2m — 2.7m | 2.9m — 3.5m | — | — |
| Reload Speed | 50.6% — 61.9% | 66.8% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Status Chance | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Status Duration | 101.2% — 123.7% | 133.6% — 163.3% | 81.0% — 99.0% | 106.9% — 130.7% | -81.0% — -99.0% | -53.5% — -65.3% |
| Recoil | -91.1% — -111.4% | -120.3% — -147.0% | -72.9% — -89.1% | -96.2% — -117.6% | +72.9% — +89.1% | +48.1% — +58.8% |
| Zoom | 42.5% — 52.0% | 56.1% — 68.6% | 34.0% — 41.6% | 44.9% — 54.9% | -34.0% — -41.6% | -22.5% — -27.4% |

**Spliced**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Efficiency | 45.6% — 55.7% | 60.1% — 73.5% | 36.5% — 44.6% | 48.1% — 58.8% | — | — |
| Combined Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | — | — |
| Reload While Holstered | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Status Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Weakpoint Damage | 227.8% — 278.4% | 300.7% — 367.5% | 182.3% — 222.8% | 240.6% — 294.0% | — | — |
| Weakpoint Critical Chance | 250.6% — 306.3% | 330.8% — 404.3% | 200.5% — 245.0% | 264.6% — 323.4% | — | — |

### Pistol

**Normal**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Maximum | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | x0.55 — x0.64 | x0.71 — x0.76 |
| Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Critical Chance | 151.9% — 185.6% | 200.5% — 245.0% | 121.5% — 148.5% | 160.4% — 196.0% | -121.5% — -148.5% | -80.2% — -98.0% |
| Critical Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Damage | 222.3% — 271.8% | 293.5% — 358.7% | 177.9% — 217.4% | 234.8% — 287.0% | -177.9% — -217.4% | -117.4% — -143.5% |
| Rate of Fire | 75.6% — 92.4% | 99.8% — 122.0% | 60.5% — 74.0% | 79.9% — 97.6% | -60.5% — -74.0% | -39.9% — -48.8% |
| Projectile Speed | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Physical Damage | 121.5% — 148.5% | 160.3% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.1% — -78.4% |
| Magazine Capacity | 50.6% — 61.9% | 66.8% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Multishot | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | -97.0% — -118.5% | -64.0% — -78.2% |
| Punch Through | 2.7m — 3.3m | 3.6m — 4.4m | 2.2m — 2.7m | 2.9m — 3.5m | — | — |
| Reload Speed | 50.6% — 61.9% | 66.8% — 81.7% | 40.5% — 49.5% | 53.5% — 65.3% | -40.5% — -49.5% | -26.7% — -32.7% |
| Status Chance | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Status Duration | 101.2% — 123.7% | 133.6% — 163.3% | 81.0% — 99.0% | 106.9% — 130.7% | -81.0% — -99.0% | -53.5% — -65.3% |
| Recoil | -91.1% — -111.4% | -120.3% — -147.0% | -72.9% — -89.1% | -96.2% — -117.6% | +72.9% — +89.1% | +48.1% — +58.8% |
| Zoom | 81.1% — 99.1% | 107.1% — 130.8% | 64.9% — 79.3% | 85.6% — 104.7% | -64.9% — -79.3% | -42.8% — -52.3% |

**Spliced**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Efficiency | 45.6% — 55.7% | 60.1% — 73.5% | 36.5% — 44.6% | 48.1% — 58.8% | — | — |
| Combined Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | — | — |
| Reload While Holstered | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Status Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Weakpoint Damage | 227.8% — 278.4% | 300.7% — 367.5% | 182.3% — 222.8% | 240.6% — 294.0% | — | — |
| Weakpoint Critical Chance | 250.6% — 306.3% | 330.8% — 404.3% | 200.5% — 245.0% | 264.6% — 323.4% | — | — |

### Archgun

**Normal**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Maximum | 101.2% — 123.6% | 133.5% — 163.2% | 80.9% — 98.9% | 106.8% — 130.6% | -80.9% — -98.9% | -53.4% — -65.3% |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | x0.55 — x0.64 | x0.71 — x0.76 |
| Elemental Damage | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.2% | 128.0% — 156.4% | — | — |
| Critical Chance | 101.2% — 123.6% | 133.5% — 163.2% | 80.9% — 98.9% | 106.8% — 130.6% | -80.9% — -98.9% | -53.4% — -65.3% |
| Critical Damage | 81.1% — 99.1% | 107.1% — 130.8% | 64.9% — 79.3% | 85.6% — 104.7% | -64.9% — -79.3% | -52.3% — -42.8% |
| Damage | 101.2% — 123.6% | 133.5% — 163.2% | 80.9% — 98.9% | 106.8% — 130.6% | -80.9% — -98.9% | -53.4% — -65.3% |
| Rate of Fire | 60.8% — 74.3% | 80.2% — 98.1% | 48.6% — 59.4% | 64.2% — 78.5% | -48.6% — -59.4% | -32.1% — -39.2% |
| Physical Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Magazine Capacity | 61.1% — 74.6% | 80.6% — 98.5% | 48.8% — 59.7% | 64.5% — 78.8% | -48.8% — -59.7% | -32.2% — -39.4% |
| Multishot | 61.1% — 74.6% | 80.6% — 98.5% | 48.8% — 59.7% | 64.5% — 78.8% | -48.8% — -59.7% | -32.2% — -39.4% |
| Punch Through | 2.7m — 3.3m | 3.6m — 4.4m | 2.2m — 2.7m | 2.9m — 3.5m | — | — |
| Recoil | -91.1% — -111.4% | -120.3% — -147.0% | -72.9% — -89.1% | -96.2% — -117.6% | +72.9% — +89.1% | +48.1% — +58.8% |
| Reload Speed | 101.2% — 123.6% | 133.5% — 163.2% | 80.9% — 98.9% | 106.8% — 130.6% | -80.9% — -98.9% | -53.4% — -65.3% |
| Status Chance | 61.1% — 74.6% | 80.6% — 98.5% | 48.8% — 59.7% | 64.5% — 78.8% | -48.8% — -59.7% | -32.2% — -39.4% |
| Status Duration | 101.2% — 123.7% | 133.6% — 163.3% | 81.0% — 99.0% | 106.9% — 130.7% | -81.0% — -99.0% | -53.5% — -65.3% |
| Zoom | 60.7% — 74.2% | 80.2% — 98.0% | 48.6% — 59.4% | 64.1% — 78.4% | -48.6% — -59.4% | -32.1% — -39.2% |

**Spliced**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Ammo Efficiency | 45.6% — 55.7% | 60.1% — 73.5% | 36.5% — 44.6% | 48.1% — 58.8% | — | — |
| Combined Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | — | — |
| Status Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Weakpoint Damage | 227.8% — 278.4% | 300.7% — 367.5% | 182.3% — 222.8% | 240.6% — 294.0% | — | — |
| Weakpoint Critical Chance | 250.6% — 306.3% | 330.8% — 404.3% | 200.5% — 245.0% | 264.6% — 323.4% | — | — |

### Melee

**Normal**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Additional Combo Count Chance | 59.5% — 72.7% | 78.6% — 96.0% | 47.6% — 58.2% | 62.8% — 76.8% | — | — |
| Chance to Gain Combo Count | — | — | — | — | -84.9% — -103.8% | -56.1% — -68.5% |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | x0.55 — x0.64 | x0.71 — x0.76 |
| Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Combo Duration | 8.2s — 10.0s | 10.8s — 13.2s | 6.6s — 8.0s | 8.7s — 10.6s | -6.6s — -8.0s | -4.3s — -5.3s |
| Critical Chance (x2 for Heavy Attacks) | 182.3% — 222.8% | 240.6% — 294.0% | 145.8% — 178.2% | 192.5% — 235.2% | -145.8% — -178.2% | -96.2% — -117.6% |
| Critical Chance for Slide Attack | 121.5% — 148.5% | 160.4% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.2% — -78.4% |
| Critical Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Melee Damage | 166.8% — 203.8% | 220.1% — 269.0% | 133.4% — 163.1% | 176.1% — 215.2% | — | — |
| Finisher Damage | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | -97.0% — -118.5% | -64.0% — -78.2% |
| Attack Speed | 55.6% — 67.9% | 73.4% — 89.7% | 44.5% — 54.4% | 58.7% — 71.7% | -44.5% — -54.4% | -29.4% — -35.9% |
| Initial Combo | 24.8 — 30.3 | 32.7 — 40.0 | 19.9 — 24.3 | 26.2 — 32.0 | -19.9 — -24.3 | -13.1 — -16.0 |
| Physical Damage | 121.5% — 148.5% | 160.4% — 196.0% | 97.2% — 118.8% | 128.3% — 156.8% | -97.2% — -118.8% | -64.2% — -78.4% |
| Heavy Attack Efficiency | 74.4% — 90.9% | 98.2% — 120.0% | 59.5% — 72.7% | 78.5% — 96.0% | -59.5% — -72.7% | -39.3% — -48.0% |
| Range | 2.0m — 2.4m | 2.6m — 3.2m | 1.6m — 1.9m | 2.1m — 2.5m | -1.6m — -1.9m | -1.0m — -1.3m |
| Status Chance | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | -72.9% — -89.1% | -48.1% — -58.8% |
| Status Duration | 101.2% — 123.7% | 133.6% — 163.3% | 81.0% — 99.0% | 106.9% — 130.7% | -81.0% — -99.0% | -53.5% — -65.3% |

**Spliced**

| Atributo | +3 −1 (positivo) | +2 −1 (positivo) | +3 −0 (positivo) | +2 −0 (positivo) | +3 −1 (negativo) | +2 −1 (negativo) |
|---|---|---|---|---|---|---|
| Combined Elemental Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |
| Faction Damage | x1.46 — x1.56 | x1.60 — x1.74 | x1.36 — x1.45 | x1.48 — x1.59 | — | — |
| Heavy Attack Wind Up Speed | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | — | — |
| Melee Damage on Heavy Attack | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | — | — |
| Parry Angle | 82.0% — 100.2% | 108.3% — 132.3% | 65.6% — 80.2% | 86.6% — 105.6% | — | — |
| Slam Attack Damage | 121.2% — 148.1% | 160.0% — 195.5% | 97.0% — 118.5% | 128.0% — 156.4% | — | — |
| Status Damage | 91.1% — 111.4% | 120.3% — 147.0% | 72.9% — 89.1% | 96.2% — 117.6% | — | — |

> Notas del raw: la tabla de Archgun trae `Critical Damage` negativo `+2 −1` con los extremos invertidos (`-52.3% — -42.8%`), y Magazine Capacity de rifle `+2 −1` con dos decimales (`66.82%`). Son figuras de la página.

## Cycling (reroll)

Cycling gasta Kuva, rerrolea el número de atributos y sus valores, y **no cambia** el arma designada, el rank del mod, la polaridad ni el MR requerido. Tras ciclar se ven la versión vieja y la nueva y se elige cuál conservar. El costo parte en 900 Kuva y sube hasta un tope de 3 500:

| Ciclo | Costo | Costo acumulado | Siphon Runs aprox. | Runs acumuladas |
|---|---|---|---|---|
| 1 | 900 | 900 | 1.4 | 1.4 |
| 2 | 1 000 | 1 900 | 1.6 | 3.0 |
| 3 | 1 200 | 3 100 | 1.9 | 5.0 |
| 4 | 1 400 | 4 500 | 2.2 | 7.2 |
| 5 | 1 700 | 6 200 | 2.7 | 9.9 |
| 6 | 2 000 | 8 200 | 3.2 | 13.1 |
| 7 | 2 350 | 10 550 | 3.8 | 16.9 |
| 8 | 2 750 | 13 300 | 4.4 | 21.3 |
| 9 | 3 150 | 16 450 | 5.1 | 26.4 |
| 10+ | 3 500 | 19 950 | 5.8 | 32.2 |

Los primeros 9 ciclos suman 16 450 Kuva; otros 9 ciclos del mismo Riven cuestan 31 500 más.

## Trait Locking

Los rasgos se pueden **bloquear** al ciclar para que no se pierdan en los ciclos siguientes; con un rasgo bloqueado **el costo de Kuva se duplica**. Sólo se activa dentro del menú *Cycle Riven* y vale únicamente para esa instancia: hay que volver a bloquear cada vez que se abre el menú. Un Riven con un rasgo bloqueado además **congela la cantidad y el layout de rasgos**: uno con dos positivos y un negativo tendrá siempre dos positivos y un negativo hasta quitar el bloqueo.

Los rasgos spliced también quedan bloqueados al formarse, pero **no suben el costo** ni impiden bloquear manualmente otro rasgo.

| Ciclo | Costo normal | Costo con rasgo bloqueado | Acumulado con bloqueo |
|---|---|---|---|
| 1 | 900 | 1 800 | 1 800 |
| 2 | 1 000 | 2 000 | 3 800 |
| 3 | 1 200 | 2 400 | 6 200 |
| 4 | 1 400 | 2 800 | 9 000 |
| 5 | 1 700 | 3 400 | 12 400 |
| 6 | 2 000 | 4 000 | 16 400 |
| 7 | 2 350 | 4 700 | 21 100 |
| 8 | 2 750 | 5 500 | 26 600 |
| 9 | 3 150 | 6 300 | 32 900 |
| 10+ | 3 500 | 7 000 | 39 900 |

## Splicing

Introducido con el recurso *Riven Splicer* (Update 44.1, "Riven Expansion: Riven Splicing"). Se accede desde la opción *Riven Splicing* de la sección Riven del menú de Mods, que lista los Rivens con combinaciones válidas.

**Obtención del recurso:** recompensa de la misión *The Icebind* (iniciada con Cephalon Melica en Yuvan Peak); cada misión completada garantiza un Riven Splicer, con un límite de **3 por semana**. (Fuente: `riven-splicer.wikitext`.)

### Reglas

- Los dos rasgos usados se **consumen**; pueden reaparecer en el mismo Riven en ciclos posteriores.
- Se agrega un **rasgo aleatorio** para mantener la cantidad de rasgos; si uno de los consumidos era negativo, el aleatorio también es negativo (con dos positivos consumidos, es positivo). El spliced es **siempre positivo**.
- El layout de positivos y negativos queda bloqueado: ya no cambia con ciclos posteriores, hasta quitar el spliced.
- Un Riven puede tener varias combinaciones válidas pero **sólo un spliced** a la vez. Con varias disponibles aparece la opción *Change Selected Trait*; hay *Show All Possible Splices*.
- El spliced está bloqueado pero **no cuenta como rasgo bloqueado**: no duplica el costo de Kuva y permite bloquear otro rasgo. Es la única manera de **bloquear dos rasgos** en un mismo Riven. El bloqueo del spliced se puede quitar para ciclarlo fuera; si se quita sin querer, salir y reentrar al menú lo vuelve a bloquear.
- **El spliced hereda el mayor valor aleatorio entre los rasgos consumidos**, en vez de generar uno nuevo; vale incluso si el "mayor" es el negativo (el mayor negativo). Las herramientas de la comunidad suelen invertir los extremos de los negativos; al splicear se usa el valor aleatorio real del negativo.
- Ejemplo de la wiki: un Riven con Heat, Cold y Toxin ofrece tres spliced: Blast, Gas o Viral. Y uno con 3 positivos y 0 negativos que eligió +Viral conserva +Viral y 2 positivos más, sin negativos, por más que se cicle.

### Recetas (matriz por clase)

Cada fila es una receta: Rasgo 1 + Rasgo 2 → rasgo spliced. Clases: Rifle · Shotgun · Pistol · Archgun · Melee (✅ = disponible, ❌ = no). Son 22 recetas para 18 rasgos spliced (cuatro rasgos —Ammo Efficiency, Reload While Holstered, Weakpoint Critical Chance, Weakpoint Damage— tienen dos recetas).

| Rasgo 1 | Rasgo 2 | Spliced | Rifle | Shotgun | Pistol | Archgun | Melee |
|---|---|---|---|---|---|---|---|
| Magazine Capacity | Reload Speed | Ammo Efficiency | ✅ | ✅ | ✅ | ✅ | ❌ |
| Weapon Recoil | Ammo Maximum | Ammo Efficiency | ✅ | ✅ | ✅ | ✅ | ❌ |
| Heat Damage | Cold Damage | Blast Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Toxin Damage | Electricity Damage | Corrosive Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Damage vs. Grineer | Damage vs. Corpus | Damage vs. Orokin | ✅ | ✅ | ✅ | ✅ | ✅ |
| Damage vs. Infested | Damage vs. Grineer | Damage vs. Scaldra | ✅ | ✅ | ✅ | ✅ | ✅ |
| Damage vs. Corpus | Damage vs. Infested | Damage vs. Techrot | ✅ | ✅ | ✅ | ✅ | ✅ |
| Toxin Damage | Heat Damage | Gas Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Heavy Attack Efficiency | Combo Duration | Heavy Attack Wind Up Speed | ❌ | ❌ | ❌ | ❌ | ✅ |
| Electricity Damage | Cold Damage | Magnetic Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Heavy Attack Efficiency | Additional Combo Count Chance | Melee Damage On Heavy Attack | ❌ | ❌ | ❌ | ❌ | ✅ |
| Attack Speed | Range | Parry Angle | ❌ | ❌ | ❌ | ❌ | ✅ |
| Heat Damage | Electricity Damage | Radiation Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ammo Maximum | Reload Speed | Reload While Holstered | ✅ | ✅ | ✅ | ❌ | ❌ |
| Ammo Maximum | Magazine Capacity | Reload While Holstered | ✅ | ✅ | ✅ | ❌ | ❌ |
| Melee Damage | Attack Speed | Slam Attack Damage | ❌ | ❌ | ❌ | ❌ | ✅ |
| Damage / Melee Damage | Status Chance | Status Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Toxin Damage | Cold Damage | Viral Damage | ✅ | ✅ | ✅ | ✅ | ✅ |
| Critical Chance | Zoom | Weakpoint Critical Chance | ✅ | ✅ | ✅ | ✅ | ❌ |
| Critical Chance | Multishot | Weakpoint Critical Chance | ✅ | ✅ | ✅ | ✅ | ❌ |
| Damage | Zoom | Weakpoint Damage | ✅ | ✅ | ✅ | ✅ | ❌ |
| Damage | Multishot | Weakpoint Damage | ✅ | ✅ | ✅ | ✅ | ❌ |

### Recetas por tipo de arma (misma información, agrupada)

**Todos los Rivens**

| Rasgo 1 | Rasgo 2 | Spliced |
|---|---|---|
| Toxin | Heat | Gas Damage |
| Toxin | Electricity | Corrosive Damage |
| Toxin | Cold | Viral Damage |
| Heat | Electricity | Radiation Damage |
| Heat | Cold | Blast Damage |
| Electricity | Cold | Magnetic Damage |
| Damage vs. Corpus | Damage vs. Grineer | Damage vs. Orokin |
| Damage vs. Corpus | Damage vs. Infested | Damage vs. Techrot |
| Damage vs. Infested | Damage vs. Grineer | Damage vs. Scaldra |
| Damage / Melee Damage | Status Chance | Status Damage |

**Armas a distancia** (Rifle, Shotgun, Pistol, Archgun, Kitgun, y Rivens de companion seleccionados)

| Rasgo 1 | Rasgo 2 | Spliced |
|---|---|---|
| Damage | Zoom | Weakpoint Damage |
| Damage | Multishot | Weakpoint Damage |
| Critical Chance | Zoom | Weakpoint Critical Chance |
| Critical Chance | Multishot | Weakpoint Critical Chance |
| Ammo Maximum | Reload Speed | Magazine Reload While Holstered |
| Ammo Maximum | Magazine Capacity | Magazine Reload While Holstered |
| Magazine Capacity | Reload Speed | Ammo Efficiency |
| Weapon Recoil | Ammo Maximum | Ammo Efficiency |

**Armas melee** (Melee, Zaw, y Rivens de companion seleccionados)

| Rasgo 1 | Rasgo 2 | Spliced |
|---|---|---|
| Heavy Attack Efficiency | Additional Combo Count | Heavy Attack Damage |
| Heavy Attack Efficiency | Combo Duration | Heavy Attack Windup Speed |
| Attack Speed | Range | Parry Angle |
| Damage | Attack Speed | Slam Damage |

Observaciones del raw (dos presentaciones de la misma información, sin resolver):

- La matriz marca **Reload While Holstered** como ❌ para Archgun, y la tabla de coeficientes también deja esa celda en `—`; en cambio la lista de la página `Riven Splicer` y la pestaña "Ranged Weapon Traits" agrupan Archgun con el resto de armas a distancia para esa misma receta.
- El mismo spliced aparece con nombres distintos según la presentación: *Melee Damage On Heavy Attack* (matriz y coeficientes) frente a *Heavy Attack Damage* (por tipo de arma y página del Splicer); *Reload While Holstered* frente a *Magazine Reload While Holstered*; *Slam Attack Damage* frente a *Slam Damage*; *Heavy Attack Wind Up Speed* frente a *Heavy Attack Windup Speed*.
- La matriz y la página `Riven Splicer` listan *Status Damage* bajo armas a distancia y bajo melee; las pestañas de `Riven Mods` lo listan sólo en "General Traits" (todos los Rivens).

## Otros datos de la página

- Combinaciones posibles de stats en un Riven de rifle/shotgun/pistol (24 efectos positivos posibles, uno negativo opcional; elemental y Punch Through nunca negativos): **5 083** con dos positivos y uno o cero negativos; **35 673** con tres positivos y uno o cero negativos; total **40 756**.
- Nombre del Riven: sale de un pool de 31 opciones, con forma `Prefijo-NúcleoSufijo` o `NúcleoSufijo`. Prefijo y núcleo son los stats con mayor y segundo mayor modificador aleatorio; el sufijo es siempre el de menor modificador.
- Orden de aplicación elemental: si un Riven lleva varios elementales se aplican **de abajo hacia arriba**. Un mod elemental instalado antes del Riven interactúa con el **último** elemento listado; uno instalado después sólo interactúa si el Riven trae 1 o 3 elementos, y se combina con el **primero** (lo mismo vale para el Valence de un arma Adversary).
- Endo al disolver: `(100 × (MR del Riven − 8)) + ⌊22.5 × 2^(rank del mod)⌋ + (200 × rerolls) − 7`.
- Slots de inventario: 15 al inicio; 1 slot por 20 platino en el Market (máximo 165 comprables); MR 30 otorga 30 más; total 210.
- Comercio de Rivens: desde 23.8.2 exige Mastery Rank 8 o más. El parche 44.1.3 (arriba) restauró la posibilidad de comerciarlos.
- Costo de upgrade y tasa de comercio en créditos: equivalentes a los mods Rare (la ficha de la página declara `tax` de 8 000).
- Estados: genérico (no ocupa slot) → *Veiled* (ocupa slot, no da bonus ni cuenta para capacidad, muestra desafío) → *Unveiled* (revela stats, polaridad y espacio; ya se puede rankear y exige MR).
