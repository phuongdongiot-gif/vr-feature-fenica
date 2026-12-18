import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT_DIR, 'dist')

const SHELL = {
  filter: 'shell',
  dir: path.join(ROOT_DIR, 'apps', 'shell'),
}

const REMOTES = [
  {
    name: 'remote_vr',
    filter: 'remote-vr',
    dir: path.join(ROOT_DIR, 'apps', 'remote-vr'),
    slug: 'vr',
    mount: '/remotes/vr/',
  },
  {
    name: 'remote_location',
    filter: 'remote-location',
    dir: path.join(ROOT_DIR, 'apps', 'remote-location'),
    slug: 'location',
    mount: '/remotes/location/',
  },
  {
    name: 'remote_catalog',
    filter: 'remote-catalog',
    dir: path.join(ROOT_DIR, 'apps', 'remote-catalog'),
    slug: 'catalog',
    mount: '/remotes/catalog/',
  },
]

function runPnpm(args, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv }
  const execPath = process.env.npm_execpath
  const useNodeExec =
    execPath &&
    path.basename(execPath).toLowerCase().includes('pnpm') &&
    /\.(c|m)?js$/i.test(execPath)

  const result = useNodeExec
    ? spawnSync(process.execPath, [execPath, ...args], {
        cwd: ROOT_DIR,
        env,
        stdio: 'inherit',
      })
    : spawnSync('pnpm', args, {
        cwd: ROOT_DIR,
        env,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      })

  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

function getDirStats(dir) {
  let files = 0
  let bytes = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const sub = getDirStats(full)
      files += sub.files
      bytes += sub.bytes
    } else if (entry.isFile()) {
      files += 1
      bytes += fs.statSync(full).size
    }
  }
  return { files, bytes }
}

function rewriteManifests(projectsDir) {
  if (!fs.existsSync(projectsDir)) return
  const remoteEntries = Object.fromEntries(
    REMOTES.map((r) => [r.name, `${r.mount}mf-manifest.json`])
  )

  for (const entry of fs.readdirSync(projectsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const manifestPath = path.join(projectsDir, entry.name, 'manifest.json')
    if (!fs.existsSync(manifestPath)) continue

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    manifest.remotes = {
      ...(manifest.remotes ?? {}),
      ...remoteEntries,
    }
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
    console.log(`[build:vercel] Updated ${path.relative(ROOT_DIR, manifestPath)}`)
  }
}

function verifyFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing expected build artifact: ${path.relative(ROOT_DIR, filePath)}`)
  }
}

console.log('[build:vercel] Cleaning root dist/...')
fs.rmSync(OUT_DIR, { recursive: true, force: true })

// Build each app via pnpm --filter (bypasses Turborepo strict env stripping for PUBLIC_ASSET_PREFIX)
console.log('\n[build:vercel] Building shell...')
runPnpm(['--filter', SHELL.filter, 'build'])

for (const remote of REMOTES) {
  console.log(`\n[build:vercel] Building ${remote.filter} (PUBLIC_ASSET_PREFIX=${remote.mount})...`)
  runPnpm(['--filter', remote.filter, 'build'], {
    PUBLIC_ASSET_PREFIX: remote.mount,
  })
}

console.log('\n[build:vercel] Assembling combined output into dist/...')
fs.cpSync(path.join(SHELL.dir, 'dist'), OUT_DIR, { recursive: true })

for (const remote of REMOTES) {
  const targetDir = path.join(OUT_DIR, 'remotes', remote.slug)
  fs.mkdirSync(targetDir, { recursive: true })
  fs.cpSync(path.join(remote.dir, 'dist'), targetDir, { recursive: true })
}

rewriteManifests(path.join(OUT_DIR, 'projects'))

verifyFile(path.join(OUT_DIR, 'index.html'))
verifyFile(path.join(OUT_DIR, 'models', 'project.glb'))
verifyFile(path.join(OUT_DIR, 'models', 'project.usdz'))
for (const remote of REMOTES) {
  verifyFile(path.join(OUT_DIR, 'remotes', remote.slug, 'mf-manifest.json'))
}

const { files, bytes } = getDirStats(OUT_DIR)
const mb = (bytes / (1024 * 1024)).toFixed(2)
console.log(`\n[build:vercel] Done! dist/ contains ${files} files (${mb} MB).`)
