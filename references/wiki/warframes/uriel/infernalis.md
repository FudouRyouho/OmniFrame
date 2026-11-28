# Infernalis — Uriel (habilidad 1)

> Estado: activo
> Rol: habilidad 1 de Uriel — aura de fuego Heat y vuelo como cometa; desbloquea a Catenach
> Fuente de verdad de: costo, daño, radio y duración por rank · las reglas del vuelo (qué lo corta, qué conserva, velocidad) · la interacción con los demonios
> No usar para: los stats base de Uriel · el detalle de Catenach (ver [`passive.md`](passive.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Infernalis
> Raw: infernalis.wikitext

## Qué es

Uriel gasta **25 de energía** y se prende en llamas durante **20 / 25 / 30 / 35 s**. Al castear inflige
**1 500** de daño Heat, y luego **100 / 150 / 200 / 250** de daño Heat por segundo con **100 %** de
Status Chance a los enemigos en **1.25 / 1.5 / 1.75 / 2 m**. Es **subsumible** en Helminth.

Con la habilidad activa, **rodar en el aire** convierte a Uriel en un cometa en llamas que vuela a
**16 m/s** con inmunidad a Knockdown y Stagger. Mantener el botón de la habilidad la termina antes.
Al castear dice "RAZUL!" (Voidtongue).

## Vuelo

- Lo cortan: disparar armas a distancia, chocar con una superficie, melee (incluido el ground slam para
  aterrizar), doble salto, rodar y *aim glide*. **No** lo cortan: recargar, cambiar de arma, el fuego
  alterno ni disparar con la rueda del mouse.
- La duración de doble salto y *aim glide* se refresca al entrar en vuelo.
- Activa condiciones "mientras está en el aire" (p. ej. *Aerodynamic*, *Agility Drift*), pero **no** las
  de *aim glide* (p. ej. Aero Set). No se pueden castear habilidades en vuelo.
- No suelta ítems de misión y puede tocar pickups (p. ej. *Convergence Orb*).
- La velocidad la afectan Parkour Velocity y Dodge Speed, que se multiplican entre sí; los buffs
  temporales (*Arcane Consequence*, *Infested Mobility*, *Proton Pulse*) se fotografían al iniciar el
  vuelo. **No** la afectan los bonos de Movement Speed como *Molt* o *Speed*.
- Iniciar el vuelo cuenta como un roll, pero el vuelo no cuenta como rodar de forma continua.

## Interacciones

- Desbloquea a **Catenach** (rank 0): ver [`passive.md`](passive.md). Chain: **100** de daño por segundo,
  **50 %** de Slow, **10 s**, 6 m de rango de objetivo, 2–5 enemigos a 15 m, 100 % de redirección de
  daño, tope de Slow **95 %**.
- Los demonios de la pasiva y las almas de [*Demonium*](demonium.md) también se prenden y aplican un
  aura Heat.
- Augment: *Infernum* ([`../../mods/infernum.md`](../../mods/infernum.md)).
- Reemplazar *Infernalis* con Helminth no elimina a Catenach, que pasa a usar valores por defecto.

## Bugs conocidos (según la wiki)

- Rodar sin *Infernalis* activo no recibe los mods de movimiento; el vuelo sí escala bien.
- Varios bugs de vuelo y recarga: las recargas de a una bala (p. ej. *Zarr*) se traban; los spearguns
  se lanzan una sola vez; un heavy slam tras cancelar el vuelo reanuda el vuelo sin acciones posibles;
  tras un teletransporte o knockdown Uriel sigue volando en pose neutra.
