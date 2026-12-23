# Sonar — Banshee (habilidad 2)

> Estado: activo
> Rol: habilidad 2 de Banshee — marca puntos débiles por enemigo, que cuentan como **weak points**; golpearlos multiplica el daño
> Fuente de verdad de: el multiplicador por rank · **que stackea multiplicativamente** con los multiplicadores de parte del cuerpo y consigo mismo · cómo se eligen y se acumulan los nodos marcados · **qué DoT se benefician** · que la onda se propaga a velocidad fija · **que las marcas son weak points** (disparan *Acuity* y cargan Incarnon) y qué no heredan de ellos
> No usar para: los stats base de Banshee · el resto de sus habilidades · los multiplicadores de parte del cuerpo en sí (ver [`../../mechanics/`](../../mechanics/))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Sonar · https://wiki.warframe.com/w/Update_44:_Iceblade_of_Narin
> Fuente actualizada: 2026-11-13
> Raw: sonar.wikitext · ../../sources/update-44.wikitext

## Qué es

Banshee gasta **50 de energía** y emite una onda que viaja a **20 m/s** —atravesando obstáculos— y
revela a todo enemigo dentro de **20 / 25 / 30 / 35 m** durante **10 / 15 / 20 / 30 s**. A cada uno le
marca **una parte del cuerpo**, y **golpear esa parte multiplica el daño por 2x / 3x / 4x / 5x**
(× Ability Strength).

Los enemigos sólo quedan marcados **cuando la onda los alcanza** — la propagación es la misma mecánica
que la de *Pillage* de Hildryn o *Molecular Prime* de Nova.

Tiene ~**0.8 s** de cast delay y ~**2.4 s** de recast. Desde la Update 44 **ya no deja a Banshee
clavada en el lugar** al castear.

## Las marcas son weak points

Desde la Update 44 los puntos débiles de Sonar **son weak points** (antes eran una mecánica aparte).
Por eso **disparan** los efectos que leen weak points —mods *Acuity*, cargar armas Incarnon— y la
mira se pone **roja** al apuntarles.

Lo que **no** heredan:

- **Un crítico sobre una marca no es *headcrit*.**
- La marca **no suma el multiplicador natural** de weak point del enemigo a las partes normales: la
  pierna marcada de un *Butcher* no recibe el 3x de su cabeza.
- Los bonos de weak point (*Acuity*, Riven) **sí** se aplican a una parte marcada sin multiplicador propio:
  *Acuity* puede llevar esa parte de 1.0x a 4.5x, además del multiplicador de Sonar.
- Si el enemigo ya tiene un weak point natural resaltado, el golpe recibe **ambos** multiplicadores,
  en producto.
- Los golpes extra (*Extra Hit*) —*Xata's Whisper*, *Toxic Lash*— reciben el bono de la marca en el
  golpe inicial **y otra vez** en el extra, multiplicativamente.

## Cómo compone el multiplicador

**Multiplicativamente**, en dos sentidos:

- **Con los multiplicadores de parte del cuerpo** (cabeza, partes desprotegidas): se multiplican entre
  sí, no se suman.
- **Consigo mismo**: dos **nodos** marcados en la *misma* parte multiplican sus bonos — torso superior
  + torso inferior = **5x × 5x = 25x** en todo el torso, con 100% de Strength.

Una marca en el **torso** aumenta el daño de muchas fuentes de área, **incluidas muchas habilidades**,
porque suelen apuntar al centro del enemigo.

## Los DoT

La página vigente dice que **todos los DoT** —Slash, Heat, Toxin, Electricity, Gas y Blast— calculan
su daño **sobre el golpe resultante** si lo procó un golpe a una marca, lo que los vuelve más letales.
Los DoT de área (Electricity, Gas y la porción de 10 stacks / al morir de Blast) además pueden
**contar la marca dos veces**: la base sube por el proc, y vuelve a subir si golpean una parte marcada.

## Las marcas

- Cada cast marca **una parte del cuerpo por enemigo**. Lo habitual son **6 partes** —cabeza, torso,
  brazos (izq./der.) y piernas (izq./der.)—. La marca afecta a la **parte entera**, aunque
  visualmente no la cubra toda, y a una sola parte aunque visualmente se estire a las vecinas.
- Cada parte tiene un número limitado de **nodos** donde puede caer una marca: **2 en la mayoría de
  las partes, 1 en las cabezas**. Cada nodo marcado aplica el multiplicador a su parte, y varios
  nodos de la misma parte se multiplican entre sí.
- **Un mismo nodo no se marca dos veces a la vez**: si Sonar lo vuelve a elegir, se refresca la
  duración en vez de apilar.
- **Elección en casts repetidos:** Sonar **prioriza una parte sin marcas** si hay alguna disponible;
  recién cuando todas las partes tienen **1** nodo marcado puede elegir cualquier nodo, incluso uno ya
  marcado (y entonces sólo refresca).
- Algunos enemigos no humanoides (*The Anatomizer*, *Techrot Babau*) tienen **muchos más de 2 nodos**
  por parte, lo que permite apilar Sonar consigo mismo hasta valores enormes.

## Interacciones

- Los enemigos a menos de 20 m al castear reciben 5 estados de Puncture (→ [`passive.md`](passive.md)).
- Las marcas aumentan el daño de los **procs de Detonate** de [`sound-quake.md`](sound-quake.md)
  (el de 10 stacks y el de muerte) y de la nube de **Gas** del augment *Gaseous Quake*, si hay varios
  enemigos juntos.
