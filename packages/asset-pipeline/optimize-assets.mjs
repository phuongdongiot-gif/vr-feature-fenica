import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, execSync } from 'node:child_process'
import sharp from 'sharp'
import wawoff2 from 'wawoff2'

const ROOT = process.cwd()
const LEGACY = path.join(ROOT, '_legacy')
const PUB = path.join(ROOT, 'apps/shell/public')

const ensure = (p) => fs.mkdirSync(p, { recursive: true })
const exists = (p) => fs.existsSync(p)
const copyIf = (src, dst) => {
  if (!exists(src)) return console.warn('  [MISS]', src)
  ensure(path.dirname(dst))
  fs.copyFileSync(src, dst)
}

async function runPool(items, concurrency, fn) {
  let i = 0
  const workers = Array.from({ length: concurrency }, async () => {
    while (i < items.length) {
      const idx = i++
      await fn(items[idx], idx)
    }
  })
  await Promise.all(workers)
}

const WEBP_OPT = (quality) => ({ quality, effort: 6, smartSubsample: true })

async function main() {
  const t0 = Date.now()
  console.log('=== 1. Static branding, favicon & SVGs ===')
  copyIf(path.join(LEGACY, 'favicon.ico'), path.join(PUB, 'favicon.ico'))
  copyIf(path.join(LEGACY, 'assets/images/logo-fenica.png'), path.join(PUB, 'images/logo-fenica.png'))
  if (exists(path.join(LEGACY, 'assets/images/images3d/anh-du-an-fenica-anh-tong-the.jpg'))) {
    ensure(path.join(PUB, 'images'))
    await sharp(path.join(LEGACY, 'assets/images/images3d/anh-du-an-fenica-anh-tong-the.jpg'))
      .resize(1200, 630, { fit: 'cover' })
      .webp(WEBP_OPT(78))
      .toFile(path.join(PUB, 'images/og-fenica.webp'))
  }
  // Extract inline SVG from so-do-vi-tri-du-an-fenica.html
  const sdPath = path.join(LEGACY, 'so-do-vi-tri-du-an-fenica.html')
  if (exists(sdPath)) {
    const html = fs.readFileSync(sdPath, 'utf8')
    const s = html.indexOf('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="map-animation-svg"')
    const e = html.indexOf('</svg>', s) + 6
    if (s > -1 && e > s) {
      ensure(path.join(PUB, 'images'))
      const svgOut = html
        .slice(s, e)
        .replace('viewBox="0 0 678.75 575.6"', 'width="678.75" height="575.6" viewBox="0 0 678.75 575.6"')
      fs.writeFileSync(path.join(PUB, 'images/location-map.svg'), svgOut, 'utf8')
      console.log('  Extracted location-map.svg')
    }
  }

  console.log('=== 2. Fonts (OTF -> WOFF2) ===')
  ensure(path.join(PUB, 'fonts'))
  const fontMap = [
    ['SVN-Mark Pro Light.otf', 'SVN-MarkPro-Light.woff2'],
    ['SVN-Mark Pro Regular.otf', 'SVN-MarkPro-Regular.woff2'],
    ['SVN-Mark Pro Medium.otf', 'SVN-MarkPro-Medium.woff2'],
    ['SVN-Mark Pro Bold.otf', 'SVN-MarkPro-Bold.woff2'],
    ['SVN-Mark Pro Black.otf', 'SVN-MarkPro-Black.woff2'],
  ]
  for (const [srcName, dstName] of fontMap) {
    const src = path.join(LEGACY, 'fonts', srcName)
    if (!exists(src)) continue
    const input = fs.readFileSync(src)
    const out = await wawoff2.compress(input)
    fs.writeFileSync(path.join(PUB, 'fonts', dstName), Buffer.from(out))
    console.log(`  ${dstName}: ${(input.length/1024).toFixed(0)}KB -> ${(out.length/1024).toFixed(0)}KB`)
  }

  console.log('=== 3. Blueprint ===')
  const bpSrc = path.join(LEGACY, 'tap-II-ban ve-thiet-ke-so-bo-final.webp')
  if (exists(bpSrc)) {
    ensure(path.join(PUB, 'blueprint'))
    const meta = await sharp(bpSrc, { limitInputPixels: false }).metadata()
    console.log(`  Blueprint original: ${meta.width}x${meta.height}`)
    await sharp(bpSrc, { limitInputPixels: false })
      .resize({ width: 4096, height: 4096, fit: 'inside', withoutEnlargement: true })
      .webp(WEBP_OPT(80))
      .toFile(path.join(PUB, 'blueprint/ha-tang.webp'))
  }

  console.log('=== 4. 3D GLB (meshopt + WebP 1024) ===')
  ensure(path.join(PUB, 'models'))
  const glbSrc = exists(path.join(LEGACY, 'assets/project-opt.glb'))
    ? path.join(LEGACY, 'assets/project-opt.glb')
    : path.join(LEGACY, 'assets/project-draco.glb')
  const glbDst = path.join(PUB, 'models/project.glb')
  if (exists(glbSrc)) {
    const before = fs.statSync(glbSrc).size
    execSync(
      `npx gltf-transform optimize "${glbSrc}" "${glbDst}" --texture-compress webp --texture-size 1024 --compress meshopt --no-simplify`,
      { stdio: 'inherit' }
    )
    const after = fs.statSync(glbDst).size
    console.log(`  project.glb: ${(before/1048576).toFixed(2)}MB -> ${(after/1048576).toFixed(2)}MB`)
  }

  console.log('=== 5. Reality Equirectangular Panoramas ===')
  ensure(path.join(PUB, 'panos/reality'))
  const eqs = [
    ['assets/mat-bang-tang-360-6mb.jpg', 'exterior'],
    ['assets/mat-bang-tang-22-360-6mb.jpg', 'level22'],
  ]
  for (const [rel, name] of eqs) {
    const src = path.join(LEGACY, rel)
    if (!exists(src)) continue
    await Promise.all([
      sharp(src, { limitInputPixels: false }).resize(512, 256).webp(WEBP_OPT(55)).toFile(path.join(PUB, `panos/reality/${name}-preview.webp`)),
      sharp(src, { limitInputPixels: false }).resize(4096, 2048).webp(WEBP_OPT(75)).toFile(path.join(PUB, `panos/reality/${name}-md.webp`)),
      sharp(src, { limitInputPixels: false }).resize(7200, 3600).webp(WEBP_OPT(76)).toFile(path.join(PUB, `panos/reality/${name}-hd.webp`)),
    ])
    console.log(`  ${name} done (preview/md/hd)`)
  }

  console.log('=== 6. 31 Cubemap Panoramas (preview 128 / md 1024 / hd 2048 WebP) ===')
  const cubemaps = [
    { src: '360/tongquan/panos/tong_quan.tiles', dst: 'panos/virtual/tong-quan', id: 'tong-quan' },
    { src: '360/tienich/panos/BBQ.tiles', dst: 'panos/virtual/bbq', id: 'bbq' },
    { src: '360/tienich/panos/Kid.tiles', dst: 'panos/virtual/kid', id: 'kid' },
    { src: '360/tienich/panos/Pool.tiles', dst: 'panos/virtual/pool', id: 'pool' },
    { src: '360/tienich/panos/Shophouse.tiles', dst: 'panos/virtual/shophouse', id: 'shophouse' },
  ]
  const aptDir = path.join(LEGACY, 'data/projects/gigapixel/panos')
  if (exists(aptDir)) {
    const rooms = fs.readdirSync(aptDir).filter((d) => fs.statSync(path.join(aptDir, d)).isDirectory()).sort((a, b) => {
      const [pa, na] = a.split('-')
      const [pb, nb] = b.split('-')
      if (pa !== pb) return pa.localeCompare(pb)
      return Number(na) - Number(nb)
    })
    for (const r of rooms) {
      cubemaps.push({ src: `data/projects/gigapixel/panos/${r}`, dst: `panos/apartments/${r}`, id: r, isApt: true })
    }
  }
  const faces = ['f', 'b', 'l', 'r', 'u', 'd']
  const faceJobs = []
  for (const cm of cubemaps) {
    const srcBase = path.join(LEGACY, cm.src)
    const dstBase = path.join(PUB, cm.dst)
    ensure(path.join(dstBase, 'preview'))
    ensure(path.join(dstBase, 'md'))
    ensure(path.join(dstBase, 'hd'))
    for (const f of faces) {
      faceJobs.push({ src: path.join(srcBase, `pano_${f}.jpg`), dstBase, f })
    }
    const thumbSrc = path.join(srcBase, 'thumb.jpg')
    if (exists(thumbSrc)) {
      faceJobs.push({ src: thumbSrc, dstBase, isThumb: true })
    }
  }
  await runPool(faceJobs, 8, async (job) => {
    if (!exists(job.src)) return
    if (job.isThumb) {
      await sharp(job.src).resize(320, 200, { fit: 'cover' }).webp(WEBP_OPT(74)).toFile(path.join(job.dstBase, 'thumb.webp'))
      return
    }
    const buf = fs.readFileSync(job.src)
    await Promise.all([
      sharp(buf).resize(128, 128).webp(WEBP_OPT(50)).toFile(path.join(job.dstBase, 'preview', `${job.f}.webp`)),
      sharp(buf).resize(1024, 1024).webp(WEBP_OPT(75)).toFile(path.join(job.dstBase, 'md', `${job.f}.webp`)),
      sharp(buf).resize(2048, 2048).webp(WEBP_OPT(76)).toFile(path.join(job.dstBase, 'hd', `${job.f}.webp`)),
    ])
  })
  console.log(`  Processed ${cubemaps.length} cubemaps (${faceJobs.length} source tiles)`)

  // Generate contact sheet for 26 apartments so we can inspect & accurately label rooms
  const apts = cubemaps.filter((c) => c.isApt)
  if (apts.length) {
    const cols = 5, rows = Math.ceil(apts.length / cols), cw = 260, ch = 170
    const composites = []
    for (let i = 0; i < apts.length; i++) {
      const r = apts[i]
      const x = (i % cols) * cw
      const y = Math.floor(i / cols) * ch
      const tile = await sharp(path.join(LEGACY, r.src, 'pano_f.jpg')).resize(cw - 4, ch - 28, { fit: 'cover' }).toBuffer()
      composites.push({ input: tile, left: x + 2, top: y + 2 })
      const svgLabel = Buffer.from(`<svg width="${cw}" height="24"><rect width="${cw}" height="24" fill="#09121d"/><text x="8" y="17" font-family="Arial" font-size="14" font-weight="bold" fill="#f5d061">${r.id}</text></svg>`)
      composites.push({ input: svgLabel, left: x, top: y + ch - 24 })
    }
    await sharp({ create: { width: cols * cw, height: rows * ch, channels: 4, background: { r: 9, g: 18, b: 29, alpha: 1 } } })
      .composite(composites)
      .jpeg({ quality: 82 })
      .toFile(path.join(LEGACY, '_extracted_virtual_src/apartments-contact-sheet.jpg'))
    console.log('  Generated apartments-contact-sheet.jpg')
  }

  console.log('=== 7. Floorplans, Room3D, Ultis, Gallery, Brochure ===')
  const imgJobs = []
  const queueDir = (srcSub, dstSub, maxDim = 2000, quality = 82) => {
    const sd = path.join(LEGACY, srcSub)
    if (!exists(sd)) return
    ensure(path.join(PUB, dstSub))
    for (const f of fs.readdirSync(sd)) {
      if (!/\.(png|jpg|jpeg|webp)$/i.test(f)) continue
      const base = f.replace(/\.(png|jpg|jpeg|webp)$/i, '.webp')
      imgJobs.push({ src: path.join(sd, f), dst: path.join(PUB, dstSub, base), maxDim, quality })
    }
  }
  queueDir('assets/images/plans', 'images/plans', 2400, 80)
  queueDir('assets/images/room3d', 'images/room3d', 1400, 78)
  queueDir('assets/images/can-ho', 'images/can-ho', 1800, 78)
  queueDir('assets/images/ultis', 'images/ultis', 2400, 80)

  // Copy hashed plan/utility/bedroom assets from virtual app
  const virtualSingles = [
    ['plan-3-7-DXcOZbEj.png', 'images/plans/plan-3-7.webp'],
    ['plan-8-12A-C7TRGRIm.png', 'images/plans/plan-8-12a.webp'],
    ['plan-14-21-Cdcnswqw.png', 'images/plans/plan-14-21.webp'],
    ['plan-22-Bf2FTJp0.png', 'images/plans/plan-22.webp'],
    ['plan_tang_1-R4aQvpmn.webp', 'images/ultis/plan-tang-1.webp'],
    ['plan_tang_2-BKN-S5dX.webp', 'images/ultis/plan-tang-2.webp'],
    ['1PN-BxwVmM1E.webp', 'images/can-ho/1pn.webp'],
    ['1PN_1-DgAzsxsF.webp', 'images/can-ho/1pn-plus.webp'],
    ['1PN_GOC-BcSs9e90.webp', 'images/can-ho/1pn-goc.webp'],
    ['2PN-Bn1-1WLo.webp', 'images/can-ho/2pn.webp'],
    ['2PN_2-BgDeXYa-.webp', 'images/can-ho/2pn-2.webp'],
    ['3PN-DExLIpWt.webp', 'images/can-ho/3pn.webp'],
  ]
  for (const [s, d] of virtualSingles) {
    const src = path.join(LEGACY, 'assets', s)
    if (exists(src)) {
      ensure(path.dirname(path.join(PUB, d)))
      imgJobs.push({ src, dst: path.join(PUB, d), maxDim: 2200, quality: 80 })
    }
  }

  // Gallery (72 resolved from globMap)
  const globPath = path.join(LEGACY, '_extracted_virtual_src/gallery-glob-map.json')
  const galleryManifest = { phoi_canh: [], tien_ich: [], '1pn': [], '2pn': [] }
  if (exists(globPath)) {
    const gm = JSON.parse(fs.readFileSync(globPath, 'utf8'))
    for (const [orig, hashed] of Object.entries(gm)) {
      const m = orig.match(/^images\/([^/]+)\/(\d+)\.webp$/)
      if (!m) continue
      const [, cat, num] = m
      const src = path.join(LEGACY, hashed.replace(/^\//, ''))
      if (!exists(src)) continue
      const fullDst = path.join(PUB, `images/gallery/${cat}/${num}.webp`)
      const thumbDst = path.join(PUB, `images/gallery/${cat}/thumb-${num}.webp`)
      ensure(path.dirname(fullDst))
      imgJobs.push({ src, dst: fullDst, maxDim: 1600, quality: 78 })
      imgJobs.push({ src, dst: thumbDst, maxDim: 480, quality: 70 })
      if (galleryManifest[cat]) galleryManifest[cat].push(Number(num))
    }
    for (const k of Object.keys(galleryManifest)) galleryManifest[k].sort((a, b) => a - b)
    ensure(path.join(ROOT, 'packages/data-fenica/src'))
    fs.writeFileSync(path.join(ROOT, 'packages/data-fenica/src/gallery-manifest.json'), JSON.stringify(galleryManifest, null, 2))
  }

  // Legacy brochure page WebPs skipped (BrochureModal renders /docs/File-Tu-Van-Du-An-Fenica.pdf)

  await runPool(imgJobs, 8, async (j) => {
    await sharp(j.src, { limitInputPixels: false })
      .resize({ width: j.maxDim, height: j.maxDim, fit: 'inside', withoutEnlargement: true })
      .webp(WEBP_OPT(j.quality))
      .toFile(j.dst)
  })
  console.log(`  Processed ${imgJobs.length} UI/gallery/brochure images`)

  console.log('=== 8. Audio (ffmpeg -> MP3 128k) ===')
  ensure(path.join(PUB, 'audio'))
  const audioJobs = [
    ['assets/musics/ngot-mua-themeo.mp3', 'audio/bgm-main.mp3'],
    ['musics/Soft Snowy Jazz Loop.wav', 'audio/bgm-jazz.mp3'],
  ]
  for (const [s, d] of audioJobs) {
    const src = path.join(LEGACY, s)
    const dst = path.join(PUB, d)
    if (!exists(src)) continue
    execFileSync('ffmpeg', ['-y', '-i', src, '-vn', '-codec:a', 'libmp3lame', '-b:a', '128k', dst], { stdio: 'ignore' })
    console.log(`  ${d}: ${(fs.statSync(src).size/1048576).toFixed(2)}MB -> ${(fs.statSync(dst).size/1048576).toFixed(2)}MB`)
  }

  // Local teaser/loading videos skipped (VideoModal uses YouTube; LoadingScreen uses pure CSS shimmer)

  console.log(`\nDONE in ${((Date.now() - t0)/1000).toFixed(1)}s!`)
}

main().catch((err) => { console.error(err); process.exit(1) })
