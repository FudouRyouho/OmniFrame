# Secondary Fortifier — Arcano secundario

> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Secondary_Fortifier
> Fuente actualizada: 2026-06-11
> Raw: secondary-fortifier.wikitext

## Clasificación: robo dependiente de daño infligido — C2, NO C1

*"Steals 1 point of Overguard per 100 damage [dealt to an enemy], and deals increased damage to
Overguard."* El Overguard ganado depende de **cuánto daño le pegás a un enemigo con Overguard** —
no hay "cantidad base" que capturar como stat de build. Misma familia que `OverguardSteal` (arcano ya
anotado en `arcane-stats.override.json:3756-3774` con `engine:note` de una sesión previa) y
`Recompense` — el steal-por-daño es un patrón recurrente, siempre C2.

## Tabla de rank (esto SÍ es dato de build — el multiplicador de daño, no el steal)

| Rank | 0 | 1 | 2 | 3 | 4 | 5 (max) |
|---|---|---|---|---|---|---|
| Overguard Damage Buff | x3 | x4 | x5 | x6 | x7 | **x8** |

- El multiplicador de daño **contra Overguard** (no el steal) es un valor fijo por rank, sin
  `upgrade_by` de ningún stat del jugador — sería modelable si el engine alguna vez calcula daño
  específicamente contra la capa Overguard de un enemigo (target de C2, ver
  `references/wiki/mechanics/overguard.md`).
- Cap propio: **15.000** (igual valor que el cap máximo de Icy Avalanche/Light Verse/Final Verse —
  probablemente el cap "estándar" de Overguard-de-jugador en el juego, no coincidencia).
- El steal-effect no es heredable por Heat Inherit; el multiplicador de daño sí, con matices (ver
  wikitext para el detalle completo, no relevante para C1).

## Bugs conocidos

La wiki indica que fuentes de daño sin atribuir pueden activar el arcano, incluidos Aim Glide,
Bullet Jump, la explosión al morir de Arbitration Shield Drones y el daño reflejado por la burbuja
del status de Void.

## Fuentes

- https://wiki.warframe.com/w/Secondary_Fortifier
- [`../../mechanics/overguard.md`](../mechanics/overguard.md)
