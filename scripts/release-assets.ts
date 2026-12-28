import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { archiveHash, archiveName, fileHashes, ldRef, releaseDir, releaseFile } from '../src/release.ts'

const sha = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
export function releaseAssets(file?: string) {
  if (!file) return []
  if (!statSync(file).isFile() || statSync(file).size > 3_000_000)
    throw Error('Expected a pinned LD release ZIP')
  const bytes = readFileSync(file)
  if (sha(bytes) !== archiveHash) throw Error('LD release ZIP checksum mismatch. No assets published.')
  const prefix = 'ld_skill-' + ldRef + '/'
  const files = unzipSync(bytes, {
    filter: (entry) =>
      entry.name.startsWith(prefix) && Object.hasOwn(fileHashes, entry.name.slice(prefix.length)),
  })
  const assets: { fileName: string; source: Uint8Array }[] = [
    { fileName: releaseDir + archiveName, source: bytes },
  ]
  for (const [key, hash] of Object.entries(fileHashes)) {
    const source = files[prefix + key]
    if (!source || sha(source) !== hash) throw Error('Missing or changed file: ' + key)
    assets.push({ fileName: releaseFile(key), source })
  }
  return assets
}
