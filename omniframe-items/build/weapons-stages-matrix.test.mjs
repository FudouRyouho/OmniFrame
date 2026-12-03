// Matriz entrada×fallo (#102, L7/L8), dirigida por tabla y por la CLI pública: weapons-stages.mjs (harvest/check/judge/seed)
// y weapons-pilot.mjs. Cada celda muta UNA entrada de una copia de la cadena válida (ausente, sin permisos, tipo equivocado,
// symlink, fifo) y exige el oráculo fijado en L7/L8 — NO se ajusta a los resultados:
//   · fallo de validación: exit 2, UNA línea `ERROR [etapa]: …` en stderr, cero líneas de traza, stdout vacío,
//     entradas intactas (hash/modo/tipo) y sin residuos en --out-root;
//   · bloqueo legítimo del juez/seed: exit 3; éxito: exit 0 sin traza.
// Excepciones declaradas en L8: (G) ficheros internos que el piloto no declara (project/public/**, items/data/**) no se exigen:
// sólo se pide «sin traza, entradas intactas y error con forma ERROR [etapa]»; el fallo del propio generador conserva scratch y logs
// (su stderr de dos líneas está probado en weapons-pilot.test.mjs); los symlinks INTERNOS de --modules (pnpm) se permiten.
// Se salta bajo uid 0 (chmod 000 no restringe a root). Corre en Docker offline con el uid por defecto de la imagen.
import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const STAGES = fileURLToPath(new URL('./weapons-stages.mjs', import.meta.url))
const PILOT = fileURLToPath(new URL('./weapons-pilot.mjs', import.meta.url))
const MODULES = '/workspace/Project/node_modules'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const exists = (p) => { try { lstatSync(p); return true } catch { return false } }
const mk = (p, mode) => { mkdirSync(p, { recursive: true }); if (mode !== undefined) chmodSync(p, mode) }
const wr = (p, s) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, s) }
function fixPerms(p) { // sólo para poder borrar el scratch de la prueba
  try { const st = lstatSync(p); if (st.isSymbolicLink() || (!st.isDirectory() && !st.isFile())) return
    chmodSync(p, st.isDirectory() ? 0o700 : 0o600); if (st.isDirectory()) for (const n of readdirSync(p)) fixPerms(join(p, n)) } catch {}
}
const rmTree = (p) => { fixPerms(p); rmSync(p, { recursive: true, force: true }) }

const WEAPONS = [{ unique_name: '/W/A', name: 'Alpha', stats: { attacks: [{ name: 'shot', damage: 10 }] } }, { unique_name: '/W/B', name: 'Bravo', stats: { attacks: [] } }]
const WEAPONS_BLK = [{ ...WEAPONS[0], name: 'Beta' }, WEAPONS[1]]
const GEN = `import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const src = JSON.parse(readFileSync('../omniframe-items/data/source.json', 'utf8'))
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/weapons.json', JSON.stringify(src, null, 2) + '\\n')
console.log('fixture: ' + src.length + ' armas')
`

function buildBase(b) {
  wr(`${b}/project/package.json`, '{"name":"fixture-project"}\n'); wr(`${b}/project/scripts/generate-data.ts`, GEN); wr(`${b}/project/public/data/README.txt`, 'fixture\n')
  wr(`${b}/items/package.json`, '{"name":"fixture-items"}\n'); wr(`${b}/items/data/source.json`, JSON.stringify(WEAPONS, null, 2) + '\n')
  // --modules como pnpm: tsx/dist/cli.mjs real, el resto enlaces; tsx/node_modules y package.json enlazados.
  const tsx = realpathSync(join(MODULES, 'tsx'))
  mk(`${b}/modules/tsx/dist`)
  for (const n of readdirSync(`${tsx}/dist`)) if (n !== 'cli.mjs') symlinkSync(`${tsx}/dist/${n}`, `${b}/modules/tsx/dist/${n}`)
  copyFileSync(`${tsx}/dist/cli.mjs`, `${b}/modules/tsx/dist/cli.mjs`)
  symlinkSync(`${tsx}/package.json`, `${b}/modules/tsx/package.json`); symlinkSync(dirname(tsx), `${b}/modules/tsx/node_modules`)
  wr(`${b}/modules/omniframe-items/node_modules/.keep`, '')
  wr(`${b}/baseline/weapons.json`, JSON.stringify(WEAPONS, null, 2) + '\n'); wr(`${b}/baseline-block/weapons.json`, JSON.stringify(WEAPONS_BLK, null, 2) + '\n')
  wr(`${b}/override/weapon-stats.override.json`, '{"/W/A":{"note":"fixture"}}\n')
  wr(`${b}/policy/policy.json`, JSON.stringify({ protected: [[{ key: 'unique_name', value: '/W/A' }, 'name']] }) + '\n')
}

// Huella de un árbol: tipo, modo, tamaño y hash por entrada (enlaces: destino). Detecta cualquier modificación de las entradas.
function snap(root, excl) {
  const out = []
  const walk = (p) => {
    const rel = p.slice(root.length) || '/'
    let st; try { st = lstatSync(p) } catch (e) { out.push(`${rel} LSTATERR ${e.code}`); return }
    if (st.isSymbolicLink()) out.push(`${rel} L ${readlinkSync(p)}`)
    else if (st.isDirectory()) {
      out.push(`${rel} D ${(st.mode & 0o7777).toString(8)}`)
      let names; try { names = readdirSync(p).sort() } catch (e) { out.push(`${rel} UNLISTABLE ${e.code}`); return }
      for (const c of names) if (!excl.has(join(p, c))) walk(join(p, c))
    } else if (st.isFile()) { let h; try { h = sha(readFileSync(p)) } catch (e) { h = `UNREADABLE:${e.code}` }; out.push(`${rel} F ${(st.mode & 0o7777).toString(8)} ${st.size} ${h}`) }
    else out.push(`${rel} OTHER ${(st.mode & 0o170000).toString(8)}`)
  }
  walk(root)
  return sha(out.join('\n'))
}
// Contenido de --out-root (siguiendo su destino): cualquier cosa nueva tras un fallo es un residuo.
function residue(outp, fix) {
  if (!exists(outp)) return []
  let real; try { real = realpathSync(outp); if (!lstatSync(real).isDirectory()) return ['<out-root no es directorio>'] } catch (e) { return [`<no resoluble ${e.code}>`] }
  if (fix) { try { chmodSync(real, 0o700) } catch {} }
  const acc = [], walk = (p, rel) => {
    let st; try { st = lstatSync(p) } catch (e) { acc.push(`${rel} <lstat ${e.code}>`); return }
    acc.push(`${rel} ${st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other'}`)
    if (st.isDirectory()) { let ns = []; try { ns = readdirSync(p).sort() } catch (e) { acc.push(`${rel} <unlistable ${e.code}>`) } for (const c of ns) walk(join(p, c), `${rel}/${c}`) }
  }
  let names; try { names = readdirSync(real).sort() } catch (e) { return [`<unlistable ${e.code}>`] }
  for (const c of names) walk(join(real, c), c)
  return acc
}
let decoy = 0
function mutate(d, target, kind) {
  const p = join(d, target)
  if (kind === 'absent') return rmTree(p)
  if (kind === 'noperm') return chmodSync(p, 0)
  if (kind === 'mode755') return chmodSync(p, 0o755)
  if (kind === 'extraFile') return writeFileSync(join(p, 'extra.txt'), 'x')
  if (kind === 'wrongtype') { const wasDir = lstatSync(p).isDirectory(); rmTree(p); if (wasDir) wr(p, 'x'); else { mk(p); writeFileSync(join(p, 'x'), 'x') } return }
  // pnpm enlaza al paquete REAL completo; mover sólo cli.mjs a un decoy lo separaría de sus hermanos y rompería tsx por el fixture, no por el piloto.
  if (kind === 'symlink' && target.endsWith('tsx/dist/cli.mjs')) { rmTree(p); return symlinkSync(join(realpathSync(join(MODULES, 'tsx')), 'dist/cli.mjs'), p) }
  if (kind === 'symlink') { const dest = target === 'out' ? join(d, 'outreal') : join(d, 'decoy', String(++decoy)); mkdirSync(dirname(dest), { recursive: true }); renameSync(p, dest); return symlinkSync(dest, p) }
  if (kind === 'fifo') { rmTree(p); return new Promise((res, rej) => spawn('/usr/bin/mkfifo', [p]).on('exit', (c) => (c === 0 ? res() : rej(new Error('mkfifo'))))) }
  throw new Error(`kind ${kind}`)
}
// Cada subproceso acotado (60 s, SIGKILL) y esperado hasta el cierre: no quedan procesos.
const run = (script, args) => new Promise((resolve) => {
  const c = spawn(process.execPath, [script, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); let stdout = '', stderr = ''
  c.stdout.on('data', (b) => { stdout += b }); c.stderr.on('data', (b) => { stderr += b })
  const timer = setTimeout(() => c.kill('SIGKILL'), 60000)
  c.on('close', (status, signal) => { clearTimeout(timer); resolve({ status, signal, stdout, stderr }) })
})

// ───── tabla ─────
const KINDS = ['absent', 'noperm', 'wrongtype', 'symlink', 'fifo']
const H = [['project', 'in/project', 'dir'], ['generador', 'in/project/scripts/generate-data.ts', 'file'], ['project/public', 'in/project/public', 'dir'], ['project/public/data/README.txt', 'in/project/public/data/README.txt', 'file'],
  ['items', 'in/items', 'dir'], ['items/data/source.json', 'in/items/data/source.json', 'file'], ['items/data', 'in/items/data', 'dir'], ['modules', 'in/modules', 'dir'], ['modules/tsx', 'in/modules/tsx', 'dir'],
  ['modules/tsx/dist/cli.mjs', 'in/modules/tsx/dist/cli.mjs', 'file'], ['modules/omniframe-items/node_modules', 'in/modules/omniframe-items/node_modules', 'dir'], ['out-root', 'out', 'dir']]
const G_ENTRIES = new Set(['project/public', 'project/public/data/README.txt', 'items/data/source.json', 'items/data']) // L8 (2): no declarados por el piloto
const INTERNAL_PNPM = new Set(['modules/tsx', 'modules/tsx/dist/cli.mjs', 'modules/omniframe-items/node_modules']) // L8 (1): enlaces internos permitidos
const dir = (d, r) => join(d, r)
const TABLE = {
  harvest: { script: STAGES, entries: H, copy: [], args: (d) => ['harvest', '--project', dir(d, 'in/project'), '--items', dir(d, 'in/items'), '--modules', dir(d, 'in/modules'), '--out-root', dir(d, 'out')] },
  check: { script: STAGES, copy: [['candidate', 'in/candidate']], entries: [['candidate', 'in/candidate', 'dir'], ['candidate/candidate.json', 'in/candidate/candidate.json', 'file'], ['candidate/weapons.json', 'in/candidate/weapons.json', 'file'], ['baseline', 'in/baseline/weapons.json', 'file'], ['out-root', 'out', 'dir']],
    args: (d, o, ctx) => ['check', '--candidate', dir(d, 'in/candidate'), ...(o.noDigest ? [] : ['--candidate-digest', o.digest ?? ctx.digest]), '--baseline', dir(d, 'in/baseline/weapons.json'), '--out-root', dir(d, 'out')] },
  judge: { script: STAGES, copy: [['check', 'in/check']], entries: [['check', 'in/check', 'dir'], ['check/check.json', 'in/check/check.json', 'file'], ['check/baseline.json', 'in/check/baseline.json', 'file'], ['check/weapons.json', 'in/check/weapons.json', 'file'], ['policy', 'in/policy/policy.json', 'file'], ['out-root', 'out', 'dir']],
    args: (d) => ['judge', '--check', dir(d, 'in/check'), '--policy', dir(d, 'in/policy/policy.json'), '--out-root', dir(d, 'out')] },
  seed: { script: STAGES, copy: [['candidate', 'in/candidate'], ['decision', 'in/decision']], entries: [['candidate', 'in/candidate', 'dir'], ['candidate/candidate.json', 'in/candidate/candidate.json', 'file'], ['candidate/weapons.json', 'in/candidate/weapons.json', 'file'], ['decision', 'in/decision', 'dir'], ['decision/decision.json', 'in/decision/decision.json', 'file'], ['out-root', 'out', 'dir']],
    args: (d, o, ctx) => ['seed', '--candidate', dir(d, 'in/candidate'), ...(o.noDigest ? [] : ['--candidate-digest', o.digest ?? ctx.digest]), '--decision', dir(d, 'in/decision'), '--out-root', dir(d, 'out')] },
  pilot: { script: PILOT, entries: [...H.slice(0, 11), ['baseline', 'in/baseline/weapons.json', 'file'], ['override', 'in/override/weapon-stats.override.json', 'file'], ['policy', 'in/policy/policy.json', 'file'], ['out-root', 'out', 'dir']], copy: [],
    args: (d, o) => ['--project', dir(d, 'in/project'), '--items', dir(d, 'in/items'), '--modules', dir(d, 'in/modules'), '--baseline', dir(d, o.baseline ?? 'in/baseline/weapons.json'), '--override', dir(d, 'in/override/weapon-stats.override.json'), '--policy', dir(d, 'in/policy/policy.json'), '--out-root', dir(d, 'out')] },
}
const expectOf = (label, kind) => G_ENTRIES.has(label) && ['absent', 'wrongtype'].includes(kind) ? 'g' : INTERNAL_PNPM.has(label) && kind === 'symlink' ? 'ok' : 'err'
const cells = []
for (const [stage, S] of Object.entries(TABLE)) {
  for (const [label, target, ] of S.entries) for (const kind of KINDS) cells.push({ id: `${stage}|${label}|${kind}`, stage, expect: expectOf(label, kind), target, kind })
  if (stage === 'check' || stage === 'seed') for (const [n, o] of [['digest ausente', { noDigest: true }], ['digest malformado', { digest: 'xyz' }], ['digest incorrecto', { digest: '0'.repeat(64) }]]) cells.push({ id: `${stage}|${n}`, stage, expect: 'err', o })
  if (stage !== 'pilot') cells.push({ id: `${stage}|out-root modo 0755`, stage, expect: 'err', target: 'out', kind: 'mode755' })
}
for (const [stage, target] of [['check', 'in/candidate'], ['judge', 'in/check'], ['seed', 'in/decision']]) cells.push({ id: `${stage}|${target} con fichero extra`, stage, expect: 'err', target, kind: 'extraFile' })
// H: argumentos inválidos en las CLI de etapa → UNA línea (el orquestador conserva su salida de uso).
for (const [id, argv] of [['harvest|argumento desconocido', ['harvest', '--bogus', 'x']], ['check|sin argumentos', ['check']], ['judge|argumento repetido', ['judge', '--check', 'a', '--check', 'b']], ['etapa desconocida', ['nada']]]) cells.push({ id, argv, expect: 'args' })
cells.push({ id: 'CONTROL harvest', stage: 'harvest', expect: 'ok' }, { id: 'CONTROL check', stage: 'check', expect: 'ok' }, { id: 'CONTROL judge', stage: 'judge', expect: 'ok' },
  { id: 'CONTROL judge bloquea', stage: 'judge', expect: 'block', art: [['checkBlock', 'in/check']] }, { id: 'CONTROL seed', stage: 'seed', expect: 'ok' },
  { id: 'CONTROL seed bloqueado', stage: 'seed', expect: 'block', art: [['candidate', 'in/candidate'], ['decisionBlock', 'in/decision']] },
  { id: 'CONTROL pilot', stage: 'pilot', expect: 'ok' }, { id: 'CONTROL pilot bloquea', stage: 'pilot', expect: 'block', o: { baseline: 'in/baseline-block/weapons.json' } })

const skip = process.getuid() === 0 && 'requiere uid sin privilegios (chmod 000 no restringe a root)'
describe('matriz entrada×fallo por CLI pública', { skip, concurrency: 6 }, () => {
  const W = mkdtempSync(join(tmpdir(), 'w102m-')), ART = {}, ctx = {}
  before(async () => {
    buildBase(join(W, 'base')); const B = join(W, 'base'), po = (n) => { const d = join(W, 'prep', n); mk(d, 0o700); return d }
    const h = await run(STAGES, ['harvest', '--project', `${B}/project`, '--items', `${B}/items`, '--modules', `${B}/modules`, '--out-root', po('h')]); assert.equal(h.status, 0, h.stderr)
    ART.candidate = /candidato generado: (.+)/.exec(h.stdout)[1].trim(); ctx.digest = /digest: ([0-9a-f]{64})/.exec(h.stdout)[1]
    const c = await run(STAGES, ['check', '--candidate', ART.candidate, '--candidate-digest', ctx.digest, '--baseline', `${B}/baseline/weapons.json`, '--out-root', po('c')]); assert.equal(c.status, 0, c.stderr)
    ART.check = /comprobación: (.+)/.exec(c.stdout)[1].trim()
    const j = await run(STAGES, ['judge', '--check', ART.check, '--policy', `${B}/policy/policy.json`, '--out-root', po('j')]); assert.equal(j.status, 0, j.stderr)
    ART.decision = dirname(/Decisión: (.+)/.exec(j.stdout)[1].trim())
    const cb = await run(STAGES, ['check', '--candidate', ART.candidate, '--candidate-digest', ctx.digest, '--baseline', `${B}/baseline-block/weapons.json`, '--out-root', po('cb')]); assert.equal(cb.status, 0, cb.stderr)
    ART.checkBlock = /comprobación: (.+)/.exec(cb.stdout)[1].trim()
    const jb = await run(STAGES, ['judge', '--check', ART.checkBlock, '--policy', `${B}/policy/policy.json`, '--out-root', po('jb')]); assert.equal(jb.status, 3, jb.stderr)
    ART.decisionBlock = dirname(/Decisión: (.+)/.exec(jb.stdout)[1].trim())
  })
  after(() => rmTree(W))

  let seq = 0
  for (const c of cells) it(c.id, async () => {
    const d = join(W, 'cells', `c${++seq}`); mk(d); const B = join(W, 'base')
    try {
      let argv
      if (c.argv) argv = [STAGES, c.argv]
      else {
        const S = TABLE[c.stage]
        cpSync(B, join(d, 'in'), { recursive: true, verbatimSymlinks: true }); mk(join(d, 'out'), 0o700)
        for (const [k, rel] of c.art ?? S.copy) cpSync(ART[k], join(d, rel), { recursive: true, verbatimSymlinks: true })
        if (c.kind) await mutate(d, c.target, c.kind)
        argv = [S.script, S.args(d, c.o ?? {}, ctx)]
      }
      const excl = new Set([join(d, 'out'), join(d, 'outreal')]), before = snap(d, excl), pre = residue(join(d, 'out'), false)
      const r = await run(...argv)
      const after = snap(d, excl), res = residue(join(d, 'out'), true).filter((x) => !pre.includes(x))
      const lines = r.stderr.replace(/\n$/, '').split('\n').filter(Boolean), trace = /^\s+at |node:internal/m.test(r.stderr)
      const msg = JSON.stringify({ status: r.status, signal: r.signal, stderr: r.stderr.slice(0, 500), stdout: r.stdout.slice(0, 200), residue: res.slice(0, 8) })
      assert.equal(trace, false, `traza en stderr: ${msg}`); assert.equal(before, after, `entradas modificadas: ${msg}`)
      if (c.expect === 'err' || c.expect === 'args') {
        assert.equal(r.status, 2, msg); assert.equal(lines.length, 1, `stderr debe ser una línea: ${msg}`); assert.match(lines[0], /^ERROR \[[a-z]+\]: .+/, msg); assert.equal(r.stdout, '', msg)
        if (c.expect === 'err') assert.deepEqual(res, [], `residuos en out-root: ${msg}`)
      } else if (c.expect === 'ok') { assert.equal(r.status, 0, msg) }
      else if (c.expect === 'block') { assert.equal(r.status, 3, msg) }
      else { // g: fichero interno no declarado por el piloto (L8 (2)): éxito o error con forma de etapa, nunca traza
        assert.ok([0, 2].includes(r.status), msg); if (r.status === 2) { assert.match(r.stderr, /^ERROR \[[a-z]+\]: /, msg); assert.equal(r.stdout, '', msg) }
      }
    } finally { rmTree(d) }
  })
})
