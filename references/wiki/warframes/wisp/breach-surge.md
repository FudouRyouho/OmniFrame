# Breach Surge — Wisp (habilidad 3)

> Estado: activo
> Rol: habilidad 3 de Wisp — ciega a los enemigos cercanos y hace que, al recibir daño o morir, suelten chispas que copian ese daño contra otro enemigo
> Fuente de verdad de: qué dispara una chispa y con qué chance · de dónde sale su daño, su multiplicador y su tope · su crítico y su status · qué buffs la alcanzan y cuáles no · el augment *Critical Surge*
> No usar para: los stats base de Wisp · la regla general de bonus universales (ver [`universal-weapon-bonuses.md`](../../mechanics/universal-weapon-bonuses.md)) · *Reservoirs* y *Sol Gate* fuera de su interacción con las chispas
> Última actualización: 2026-12-26
> Fuente: https://wiki.warframe.com/w/Breach_Surge
> Fuente actualizada: 2026-11-30
> Raw: breach-surge.wikitext · mods/critical-surge.wikitext

## Qué es

Wisp gasta **50 de energía** y ciega a los enemigos en **11 / 13 / 16 / 18 m** (Range) y *Line of Sight*
durante **7 / 9 / 12 / 16 s** (Duration). Es **subsumible** en Helminth. Se puede recastear: ciega
objetivos nuevos y renueva la duración de los que ya estaban ciegos.

## La chispa

| | Valor |
|---|---|
| Se dispara al recibir daño un enemigo cegado | **10%** de chance |
| Se dispara al morir un enemigo cegado | **100%** |
| Se dispara con cada golpe de *Sol Gate* | **100%** |
| Objetivo | **otro** enemigo a menos de **10 m**, proyectil teledirigido |
| Daño | el **daño hecho al enemigo cegado** × **1 / 1.25 / 1.6 / 2** (Strength), en Radiation |
| Tope | **5 millones** |
| Status chance | **20%** (Strength), Radiation |
| Crítico | **100%** de chance, **1.5x** |

- Puede pegar en la cabeza y recibir el bono de headshot.
- **Una muerte causada por una chispa no crea otra chispa.**
- Sin objetivo cerca, la chispa choca contra una superficie al azar y explota.

El tope se aplica **después** de los multiplicadores: el parche 32.3 cambió el orden, porque antes topeaba
primero y multiplicaba después, *"resulting in billions of damage"*.

## Qué la alcanza y qué no

| Alcanza | No alcanza |
|---|---|
| Vigorous Swap · Arcane Arachne · Eclipse · Rift Surge con *Rift Torrent* | Theorem Demulcent (daño) · Arcane Avenger y Cat's Eye (crítico) |

[`universal-weapon-bonuses.md`](../../mechanics/universal-weapon-bonuses.md) la lista como habilidad tratada
como arma, afectada por bonus de daño base y multiplicadores, y suma dos exclusiones: *Arcane Hot Shot* y
*Tenacious Bond*. Los bonus de status chance multiplican su status chance **ya escalada** por Strength.

## Enemigos

- Los cegados reciben el bono de daño por sigilo, pero no quedan abiertos a *finishers*.
- Con **Overguard** no se ciegan ni sueltan chispas. Si pierden el Overguard, pasan a comportarse normal.

## Interacciones

- **Reservoirs:** apuntarle a uno propio teletransporta a Wisp y **duplica** el rango. No hay límite de
  distancia, pero hace falta estar a más de **10 m**. Los de aliados no sirven.
- **Wil-O-Wisp:** castear mientras el clon viaja crea **una segunda** explosión alrededor del clon. Con un
  Reservoir, el rango de esa segunda también se duplica.

## Critical Surge (augment)

Teletransportarse a un Reservoir cuesta **50%** de la energía y da a las armas **primarias** crítico por
metro recorrido durante **9 s** (Duration).

| Rank | Crítico por metro (Strength) |
|---|---|
| 0 | +2.5% |
| 1 | +5% |
| 2 | +7.5% |
| 3 | +10% |

- Máximo **250%**, que no cambia con mods. Suma con bonos como *Point Strike*.
- Como no se puede teletransportar a menos de 10 m, el bono mínimo es 100%.
- La reducción de energía se aplica después de los mods de eficiencia y sólo al usar un Reservoir.
