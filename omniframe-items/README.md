# omniframe-items

Capa de cosecha de OmniFrame sobre `warframe-items` (ver OQ-DATA-16).

## Imágenes de ítems desde DE — piloto (#100)

`build/image-assets.mjs` produce las imágenes que los datasets ya generados nombran en `imageName`,
descargándolas de PublicExport de DE y procesándolas con la cadena `sharp` → `imagemin`
(`jpegtran` / `pngquant`, calidad 0.2–0.4, la misma de `warframe-items`).

```sh
node build/image-assets.mjs --manifest <manifest.json> --dataset <Warframes.json> [--dataset …] --out <dir>
pnpm run images:pilot -- --help
```

- **Entradas explícitas, sin valores por defecto:** el manifest de DE (array o `{"Manifest": […]}`) y
  uno o más datasets; se leen `imageName` (camelCase) o `image_name` con `unique_name` (JSON normalizado, snake_case) de
  ítems, `components` y `abilities`. `--base-url` cambia el
  origen (por defecto `https://content.warframe.com/PublicExport`).
- **Salida explícita y aislada:** escribe `<dir>/<imageName>` con los nombres basename actuales; no
  reescribe `image_name`. Nunca sobrescribe, mueve ni limpia: lo que ya existe se conserva y se
  informa como `existing`. No depende de `Project/` ni lo toca.
- **Sólo entradas inequívocas.** El resto se reporta en el JSON de stdout, sin elegir ni perder nada
  en silencio:
  - `collisions`: un mismo `imageName` con distintas `textureLocation` (los siete casos conocidos de
    L4), o con otro ítem del mismo nombre sin entrada en el manifest (`unresolvedUniqueNames`): es
    ambiguo y no se descarga hasta resolverlo con evidencia en un corte posterior.
  - `missing`: ítems con `imageName` sin entrada en el manifest.
  - `skipped`: `SonarAugment.jpg` (excluida: procedencia y redistribución no verificadas) e imágenes
    propias (`blueprint.png`, `arcane.png`, `missing.png`).
  - `rejected`: `imageName` que no es un basename seguro.
  - `failed`: descarga o procesado fallidos (sin archivo parcial). Es lo único que da código de salida 1.
- **Caché opcional del productor (`--cache <dir>`, T6):** directorio propio y distinto de `--out`
  (`index.json` + `blobs/<sha256>`). Sin la opción nada cambia (mismo reporte, sin `cached`/`fallback`/`cacheInvalid`).
  - `--cache` y `--out` no pueden ser el mismo directorio ni estar anidados (en ningún sentido; se comparan
    rutas físicas con symlinks resueltos y se rechazan symlinks rotos). Se valida antes de crear o escribir
    nada y antes de cualquier red. No se contemplan sistemas de archivos que ignoran mayúsculas ni hardlinks.
  - Una copia se reutiliza sin red sólo si su huella SHA-256 recalculada coincide, decodifica por completo
    y coinciden la `textureLocation`, la **fuente** (`--base-url` normalizada: origen + ruta sin barra final) y
    el **procesador** (`sharp@0.35.3+imagemin@7.0.1+imagemin-jpegtran@8.0.0+imagemin-pngquant@10.0.0`, calidad
    0.2–0.4; una prueba lo contrasta con `package.json`). Con `--cache` la URL base no puede llevar credenciales,
    query ni fragmento (se rechaza, para no registrar secretos). Por API, un `process` inyectado exige
    `processorId` explícito. Si no, se informa en
    `cacheInvalid` (`huella-no-coincide`, `blob-ausente`, `no-decodifica`, `entrada-malformada`) y se vuelve a la fuente.
  - Una imagen nueva se valida y su blob se escribe antes de reemplazar el índice (de forma atómica);
    nunca se borra ni limpia nada de la caché.
  - Si la fuente falla (red, HTTP o procesado) y hay una copia previa válida, se usa y se reporta en
    `fallback` (`requestedTextureLocation`, `usedTextureLocation`, huella, error) y con un aviso en stderr
    («respaldo previo»). **No se afirma que esté anticuada**: sólo que no se pudo obtener la pedida. Sale con
    código 0; sin copia previa válida es `failed` (código 1).
  - Sólo se reutilizan copias hechas por el propio productor; un `--out` con archivos previos sigue sin tocarse ni
    consultarse. Un `index.json` ilegible o desconocido (`entries` debe ser un objeto de objetos) aborta sin reescribirlo.
  - Un único productor por caché: `.lock` (mkdir atómico). Si existe, se aborta sin tocar nada; tras un cierre
    brusco hay que revisarlo y retirarlo a mano. No hay sincronización de overrides ni integración con el audit.
- **Respaldo wiki (opcional):** `--wiki-data <json>` (array explícito de candidatos `{uniqueName, name, icon|image}`) y
  `--wiki-api <url>` (sólo para pruebas; por defecto la wiki inglesa de Warframe). DE va primero; la wiki sólo se usa si
  el ítem no tiene entrada DE o su descarga/procesado falla, y con `--cache` una copia DE previa válida se conserva
  **antes** que la wiki (la wiki ni se consulta). Si la wiki sustituye a una descarga DE fallida, el reporte
  lleva `deFailure` (p. ej. `HTTP 503`, sin URL) **solo** con el fallo DE de esa ejecución (no se repite el de ejecuciones anteriores). Sin entrada en el manifest, una copia DE previa válida también va antes que la wiki (reporte `fallback` con `requestedTextureLocation: null`). Sin entrada DE, si la wiki no aporta imagen nueva (falla, sin candidato, ambigua o contradictoria) se conserva la última copia wiki validada en `fallback` (registro con `usedOrigin`, `wikiTitle`, `sha256` e `identityAtCapture` del blob guardado; no se afirma antigüedad ni un fallo DE inexistente) y la causa sigue en `wikiUnresolved`; un archivo ya existente en `--out` no se sobrescribe. Si la caché no puede guardar algo, se informa en `cacheErrors` sin tratarlo como descarga fallida. Los nombres de archivo con `|` se rechazan. Se elige el `uniqueName` exacto
  (igualdad de ID, no prueba de identidad semántica) o, si no, el `name` exacto **único** (identidad no confirmada);
  por nombre no se usa un candidato cuyo ID es de otro ítem del dataset ni un nombre compartido por varios ítems; con 2+ candidatos o una colisión de `imageName` no se elige ninguno y se informa en `wikiUnresolved`. Sonar sigue
  excluida y la salida conserva `image_name`. El reporte añade `wiki` y `wikiUnresolved`; el reporte
  separa **dos registros**: el *registro entregado* (`written`/`cached`/`fallback`) describe solo el blob guardado (`wikiTitle`, `sha256`,
  `identityAtCapture` = `id-exacto` | `no-confirmada` | `desconocida`, histórica e inmutable) y se construye desde la entrada de caché, sin evidencia
  actual; `wikiCandidates[]` describe solo el candidato de esa ejecución (`candidateTitle`, `evidence` = `id-exacto` |
  `nombre-unico-no-confirmado` | `ambigua-o-contradictoria` | `sin-datos`, `outcome` = `descargado` | `no-escrito` (el destino ya existía: no se entregó nada y `relation` es `sin-entrega`) | `descarga-fallida` | `ambiguo` | `sin-candidato`,
  `relation` = `mismo-archivo` | `otro-archivo` | `sin-candidato` | `sin-entrega`, por comparación de títulos; `sin-entrega` = hay candidato y no se entregó nada; con colisión de varios `uniqueName` sin entrada DE hay un elemento por `uniqueName`). Una entrada de caché con clave `wiki:` y sin `origin` (índice v1 antiguo) se trata como wiki con `identityAtCapture: desconocida` (salvo `identity` heredado), sin reescribir el índice, de modo que la evidencia de un candidato nuevo nunca
  se atribuye a la copia previa. Con `--cache` la entrada del
  índice (v1) guarda `origin: "wiki"` e `identityAtCapture` y se reutiliza sin red; un índice anterior con `identity` se lee como esa
  evidencia al capturar, sin migrarlo ni reescribirlo, y sin información queda `desconocida`. Si la evidencia actual es ambigua,
  contradictoria o falta, se conserva la copia previa verificada y se reportan ambos registros; no se elige imagen nueva. La salida del
  procesador se valida (decodificación) antes de escribir o guardar. La URL del archivo (imageinfo) debe
  tener el mismo origen que el API, sin credenciales ni fragmento, y no se siguen redirecciones. La fecha de
  carga de la wiki no se interpreta como antigüedad. Sin estas opciones el comportamiento no cambia.
- **Niveles de identidad y vigencia (T9; S13, S14):** el hash de salida (sha256 del blob procesado) sólo es **integridad**: cambia entre
  entornos aunque la imagen sea la misma y no prueba que la imagen cambiara. La identidad usa **referencia + píxeles de origen**: cada blob nuevo
  guarda en la caché `pixels: { sha256, width, height }` (RGBA decodificado del origen, calculado antes del procesador; independiente del procesador,
  del contenedor y de los metadatos). Con `--cache`, cada entrega (`written`/`cached`/`fallback`) añade `change` respecto a la entrada previa del mismo
  `imageName`: `reference` = `sin-previa` | `igual` | `nueva` (textureLocation DE o título wiki) | `sin-referencia` (no se pidió ninguna referencia con la cual comparar) y `pixels` = `sin-previa` | `identicos` | `distintos` |
  `no-comprobado`. Un sufijo DE nuevo con los mismos píxeles es `nueva`/`identicos`; un cambio de procesador con el mismo origen es `igual`/`identicos`;
  un índice v1 sin `pixels` da `no-comprobado` y no se migra (sólo se guardan `pixels` en blobs nuevos). Un acierto de caché no consulta la fuente:
  `cached` lleva `freshness: "no-comprobada"` (no se afirma vigencia; DE puede servir otro contenido bajo el mismo sufijo). Un `fallback` lleva
  `change: { reference: "nueva", pixels: "no-comprobado" }` (se pidió otra referencia y no se compararon píxeles), o `reference: "sin-referencia"` si no se pidió ninguna (p. ej. el ítem ya no está en el manifest).
  **`--revalidate`** (requiere `--cache`) descarga igualmente los aciertos y compara los píxeles de origen: `freshness: "revalidada"` y `change.pixels` =
  `identicos` (se entrega el blob previo: registro `cached`) o `distintos` (la descarga nueva es la verdad actual: se procesa, se guarda con sus
  `pixels` y se entrega: registro `written` con `freshness: "revalidada"` y `change: { reference: "igual", pixels: "distintos" }`, nunca `cached`). Si la descarga de revalidación falla, o responde OK pero el origen **no decodifica** como imagen (p. ej. una página HTML), se entrega la copia de caché con `freshness: "no-comprobada"` y `revalidationError` (sin afirmar vigencia). Los `pixels` guardados solo cuentan si son válidos (sha256 de 64 hex en minúscula y ancho/alto enteros positivos); si no, la comparación es `no-comprobado`.
- **Snapshot del manifest DE (T8):** `pnpm run snapshot:manifest [-- --out <archivo> --index-url <url> --base-url <url>]` descarga
  `index_en.txt.lzma`, localiza `ExportManifest.json!<hash>`, descarga el manifest y guarda en `sources/de-export-manifest.json`
  la lista `uniqueName → textureLocation`. Sirve de **trazabilidad histórica en git**: permite ver cuándo cambió realmente el
  manifest y qué cambió (`git log`/`git diff` sobre ese archivo). Formato: línea 1 `{"manifestHash":"!00_…","source":"<url>","entries":N}`
  y una entrada `{"uniqueName","textureLocation"}` por línea, ordenadas por `uniqueName` por unidades de código (no por locale),
  LF y newline final; no lleva fechas ni nada no determinista, así que el mismo manifest en otro orden da un archivo byte-idéntico.
  Si el contenido no cambia **no se reescribe** (mtime e inode intactos; reporte `unchanged`); si cambia, escritura atómica y reporte
  `updated` con `added`/`removed`/`changed` (mismo `uniqueName` con otro `textureLocation`) y `previousUnreadable` (líneas
  ilegibles del snapshot previo que el diff no pudo comparar: los conteos no las ocultan). Un manifest que no parsea como JSON
  (p. ej. caracteres de control sueltos) se rechaza; nunca se limpia para forzar el parseo. Entradas inválidas (sin
  `uniqueName`/`textureLocation` string, `uniqueName` repetido con `textureLocation` distinto) o descarga fallida → exit 1 y el
  archivo previo queda intacto. Es un registro del manifest, no una afirmación sobre las imágenes.
- **Alcance:** corte parcial. No afirma paridad con el corpus completo, no cubre los iconos de
  habilidades (#101) ni la entrega conjunta de JSON e imágenes hacia `Project/`.

### Excepciones locales

`--exceptions <json>` acepta un array o `{"exceptions":[{"imageName","file","sha256","provenance"}]}`. Las declaraciones se verifican antes de escribir o usar red: archivo legible, SHA-256 coincidente, imagen decodificable y formato compatible. Sonar sigue excluida. El hash acredita solo integridad frente al valor aportado, no autenticidad, derechos ni identidad; la procedencia es declarada.

El orden es DE, caché DE válida, wiki, excepción declarada y copia previa. Las excepciones entregadas llevan `origin: "excepcion"`, `identityAtCapture: "declarada"` y procedencia; no se guardan en caché. Las no usadas se reportan en `exceptionsUnused` con `resuelto-por-de`, `resuelto-por-wiki` o `destino-existente`. Este último también cubre una carrera al escribir: se conserva el destino sin atribuirle procedencia.

### Pruebas

`pnpm run test:images` ejecuta las pruebas del productor, de la caché, del respaldo wiki, del snapshot del manifest y de los niveles de identidad: offline, con imágenes sintéticas generadas en memoria, `fetch`
inyectado y un servidor HTTP en `127.0.0.1`; verifican dimensiones y píxeles decodificados. Incluye pruebas
de la CLI pública (salida, stderr, exit code, no sobrescribir, Sonar omitida). Las dos pruebas de la
cadena real (jpeg/png) **fallan visiblemente** si faltan los binarios nativos de `imagemin`
(`jpegtran`, `pngquant`); se ejecutan en Docker.

Dependencias nuevas: `sharp`, `imagemin`, `imagemin-jpegtran`, `imagemin-pngquant` (versiones fijadas
en el lock y usadas en la comparación de la muestra con `warframe-items`).
