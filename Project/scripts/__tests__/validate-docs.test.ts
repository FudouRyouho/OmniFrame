/**
 * @domain Tooling / Validador del corpus `docs/`
 *
 * Ejercita `validate-docs.mjs` COMO BINARIO sobre una raíz de repo falsa: el script resuelve `REPO`
 * desde su propia ubicación (`<repo>/Project/scripts/`), así que copiarlo a un árbol temporal lo
 * apunta a un `docs/` de fixture sin tocar el corpus real.
 *
 * Existe porque `docs/AGENTS.md` (§Pre-flight 1) exime a `AGENTS.md` del frontmatter: si `EXENTOS`
 * deriva de la regla, el validador falla en el propio archivo de reglas, o deja de exigirlo a los demás.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const SCRIPT = path.resolve(__dirname, '../validate-docs.mjs')

const FRONTMATTER = [
  '---',
  'Estado: "activo"',
  'Rol: "fixture"',
  'Impacto_ID: "T-0"',
  'Fidelidad_Fisica: "docs/ok.md"',
  'Fecha_de_creacion: "2026-01-01"',
  'Fecha_de_actualizacion: "2026-01-01"',
  '---',
  '',
  '# ok',
  '',
].join('\n')

let root: string
let out: string

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-docs-'))
  fs.mkdirSync(path.join(root, 'Project/scripts'), { recursive: true })
  fs.mkdirSync(path.join(root, 'Project/src'), { recursive: true })
  fs.mkdirSync(path.join(root, 'docs/governance'), { recursive: true })
  fs.mkdirSync(path.join(root, 'references/wiki'), { recursive: true })
  fs.copyFileSync(SCRIPT, path.join(root, 'Project/scripts/validate-docs.mjs'))
  fs.writeFileSync(path.join(root, 'docs/ok.md'), FRONTMATTER)
  fs.writeFileSync(path.join(root, 'docs/AGENTS.md'), '# Reglas sin frontmatter\n')
  fs.writeFileSync(path.join(root, 'docs/README.md'), '# Índice sin frontmatter\n')
  fs.writeFileSync(path.join(root, 'docs/sin-frontmatter.md'), '# Sin frontmatter\n')
  const r = spawnSync('node', [path.join(root, 'Project/scripts/validate-docs.mjs')], { encoding: 'utf-8' })
  out = r.stdout + r.stderr
})

afterAll(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('validate-docs — exención de frontmatter', () => {
  it('no exige frontmatter a docs/AGENTS.md', () => {
    expect(out).not.toMatch(/AGENTS\.md\s*\n[^\n]*sin frontmatter YAML/)
  })

  it('sigue eximiendo a README.md', () => {
    expect(out).not.toMatch(/README\.md\s*\n[^\n]*sin frontmatter YAML/)
  })

  it('sigue exigiendo frontmatter a un .md ordinario', () => {
    expect(out).toMatch(/sin-frontmatter\.md[\s\S]*?sin frontmatter YAML/)
  })
})

/**
 * Los baselines guardan sus claves con `/`. En Windows `path.relative` devuelve `\`: sin normalizar,
 * ninguna clave coincide y toda la deuda registrada se reporta como nueva (#132). El separador de
 * Windows se simula para que la regla se verifique también en Linux.
 */
const WINDOWS_SEPARATOR = `data:text/javascript,${encodeURIComponent(
  String.raw`import path from 'node:path'
const relative = path.relative
path.relative = (from, to) => relative(from, to).replaceAll('/', '\\')
path.sep = '\\'`,
)}`

describe.each([
  ['del sistema', []],
  ['de Windows', ['--import', WINDOWS_SEPARATOR]],
])('validate-docs — baselines con separador %s', (_name, nodeArgs) => {
  const DOC = 'docs/domains/deuda.md'
  const REF = 'references/wiki/mechanics/deuda.md'
  const BASELINE = 'docs/governance/docs-date-baseline.json'
  const REF_BASELINE = 'docs/governance/references-header-baseline.json'

  let repo: string
  const writeFile = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true })
    fs.writeFileSync(path.join(repo, rel), text)
  }
  const baselineKeys = (rel: string) => Object.keys(JSON.parse(fs.readFileSync(path.join(repo, rel), 'utf-8')).archivos)
  const runValidator = (...args: string[]) => {
    const r = spawnSync('node', [...nodeArgs, path.join(repo, 'Project/scripts/validate-docs.mjs'), ...args], { encoding: 'utf-8' })
    return { status: r.status, out: r.stdout + r.stderr }
  }

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-docs-'))
    fs.mkdirSync(path.join(repo, 'Project/scripts'), { recursive: true })
    fs.copyFileSync(SCRIPT, path.join(repo, 'Project/scripts/validate-docs.mjs'))
    writeFile('docs/ok.md', FRONTMATTER)
    writeFile(DOC, `${FRONTMATTER}Medido el 2026-01-01.\n`)
    writeFile(REF, '# Sin encabezado\n')
    writeFile('references/wiki/sources/modulo.md', '# Exento por contrato\n')
    writeFile(BASELINE, JSON.stringify({ archivos: { [DOC]: { fecha: 1, agudo: 0 } } }))
    writeFile(REF_BASELINE, JSON.stringify({ archivos: { [REF]: 7 } }))
  })

  afterEach(() => {
    fs.rmSync(repo, { recursive: true, force: true })
  })

  it('acepta la deuda ya registrada', () => {
    const { status, out } = runValidator()
    expect(out).toContain('0 errores')
    expect(status).toBe(0)
  })

  it('sigue rechazando la deuda que sube, y nombra el archivo con `/`', () => {
    writeFile(DOC, `${FRONTMATTER}Medido el 2026-01-01 y el 2026-01-02.\n`)
    const { status, out } = runValidator()
    expect(out).toContain('2 fechas-log en el cuerpo, +1 sobre el baseline (1)')
    expect(out).toContain(`· ${DOC}`)
    expect(status).toBe(1)
  })

  it('--update-baseline escribe las claves con `/`', () => {
    expect(runValidator('--update-baseline').status).toBe(0)
    expect(baselineKeys(BASELINE)).toEqual([DOC])
    expect(baselineKeys(REF_BASELINE)).toEqual([REF])
  })
})
