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
- **Alcance:** corte parcial. No afirma paridad con el corpus completo, no cubre los iconos de
  habilidades (#101) ni la entrega conjunta de JSON e imágenes hacia `Project/`.

### Pruebas

`pnpm run test:images` (`node --test`): offline, con imágenes sintéticas generadas en memoria, `fetch`
inyectado y un servidor HTTP en `127.0.0.1`; verifican dimensiones y píxeles decodificados. Incluye pruebas
de la CLI pública (salida, stderr, exit code, no sobrescribir, Sonar omitida). Las dos pruebas de la
cadena real (jpeg/png) **fallan visiblemente** si faltan los binarios nativos de `imagemin`
(`jpegtran`, `pngquant`); se ejecutan en Docker.

Dependencias nuevas: `sharp`, `imagemin`, `imagemin-jpegtran`, `imagemin-pngquant` (versiones fijadas
en el lock y usadas en la comparación de la muestra con `warframe-items`).
