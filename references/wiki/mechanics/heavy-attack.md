# Heavy Attack

> Estado: activo
> Rol: el ataque pesado del melee — su multiplicador fijo por clase de arma, el wind-up, el heavy slam y Tennokai
> Fuente de verdad de: la tabla de **multiplicador fijo × clase**, que se compone multiplicativamente con el combo · el **wind-up por clase** y que la attack speed **no** lo reduce · que el wind-up **no tiene cap** · que el heavy slam no tiene wind-up y aplica `Lifted`
> No usar para: el contador de combo, su duración y Heavy Attack Efficiency — ver [`melee-combo.md`](melee-combo.md)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Melee
> Fuente actualizada: 2026-08-11
> Raw: melee.wikitext

## Qué es

Tocar **MMB** con un melee equipado ejecuta un **Heavy Attack**, un ataque especial que hace
muchísimo más daño; en el aire, un **Heavy Slam**. Consume el contador de [Melee Combo](melee-combo.md)
al ejecutarse, a cambio de un multiplicador único **igual al escalón de combo actual**: un heavy a 4x
de combo hace 4 veces el daño del mismo ataque sin combo.

- **Se pueden ejecutar sin contador de combo.**
- El disparador de las armas melee **Incarnon** es un heavy por encima de cierto umbral de combo. Las
  armas con efectos únicos (Synoid Heliocor, Sancti Magistar, Syam) suelen colgarlos del heavy.
- Casi todas las armas **exaltadas** pueden hacer heavy (salvo Diwata; Exalted Blade tira dos ondas y
  Ironbride un proyectil explosivo); las **pseudo-exaltadas** no pueden.
- En las **Glaive**, el input de heavy no inicia una animación: se activa con el arma en vuelo, y
  produce una explosión que hace daño de heavy y devuelve el arma a la mano.
- Cada clase tiene **dos** heavy attacks —primero y segundo, en secuencia—. El segundo **también** sale
  al tocar MMB deslizándose.

## El multiplicador es fijo por clase de arma

No es una propiedad del arma sino **de su clase**, y se compone **multiplicativamente** con el
combo:

```text
Daño del heavy = [Daño base × (1 + mods de daño) × (1 + mods elementales)]
                 × Multiplicador de clase × Multiplicador de combo
```

Ejemplos textuales de la wiki: Fragor (200 de base, Hammer) → 6x = **1,200**; Obex (120 base,
Sparring) → 12x = **1,440**; Nikana (142 base) → 5x = **710** más un proc de Slash garantizado que hace
**1,491** de Bleed; Paracesis (222, Heavy Blade) con Pressure Point y Fever Strike a 7x de combo:
`[222 × (1 + 1.2) × (1 + 0.9)] × 6 × 7 = 38,974.32`.

El **Bleed de un heavy** se reparte en 6 ticks del **35%** del golpe inicial, saltea armadura y lo
suben los mods de daño y de facción, pero no los de daño elemental ni físico:

```text
Bleed total = [Base × (1 + mods de daño) × (1 + facción)] × Mult. de clase × Mult. de combo
              × (1 + facción) × 0.35 × 6
```

Ejemplo de la wiki: Reaper Prime (200, Scythe) con Pressure Point y Smite Grineer, a 5x de combo:
`[200 × 2.2 × 1.3] × 6 × 5 × 1.3 × 0.35 × 6` = **46,846.8**, en 6 ticks de **7,807.8**.

Además de los procs forzados, los heavy pueden infligir status con normalidad. El daño base extra de
una **Incarnon Genesis no** se multiplica por el multiplicador de clase, pero **sí** por el de combo.

> **Heavy Attack Efficiency no baja el multiplicador de combo del heavy** — sólo cuánto contador se
> conserva ([`melee-combo.md`](melee-combo.md) §Heavy Attack Efficiency).

| Clase | 1er heavy | 2º heavy (o deslizando) | Wind-up |
|---|---|---|---|
| Assault Saw | 6x (3 × 100% + 3 × 100% Bleed) | 6x | 1.0 s |
| Blade and Whip | 4x | 12x (3 × 400%) | 0.4 s |
| Claws | 5x Bleed | 5x Bleed | 0.6 s |
| Dagger | 5x (250% Knockback + Bleed + 250%) | 5x (250% Bleed + 250%) | 0.4 s |
| Dual Daggers | 5x (250% Bleed + 250% Bleed) | ídem | 0.5 s |
| Dual Nikanas | 12x (3 × 200% + 600%) | 6x (100% + 200% + 300%) | 1.0 s |
| Dual Swords | 5x (250% + 250%) | ídem | 0.7 s |
| Fist | 5x | 5x | 0.6 s |
| Glaive | 2x | 3x | **1.2 s** |
| Gunblade | 5x | 5x | 0.4 s |
| Hammer | 6x | 6x | **1.2 s** |
| Heavy Blade | 6x | 6x | 1.1 s |
| Heavy Scythe | 6x (3 × 200%) | 12x (2 × 600%) | 1.0 s |
| Machete | 6x (150% Bleed + 3 × 150%) | 5x | 0.7 s |
| Nikana | 5x Bleed | 5x Bleed | 0.5 s |
| Nunchaku | 5x | 5x | 0.5 s |
| Polearm | 6x | 6x | 0.9 s |
| Rapier | 4.5x Bleed | 4.5x Bleed | 0.5 s |
| Scythe | 6x Bleed | 6x Bleed | 1.0 s |
| Sparring | 12x | 15x (3 × 300% + 2 × 300% Bleed) | 0.5 s |
| Staff | 5x | 5x | 0.5 s |
| Sword | 5x | 5x | 0.6 s |
| Sword and Shield | 5x | 5x | 0.7 s |
| Tonfa | 5x (250% Bleed + 250% Bleed) | ídem | 0.7 s |
| Two-Handed Nikana | 6x Bleed | 6x (300% Bleed + 300% Bleed) | 0.7 s |
| Warfan | 5x (250% Bleed + 250% Bleed) | 5x Bleed | 0.5 s |
| Whip | 4.5x Bleed | 4.5x Bleed | 0.4 s |

Los wind-up de la tabla son **típicos de la clase**; la ficha del arma manda. Hirudo y Korrudo
(Sparring) difieren, con 6.5x y 10.7x.

> La captura anterior de este documento (2026-07-31) decía Sparring 5x / 5x y Glaive 0.6 s, y marcaba
> los procs como "Slash"; la página ahora los nombra **Bleed**, y el Dagger agrega un proc forzado de
> Knockback.

## Heavy Slam

Tocar MMB en el aire. Es un golpe de área, apuntable y en picada, que daña y controla a los enemigos.

- El multiplicador de clase es **siempre 3x** y **todas** las clases usan el mismo multiplicador y la
  misma animación. Se compone con el combo como un heavy normal.
- **Radio:** +1 m de radio base respecto de un slam normal, y **menos falloff** —el enemigo más lejano
  recibe **70%** como mínimo, en vez de 50%—. Por lo demás sigue las mismas reglas de radio: crece con
  la distancia recorrida hasta **150%** del radio base, a partir de **15 m**.
- Deja a los enemigos cercanos **`Lifted` durante 5 segundos** (Furax Wraith a 4x de combo, ejemplo de
  la wiki).
- Un slam normal hace **2x** el daño del arma (3x los heavy), con composición de un solo elemento
  —Impact en general, Blast en los Heavy Slams—.
- **Slam Damage** es un multiplicador propio, **multiplicativo** con los demás mods de daño melee, que
  aplica a los slams normales y a los heavy: Seismic Wave (+200%), el set de Nira (+150% por mod
  equipado: Nira's Anguish, Hatred y Contempt) y Rivens melee al empalmar Melee Damage con Attack
  Speed. El daño de la Slam Capacitor de Arca Titron es daño **base**, no Slam Damage.

## Wind Up

> *"Time a Heavy Attack must charge up before it activates."*

El retardo entre activar el heavy y que el ataque ocurra. El Skana tarda **0.6 s**: el golpe sale
0.6 s después de tocar MMB.

Cuatro reglas que no son obvias:

- **La attack speed NO reduce el wind-up.** Lo que reduce es el **intervalo entre** heavy attacks.
  Son dos tiempos distintos y sólo uno responde a la velocidad de ataque.
- **Durante el wind-up el decay del combo está pausado**, y el jugador puede moverse y maniobrar —
  lo único que no puede es lanzar otro ataque de melee. **Un knockdown cancela la carga.**
- **Se puede hacer heavy attack con el contador en cero**, y conectar uno **no suma** combo.
- **Los heavy slam no tienen wind-up.**

### No hay cap, aunque el arsenal diga lo contrario

> *"There is no cap to Wind Up. Even if numbers stop changing in the arsenal after adding multiple
> Wind Up mods, this is due to **diminishing returns and the game's number rounding system**."*

Los números del arsenal se congelan por **rendimiento decreciente + redondeo**, no porque exista un
tope. La wiki apunta que se demuestra con un test de animación por FPS. Riven Splicer ofrece Wind Up
Speed de **119.7%** como rasgo spliced posible (valor base, luego modificado por la fórmula de
atributo de Riven Mods).

## Tennokai

Ciertos mods habilitan **Tennokai**: los golpes de melee tienen **15%** de probabilidad de mostrar
un ícono de espada en la retícula durante **2 segundos**. Ejecutar un Heavy Attack o Heavy Slam
durante ese destello **aumenta su Wind Up Speed y no consume el contador de combo**.

- El Wind Up Speed de los ataques Tennokai **no** lo afectan los bonus de otras fuentes.
- Aplica a los lanzamientos de Glaive (son heavy), pero para consumirlo hay que hacer explotar la
  glaive en vuelo.
- Dispararlo exige golpear directamente a un enemigo; las ondas de Exalted Blade (Excalibur) y de
  Serene Storm (Baruuk) también lo disparan. Salvo en las Gunblade, golpear a varios enemigos con un
  mismo golpe y los ataques multi-golpe **no** cuentan como hits.
- No pueden equiparlo Diwata, Shadow Clones, Landslide Fists, Shattered Lash ni Whipclaw, porque no
  usan heavy.
- En melee **Incarnon** (Praedos) activa la forma Incarnon sin perder contador.
- Mods: Mentor's Legacy (misión *Whispers in the Walls*), Condition's Perfection, Discipline's Merit,
  Dreamer's Wrath, Master's Edge, Opportunity's Reach, Truth's Flame (los demás, de la Rotación C de
  Alchemy o del Essential Tennokai Mod Bundle).

## Interacciones con el heavy

Hay efectos condicionales de mods, sets y arcanos que se activan con **golpes o kills de heavy**. El
crit chance melee de los **Rivens** y las variantes de **True Steel** aplican su bonus **dos veces** en
heavy. Las Glaive aplican esos efectos sólo a la **explosión**, no al daño de impactos directos. Los
proyectiles no-hitscan creados por un heavy (Destreza Incarnon, Syam) a menudo **no cuentan** para
bonus como Killing Blow, salvo mientras el jugador está en la animación de wind-up. Mods: Killing
Blow · Dispatch Overdrive · Life Strike · Empowered Blades · True Steel · Galvanized Steel · Sacrificial
Steel. Bonus de set: Amar (teletransporte al objetivo con un heavy) y Carnis (matar con un heavy da
Evasion e inmunidad a status brevemente). Arcanos: Exodia Brave y otros.

## Fuentes

- https://wiki.warframe.com/w/Melee
- [`melee-combo.md`](melee-combo.md) · [`status-effects.md`](status-effects.md) (`Lifted`)
