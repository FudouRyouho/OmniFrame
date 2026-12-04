# Snow Globe — Frost (habilidad 3)

> Estado: activo
> Rol: la mecánica de Snow Globe — su fórmula de Health, los valores por rank y que el Health es de una entidad desplegada
> Fuente de verdad de: que la fórmula es **idéntica** a la de Iron Skin · el cap de 1.000.000 recasteable · la sinergia con la pasiva de Frost · qué cambia el augment *Cold Front* (Update 44)
> No usar para: el modelado hacia el motor
> Última actualización: 2026-11-27
> Fuente: https://wiki.warframe.com/w/Snow_Globe · https://wiki.warframe.com/w/Update_44:_Iceblade_of_Narin
> Fuente actualizada: 2026-11-13
> Raw: snow-globe.wikitext · ../../sources/update-44.wikitext

## La misma fórmula que Iron Skin

```
Modified Health = { Base Health + Armor Multiplier × [Frost's Base Armor × (1 + Base Armor Bonus) + Additional Armor] } × (1 + Ability Strength) + Absorbed Damage
```

Compará con Iron Skin (`../rhino/iron-skin.md`):
```
Overguard = ([Base Overguard + (Armor Multiplier × Total Armor)] × Ability Strength) + Absorbed Damage
```

**Estructuralmente idéntica** — mismo bracket `(Base + Mult×TotalArmor) × Strength + Absorbed`. Solo
cambian los números y el recurso de salida (Health de un objeto desplegado, no Overguard del
warframe). La misma forma exacta aparece también en Icy Avalanche (parcial).

## El Health no es de Frost — es del globo

Aunque la fórmula sea idéntica a la de Iron Skin, **el recurso de salida no vive en la misma
entidad**. Iron Skin da Overguard a Rhino, que es quien castea. **Snow Globe crea un objeto
desplegado** —el globo— y el Health es de ese objeto, no de Frost. Es una entidad efímera y separada
del warframe.

## Valores por rank

| Rank | 0 | 1 | 2 | 3 (max) |
|---|---|---|---|---|
| Base Health | 1500 | 2500 | 3000 | **3500** |
| Armor Multiplier | — | — | — | **5x** (no varía por rank en la wiki, fijo) |
| Break damage | 50 | 100 | 125 | **150** |
| Invulnerability duration | 1s | 2s | 3s | **4s** |

- Los enemigos que entran a un globo formado reciben un estado Cold **cada 3 s** (la tabla de la
  página lo expresa como 0.33 por segundo); al romperse, **3** Cold más.
- Cap: **1.000.000** de health combinado, recasteable dentro del propio globo — mismo patrón de
  acumulación con tope que Light Verse, pero sobre Health y sobre el objeto, no sobre el warframe.
- Sinergia: la pasiva de Frost da **+50 armor por enemigo con Cold status en rango** — y como la
  fórmula lee el armor total, ese bonus entra al mismo bracket.

## Augment: Cold Front

El parche de la Update 44 ([`update-44.wikitext`](../../sources/update-44.wikitext)) introduce
*Cold Front* para Snow Globe, con tres efectos:

- **El globo queda adjunto a Frost**, en vez de quedar desplegado en el punto de cast.
- **Con un radio menor**, y sube la movilidad de Frost (*Parkour Velocity*). Por eso puede equiparse
  también en la ranura Exilus.
- **Cada kill sobre un enemigo congelado suma un 4% a la Health del globo.**

El detalle por rank del mod vive en su propia página, no capturada todavía. La página de Snow Globe
**no menciona** el augment.

## Fuentes

- https://wiki.warframe.com/w/Snow_Globe
- https://wiki.warframe.com/w/Update_44:_Iceblade_of_Narin
- [`../../Rhino/Iron-Skin/Iron-Skin.md`](../rhino/iron-skin.md) — misma fórmula, otro recurso/entidad
