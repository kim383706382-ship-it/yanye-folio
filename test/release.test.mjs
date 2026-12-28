import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseAssets } from '../scripts/release-assets.ts'
import { fileHashes, archiveHash, releaseFile, ldRef } from '../src/release.ts'
import { resources, ldRaw } from '../src/library.ts'
import { fileURLToPath } from 'node:url'

test('release builds use only allowed, pinned author files', () => {
  assert.deepEqual(releaseAssets(), [])
  assert.throws(() => releaseAssets(fileURLToPath(import.meta.url)), /checksum mismatch/)
  assert.match(archiveHash, /^[a-f0-9]{64}$/)
  assert.throws(() => releaseFile('other/private.xlsx'))
  assert.throws(() => releaseFile('__proto__'))
  const sources = resources
    .flatMap((r) => [r.href, r.cover])
    .filter((x) => x?.startsWith(ldRaw + '/'))
    .map((x) => x.slice(ldRaw.length + 1))
  assert.deepEqual(sources.sort(), Object.keys(fileHashes).sort())
  for (const name of sources) {
    assert.match(fileHashes[name], /^[a-f0-9]{64}$/)
    assert(releaseFile(name).startsWith('downloads/' + ldRef.slice(0, 10) + '/'))
  }
})
test(
  'release emits the archive and exactly four named assets',
  { skip: !process.env.FOLIO_RELEASE_ARCHIVE },
  () => {
    const out = releaseAssets(process.env.FOLIO_RELEASE_ARCHIVE)
    assert.equal(out.length, 5)
    assert.equal(new Set(out.map((f) => f.fileName)).size, 5)
    for (const f of out) assert(f.source.byteLength > 100)
  },
)
