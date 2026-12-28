import { chromium, webkit } from 'playwright'
export function launch() {
  const name = process.env.FOLIO_ENGINE || 'chromium'
  if (name === 'webkit') return webkit.launch()
  if (name !== 'chromium') throw Error('FOLIO_ENGINE must be chromium or webkit')
  return chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
}
