# Pasiva — Uriel (la Legión)

> Estado: activo
> Rol: pasiva de Uriel — la Legión de tres demonios (Catenach, Gulphagor, Vythelas) que se desbloquean con el rank de sus habilidades
> Fuente de verdad de: qué es un demonio y cómo se comporta (vida, resurrección, posición, teletransporte) · qué hace cada uno y con qué habilidad se desbloquea · cómo carga el medidor de *Brimstone* · qué pasa si una habilidad se reemplaza con Helminth
> No usar para: los stats base de Uriel · el detalle de cada habilidad (ver el `.md` de cada una)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Uriel/Abilities/Passive
> Raw: abilities-passive.wikitext

## Qué es

Uriel comanda la **Legión**: tres **demonios** voladores, intangibles, con **vida** propia, que son
summons desbloqueados al subir de rank sus habilidades. Nacen con Uriel en la misión, duran
**indefinidamente** y, al morir, **resucitan solos a los 60 s**. Atraen el fuego enemigo (Threat
Level alto) y siguen a Uriel.

| Demonio | Forma | Se desbloquea con | Qué hace |
|---|---|---|---|
| **Catenach** | esqueleto | [*Infernalis*](infernalis.md) (rank 0) | encadena enemigos entre sí |
| **Gulphagor** | ave | [*Remedium*](remedium.md) (rank 3) | se prende a un enemigo y lo quema |
| **Vythelas** | diablillo | [*Demonium*](demonium.md) (rank 5) | convierte cadáveres en Runas |

## Comportamiento común

- La **vida máxima** escala con el nivel de los enemigos de la misión. Catenach y Gulphagor ejecutan
  muchos ataques —cargan rápido *Arcane Camisado*—; Vythelas **no ataca**.
- Su estado (vivo/muerto), la vida y el medidor de *Brimstone* se muestran en un triángulo sobre los
  íconos de habilidad de Uriel. No tienen barra de vida ni nombre sobre ellos al apuntarles.
- Fuera de combate se orientan hacia el retículo de Uriel; en combate vuelan hacia sus objetivos.
  Formación: Catenach a la izquierda y Vythelas a la derecha a **3 m**; Gulphagor flota a la derecha a
  **4 m**.
- A más de **30 m** de Uriel (estando él en el suelo) se teletransportan a su lado con una ráfaga de
  fuego. La cadena de Catenach y el agarre de Gulphagor se interrumpen; Vythelas termina su ritual
  antes de teletransportarse.
- Permanecen cerca durante *Transference*. Desaparecen al entrar en Archwing (en los Landscape
  reaparecen a nivel del suelo al salir). Si Uriel vuela con *Infernalis* o está en el aire, lo siguen
  desde el suelo o se teletransportan.
- Para los arcanos *theorem* (p. ej. *Theorem Contagion*) cuentan como Uriel: stackean aunque él no esté
  en la zona, si lo están ellos.
- **Helminth:** reemplazar una habilidad **no** elimina a su demonio, pero éste deja de recibir los
  mods de habilidad y usa sus valores por defecto.
- *Gloom* los puede curar (sólo Gulphagor de forma significativa); *Protective Sling* de Vazarin los
  cura aunque *Remedium* esté reemplazada.
- No aparecen en la Base de Operaciones ni en los Hubs, ni en misiones donde la pasiva está
  desactivada (p. ej. *Dog Days*).
- En una emote de Uriel se quedan quietos y hacen la suya.

## Catenach

Con un objetivo a **6 m** y al menos **2** enemigos a **15 m** entre sí, encadena hasta **5** enemigos
durante **10 s** (× Ability Duration). Los encadenados reciben Stagger al contacto, **100** de daño
por segundo y **50 %** de Slow (× Ability Strength). Todo daño a un encadenado se reparte a los otros
al **100 %** del golpe original.

- El Slow tiene tope de **95 %**, que se alcanza con **190 %** de Ability Strength.
- Catenach flota sobre su objetivo principal, sigue siendo vulnerable y no elige enemigos ya
  encadenados.
- Los status aplicados a un encadenado **no** se transfieren; sí se comparte el Status Damage en curso.
- *Summoner's Wrath* **no** aumenta el daño transferido.

## Gulphagor

Salta sobre un enemigo a **12 m** y se le prende a la cara **10 s**: Stagger y **750** de daño por tick,
**4** ticks por segundo, con una marca sobre el enemigo. Elige un objetivo cada **4 s**. Matar al
marcado da **300 %** de probabilidad de Health Orb y **100 %** de Energy Orb (× Ability Strength) y deja
un **círculo de dolor** de **4 m** durante **10 s**: **200** de daño Heat cada **0.5 s** con **500 %** de
Status Chance por golpe.

- El daño del círculo recibe los Universal Weapon Bonuses aplicados a Uriel (no a Gulphagor), como
  *Arcane Arachne* y *Nourish*; **no** puede hacer críticos aunque tenga bonos planos como *Arcane
  Avenger*.
- Una probabilidad de orbe sobre 100 % garantiza un orbe y da chance de extras.
- Es intangible mientras está prendido; prioriza especialistas como Eximus y puede prenderse a
  enemigos con Overguard.

## Vythelas

Cada **12 s** se acerca a un cadáver y hace un ritual que lo convierte en una **Runa de Demonium**
flotante: **+30 %** de Fire Rate y un Extra Hit de **30 %** de daño Heat con status Heat garantizado en
cada golpe, durante **10 s** (× Ability Strength / Duration). Hay hasta **3** Runas activas; los
aliados de Uriel pueden recogerlas.

- El buff se muestra junto al indicador de vida de Uriel y las Runas aparecen en el minimapa.
- **El Extra Hit es exclusivo de armas primarias y secundarias**: las armas en forma Incarnon sólo
  reciben el Fire Rate; melee, archguns y archmelees no se ven afectadas.
- *Archon Vitality* **no** aumenta la cantidad de status Heat de Demonium. La mayoría de los golpes
  disparan el Extra Hit, incluidos *Acid Shells* y *Concealed Explosives*.
- Si *Demonium* se reemplaza con Helminth, Vythelas sigue generando Runas, pero el buff queda fijo en
  **30 %** de daño y **10 s**.
- El bono elemental **no** sobreescribe el bono de Toxin de *Silken Stride* (Oraxia); sí lo puede
  sobreescribir el bono Heat de *Resupply* (Cyte-09) y viceversa; al recargar, si Demonium sigue
  activo, su bono Heat se reaplica.

## Sinergia con las habilidades

- [*Infernalis*](infernalis.md) también prende a los demonios y a las almas de *Demonium*, con una esfera
  de llamas.
- [*Remedium*](remedium.md) cura o revive a todos los demonios; los Health Orbs **no** los curan.
- [*Demonium*](demonium.md) parte sus almas drenando **10 %** de la vida de cada demonio; no puede
  matarlos ni lanzarse sin al menos uno vivo. Las almas son una por demonio vivo.
- [*Brimstone*](brimstone.md) exige el medidor de la pasiva lleno: se carga matando enemigos
  encadenados por Catenach o agarrados por Gulphagor, recogiendo Runas y golpeando con las almas de
  Demonium.

## Bugs conocidos (según la wiki)

- Al volver al Drifter tras la transferencia limitada en Duviri, los summons quedan duplicados e
  inertes (salvo los Gulphagor, que siguen agarrando y creando círculos); en el Undercroft funcionan.
- En algunas misiones (railjack *Scoria's Angel*, Granum Void en tilesets Corpus) los summons se
  congelan apilados y la pasiva queda casi desactivada; se arregla dejándolos morir y reviviéndolos
  con *Remedium*.
