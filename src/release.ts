// Exact public release selected by the LD Skill author. No automatic tracking of HEAD.
export const ldRef = '426341799235ab9c136dc27edbe60b5b0fde6a65'
export const archiveHash = 'c3289ef3157b1859d1e8ba1c1adebd1de9ea6aba28d4a8b93cfb8a70a59c501e'
export const releaseDir = 'downloads/' + ldRef.slice(0, 10) + '/'
export const archiveName = 'ld-skill-' + ldRef.slice(0, 7) + '.zip'
export const fileHashes: Record<string, string> = {
  'docs/previews/literature-review-excel.png':
    'b998296a1a650da6f57652a7da769fb0b8178cf1dbe35b4936d1f35167ecdb1f',
  'docs/previews/literature-review-ppt.png':
    'fe0628b5b1a2da5523a4312268f49ff37c9258f38e3cc2431d4c722cc1ae4a99',
  'skills/ld-skill/assets/literature-review/literature-review.xlsx':
    '1d30ec153b762fe8750bda641eebba6d746b87558103c8f01392745c26fde892',
  'skills/ld-skill/assets/literature-review/literature-review.pptx':
    'ab47b9fd607b44dfb66bdd987f4b5171cd30a1becc3b0bd82af4c52206256763',
}
export function releaseFile(key: string) {
  if (!Object.hasOwn(fileHashes, key)) throw new Error('Unrecognized release asset')
  return releaseDir + key.split('/').at(-1)!
}
