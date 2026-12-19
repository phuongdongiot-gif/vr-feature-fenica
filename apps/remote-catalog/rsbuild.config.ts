import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin'
import { CORS_HEADERS, createSharedConfig } from '@vr/mf-config/shared'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4176
const { publicVars } = loadEnv({ cwd: __dirname, prefixes: ['PUBLIC_'] })
const mapboxToken =
  process.env.PUBLIC_MAPBOX_TOKEN ||
  (publicVars['import.meta.env.PUBLIC_MAPBOX_TOKEN']
    ? JSON.parse(publicVars['import.meta.env.PUBLIC_MAPBOX_TOKEN'])
    : '')

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'remote_catalog',
      filename: 'remoteEntry.js',
      manifest: true,
      dts: false,
      exposes: {
        './ModalHost': './src/ModalHost.tsx',
      },
      shared: {
        ...createSharedConfig(false),
        three: { singleton: true, requiredVersion: '^0.176.0' },
      },
    }),
  ],
  source: {
    include: [path.resolve(__dirname, '../../packages')],
    define: {
      ...publicVars,
      'import.meta.env.PUBLIC_MAPBOX_TOKEN': JSON.stringify(mapboxToken),
    },
  },
  server: {
    port: PORT,
    headers: CORS_HEADERS,
  },
  output: {
    assetPrefix: process.env.PUBLIC_ASSET_PREFIX || `http://127.0.0.1:${PORT}/`,
    sourceMap: { js: false, css: false },
  },
})
