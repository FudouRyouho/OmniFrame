# Enemy Body Parts

> Estado: activo
> Rol: ley de daño — multiplicadores por parte del cuerpo del enemigo, y la distinción entre "headshot" y "weak spot"
> Fuente de verdad de: las tres banderas de una parte del cuerpo (weak point · headshot · critical headshot), el multiplicador base, cómo componen los bonus de weak point y de headshot, el cálculo sobre una marca de Sonar, qué armas quedan fuera, qué distingue un headshot de un weak point
> No usar para: el catálogo por unidad (está en el raw, ~220 filas) · las listas completas de mods, arcanos y armas por categoría de bonus (galerías del raw)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Enemy_Body_Parts
> Fuente actualizada: 2026-08-09
> Raw: enemy-body-parts.wikitext

> ℹ️ Esta página **absorbió tres términos**: `Headshot`, `Weak Point` y `Weak Spot` son hoy
> redirects a `Enemy Body Parts`. La consolidación es **de páginas de la wiki, no de mecánica** —
> ver [Headshot no es sinónimo de weak point](#headshot-no-es-sinónimo-de-weak-point).

> ⚠️ La sección de multiplicadores por unidad lleva `{{UpdateMe}}`: faltan **Perita y Duviri**.

## Qué es

Ciertas partes del cuerpo aplican un **multiplicador al daño entrante**. Son específicas de cada tipo
de enemigo y se aplican a **todo el daño, sin importar el tipo elemental**.

Golpear una de estas partes además **saltea completamente el Shield Gating** del enemigo
(ver [shield.md](shield.md)).

## Las tres banderas de una parte del cuerpo

Un conjunto interno de banderas por hitbox decide cómo trata el juego el daño que recibe, qué bonus
aplican y qué efectos se disparan. Hay banderas de **weak point** y de **headshot** —distintas pero
casi superpuestas— y una tercera, más estrecha, para el **critical headshot**. Cada parte tiene además
su propio multiplicador: las marcadas weak point y/o headshot lo tienen **por encima de 1**, y el resto
del cuerpo **1 o menos** (con excepciones: la Leaping Thrasher tiene un cráneo en el lomo que recibe
3x pero es estrictamente bodyshot).

### Weak point

Incluye cabezas orgánicas y robóticas, pero también muchas partes que no lo son —los parlantes de la
Techrot Skuzzi, la espalda del Voidrig, la bolsa de pegamento de la Scyto Raknoid— **y los nodos que
resalta Sonar** (Banshee). Al golpear un weak point:

- se aplica el **multiplicador de weak point**. Típico de las cabezas Grineer, Corpus, Infested,
  Sentient, Anarchs, Narmer y variantes Corrupted: **3.0x**; en The Murmur y Techrot, cerca de **1.5x**.
- los bonus de **Weak Point Damage** (Primary Acuity, Seek…) se **suman** al multiplicador. **Si el
  weak point además es una cabeza, esos bonus aplican a ×1.5.**
- los bonus de **Weak Point Critical Chance** se suman al disparo, aditivos con Point Strike y similares.
- se activan los efectos *"on Weak Point hit / kill"*.
- las armas **Incarnon a distancia generan carga**.

```text
Weak point en cabeza:   M + 1.5 × (bonus de Weak Point Damage)
Weak point sin cabeza:  M + (bonus de Weak Point Damage)
```

Ejemplos textuales de la wiki — Seek (+75%) y Primary Acuity máximo (+350%):

```text
Cabeza, 3x:       3 + 1.5 × (3.5 + 0.75) = 9.375x
Weak point 1x:    1 + 3.5 + 0.75         = 5.25x
```

### Headshot

Casi todo weak point **también** cuenta como headshot, con pocas excepciones: los brazos de The
Severed Warden, el globo de la Scaldra Harbinger y la mochila de la Amalgam Heqet son weak points pero
no headshots. Con la **Update 44** las unidades Isolator Bursa y las MOA (salvo las variantes Anti,
Disc y Fusion) cambiaron los hitboxes de su parte trasera a **weak points que no son headshot**, y el
weak point de la Lumbering Fragment pasó a ser no-headshot. **Los nodos que marca Sonar conservan su
designación original de cuerpo o cabeza.** Al golpear una cabeza, además:

- se aplican los bonus de **Headshot Multiplier** (Primary/Secondary Deadhead, Prowl, el zoom de los
  snipers…) **multiplicando** el daño del disparo;
- se activan los efectos *"on headshot / headshot kill"*.

Ejemplo textual: el de arriba, con Primary Deadhead (+30%) y Prowl (+40%):
`(3 + 1.5 × (3.5 + 0.75)) × (1 + 0.3 + 0.4) = 15.9375x`.

**Bodyshot:** no hay bonus positivos, aunque Meticulous Aim aplica una penalidad. **Non-body hits:**
hitboxes que no son ni cuerpo ni cabeza (el escudo de la Symbilyst, los bidones de la Aerolyst,
los crecimientos del H-09 Efervon Tank): no admiten status, no tienen armadura ni resistencias, y
suelen destruirse aparte —pero **el crítico sí aplica**, así que no son *object health*—. Los
crecimientos del H-09 activan efectos "on weak point hit" y cargan Incarnon, pero **Acuity no los
aumenta**.

### Critical headshot

La bandera de *headcrit* activa el bonus de [critical headshot](critical-hits.md) y se aplica de forma
**más estrecha y literal** que la de headshot: muchos enemigos no se pueden headcritear. Es confiable
en las cabezas de Grineer (y sus variantes Corrupted/Narmer/Anarchs), Dax Anarchs, Scaldra y la
mayoría de Infested y Sentient; **excluye** las cabezas de todos los humanoides y unidades terrestres
Corpus, la mayoría de The Murmur y buena parte de Techrot. Aplica un **2x** al multiplicador crítico
base del arma; hay enemigos con otro valor (maw y belly del Juggernaut: 4x; cabeza de la Ropalolyst:
0.2x).

**Critical Promotion:** ciertos weak points (los bidones del brazo de la Rogue Culverin, las mochilas
Scaldra) suben el **tier crítico** del golpe entrante: un no-crit pasa a crit de tier 1, un tier 1 a
tier 2, y así.

## Headshot no es sinónimo de weak point

Esta es la distinción que la consolidación de páginas puede ocultar. La wiki la declara explícita:

> *"Effects that specify headshots do not apply against non-headshot weak points."*

O sea: **la cabeza es un weak point, pero no todo weak point es cabeza**. Un efecto redactado como
"headshot" es estrictamente **más restrictivo** que uno redactado como "weak point".

Que ambas semánticas siguen vivas se ve en armas que usan una u otra, con textos deliberadamente
distintos:

| Arma | Efecto | Alcance |
|---|---|---|
| Athodai (y Prime) | **Weak point** kills → buff Overdrive 8 s | cualquier weak point |
| Cernos Prime | +50% de daño en **headshot**, multiplicativo con los demás Headshot Multiplier | sólo la cabeza |
| Knell (y Prime) | **Headshot** → Death Knell | sólo la cabeza |

**Update 44 — Weak Point Standardization.** DE está convirtiendo todos los disparadores *"On
Headshot"* a *"On Weakpoint"*, empezando por los más populares: **Longbow Sharpshot, Argon Scope,
Hydraulic Crosshairs, Galvanized Crosshairs, Galvanized Scope, Primary Deadhead, Secondary Deadhead,
Arcane Precision, Arcane Pistoleer, Sharpshooter** y los Thurible, Covenant y el augment Lasting
Covenant de Harrow. La *Detect Vulnerability* de Helios también pasó a aplicar weak points en vez de
weak spots, para coincidir con el Sonar rehecho. La conversión sigue en curso: la lista de efectos
que la propia página aún redacta como *headshot* es la de §Efectos activados, y varias de sus
entradas son justamente las ya convertidas.

> La versión 39 anota *"Fixed instances of 'Weak Points' being written as 'weakpoints'"*, ortográfico.
> Lo que el parche 44 sí es: un cambio de **semántica** del disparador de esos efectos.

### Cuánto pesa la distinción en la práctica

De las ~220 unidades tabuladas (conteo propio sobre el raw), la columna **Weak Point** trae `Head` en
~143. El resto son partes que no son cabeza —Fanny Pack, Backpack, Face, Back, Energy Coil, Jetpack,
Archon Shard, Mouth…— y ~40 unidades no tienen weak point. En la abrumadora mayoría de los casos weak
point **es** la cabeza; la distinción importa en el margen, y las marcas de **†** (no headshot) y
**\*** (sin critical headshot) del raw la llevan fila por fila.

## El multiplicador base

**3x** desde la versión 32, que lo subió desde 2x. Casi todos los Corpus humanoides y aéreos, todos
los Grineer humanoides y casi todos los Infested lo tienen.

No es universal: hay unidades con **Head (1x)** (Machinist, Amalgam Machinist y otros Amalgam), donde apuntar a la
cabeza no rinde más que al cuerpo —la captura anterior listaba además un Head (0.5x) que el raw
actual ya no trae—; Drahk y Hyekka tienen 1.875x, y The Murmur y Techrot rondan 1.5x.

## Cómo componen los bonus

Dos familias, que **no se tratan igual**:

| Familia | Cómo entra |
|---|---|
| **Weak Point Damage** (Acuity, Seek, Worthy Comradery, Cascadia Accuracy, Riven) | **suma** al multiplicador de la parte; en cabezas, a ×1.5 |
| **Headshot Multiplier** (Deadhead, Target Acquired, Prowl, zoom) | **multiplica**: `M_parte × (1 + Σ bonus)` |

> *"Most Headshot bonuses stack their effects additively."* — entre sí.

Ejemplo textual: Daikyu con Primary Deadhead (+30%) y Amalgam Daikyu Target Acquired (+75%) contra un
enemigo de 3x: `3 × (1 + 0.30 + 0.75) = 6.15x`. La wiki dice *"most"*, no *"all"*, y no enumera cuáles
serían la excepción.

Los efectos de weak point damage y de headshot multiplier son **distintos de, y multiplicativos con**:
el multiplicador de **Sonar**, el multiplicador de **Sniper Combo** y el +50% único de **Cernos Prime**.

### Sobre un weak point marcado por Sonar

El daño depende de si el nodo marcado cae en cuerpo o en cabeza:

```text
Bodyshot weak point:  Base × (M_cuerpo + bonus de Weak Point) × mult. de Sonar
Headshot weak point:  Base × (M_cabeza + 1.5 × bonus de Weak Point) × mult. de Sonar
```

Ejemplo textual: pistola de 40 con Pistol Acuity (+350%) y Seek (+75%) sobre un weak point de cuerpo
1x: `40 × (1.0 + 3.5 + 0.75) × 5.0 = 1,050`; sobre uno de cabeza 3x:
`40 × (3.0 + 1.5 × (3.5 + 0.75)) × 5.0 = 1,875`.

## Qué queda fuera

### Armas siempre a 1x

Un grupo de armas **nunca** obtiene daño extra por headshot: siempre 1x. **No** las afecta el stat
Weak Point Damage (tipo *acuity*); **sí** el multiplicador único de Deadhead.

Arca Plasmor (y Tenet) · Alternox primary (y Prime) · Argo & Vel heavy glaive · Athodai alt-fire ·
Catchmoon (primaria y secundaria) · Corufell shots · Cyanex primary · Dread Incarnon Genesis ·
Fulmin semi-auto · Ignis (y Wraith) · Lex Incarnon Genesis · Lizzie primary y waves · Nataruk
charged/perfect · Nepheri fireballs · Paris Incarnon Genesis · Steflos · Stropha shots · Tenet
Agendus energy disks · **procs de Electricity y Gas** · Resupply · Silken Stride · Demonium Rune
(Uriel) · Sangodae (Narin) · Gastroparesis.

### Daño radial

Desde la versión 32, la parte **radial** de toda arma de área tiene multiplicador 1x y **tampoco
dispara condiciones de headshot**. La justificación que DE dejó escrita apuntaba al Ignis Wraith:
*"es difícil imaginar una manta de elementos lo bastante precisa como para apuntar a puntos débiles"*.

Esto **no** aplica al proyectil en sí: las flechas de la Kuva Bramma o los disparos de precisión de
la Kuva Chakkhurr sí pueden dar headshot.

## Fuentes de bonus

El raw las lista por categoría, en tres bloques.

**Weak Point Damage / Critical Chance:** mods Primary Acuity, Pistol Acuity, Worthy Comradery · el
arcano Cascadia Accuracy · Riven Splicer (rasgo spliced posible de **225%** de Weak Point Damage o
**247.5%** de Weak Point Critical Chance, valor base) · Cyte-09 (pasiva y Seek).

**Headshot Multiplier:** Target Acquired (+60%) · Amalgam Daikyu Target Acquired (+75%) · Meticulous
Aim (+105% a cabeza, −45% a cuerpo) · Primary y Secondary Deadhead (+30%) · Prowl (Ivara) · Focus
Temporal Shot (sólo daño de Amp) · armas: Epitaph (y Prime) +20% con Sevagoth, Kuva Chakkhurr +50%,
Laetum +50% (EVO IV Perk 1), Latron Incarnon +100% (EVO IV Perk 2), Phenmor +50% por 8 s con dos
headshots en 2 s (EVO V Perk 3), Synapse (y Coda) +20%. Los **francotiradores escalan con el zoom**:
Snipetron +30% a 2.5x y +50% a 6.0x · Sporothrix +50% a 2.7x · Vectis +30% a 3.0x y +50% a 4.5x ·
Vectis Prime +40% a 3.5x y +60% a 6.0x · Vulkar +35% a 2.5x, +55% a 4.0x y +70% a 8.0x.

**Efectos activados por headshot o weak point** (no escalan el daño; disparan otra cosa):

- *Armas:* Athodai (Overdrive: +100% fire rate e ammo infinito 8 s, con weak point kills) · Dual
  Toxocyst (Frenzy +150% fire rate 3 s) · Hystrix con Khora (8% de recarga instantánea) · Knell (Death
  Knell: +0.5x crit multiplier y +20% status chance por stack, hasta 3) · Laetum (carga Incarnon;
  +30% reload x3; +40% Ammo Efficiency) · Nagantaka (+50% reload en kill) · Pandero y Tenora con Octavia ·
  Perigale (Gale Force) · Phenmor (carga Incarnon; 20% de recarga instantánea) · Tenet Spirex
  (Bullseye Reload).
- *Mods:* Argon Scope, Galvanized Scope, Hydraulic Crosshairs, Galvanized Crosshairs, Laser Sight,
  Sharpshooter, Aerial Bond, Tenacious Bond; augments de arma: Pain Points, Biotic Rounds, Brain
  Storm, Critical Precision, Leaded Gas, Skull Shots, Eximus Advantage.
- *Arcanos:* Consequence, Pistoleer, Precision, Rage, Victory, Longbow Sharpshot, Pax Bolt, Pax
  Seeker, Primary Crux, Primary/Secondary Deadhead, Virtuos Shadow, Virtuos Ghost.
- *Habilidades:* Harrow (Thurible, Covenant), Ivara (Concentrated Arrow), Voruna (Lycath's Hunt).

Las armas Incarnon usan los headshots para **cargar el medidor de transmutación**.

## Detección de weak points

Efectos que los resaltan visualmente: **Seek** de Cyte-09 (algunos; la propia wiki remite a sus
bugs), el alt-fire de **Zenith** y **Scourge**, la mira de **Vesper 77** —los tres sólo para
cabezas— y la **AX-52**, que detecta weak points tras disparar, porque su pasiva da más de 100% de
crit chance final al apuntar con zoom a un weak point y los números pasan de blancos y amarillos a
amarillos y naranjas.

## Fuentes

- https://wiki.warframe.com/w/Enemy_Body_Parts
- Redirects a esa misma página: `Headshot`, `Weak_Point`, `Weak_Spot`
- [`critical-hits.md`](critical-hits.md)
