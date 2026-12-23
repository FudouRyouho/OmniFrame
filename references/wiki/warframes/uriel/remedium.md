# Remedium — Uriel (habilidad 2)

> Estado: activo
> Rol: habilidad 2 de Uriel — cura a Uriel y a sus demonios, revive a los caídos; desbloquea a Gulphagor
> Fuente de verdad de: costo y curación por rank · la curación subsumida · qué hace sobre los demonios · que es invulnerable durante el cast
> No usar para: los stats base de Uriel · el detalle de Gulphagor (ver [`passive.md`](passive.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Remedium
> Raw: remedium.wikitext

## Qué es

Uriel gasta **50 de energía**, queda **invulnerable durante el cast**, se limpia de status effects y
restaura **35 / 40 / 45 / 50 %** de su vida máxima (× Ability Strength); el exceso desborda a escudos y
luego a Overshields. Al castear dice "TARAT!" (Voidtongue).

- Sólo restaura vida —no vida **y** escudos a la vez, aunque la UI del juego lo insinúe—; el exceso con
  la vida llena pasa a escudos.
- La invulnerabilidad dura lo que el cast: se acorta con más Casting Speed.
- **Helminth:** es subsumible, con sus augments. Subsumida cura **24 / 28 / 31 / 35 %** y no invoca a
  los demonios.

## Interacciones

- Desbloquea a **Gulphagor** (rank 3): ver [`passive.md`](passive.md). Valores: **750** de daño por tick
  (4 ticks/s), **300 %** Health Orb, **100 %** Energy Orb, círculo Heat de **4 m** · **10 s** · **200**
  por 0.5 s · **500 %** Status Chance, rango de agarre 12 m, 4 s entre objetivos.
- El daño de agarre de Gulphagor ignora escudos pero no armadura ni Overguard; sólo ese daño lo
  aumenta *Summoner's Wrath*.
- Cura a los demonios vivos y **revive** a los muertos por completo. Puede disparar *Archon Intensify*
  al curar a los demonios aunque Uriel esté sano.
- Reemplazar *Remedium* con Helminth no elimina a Gulphagor, que pasa a valores por defecto.

## Bugs conocidos (según la wiki)

- El DoT de agarre no inflige status cuando Gulphagor recibe un buff de status como *Nourish*.
- El DoT de agarre hace la mitad del daño del tooltip (375 en vez de 750) y puede pegar en
  multiplicadores de cuerpo distintos de la cabeza.
- *Archon Vitality* sólo suma 1 proc Heat al círculo de Gulphagor en vez de 5 (6 en total por golpe, no
  10).
- Si Uriel muere durante el cast, entra en bleedout y se levanta al instante.
