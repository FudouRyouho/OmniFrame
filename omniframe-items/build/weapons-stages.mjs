// weapons-stages.mjs — cuatro etapas INDEPENDIENTES del piloto de armas (#102): harvest · check · judge · seed.
// Experimental, no es API productiva. Cada etapa es una CLI pública (`node weapons-stages.mjs <etapa> …`) que recibe
// artefactos explícitos, revalida sus hashes y escribe sólo un directorio nuevo en un --out-root privado bajo /tmp.
// Ninguna etapa invoca a otra: las encadena weapons-pilot.mjs (orquestador). Los hashes vinculan bytes locales; no
// autentican a nadie ni protegen frente a escritores concurrentes (TOCTOU). Ver README.md.
import { createHash } from 'node:crypto'
import { accessSync, constants, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

export class StageError extends Error { constructor(stage, msg) { super(msg); this.stage = stage } }
export const fail = (stage, msg) => { throw new StageError(stage, msg) }
export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
export const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
export const stable = (x) => Array.isArray(x) ? `[${x.map(stable)}]` : isObj(x)
  ? `{${Object.keys(x).sort().map((p) => `${JSON.stringify(p)}:${stable(x[p])}`)}}` : JSON.stringify(x)
const HEX = /^[a-f0-9]{64}$/
const json = (x) => `${JSON.stringify(x, null, 2)}\n`
export const NOT_CHECKED = ['procedencia/autenticidad de las entradas', 'escritores concurrentes tras la relectura (TOCTOU)', 'imágenes', 'paridad con producción más allá del JSON serializado']

// Argumentos: todos obligatorios, sin repetidos ni desconocidos (falla cerrado).
// `usage === null` (CLI de etapa): mensaje de UNA línea; el orquestador conserva su salida con el uso completo.
export function parseArgs(argv, names, usage) {
  const tail = usage === null ? '; ver --help' : `\n${usage}`, a = {}
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2)
    if (!argv[i].startsWith('--') || !names.includes(name) || name in a || !argv[i + 1] || argv[i + 1].startsWith('--')) fail('args', `argumento inválido: ${argv[i]}${tail}`)
    a[name] = argv[i + 1]
  }
  for (const name of names) if (!a[name]) fail('args', `falta --${name}${tail}`)
  return a
}
// Hook de prueba: acota el tiempo del generador (por defecto 120 s).
export function generatorTimeout() {
  const ms = process.env.WEAPONS_PILOT_GENERATOR_TIMEOUT_MS === undefined ? 120000 : Number(process.env.WEAPONS_PILOT_GENERATOR_TIMEOUT_MS)
  if (!Number.isInteger(ms) || ms <= 0) fail('args', 'WEAPONS_PILOT_GENERATOR_TIMEOUT_MS debe ser un entero positivo')
  return ms
}

// Frontera de E/S: un fallo del sistema de archivos es un error explícito de la etapa, no un stack de Node.
export const io = (stage, p, fn) => { try { return fn() } catch (e) { if (e instanceof StageError) throw e; return fail(stage, `no se puede leer ${p}: ${e.message}`) } }
// Un argumento raíz (--project, --items, --modules, --baseline, --override, --policy) no puede ser un symlink: escribir/leer a
// través de él saldría de lo que el llamador nombró. Sólo el argumento; las entradas internas (p. ej. pnpm en --modules) pueden serlo.
export function rejectLink(name, path) {
  let st; try { st = lstatSync(path) } catch { return } // ausente/ilegible: lo informa la lectura con su propio mensaje
  if (st.isSymbolicLink()) fail('isolation', `--${name} no puede ser un symlink: ${path}`)
}
export function readInput(stage, path, linkName) {
  if (linkName) rejectLink(linkName, path)
  try {
    if (!statSync(path).isFile()) throw new Error('no es archivo regular')
    return readFileSync(path)
  } catch (e) { return fail(stage, `no se puede leer ${path}: ${e.message}`) }
}
// Detector de claves duplicadas a cualquier profundidad (JSON.parse las colapsa en silencio), adaptado de
// odd/experiments/experimento-arcanos/lib.mjs. Recorre un texto JSON YA validado; las claves se decodifican
// (así `"\u006b"` y `"k"` coinciden) y `__proto__` es una clave más. Devuelve { key, path } o null.
function findDuplicateKey(text) {
  let i = 0
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++ }
  const str = () => { const st = i++; while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; return JSON.parse(text.slice(st, i)) }
  const val = (path) => {
    ws(); const c = text[i]
    if (c === '{') {
      i++; ws(); if (text[i] === '}') { i++; return null }
      const seen = new Set()
      for (;;) {
        ws(); const k = str(), p = `${path}[${JSON.stringify(k)}]`
        if (seen.has(k)) return { key: k, path: p }
        seen.add(k); ws(); i++ // ':'
        const r = val(p); if (r) return r
        ws(); if (text[i++] === '}') return null
      }
    }
    if (c === '[') {
      i++; ws(); if (text[i] === ']') { i++; return null }
      for (let n = 0; ; n++) { const r = val(`${path}[${n}]`); if (r) return r; ws(); if (text[i++] === ']') return null }
    }
    if (c === '"') { str(); return null }
    while (i < text.length && !',]} \t\n\r'.includes(text[i])) i++
    return null
  }
  return val('$')
}
// Todo JSON leído pasa por aquí: primero sintaxis, luego claves duplicadas; ambos son error de la etapa.
export function parse(stage, bytes, path) {
  const text = bytes.toString('utf8'); let data
  try { data = JSON.parse(text) } catch { return fail(stage, `JSON inválido: ${path}`) }
  const dup = findDuplicateKey(text)
  if (dup) fail(stage, `clave duplicada '${dup.key}' en ${dup.path} (${path})`)
  return data
}

// Identidad única: IDs de arma y nombres de ataque (dentro de cada arma). Ambigüedad = error.
export function index(stage, weapons) {
  if (!Array.isArray(weapons)) fail(stage, 'se esperaba un array de armas')
  const byId = new Map()
  for (const w of weapons) {
    if (!isObj(w) || typeof w.unique_name !== 'string' || !w.unique_name) fail(stage, 'arma sin unique_name')
    if (byId.has(w.unique_name)) fail(stage, `unique_name duplicado: ${w.unique_name}`)
    const list = w.stats?.attacks ?? []
    if (!Array.isArray(list)) fail(stage, `attacks no es array: ${w.unique_name}`)
    const attacks = new Map()
    for (const at of list) {
      if (!isObj(at) || typeof at.name !== 'string' || !at.name) fail(stage, `ataque sin nombre: ${w.unique_name}`)
      if (attacks.has(at.name)) fail(stage, `ataque duplicado '${at.name}': ${w.unique_name}`)
      attacks.set(at.name, at)
    }
    byId.set(w.unique_name, { w, attacks })
  }
  return byId
}

// Política explícita: rutas de propiedades o selectores {key,value} que deben identificar un único elemento.
// Un selector de política es una forma de DIRECCIONAR un dato protegido; no es un override ni lo lee.
const isSel = (s) => isObj(s) && Object.keys(s).length === 2 && typeof s.key === 'string' && typeof s.value === 'string' && !!s.key
function lookup(data, path) {
  let cur = data
  for (const step of path) {
    if (isSel(step)) {
      if (!Array.isArray(cur)) return { present: false }
      const m = cur.filter((x) => isObj(x) && x[step.key] === step.value)
      if (m.length > 1) fail('policy', `selector ambiguo ${JSON.stringify(step)}`)
      if (!m.length) return { present: false }
      cur = m[0]
    } else {
      if (!isObj(cur) || !Object.hasOwn(cur, step)) return { present: false }
      cur = cur[step]
    }
  }
  return { present: true, value: cur }
}
const validPath = (p) => Array.isArray(p) && p.length > 0 && p.every((s) => (typeof s === 'string' && s) || isSel(s))
export function parsePolicy(bytes, path) {
  const policy = parse('policy', bytes, path)
  if (!isObj(policy) || Object.keys(policy).join() !== 'protected' || !Array.isArray(policy.protected) || !policy.protected.length
    || !policy.protected.every(validPath)) fail('policy', 'política no soportada (se admite sólo {"protected":[[propiedad|{key,value},…],…]})')
  return policy
}
export function checkPolicyPaths(policy, baseline) {
  for (const p of policy.protected) if (!lookup(baseline, p).present) fail('policy', `ruta protegida ausente en la referencia: ${JSON.stringify(p)}`)
}

// Aislamiento: out-root privado bajo /tmp (no /tmp mismo); sin symlinks en lo que se copia.
const SKIP = new Set(['node_modules', '.git', 'images'])
// Manifiesto de contenido de lo que realmente se copia (mismas exclusiones que el filtro de copia).
// Falla cerrado ante symlinks o archivos no regulares. Hash SHA-256 por archivo y raíz determinista.
export function manifest(dir) {
  const files = []
  const walk = (d, rel) => {
    for (const n of io('isolation', d, () => readdirSync(d)).sort()) {
      if (SKIP.has(n)) continue
      const p = join(d, n), st = io('isolation', p, () => lstatSync(p))
      if (st.isSymbolicLink()) fail('isolation', `symlink en entrada: ${p}`)
      if (st.isDirectory()) walk(p, `${rel}${n}/`)
      else if (st.isFile()) files.push({ path: `${rel}${n}`, sha256: sha(io('isolation', p, () => readFileSync(p))) })
      else fail('isolation', `entrada no regular: ${p}`)
    }
  }
  walk(dir, '')
  return { sha256: sha(stable(files)), count: files.length, excluded: [...SKIP].sort(), files }
}
const sameTree = (x, y) => x.sha256 === y.sha256
export function validateRoot(path) {
  try {
    if (lstatSync(path).isSymbolicLink()) throw new Error('no puede ser un symlink')
    const root = realpathSync(path), st = statSync(root)
    if (!root.startsWith(realpathSync('/tmp') + sep) || !st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o077)) throw new Error('debe ser directorio propio, modo 0700, bajo /tmp')
    accessSync(root, constants.R_OK | constants.W_OK | constants.X_OK) // acceso efectivo, no sólo el modo
    return root
  } catch (e) { return fail('isolation', `--out-root inválido: ${e.message}`) }
}
export function mkRun(root, prefix) { try { return mkdtempSync(join(root, prefix)) } catch (e) { return fail('isolation', `no se puede crear la corrida en ${root}: ${e.message}`) } }
// Frontera ÚNICA por etapa/CLI: todo error no clasificado sale como `ERROR [etapa]: error no controlado: …` (una línea, sin traza), exit 2.
export function boundary(stage, fn) {
  try { return fn() } catch (e) {
    const known = e instanceof StageError
    process.stderr.write(`ERROR [${known ? e.stage : typeof stage === 'function' ? stage() : stage}]: ${known ? e.message : `error no controlado: ${String(e?.message ?? e).replace(/\s*\n\s*/g, ' ')}`}\n`)
    return 2
  }
}
// Publicación atómica: se arma en `.staging` y se renombra el directorio completo; sin sobrescribir (rename sobre un
// directorio no vacío falla). Una interrupción no deja artefacto parcial bajo el nombre final.
export function publish(run, name, files) {
  const staging = join(run, '.staging')
  mkdirSync(staging, { mode: 0o700 })
  for (const [n, b] of Object.entries(files)) writeFileSync(join(staging, n), b, { flag: 'wx', mode: 0o600 })
  renameSync(staging, join(run, name))
  return join(run, name)
}
// Un artefacto de entrada es un directorio REAL (no symlink) con exactamente los archivos esperados, todos regulares.
function loadArtifact(stage, dir, files, metaFile, schema, stageOf, expectedDigest) {
  const st = io(stage, dir, () => lstatSync(dir))
  if (!st.isDirectory()) fail(stage, `${dir} no es un directorio regular (¿symlink o archivo?)`)
  if (io(stage, dir, () => readdirSync(dir)).sort().join() !== [...files].sort().join()) fail(stage, `contenido inesperado en ${dir}: se esperaba exactamente ${files.join(', ')}`)
  const bytes = {}
  for (const n of files) {
    const p = join(dir, n)
    if (!io(stage, p, () => lstatSync(p)).isFile()) fail(stage, `${p} no es un archivo regular`)
    bytes[n] = io(stage, p, () => readFileSync(p))
  }
  // Ancla pasada aparte por quien llama: compara los bytes COMPLETOS de los metadatos antes de interpretarlos.
  // Vincula bytes, no autentica: quien entrega el ancla puede entregar uno falso.
  if (expectedDigest !== undefined && sha(bytes[metaFile]) !== expectedDigest) fail(stage, `${metaFile} no coincide con el digest esperado (metadatos alterados o desvinculados)`)
  const meta = parse(stage, bytes[metaFile], join(dir, metaFile))
  if (!isObj(meta) || meta.schema !== schema || meta.stage !== stageOf || meta.provenance !== 'not-authenticated') fail(stage, `artefacto no soportado en ${dir} (se esperaba ${schema} de la etapa ${stageOf})`)
  return { meta, bytes, metaSha: sha(bytes[metaFile]) }
}
const mustMatch = (stage, what, declared, bytes) => {
  if (typeof declared !== 'string' || !HEX.test(declared) || sha(bytes) !== declared) fail(stage, `hash de ${what} no coincide con lo declarado (artefacto alterado o desvinculado)`)
}

// ───────────────────────── 1. harvest ─────────────────────────
// Entradas: --project --items --modules. Salida: <run>/harvest/{candidate.json,weapons.json}. No conoce referencia,
// override ni política: no compara ni decide.
export function harvestPrepare(a) {
  for (const name of ['project', 'items', 'modules']) {
    rejectLink(name, a[name])
    try { if (!statSync(a[name]).isDirectory()) throw new Error('no es directorio') } catch (e) { fail('args', `--${name}: ${e.message}`) }
  }
  // Dependencias confiadas (no autenticadas): se comprueban antes de crear nada para dar error de etapa.
  let tsx, itemsModules
  try { tsx = realpathSync(join(a.modules, 'tsx/dist/cli.mjs')); if (!statSync(tsx).isFile()) throw new Error() } catch { fail('modules', `falta tsx/dist/cli.mjs en ${a.modules}`) }
  try { itemsModules = realpathSync(join(a.modules, 'omniframe-items/node_modules')); if (!statSync(itemsModules).isDirectory()) throw new Error() } catch { fail('modules', `falta omniframe-items/node_modules en ${a.modules}`) }
  // Todo lo que harvest necesita se comprueba AQUÍ, antes de crear scratch.
  try { accessSync(tsx, constants.R_OK) } catch { fail('modules', `tsx/dist/cli.mjs no es legible en ${a.modules}`) }
  try { accessSync(itemsModules, constants.R_OK | constants.X_OK) } catch { fail('modules', `omniframe-items/node_modules no es accesible en ${a.modules}`) }
  const moduleEntries = io('modules', a.modules, () => readdirSync(a.modules))
  return { a: { project: a.project, items: a.items, modules: a.modules }, tsx, itemsModules, moduleEntries, generatorPath: join(a.project, 'scripts/generate-data.ts'),
    sources: { project: manifest(a.project), items: manifest(a.items) } }
}
// `extra`: entradas vigiladas de quien llama, [[nombre, ruta, sha256], …]; si cambian durante la corrida → obsoleto.
export function harvest(ctx, newRun, extra = []) {
  const { a, tsx, itemsModules, generatorPath, sources } = ctx, TIMEOUT_MS = generatorTimeout()
  const genBytes = ctx.genBytes ?? readInput('generator', generatorPath)
  const watched = [...extra, ['generator', generatorPath, sha(genBytes)]]

  // Copia aislada; el candidato sólo puede venir del generador (se borra el weapons.json copiado).
  const run = newRun(), work = join(run, 'work')
  mkdirSync(work, { mode: 0o700 })
  const filter = (s) => !SKIP.has(basename(s))
  cpSync(a.project, join(work, 'Project'), { recursive: true, filter, verbatimSymlinks: true })
  cpSync(a.items, join(work, 'omniframe-items'), { recursive: true, filter, verbatimSymlinks: true })
  for (const [name, dir] of [['project', 'Project'], ['items', 'omniframe-items']]) { // la fuente pudo cambiar durante la copia
    if (!sameTree(manifest(join(work, dir)), sources[name])) fail('isolation', `${name} cambió durante la copia; scratch: ${run}`)
  }
  const nm = join(work, 'Project/node_modules'); mkdirSync(nm)
  for (const n of ctx.moduleEntries) symlinkSync(n === 'omniframe-items' ? '../../omniframe-items' : join(a.modules, n), join(nm, n))
  symlinkSync(itemsModules, join(work, 'omniframe-items/node_modules'))
  const generated = join(work, 'Project/public/data/weapons.json')
  try { rmSync(generated, { force: true }) } catch (e) { fail('isolation', `no se puede preparar la copia aislada: ${e.message}; scratch: ${run}`) }

  // Generador real, sin red ni imágenes, acotado por tiempo. Error explícito si no produce el archivo.
  const MAX_BUFFER = 8 * 1024 * 1024 // el generador emite advertencias; se capturan íntegras o se falla, nunca se truncan
  const g = spawnSync(process.execPath, [tsx, 'scripts/generate-data.ts'], { cwd: join(work, 'Project'), timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER, env: { PATH: process.env.PATH, HOME: join(work, 'home') } })
  // Diagnóstico retenido en UN solo punto (`retain`) para CUALQUIER fallo posterior al spawn: exit ≠ 0, timeout, señal,
  // desbordamiento, sin weapons.json, JSON inválido/duplicado, candidato obsoleto, publicación. Los logs son archivos privados
  // (0600) en el scratch, escritos sólo ante fallo (el éxito no cambia su layout ni su reporte) y citados en el error; si no se
  // pueden escribir, el error lo dice y no afirma que existan. Si hubo desbordamiento, lo capturado está truncado y se declara.
  const logs = { stdout: join(run, 'generator.stdout.log'), stderr: join(run, 'generator.stderr.log') }
  const out = { stdout: g.stdout ?? Buffer.alloc(0), stderr: g.stderr ?? Buffer.alloc(0) } // Buffers: los logs conservan bytes exactos
  const where = `stdout → ${logs.stdout}; stderr → ${logs.stderr}`
  const cause = g.error?.code === 'ENOBUFS' ? `la salida excede ${MAX_BUFFER} bytes y no se descarta en silencio`
    : g.error?.code === 'ETIMEDOUT' ? `excedió el tiempo límite de ${TIMEOUT_MS} ms${g.signal ? ` (señal ${g.signal})` : ''}`
    : g.error ? `no se pudo ejecutar el generador (${g.error.code ?? g.error.message})`
    : g.status === null ? `terminado por señal ${g.signal}` : `salió con código ${g.status}`
  const kind = g.error?.code === 'ENOBUFS' ? `TRUNCADO al alcanzar ${MAX_BUFFER} bytes (no es el log completo; puede pasarse por un bloque)`
    : g.error || g.status === null ? 'PARCIAL hasta la interrupción' : 'capturado (no garantiza completitud)'
  const retain = (stage, msg) => {
    try { for (const k of ['stdout', 'stderr']) writeFileSync(logs[k], out[k], { flag: 'wx', mode: 0o600 }) }
    catch (e) { fail(stage, `${msg}; no se pudieron guardar los logs del generador (${e.code ?? e.message}), sin diagnóstico confiable; scratch: ${run}`) }
    return fail(stage, `${msg}; scratch: ${run}\ndiagnóstico ${kind}: ${where}`)
  }
  if (g.status !== 0 || g.error) retain('generator', cause)
  try {
    // En éxito el reporte decodifica como UTF-8 (reemplaza bytes inválidos) y lo declara; los bytes exactos sólo se conservan en fallos.
    const text = { stdout: out.stdout.toString('utf8'), stderr: out.stderr.toString('utf8') }
    const lossless = Buffer.from(text.stdout).equals(out.stdout) && Buffer.from(text.stderr).equals(out.stderr)
    let candBytes
    try { if (!lstatSync(generated).isFile()) throw new Error('no es archivo regular'); candBytes = readFileSync(generated) } catch (e) { fail('generator', `no produjo weapons.json: ${e.message}`) }
    const candIndex = index('candidate', parse('candidate', candBytes, generated))

    // Candidato obsoleto: si una entrada vigilada cambió durante la corrida, no se entrega. Ventana TOCTOU residual.
    const changedInputs = [...watched.filter(([, p, h]) => sha(readInput('stale', p)) !== h).map(([stage]) => stage),
      ...['project', 'items'].filter((name) => !sameTree(manifest(a[name]), sources[name]))]
    if (changedInputs.length) fail('stale', `candidato obsoleto: cambió ${changedInputs.join(', ')} durante la corrida`)

    const meta = {
      schema: 'weapons-candidate/1', stage: 'harvest', provenance: 'not-authenticated', candidateSha256: sha(candBytes), weapons: candIndex.size,
      origin: 'weapons.json generado por scripts/generate-data.ts sobre copia',
      generator: { exitCode: g.status, stdout: text.stdout, stderr: text.stderr, maxBufferBytes: MAX_BUFFER, decoding: 'utf8', lossless,
        note: 'texto íntegro del generador, sin interpretar: una advertencia es una observación a investigar, no una pérdida demostrada' },
      generatorBytes: { stdout: out.stdout.length, stderr: out.stderr.length },
      inputsSha256: { generator: sha(genBytes) }, sources,
      trusted: { modules: a.modules, authenticated: false, note: 'node_modules, node y tsx se confían: no se hashean ni se autentican' },
      notChecked: NOT_CHECKED,
    }
    const metaText = json(meta) // metaSha256 es el digest que el llamador debe pasar aparte a check/seed
    return { meta, run, metaSha256: sha(metaText), dir: publish(run, 'harvest', { 'candidate.json': metaText, 'weapons.json': candBytes }) }
  } catch (e) {
    return retain(e instanceof StageError ? e.stage : 'harvest', e instanceof StageError ? e.message : `error no controlado: ${String(e?.message ?? e).replace(/\s*\n\s*/g, ' ')}`)
  }
}
// Candidato: revalida esquema y hash, y que los IDs/ataques sean únicos. Lo consumen check y seed.
export function loadCandidate(dir, digest) {
  if (typeof digest !== 'string' || !HEX.test(digest)) fail('args', '--candidate-digest debe ser un SHA-256 hexadecimal (64 caracteres, el que emitió harvest)')
  const { meta, bytes, metaSha } = loadArtifact('candidate', dir, ['candidate.json', 'weapons.json'], 'candidate.json', 'weapons-candidate/1', 'harvest', digest)
  const { generator: g, generatorBytes: gb } = meta
  if (!isObj(g) || !isObj(meta.sources) || !isObj(meta.inputsSha256) || !isObj(gb) || !Number.isInteger(gb.stdout) || !Number.isInteger(gb.stderr) || gb.stdout < 0 || gb.stderr < 0
    || typeof g.stdout !== 'string' || typeof g.stderr !== 'string' || typeof g.lossless !== 'boolean') fail('candidate', `procedencia incompleta en ${dir}/candidate.json`)
  if (g.lossless && (Buffer.byteLength(g.stdout) !== gb.stdout || Buffer.byteLength(g.stderr) !== gb.stderr)) fail('candidate', 'salida del generador inconsistente con generatorBytes (un aviso no puede desaparecer)')
  mustMatch('candidate', 'weapons.json', meta.candidateSha256, bytes['weapons.json'])
  const data = parse('candidate', bytes['weapons.json'], join(dir, 'weapons.json'))
  return { meta, metaSha, bytes: bytes['weapons.json'], data, index: index('candidate', data) }
}

// ───────────────────────── 2. check ─────────────────────────
// Entradas: --candidate DIR (artefacto de harvest) --baseline FILE. Salida: <run>/check/{check.json,baseline.json,weapons.json}
// (copias de lo comparado, para que judge sea autocontenido). Informa diferencias y avisos; no las interpreta.
export function computeDiff(baseIndex, candIndex) {
  // Objetos sin prototipo: un unique_name como '__proto__' es una clave propia más y JSON la conserva.
  const diff = { idsAdded: [], idsRemoved: [], attackChanges: Object.create(null), fieldChanges: Object.create(null) }
  for (const id of baseIndex.keys()) if (!candIndex.has(id)) diff.idsRemoved.push(id)
  for (const [id, c] of candIndex) {
    const b = baseIndex.get(id)
    if (!b) { diff.idsAdded.push(id); continue }
    const added = [...c.attacks.keys()].filter((n) => !b.attacks.has(n))
    const removed = [...b.attacks.keys()].filter((n) => !c.attacks.has(n))
    const changed = [...c.attacks.keys()].filter((n) => b.attacks.has(n) && stable(b.attacks.get(n)) !== stable(c.attacks.get(n)))
    if (added.length || removed.length || changed.length) diff.attackChanges[id] = { added, removed, changed }
    const fields = [...new Set([...Object.keys(b.w), ...Object.keys(c.w)])].filter((f) => stable(b.w[f]) !== stable(c.w[f])).sort()
    if (fields.length) diff.fieldChanges[id] = fields
  }
  return diff
}
export function check(a, newRun) {
  const cand = loadCandidate(a.candidate, a['candidate-digest'])
  const baseBytes = readInput('baseline', a.baseline, 'baseline'), baseIndex = index('baseline', parse('baseline', baseBytes, a.baseline))
  const gb = cand.meta.generatorBytes
  const warnings = (gb.stdout || gb.stderr) ? [{ kind: 'generator-output', stdoutBytes: gb.stdout ?? 0, stderrBytes: gb.stderr ?? 0, lossless: cand.meta.generator.lossless === true,
    note: 'salida del generador sin interpretar: observación a investigar, no pérdida demostrada' }] : []
  const meta = {
    schema: 'weapons-check/1', stage: 'check', provenance: 'not-authenticated',
    candidate: { sha256: sha(cand.bytes), weapons: cand.index.size, metaSha256: cand.metaSha, origin: cand.meta.origin ?? null, sources: Object.fromEntries(Object.entries(cand.meta.sources).map(([k, v]) => [k, v?.sha256 ?? null])), generatorSha256: cand.meta.inputsSha256.generator ?? null },
    baseline: { path: a.baseline, sha256: sha(baseBytes), weapons: baseIndex.size },
    diff: computeDiff(baseIndex, cand.index), warnings,
    notChecked: NOT_CHECKED, note: 'diferencias informativas: no se clasifican como pérdida; la decisión es de judge con una política explícita',
  }
  const run = newRun()
  return { meta, run, dir: publish(run, 'check', { 'check.json': json(meta), 'baseline.json': baseBytes, 'weapons.json': cand.bytes }) }
}
export function loadCheck(dir) {
  const { meta, bytes, metaSha } = loadArtifact('check', dir, ['check.json', 'baseline.json', 'weapons.json'], 'check.json', 'weapons-check/1', 'check')
  if (!isObj(meta.candidate) || !isObj(meta.baseline) || !isObj(meta.diff)) fail('check', `comprobación incompleta en ${dir}/check.json`)
  mustMatch('check', 'weapons.json', meta.candidate.sha256, bytes['weapons.json'])
  mustMatch('check', 'baseline.json', meta.baseline.sha256, bytes['baseline.json'])
  return { meta, metaSha, candidate: parse('candidate', bytes['weapons.json'], join(dir, 'weapons.json')), baseline: parse('baseline', bytes['baseline.json'], join(dir, 'baseline.json')) }
}

// ───────────────────────── 3. judge ─────────────────────────
// Entradas: --check DIR --policy FILE. Salida: <run>/judge/decision.json (se escribe también si bloquea).
// Aplica sólo la política explícita; no predice formatos futuros ni evalúa overrides.
export function judge(a, newRun) {
  const c = loadCheck(a.check)
  const policyBytes = readInput('policy', a.policy, 'policy'), policy = parsePolicy(policyBytes, a.policy)
  index('baseline', c.baseline); index('candidate', c.candidate)
  checkPolicyPaths(policy, c.baseline)
  const protectedLosses = policy.protected.filter((p) => { const n = lookup(c.candidate, p), o = lookup(c.baseline, p); return !n.present || stable(o.value) !== stable(n.value) })
  const blocked = protectedLosses.length > 0
  const decision = {
    schema: 'weapons-decision/1', stage: 'judge', provenance: 'not-authenticated', decision: blocked ? 'block' : 'ready-for-review', humanReviewRequired: true,
    policy: { sha256: sha(policyBytes), protected: policy.protected },
    binding: { checkSha256: c.metaSha, candidateSha256: c.meta.candidate.sha256, baselineSha256: c.meta.baseline.sha256 },
    protectedLosses, note: 'decisión informativa sobre bytes locales: no autentica quién la produjo ni es una aprobación de reemplazo',
  }
  const run = newRun()
  return { decision, blocked, run, dir: publish(run, 'judge', { 'decision.json': json(decision) }) }
}
export function loadDecision(dir) {
  const { meta } = loadArtifact('decision', dir, ['decision.json'], 'decision.json', 'weapons-decision/1', 'judge')
  const keys = (o, k) => isObj(o) && Object.keys(o).sort().join() === k
  const { binding: b, policy: p, protectedLosses: losses } = meta
  if (!keys(meta, 'binding,decision,humanReviewRequired,note,policy,protectedLosses,provenance,schema,stage') || !['block', 'ready-for-review'].includes(meta.decision) || meta.humanReviewRequired !== true
    || typeof meta.note !== 'string' || !keys(b, 'baselineSha256,candidateSha256,checkSha256') || !Object.values(b).every((h) => typeof h === 'string' && HEX.test(h))
    || !keys(p, 'protected,sha256') || !HEX.test(p.sha256) || !Array.isArray(p.protected) || !p.protected.length || !p.protected.every(validPath)
    || !Array.isArray(losses) || !losses.every(validPath)) fail('decision', `decisión no soportada en ${dir}/decision.json`)
  // Coherencia interna: la decisión debe decir lo mismo que sus pérdidas. (No autentica: una decisión coherente pero falsa pasa.)
  const allowed = new Set(p.protected.map(stable))
  if (!losses.every((l) => allowed.has(stable(l)))) fail('decision', 'decisión contradictoria: pérdida protegida fuera de la política')
  if (meta.decision === 'ready-for-review' && losses.length) fail('decision', `decisión contradictoria: 'ready-for-review' con ${losses.length} pérdida(s) protegida(s)`)
  if (meta.decision === 'block' && !losses.length) fail('decision', "decisión contradictoria: 'block' sin pérdidas protegidas")
  return meta
}

// ───────────────────────── 4. seed ─────────────────────────
// Entradas: --candidate DIR --decision DIR. Verifica el vínculo (hash del candidato == el de la decisión) y entrega
// SÓLO un candidato aislado en <run>/seed/ para revisión humana. Con decisión `block` no entrega nada (exit 3).
// No existe política de promoción: nunca escribe en el checkout ni sobre datos productivos.
export class Blocked extends Error {}
export function seed(a, newRun) {
  const cand = loadCandidate(a.candidate, a['candidate-digest']), decision = loadDecision(a.decision)
  if (decision.binding.candidateSha256 !== sha(cand.bytes)) fail('seed', `la decisión no corresponde al candidato (decisión: ${decision.binding.candidateSha256}; candidato: ${sha(cand.bytes)})`)
  if (decision.decision !== 'ready-for-review') throw new Blocked(`decisión '${decision.decision}': no se entrega candidato`)
  const meta = { schema: 'weapons-seed/1', stage: 'seed', provenance: 'not-authenticated', target: 'candidato aislado para revisión humana', humanReviewRequired: true,
    candidateSha256: sha(cand.bytes), decisionBinding: decision.binding, note: 'no es promoción ni reemplazo de public/data/weapons.json: eso requiere una decisión posterior' }
  const run = newRun()
  return { meta, run, dir: publish(run, 'seed', { 'seed.json': json(meta), 'weapons.json': cand.bytes }) }
}

// ───────────────────────── CLI ─────────────────────────
const U = (stage, args) => `uso: node weapons-stages.mjs ${stage} ${args} --out-root DIR\n  --out-root  directorio existente, privado (0700), bajo /tmp: se crea allí weapons-${stage}-XXXX/ con el artefacto\n`
const count = (o) => Object.keys(o).length
const STAGES = {
  harvest: { names: ['project', 'items', 'modules', 'out-root'], usage: U('harvest', '--project DIR --items DIR --modules DIR') + 'salida: 0 candidato generado (sin comparar ni decidir) · 2 error\n',
    run(a, newRun) {
      const h = harvest(harvestPrepare(a), newRun), gb = h.meta.generatorBytes
      process.stdout.write(`candidato generado: ${h.dir}\nsha256: ${h.meta.candidateSha256}\ndigest: ${h.metaSha256}\narmas: ${h.meta.weapons}\n`
        + (gb.stdout || gb.stderr ? `generador: stdout ${gb.stdout} bytes, stderr ${gb.stderr} bytes (en candidate.json → generator; sin interpretar)\n` : '')
        + 'procedencia: no autenticada; sin comparar ni decidir\n')
      return 0
    } },
  check: { names: ['candidate', 'candidate-digest', 'baseline', 'out-root'], usage: U('check', '--candidate DIR --candidate-digest SHA256 --baseline FILE') + 'salida: 0 comprobación publicada (las diferencias no son error) · 2 error\n',
    run(a, newRun) {
      const c = check(a, newRun), d = c.meta.diff
      process.stdout.write(`comparado: ${c.meta.baseline.weapons} armas de referencia vs ${c.meta.candidate.weapons} candidatas\n`
        + `informativo: +${d.idsAdded.length} -${d.idsRemoved.length} ids, ${count(d.attackChanges)} armas con ataques distintos, ${count(d.fieldChanges)} con campos distintos\n`
        + `avisos: ${c.meta.warnings.length}\nno comprobado: ${NOT_CHECKED.join('; ')}\ncomprobación: ${c.dir}\n`)
      return 0
    } },
  judge: { names: ['check', 'policy', 'out-root'], usage: U('judge', '--check DIR --policy FILE') + 'salida: 0 listo para revisión humana · 3 bloqueado por pérdida protegida (decisión publicada) · 2 error\n',
    run(a, newRun) {
      const j = judge(a, newRun)
      if (j.blocked) { process.stdout.write(`BLOQUEADO: ${j.decision.protectedLosses.length} ruta(s) protegida(s) perdida(s) o cambiada(s). Decisión: ${j.dir}/decision.json\n`); return 3 }
      process.stdout.write(`decisión: ready-for-review (requiere revisión humana)\nDecisión: ${j.dir}/decision.json\n`)
      return 0
    } },
  seed: { names: ['candidate', 'candidate-digest', 'decision', 'out-root'], usage: U('seed', '--candidate DIR --candidate-digest SHA256 --decision DIR') + 'salida: 0 candidato aislado entregado · 3 decisión bloqueada (nada entregado) · 2 error\n',
    run(a, newRun) {
      try { const s = seed(a, newRun); process.stdout.write(`candidato aislado (requiere revisión humana, puede quedar obsoleto): ${s.dir}/weapons.json\n`); return 0 }
      catch (e) { if (!(e instanceof Blocked)) throw e; process.stderr.write(`BLOQUEADO [seed]: ${e.message}\n`); return 3 }
    } },
}
export function cli(argv) {
  const MAIN = `uso: node weapons-stages.mjs <${Object.keys(STAGES).join('|')}> [opciones]  (--help tras la etapa para su detalle)\n`
  const def = STAGES[argv[0]]
  return boundary(def ? argv[0] : 'args', () => {
    if (!def) { if (argv.length === 1 && ['--help', '-h'].includes(argv[0])) { process.stdout.write(MAIN); return 0 } fail('args', 'etapa desconocida o ausente; ver --help') }
    const rest = argv.slice(1)
    if (rest.includes('--help') || rest.includes('-h')) { process.stdout.write(def.usage); return 0 }
    const a = parseArgs(rest, def.names, null), root = validateRoot(a['out-root'])
    let run
    return def.run(a, () => run ??= mkRun(root, `weapons-${argv[0]}-`))
  })
}
const isMain = () => { const me = fileURLToPath(import.meta.url); return process.argv[1] === me || (!!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(me)) }
if (isMain()) process.exitCode = cli(process.argv.slice(2))
