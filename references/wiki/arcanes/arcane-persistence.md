# Arcane Persistence

> Estado: activo
> Rol: arcano warframe — remueve todos los shields y, con Armor ≥ 700, capea el daño recibido por segundo
> Fuente de verdad de: cap por rank, umbral de armor y qué lo baja, efectos que desactivan el arcano
> No usar para: interacción con múltiples hits por segundo bajo Overguard (la wiki sólo describe el primer hit)
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Arcane_Persistence
> Fuente actualizada: 2026-08-05
> Raw: arcane-persistence.wikitext

## Qué es

Remueve **todos los shields** del warframe y, mientras el **Armor esté en 700 o más**, capea el daño
que se puede recibir **por segundo**.

## Cap por rank

| Rank | Daño/s máximo |
|---|---|
| 0 | 750 |
| 1 | 700 |
| 2 | 650 |
| 3 | 600 |
| 4 | 550 |
| 5 | **500** |

## Cuándo actúa el cap

El cap se aplica **después de toda Damage Reduction**: el daño que supera 500/s tras la reducción
se baja a 500; el daño que ya quedó por debajo del cap no lo dispara. Cuando el daño alcanza el cap
de golpe (500 en rank 5) hay un período sin daño recibido, **incluido el de los status**. De ahí la
recomendación de la wiki de tener **un poco más que un múltiplo de 500** de health (501, 1001): ese 1
extra equivale a otro segundo de supervivencia.

## El umbral de armor

La descripción dice *"if Armor is above 700"*, pero la wiki aclara que **funciona con exactamente
700**: el umbral es `≥ 700`, no `> 700`.

El efecto **se pierde si el armor cae por debajo** de ese valor, típicamente por status. Cuánto
armor hace falta para aguantar cada caso (Arcane Ice hace fácil llegar a 946). El armor **se redondea
al siguiente valor entero** (verificado con Warcry subsumido y ~1399.7 de armor).

| Status | Reducción | Armor mínimo para no caer |
|---|---|---|
| Corrosive | −26% | 946 |
| Heat | −50% | 1400 |
| Ambos juntos | −63% | 1892 |

## Qué lo desactiva

- Recibir un status **Magnetic**.
- Estar sujeto a una **nulificación de habilidades**: la burbuja de un Nullifier Crewman o la
  habilidad Silence de Violence. Arcane Nullifier lo mitiga; Scarab Shell (Inaros) es inmune a los
  Nullifiers.

## Otras interacciones

- **No funciona sobre daño autoinfligido**: el drenaje de vida de Bloodletting (Garuda) no se reduce.
- **Hijack** pasa a drenar **health** en vez de shields, ya que estos no existen.
- **Archwing:** el arcano aplica, pero ningún Archwing alcanza 700 de armor por sí solo. Las
  **Azure Archon Shards no suman** Health ni Armor en Archwing. Vías para llegar:
  - con **Amesha**: Stand United + Coaction Drift; Raider Matrix + Coaction Drift; Stone Skin (Focus).
    Con Stand United, Coaction Drift, Stone Skin, Argon Plating y otro compañero con Stand United,
    Amesha supera 700 de armor sin condiciones, y además cura, es inmune a status y regenera energía.
  - arcanes de warframe: Arcane Guardian, Arcane Ultimatum, Arcane Reaper; Arcane Circumvent puede
    activarse haciendo blink a través de enemigos en Archwing.
- Cualquier frame que gane **Overguard** o **Invulnerability** (Frost, Dante, Oberon) protege a Health
  Conversion de perderse al recibir daño, y queda inmune a status.
- Hirudo, Coda Hirudo y Valkyr Talons permiten recuperar durante el período de health gating,
  recuperando vida *antes* de volver a recibir daño; Valkyr Talons recupera un valor plano por golpe,
  así que casi nunca exige daño > 0.
- Sin shields, la conversión de daño a Energy de **Rage** y **Hunter Adrenaline** queda siempre activa.
- **Torment** es fuente común de Corrosive en Steel Path; sumado a Eximus con Heat, mantener el buff
  con sólo 1400 de armor es un problema potencial. **Rapid Resilience** reduce el impacto del daño de
  status (un solo tick por status) y la chance de tener Heat y Corrosive a la vez.

## Bugs conocidos

> Clasificados como **bugs** por la wiki, no como comportamiento diseñado.

- **Overguard:** funciona con Overguard de cualquier fuente, pero **sólo capea el primer hit de cada
  segundo** a 500: dos ataques fuertes en menos de un segundo pueden quitar mucho más Overguard del
  esperado.
- **Quick Thinking / Gladiator Finesse:** funciona con ambos, pero capea **cada hit** a 500, no el
  daño por segundo.

## Cómo llegar al umbral

- **Health Conversion** permite a cualquier warframe alcanzar los 700 de armor.
- **4× Azure Archon Shard** dan +600; **3× Tauforged Azure** dan +675.
- Comparación de la wiki: **Arcane Grace** necesitaría 8.334 de health para sostener 500 health/s, y
  eso asumiendo 100% de uptime, lo cual es irreal.
- **Inaros** lo mantiene activo con facilidad curándose con Sandstorm y ganando armor e inmunidad a
  status con Scarab Shell.
- **Nidus** se beneficia mucho, sobre todo con Parasitic Vitality: con Ravenous supera los 500
  daño/s de curación, y **Parasitic Link**, lanzado sobre un enemigo, redirige los status negativos al
  enemigo enlazado, otra forma de inmunidad a status.

## Adquisición

Se compra a **Roathe** en La Cathédrale (Sanctum Anatomica) por 5 Maphica. También aparece como
recompensa rotativa semanal de The Descendia en Steel Path: Infernum 6 y 13 dan 1, Infernum 20 da 3.

## Fuentes

- https://wiki.warframe.com/w/Arcane_Persistence
