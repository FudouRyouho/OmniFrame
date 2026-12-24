---
Estado: "activo"
Rol: "Arquitectura del pipeline de datos: flujo, modelo de 4 pilares y build pipeline"
Impacto_ID: "D-Pipeline-Arch"
Fidelidad_Fisica: "Project/scripts/"
Fecha_de_creacion: "2026-03-21"
Fecha_de_actualizacion: "2026-12-23"
---

# Pipeline — Arquitectura

## 1. Flujo del dato

```text
Public Export + wiki + snapshot local de Enemy.json
  → omniframe-items (raw en disco + enriquecimiento al cargar)
  → omniframe-items/generate (normalización y armado)
  → overrides (manual SSoT en public/data/*.override.json)
  → JSON estático (Project/public/data/*.json; contrato en omniframe-items/types/dataset.ts)
  → carga + hidratación (puerto "0" → DataRegistry)
  → UI (domains/*)
```

Trail concreto en código:

```
omniframe-items (cosecha previa; enriquecimiento con datos locales al cargar)
  → generate-data.ts (elige el destino) → omniframe-items/generate (normalization/* + runtime-data-artifacts.ts)
  → JSON (public/data/*.json) + overrides (public/data/*.override.json)
  → puerto "0" DataSource (BrowserAdapter fetch / NodeAdapter fs; instancia compartida browserSource)
      ├→ DataRegistry (cache + hidratación display + merge de overrides)
      │     → useItems (shared/hooks/data/) → useItemsFilters (domains/equipment/hooks/) → UI
      └→ loadEngineData → engine (StaticHydrator)
```

El puerto "0" (`DataSource`) es el único seam que varía por runtime; alimenta **dos**
consumidores desde la misma instancia cacheada (`browserSource`): display vía `DataRegistry`
y el motor vía `loadEngineData`. Detalle del puerto y sus decisiones en OQ-DATA-9 / `DC-OQ-DATA-12`.

### El vínculo dato↔imagen

Corre por fuera del trail de arriba y **se rompe en silencio**, así que tiene su propia vigilancia:

```
imageName (cosecha propia, mutado por dedupImageNames)
  → image_name en public/data
  → get-img.mjs --clean  descarga de DE según el manifest versionado → public/images (flat)
  → resolveLocalImageUrl(image_name) = /images/<image_name>   ← la URL la produce la presentación
```

El dataset **no lleva campo `image`**: lo inyecta `hydrateImageFromImageName` en `DataRegistry`.

La unión es por **nombre de archivo exacto**, y ese nombre lo decide la fuente. Si cambia de esquema,
el JSON apunta al vacío y la UI muestra un hueco sin que nada avise — ya pasó con el swap del fork a
upstream pristino, y duró un mes. Por eso `generate-data` avisa con `reportImageAssetCoverage` si falta
correr `get:img`, y `get:img` lista las referencias que quedaron sin imagen.

**Un nombre, una imagen.** Si dos ítems de una misma categoría comparten basename con distinta textura,
`dedupImageNames` numera el segundo renombrado; si aun así un nombre apunta a dos texturas, `get:img` no
elige ninguna y lo informa.

**La fuente es el snapshot del manifest** (`omniframe-items/sources/de-export-manifest.json`), que
`build:raw` renueva junto con el raw: si quedara atrás, los ítems nuevos no tendrían imagen. `get:img` guarda lo descargado en
`omniframe-items/.image-cache` (ignorado por git): la primera corrida baja todo y las siguientes sólo lo
que cambió. Si DE falla usa la copia guardada y lo informa; sin copia, sale con error.

⚠️ `public/images` está gitignored. En un clon nuevo hace falta `pnpm run generate:data`, que corre
las dos mitades y necesita red para las imágenes; `generate:data:json` escribe los JSON y **no** las
sincroniza. Los iconos de los perks Incarnon todavía no se descargan: no están en DE (#142).

**Las habilidades se unen por el último segmento de la ruta.** DE las publica bajo cada warframe
(`Ninja/Abilities/GlaiveAbility`) y `ability-stats.override.json` las agrupa en
`PowersuitAbilities/GlaiveAbility`. `get:img` y `DataRegistry` resuelven esa diferencia; la ruta exacta tiene
prioridad.

### Comandos

| Comando | Qué hace |
|---|---|
| `pnpm run generate:data` | normalización y JSON + imágenes desde DE |
| `pnpm run generate:data:json` | sólo los JSON — **no** toca `public/images` |
| `pnpm run get:img` | sólo las imágenes, contra los JSON ya generados |
| `pnpm run audit:data` | salud de los 4 pilares taxonómicos y números imposibles en los artefactos; falla si encuentra algo |
| `pnpm run verify:abilities` · `verify:polarity` | conformidad de `ability-stats.override.json` / normalización de polaridad |

Los comandos de la tabla se ejecutan desde `Project/` y **no vuelven a cosechar**. La cosecha se ejecuta antes, desde `omniframe-items/`, con `pnpm run build:raw` (raw) y `pnpm run build` (wiki complementaria). Esa etapa corre en el host y consulta el Public Export y la wiki. Para los requisitos que todavía aporta el clon, ver [OQ-DATA-16](../../governance/open-questions.md#oq-data-16).

La instalación y la generación de JSON no requieren el clon. El script opcional
`Project/scripts/archive/generate-mod-overrides.mjs` y las pruebas históricas de paridad sí lo requieren.

## 2. Reglas centrales

- la normalización de **formato** ocurre en build time
- la normalización de **presentación** ocurre en runtime
- la UI no procesa ni convierte datos
- el pipeline automático NO toca overrides manuales — esos se integran en fase de resolución posterior

## 3. Modelo de 4 Pilares

Implementado y verificado en `omniframe-items/generate/normalization/entities.ts`. Cada item del dataset es taxonomizado por 4 ejes determinísticos:

| Pilar | Significado | Materialización |
|---|---|---|
| **`domain`** | El "qué soy" — contexto de alto nivel | Mapeo prioritario de `category` sobre `productCategory` para resolver colisiones de companions modulares |
| **`kind`** | El "cómo opero" — especialización funcional | Heurística basada en `uniqueName` para diferenciar `moa`, `hound`, `pet`, `sentinel` |
| **`family`** | El "a quién me parezco" — linaje y rasgos | Inyección de tags (`robotic`, `beast`, `prime`, `kuva`, `tenet`) persistidos en el artefacto final |
| **`stats`** | El "qué tengo" — datos numéricos | Bloque `stats` normalizado para consumo por el Engine |

**Reglas:**
- El pipeline determinista puebla estos campos basándose en origen + reglas centralizadas, ignorando inconsistencias de la fuente original (`raw.category`).
- El campo `category` original se conserva **solo para trazabilidad raw**, no para lógica de negocio.

**Deuda activa:**
- Refactor del Hydrator del Engine para consumir el bloque `stats` directamente — pendiente.

## 4. Build pipeline (`omniframe-items/generate`)

| Dónde | Qué hace |
|---|---|
| `omniframe-items/generate/` | Normaliza el raw, arma los datasets y los escribe donde le indiquen. No importa nada de `Project/` ni conoce los overrides |
| `Project/scripts/generate-data.ts` | Elige el destino (`public/data`) y suma lo que depende de la app: datos faltantes contra los overrides, informe de cambios y cobertura de imágenes |

`generateDatasets(outDir)` transforma el raw en datasets consumibles por el Resolver. El build raw usa código local derivado de upstream y copia el fósil de enemigos desde `omniframe-items/snapshots/Enemy.json`; su procedencia y SHA-256 constan en `omniframe-items/THIRD_PARTY_NOTICES.md` y su reemplazo queda en #99. Los tipos de compatibilidad también son locales: `@wfcd/items` no es dependencia instalada del workspace.

### Responsabilidades

1. **Mapeo fiel**: respeta la estructura canónica del dataset base
2. **Normalización determinista**: convierte formatos crudos (porcentajes, snake_case) a contratos del Engine
3. **Modularización**: delega limpieza de taxonomías específicas a módulos en `omniframe-items/generate/normalization/` (polaridad, armas, arcanos, etc.)
4. **Generación de artefactos**: produce los JSON, que la app recibe en `Project/public/data/`

### Reglas de operación

- **Desacoplamiento**: el pipeline automático NO toca `*.override.json`. Los overrides se integran posteriormente.
- **Determinismo**: no se inyecta conocimiento manual ni se completan mecánicas desde evidencia externa. Si no es derivable de la fuente, no pertenece a `generate-data`.
- **Observabilidad**: reporta valores desconocidos o gaps de normalización para asegurar integridad de datos.
- **Un dato faltante no detiene la generación**: se informa con nombre y sigue. Sólo la detienen un override
  ilegible, un dataset vacío o una cosecha de la wiki que no llegó; en esos casos no se escribe nada.

### Audit reports — tracking de sincronización fuente↔override

`generate-data.ts` produce `Project/data/audits/source-change-report.json` (baseline **committeado**; el resto de `Project/data/` es local, gitignored). Por cada ítem generado captura:

- **`lastSourceUpdate.versionTag`** — la versión del último parche del ítem, extraída de sus `patchlogs` (`"Update 40.2"` → `"40.2"`) = *cuándo tocó el juego este ítem por última vez*.
- **`sourceFingerprint`** — hash sha256 del contenido canónico → detecta cambios de valor (independiente del formato de escritura).
- **`delta`** entre el run anterior y el actual: `newItems`, `changedFingerprint`, `changedLastSourceUpdate`, `unchangedItems`, y `removedNames` con los ítems que la fuente dejó de traer. Responde *"¿se tocó algo viejo o solo se añadió nuevo?"* — `changedFingerprint === 0 && newItems > 0` = solo altas.
- **`dataGaps`** — lo que falta hoy, con nombre: overrides cuyo ítem o ataque ya no existe y habilidades sin
  ficha o sin stats. No depende de la corrida anterior, y como el archivo está versionado, un faltante nuevo aparece en
  el diff. Cada uno necesita su issue.

**Cobertura:** el audit cubre **8 de los 9** artefactos generados (warframes, weapons, mods, arcanes, companions, archwing-weapons, vehicles, enemies). `passives.json` queda **deliberadamente fuera**: `passivesDb` es un `Record` keyed por path, no un array de ítems con `sourceFingerprint`, y no encaja en `buildAuditEntries`. Un cambio en passives **no lo detecta el delta** — punto ciego conocido y aceptado.

**Rol:** es la mitad-fuente de la detección de **staleness override↔pipeline** — cuando la fuente actualiza un ítem que tiene override manual, ese override queda sospechoso de estar viejo. El **puente a overrides no existe** aún (los `*.override.json` no llevan sello de versión) → es el gate vivo de `OQ-DATA-9`. Es **detección, no mutación**: señala qué revisar, nunca toca overrides automáticamente.

> **Formato de salida:** `writeJson` emite **pretty (2 espacios) + newline final** → regenerar produce diffs **solo-contenido**. Como `sourceFingerprint` es format-independiente (ver arriba), la elección de formato no afecta el tracking, solo la legibilidad del diff.

## Documentos relacionados

- [`ability-pipeline.md`](ability-pipeline.md) — pipeline específico de ability stats (`apply-ability-md.ts`)
- [`companion-compatibility.md`](companion-compatibility.md) — semántica de `compatName` jerárquico
- [`../../domains/source/`](../../domains/source/) — las fuentes ajenas que alimentan este pipeline, y su [catálogo de gaps](../../domains/source/gaps.md)
- [`../rules/overrides.md`](../rules/overrides.md) — gobernanza del SSoT manual
