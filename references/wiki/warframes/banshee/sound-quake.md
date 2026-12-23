# Sound Quake — Banshee (habilidad 4)

> Estado: activo
> Rol: habilidad 4 de Banshee — zona de reverberación que hace daño Blast, aturde y apila procs de Blast; ya **no se canaliza**
> Fuente de verdad de: qué cambió con la Update 44 (**no canalizada, 25 s de duración, invulnerabilidad al castear**) · que el augment *Gaseous Quake* tomó la mecánica canalizada anterior · los valores por rank que declara la página
> No usar para: los stats base de Banshee · el resto de sus habilidades · los valores de *Gaseous Quake* (su página es otro raw, aún no capturado)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Sound_Quake · https://wiki.warframe.com/w/Update_44:_Iceblade_of_Narin
> Fuente actualizada: 2026-11-13
> Raw: sound-quake.wikitext · ../../sources/update-44.wikitext

## Qué cambió con la Update 44

El parche ([`update-44.wikitext`](../../sources/update-44.wikitext), *Banshee Rework*) dice:

- **Sound Quake ya no es canalizada.** Castearla crea un área con una duración de **25 segundos**.
- Banshee es **brevemente invulnerable** al castearla.
- Los enemigos dentro del área reciben **estados de Blast garantizados**, que disminuyen con la
  distancia al centro.
- La animación de cast es más rápida, y la habilidad **rompe contenedores en toda su área**, no sólo
  en los 5 m del epicentro.
- **Se intercambiaron las mecánicas entre la habilidad base y el augment.** *Resonating Quake* se
  renombró **Gaseous Quake** y pasó a ser **canalizada**, con la mecánica del Sound Quake viejo:
  Banshee queda clavada en el lugar y el área hace daño y estados de Gas adicionales. Su daño se
  multiplica cada segundo hasta un tope, y el gasto de energía también crece por segundo.
  El área persiste un rato tras terminar el canal, y ahora le aplica la línea de visión mejorada.

## Lo que dice la página de la wiki

> ⚠️ Desactualizado → [`update-44.wikitext`](../../sources/update-44.wikitext) (§Banshee, Sound Quake)

Esta captura **todavía describe la versión canalizada anterior** (`Channeled Abilities` en sus
categorías, "10 / 15 / 20 / 25 s" de duración, "per second"). Los datos que se conservan tal como
están publicados:

- Costo **75 de energía**; área de **12 / 15 / 18 / 20 m**; duración **10 / 15 / 20 / 25 s**.
- **125 / 150 / 175 / 200** de daño Blast **por segundo**, sin caída con la distancia ni necesidad de
  línea de visión; destruye todos los objetos del radio.
- **1 a 5 procs de Blast por golpe**: 5 en el primer ~20% del rango, 4 entre 20% y 40%, … 1 entre 80%
  y 100%.
- Aturde por la duración del área, pero **no** a enemigos con Overguard, inmunes ni voladores.
- Cast en el aire: Banshee cae al suelo antes de ejecutarla.

## Interacciones con Sonar

- Los procs de **Detonate** (10 stacks y muerte) **pueden** golpear las marcas de Sonar de los
  enemigos que rodean al objetivo.
- El daño por segundo de Sound Quake **no** lo aumenta Sonar.
- La nube de **Gas** de *Gaseous Quake* puede golpear marcas de Sonar en el objetivo original y en los
  cercanos.
- Los enemigos a menos de 20 m al castear reciben 5 estados de Puncture (→ [`passive.md`](passive.md)).
