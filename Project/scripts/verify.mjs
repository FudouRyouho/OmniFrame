#!/usr/bin/env node
/**
 * verify.mjs — corre la verificación completa en un contenedor limpio.
 *
 * El contenedor arranca vacío: recibe por stdin lo que git tiene, instala con el lock y corre los
 * gates. Lo que pasa acá no depende de nada que esté sólo en una máquina (#133). Sin Docker local,
 * `--host` usa por SSH el de otra (#134): el host sólo necesita Node y git.
 *
 *   node Project/scripts/verify.mjs                      árbol de trabajo, Docker local
 *   node Project/scripts/verify.mjs --host user@servidor  Docker de ese servidor
 *   node Project/scripts/verify.mjs --ref master          un commit, no el árbol de trabajo
 *   node Project/scripts/verify.mjs --images              suma las pruebas de imágenes (~4 min)
 *
 * `OMNIFRAME_VERIFY_HOST` fija el host por defecto. Sale con 0 sólo si pasan todos los gates.
 */
import { execFileSync, spawn } from 'node:child_process'
import { parseArgs } from 'node:util'

const IMAGE = 'node:22.24.0-bookworm@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63'

// Cada gate corre en su grupo; los grupos van en paralelo. El lint queda afuera porque no es binario.
const GATE_GROUPS = [
  [['pnpm test', 'Project', 'pnpm test']],
  [
    ['tsc -b', 'Project', 'pnpm exec tsc -b --noEmit'],
    ['vite build', 'Project', 'pnpm exec vite build'],
    ['validate:docs', 'Project', 'pnpm run validate:docs'],
    ['references-layout', '.', 'node Project/scripts/references-layout.mjs'],
    ['audit:data', 'Project', 'pnpm run audit:data'],
    ['tests de Python', '.', "python3 -m unittest discover -s Project/scripts/__tests__ -p 'test_*.py'"],
  ],
]
const IMAGE_GATES = [['test:images', 'omniframe-items', 'pnpm run test:images']]

const CONTAINER_SCRIPT = (groups) => `
work=$(mktemp -d); logs=$(mktemp -d)
cd "$work" && tar x || exit 1
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0 CI=1
gate() {
  local name=$1 dir=$2 command=$3 start=$SECONDS code log
  log=$(mktemp -p "$logs")
  (cd "$work/$dir" && bash -c "$command") >"$log" 2>&1; code=$?
  if [ $code -eq 0 ]; then echo "✓ $name ($((SECONDS - start)) s)"; return; fi
  touch "$logs/failed"
  { echo "✗ $name (exit $code)"; tail -n 60 "$log" | sed 's/^/    /'; } >"$log.report"; cat "$log.report"
}
gate 'instalación' . 'corepack enable && pnpm install --frozen-lockfile'
[ -e "$logs/failed" ] && exit 1
${groups.map((gates) => `( ${gates.map((gate) => `gate ${gate.map(quote).join(' ')}`).join('; ')} ) &`).join('\n')}
wait
[ ! -e "$logs/failed" ]
`

const quote = (text) => `'${text.replaceAll("'", `'\\''`)}'`
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

function readOptions() {
  try {
    const { values } = parseArgs({
      options: { host: { type: 'string' }, ref: { type: 'string' }, images: { type: 'boolean', default: false } },
    })
    const host = values.host ?? process.env.OMNIFRAME_VERIFY_HOST
    if (host?.startsWith('-')) throw new Error(`host inválido: ${host}`)
    return { ...values, host }
  } catch (error) {
    return fail(error.message)
  }
}

/** Commit con lo que se va a verificar. `stash create` lo arma sin tocar el árbol ni la pila de stash. */
function resolveSnapshot(ref) {
  if (ref) {
    try {
      return git('rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`)
    } catch {
      return fail(`no existe el commit ${ref}`)
    }
  }
  const untracked = git('ls-files', '--others', '--exclude-standard')
  if (untracked) {
    console.warn(`⚠️ sin seguimiento, NO se verifican (sumalos con git add):\n${untracked.replace(/^/gm, '  · ')}`)
  }
  return git('stash', 'create') || git('rev-parse', 'HEAD')
}

function startContainer(host, groups) {
  const script = Buffer.from(CONTAINER_SCRIPT(groups)).toString('base64')
  const run = ['run', '--rm', '-i', IMAGE, 'bash', '-c', `source <(echo ${script} | base64 -d)`]
  const stdio = ['pipe', 'inherit', 'inherit']
  if (!host) return spawn('docker', run, { stdio })
  return spawn('ssh', ['-T', '-o', 'BatchMode=yes', host, ['docker', ...run].map(quote).join(' ')], { stdio })
}

const finished = (child, name) =>
  new Promise((resolve) => {
    child.on('error', (error) => fail(`no se pudo ejecutar ${name}: ${error.message}`))
    child.on('close', (code) => resolve(code ?? 1))
  })

const { host, ref, images } = readOptions()
process.chdir(git('rev-parse', '--show-toplevel'))
const snapshot = resolveSnapshot(ref)
console.log(`Verificando ${ref ?? 'el árbol de trabajo'} (${snapshot.slice(0, 7)}) en ${host ?? 'Docker local'}`)

const container = startContainer(host, images ? [...GATE_GROUPS, IMAGE_GATES] : GATE_GROUPS)
const archive = spawn('git', ['archive', '--format=tar', snapshot], { stdio: ['ignore', 'pipe', 'inherit'] })
// Si el contenedor muere antes de leer todo, manda su exit code, no el EPIPE.
container.stdin.on('error', () => {})
archive.stdout.pipe(container.stdin)

const [containerCode, archiveCode] = await Promise.all([
  finished(container, host ? 'ssh' : 'docker (¿falta --host?)'),
  finished(archive, 'git archive'),
])
if (containerCode !== 0 || archiveCode !== 0) fail('la verificación no pasó')
console.log('✓ verificación completa')
