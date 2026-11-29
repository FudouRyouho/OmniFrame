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
    brusco hay que revisarlo y retirarlo a mano. No hay sincronización de overrides ni integración con el audit o la wiki.
- **Alcance:** corte parcial. No afirma paridad con el corpus completo, no cubre los iconos de
  habilidades (#101) ni la entrega conjunta de JSON e imágenes hacia `Project/`.

### Pruebas

`pnpm run test:images` ejecuta las pruebas del productor y de la caché: offline, con imágenes sintéticas generadas en memoria, `fetch`
inyectado y un servidor HTTP en `127.0.0.1`; verifican dimensiones y píxeles decodificados. Incluye pruebas
de la CLI pública (salida, stderr, exit code, no sobrescribir, Sonar omitida). Las dos pruebas de la
cadena real (jpeg/png) **fallan visiblemente** si faltan los binarios nativos de `imagemin`
(`jpegtran`, `pngquant`); se ejecutan en Docker.

Dependencias nuevas: `sharp`, `imagemin`, `imagemin-jpegtran`, `imagemin-pngquant` (versiones fijadas
en el lock y usadas en la comparación de la muestra con `warframe-items`).
