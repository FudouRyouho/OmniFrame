// The raw under data/ is not versioned: a stamp says which build code produced it (#274).
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { after, describe, it } from 'node:test'

import { assertFreshData, writeStamp } from './stamp.mjs'

const dir = mkdtempSync(join(tmpdir(), 'stamp-'))
const root = pathToFileURL(`${dir}/`)
const put = (path, text) => {
  mkdirSync(join(dir, path, '..'), { recursive: true })
  writeFileSync(join(dir, path), text)
}
put('build/wikia/transform.ts', 'one\n')
put('harvest/build/parser.ts', 'two\n')
put('contract.mjs', 'three\n')
after(() => rmSync(dir, { recursive: true, force: true }))

describe('raw data stamp', () => {
  it('fails when a harvest has no stamp, naming the command', () => {
    assert.throws(() => assertFreshData(root), /pnpm run build\b[\s\S]*pnpm run build:raw/)
  })

  it('passes once both harvests are stamped', () => {
    writeStamp('wiki', root)
    writeStamp('raw', root)
    assert.doesNotThrow(() => assertFreshData(root))
  })

  it('ignores line endings and test files', () => {
    put('build/wikia/transform.ts', 'one\r\n')
    put('build/wikia/transform.test.mjs', 'new test\n')
    assert.doesNotThrow(() => assertFreshData(root))
  })

  it('fails when the build code changes after the harvest', () => {
    put('build/wikia/transform.ts', 'changed\n')
    writeStamp('wiki', root)
    assert.throws(() => assertFreshData(root), /build:raw/)
  })
})
