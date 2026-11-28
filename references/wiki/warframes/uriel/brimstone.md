# Brimstone — Uriel (habilidad 4)

> Estado: activo
> Rol: habilidad 4 de Uriel — campo de azufre en llamas que se carga con la furia de los demonios y crece en daño con el tiempo
> Fuente de verdad de: costo, daño, rango y duración por rank · el crecimiento del daño y su tope · la tabla de cuánta carga da cada fuente
> No usar para: los stats base de Uriel · el detalle de los demonios (ver [`passive.md`](passive.md))
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Brimstone
> Raw: brimstone.wikitext

## Qué es

Con el medidor de furia de la pasiva **lleno**, Uriel gasta **75 de energía** y lo vacía para abrir un
dominio de azufre: es **invulnerable durante el cast** y prende el área de **10 / 12 / 14 / 15 m** durante
**7 / 8 / 9 / 10 s**. Cada demonio activo lanza su propio campo con las mismas stats: hasta **4**
campos superpuestos. Al castear dice "RAZUL-TARAT KANUMMU!" (Voidtongue). Es **subsumible**.

| Rank | Daño Heat inicial por tick | Rango | Duración |
|---|---|---|---|
| 0 | 600 | 10 m | 7 s |
| 1 | 650 | 12 m | 8 s |
| 2 | 700 | 14 m | 9 s |
| 3 | 750 | 15 m | 10 s |

(La caja de la habilidad lista el daño como 1200 / 1300 / 1400 / 1500; el cuerpo de la página lo
describe como 600 / 650 / 700 / 750 inicial.)

- Un tick cada **0.25 s**, con **100 %** de Status Chance. Cada **0.5 s** el daño del campo aumenta
  **100 %** por cada campo activo, hasta un tope de **10x**.
- Si se castea en el aire, Uriel cae al suelo al instante.
- No se puede disipar con nulificación ni estado magnético; al nulificarse, la duración cuenta normal.
- Daña Object Health: rompe temporalmente las burbujas de *Nullifier Crewman*.

## Carga del medidor

| Fuente | Carga |
|---|---|
| Impacto directo de una bola de *Infernum* | **1 %** |
| Matar a un enemigo encadenado por Catenach | **?** |
| Matar a un enemigo agarrado por Gulphagor | **15 %** |
| Recoger una Runa de Vythelas | **5 %** (sin importar qué Uriel la generó) |
| Impacto directo de un alma de *Demonium* | **0.75 %** (máx. 11.25 % por cast) |

Un alma de *Demonium* que sobrevive hasta el fin de su duración explota y da otro 0.75 %.

## Consejos de la wiki

- Los campos de los demonios se pueden separar para cubrir más área, al costo de algo de daño, moviendo
  a Uriel más rápido que sus summons; con mucha distancia quedan huecos.
- Evitar el límite de altura del mapa o un pitfall: el AoE queda lejos de los enemigos y se desperdicia
  la carga. Los mundos abiertos facilitan la técnica.
