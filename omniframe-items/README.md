# omniframe-items — piloto de armas (#102)

`build/weapons-pilot.mjs` corre el generador real de `Project` sobre una **copia aislada en `/tmp`**, compara el `weapons.json` resultante con una referencia explícita y deja un **candidato para revisión humana**. Es experimental: no migra overrides ni tipos compartidos, no fija política de producto ni reemplaza nada real.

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

**Si el generador falla** (exit ≠ 0, señal o timeout de 120 s) su salida capturada se guarda antes de abortar en `generator.stdout.log` y `generator.stderr.log` (modo 0600) dentro de la corrida y el error cita ambas rutas; no hay `result/`. Ante desbordamiento esos archivos están **truncados** (al alcanzar 8 MiB, con holgura de un bloque) y el error lo dice. El error distingue exit ≠ 0, señal, timeout (`WEAPONS_PILOT_GENERATOR_TIMEOUT_MS`, entero positivo en ms, por defecto 120000; pensado para pruebas), fallo de spawn y desbordamiento; el diagnóstico se rotula «capturado (no garantiza completitud)» con cualquier exit ≠ 0 (un 137 puede ser un SIGKILL oculto tras el wrapper `tsx`; no se afirma lo contrario), «PARCIAL» tras timeout/señal/fallo de spawn y «TRUNCADO» tras desbordamiento; nunca «completo». Los logs se escriben como bytes exactos (aunque no sean UTF-8); si no se pueden guardar, el error lo dice y **no** cita diagnóstico. En éxito, `report.json → generator` decodifica como UTF-8 (`decoding`) y `lossless:false` indica que se reemplazaron bytes inválidos (los bytes exactos no se conservan). Límites: pueden contener datos sensibles que el generador imprima, por eso viven sólo en el scratch privado (el piloto no los copia a otra parte; el error sólo cita rutas); no se garantiza completitud si el piloto muere por SIGKILL antes de escribirlos. Los IDs del reporte (`diff.*Changes`) usan objetos sin prototipo: un ID `__proto__` se conserva como clave propia.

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
| 2 | Error de etapa (`ERROR [etapa]: …`) | nada (el scratch se conserva) |

El reporte compara el corpus completo: IDs añadidos/quitados, ataques añadidos/quitados/cambiados y campos distintos por arma. Esas diferencias **se informan, no se clasifican** como destructivas; sólo la política decide el bloqueo. `result/` se publica con un único `rename` de directorio: una interrupción no deja resultado parcial (puede quedar `work/` o `.staging/`).

## Probar (Docker offline, entradas readonly)

La suite usa `/input-project`, `/input-items` y `/workspace/Project/node_modules`; por eso debe ejecutarse en Docker y no hay un script `npm test` para el host. Desde la raíz del checkout, indicá la ruta absoluta de un `omniframe-items` con cosecha local y una imagen ya construida con las dependencias del `Dockerfile` del proyecto. La cosecha no está versionada.

```bash
ITEMS_CON_COSECHA=/ruta/absoluta/a/omniframe-items
IMAGEN=imagen-local-con-dependencias
docker run --rm --network none --read-only --tmpfs /tmp:exec,size=3g \
  --mount "type=bind,src=$PWD/omniframe-items,dst=/pilot,readonly" \
  --mount "type=bind,src=$PWD/Project,dst=/input-project,readonly" \
  --mount "type=bind,src=$ITEMS_CON_COSECHA,dst=/input-items,readonly" \
  "$IMAGEN" node --test /pilot/build/weapons-pilot.test.mjs
```

Cubre éxito, pérdida protegida, referencia ausente, candidato obsoleto, interrupción (SIGKILL), política/symlinks/`--out-root` rechazados y el generador real sobre `/input-project`, con las entradas intactas en cada caso.

## Límites

- **Candidato obsoleto:** se detecta si la referencia, el override, la política o el generador cambian antes de publicar (se relee y compara hash). Un cambio posterior, o dentro de esa ventana, **no se detecta** (TOCTOU); no hay locks ni garantía frente a escritores concurrentes.
- **Interrupción (SIGKILL):** `result/` nunca queda parcial, pero matar el piloto **no mata al generador hijo**: puede seguir escribiendo en `work/` (su copia) hasta terminar o agotar sus 120 s. Las entradas no se tocan; el scratch hay que limpiarlo a mano.
- **Carreras sin cubrir:** un archivo cambiado y restaurado entre dos recorridos, o un cambio en `--modules`/`node`, pasa inadvertido; el manifiesto sólo ve el estado al inicio, tras la copia y justo antes de publicar.
- **El generador es código confiado, no confinado:** corre con los permisos del proceso y puede escribir en cualquier parte escribible del sistema de archivos (en Docker: todo el contenedor), no sólo en su copia. Lo que protege las entradas reales es el **montaje `readonly`** y un scratch privado, no el JavaScript del piloto. Usar siempre `--network none --read-only` con `/tmp` como único espacio escribible.
- **`--out-root`:** se valida (propio, 0700, bajo `/tmp`) una vez; si alguien con permisos puede cambiarlo o reemplazarlo después, la comprobación no lo impide.
- **Sin autenticidad ni seguridad:** los hashes vinculan bytes locales; `provenance: not-authenticated`. `--modules` se confía. Los symlinks se rechazan al copiar, pero la comprobación no es una barrera contra cambios concurrentes.
- No comprueba imágenes (no ejecuta `get:img`) ni paridad con producción más allá del JSON serializado; el reporte lo lista en `notChecked`.
- El candidato no es una aprobación ni autoriza reemplazar `public/data/weapons.json`: eso requiere una decisión posterior.
