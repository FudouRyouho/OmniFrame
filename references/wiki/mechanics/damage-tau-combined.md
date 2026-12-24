# Damage — físicos combinados con Tau

> Estado: activo
> Rol: los tres tipos físicos secundarios — cómo se forman, qué status producen y cómo se acumula ese status
> Fuente de verdad de: la combinación de cada tipo y por qué no usa el daño base del arma · el status de cada uno con sus stacks, duración y topes · qué afecta al daño que refleja Marrow
> No usar para: los códigos `DT_*`/`PT_*`, que estas páginas no publican · el status de Tau — ver [`damage-unique.md`](damage-unique.md#tau) · los tres físicos base — ver [`damage-physical.md`](damage-physical.md) · la lista de armas con Valence de Impact, que está en el raw de Bind
> Última actualización: 2026-12-24
> Fuente: https://wiki.warframe.com/w/Damage/Bind_Damage · https://wiki.warframe.com/w/Damage/Marrow_Damage · https://wiki.warframe.com/w/Damage/Rend_Damage
> Fuente actualizada: 2026-12-23
> Raw: damage-bind-damage.wikitext · damage-marrow-damage.wikitext · damage-rend-damage.wikitext

Introducidos en la versión **45**.

## Resumen

| Tipo | Se forma con | Qué hace su status | Stacks | Duración |
|---|---|---|---|---|
| **Bind** | Impact + Tau | el enemigo que muere atrae a los cercanos | 10 | 7 s por stack |
| **Marrow** | Puncture + Tau | el daño que recibe el jugador se redirige al enemigo afectado | 8 por enemigo | 8 s, se renueva |
| **Rend** | Slash + Tau | el enemigo que muere puede soltar orbes de salud y de energía | 10 | 8 s por stack |

## Cómo se forman

**Hacen falta los dos mods:** uno del físico y uno de Tau. A diferencia de los elementales
secundarios, no se combinan con los tipos de daño base del arma.

**El arma tiene que traer ese físico en su daño base**, porque un mod de daño físico sólo escala el
físico que el arma ya tiene.

## Bind

Al morir un enemigo afectado, hasta **8** enemigos en línea de visión son atraídos al lugar.

| Stacks | 1 | 10 |
|---|---|---|
| Alcance | 5 m | 14 m |

Cada stack extra suma **1 m**. Los stacks expiran por separado y uno nuevo no renueva a los demás.

- **Valence de Impact:** un arma de adversario sin Impact propio puede formar Bind si su Progenitor
  Element es Impact.
- Los procs **garantizados** de Impact no se fusionan: siguen siendo Impact.
- Un Riven con Impact negativo también sirve para formar Bind, si la penalización no supera el 100%.
- *The Fornax Ante* para *Elder Rustgarden* suma 2 stacks de tope (16 m), sólo en Fornax.

## Marrow

| Stacks en un enemigo | 1 | 8 |
|---|---|---|
| Daño redirigido | 15% | 50% |

Cada stack extra suma **5%**. Entre todos los enemigos afectados el tope es **80%**, que exige 13
stacks.

| Sobre el daño reflejado | |
|---|---|
| Lo modifican | habilidades como Roar · la armadura del enemigo · la vulnerabilidad al daño, como la de Rest & Rage |
| No lo modifican | el daño de status, como el de Pistol Elementalist · los puntos débiles creados por Sonar y Detect Vulnerability |
| No dispara | Jade Stars · Life Steal |
| Lo reducen | Merulina y Warding Halo, que redirigen parte del daño antes |

- Refleja también mientras el jugador es invulnerable.
- Puede reflejar el daño propio de Recompense.
- La pasiva de Evensong (7 de Puncture) no reduce el daño reflejado.
- Aplicado con un arma secundaria, puede disparar Secondary Fortifier.
- *The Fornax Ante* para *Manifold 90-BF* da a cada stack posterior al octavo un 10% de probabilidad
  de propagarse a 7 m, sólo en Fornax.

## Rend

| Stacks | 1 | 10 |
|---|---|---|
| Orbe de salud | 20% | 200% (2 orbes garantizados) |
| Orbe de energía | 5% | 50% |

Los stacks expiran por separado y uno nuevo no renueva a los demás.

- *The Fornax Ante* para *Lastbloom Lounge* duplica la probabilidad del orbe de energía, sólo en
  Fornax.

## Fuentes

- https://wiki.warframe.com/w/Damage/Bind_Damage · https://wiki.warframe.com/w/Damage/Marrow_Damage · https://wiki.warframe.com/w/Damage/Rend_Damage
- [`damage-types.md`](damage-types.md) · [`damage-physical.md`](damage-physical.md) · [`damage-unique.md`](damage-unique.md) · [`status-effects.md`](status-effects.md)
