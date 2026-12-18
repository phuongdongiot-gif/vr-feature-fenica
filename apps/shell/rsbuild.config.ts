import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import { pluginModuleFederation } from '@module-federation/rsbuild-plugin'
import { createSharedConfig } from '@vr/mf-config/shared'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4173

export default defineConfig({
  plugins: [
    pluginReact(),
    pluginModuleFederation({
      name: 'shell',
      remotes: {},
      dts: false,
      shared: createSharedConfig(true),
      runtimePlugins: [path.resolve(__dirname, 'src/mf-runtime-plugin.ts')],
    }),
  ],
  html: {
    template: './index.html',
  },
  source: {
    include: [path.resolve(__dirname, '../../packages')],
  },
  server: {
    port: PORT,
    historyApiFallback: true,
  },
  tools: {
    cssLoader: {
      url: {
        filter: (url: string) => !url.startsWith('/fonts/'),
      },
    },
  },
  output: {
    assetPrefix: '/',
    sourceMap: { js: false, css: false },
  },
})
