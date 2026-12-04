---
Estado: "referencia"
Rol: "El repo de WFCD como fuente: qué aporta, qué copiamos de su maquinaria, qué sigue leyéndose del clon y qué re-cosechamos por fuera"
Impacto_ID: "D-Source-WFI"
Fidelidad_Fisica: "omniframe-items/"
Fecha_de_creacion: "2026-04-22"
Fecha_de_actualizacion: "2026-12-04"
---

# `warframe-items` (WFCD) — el intermediario

Repo de la comunidad que consume el [Public Export](public-export.md) y lo parsea a `data/json/*`.
Vive clonado en `OmniFrame/warframe-items` (gitignored), apuntando a **`WFCD/warframe-items`
pristino** — no a un fork. Es a la vez **repositorio de datos** y **maquinaria de build**, y esas
dos facetas se usan de forma distinta: el build propio ya no importa ni ejecuta su código (ver
§Anatomía), pero sigue leyendo datos del clon.

## Qué aporta

Sobre el export crudo, el parser agrega la capa que hace el dato usable: merge de fuentes,
categorización (`Primary`/`Secondary`/`Melee`/`Mods`/…), `patchlogs` (de donde sale el `versionTag`
que alimenta el audit), `compatName`, y el scrape de wikia para thumbnails y drops.

**No aporta versión citable:** su `package.json` publica `0.0.0-dev`. Por eso el catálogo de
[`gaps.md`](gaps.md) ancla cada entrada a una prueba de reproducción y no a un número.

## Lo que la promoción a pristino nos costó

El proyecto venía de un **fork de un upstream viejo** cuyo `build/wikia/scrapers/*` enriquecía el
dato con campos que hoy el `master` de WFCD **ya no produce**: `weaponClass` en armas,
`upgradeTypes[]`/`maxRank`/`isFlawed`/`modClass` en mods, `playstyle`/`progenitor`/`subsumed` en
warframes, más taxonomía de clase, versión y vault.

Ese enriquecimiento **no era del fork** — era maquinaria del upstream de entonces, que el rewrite a
TypeScript removió. Por eso el swap a pristino fue un breaking change, no un refresh: la respuesta es
**re-cosechar** esos campos por nuestra cuenta.

## La cosecha propia: `omniframe-items`

`omniframe-items/` genera el raw con código local derivado de upstream y baja módulos Lua del wiki
para enriquecerlo al cargar. El fósil de enemigos sigue viniendo del clon:

```text
Public Export → omniframe-items/harvest → raw → loader → generate-data.ts → Project/public/data
Clon warframe-items → Enemy.json fósil ────────→ raw
Wiki → cosecha complementaria ─────────────────→ loader
```

La maquinaria Lua es genérica: `getLuaData(url)` baja cualquier `Module:X/data?action=edit` y
`convertLuaDataToJson` lo pasa a JSON. Agregar un módulo que upstream ignora es un scraper nuevo con
la misma receta — así nacieron los de habilidades, arcanos, mods, warframes, armas y **enemigos**
(`EnemyScraper`, que cubre el agujero de [`gaps.md`](gaps.md) §G-2).

El merge es **fill-if-missing** y por nombre en el caso de enemigos; los criterios de resolución y
las colisiones detectadas están en
[`../../data/schemas/enemy/schema.md`](../../data/schemas/enemy/schema.md).

<a id="anatomía-de-su-build-por-qué-se-puede-orquestar-desde-afuera"></a>

## Anatomía de su build y qué toma de él el build propio

El build de upstream son ~30 líneas de orquestación en `build/build.ts` más módulos (`scraper` para
el fetch, `parser` de 1435 líneas). `build.ts` no exporta su clase (`new Build(); void build.init()`
al final), así que su pegamento —`applyCustomCategories`, `dedupImageNames`, `saveJson`— no se puede
importar sin disparar el build entero de upstream.

El build propio (`omniframe-items/build/raw-build.ts`) **no importa ni ejecuta código del clon**:

- **La capa-1 vive en `omniframe-items/harvest/`**, una copia derivada de `warframe-items/build/`
  (procedencia y licencia en `THIRD_PARTY_NOTICES.md`). `scraper`, `parser` y `hashManager` son
  derivados recortados (sin components, ducats ni drops); el resto son copias fieles salvo la cabecera
  de procedencia, y `harvest/fidelity.test.ts` lo contrasta contra el original. Como el parser es
  derivado de upstream, sus bugs de derivación se heredan, y por eso G-1 se corrige *después* del
  parseo ([`gaps.md`](gaps.md) §G-1).
- **El pegamento de `Build` se copió a mano** en `raw-build.ts`: `applyCustomCategories`,
  `dedupImageNames` y `saveJson`. `saveImages` y `updateReadme` no se corren.
- **El estado incremental es propio.** `bootstrapHarvestData` crea `harvest/data/` (ignorado por git)
  con el caché de hashes y el `All.json` previo que el código absorbido lee al importarse; el caché
  que lee el loader vive en `omniframe-items/data/cache/.export.json`. Ya no se escribe en el
  directorio del clon.
- **`failedImage` es una lista propia** (`build/failed-images.ts`), porque la producía `saveImages`,
  que no corremos; un test la contrasta con el `warnings.json` del clon cuando éste existe.
- **Qué sigue saliendo del clon:** el fósil `data/json/Enemy.json` que `raw-build.ts` copia tal cual
  (ver [`gaps.md`](gaps.md) §G-2), los tipos prestados de `@wfcd/items` en `index.d.ts`, y
  `data/img`, que lee el flujo de imágenes (`get-img.mjs`). `diff:raw` y `census` también lo leen
  como referencia upstream, y los tests de fidelidad/equivalencia lo comparan cuando está presente.
- **La clase `Items` de upstream no es re-apuntable** (`dirname(fileURLToPath(import.meta.url))`, sin
  parámetro) y exige satélites propios (`require('data/cache/.export.json')` sin try/catch). Por eso
  escribimos loader propio (`omniframe-items/index.mjs`): lee nuestro layout, toma `.export.json` con
  fallback y ya no depende de `i18n.json` (que el control de acción dejó de emitir). A cambio, Project
  no cambia una línea. El enriquecimiento de la cosecha wiki se aplica **al cargar** (`enrichItems`),
  no se materializa en el raw: el fósil de `Enemy.json` se emite sin modificar y se enriquece en el
  loader, no se reemplaza.
- Métricas: origin alcanzable en ~450 ms; el fetch de recursos ~158 MB. El build completo tarda
  ~5 min — lo domina la descarga de los 15 idiomas.

## Dependencias estáticas sin auditar

Dos activos de upstream que el proyecto lee del clon y que **envejecerían en silencio** igual que
`Enemy.json` si WFCD dejara de publicarlos:

- `data/json/Enemy.json` — el fósil que `raw-build.ts` copia (ver [`gaps.md`](gaps.md) §G-2).
- `data/img` — 605 MB, lo que lee `get-img`.

Ninguno tiene hoy un tripwire que avise si se congelan. `failedImage` ya no es dependencia: es la
lista propia de `build/failed-images.ts`, que se mantiene a mano.
