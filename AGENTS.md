# Reglas de Agente — OmniFrame

Reglas globales del proyecto. Las específicas de cada carpeta viven en su propio `AGENTS.md`; el
índice de abajo dice cuándo leerlas.

## Índice de reglas por carpeta

**Antes de trabajar en una de estas carpetas, LEER su archivo de reglas.** El harness sólo carga el
`AGENTS.md` del directorio actual y de sus padres, no los de las subcarpetas: si no se lee a mano,
las reglas no se aplican.

| Contexto | Leer antes de actuar |
|---|---|
| Archivos en `docs/` o cualquier `.md` | `docs/AGENTS.md` |
| Archivos en `Project/src/` o `Project/scripts/` | `Project/AGENTS.md` |
| Archivos en `references/` | `references/AGENTS.md` |
| Dudoso | Preguntar antes de actuar |

## Convención de idioma

Documentación, commits, comentarios e issues van **en español**. Los commits siguen Conventional
Commits con el asunto en prosa española que cuenta el porqué, por ejemplo
`docs(engine): siete afirmaciones nombraban una brecha que el refactor cerró`.

**El código se escribe en inglés:** variables, funciones, tipos, constantes y archivos de código. Vale
para todo identificador nuevo, también en un archivo que ya los tenga en español.

**Si el archivo que se está tocando tiene código en español, avisar al usuario y proponer pasarlo a
inglés en el mismo trabajo**, aunque no sea la tarea y sume diff: es un costo aceptado. Se hace con su
visto bueno y en un commit aparte, para que el cambio de nombres no tape el de comportamiento.

## Flujo de trabajo

**GitHub Issues es el backlog: "qué hacer".** El cuerpo del issue es donde vive el razonamiento
completo. `open-questions.md` es debate de arquitectura — ver `docs/AGENTS.md` §Frontera
`open-questions.md` ↔ GitHub Issues.

**La ejecución de una feature se sigue en `odd/tasks/<feature>.md`**, que referencia su issue `#N`. `odd/` es local (gitignored) y se espeja en Engram: no se commitea.

**Flujo:** rama por feature desde `master` → commits por unidad de trabajo → PR con `Closes #N` en la
descripción → merge commit (nunca squash: los commits llevan razonamiento) → borrar rama.

**Un dato faltante no frena el trabajo.** Se sigue con el resto, se documenta y se suma a su issue; si no hay
uno para ese tipo de dato, se crea con `data-gap`. Que falte el dato de una melee no detiene las melees.

**Labels:** `bug`, `enhancement`, `documentation` (default de GitHub) + `deuda-tecnica` (residuo,
decisión ya tomada sin documentar) + `data-gap` (hueco o inconsistencia de dato).

**`it.todo` no es tracker de "qué hacer" — Issues sí.** Para trabajo nuevo, el Issue nace primero,
con el razonamiento completo. El `it.todo` (si existe) es sólo el marcador técnico de que falta un
test: se recorta a lo mínimo + una cita `— #N`, sin duplicar la razón que vive en GitHub. Al cerrar el
issue, el `it.todo` se vuelve test real y el marcador desaparece con él.

## Qué exige detenerse y preguntar

Detenerse, presentar opciones y esperar autorización explícita antes de tocar:

- **Contratos core** (tipos y modelos compartidos).
- **Arquitectura** (capas, fronteras entre dominios, estructura de datos de ítem).
- **Docs SSoT** (`docs/` como fuente de verdad).

El resto (lógica de dominio, formato, metadata, lint) se ejecuta y se reporta qué cambió.

## Entorno

- **Workspace pnpm:** instalar desde la raíz con `pnpm install --frozen-lockfile` y la versión fijada en `package.json`. `Project/` y `omniframe-items/` comparten el lock; `warframe-items/` queda fuera del workspace y sólo sirve para verificaciones optativas contra upstream.
- Line endings: estrictamente LF.
- **Los tests corren en un contenedor limpio; el host corre el tooling sin dependencias.** La regla existe
  para no instalar *dependencias* en el host, no para prohibir ejecutar ahí: `validate:docs` y
  `references-layout.mjs` sólo usan Node y se corren en cualquiera de los dos.
- **Windows sin Docker usa el de otra máquina** por SSH, con `--host` (ver §Verificación). WSL queda
  descartado. Conectarse a un host remoto necesita la autorización del usuario.

## Documentos de referencia

- **`README.md` (raíz)** es el README público de GitHub — changelog simple, una entrada por versión, sin detalle técnico profundo. `Project/README.md` es sólo un orientador interno.
- **SSoT de decisiones abiertas:** `docs/governance/open-questions.md` — consultar ante cualquier cambio de arquitectura.

## Versionado

**Una sola versión para todo el repo.** `Project/` y `omniframe-items/` comparten número mientras la app sea
el único consumidor. `omniframe-items` tendría versión propia si lo consume otro, se publica o necesita
salir a otro ritmo; eso no exige separarlo en otro repositorio.

- **Cada versión es un milestone de GitHub**, con su criterio de cierre en la descripción. Los milestones son
  el roadmap: no hay otro documento que mantener.
- **Un issue nuevo no entra al milestone en curso**, salvo que rompa su criterio de cierre.
- **Mientras sea `0.x`:** cerrar un milestone sube el segundo número; un arreglo sobre una versión ya
  etiquetada sube el tercero.
- **Al cerrar un milestone:** `version` igual en ambos `package.json`, entrada en el `README.md` raíz y tag
  `vX.Y.Z` sobre `master`. El tag lo ordena el usuario.

## Memoria

El conocimiento del proyecto vive en Engram (proyecto `omniframe`) y cita los docs vivos; no se
guarda en archivos.

## Verificación — los comandos, y por qué estos

**Todos los gates binarios, en un contenedor limpio y con un solo exit code:**

```bash
node Project/scripts/verify.mjs                       # árbol de trabajo, Docker local
node Project/scripts/verify.mjs --host user@servidor  # Docker de otra máquina, por SSH
```

Sólo necesita Node y git en el host. Verifica los cambios sin commitear, y **avisa de los archivos sin
seguimiento porque no los incluye**: sumarlos con `git add`. `--ref <commit>` verifica un commit y
`--images` agrega las pruebas de imágenes de `omniframe-items`. `OMNIFRAME_VERIFY_HOST` fija el host. No
corre el lint, que no es binario.

Los gates por separado, para iterar. Se corren desde `Project/`, salvo el de layout. **Un comando que no se corre no verifica, y uno que
reporta verde sin mirar es peor que no correrlo**: por eso cada uno lleva acá su alcance real.

| Comando | Qué verifica | Gate |
|---|---|---|
| `pnpm test` | los tests de `omniframe-items` (contrato de fallos y cosecha wiki) y después la suite. `expected fail` y `todo` son gates abiertos **a propósito** — no son fallas | ✅ binario |
| `pnpm exec tsc -b --noEmit` | tipos de los **tres** proyectos (app · node · scripts) | ✅ binario |
| `pnpm run validate:docs` | frontmatter, links, `@SSoT`, hashes, citas a OQ cerrada, tamaño de dominio | ✅ binario |
| `node Project/scripts/references-layout.mjs` | layout de `references/wiki/`, raw hermano, marcas, fechas | ✅ binario |
| `pnpm exec vite build` | que la app se construya | ✅ binario |
| `python3 -m unittest discover -s Project/scripts/__tests__ -p 'test_*.py'` | los generadores de overrides en Python; se corre desde la raíz | ✅ binario |
| `pnpm run audit:data` | integridad de los datasets — sólo si se tocó `public/data/` | ✅ binario |
| `pnpm exec eslint .` | lint | ⚠️ **no binario** — hay errores preexistentes en la UI (`no-explicit-any`). Se compara **contra baseline**, no contra cero |

🔴 **`pnpm exec tsc --noEmit` sin `-b` NO VERIFICA NADA.** `tsconfig.json` es solution-style (`"files": []`
\+ `references`), así que sin build-mode tsc no compila un solo archivo y **sale limpio siempre**.
Comprobado inyectando `const x: number = "no soy un número"` en `@core`: silencio total, y
`tsc -b --noEmit` lo reporta. Si un protocolo o un doc vuelve a nombrar la forma sin `-b`, es un
error, no una variante.

⚠️ **`pnpm run check` (`tsc -b --noEmit && eslint .`) sale `exit=1` siempre** por la deuda de lint de
arriba, así que **no sirve como gate binario** — usar los comandos por separado.

## Cuando hay drift (doc vs código)

- ¿Afecta la tarea actual? → Detenerse y preguntar, sin importar el scope.
- ¿No afecta? → Registrar `⚠️ deuda` y continuar.

Al debatir, citar el doc o contrato en conflicto.

## Reglas duras

- Nunca eliminar anchors: `[vX.X.X]`, corchetes de control, IDs únicos.
- Orden de prioridad: `reduce_chaos → close_drift → traceability → write_code`
