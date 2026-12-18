import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin'
import { CORS_HEADERS, createSharedConfig } from '@vr/mf-config/shared'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4174

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'remote_vr',
      filename: 'remoteEntry.js',
      manifest: true,
      dts: false,
      exposes: {
        './Reality': './src/exposes/Reality.tsx',
        './Virtual': './src/exposes/Virtual.tsx',
        './Apartment': './src/exposes/Apartment.tsx',
        './XrLayer': './src/exposes/XrLayer.tsx',
        './BuildingExplorer': './src/exposes/BuildingExplorer.tsx',
      },
      shared: createSharedConfig(true),
    }),
  ],
  source: {
    include: [path.resolve(__dirname, '../../packages')],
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
