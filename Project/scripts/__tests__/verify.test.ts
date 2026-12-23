/**
 * @domain Tooling / Verificación en contenedor limpio
 *
 * Prueba la CLI con un `docker` y un `ssh` falsos que ejecutan el comando acá mismo. Lo que importa:
 * que un gate rojo nunca termine en verde, y que se verifique lo que hay en el árbol (#133).
 */
// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const VERIFY = fileURLToPath(new URL('../verify.mjs', import.meta.url))

// Falla cuando sus argumentos contienen FAIL_ON, y muestra lo que llegó al contenedor.
const TOOL = `#!/bin/bash
cat marker.txt 2>/dev/null; ls
[ -n "$FAIL_ON" ] && [[ "$*" == *"$FAIL_ON"* ]] && exit 3
exit 0
`
const TOOLS = {
  docker: '#!/bin/bash\n[ "$1 $2 $3" = "run --rm -i" ] || exit 9\nshift 4\nexec "$@"\n',
  ssh: '#!/bin/bash\necho "ssh hacia ${@: -2:1}"\nexec bash -c "${@: -1}"\n',
  corepack: '#!/bin/bash\nexit 0\n',
  pnpm: TOOL,
  python3: TOOL,
}

let root: string
let repo: string
let bin: string

const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, encoding: 'utf8' })

function verify(args: string[] = [], env: Record<string, string> = {}, tools = bin) {
  const result = spawnSync(process.execPath, [VERIFY, ...args], {
    cwd: repo,
    encoding: 'utf8',
    env: {
      ...process.env, OMNIFRAME_VERIFY_HOST: undefined, PATH: `${tools}:${process.env.PATH}`,
      GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', ...env,
    },
  })
  return { code: result.status, output: result.stdout + result.stderr }
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'verify-'))
  repo = path.join(root, 'repo')
  bin = path.join(root, 'bin')
  mkdirSync(path.join(repo, 'Project/scripts'), { recursive: true })
  mkdirSync(path.join(repo, 'omniframe-items'))
  mkdirSync(bin)
  for (const [name, body] of Object.entries(TOOLS)) {
    writeFileSync(path.join(bin, name), body)
    chmodSync(path.join(bin, name), 0o755)
  }
  writeFileSync(path.join(repo, 'marker.txt'), 'contenido-commiteado\n')
  writeFileSync(path.join(repo, 'omniframe-items/package.json'), '{}')
  writeFileSync(path.join(repo, 'Project/scripts/references-layout.mjs'), '')
  git('init', '-q')
  git('add', '-A')
  git('commit', '-q', '-m', 'base')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe.skipIf(process.platform === 'win32')('verify', () => {
  it('pasa cuando pasan todos los gates, y los nombra', () => {
    const { code, output } = verify()
    expect(output).toContain('✓ verificación completa')
    for (const gate of ['instalación', 'pnpm test', 'tsc -b', 'vite build', 'validate:docs', 'references-layout', 'audit:data', 'tests de Python']) {
      expect(output).toContain(`✓ ${gate} (`)
    }
    expect(output).not.toContain('test:images')
    expect(code).toBe(0)
  })

  it.each([
    ['install', 'instalación'], ['tsc', 'tsc -b'], ['audit:data', 'audit:data'], ['unittest', 'tests de Python'],
  ])('falla si falla %s, y dice cuál', (failOn, gate) => {
    const { code, output } = verify([], { FAIL_ON: failOn })
    expect(code).toBe(1)
    expect(output).toContain(`✗ ${gate} (exit 3)`)
    expect(output).not.toContain('verificación completa')
  })

  it('verifica los cambios sin commitear y avisa de los archivos sin seguimiento', () => {
    writeFileSync(path.join(repo, 'marker.txt'), 'contenido-editado\n')
    writeFileSync(path.join(repo, 'olvidado.txt'), '')
    const { output } = verify([], { FAIL_ON: 'install' })
    expect(output).toContain('    contenido-editado')
    expect(output).toContain('  · olvidado.txt')
    expect(output).not.toContain('    olvidado.txt')
    expect(git('stash', 'list')).toBe('')
  })

  it('con --ref verifica ese commit, no el árbol', () => {
    writeFileSync(path.join(repo, 'marker.txt'), 'contenido-editado\n')
    expect(verify(['--ref', 'HEAD'], { FAIL_ON: 'install' }).output).toContain('    contenido-commiteado')
  })

  it('con --images suma las pruebas de imágenes, y su falla cuenta', () => {
    expect(verify(['--images']).output).toContain('✓ test:images (')
    expect(verify(['--images'], { FAIL_ON: 'test:images' }).code).toBe(1)
  })

  it('usa el Docker de otra máquina con --host o con la variable de entorno', () => {
    const byFlag = verify(['--host', 'user@server'])
    expect(byFlag.output).toContain('ssh hacia user@server')
    expect(byFlag.code).toBe(0)
    expect(verify([], { OMNIFRAME_VERIFY_HOST: 'user@other' }).output).toContain('ssh hacia user@other')
    expect(verify(['--host', 'user@server'], { FAIL_ON: 'tsc' }).code).toBe(1)
  })

  it('rechaza lo que no entiende en vez de verificar otra cosa', () => {
    expect(verify(['--ref', 'no-existe'])).toMatchObject({ code: 1, output: expect.stringContaining('no existe el commit no-existe') })
    expect(verify(['--host=-oProxyCommand=x']).code).toBe(1)
    expect(verify(['--imagenes']).code).toBe(1)
  })

  it('sin Docker lo dice', () => {
    writeFileSync(path.join(bin, 'git'), `#!/bin/bash\nPATH=${process.env.PATH} exec git "$@"\n`)
    chmodSync(path.join(bin, 'git'), 0o755)
    rmSync(path.join(bin, 'docker'))
    const { code, output } = verify([], { PATH: `${bin}:/bin` })
    expect(code).toBe(1)
    expect(output).toMatch(/no se pudo ejecutar docker/)
  })
})
