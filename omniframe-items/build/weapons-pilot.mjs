// weapons-pilot.mjs — piloto experimental de armas (#102). NO es decisión de producto.
// Corre el generador real (Project/scripts/generate-data.ts) sobre una COPIA aislada en /tmp,
// compara el weapons.json generado contra una referencia explícita y, si no se pierde ningún dato
// protegido por la política explícita, deja un candidato PARA REVISIÓN HUMANA. Nunca escribe en las
// entradas ni reemplaza archivos reales. Ver README.md (límites: TOCTOU, procedencia, concurrencia).
import { createHash } from 'node:crypto'
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { spawnSync } from 'node:child_process'

const USAGE = `uso: node weapons-pilot.mjs --project DIR --items DIR --modules DIR --baseline FILE --override FILE --policy FILE --out-root DIR
  --project   checkout de Project (se copia; no se modifica)      --baseline  weapons.json de referencia (obligatorio)
  --items     omniframe-items con la cosecha local (se copia)     --override  weapon-stats.override.json (sólo se lee y se vincula por hash)
  --modules   node_modules con tsx y omniframe-items (se enlaza)  --policy    JSON {"protected":[ruta,…]} explícito (obligatorio)
  --out-root  directorio existente, privado, bajo /tmp: se crea allí una corrida nueva
salida: 0 candidato listo para revisión humana · 2 error · 3 bloqueado por pérdida protegida (sin candidato)\n`

const fail = (stage, msg) => { process.stderr.write(`ERROR [${stage}]: ${msg}\n`); process.exit(2) }
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const stable = (x) => Array.isArray(x) ? `[${x.map(stable)}]` : isObj(x)
  ? `{${Object.keys(x).sort().map((p) => `${JSON.stringify(p)}:${stable(x[p])}`)}}` : JSON.stringify(x)

// Argumentos: todos obligatorios, sin repetidos ni desconocidos (falla cerrado).
const NAMES = ['project', 'items', 'modules', 'baseline', 'override', 'policy', 'out-root']
const argv = process.argv.slice(2), a = {}
if (argv.includes('--help') || argv.includes('-h')) { process.stdout.write(USAGE); process.exit(0) }
for (let i = 0; i < argv.length; i += 2) {
  const name = argv[i].slice(2)
  if (!argv[i].startsWith('--') || !NAMES.includes(name) || name in a || !argv[i + 1] || argv[i + 1].startsWith('--')) fail('args', `argumento inválido: ${argv[i]}\n${USAGE}`)
  a[name] = argv[i + 1]
}
for (const name of NAMES) if (!a[name]) fail('args', `falta --${name}\n${USAGE}`)

// Hook de prueba: acota el tiempo del generador (por defecto 120 s).
const TIMEOUT_MS = process.env.WEAPONS_PILOT_GENERATOR_TIMEOUT_MS === undefined ? 120000 : Number(process.env.WEAPONS_PILOT_GENERATOR_TIMEOUT_MS)
if (!Number.isInteger(TIMEOUT_MS) || TIMEOUT_MS <= 0) fail('args', 'WEAPONS_PILOT_GENERATOR_TIMEOUT_MS debe ser un entero positivo')

function readInput(stage, path) {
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
function parse(stage, bytes, path) {
  const text = bytes.toString('utf8'); let data
  try { data = JSON.parse(text) } catch { return fail(stage, `JSON inválido: ${path}`) }
  const dup = findDuplicateKey(text)
  if (dup) fail(stage, `clave duplicada '${dup.key}' en ${dup.path} (${path})`)
  return data
}

// Identidad única: IDs de arma y nombres de ataque (dentro de cada arma). Ambigüedad = error.
function index(stage, weapons) {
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

// Aislamiento: out-root privado bajo /tmp (no /tmp mismo); sin symlinks en lo que se copia.
const SKIP = new Set(['node_modules', '.git', 'images'])
// Manifiesto de contenido de lo que realmente se copia (mismas exclusiones que el filtro de copia).
// Falla cerrado ante symlinks o archivos no regulares. Hash SHA-256 por archivo y raíz determinista.
function manifest(dir) {
  const files = []
  const walk = (d, rel) => {
    for (const n of readdirSync(d).sort()) {
      if (SKIP.has(n)) continue
      const p = join(d, n), st = lstatSync(p)
      if (st.isSymbolicLink()) fail('isolation', `symlink en entrada: ${p}`)
      if (st.isDirectory()) walk(p, `${rel}${n}/`)
      else if (st.isFile()) files.push({ path: `${rel}${n}`, sha256: sha(readFileSync(p)) })
      else fail('isolation', `entrada no regular: ${p}`)
    }
  }
  walk(dir, '')
  return { sha256: sha(stable(files)), count: files.length, excluded: [...SKIP].sort(), files }
}
const sameTree = (x, y) => x.sha256 === y.sha256
let root
try {
  root = realpathSync(a['out-root'])
  const st = statSync(root)
  if (!root.startsWith(realpathSync('/tmp') + sep) || !st.isDirectory() || st.uid !== process.getuid() || (st.mode & 0o077)) throw new Error('debe ser directorio propio, modo 0700, bajo /tmp')
} catch (e) { fail('isolation', `--out-root inválido: ${e.message}`) }
for (const name of ['project', 'items', 'modules']) {
  try { if (!statSync(a[name]).isDirectory()) throw new Error('no es directorio') } catch (e) { fail('args', `--${name}: ${e.message}`) }
}
// Dependencias confiadas (no autenticadas): se comprueban antes de crear nada para dar error de etapa.
let tsx
try { tsx = realpathSync(join(a.modules, 'tsx/dist/cli.mjs')); if (!statSync(tsx).isFile()) throw new Error() } catch { fail('modules', `falta tsx/dist/cli.mjs en ${a.modules}`) }
let itemsModules
try { itemsModules = realpathSync(join(a.modules, 'omniframe-items/node_modules')); if (!statSync(itemsModules).isDirectory()) throw new Error() } catch { fail('modules', `falta omniframe-items/node_modules en ${a.modules}`) }
const generatorPath = join(a.project, 'scripts/generate-data.ts')
const sources = { project: manifest(a.project), items: manifest(a.items) }

// Entradas leídas una sola vez; esos bytes son los que se comparan y se hashean.
const watched = [['baseline', a.baseline], ['override', a.override], ['policy', a.policy], ['generator', generatorPath]]
const bytes = Object.fromEntries(watched.map(([stage, p]) => [stage, readInput(stage, p)]))
const inputsSha256 = Object.fromEntries(watched.map(([stage]) => [stage, sha(bytes[stage])]))
const baseline = parse('baseline', bytes.baseline, a.baseline)
if (!isObj(parse('override', bytes.override, a.override))) fail('override', 'se esperaba un objeto')
const policy = parse('policy', bytes.policy, a.policy)
if (!isObj(policy) || Object.keys(policy).join() !== 'protected' || !Array.isArray(policy.protected) || !policy.protected.length
  || policy.protected.some((p) => !Array.isArray(p) || !p.length || p.some((s) => !(typeof s === 'string' && s) && !isSel(s)))) fail('policy', 'política no soportada (se admite sólo {"protected":[[propiedad|{key,value},…],…]})')
const baseIndex = index('baseline', baseline)
for (const p of policy.protected) if (!lookup(baseline, p).present) fail('policy', `ruta protegida ausente en la referencia: ${JSON.stringify(p)}`)

// 1. Copia aislada; el candidato sólo puede venir del generador (se borra el weapons.json copiado).
const run = mkdtempSync(join(root, 'weapons-pilot-')), work = join(run, 'work')
mkdirSync(work, { mode: 0o700 })
const filter = (s) => !SKIP.has(basename(s))
cpSync(a.project, join(work, 'Project'), { recursive: true, filter, verbatimSymlinks: true })
cpSync(a.items, join(work, 'omniframe-items'), { recursive: true, filter, verbatimSymlinks: true })
for (const [name, dir] of [['project', 'Project'], ['items', 'omniframe-items']]) { // la fuente pudo cambiar durante la copia
  if (!sameTree(manifest(join(work, dir)), sources[name])) fail('isolation', `${name} cambió durante la copia; scratch: ${run}`)
}
const nm = join(work, 'Project/node_modules'); mkdirSync(nm)
for (const n of readdirSync(a.modules)) symlinkSync(n === 'omniframe-items' ? '../../omniframe-items' : join(a.modules, n), join(nm, n))
symlinkSync(itemsModules, join(work, 'omniframe-items/node_modules'))
const generated = join(work, 'Project/public/data/weapons.json')
rmSync(generated, { force: true })

// 2. Generador real, sin red ni imágenes, acotado por tiempo. Error explícito si no produce el archivo.
const MAX_BUFFER = 8 * 1024 * 1024 // el generador emite advertencias; se capturan íntegras o se falla, nunca se truncan
const g = spawnSync(process.execPath, [tsx, 'scripts/generate-data.ts'], { cwd: join(work, 'Project'), timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER, env: { PATH: process.env.PATH, HOME: join(work, 'home') } })
// Diagnóstico retenido ANTES de cualquier fallo: archivos privados (0600) en el scratch, citados en el error.
// Si hubo desbordamiento, lo capturado está truncado y se declara; no se finge un log completo.
const logs = { stdout: join(run, 'generator.stdout.log'), stderr: join(run, 'generator.stderr.log') }
const out = { stdout: g.stdout ?? Buffer.alloc(0), stderr: g.stderr ?? Buffer.alloc(0) } // Buffers: los logs conservan bytes exactos
const where = `stdout → ${logs.stdout}; stderr → ${logs.stderr}`
const failed = g.status !== 0 || g.error
const cause = g.error?.code === 'ENOBUFS' ? `la salida excede ${MAX_BUFFER} bytes y no se descarta en silencio`
  : g.error?.code === 'ETIMEDOUT' ? `excedió el tiempo límite de ${TIMEOUT_MS} ms${g.signal ? ` (señal ${g.signal})` : ''}`
  : g.error ? `no se pudo ejecutar el generador (${g.error.code ?? g.error.message})`
  : g.status === null ? `terminado por señal ${g.signal}` : `salió con código ${g.status}`
if (failed) {
  try { for (const k of ['stdout', 'stderr']) writeFileSync(logs[k], out[k], { flag: 'wx', mode: 0o600 }) }
  catch (e) { fail('generator', `${cause}; no se pudieron guardar los logs del generador (${e.code ?? e.message}), sin diagnóstico confiable; scratch: ${run}`) }
  const kind = g.error?.code === 'ENOBUFS' ? `TRUNCADO al alcanzar ${MAX_BUFFER} bytes (no es el log completo; puede pasarse por un bloque)`
    : g.error || g.status === null ? 'PARCIAL hasta la interrupción' : 'capturado (no garantiza completitud)'
  fail('generator', `${cause}; scratch: ${run}\ndiagnóstico ${kind}: ${where}`)
}
// En éxito el reporte decodifica como UTF-8 (reemplaza bytes inválidos) y lo declara; los bytes exactos sólo se conservan en fallos.
const text = { stdout: out.stdout.toString('utf8'), stderr: out.stderr.toString('utf8') }
const lossless = Buffer.from(text.stdout).equals(out.stdout) && Buffer.from(text.stderr).equals(out.stderr)
let candBytes
try { if (!lstatSync(generated).isFile()) throw new Error('no es archivo regular'); candBytes = readFileSync(generated) } catch (e) { fail('generator', `no produjo weapons.json: ${e.message}; scratch: ${run}`) }
const candidate = parse('candidate', candBytes, generated)
const candIndex = index('candidate', candidate)

// 3. Comparación completa del corpus: IDs, ataques y campos. Informativa salvo lo protegido.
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
const protectedLosses = policy.protected.filter((p) => { const n = lookup(candidate, p), o = lookup(baseline, p); return !n.present || stable(o.value) !== stable(n.value) })
const blocked = protectedLosses.length > 0

// 4. Candidato obsoleto: si una entrada vigilada cambió durante la corrida, no se entrega. Ventana TOCTOU residual.
const changedInputs = [...watched.filter(([stage, p]) => sha(readInput('stale', p)) !== inputsSha256[stage]).map(([stage]) => stage),
  ...['project', 'items'].filter((name) => !sameTree(manifest(a[name]), sources[name]))]
if (changedInputs.length) fail('stale', `candidato obsoleto: cambió ${changedInputs.join(', ')} durante la corrida; scratch: ${run}`)

// 5. Publicación atómica: se arma en staging y se renombra un directorio completo; una interrupción no deja resultado parcial.
const report = {
  stage: 'weapons-pilot', provenance: 'not-authenticated', humanReviewRequired: true, decision: blocked ? 'block' : 'ready-for-review',
  compared: { baseline: a.baseline, candidate: 'weapons.json generado por scripts/generate-data.ts sobre copia', weaponsBaseline: baseIndex.size, weaponsCandidate: candIndex.size },
  generator: { exitCode: g.status, stdout: text.stdout, stderr: text.stderr, maxBufferBytes: MAX_BUFFER, decoding: 'utf8', lossless,
    note: 'texto íntegro del generador, sin interpretar: una advertencia es una observación a investigar, no una pérdida demostrada' },
  inputsSha256, sources,
  override: { sha256: inputsSha256.override, role: 'byte-reference-only', readByGenerator: false, usedForCandidate: false, correctnessEvaluated: false },
  trusted: { modules: a.modules, authenticated: false, note: 'node_modules, node y tsx se confían: no se hashean ni se autentican' },
  candidateSha256: sha(candBytes), protectedLosses, diff,
  notChecked: ['procedencia/autenticidad de las entradas', 'escritores concurrentes tras la relectura (TOCTOU)', 'imágenes', 'paridad con producción más allá del JSON serializado'],
}
const staging = join(run, '.staging')
mkdirSync(staging, { mode: 0o700 })
writeFileSync(join(staging, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' })
if (!blocked) writeFileSync(join(staging, 'weapons.json'), candBytes, { flag: 'wx' })
renameSync(staging, join(run, 'result'))
const count = (o) => Object.keys(o).length
process.stdout.write(`comparado: ${baseIndex.size} armas de referencia vs ${candIndex.size} generadas\n`
  + `informativo: +${diff.idsAdded.length} -${diff.idsRemoved.length} ids, ${count(diff.attackChanges)} armas con ataques distintos, ${count(diff.fieldChanges)} con campos distintos\n`
  + (out.stdout.length || out.stderr.length ? `generador: stdout ${out.stdout.length} bytes, stderr ${out.stderr.length} bytes (${lossless ? 'íntegros en report.json → generator; sin interpretar' : 'decodificados como UTF-8 con reemplazo de bytes inválidos; los bytes exactos no se conservan'})\n` : '')
  + `no comprobado: ${report.notChecked.join('; ')}\n`)
if (blocked) {
  process.stdout.write(`BLOQUEADO: ${protectedLosses.length} ruta(s) protegida(s) perdida(s) o cambiada(s); sin candidato. Reporte: ${join(run, 'result/report.json')}\n`)
  process.exit(3)
}
process.stdout.write(`candidato (requiere revisión humana, puede quedar obsoleto): ${join(run, 'result/weapons.json')}\nreporte: ${join(run, 'result/report.json')}\n`)
