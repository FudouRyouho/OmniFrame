# Gaseous Quake — augment de *Sound Quake* (Banshee)

> Estado: activo
> Rol: Warframe Augment Mod de *Sound Quake* — la vuelve una habilidad canalizada con daño Gas que se multiplica cada segundo
> Fuente de verdad de: el multiplicador y la duración posterior por rank · el daño por segundo, los procs de Gas por distancia y el tope de 10 s · el costo de energía creciente
> No usar para: los stats base ni las otras habilidades de Banshee · la ley de daño sobre tiempo (ver [`../mechanics/damage-over-time.md`](../mechanics/damage-over-time.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Gaseous_Quake
> Raw: gaseous-quake.wikitext

## Qué es

Augment de [*Sound Quake*](../warframes/banshee/sound-quake.md). Antes de la Update 44 era **Resonating
Quake**; todas las copias se reemplazaron.

| Rank | Multiplicador de daño | Duración tras el canal | Costo |
|---|---|---|---|
| 0 | 2.0x | ? | 6 |
| 1 | 2.25x | ? | 7 |
| 2 | 2.50x | ? | 8 |
| 3 | 2.75x | 6.25 s | 9 |

La wiki deja con `?` la duración de los ranks 0–2.

## Mecánica

- *Sound Quake* pasa a ser una habilidad **canalizada**: mientras canaliza, Banshee es invulnerable y no
  puede moverse ni hacer otra cosa. Crea una zona de **12 / 15 / 18 / 20 m** alrededor del punto de
  cast. Requiere *Line of Sight* (no para objetos).
- Los enemigos de la zona reciben inicialmente **125 / 150 / 175 / 200** de daño **Gas** por segundo
  (× Ability Strength), Stagger y **1–5** procs de Gas por golpe según la distancia al centro: 5 en el
  primer ~20 % del rango, 4 entre 20–40 %, … hasta 1 entre 80–100 %.
- Con **10** procs de Gas acumulados, los nuevos sobreescriben a los más viejos.
- Los pulsos **no** pueden pegar en los weakpoints de *Sonar*, pero las Gas Clouds resultantes sí.
- El daño por segundo se multiplica por **2.75x** cada segundo de canal, de forma multiplicativa, con
  tope de **24 736x** a los **10 s**: daño base máximo de **4 947 171** por segundo (sin procs de Gas).
  No exige *Line of Sight* para escalar. El pulso y el multiplicador están levemente desfasados, así que
  los enemigos lejanos pueden recibir 2.75x más que los cercanos hasta llegar al tope.
- Costo: **100** de energía al iniciar y luego **16** por segundo de canal (afectado por Duration y
  Efficiency), multiplicado por **1.2x** cada segundo y **sin tope**.
- Tras dejar de canalizar, la zona persiste **? / ? / ? / 6.25 s** y sigue dañando cada segundo con el
  multiplicador final.
- Costo para llegar al máximo: 100 + ~514 = **614** de energía; *Primed Flow* da a Banshee 641 y a
  Banshee Prime 755.

## Bug conocido (según la wiki)

- El stat de daño en el Arsenal aún muestra el ícono de Blast en vez de Gas.

## Adquisición

Rango **Genius** con Cephalon Suda, o **Partner** con The Perrin Sequence; 25 000 de standing del sindicato.
