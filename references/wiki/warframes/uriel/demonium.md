# Demonium — Uriel (habilidad 3)

> Estado: activo
> Rol: habilidad 3 de Uriel — lanza las almas de sus demonios, que explotan con daño Heat y dejan al enemigo vulnerable; desbloquea a Vythelas
> Fuente de verdad de: costo, daño, vulnerabilidad y rango por rank · cómo vuelan y golpean las almas · la carga de *Brimstone* que otorga · la clave interna `DemonFrameCloneAbility`, que corresponde a esta habilidad
> No usar para: los stats base de Uriel · el detalle de Vythelas (ver [`passive.md`](passive.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Demonium
> Raw: demonium.wikitext

## Qué es

Uriel gasta **75 de energía**, parte las almas de sus demonios vivos drenando **10 %** de su vida máxima
(el drenaje solo no los mata) y lanza **1 alma por demonio** (mínimo 1, máximo 3) como proyectiles
teledirigidos, **5 s** de vida. Cada alma explota al contacto con cada enemigo en **3 / 4 / 5 / 6 m**:
**100 / 150 / 200 / 250** de daño Heat y **35 / 40 / 45 / 50 %** de *Damage Vulnerability* sobre todos
los alcanzados, **indefinida hasta la muerte**. Al castear dice "KANUMMU!" (Voidtongue).

- No se puede castear sin al menos un demonio vivo; se puede recastear para lanzar más almas.
- Las almas aparecen **5 m** delante y vuelan a **12 m/s** hacia el retículo; durante la aparición se
  puede reapuntar. En el suelo van siempre horizontales; en el aire el ángulo es libre.
- Cada alma pega directo a hasta **5** objetivos antes de destruirse, atraviesa terreno y se dirige a
  enemigos cercanos. Las explosiones necesitan *Line of Sight*. Es **subsumible** en Helminth.

## Dato de datos

La clave de override `DemonFrameCloneAbility` es **Demonium**: el override la nombra "Demonium", con
ícono `UrielDemonium.png`. La página de la wiki usa la clave de localización
`DemonFrameDemoniumAbilityName`.

## Interacciones

- Desbloquea a **Vythelas** (rank 5): ver [`passive.md`](passive.md). Runa: **+30 %** Fire Rate y **30 %**
  de daño Heat extra, **10 s**, hasta 3 Runas.
- La fuerza del buff de la Runa se fija con el Ability Strength vigente al recogerla (incluye buffs
  condicionales como *Archon Intensify*). Los enemigos muertos por Blast o afectados por *Molecular
  Prime* **no** generan Runa.
- Con [*Infernalis*](infernalis.md) activo las almas arden y emiten un anillo de fuego Heat.
- **Brimstone** ([`brimstone.md`](brimstone.md)): recoger una Runa da **5 %** de carga; cada impacto
  directo de un alma da **0.75 %**, hasta 3 × 0.75 % × 5 = **11.25 %** por cast. Un alma que sobrevive
  hasta el fin de su duración explota y da otro 0.75 %. Las Runas cargan sin importar qué Uriel del
  escuadrón las generó.
- Reemplazar *Demonium* con Helminth no elimina a Vythelas; la Runa queda en sus valores base.

## Notas

- El Extra Hit Heat de la Runa de Vythelas funciona como el de Oraxia, Saryn y Cyte-09;
  sirve con mods como *Acid Shells* o *Combustion Beam*. Pegar con Demonium bajo *Infernalis* causa un
  proc Heat que arruina la reacción en cadena por *Heat Inherit*; sin *Infernalis*, Demonium solo no
  causa proc Heat y deja la vulnerabilidad.
- Las almas pegan en multiplicadores de cuerpo distintos de la cabeza (en la mayoría de unidades se ve
  como crítico, pero ningún bono crítico lo mejora) y pueden debuffar a los Arbitration Shield Drone
  (golpes de 0 de daño).

## Bugs conocidos (según la wiki)

- Las Runas dentro de *Cataclysm* de Limbo no se pueden recoger.
- El daño de explosión no escala con Strength pese al tooltip (queda en 250; la vulnerabilidad sí
  escala): daño = 125 × Ability Strength + 250.
- Las almas desaparecen tras volar unos **100 m** sin objetivo, sin explotar ni generar carga de
  *Brimstone*.
- Si hay al menos dos Incarnon equipadas y cargadas, activar una y cambiar a la segunda aplica también
  el Extra Hit de la Runa en la segunda.
