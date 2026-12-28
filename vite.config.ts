import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { releaseAssets } from './scripts/release-assets'
const releases = releaseAssets(process.env.FOLIO_RELEASE_ARCHIVE)
export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_FOLIO_DIRECT': JSON.stringify(releases.length > 0 ? 'yes' : 'no') },
  plugins: [
    react(),
    {
      name: 'folio-verified-release',
      apply: 'build',
      buildStart() {
        for (const asset of releases) this.emitFile({ type: 'asset', ...asset })
      },
    },
  ],
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { target: 'es2020', sourcemap: false, assetsInlineLimit: 3072 },
})
