# Sonic Boom — Banshee (habilidad 1)

> Estado: activo
> Rol: habilidad 1 de Banshee — onda de choque en cono que empuja, aturde y le quita armadura a los enemigos
> Fuente de verdad de: costo, rango y daño por rank · que la **reducción de armadura es parte de la habilidad base** (70%, escala con Ability Strength hasta 100%) · que el Impact procs siempre · que es una acción a una mano · qué se rompe con ella
> No usar para: los stats base de Banshee · el resto de sus habilidades · cómo se computa la armadura (ver [`../../mechanics/armor.md`](../../mechanics/armor.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Sonic_Boom · https://wiki.warframe.com/w/Update_44:_Iceblade_of_Narin
> Fuente actualizada: 2026-11-13
> Raw: sonic-boom.wikitext · ../../sources/update-44.wikitext

## Qué es

Banshee gasta **25 de energía** y emite una onda de choque en un **cono de 180°** frente a ella, de
**10 / 12 / 13 / 15 m** de alcance. Requiere línea de visión al objetivo.

A cada enemigo alcanzado le hace, en una sola pasada:

- **175 / 200 / 225 / 250 de daño Impact** (× Ability Strength), con un **proc de Impact garantizado**.
- **Quitarle el 70% de su armadura de forma permanente** — el porcentaje escala con Ability Strength
  hasta un tope de **100%**.
- **Empujarlo** con una fuerza de 5 (× Ability Strength) y dejarlo momentáneamente aturdido (*stagger*).

Es una **acción a una mano**: Banshee se mueve, dispara y recarga mientras la lanza, y no queda
clavada en el lugar. También rompe contenedores de recursos y decoración rompible.

## Qué cambió en la Update 44

El parche ([`update-44.wikitext`](../../sources/update-44.wikitext), *Banshee Rework*) fija estos
cambios sobre la habilidad:

- Ya no deja a los enemigos en *ragdoll*: los empuja y aturde. Motivo declarado: el ragdoll dificultaba
  apuntar a los puntos débiles de *Sonar*.
- El Impact base subió de 50 a 250 (rank máximo).
- **La reducción de armadura del 70% (hasta 100%) pasó al kit base**; antes pertenecía al augment.
- Ahora rompe contenedores y decoración, y garantiza el estado Impact.
- El stat "Strength" se renombró **Push Force**: gobierna la fuerza del empuje.

## Augment: Sonic Siphon

*Sonic Fracture* se renombró **Sonic Siphon**. Con él, Banshee **gana armadura durante 20 s** por el
golpe de Sonic Boom, con un **tope de 1500**; recastear refresca esa duración. Su detalle por rank
vive en la página del mod, no en la de la habilidad.

## Interacción con la pasiva

Los enemigos a menos de **20 m** al castear reciben **5 estados de Puncture** — ver
[`passive.md`](passive.md).
