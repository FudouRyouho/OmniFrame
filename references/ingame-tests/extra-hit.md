# Extra Hit — Toxic Lash frente al golpe que la dispara

> Rol: tests in-game sobre **qué hereda un Extra Hit** (Toxic Lash) del golpe de melee que lo dispara, y
> cuántas veces entra Roar en cada paso.
> Fuente de verdad de: la relación `Toxic Lash ÷ golpe` y `tick ÷ Toxic Lash` (empírico).
> Última actualización: 2026-12-26
>
> **Confirma:** `wiki/warframes/saryn/toxic-lash.md` — el bucket del emisor entra una vez en el golpe, dos
> en Toxic Lash y tres en su tick. Extiende [`damage-buckets.md`](damage-buckets.md) Test 7, que lo había
> medido sin Extra Hit (una vez en el golpe, dos en el tick).
> **Abierto:** contra Scaldra, Toxic Lash rinde el doble que la fórmula, y contra Infestation y Grineer no (Tests 3 a 6) → [`pending.md`](pending.md) §P-11.
> Pasa también con Melee Influence ([`melee-influence.md`](melee-influence.md) Test 1), con los mismos dos factores.

Fórmula bajo prueba, con `fuerza` = Ability Strength y `emisor` = `1 + Roar`:

```
Toxic Lash = golpe sin matriz × 0,6 × fuerza × emisor
tick       = Toxic Lash × 0,5 × (1 + Σ Toxin) × emisor × (1 + Σ status damage)
```

**Método:** números leídos cuadro a cuadro de videos a 60 fps. Todo se mide en **cocientes entre el golpe y
su propia Toxic Lash**: lo que ya está en el golpe (mods, Condition Overload, crítico, reparto entre
objetivos) se cancela en la división.

## Build (todas las tiradas)

- **Saryn Prime:** Roar por Helminth (30 % base), Toxic Lash rango 3, Molt Augmented, Precision Intensify,
  cuatro Tauforged Emerald de Toxin (+45 % cada uno) y uno de Corrosive (+2 stacks).
- **Dual Ichor:** Primed Pressure Point, Condition Overload, Primed Fever Strike rango 9 (+150 % Toxin),
  Volcanic Edge, Galvanized Elementalist, Berserker Fury, Primed Reach, Discipline's Merit; riven con +144,2 %
  Cold y +263,2 % Critical Chance; arcano Melee Duplicate; Ronin's Rush, Orokin Reach y Absolute Valor.
- **Hoja del arma:** Impact 87,5 · Puncture 50,7 · Slash 207,2 · Heat 337,1 · Viral 1869,2 · total 2551,6 ·
  crítico 90,8 % a 3x · status 78,4 %.
- Golpes normales, sin modo Incarnon y **sin compañero**.

---

## Test 1 — ¿Cuántas veces entra Roar? → **1 en el golpe, 2 en Toxic Lash** (2026-12-26)

**Enemigo:** Charger 230 (Infestation, sin armadura, vulnerable a Slash y Heat).

| # | Roar | Fuerza | Golpe | Toxic Lash | Cociente |
|---|---|---|---|---|---|
| a | no | 205 % | 14317 | 16138 | 1,127 |
| b | no | 205 % | 12244 | 13805 | 1,127 |
| c | 90 % | 210 % | 27204 | 59631 | 2,192 |
| d | 90 % | 210 % | 23266 | 50994 | 2,192 |
| e | 90 % | 210 % | 13602 | 29810 | 2,192 |

| Razón `c / a` | Medido | Es |
|---|---|---|
| golpe | **1,9001** | `1,90` → Roar entra **una** vez |
| Toxic Lash | **3,695** | `1,90² × 210/205 = 3,698` → Roar entra **dos** veces |

**Contra la fórmula:** la vulnerabilidad del Charger (×1,5 sobre Slash y Heat) sube el golpe ×1,107 y no toca
a Toxic Lash. Da `0,6 × 2,05 / 1,107 = 1,111` y `0,6 × 2,10 × 1,90 / 1,107 = 2,163`. Lo medido queda entre 1,3 y
1,4 % arriba en los dos casos. No se explica.

## Test 2 — El tick → **Roar entra una tercera vez** (2026-12-26)

| Enemigo | Roar | Toxic Lash | Tick | Cociente | Fórmula |
|---|---|---|---|---|---|
| Charger 230 | no | 16138 | 72620 | **4,500** | `0,5 × 2,5 × 3,6 = 4,500` ✅ |
| Eximus Scaldra 230 | 86,9 % | 51339 | 431813 | **8,411** | `4,5 × 1,869 = 8,411` ✅ |
| Eximus Scaldra 230 | 86,9 % | 35308 | 296981 | **8,411** | ídem ✅ |
| Eximus Scaldra 230 | 86,9 % | 12845 | 108042 | **8,411** | ídem ✅ |
| Eximus Scaldra 230 | 86,9 % | 14624 | 123004 | **8,411** | ídem ✅ |

`3,6 = 1 + 0,80 (Galvanized Elementalist) + 4 × 0,45 (fragmentos)`: **los fragmentos de Toxin suman con el
status damage del arma**, no multiplican.

El HUD muestra Roar 87 %; el 86,9 % sale de la fuerza en ese momento.

## Test 3 — Eximus Scaldra → **no cierra** (2026-12-26)

**Enemigos:** varios Eximus Scaldra 230. Roar 86,9 %, fuerza 199,7 %, sin Magnetic ni Corrosive.

| Golpe | Color | Estados del golpe | Toxic Lash | Cociente |
|---|---|---|---|---|
| 22495 | amarillo | Viral | 102677 | 4,564 |
| 11247 | amarillo | Heat, Viral | 51339 | 4,565 |
| 2812 | amarillo | Heat | 12845 | 4,568 |
| 21718 | amarillo | Slash, Viral | 99140 | 4,565 |
| 3206 | blanco | Slash, Viral | 14624 | 4,561 |
| 5413 | naranja | Viral | 35308 | **6,523** |
| 13743 | naranja | Slash | 89625 | **6,522** |

**Esperado:** `0,6 × 1,997 × 1,869 = 2,240`.

- Blancos y amarillos: **×2,04** sobre lo esperado, sea cual sea el estado que lleve el golpe.
- Naranjas: **×2,91** sobre lo esperado, o sea **×1,429** sobre los amarillos.
- El tick de estas mismas Toxic Lash cierra exacto (Test 2): lo que sobra está **entre el golpe y Toxic Lash**.

## Test 4 — Scaldra Dedicant, con y sin Roar → **el sobrante no es Roar ni es de los Eximus** (2026-12-26)

**Enemigo:** Scaldra Dedicant 230. **No es Eximus**, pero tiene Overguard propio (22 en el códice), armadura 500
y salud 2000; vulnerable a Impact y Corrosive, resistente a Gas. Golpes con el Overguard entero.

| Roar | Fuerza | Golpe | Color | Estados | Toxic Lash | Cociente | Fórmula | Sobra |
|---|---|---|---|---|---|---|---|---|
| no | 208,1 % | 25564 | amarillo | Viral | 65457 | 2,561 | 1,249 | **×2,051** |
| no | 208,1 % | 51127 | amarillo | Heat | 130915 | 2,561 | 1,249 | **×2,051** |
| no | 208,1 % | 12782 | amarillo | Impact | 32729 | 2,561 | 1,249 | **×2,051** |
| no | 208,1 % | 1598 | amarillo | Slash | 4091 | 2,560 | 1,249 | **×2,050** |
| no | 208,1 % | 5261 | naranja | Slash, Viral | 19248 | 3,659 | 1,249 | **×2,930** |
| 90,4 % | 211,5 % | 48684 | amarillo | Viral | 241230 | 4,955 | 2,417 | **×2,051** |
| 90,4 % | 211,5 % | 6938 | blanco | Puncture, Slash | 34387 | 4,956 | 2,417 | **×2,051** |
| 90,4 % | 211,5 % | 93719 | naranja | Viral | 663407 | 7,079 | 2,417 | **×2,929** |

- **Sobra lo mismo con Roar y sin Roar**: Roar no entra de más.
- **Aparece sin ser Eximus.**
- Los naranjas vuelven a rendir **×1,429** sobre los amarillos, igual que en el Test 3.

## Test 5 — El mismo Dedicant, ya sin Overguard → **sobra ×2,00** (2026-12-26)

Dos golpes seguidos al mismo enemigo, sin Roar, fuerza 208,1 %. El marco blanco de Overguard ya no está en la barra.

| Golpe | Color | Viral en el enemigo | Toxic Lash | Cociente | Fórmula | Viral que suma el golpe | Sobra |
|---|---|---|---|---|---|---|---|
| 7681 | blanco | 1 → 2 stacks | 21634 | 2,817 | 1,249 | `2,25 / 2,00 = 1,125` | **×2,005** |
| 9678 | amarillo | 2 → 3 stacks | 26922 | 2,782 | 1,249 | `2,50 / 2,25 = 1,111` | **×2,005** |

- **El sobrante sigue sin Overguard**: no depende de esa capa.
- **Contra la salud, el Viral del golpe ya cuenta para su propia Toxic Lash**, stack por stack. Es lo mismo que
  se ve contra el Charger; contra Overguard, donde Viral no amplifica, no aparece.

## Test 6 — Arid Butcher → **sin doble, y tiene armadura** (2026-12-26)

**Enemigo:** Arid Butcher 230 (Grineer), sin Overguard, vulnerable a Impact y Corrosive. El códice que se
capturó es el del Butcher: armadura 5, salud 50. La fórmula ya divide por la vulnerabilidad a Impact (×1,017).

| Roar | Fuerza | Golpe | Estados | Toxic Lash | Cociente | Fórmula | Primer Viral | Sobra |
|---|---|---|---|---|---|---|---|---|
| no | 220,6 % | 4935 | Slash | 6548 | 1,327 | 1,301 | — | ×1,020 |
| no | 220,6 % | 59221 | Viral | 157162 | 2,654 | 1,301 | ×2 | ×1,020 |
| no | 220,6 % | 2740 | Viral | 7268 | 2,653 | 1,301 | ×2 | ×1,019 |
| 94,5 % | 225,2 % | 57607 | Viral | 303558 | 5,270 | 2,584 | ×2 | ×1,020 |
| 94,5 % | 225,2 % | 6210 | Heat | 16058 | 2,586 | 2,584 | — | **×1,001** |
| 94,5 % | 225,2 % | 3105 | Viral | 16058 | 5,172 | 2,584 | ×2 | **×1,001** |

- **La fórmula cierra** entre 0 y 2 %, con y sin Roar: **la armadura no causa el doble**.
- **El primer Viral vuelve a duplicar a Toxic Lash**, exacto: es el mismo resultado que contra el Charger.
- No apareció ningún golpe naranja, con la misma probabilidad de crítico que contra los Scaldra.

**Límite:** la armadura base del Butcher es 5 y la del Scaldra Dedicant, 500. Un efecto que sólo aparezca con
mucha armadura no queda descartado, aunque un ×2 exacto no se parece a algo que dependa de la cantidad.

---

**Resumen por enemigo**, con el Viral ya descontado:

| Enemigo | Facción | Armadura | Sobra |
|---|---|---|---|
| Charger | Infestation | no | ×1,01 |
| Arid Butcher | Grineer | poca | ×1,00 a ×1,02 |
| Scaldra Dedicant, sin Overguard | Scaldra | mucha | **×2,00** |
| Scaldra Dedicant, con Overguard | Scaldra | mucha | **×2,05** |
| Eximus Scaldra, con Overguard | Scaldra | mucha | **×2,04** |

**Cómo se lee la barra:** la salud va adentro y el Overguard es el marco blanco que la rodea. El tramo verdoso
que los va rompiendo es el DoT que ya se está comiendo la barra, no daño ya recibido.

## Otras lecturas

- **Toxic Lash hereda el crítico pero no el color.** Blanco y amarillo dan el mismo cociente, y sus números
  salen siempre blancos.
- **Contra el Charger, el Viral del golpe ya cuenta para su propia Toxic Lash.** Golpe sin ícono de Viral:
  `14317 → 16138`. Mismo golpe con Viral: `14317 → 32276`, exactamente el doble. Con Roar: `27204 → 59631` y
  `27204 → 119262`. Contra Overguard no pasa (Tests 3 y 4); contra salud sí (Test 5).
- **Melee Duplicate:** en crítico amarillo, Toxic Lash aparece dos veces con el mismo número; en blanco y
  naranja, una. El número del golpe no se repite.
