// Pruebas del piloto de armas vía CLI: exit, stdout, stderr y entradas/destino intactos.
// Se ejecutan en Docker offline con entradas readonly (ver README.md). Los fixtures viven en /tmp.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('./weapons-pilot.mjs', import.meta.url))
const PKG = fileURLToPath(new URL('../package.json', import.meta.url))
const MODULES = '/workspace/Project/node_modules'
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const atk = (name, v = 1) => ({ name, damage: v })
const weapon = (id, attacks, extra = {}) => ({ unique_name: id, stats: { attacks }, ...extra })
const BASE = [weapon('/W/A', [atk('Buckshot'), atk('Alt')], { name: 'A' }), weapon('/W/B', [atk('Hit')])]
const PROTECT = { protected: [[{ key: 'unique_name', value: '/W/A' }, 'stats', 'attacks', { key: 'name', value: 'Buckshot' }]] }

// Fixture: proyecto con generador propio; `body` decide qué escribe (recibe `out` y `baseline`).
// `body` puede ser una función (f) => código para referirse a rutas del fixture.
function fixture(t, { generated = BASE, raw = null, body = '', baseline = BASE, policy = PROTECT } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-'))
  t.after(() => { try { rmSync(dir, { recursive: true, force: true }) } catch {} })
  const f = { dir, project: join(dir, 'project'), items: join(dir, 'items'), root: join(dir, 'out'),
    baseline: join(dir, 'baseline.json'), override: join(dir, 'override.json'), policy: join(dir, 'policy.json') }
  for (const d of ['project/public/data', 'project/scripts', 'project/data', 'items', 'out']) mkdirSync(join(dir, d), { recursive: true, mode: 0o700 })
  writeFileSync(join(f.project, 'public/data/weapons.json'), '[]')
  mkdirSync(join(f.items, 'data')); mkdirSync(join(f.items, 'node_modules')); mkdirSync(join(f.project, 'public/images'), { recursive: true })
  writeFileSync(join(f.items, 'data/harvest.json'), '{"h":1}'); writeFileSync(join(f.items, 'node_modules/ignorado.js'), 'x')
  writeFileSync(join(f.project, 'public/images/ignorada.png'), 'x'); writeFileSync(join(f.project, 'data/note.txt'), 'n')
  writeFileSync(f.baseline, JSON.stringify(baseline)); writeFileSync(f.override, '{"manual":{"x":1}}'); writeFileSync(f.policy, JSON.stringify(policy))
  writeFileSync(join(f.project, 'scripts/generate-data.ts'), `import fs from 'node:fs'
const out = new URL('../public/data/weapons.json', import.meta.url), baseline = ${JSON.stringify(f.baseline)}
${typeof body === 'function' ? body(f) : body}
fs.writeFileSync(out, ${JSON.stringify(raw ?? JSON.stringify(generated))})`)
  return f
}
const argsOf = (f, over = {}) => Object.entries({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline,
  override: f.override, policy: f.policy, 'out-root': f.root, ...over }).flatMap(([k, v]) => [`--${k}`, v])
const pilot = (args, opts = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 150000, ...opts })
const guarded = (f) => [f.baseline, f.override, f.policy, join(f.project, 'scripts/generate-data.ts'), join(f.project, 'public/data/weapons.json')]
const result = (f) => { const [run] = readdirSync(f.root); return run ? join(f.root, run, 'result') : null }

test('listo para revisión: diferencias no protegidas sólo se informan', (t) => {
  const generated = [weapon('/W/A', [atk('Buckshot'), atk('New')], { name: 'A2' }), weapon('/W/C', [atk('Hit')])]
  const f = fixture(t, { generated }), before = guarded(f).map(sha)
  const r = pilot(argsOf(f))
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '')
  const res = result(f)
  assert.equal(r.stdout, `comparado: 2 armas de referencia vs 2 generadas\ninformativo: +1 -1 ids, 1 armas con ataques distintos, 1 con campos distintos\n`
    + `no comprobado: procedencia/autenticidad de las entradas; escritores concurrentes tras la relectura (TOCTOU); imágenes; paridad con producción más allá del JSON serializado\n`
    + `candidato (requiere revisión humana, puede quedar obsoleto): ${res}/weapons.json\nreporte: ${res}/report.json\n`)
  const rep = JSON.parse(readFileSync(join(res, 'report.json')))
  assert.deepEqual(rep.diff, { idsAdded: ['/W/C'], idsRemoved: ['/W/B'], attackChanges: { '/W/A': { added: ['New'], removed: ['Alt'], changed: [] } }, fieldChanges: { '/W/A': ['name', 'stats'] } })
  assert.equal(rep.provenance, 'not-authenticated'); assert.equal(rep.humanReviewRequired, true); assert.equal(rep.decision, 'ready-for-review')
  assert.equal(readFileSync(join(res, 'weapons.json'), 'utf8'), JSON.stringify(generated))
  assert.equal(sha(join(res, 'weapons.json')), rep.candidateSha256)
  assert.deepEqual(guarded(f).map(sha), before); assert.equal(readFileSync(join(f.project, 'public/data/weapons.json'), 'utf8'), '[]')
})

test('pérdida de dato protegido: exit 3, sin candidato, entradas intactas', (t) => {
  const f = fixture(t, { generated: [weapon('/W/A', [atk('Alt')]), BASE[1]] }), before = guarded(f).map(sha)
  const r = pilot(argsOf(f))
  assert.equal(r.status, 3); assert.equal(r.stderr, '')
  const res = result(f)
  assert.match(r.stdout, new RegExp(`BLOQUEADO: 1 ruta\\(s\\) protegida\\(s\\) perdida\\(s\\) o cambiada\\(s\\); sin candidato. Reporte: ${res}/report.json\\n$`))
  assert.deepEqual(readdirSync(res), ['report.json']); assert.equal(JSON.parse(readFileSync(join(res, 'report.json'))).decision, 'block')
  assert.deepEqual(guarded(f).map(sha), before)
})

test('cambio semántico de un ataque protegido también bloquea', (t) => {
  const f = fixture(t, { generated: [weapon('/W/A', [atk('Buckshot', 9), atk('Alt')]), BASE[1]] })
  assert.equal(pilot(argsOf(f)).status, 3)
})

test('referencia ausente: error explícito en su etapa y nada creado', (t) => {
  const f = fixture(t), r = pilot(argsOf(f, { baseline: join(f.dir, 'no-existe.json') }))
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, /^ERROR \[baseline\]: no se puede leer .*no-existe\.json: ENOENT/)
  assert.deepEqual(readdirSync(f.root), [])
})

test('candidato obsoleto: la referencia cambió durante la corrida, no se entrega', (t) => {
  const f = fixture(t, { body: 'fs.appendFileSync(baseline, " ")' })
  const r = pilot(argsOf(f))
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, /^ERROR \[stale\]: candidato obsoleto: cambió baseline durante la corrida; scratch: /)
  assert.equal(result(f) === null || !existsSync(result(f)), true)
})

test('interrupción (SIGKILL): no queda resultado parcial ni se toca el override', (t) => {
  const f = fixture(t, { body: 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000)' }), before = guarded(f).map(sha)
  const r = pilot(argsOf(f), { timeout: 2500, killSignal: 'SIGKILL' })
  assert.equal(r.signal, 'SIGKILL')
  const [run] = readdirSync(f.root)
  assert.equal(existsSync(join(f.root, run, 'result')), false); assert.equal(existsSync(join(f.root, run, '.staging')), false)
  assert.deepEqual(guarded(f).map(sha), before)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500) // el generador huérfano termina antes del cleanup
})

test('falla cerrado: política no soportada, ruta ausente, selector ambiguo, ataque duplicado', (t) => {
  const cases = [
    [{ protected: [['x']], extra: 1 }, /^ERROR \[policy\]: política no soportada/],
    [{ protected: [[]] }, /^ERROR \[policy\]: política no soportada/],
    [{ protected: [['no-existe']] }, /^ERROR \[policy\]: ruta protegida ausente en la referencia/],
  ]
  for (const [policy, expected] of cases) {
    const f = fixture(t, { policy }), r = pilot(argsOf(f))
    assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, expected); assert.deepEqual(readdirSync(f.root), [])
  }
  const dup = fixture(t, { baseline: [BASE[0], BASE[0]] })
  assert.match(pilot(argsOf(dup)).stderr, /^ERROR \[baseline\]: unique_name duplicado: \/W\/A\n$/)
  const dupAttack = fixture(t, { baseline: [weapon('/W/A', [atk('X'), atk('X')])] })
  assert.match(pilot(argsOf(dupAttack)).stderr, /^ERROR \[baseline\]: ataque duplicado 'X': \/W\/A\n$/)
})

test('aislamiento: symlinks, out-root no privado y argumentos faltantes se rechazan', (t) => {
  const f = fixture(t)
  symlinkSync(f.baseline, join(f.project, 'data/link.json'))
  const link = pilot(argsOf(f))
  assert.equal(link.status, 2); assert.match(link.stderr, /^ERROR \[isolation\]: symlink en entrada: .*link\.json\n$/); assert.deepEqual(readdirSync(f.root), [])
  const open = fixture(t); mkdirSync(join(open.dir, 'open'), { mode: 0o777 }); // umask puede reducirlo; se fuerza abajo
  spawnSync('chmod', ['777', join(open.dir, 'open')])
  const priv = pilot(argsOf(open, { 'out-root': join(open.dir, 'open') }))
  assert.equal(priv.status, 2); assert.match(priv.stderr, /^ERROR \[isolation\]: --out-root inválido: debe ser directorio propio, modo 0700, bajo \/tmp\n$/)
  const missing = pilot(argsOf(open).slice(2))
  assert.equal(missing.status, 2); assert.match(missing.stderr, /^ERROR \[args\]: falta --project\n/)
  const help = pilot(['--help']); assert.equal(help.status, 0); assert.match(help.stdout, /^uso: node weapons-pilot\.mjs --project DIR/)
})

test('generador real sobre copia aislada: corpus completo, entradas readonly intactas', (t) => {
  const project = '/input-project', items = '/input-items'
  const baseline = join(project, 'public/data/weapons.json'), override = join(project, 'public/data/weapon-stats.override.json')
  const corpus = JSON.parse(readFileSync(baseline)), w = corpus.find((x) => x.stats?.attacks?.length)
  const root = mkdtempSync(join(tmpdir(), 'pilot-real-')); t.after(() => rmSync(root, { recursive: true, force: true }))
  const policy = join(root, 'policy.json'), out = join(root, 'out'); mkdirSync(out, { mode: 0o700 })
  writeFileSync(policy, JSON.stringify({ protected: [[{ key: 'unique_name', value: w.unique_name }, 'stats', 'attacks', { key: 'name', value: w.stats.attacks[0].name }]] }))
  const before = [baseline, override, join(project, 'scripts/generate-data.ts')].map(sha)
  const r = pilot(['--project', project, '--items', items, '--modules', MODULES, '--baseline', baseline, '--override', override, '--policy', policy, '--out-root', out])
  assert.equal(r.status, 0, r.stderr + r.stdout); assert.equal(r.stderr, '')
  assert.match(r.stdout, new RegExp(`^comparado: ${corpus.length} armas de referencia vs \\d+ generadas\\n`))
  const res = result({ root: out }), rep = JSON.parse(readFileSync(join(res, 'report.json')))
  assert.match(rep.generator.stdout, /weapons\.json/); t.diagnostic(`generador real stderr (${rep.generator.stderr.length} chars):\n${rep.generator.stderr}`)
  assert.equal(rep.compared.weaponsBaseline, corpus.length); assert.equal(sha(join(res, 'weapons.json')), rep.candidateSha256)
  assert.deepEqual([baseline, override, join(project, 'scripts/generate-data.ts')].map(sha), before)
})

// B1: dependencias de --modules ausentes → error explícito de etapa, sin stack ni salida.
for (const [name, make, expected] of [
  ['sin tsx', (m) => mkdirSync(join(m, 'omniframe-items/node_modules'), { recursive: true }), 'falta tsx/dist/cli.mjs'],
  ['sin omniframe-items', (m) => { mkdirSync(join(m, 'tsx/dist'), { recursive: true }); writeFileSync(join(m, 'tsx/dist/cli.mjs'), '') }, 'falta omniframe-items/node_modules'],
]) test(`B1: --modules ${name} falla con ERROR [modules] y sin salida`, (t) => {
  const f = fixture(t), modules = join(f.dir, 'modules'), before = guarded(f).map(sha)
  mkdirSync(modules); make(modules)
  const r = pilot(argsOf(f, { modules }))
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.equal(r.stderr, `ERROR [modules]: ${expected} en ${modules}\n`)
  assert.deepEqual(readdirSync(f.root), []); assert.deepEqual(guarded(f).map(sha), before)
})

test('B2: el reporte declara el override como referencia de bytes, no usada por el generador', (t) => {
  const f = fixture(t), r = pilot(argsOf(f)); assert.equal(r.status, 0, r.stderr)
  const rep = JSON.parse(readFileSync(join(result(f), 'report.json')))
  assert.equal(rep.inputsSha256.override, sha(f.override))
  assert.deepEqual(rep.override, { sha256: sha(f.override), role: 'byte-reference-only', readByGenerator: false, usedForCandidate: false, correctnessEvaluated: false })
})

// B3: manifiesto de contenido de lo realmente copiado (project e items) y cambios durante la corrida.
test('B3: manifiesto determinista, con cobertura exacta y módulos declarados como confiados', (t) => {
  const f = fixture(t); for (let i = 0; i < 2; i++) assert.equal(pilot(argsOf(f)).status, 0)
  const [r1, r2] = readdirSync(f.root).map((n) => JSON.parse(readFileSync(join(f.root, n, 'result/report.json'))))
  assert.deepEqual(r1.sources, r2.sources)
  const { project, items } = r1.sources
  assert.deepEqual(items.files.map((x) => x.path), ['data/harvest.json']); assert.deepEqual(items.excluded, ['.git', 'images', 'node_modules'])
  assert.deepEqual(project.files.map((x) => x.path), ['data/note.txt', 'public/data/weapons.json', 'scripts/generate-data.ts'])
  for (const x of project.files) assert.equal(x.sha256, sha(join(f.project, x.path)))
  assert.equal(items.files[0].sha256, sha(join(f.items, 'data/harvest.json'))); assert.equal(project.count, 3)
  assert.match(project.sha256, /^[a-f0-9]{64}$/); assert.notEqual(project.sha256, items.sha256)
  assert.deepEqual(r1.trusted, { modules: MODULES, authenticated: false, note: 'node_modules, node y tsx se confían: no se hashean ni se autentican' })
})

for (const [name, file] of [['items', (f) => join(f.items, 'data/harvest.json')], ['project', (f) => join(f.project, 'data/note.txt')]]) test(`B3: ${name} cambiado durante la corrida → obsoleto, sin candidato`, (t) => {
  const f = fixture(t, { body: (x) => `fs.appendFileSync(${JSON.stringify(file(x))}, 'x')` }), r = pilot(argsOf(f))
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, new RegExp(`^ERROR \\[stale\\]: candidato obsoleto: cambió ${name} durante la corrida; scratch: `))
  assert.equal(result(f) === null || !existsSync(result(f)), true)
})

// Claves duplicadas: JSON.parse las colapsa en silencio; cada entrada debe rechazarse en su etapa de lectura.
const DUP = {
  anidada: ['{"a":{"b":[{"n":1,"n":2}]}}', `\\$\\["a"\\]\\["b"\\]\\[0\\]\\["n"\\]`],
  escapada: ['{"k":1,"\\u006b":2}', `\\$\\["k"\\]`],
  ['__proto__']: ['{"__proto__":1,"__proto__":2}', `\\$\\["__proto__"\\]`],
  'en arreglo': ['[{"unique_name":"/W/A"},{"x":1,"x":2}]', `\\$\\[1\\]\\["x"\\]`],
}
for (const stage of ['baseline', 'override', 'policy', 'candidate']) for (const [name, [text, path]] of Object.entries(DUP)) test(`claves duplicadas (${name}) en ${stage}: ERROR [${stage}], sin salida ni publicación`, (t) => {
  const f = fixture(t, stage === 'candidate' ? { raw: text } : {}), before = guarded(f).map(sha)
  if (stage !== 'candidate') writeFileSync(f[stage], text)
  const before2 = guarded(f).map(sha), r = pilot(argsOf(f))
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, new RegExp(`^ERROR \\[${stage}\\]: clave duplicada '[^']+' en ${path}\\n?`))
  // candidato: tras el spawn el error añade la línea de diagnóstico con los logs del generador (una sola vez, en un único punto)
  assert.equal(r.stderr.split('\n').length, stage === 'candidate' ? 3 : 2); assert.deepEqual(guarded(f).map(sha), stage === 'candidate' ? before : before2)
  if (stage === 'candidate') assert.equal(result(f) === null || !existsSync(result(f)), true)
  else assert.deepEqual(readdirSync(f.root), [])
})

// X1: la salida del generador (también en éxito) queda íntegra en el reporte, sin interpretarla.
test('X1: stdout y stderr del generador van íntegros al reporte; el candidato sigue siendo revisable', (t) => {
  const f = fixture(t, { body: "console.log('salida uno'); console.error('aviso A: spread sin receptor X'); console.error('aviso B: otro')" })
  const r = pilot(argsOf(f)); assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '')
  const res = result(f), rep = JSON.parse(readFileSync(join(res, 'report.json')))
  assert.deepEqual(rep.generator, { exitCode: 0, stdout: 'salida uno\n', stderr: 'aviso A: spread sin receptor X\naviso B: otro\n', maxBufferBytes: 8388608, decoding: 'utf8', lossless: true,
    note: 'texto íntegro del generador, sin interpretar: una advertencia es una observación a investigar, no una pérdida demostrada' })
  assert.equal(rep.decision, 'ready-for-review'); assert.equal(existsSync(join(res, 'weapons.json')), true)
  assert.match(r.stdout, /\ngenerador: stdout 11 bytes, stderr 45 bytes \(íntegros en report\.json → generator; sin interpretar\)\n/)
})

test('X1: salida del generador mayor que maxBuffer falla explícita, sin candidato', (t) => {
  const f = fixture(t, { body: "process.stderr.write('x'.repeat(9 * 1024 * 1024))" }), r = pilot(argsOf(f))
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, /^ERROR \[generator\]: la salida excede 8388608 bytes y no se descarta en silencio; scratch: /)
  assert.equal(result(f) === null || !existsSync(result(f)), true)
})

// X1b: si el generador falla, su salida completa se conserva en archivos privados del scratch y el error los cita.
test('X1b: generador con exit distinto de 0 retiene stdout y stderr completos en el scratch', (t) => {
  const warn = `${'W'.repeat(700)}\nsegundo aviso\n`
  const f = fixture(t, { body: `console.log('stdout-unico'); process.stderr.write(${JSON.stringify(warn)}); process.exit(3)` }), before = guarded(f).map(sha)
  const r = pilot(argsOf(f)); const run = join(f.root, readdirSync(f.root)[0])
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.equal(r.stderr, `ERROR [generator]: salió con código 3; scratch: ${run}\ndiagnóstico capturado (no garantiza completitud): stdout → ${run}/generator.stdout.log; stderr → ${run}/generator.stderr.log\n`)
  assert.equal(readFileSync(join(run, 'generator.stdout.log'), 'utf8'), 'stdout-unico\n'); assert.equal(readFileSync(join(run, 'generator.stderr.log'), 'utf8'), warn)
  assert.equal(statSync(join(run, 'generator.stderr.log')).mode & 0o777, 0o600)
  assert.equal(existsSync(join(run, 'result')), false); assert.deepEqual(guarded(f).map(sha), before)
})

test('X1b: generador que se mata con SIGKILL no se presenta como diagnóstico completo', (t) => {
  const f = fixture(t, { body: "console.log('antes'); process.kill(process.pid, 'SIGKILL')" }), before = guarded(f).map(sha)
  const r = pilot(argsOf(f)), run = join(f.root, readdirSync(f.root)[0]), where = `stdout → ${run}/generator.stdout.log; stderr → ${run}/generator.stderr.log\n`
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.match(r.stderr, new RegExp(`^ERROR \\[generator\\]: (salió con código 137|terminado por señal SIGKILL); scratch: ${run}\\ndiagnóstico (capturado \\(no garantiza completitud\\)|PARCIAL hasta la interrupción): ${where.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))
  assert.doesNotMatch(r.stderr, /diagnóstico completo/)
  assert.equal(readFileSync(join(run, 'generator.stdout.log'), 'utf8'), 'antes\n')
  assert.equal(existsSync(join(run, 'result')), false); assert.deepEqual(guarded(f).map(sha), before)
})

test('X1b: en desbordamiento el diagnóstico retenido se declara TRUNCADO', (t) => {
  const f = fixture(t, { body: "process.stderr.write('x'.repeat(9 * 1024 * 1024))" }), r = pilot(argsOf(f)), run = join(f.root, readdirSync(f.root)[0])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /diagnóstico TRUNCADO al alcanzar 8388608 bytes \(no es el log completo; puede pasarse por un bloque\): stdout → .*generator\.stdout\.log; stderr → .*generator\.stderr\.log\n$/)
  const size = statSync(join(run, 'generator.stderr.log')).size // retenido parcial: ≥ límite, sin llegar al log completo de 9 MiB
  assert.ok(size >= 8388608 && size < 9 * 1024 * 1024)
})

// X1c: bytes arbitrarios, errores de spawn/timeout y fallo al guardar logs, sin afirmar de más.
const RAW = Buffer.from([0x66, 0xff, 0xfe, 0x0a]) // UTF-8 inválido
test('X1c: log de fallo conserva los bytes exactos aunque no sean UTF-8', (t) => {
  const f = fixture(t, { body: `process.stderr.write(Buffer.from([0x66, 0xff, 0xfe, 0x0a])); process.exit(3)` }), r = pilot(argsOf(f)), run = join(f.root, readdirSync(f.root)[0])
  assert.equal(r.status, 2); assert.deepEqual(readFileSync(join(run, 'generator.stderr.log')), RAW)
})

test('X1c: en éxito con bytes inválidos el reporte declara la decodificación con pérdida', (t) => {
  const f = fixture(t, { body: `process.stderr.write(Buffer.from([0x66, 0xff, 0xfe, 0x0a]))` }), r = pilot(argsOf(f)); assert.equal(r.status, 0, r.stderr)
  const g = JSON.parse(readFileSync(join(result(f), 'report.json'))).generator
  assert.equal(g.decoding, 'utf8'); assert.equal(g.lossless, false); assert.equal(g.stderr, 'f\ufffd\ufffd\n')
  assert.match(r.stdout, /\ngenerador: stdout 0 bytes, stderr 4 bytes \(decodificados como UTF-8 con reemplazo de bytes inválidos; los bytes exactos no se conservan\)\n/)
})

test('X1c: timeout se nombra como tal, con diagnóstico parcial', (t) => {
  const f = fixture(t, { body: 'console.log("antes"); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000)' }), r = pilot(argsOf(f), { env: { ...process.env, WEAPONS_PILOT_GENERATOR_TIMEOUT_MS: '600' } })
  const run = join(f.root, readdirSync(f.root)[0])
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.equal(r.stderr, `ERROR [generator]: excedió el tiempo límite de 600 ms; scratch: ${run}\ndiagnóstico PARCIAL hasta la interrupción: stdout → ${run}/generator.stdout.log; stderr → ${run}/generator.stderr.log\n`)
  assert.equal(existsSync(join(run, 'result')), false)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500) // el generador huérfano termina antes del cleanup
})

test('X1c: tiempo límite inválido se rechaza', (t) => {
  const f = fixture(t), r = pilot(argsOf(f), { env: { ...process.env, WEAPONS_PILOT_GENERATOR_TIMEOUT_MS: 'abc' } })
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'ERROR [args]: WEAPONS_PILOT_GENERATOR_TIMEOUT_MS debe ser un entero positivo\n'); assert.deepEqual(readdirSync(f.root), [])
})

test('X1c: si los logs no se pueden guardar, error controlado sin afirmar diagnóstico', (t) => {
  const f = fixture(t, { body: `fs.writeFileSync(new URL('../../../generator.stderr.log', import.meta.url), 'previo'); process.exit(3)` }), r = pilot(argsOf(f)), run = join(f.root, readdirSync(f.root)[0])
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.equal(r.stderr, `ERROR [generator]: salió con código 3; no se pudieron guardar los logs del generador (EEXIST), sin diagnóstico confiable; scratch: ${run}\n`)
  assert.equal(existsSync(join(run, 'result')), false)
})

// X2: un ID '__proto__' es una clave propia más en el reporte, no se pierde ni se bloquea.
test('X2: cambios de un arma con unique_name __proto__ aparecen como propiedad propia del reporte', (t) => {
  const P = (name, atks) => weapon('__proto__', atks, { name })
  const f = fixture(t, { baseline: [...BASE, P('a', [atk('Hit')])], generated: [...BASE, P('b', [atk('Hit'), atk('Nuevo')])] })
  const r = pilot(argsOf(f)); assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^comparado: 3 armas de referencia vs 3 generadas\ninformativo: \+0 -0 ids, 1 armas con ataques distintos, 1 con campos distintos\n/)
  const rep = JSON.parse(readFileSync(join(result(f), 'report.json')))
  assert.equal(Object.hasOwn(rep.diff.fieldChanges, '__proto__'), true); assert.deepEqual(Object.getOwnPropertyDescriptor(rep.diff.fieldChanges, '__proto__').value, ['name', 'stats'])
  assert.deepEqual(Object.getOwnPropertyDescriptor(rep.diff.attackChanges, '__proto__').value, { added: ['Nuevo'], removed: [], changed: [] })
  assert.equal(rep.decision, 'ready-for-review')
})

test('PRESERVE: scripts previos de package.json siguen y el piloto es explícito', () => {
  const { scripts } = JSON.parse(readFileSync(PKG))
  assert.deepEqual([scripts.build, scripts['build:raw'], scripts['diff:raw'], scripts.census],
    ['node build/build.mjs', 'tsx build/raw-build.ts', 'node build/diff-raw.mjs', 'node build/census-fields.mjs'])
  assert.equal(scripts['pilot:weapons'], 'node build/weapons-pilot.mjs')
})
