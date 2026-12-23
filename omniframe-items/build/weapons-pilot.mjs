// weapons-pilot.mjs — ORQUESTADOR del piloto experimental de armas (#102). NO es decisión de producto.
// Encadena las cuatro etapas independientes de weapons-stages.mjs (harvest → check → judge → seed) pasando artefactos
// explícitos dentro de una corrida en /tmp, se detiene ante cualquier fallo y publica `result/` con el mismo contrato de
// siempre. Es comodidad: cada etapa también se ejecuta sola (`node weapons-stages.mjs <etapa>`). Nunca escribe en las
// entradas ni reemplaza archivos reales. Ver README.md (límites: TOCTOU, procedencia, concurrencia).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOT_CHECKED, boundary, check, checkPolicyPaths, fail, generatorTimeout, harvest, harvestPrepare, index, isObj, judge, mkRun, parse, parseArgs, parsePolicy, publish, readInput, seed, sha, validateRoot } from './weapons-stages.mjs'

const USAGE = `uso: node weapons-pilot.mjs --project DIR --items DIR --modules DIR --baseline FILE --override FILE --policy FILE --out-root DIR
  --project   checkout de Project (se copia; no se modifica)      --baseline  weapons.json de referencia (obligatorio)
  --items     omniframe-items con la cosecha local (se copia)     --override  weapon-stats.override.json (sólo se lee y se vincula por hash)
  --modules   node_modules con tsx y omniframe-items (se enlaza)  --policy    JSON {"protected":[ruta,…]} explícito (obligatorio)
  --out-root  directorio existente, privado, bajo /tmp: se crea allí una corrida nueva
salida: 0 candidato listo para revisión humana · 2 error · 3 bloqueado por pérdida protegida (sin candidato)\n`
const NAMES = ['project', 'items', 'modules', 'baseline', 'override', 'policy', 'out-root']

let current = 'pilot' // etapa más específica iniciada: la usa la frontera para atribuir errores no controlados
function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) { process.stdout.write(USAGE); return 0 }
  const a = parseArgs(argv, NAMES, USAGE)
  generatorTimeout()
  const root = validateRoot(a['out-root'])
  const ctx = harvestPrepare(a)

  // Preflight: lo que no depende del generador se valida antes de crear nada (error de etapa, out-root intacto).
  const raw = Object.fromEntries(['baseline', 'override', 'policy'].map((k) => [k, readInput(k, a[k], k)]))
  ctx.genBytes = readInput('generator', ctx.generatorPath) // mismo orden de lecturas que el piloto previo (baseline, override, política, generador)
  const baselineData = parse('baseline', raw.baseline, a.baseline)
  if (!isObj(parse('override', raw.override, a.override))) fail('override', 'se esperaba un objeto')
  const policy = parsePolicy(raw.policy, a.policy)
  index('baseline', baselineData)
  checkPolicyPaths(policy, baselineData)

  let run
  const newRun = () => run ??= mkRun(root, 'weapons-pilot-')
  const stale = (what) => fail('stale', `candidato obsoleto: cambió ${what} durante la corrida; scratch: ${run}`)

  // Cada etapa recibe rutas de artefactos, no memoria compartida; el orquestador sólo los compone.
  current = 'harvest'
  const h = harvest(ctx, newRun, ['baseline', 'override', 'policy'].map((k) => [k, a[k], sha(raw[k])]))
  current = 'check'
  const c = check({ candidate: h.dir, 'candidate-digest': h.metaSha256, baseline: a.baseline }, newRun)
  if (c.meta.baseline.sha256 !== sha(raw.baseline)) stale('baseline')
  current = 'judge'
  const j = judge({ check: c.dir, policy: a.policy }, newRun)
  if (j.decision.policy.sha256 !== sha(raw.policy)) stale('policy')
  const blocked = j.blocked

  const report = {
    stage: 'weapons-pilot', provenance: 'not-authenticated', humanReviewRequired: true, decision: j.decision.decision,
    compared: { baseline: a.baseline, candidate: h.meta.origin, weaponsBaseline: c.meta.baseline.weapons, weaponsCandidate: c.meta.candidate.weapons },
    generator: h.meta.generator,
    inputsSha256: { baseline: sha(raw.baseline), override: sha(raw.override), policy: sha(raw.policy), generator: h.meta.inputsSha256.generator },
    sources: h.meta.sources,
    override: { sha256: sha(raw.override), role: 'byte-reference-only', readByGenerator: false, usedForCandidate: false, correctnessEvaluated: false },
    trusted: h.meta.trusted,
    candidateSha256: h.meta.candidateSha256, protectedLosses: j.decision.protectedLosses, diff: c.meta.diff,
    notChecked: NOT_CHECKED,
  }
  const files = { 'report.json': `${JSON.stringify(report, null, 2)}\n` }
  // seed sólo corre si no hay bloqueo; entrega a <run>/seed y de allí se copia a result/ (publicación atómica).
  if (!blocked) current = 'seed'
  if (!blocked) files['weapons.json'] = readFileSync(join(seed({ candidate: h.dir, 'candidate-digest': h.metaSha256, decision: j.dir }, newRun).dir, 'weapons.json'))
  current = 'result'
  publish(run, 'result', files)

  const d = c.meta.diff, count = (o) => Object.keys(o).length, gb = h.meta.generatorBytes, g = h.meta.generator
  process.stdout.write(`comparado: ${report.compared.weaponsBaseline} armas de referencia vs ${report.compared.weaponsCandidate} generadas\n`
    + `informativo: +${d.idsAdded.length} -${d.idsRemoved.length} ids, ${count(d.attackChanges)} armas con ataques distintos, ${count(d.fieldChanges)} con campos distintos\n`
    + (gb.stdout || gb.stderr ? `generador: stdout ${gb.stdout} bytes, stderr ${gb.stderr} bytes (${g.lossless ? 'íntegros en report.json → generator; sin interpretar' : 'decodificados como UTF-8 con reemplazo de bytes inválidos; los bytes exactos no se conservan'})\n` : '')
    + `no comprobado: ${report.notChecked.join('; ')}\n`)
  if (blocked) {
    process.stdout.write(`BLOQUEADO: ${report.protectedLosses.length} ruta(s) protegida(s) perdida(s) o cambiada(s); sin candidato. Reporte: ${join(run, 'result/report.json')}\n`)
    return 3
  }
  process.stdout.write(`candidato (requiere revisión humana, puede quedar obsoleto): ${join(run, 'result/weapons.json')}\nreporte: ${join(run, 'result/report.json')}\n`)
  return 0
}

process.exitCode = boundary(() => current, () => main(process.argv.slice(2)))
