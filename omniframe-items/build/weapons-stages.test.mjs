// Pruebas de las cuatro etapas independientes (harvest · check · judge · seed) y del orquestador, vía CLI pública.
// Cada caso comprueba exit, stdout/stderr exactos y los efectos: qué directorios aparecen y que las entradas no cambian.
// Se ejecutan en Docker offline con entradas readonly (ver README.md). Los fixtures viven en /tmp.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const STAGES = fileURLToPath(new URL('./weapons-stages.mjs', import.meta.url))
const PILOT = fileURLToPath(new URL('./weapons-pilot.mjs', import.meta.url))
const MODULES = '/workspace/Project/node_modules'
const shaB = (b) => createHash('sha256').update(b).digest('hex')
const sha = (p) => shaB(readFileSync(p))
const atk = (name, v = 1) => ({ name, damage: v })
const weapon = (id, attacks, extra = {}) => ({ unique_name: id, stats: { attacks }, ...extra })
const BASE = [weapon('/W/A', [atk('Buckshot'), atk('Alt')], { name: 'A' }), weapon('/W/B', [atk('Hit')])]
const CHANGED = [weapon('/W/A', [atk('Buckshot'), atk('New')], { name: 'A2' }), weapon('/W/C', [atk('Hit')])]
const LOST = [weapon('/W/A', [atk('Alt')]), BASE[1]]
const PROTECT = { protected: [[{ key: 'unique_name', value: '/W/A' }, 'stats', 'attacks', { key: 'name', value: 'Buckshot' }]] }
const NOT_CHECKED = 'procedencia/autenticidad de las entradas; escritores concurrentes tras la relectura (TOCTOU); imágenes; paridad con producción más allá del JSON serializado'

function fixture(t, { generated = BASE, body = '', baseline = BASE, policy = PROTECT } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'stages-'))
  t.after(() => { try { rmSync(dir, { recursive: true, force: true }) } catch {} })
  const f = { dir, project: join(dir, 'project'), items: join(dir, 'items'), baseline: join(dir, 'baseline.json'), override: join(dir, 'override.json'), policy: join(dir, 'policy.json') }
  for (const d of ['project/public/data', 'project/scripts', 'items/data', 'items/node_modules']) mkdirSync(join(dir, d), { recursive: true, mode: 0o700 })
  writeFileSync(join(f.project, 'public/data/weapons.json'), '[]'); writeFileSync(join(f.items, 'data/harvest.json'), '{"h":1}')
  writeFileSync(f.baseline, JSON.stringify(baseline)); writeFileSync(f.override, '{"manual":{"x":1}}'); writeFileSync(f.policy, JSON.stringify(policy))
  writeFileSync(join(f.project, 'scripts/generate-data.ts'), `import fs from 'node:fs'
${typeof body === 'function' ? body(f) : body}
fs.writeFileSync(new URL('../public/data/weapons.json', import.meta.url), ${JSON.stringify(JSON.stringify(generated))})`)
  return f
}
const outRoot = (f, name) => { const p = join(f.dir, `out-${name}`); mkdirSync(p, { mode: 0o700 }); return p }
const opts = (o = {}) => ({ encoding: 'utf8', timeout: 150000, killSignal: 'SIGKILL', ...o })
const stage = (name, args, o) => spawnSync(process.execPath, [STAGES, name, ...args], opts(o))
const pilot = (args, o) => spawnSync(process.execPath, [PILOT, ...args], opts(o))
const flags = (obj) => Object.entries(obj).flatMap(([k, v]) => [`--${k}`, v])
const ls = (d) => readdirSync(d).sort()
const only = (root) => { const [n, ...rest] = readdirSync(root); assert.equal(rest.length, 0, `una sola corrida en ${root}`); return n ? join(root, n) : null }
// Contenido de todos los archivos bajo `dir` (para probar que una entrada no cambió).
const tree = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true }).filter((p) => statSync(join(dir, p)).isFile()).sort().map((p) => [p, sha(join(dir, p))]))
const dg = (dir) => sha(join(dir, 'candidate.json')) // digest ESPERADO, entregado aparte al consumidor
const harvestArgs = (f, root) => flags({ project: f.project, items: f.items, modules: MODULES, 'out-root': root })

// Ejecuta las etapas EN ORDEN, cada una sola, con su propio out-root; devuelve las rutas de artefactos.
function chain(t, o = {}) {
  const f = fixture(t, o), r = {}
  const h = stage('harvest', harvestArgs(f, outRoot(f, 'h'))); assert.equal(h.status, 0, h.stderr)
  r.candidate = join(only(join(f.dir, 'out-h')), 'harvest'); r.digest = /^digest: ([a-f0-9]{64})$/m.exec(h.stdout)?.[1]; assert.equal(r.digest, dg(r.candidate))
  const c = stage('check', flags({ candidate: r.candidate, 'candidate-digest': r.digest, baseline: f.baseline, 'out-root': outRoot(f, 'c') })); assert.equal(c.status, 0, c.stderr)
  r.check = join(only(join(f.dir, 'out-c')), 'check')
  const j = stage('judge', flags({ check: r.check, policy: f.policy, 'out-root': outRoot(f, 'j') })); assert.ok([0, 3].includes(j.status), j.stderr)
  r.decision = join(only(join(f.dir, 'out-j')), 'judge')
  return { f, ...r, judgeStatus: j.status }
}
// Preload de prueba: la primera publicación (rename del directorio de artefacto) mata el proceso con SIGKILL.
function killAtPublish(f) {
  const p = join(f.dir, 'kill.mjs')
  writeFileSync(p, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'
fs.renameSync = () => process.kill(process.pid, 'SIGKILL'); syncBuiltinESMExports()`)
  return p
}

// ───────────── harvest ─────────────
test('harvest solo: candidato con procedencia, sin comparar ni decidir ni tocar entradas', (t) => {
  const f = fixture(t, { generated: CHANGED }), root = outRoot(f, 'h'), before = [tree(f.project), tree(f.items), sha(f.baseline), sha(f.override)]
  const r = stage('harvest', harvestArgs(f, root)); assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '')
  const run = only(root), meta = JSON.parse(readFileSync(join(run, 'harvest/candidate.json')))
  assert.match(run, /weapons-harvest-/); assert.deepEqual(ls(run), ['harvest', 'work']); assert.deepEqual(ls(join(run, 'harvest')), ['candidate.json', 'weapons.json'])
  assert.equal(r.stdout, `candidato generado: ${run}/harvest\nsha256: ${meta.candidateSha256}\ndigest: ${sha(join(run, 'harvest/candidate.json'))}\narmas: 2\nprocedencia: no autenticada; sin comparar ni decidir\n`)
  assert.equal(readFileSync(join(run, 'harvest/weapons.json'), 'utf8'), JSON.stringify(CHANGED)); assert.equal(meta.candidateSha256, sha(join(run, 'harvest/weapons.json')))
  assert.equal(meta.schema, 'weapons-candidate/1'); assert.equal(meta.provenance, 'not-authenticated'); assert.equal(meta.inputsSha256.generator, sha(join(f.project, 'scripts/generate-data.ts')))
  assert.deepEqual(meta.sources.items.files.map((x) => x.path), ['data/harvest.json']); assert.equal(meta.generator.exitCode, 0)
  assert.equal('diff' in meta || 'decision' in meta || 'protectedLosses' in meta, false)
  assert.deepEqual([tree(f.project), tree(f.items), sha(f.baseline), sha(f.override)], before)
})

test('harvest rechaza argumentos de otras etapas y entradas ilegibles sin crear nada', (t) => {
  const f = fixture(t), root = outRoot(f, 'h')
  let r = stage('harvest', [...harvestArgs(f, root), '--baseline', f.baseline])
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'ERROR [args]: argumento inválido: --baseline; ver --help\n') // H: una línea en las CLI de etapa
  r = stage('harvest', harvestArgs(f, root).map((x) => x === f.project ? join(f.dir, 'no-existe') : x))
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, /^ERROR \[args\]: --project: ENOENT/)
  assert.deepEqual(ls(root), [])
  mkdirSync(join(f.dir, 'sin-modulos'), { recursive: true })
  r = stage('harvest', harvestArgs(f, root).map((x) => x === MODULES ? join(f.dir, 'sin-modulos') : x))
  assert.equal(r.stderr, `ERROR [modules]: falta tsx/dist/cli.mjs en ${join(f.dir, 'sin-modulos')}\n`); assert.deepEqual(ls(root), [])
})

test('harvest: falla del generador y obsolescencia propia no publican candidato', (t) => {
  const f = fixture(t, { body: 'console.error("aviso"); process.exit(3)' }), root = outRoot(f, 'h')
  const r = stage('harvest', harvestArgs(f, root)), run = only(root)
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.equal(r.stderr, `ERROR [generator]: salió con código 3; scratch: ${run}\ndiagnóstico capturado (no garantiza completitud): stdout → ${run}/generator.stdout.log; stderr → ${run}/generator.stderr.log\n`)
  assert.equal(readFileSync(join(run, 'generator.stderr.log'), 'utf8'), 'aviso\n'); assert.equal(existsSync(join(run, 'harvest')), false)
  const s = fixture(t), sroot = outRoot(s, 'h')
  appendFileSync(join(s.project, 'scripts/generate-data.ts'), `\nfs.appendFileSync(${JSON.stringify(join(s.items, 'data/harvest.json'))}, ' ')`)
  const sr = stage('harvest', harvestArgs(s, sroot))
  assert.equal(sr.status, 2); assert.match(sr.stderr, /^ERROR \[stale\]: candidato obsoleto: cambió items durante la corrida; scratch: /); assert.equal(existsSync(join(only(sroot), 'harvest')), false)
})

// ───────────── check ─────────────
test('check solo: informa diferencias y avisos, no decide ni genera siembra', (t) => {
  const f = fixture(t, { generated: CHANGED, body: 'console.error("spread sin receptor")' }), ho = outRoot(f, 'h')
  assert.equal(stage('harvest', harvestArgs(f, ho)).status, 0)
  const cand = join(only(ho), 'harvest'), root = outRoot(f, 'c'), before = tree(cand), baseBefore = sha(f.baseline)
  const r = stage('check', flags({ candidate: cand, 'candidate-digest': dg(cand), baseline: f.baseline, 'out-root': root })); assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '')
  const run = only(root), meta = JSON.parse(readFileSync(join(run, 'check/check.json')))
  assert.match(run, /weapons-check-/); assert.deepEqual(ls(run), ['check']); assert.deepEqual(ls(join(run, 'check')), ['baseline.json', 'check.json', 'weapons.json'])
  assert.equal(r.stdout, `comparado: 2 armas de referencia vs 2 candidatas\ninformativo: +1 -1 ids, 1 armas con ataques distintos, 1 con campos distintos\navisos: 1\nno comprobado: ${NOT_CHECKED}\ncomprobación: ${run}/check\n`)
  assert.deepEqual(meta.diff, { idsAdded: ['/W/C'], idsRemoved: ['/W/B'], attackChanges: { '/W/A': { added: ['New'], removed: ['Alt'], changed: [] } }, fieldChanges: { '/W/A': ['name', 'stats'] } })
  assert.deepEqual(meta.warnings, [{ kind: 'generator-output', stdoutBytes: 0, stderrBytes: 20, lossless: true, note: 'salida del generador sin interpretar: observación a investigar, no pérdida demostrada' }])
  assert.equal(meta.baseline.sha256, baseBefore); assert.equal(meta.candidate.sha256, sha(join(cand, 'weapons.json'))); assert.deepEqual(meta.notChecked, NOT_CHECKED.split('; '))
  assert.equal(readFileSync(join(run, 'check/baseline.json'), 'utf8'), JSON.stringify(BASE)); assert.deepEqual(tree(cand), before); assert.equal(sha(f.baseline), baseBefore)
})

test('check solo: una pérdida protegida NO es su asunto (exit 0, sin decisión)', (t) => {
  const { f, check } = chain(t, { generated: LOST }) // chain ya corrió check con éxito sobre un candidato que pierde el dato protegido
  const run = join(check, '..'); assert.deepEqual(ls(run), ['check']); assert.equal(Object.keys(JSON.parse(readFileSync(join(check, 'check.json')))).includes('decision'), false)
  assert.deepEqual(JSON.parse(readFileSync(join(check, 'check.json'))).diff.attackChanges['/W/A'], { added: [], removed: ['Buckshot'], changed: [] }); void f
})

test('check no necesita a harvest: acepta un candidato explícito escrito a mano', (t) => {
  const f = fixture(t), dir = join(f.dir, 'a-mano'); mkdirSync(dir)
  const bytes = JSON.stringify(CHANGED); writeFileSync(join(dir, 'weapons.json'), bytes)
  writeFileSync(join(dir, 'candidate.json'), JSON.stringify({ schema: 'weapons-candidate/1', stage: 'harvest', provenance: 'not-authenticated', candidateSha256: shaB(bytes), generator: { exitCode: 0, stdout: '', stderr: '', maxBufferBytes: 1, decoding: 'utf8', lossless: true, note: '' }, generatorBytes: { stdout: 0, stderr: 0 }, sources: {}, inputsSha256: {} }))
  const root = outRoot(f, 'c'), r = stage('check', flags({ candidate: dir, 'candidate-digest': dg(dir), baseline: f.baseline, 'out-root': root }))
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(ls(only(root)), ['check']); assert.equal(existsSync(join(f.dir, 'out-h')), false)
})

test('check: entradas ausentes, alteradas o ambiguas fallan cerrado sin efectos', (t) => {
  const { f, candidate, check } = chain(t)
  const root = outRoot(f, 'x'), snap = [tree(candidate), tree(check), sha(f.baseline)]
  const go = (over) => stage('check', flags({ candidate, 'candidate-digest': dg(candidate), baseline: f.baseline, 'out-root': root, ...over }))
  const alt = (name, mut) => { const d = join(f.dir, name); mkdirSync(d); for (const n of readdirSync(candidate)) writeFileSync(join(d, n), readFileSync(join(candidate, n))); mut(d); return d }
  const cases = [
    [{ candidate: join(f.dir, 'no-existe') }, /^ERROR \[candidate\]: no se puede leer .*no-existe: ENOENT/],
    [{ baseline: join(f.dir, 'no-existe.json') }, /^ERROR \[baseline\]: no se puede leer .*no-existe\.json: ENOENT/],
    [{ candidate: check }, /^ERROR \[candidate\]: contenido inesperado en .*: se esperaba exactamente candidate\.json, weapons\.json\n$/],
    [{ candidate: alt('t1', (d) => appendFileSync(join(d, 'weapons.json'), ' ')) }, /^ERROR \[candidate\]: hash de weapons\.json no coincide con lo declarado \(artefacto alterado o desvinculado\)\n$/],
    [{ candidate: alt('t2', (d) => writeFileSync(join(d, 'otro.txt'), 'x')) }, /^ERROR \[candidate\]: contenido inesperado/],
    [{ candidate: alt('t3', (d) => { rmSync(join(d, 'weapons.json')); symlinkSync(join(candidate, 'weapons.json'), join(d, 'weapons.json')) }) }, /^ERROR \[candidate\]: .*weapons\.json no es un archivo regular\n$/],
    [{ candidate: (symlinkSync(candidate, join(f.dir, 'enlace')), join(f.dir, 'enlace')) }, /^ERROR \[candidate\]: .*enlace no es un directorio regular/],
    [{ candidate: alt('t4', (d) => writeFileSync(join(d, 'candidate.json'), '{"schema":"x"}')) }, /^ERROR \[candidate\]: candidate\.json no coincide con el digest esperado/],
    [{ 'candidate-digest': 'abc' }, /^ERROR \[args\]: --candidate-digest debe ser un SHA-256 hexadecimal/],
  ]
  for (const [over, expected] of cases) { const r = go(over); assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, expected) }
  writeFileSync(join(f.dir, 'dup.json'), '[{"unique_name":"/W/A"},{"x":1,"x":2}]')
  assert.match(go({ baseline: join(f.dir, 'dup.json') }).stderr, /^ERROR \[baseline\]: clave duplicada 'x' en \$\[1\]\["x"\]/)
  assert.deepEqual(ls(root), []); assert.deepEqual([tree(candidate), tree(check), sha(f.baseline)], snap)
})

// ───────────── judge ─────────────
test('judge solo: aplica la política explícita y publica sólo la decisión', (t) => {
  const { f, check, decision } = chain(t, { generated: CHANGED }); const run = join(decision, '..')
  const d = JSON.parse(readFileSync(join(decision, 'decision.json')))
  assert.deepEqual(ls(run), ['judge']); assert.deepEqual(ls(decision), ['decision.json']); assert.equal(d.decision, 'ready-for-review'); assert.equal(d.humanReviewRequired, true)
  assert.deepEqual(d.binding, { checkSha256: sha(join(check, 'check.json')), candidateSha256: JSON.parse(readFileSync(join(check, 'check.json'))).candidate.sha256, baselineSha256: sha(f.baseline) })
  assert.equal(d.policy.sha256, sha(f.policy)); assert.deepEqual(d.protectedLosses, [])
  const root = outRoot(f, 'j2'), before = tree(check), r = stage('judge', flags({ check, policy: f.policy, 'out-root': root }))
  assert.equal(r.stdout, `decisión: ready-for-review (requiere revisión humana)\nDecisión: ${only(root)}/judge/decision.json\n`); assert.equal(r.stderr, ''); assert.deepEqual(tree(check), before)
})

test('judge solo: pérdida protegida bloquea con exit 3 y deja la decisión', (t) => {
  const { f, check, decision, judgeStatus } = chain(t, { generated: LOST }); assert.equal(judgeStatus, 3)
  const d = JSON.parse(readFileSync(join(decision, 'decision.json'))); assert.equal(d.decision, 'block'); assert.deepEqual(d.protectedLosses, PROTECT.protected)
  const root = outRoot(f, 'j2'), r = stage('judge', flags({ check, policy: f.policy, 'out-root': root }))
  assert.equal(r.status, 3); assert.equal(r.stderr, ''); assert.equal(r.stdout, `BLOQUEADO: 1 ruta(s) protegida(s) perdida(s) o cambiada(s). Decisión: ${only(root)}/judge/decision.json\n`)
})

test('judge: política ausente, inválida, ruta inexistente o comprobación alterada fallan sin decisión', (t) => {
  const { f, check } = chain(t), root = outRoot(f, 'x'), before = tree(check)
  const go = (over) => stage('judge', flags({ check, policy: f.policy, 'out-root': root, ...over }))
  const pol = (name, v) => { const p = join(f.dir, name); writeFileSync(p, JSON.stringify(v)); return p }
  const alt = (mut) => { const d = join(f.dir, `alt-${Math.random().toString(36).slice(2)}`); mkdirSync(d); for (const n of readdirSync(check)) writeFileSync(join(d, n), readFileSync(join(check, n))); mut(d); return d }
  const cases = [
    [{ policy: join(f.dir, 'no-existe.json') }, /^ERROR \[policy\]: no se puede leer .*no-existe\.json: ENOENT/],
    [{ policy: pol('p1.json', { protected: [['x']], extra: 1 }) }, /^ERROR \[policy\]: política no soportada/],
    [{ policy: pol('p2.json', { protected: [['no-existe']] }) }, /^ERROR \[policy\]: ruta protegida ausente en la referencia: \["no-existe"\]\n$/],
    [{ check: join(f.dir, 'no-existe') }, /^ERROR \[check\]: no se puede leer/],
    [{ check: alt((d) => appendFileSync(join(d, 'baseline.json'), ' ')) }, /^ERROR \[check\]: hash de baseline\.json no coincide con lo declarado \(artefacto alterado o desvinculado\)\n$/],
    [{ check: alt((d) => appendFileSync(join(d, 'weapons.json'), ' ')) }, /^ERROR \[check\]: hash de weapons\.json no coincide/],
    [{ check: join(check, '..', '..') }, /^ERROR \[check\]: contenido inesperado/],
  ]
  for (const [over, expected] of cases) { const r = go(over); assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, expected) }
  assert.deepEqual(ls(root), []); assert.deepEqual(tree(check), before)
})

// ───────────── seed ─────────────
test('seed solo: entrega sólo el candidato aislado y su vínculo; nada de etapas previas', (t) => {
  const { f, candidate, decision } = chain(t, { generated: CHANGED }), root = outRoot(f, 's'), before = [tree(candidate), tree(decision)]
  const r = stage('seed', flags({ candidate, 'candidate-digest': dg(candidate), decision, 'out-root': root })); assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '')
  const run = only(root), s = JSON.parse(readFileSync(join(run, 'seed/seed.json')))
  assert.match(run, /weapons-seed-/); assert.deepEqual(ls(run), ['seed']); assert.deepEqual(ls(join(run, 'seed')), ['seed.json', 'weapons.json'])
  assert.equal(r.stdout, `candidato aislado (requiere revisión humana, puede quedar obsoleto): ${run}/seed/weapons.json\n`)
  assert.equal(readFileSync(join(run, 'seed/weapons.json'), 'utf8'), JSON.stringify(CHANGED)); assert.equal(s.candidateSha256, sha(join(candidate, 'weapons.json')))
  assert.deepEqual(s.decisionBinding, JSON.parse(readFileSync(join(decision, 'decision.json'))).binding); assert.equal(s.humanReviewRequired, true)
  assert.deepEqual([tree(candidate), tree(decision)], before); assert.equal(readFileSync(join(f.project, 'public/data/weapons.json'), 'utf8'), '[]')
})

test('seed: decisión bloqueada, desvinculada, ausente o alterada no entrega nada', (t) => {
  const ok = chain(t, { generated: CHANGED }), blk = chain(t, { generated: LOST }), root = outRoot(ok.f, 'x')
  const go = (candidate, decision, digest = dg(candidate)) => stage('seed', flags({ candidate, 'candidate-digest': digest, decision, 'out-root': root }))
  const before = [tree(ok.candidate), tree(ok.decision), tree(blk.decision)]
  let r = go(blk.candidate, blk.decision)
  assert.equal(r.status, 3); assert.equal(r.stdout, ''); assert.equal(r.stderr, "BLOQUEADO [seed]: decisión 'block': no se entrega candidato\n")
  r = go(ok.candidate, blk.decision) // decisión de OTRO candidato
  assert.equal(r.status, 2); assert.equal(r.stdout, '')
  assert.equal(r.stderr, `ERROR [seed]: la decisión no corresponde al candidato (decisión: ${JSON.parse(readFileSync(join(blk.decision, 'decision.json'))).binding.candidateSha256}; candidato: ${sha(join(ok.candidate, 'weapons.json'))})\n`)
  r = go(ok.candidate, join(ok.f.dir, 'no-existe')); assert.equal(r.status, 2); assert.match(r.stderr, /^ERROR \[decision\]: no se puede leer .*no-existe: ENOENT/)
  const bad = join(ok.f.dir, 'bad'); mkdirSync(bad); writeFileSync(join(bad, 'decision.json'), readFileSync(join(ok.decision, 'decision.json'), 'utf8').replace('ready-for-review', 'aprobado'))
  r = go(ok.candidate, bad); assert.equal(r.status, 2); assert.match(r.stderr, /^ERROR \[decision\]: decisión no soportada en .*decision\.json\n$/)
  const tamper = join(ok.f.dir, 'tamper'); mkdirSync(tamper); for (const n of readdirSync(ok.candidate)) writeFileSync(join(tamper, n), readFileSync(join(ok.candidate, n)))
  appendFileSync(join(tamper, 'weapons.json'), ' ')
  r = go(tamper, ok.decision); assert.equal(r.status, 2); assert.match(r.stderr, /^ERROR \[candidate\]: hash de weapons\.json no coincide/)
  r = go(ok.decision, ok.decision, dg(ok.candidate)); assert.equal(r.status, 2); assert.match(r.stderr, /^ERROR \[candidate\]: contenido inesperado/)
  assert.deepEqual(ls(root), []); assert.deepEqual([tree(ok.candidate), tree(ok.decision), tree(blk.decision)], before)
})

// ───────────── orden y aislamiento común ─────────────
test('etapas encadenadas a mano dan el mismo resultado que el orquestador', (t) => {
  const { f, candidate, decision, digest } = chain(t, { generated: CHANGED }), sroot = outRoot(f, 's')
  assert.equal(stage('seed', flags({ candidate, 'candidate-digest': digest, decision, 'out-root': sroot })).status, 0)
  const manual = readFileSync(join(only(sroot), 'seed/weapons.json')), proot = outRoot(f, 'p')
  const r = pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': proot }))
  assert.equal(r.status, 0, r.stderr)
  const run = only(proot), rep = JSON.parse(readFileSync(join(run, 'result/report.json')))
  assert.deepEqual(manual, readFileSync(join(run, 'result/weapons.json'))); assert.equal(rep.candidateSha256, shaB(manual))
  assert.deepEqual(ls(run), ['check', 'harvest', 'judge', 'result', 'seed', 'work']) // evidencia conservada, un directorio por etapa
  assert.deepEqual(rep.diff, JSON.parse(readFileSync(join(run, 'check/check.json'))).diff)
  assert.deepEqual(Object.keys(rep), ['stage', 'provenance', 'humanReviewRequired', 'decision', 'compared', 'generator', 'inputsSha256', 'sources', 'override', 'trusted', 'candidateSha256', 'protectedLosses', 'diff', 'notChecked'])
})

test('orquestador con bloqueo: no ejecuta seed y conserva evidencia', (t) => {
  const f = fixture(t, { generated: LOST }), root = outRoot(f, 'p')
  const r = pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': root }))
  const run = only(root); assert.equal(r.status, 3)
  assert.deepEqual(ls(run), ['check', 'harvest', 'judge', 'result', 'work']); assert.deepEqual(ls(join(run, 'result')), ['report.json'])
  assert.equal(JSON.parse(readFileSync(join(run, 'judge/decision.json'))).decision, 'block')
})

test('orquestador: un fallo de etapa se detiene ahí y no oculta el error', (t) => {
  const f = fixture(t, { body: 'process.exit(3)' }), root = outRoot(f, 'p')
  const r = pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': root }))
  const run = only(root); assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, /^ERROR \[generator\]: salió con código 3; scratch: /)
  assert.deepEqual(ls(run), ['generator.stderr.log', 'generator.stdout.log', 'work'])
})

test('interrupción (SIGKILL) al publicar: ninguna etapa deja un artefacto parcial ni siguiente etapa', (t) => {
  const { f, candidate, check, decision, digest } = chain(t, { generated: CHANGED }), pre = killAtPublish(f)
  const run = (cmd, args) => spawnSync(process.execPath, ['--import', pre, ...cmd, ...args], opts())
  const protectedFiles = [tree(candidate), tree(check), tree(decision), sha(f.override)]
  const cases = [
    ['harvest', [STAGES, 'harvest'], harvestArgs(f, outRoot(f, 'k1')), 'harvest'],
    ['check', [STAGES, 'check'], flags({ candidate, 'candidate-digest': digest, baseline: f.baseline, 'out-root': outRoot(f, 'k2') }), 'check'],
    ['judge', [STAGES, 'judge'], flags({ check, policy: f.policy, 'out-root': outRoot(f, 'k3') }), 'judge'],
    ['seed', [STAGES, 'seed'], flags({ candidate, 'candidate-digest': digest, decision, 'out-root': outRoot(f, 'k4') }), 'seed'],
    ['orquestador', [PILOT], flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': outRoot(f, 'k5') }), 'harvest'],
  ]
  for (const [name, cmd, args, art] of cases) {
    const r = run(cmd, args), root = args[args.indexOf('--out-root') + 1], dir = only(root)
    assert.equal(r.signal, 'SIGKILL', name); assert.equal(existsSync(join(dir, art)), false, name); assert.equal(existsSync(join(dir, 'result')), false, name)
    assert.ok(ls(dir).includes('.staging'), name); assert.equal(ls(dir).filter((n) => ['check', 'judge', 'seed'].includes(n) && n !== art).length, 0, name)
  }
  assert.deepEqual([tree(candidate), tree(check), tree(decision), sha(f.override)], protectedFiles)
})

test('--out-root: no privado, symlink fuera de /tmp o ausente se rechaza en cada etapa antes de crear nada', (t) => {
  const { f, candidate, check, decision, digest } = chain(t)
  const open = join(f.dir, 'open'); mkdirSync(open); spawnSync('chmod', ['777', open])
  const link = join(f.dir, 'enlace-raiz'); symlinkSync('/', link)
  const argv = (root) => [['harvest', harvestArgs(f, root)], ['check', flags({ candidate, 'candidate-digest': digest, baseline: f.baseline, 'out-root': root })],
    ['judge', flags({ check, policy: f.policy, 'out-root': root })], ['seed', flags({ candidate, 'candidate-digest': digest, decision, 'out-root': root })]]
  for (const root of [open, link]) for (const [name, args] of argv(root)) {
    const r = stage(name, args)
    assert.equal(r.status, 2, name); assert.equal(r.stdout, '')
    assert.equal(r.stderr, root === link ? 'ERROR [isolation]: --out-root inválido: no puede ser un symlink\n' : 'ERROR [isolation]: --out-root inválido: debe ser directorio propio, modo 0700, bajo /tmp\n') // un symlink se rechaza por lstat, antes de resolverlo
  }
  assert.deepEqual(ls(open), [])
  const r = stage('check', flags({ candidate, 'candidate-digest': digest, baseline: f.baseline })); assert.equal(r.status, 2); assert.equal(r.stderr, 'ERROR [args]: falta --out-root; ver --help\n')
  assert.equal(stage('nada', []).status, 2); assert.equal(stage('--help', []).status, 0)
  for (const n of ['harvest', 'check', 'judge', 'seed']) { const h = stage(n, ['--help']); assert.equal(h.status, 0); assert.match(h.stdout, new RegExp(`^uso: node weapons-stages\\.mjs ${n} `)) }
})

// ───────────── B1: decisión contradictoria / B2: metadatos de harvest alterados ─────────────
const edit = (f, src, name, mut) => { const d = join(f.dir, name); mkdirSync(d); for (const n of readdirSync(src)) writeFileSync(join(d, n), readFileSync(join(src, n))); mut(d); return d }
const rewrite = (file, fn) => { const j = JSON.parse(readFileSync(file)); fn(j); writeFileSync(file, JSON.stringify(j)) }

test('B1 seed: una decisión contradictoria, incompleta o con campos extra se rechaza sin entregar nada', (t) => {
  const { f, candidate, digest, decision } = chain(t, { generated: LOST }) // decisión real: block con 1 pérdida
  const good = chain(t, { generated: CHANGED }), root = outRoot(f, 'x'), before = [tree(candidate), tree(decision)]
  const mutate = (name, fn, src = decision) => edit(f, src, name, (d) => rewrite(join(d, 'decision.json'), fn))
  const loss = PROTECT.protected[0]
  const cases = [
    ['ready con pérdidas', mutate('c1', (j) => { j.decision = 'ready-for-review' }), /^ERROR \[decision\]: decisión contradictoria: 'ready-for-review' con 1 pérdida\(s\) protegida\(s\)\n$/],
    ['block sin pérdidas', mutate('c2', (j) => { j.protectedLosses = [] }), /^ERROR \[decision\]: decisión contradictoria: 'block' sin pérdidas protegidas\n$/],
    ['pérdida fuera de la política', mutate('c3', (j) => { j.protectedLosses = [['otra']] }), /^ERROR \[decision\]: decisión contradictoria: pérdida protegida fuera de la política/],
    ['campo extra', mutate('c4', (j) => { j.extra = 1 }), /^ERROR \[decision\]: decisión no soportada/],
    ['campo ausente', mutate('c5', (j) => { delete j.note }), /^ERROR \[decision\]: decisión no soportada/],
    ['binding con extra', mutate('c6', (j) => { j.binding.extra = 'x' }), /^ERROR \[decision\]: decisión no soportada/],
    ['policy sin hash', mutate('c7', (j) => { j.policy.sha256 = 'x' }), /^ERROR \[decision\]: decisión no soportada/],
    ['pérdidas no son rutas', mutate('c8', (j) => { j.protectedLosses = ['x'] }), /^ERROR \[decision\]: decisión no soportada/],
    ['ready con pérdida y política vacía', mutate('c9', (j) => { j.decision = 'ready-for-review'; j.policy.protected = [] }), /^ERROR \[decision\]: decisión no soportada/],
  ]
  void loss
  for (const [name, dir, expected] of cases) {
    const r = stage('seed', flags({ candidate, 'candidate-digest': digest, decision: dir, 'out-root': root }))
    assert.equal(r.status, 2, name); assert.equal(r.stdout, '', name); assert.match(r.stderr, expected, name)
  }
  assert.deepEqual(ls(root), []); assert.deepEqual([tree(candidate), tree(decision)], before)
  assert.equal(stage('seed', flags({ candidate: good.candidate, 'candidate-digest': good.digest, decision: good.decision, 'out-root': root })).status, 0) // la decisión íntegra sigue entregando
})

test('B2: metadatos de harvest alterados no coinciden con el digest esperado (check y seed)', (t) => {
  const { f, candidate, digest, decision } = chain(t, { generated: CHANGED, body: 'console.error("spread sin receptor")' })
  const root = outRoot(f, 'x'), before = tree(candidate)
  const mutations = {
    'warnings suprimidos': (j) => { j.generatorBytes = { stdout: 0, stderr: 0 }; j.generator.stderr = '' },
    'hash de fuente': (j) => { j.sources.project.sha256 = '0'.repeat(64) },
    'generator.exitCode': (j) => { j.generator.exitCode = 1 },
    'campo extra': (j) => { j.extra = true },
    'esquema': (j) => { delete j.origin },
  }
  for (const [name, fn] of Object.entries(mutations)) {
    const dir = edit(f, candidate, `m-${name.replace(/\W/g, '')}`, (d) => rewrite(join(d, 'candidate.json'), fn))
    const rs = [stage('check', flags({ candidate: dir, 'candidate-digest': digest, baseline: f.baseline, 'out-root': root })),
      stage('seed', flags({ candidate: dir, 'candidate-digest': digest, decision, 'out-root': root }))]
    for (const r of rs) {
      assert.equal(r.status, 2, name); assert.equal(r.stdout, '', name)
      assert.equal(r.stderr, `ERROR [candidate]: candidate.json no coincide con el digest esperado (metadatos alterados o desvinculados)\n`, name)
    }
  }
  assert.deepEqual(ls(root), []); assert.deepEqual(tree(candidate), before)
  const missing = stage('check', flags({ candidate, baseline: f.baseline, 'out-root': root }))
  assert.equal(missing.status, 2); assert.equal(missing.stderr, 'ERROR [args]: falta --candidate-digest; ver --help\n'); assert.deepEqual(ls(root), [])
})

test('B2 límite: sin autenticación, un reemplazo coherente con ancla recalculada se acepta, pero metadatos autocontradictorios no', (t) => {
  const { f, candidate } = chain(t, { generated: CHANGED, body: 'console.error("spread sin receptor")' })
  const forged = edit(f, candidate, 'forjado', (d) => rewrite(join(d, 'candidate.json'), (j) => { j.generatorBytes = { stdout: 0, stderr: 0 }; j.generator.stderr = '' }))
  const root = outRoot(f, 'x'), ok = stage('check', flags({ candidate: forged, 'candidate-digest': dg(forged), baseline: f.baseline, 'out-root': root }))
  assert.equal(ok.status, 0, ok.stderr) // limitación documentada: el digest vincula bytes, no autentica a quien lo entrega
  const incoherent = edit(f, candidate, 'incoherente', (d) => rewrite(join(d, 'candidate.json'), (j) => { j.generatorBytes = { stdout: 0, stderr: 0 } }))
  const r = stage('check', flags({ candidate: incoherent, 'candidate-digest': dg(incoherent), baseline: f.baseline, 'out-root': outRoot(f, 'y') }))
  assert.equal(r.status, 2); assert.match(r.stderr, /^ERROR \[candidate\]: salida del generador inconsistente con generatorBytes/); assert.deepEqual(ls(join(f.dir, 'out-y')), [])
})

// Orden de errores del orquestador con varias entradas inválidas = el del piloto previo (lecturas baseline, override, política, generador; luego parseo).
test('orquestador: con baseline inválido y generador ausente informa primero el generador, como antes', (t) => {
  const f = fixture(t); writeFileSync(f.baseline, '{'); rmSync(join(f.project, 'scripts/generate-data.ts'))
  const root = outRoot(f, 'p'), r = pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': root }))
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.match(r.stderr, /^ERROR \[generator\]: no se puede leer .*generate-data\.ts: ENOENT/); assert.deepEqual(ls(root), [])
})

// S1: una entrada ilegible falla en su etapa con error explícito, nunca con un stack crudo de Node.
// chmod 000 no restringe a root: la prueba exige un uid sin privilegios (en Docker, el usuario por defecto de la imagen).
test('entrada ilegible (subdirectorio chmod 000): harvest y orquestador fallan con ERROR [isolation], sin stack ni salidas', (t) => {
  if (process.getuid() === 0) return t.skip('requiere uid sin privilegios')
  for (const tree_ of ['project', 'items']) {
    const f = fixture(t), secret = join(f[tree_], 'data/secreto'); mkdirSync(secret, { recursive: true }); writeFileSync(join(secret, 'x'), 'x')
    const before = [tree(f.project), tree(f.items), sha(f.baseline), sha(f.override), sha(f.policy)]
    spawnSync('chmod', ['000', secret])
    try {
      const hroot = outRoot(f, 'h'), proot = outRoot(f, 'p')
      const rs = [stage('harvest', harvestArgs(f, hroot)),
        pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': proot }))]
      for (const r of rs) {
        assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, '')
        assert.match(r.stderr, new RegExp(`^ERROR \\[isolation\\]: no se puede leer ${secret}: EACCES[^\\n]*\\n$`)); assert.doesNotMatch(r.stderr, /\n\s+at /)
      }
      assert.deepEqual(ls(hroot), []); assert.deepEqual(ls(proot), [])
    } finally { spawnSync('chmod', ['700', secret]) }
    assert.deepEqual([tree(f.project), tree(f.items), sha(f.baseline), sha(f.override), sha(f.policy)], before)
  }
})

// G0: la salida del generador se conserva en UN solo punto para CUALQUIER fallo posterior al spawn, aunque el generador saliera con 0.
const W_JSON = "new URL('../public/data/weapons.json', import.meta.url)"
const SAY = "console.log('salida-G'); console.error('aviso unico');"
const G0 = [
  ['G0 sin weapons.json', `${SAY} process.exit(0)`, 'generator', 'no produjo weapons\\.json: '],
  ['G0b weapons.json con JSON inválido', `fs.writeFileSync(${W_JSON}, '{'); ${SAY} process.exit(0)`, 'candidate', 'JSON inválido: '],
  ['G0c candidato con claves duplicadas', `fs.writeFileSync(${W_JSON}, '[{"unique_name":"/a","unique_name":"/b"}]'); ${SAY} process.exit(0)`, 'candidate', "clave duplicada 'unique_name' en "],
  ['G0d obsolescencia tras la generación', (f) => `${SAY} fs.appendFileSync(${JSON.stringify(join(f.items, 'data/harvest.json'))}, ' ')`, 'stale', 'candidato obsoleto: cambió items durante la corrida'],
]
for (const [name, body, errStage, msg] of G0) for (const via of ['harvest', 'orquestador']) test(`${name} (${via}): exit 2, error cita logs con los bytes exactos (0600), sin resultado`, (t) => {
  const f = fixture(t, { body }), root = outRoot(f, 'x'), guard = [f.baseline, f.override, f.policy, join(f.project, 'scripts/generate-data.ts'), join(f.project, 'public/data/weapons.json')].map(sha)
  const projectBefore = tree(f.project)
  const r = via === 'harvest' ? stage('harvest', harvestArgs(f, root)) : pilot(flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': root }))
  const run = only(root)
  assert.equal(r.status, 2, r.stderr); assert.equal(r.stdout, '')
  assert.match(r.stderr, new RegExp(`^ERROR \\[${errStage}\\]: ${msg}[^\\n]*; scratch: ${run}\\ndiagnóstico capturado \\(no garantiza completitud\\): stdout → ${run}/generator\\.stdout\\.log; stderr → ${run}/generator\\.stderr\\.log\\n$`))
  assert.equal(readFileSync(join(run, 'generator.stdout.log'), 'utf8'), 'salida-G\n'); assert.equal(readFileSync(join(run, 'generator.stderr.log'), 'utf8'), 'aviso unico\n')
  for (const k of ['stdout', 'stderr']) assert.equal(statSync(join(run, `generator.${k}.log`)).mode & 0o777, 0o600)
  for (const n of ['harvest', 'result', 'check', 'judge', 'seed']) assert.equal(existsSync(join(run, n)), false, n)
  assert.deepEqual([f.baseline, f.override, f.policy, join(f.project, 'scripts/generate-data.ts'), join(f.project, 'public/data/weapons.json')].map(sha), guard); assert.deepEqual(tree(f.project), projectBefore)
})

// A1: el error no controlado del orquestador conserva la etapa más específica conocida (la última iniciada).
test('A1: error no controlado al publicar result se atribuye a la etapa «result», no a «pilot»', (t) => {
  const f = fixture(t), root = outRoot(f, 'x'), pre = join(f.dir, 'boom.mjs')
  writeFileSync(pre, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'
const real = fs.renameSync; fs.renameSync = (a, b) => { if (String(b).endsWith('/result')) throw new Error('boom'); return real(a, b) }; syncBuiltinESMExports()`)
  const r = spawnSync(process.execPath, ['--import', pre, PILOT, ...flags({ project: f.project, items: f.items, modules: MODULES, baseline: f.baseline, override: f.override, policy: f.policy, 'out-root': root })], opts())
  assert.equal(r.status, 2); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'ERROR [result]: error no controlado: boom\n')
})
