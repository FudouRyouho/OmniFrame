# omniframe-items — piloto de armas (#102)

`build/weapons-pilot.mjs` es el **orquestador** de cuatro etapas independientes (ver «Etapas independientes»). Corre el generador real de `Project` sobre una **copia aislada en `/tmp`**, compara el `weapons.json` resultante con una referencia explícita y deja un **candidato para revisión humana**. Es experimental: no migra overrides ni tipos compartidos, no fija política de producto ni reemplaza nada real.

## Invocación

```text
node build/weapons-pilot.mjs --project DIR --items DIR --modules DIR \
  --baseline FILE --override FILE --policy FILE --out-root DIR
node build/weapons-pilot.mjs --help
```

| Opción | Qué es |
|---|---|
| `--project` / `--items` | Checkout de `Project` y de `omniframe-items` (con la cosecha local). Se copian; no se modifican. |
| `--modules` | `node_modules` con `tsx/dist/cli.mjs` y `omniframe-items/node_modules`; se enlazan sin instalar. Si falta alguno: `ERROR [modules]`, sin crear nada. **Confiado, no autenticado.** |
| `--baseline` | `weapons.json` de referencia. **Obligatorio**: sin él, error `[baseline]`. |
| `--override` | `weapon-stats.override.json`. Sólo **referencia de bytes**: se hashea como señal de integridad; con el generador **actual** no lo lee ni influye en el candidato (otro generador podría hacerlo); no se evalúa su corrección. El reporte lo declara en `override`. |
| `--policy` | Política **explícita**: `{"protected":[ruta,…]}`. Obligatoria. |
| `--out-root` | Directorio propio, modo 0700, bajo `/tmp`. Cada corrida crea allí `weapons-pilot-XXXX/`. |

Todas las opciones son obligatorias, sin repetidos ni desconocidos. No hay ruta de salida libre: no se acepta escribir en el checkout.

## Entradas identificadas (manifiesto)

El reporte incluye `sources.project` y `sources.items`: lista ordenada `{path, sha256}` de **todos los archivos regulares realmente copiados** (cubre ruta y contenido; **no** directorios vacíos ni modos/permisos) (se excluyen exactamente `.git`, `images` y `node_modules`, a cualquier profundidad, igual que la copia), conteo y un SHA-256 raíz determinista. El manifiesto se calcula sobre la fuente, se comprueba contra la copia (si difieren, error `[isolation]`) y se recalcula antes de publicar: si `project`, `items`, la referencia, el override, la política o el generador cambiaron, `ERROR [stale]` y no hay candidato. `trusted` declara lo **no** verificado: `node_modules`, `node` y `tsx` (ni hasheados ni autenticados).

## Salida del generador

`stdout` y `stderr` del generador se guardan **íntegros** en `report.json → generator` (también si sale con 0) y el piloto imprime sus tamaños. No se interpretan: avisos como los spreads sin receptor son observaciones a investigar, no pérdida demostrada ni motivo de bloqueo. Se capturan hasta 8 MiB; si la salida lo excede, `ERROR [generator]` (sin candidato) en vez de truncarla.

**Si el generador o un paso de la cosecha posterior a su ejecución falla** (exit ≠ 0, señal, timeout de 120 s, desbordamiento, sin `weapons.json`, JSON inválido o con claves duplicadas, fuentes obsoletas, fallo al publicar la cosecha) su salida capturada se guarda, desde un **único punto** del código, antes de abortar en `generator.stdout.log` y `generator.stderr.log` (modo 0600) dentro de la corrida y el error cita ambas rutas; no hay `result/`. **Fuera de la cosecha** (el orquestador, con la cosecha ya publicada: baseline o política que cambian al releerse en `check`/`judge`, o un fallo al publicar `result/`) no se escriben `generator.*.log`: la salida del generador sigue íntegra en `harvest/candidate.json` (`generator.stdout`/`stderr`) dentro del scratch conservado; el error de obsolescencia cita el scratch, pero un error no controlado al publicar `result/` no cita ruta alguna y puede dejar `.staging/`. Ante desbordamiento esos archivos están **truncados** (al alcanzar 8 MiB, con holgura de un bloque) y el error lo dice. El error distingue exit ≠ 0, señal, timeout (`WEAPONS_PILOT_GENERATOR_TIMEOUT_MS`, entero positivo en ms, por defecto 120000; pensado para pruebas), fallo de spawn y desbordamiento; el diagnóstico se rotula «capturado (no garantiza completitud)» con cualquier exit ≠ 0 (un 137 puede ser un SIGKILL oculto tras el wrapper `tsx`; no se afirma lo contrario), «PARCIAL» tras timeout/señal/fallo de spawn y «TRUNCADO» tras desbordamiento; nunca «completo». Los logs se escriben como bytes exactos (aunque no sean UTF-8); si no se pueden guardar, el error lo dice y **no** cita diagnóstico. En éxito, `report.json → generator` decodifica como UTF-8 (`decoding`) y `lossless:false` indica que se reemplazaron bytes inválidos (los bytes exactos no se conservan). Límites: pueden contener datos sensibles que el generador imprima, por eso viven sólo en el scratch privado (el piloto no los copia a otra parte; el error sólo cita rutas); no se garantiza completitud si el piloto muere por SIGKILL antes de escribirlos. Los IDs del reporte (`diff.*Changes`) usan objetos sin prototipo: un ID `__proto__` se conserva como clave propia.

## Política (fixture explícito, no decisión de producto)

Cada ruta es una lista de propiedades o selectores `{"key":"unique_name","value":"ID"}` que deben identificar **un único** elemento de un array. Ejemplo:

```json
{"protected":[[{"key":"unique_name","value":"ID"},"stats","attacks",{"key":"name","value":"NOMBRE"}]]}
```

Todo JSON leído (referencia, override, política y `weapons.json` generado) se valida y rechaza **claves duplicadas a cualquier profundidad**, incluidas las escapadas (`"k"` = `"\u006b"`), las de objetos dentro de arreglos y `__proto__`: `ERROR [etapa]: clave duplicada …`, sin candidato.

Falla cerrado (exit 2): claves extra, rutas vacías, selector ambiguo, ruta ausente en la referencia, `unique_name` o nombre de ataque duplicados.

## Resultado

| Exit | Significado | Contenido de `<corrida>/result/` |
|---|---|---|
| 0 | Sin pérdida protegida: candidato **listo para revisión humana** | `weapons.json`, `report.json` |
| 3 | Un dato protegido se perdió o cambió | sólo `report.json` (sin candidato) |
| 2 | Error de etapa (`ERROR [etapa]: …`) | sin `result/` (validación previa: nada se crea; tras el spawn: scratch y logs del generador conservados) |

El reporte compara el corpus completo: IDs añadidos/quitados, ataques añadidos/quitados/cambiados y campos distintos por arma. Esas diferencias **se informan, no se clasifican** como destructivas; sólo la política decide el bloqueo. `result/` se publica con un único `rename` de directorio: una interrupción no deja resultado parcial (puede quedar `work/` o `.staging/`).

## Etapas independientes

Cada etapa es una CLI pública de `build/weapons-stages.mjs` (`npm run stage:weapons -- <etapa> …`). **Ninguna invoca a otra**: reciben artefactos explícitos (directorios), **revalidan sus hashes** al consumirlos y publican un directorio nuevo `weapons-<etapa>-XXXX/<etapa>/` en `--out-root` (propio, 0700, bajo `/tmp`; sin otra ruta de salida, así que no escriben en el checkout ni en el override). Un artefacto de entrada debe ser un directorio real (no symlink) con exactamente sus archivos regulares; cualquier otra cosa, o un hash que no coincide, es `ERROR [etapa]` (exit 2) sin crear nada. La publicación es un `rename` atómico de `.staging/`; no sobrescribe.

| Etapa | Invocación | Recibe | Publica | Exit |
|---|---|---|---|---|
| `harvest` | `node build/weapons-stages.mjs harvest --project DIR --items DIR --modules DIR --out-root DIR` | fuentes explícitas | `harvest/candidate.json` (procedencia: hashes de fuentes y generador, salida del generador, `trusted`) + `harvest/weapons.json`; **emite el digest** SHA-256 de `candidate.json` | 0 · 2 |
| `check` | `… check --candidate DIR --candidate-digest SHA256 --baseline FILE --out-root DIR` | candidato + su digest + referencia | `check/check.json` (IDs, ataques, campos, `warnings`, `notChecked`) + copias `baseline.json` y `weapons.json` | 0 · 2 |
| `judge` | `… judge --check DIR --policy FILE --out-root DIR` | comprobación + política explícita | `judge/decision.json` (`ready-for-review` o `block`; vínculo por hash a check, candidato y referencia) | 0 · **3 bloqueo** · 2 |
| `seed` | `… seed --candidate DIR --candidate-digest SHA256 --decision DIR --out-root DIR` | candidato + su digest + decisión | `seed/seed.json` + `seed/weapons.json`: candidato aislado para revisión humana | 0 · **3 decisión `block`** (nada publicado) · 2 |

Salidas exactas (con `RUN` = el directorio `weapons-<etapa>-XXXX` creado):

```text
harvest  → candidato generado: RUN/harvest · sha256: … · digest: <SHA256 de candidate.json> · armas: N · [generador: stdout N bytes, stderr N bytes …] · procedencia: no autenticada; sin comparar ni decidir
check    → comparado: B armas de referencia vs C candidatas · informativo: +a -r ids, … · avisos: N · no comprobado: … · comprobación: RUN/check
judge    → decisión: ready-for-review (requiere revisión humana) · Decisión: RUN/judge/decision.json
           BLOQUEADO: N ruta(s) protegida(s) perdida(s) o cambiada(s). Decisión: RUN/judge/decision.json   (exit 3)
seed     → candidato aislado (requiere revisión humana, puede quedar obsoleto): RUN/seed/weapons.json
           BLOQUEADO [seed]: decisión 'block': no se entrega candidato   (stderr, exit 3)
```

- **Digest de metadatos (ancla):** `harvest` imprime `digest: …` (SHA-256 de los bytes completos de `candidate.json`); el llamador lo pasa **aparte** como `--candidate-digest` a `check` y `seed`, que lo comparan con los bytes leídos **antes** de interpretarlos (`candidate.json no coincide con el digest esperado (metadatos alterados o desvinculados)`). Así no puede editarse `generatorBytes`, la salida del generador o un hash de fuente para suprimir avisos sin que el ancla original lo detecte. Además se rechaza una salida del generador incoherente con `generatorBytes`. El orquestador lleva el digest en memoria; su CLI pública no cambia. Quien controle a la vez el artefacto **y** el digest puede fabricar un reemplazo coherente: sigue siendo `not-authenticated`.
- `judge` escribe `decision.json` con campos exactos; `seed` rechaza campos ausentes/extra o **contradictorios** (`ready-for-review` con pérdidas, `block` sin pérdidas, pérdidas fuera de la política). Una decisión coherente pero falsa (p. ej. editando a la vez decisión y pérdidas) no se puede detectar sin `check`: límite de no autenticación.
- `check` **no** interpreta diferencias como pérdida: un candidato que pierde un dato protegido sale con exit 0; sólo `judge` aplica la política.
- `seed` falla (exit 2) si el hash del candidato no es el de `decision.binding.candidateSha256` (`la decisión no corresponde al candidato`), y no entrega nada con decisión `block`.
- El **orquestador** (`pilot:weapons`) compone las mismas funciones en una corrida `weapons-pilot-XXXX/` que conserva un directorio por etapa (`harvest/`, `check/`, `judge/`, `seed/` salvo bloqueo) y `result/`; su CLI, mensajes, exit 0/2/3 y esquema de `report.json` no cambian. Detiene la cadena en el primer fallo y detecta obsolescencia de baseline/override/política/generador/fuentes igual que antes (más: si baseline o política leídos por `check`/`judge` ya no coinciden con los del inicio → `ERROR [stale]`).
- Una **política** (selectores `{key,value}`) sólo direcciona datos protegidos; no es un override ni lo lee. El override sigue siendo sólo lectura y nunca se evalúa su corrección.

### Contrato de errores (etapas y orquestador)

| Regla | Detalle |
|---|---|
| Salida de fallo | exit **2**, **una** línea `ERROR [etapa]: …` en stderr, sin traza, stdout vacío. Exit 3 sólo para el bloqueo legítimo de `judge`/`seed`/orquestador. |
| Frontera única | cada CLI (`cli()` de las etapas y `main` del orquestador, etapa `pilot`) convierte **cualquier** error no clasificado en `ERROR [etapa]: error no controlado: <mensaje en una línea>`, exit 2. Ya no se ignora ningún `ENOENT`. |
| Validar antes de crear | `--project`, `--items`, `--modules` (incl. `tsx/dist/cli.mjs` legible y `omniframe-items/node_modules` accesible), el generador, `--baseline`, `--override`, `--policy` y los artefactos de entrada se validan **antes** de crear scratch: un fallo de validación no deja nada en `--out-root`. |
| `--out-root` | no puede ser symlink (se comprueba con `lstat`), debe ser propio, 0700, bajo `/tmp` y con **acceso efectivo** de lectura/escritura/búsqueda (un 000 se rechaza con `ERROR [isolation]`). |
| Symlinks raíz | `--project`, `--items`, `--modules`, `--baseline`, `--override`, `--policy` y `--out-root` **no pueden ser symlink** (`ERROR [isolation]: --X no puede ser un symlink`). Antes se copiaba o se escribía a través del enlace, incluso dentro del origen. |
| Excepción pnpm | sólo se rechaza el **argumento raíz** de `--modules`: sus entradas internas (`tsx`, `tsx/dist/*`, `omniframe-items/node_modules`…) son symlinks de pnpm y se siguen permitiendo. |
| Argumentos (H) | en las CLI de etapa un argumento inválido/faltante es **una** línea (`…; ver --help`); el orquestador conserva su salida con el uso completo. |
| Fallo del generador o posterior | se conserva scratch y logs en todos los caminos **de la cosecha** posteriores al spawn (también si el generador salió con 0); los pasos del orquestador posteriores a la cosecha conservan la salida en `harvest/candidate.json`, sin `generator.*.log` (ver arriba). El error es `ERROR [etapa]: <causa>; scratch: RUN` + línea `diagnóstico …: stdout → …; stderr → …` (dos líneas, comportamiento previo y probado). Si los logs no se pueden escribir, el error lo dice (`no se pudieron guardar los logs…`) y no cita rutas. En éxito no se escriben logs (layout y reporte sin cambios). |
| Etapa del error no controlado | el orquestador atribuye un error no controlado a la última etapa iniciada (`harvest`, `check`, `judge`, `seed`, `result`); antes de iniciar etapas, `pilot`. |

**Symlinks en componentes ancestros:** sólo el componente final de cada argumento se rechaza si es symlink. Los symlinks de **ancestros** se siguen (lecturas); `--out-root` se resuelve con `realpath` y el resultado debe quedar bajo `/tmp`. La comprobación `accessSync` de `--out-root` es una defensa **redundante** (un `mkdtemp` sin permisos también falla con `ERROR [isolation]`).

**Lo que NO se exige (causa G, interpretación fijada en L8):** el piloto sólo valida lo que él mismo declara y lee (generador, `tsx/dist/cli.mjs`, `omniframe-items/node_modules`). No exige ficheros internos del generador (`project/public/**`, `items/data/**`): hacerlo sería inventar un contrato sobre `generate-data.ts`. Si faltan o son del tipo equivocado, el resultado es el del generador (éxito o `ERROR [generator]`/`ERROR [isolation]` con scratch conservado), nunca una traza. **Cambio intencional respecto al piloto previo:** ese piloto terminaba con un stack crudo (exit 1) ante entradas ilegibles o un `--out-root` 000, y aceptaba raíces symlink.

### Límites de confianza de las etapas

- Los hashes **vinculan bytes locales, no autentican**: quien pueda escribir un artefacto puede fabricar uno coherente (p. ej. una `decision.json` `ready-for-review` con el hash de un candidato). `provenance: not-authenticated` en todos.
- No hay protección frente a concurrencia: entre la revalidación y el uso (o el `rename`) puede cambiar un archivo (TOCTOU); un artefacto se lee con `lstat`+lectura, sin bloqueos.
- `seed` no es promoción: no existe política de promoción, no escribe en `Project/public/data` y su salida no autoriza reemplazar nada.
- Matar una etapa (SIGKILL) puede dejar `.staging/` (y, en `harvest`, `work/` y un generador huérfano) en el scratch, nunca un artefacto parcial bajo su nombre final; el scratch se limpia a mano.

## Probar (Docker offline, entradas readonly)

La suite usa `/input-project`, `/input-items` y `/workspace/Project/node_modules`; por eso debe ejecutarse en Docker y no hay un script `npm test` para el host. Desde la raíz del checkout, indicá la ruta absoluta de un `omniframe-items` con cosecha local y una imagen ya construida con las dependencias del `Dockerfile` del proyecto. La cosecha no está versionada.

```bash
ITEMS_CON_COSECHA=/ruta/absoluta/a/omniframe-items
IMAGEN=imagen-local-con-dependencias
docker run --rm --network none --read-only --tmpfs /tmp:exec,size=3g \
  --mount "type=bind,src=$PWD/omniframe-items,dst=/pilot,readonly" \
  --mount "type=bind,src=$PWD/Project,dst=/input-project,readonly" \
  --mount "type=bind,src=$ITEMS_CON_COSECHA,dst=/input-items,readonly" \
  "$IMAGEN" node --test /pilot/build/weapons-pilot.test.mjs /pilot/build/weapons-stages.test.mjs /pilot/build/weapons-stages-matrix.test.mjs
```

Cubre éxito, pérdida protegida, referencia ausente, candidato obsoleto, interrupción (SIGKILL), política/symlinks/`--out-root` rechazados y el generador real sobre `/input-project`, con las entradas intactas en cada caso. `weapons-stages-matrix.test.mjs` recorre por tabla (CLI pública, uid sin privilegios; se salta bajo root) la matriz entrada×fallo — ausente, sin permisos, tipo equivocado, symlink, fifo — de `harvest`, `check`, `judge`, `seed` y el orquestador contra el contrato de errores de arriba (≈7 s). `weapons-stages.test.mjs` cubre cada etapa sola (efectos exactos: sólo su directorio, sin etapa siguiente), entradas ausentes/alteradas/desvinculadas, decisión bloqueada, `--out-root` inseguro e interrupción al publicar.

## Límites

- **Candidato obsoleto:** se detecta si la referencia, el override, la política o el generador cambian antes de publicar (se relee y compara hash). Un cambio posterior, o dentro de esa ventana, **no se detecta** (TOCTOU); no hay locks ni garantía frente a escritores concurrentes.
- **Interrupción (SIGKILL):** `result/` nunca queda parcial, pero matar el piloto **no mata al generador hijo**: puede seguir escribiendo en `work/` (su copia) hasta terminar o agotar sus 120 s. Las entradas no se tocan; el scratch hay que limpiarlo a mano.
- **Carreras sin cubrir:** un archivo cambiado y restaurado entre dos recorridos, o un cambio en `--modules`/`node`, pasa inadvertido; el manifiesto sólo ve el estado al inicio, tras la copia y justo antes de publicar.
- **El generador es código confiado, no confinado:** corre con los permisos del proceso y puede escribir en cualquier parte escribible del sistema de archivos (en Docker: todo el contenedor), no sólo en su copia. Lo que protege las entradas reales es el **montaje `readonly`** y un scratch privado, no el JavaScript del piloto. Usar siempre `--network none --read-only` con `/tmp` como único espacio escribible.
- **`--out-root`:** se valida (propio, 0700, bajo `/tmp`) una vez; si alguien con permisos puede cambiarlo o reemplazarlo después, la comprobación no lo impide.
- **Entrada ilegible:** un subdirectorio o archivo de `--project`/`--items` que no se puede leer (p. ej. permisos) da `ERROR [isolation]: no se puede leer RUTA: EACCES…` (exit 2, sin salida ni scratch), tanto en `harvest` como en el orquestador. Es una mejora intencional: el piloto previo terminaba con un stack crudo de Node (exit 1).
- **Sin autenticidad ni seguridad:** los hashes vinculan bytes locales; `provenance: not-authenticated`. `--modules` se confía. Los symlinks se rechazan al copiar, pero la comprobación no es una barrera contra cambios concurrentes.
- No comprueba imágenes (no ejecuta `get:img`) ni paridad con producción más allá del JSON serializado; el reporte lo lista en `notChecked`.
- El candidato no es una aprobación ni autoriza reemplazar `public/data/weapons.json`: eso requiere una decisión posterior.
