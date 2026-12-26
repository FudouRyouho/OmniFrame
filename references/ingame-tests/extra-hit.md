# Extra Hit — Toxic Lash frente al golpe que la dispara

> Rol: tests in-game sobre **qué hereda un Extra Hit** (Toxic Lash) del golpe de melee que lo dispara, y
> cuántas veces entra Roar en cada paso.
> Fuente de verdad de: la relación `Toxic Lash ÷ golpe` y `tick ÷ Toxic Lash` (empírico).
> Última actualización: 2026-12-26
>
> **Confirma:** `wiki/warframes/saryn/toxic-lash.md` — el bucket del emisor entra una vez en el golpe, dos
> en Toxic Lash y tres en su tick. Extiende [`damage-buckets.md`](damage-buckets.md) Test 7, que lo había
> medido sin Extra Hit (una vez en el golpe, dos en el tick).
> **Abierto:** el Test 3 no cierra con la fórmula → [`pending.md`](pending.md) §P-11.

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

## Otras lecturas

- **Toxic Lash hereda el crítico pero no el color.** Blanco y amarillo dan el mismo cociente, y sus números
  salen siempre blancos.
- **Contra el Charger, el Viral del golpe ya cuenta para su propia Toxic Lash.** Golpe sin ícono de Viral:
  `14317 → 16138`. Mismo golpe con Viral: `14317 → 32276`, exactamente el doble. Con Roar: `27204 → 59631` y
  `27204 → 119262`. Contra los Eximus no pasa.
- **Melee Duplicate:** en crítico amarillo, Toxic Lash aparece dos veces con el mismo número; en blanco y
  naranja, una. El número del golpe no se repite.
