import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as T from '../game/node_modules/three/build/three.webgpu.js'
import { MeshoptDecoder } from '../game/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'
import { ROOF_MATERIALS } from '../game/roof-snow.js'
import { footprint as southBankFootprint } from '../game/south-bank.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = path.join(ROOT, '.tmp', 'map-layers')
fs.mkdirSync(OUT_DIR, { recursive: true })

// Exact world coordinate box matching #full-map-svg viewBox="-295 -235 495 470"
const X0 = -295, Z0 = -235, WORLD_W = 495, WORLD_H = 470
const PPM = 4 // 1980 x 1880 supersampled
const W = WORLD_W * PPM
const H = WORLD_H * PPM

const toPx = x => (x - X0) * PPM
const toPz = z => (z - Z0) * PPM

// Clean cartographic ground layer IDs (NO arbitrary CAD greenAreas!)
const G = {
  NONE: 0,
  PLAZA: 1,
  ROAD: 2,
  REDBRICK: 3,
  TRACK: 4,
  FIELD: 5,
  COURT_BLUE: 6,
  COURT_GREEN: 7,
  COURT_PINK: 8,
  COURT_RED: 9,
  STAGE: 10,
  FLAG_PLAT: 11,
}

const G_PRIO = new Uint8Array(16)
G_PRIO[G.PLAZA] = 2
G_PRIO[G.ROAD] = 5
G_PRIO[G.REDBRICK] = 6
G_PRIO[G.TRACK] = 10
G_PRIO[G.FIELD] = 11
G_PRIO[G.COURT_BLUE] = 12
G_PRIO[G.COURT_GREEN] = 12
G_PRIO[G.COURT_PINK] = 12
G_PRIO[G.COURT_RED] = 12
G_PRIO[G.STAGE] = 13
G_PRIO[G.FLAG_PLAT] = 14

// Clean architectural roof categories (ONLY real campus buildings!)
const B = {
  NONE: 0,
  STANDARD: 1,
  CLAY_RED: 2,
  PAVILION: 3,
  TRAINING: 4,
  GYM: 5,
  GATE: 6,
  STAGE: 7,
}

// Real plant layer IDs (1=broadleaf tree, 2=palm, 3=shrub/hedge, 4=flower)
const F = { NONE: 0, TREE: 1, PALM: 2, SHRUB: 3, FLOWER: 4 }

function classifyGround(n) {
  if (/campus-edge|transition-terrain|edge-bg|eg-nbr-/.test(n)) return G.NONE
  if (n === 'spt-track-rubber' || n === 'zl-track') return G.TRACK
  if (n === 'spt-track-grass') return G.FIELD
  if (n === 'spt-court-surf') return G.COURT_BLUE
  if (n === 'cen-court-pink' || n === 'cen-court-volley-ns') return G.COURT_PINK
  if (n === 'wc-red-court') return G.COURT_RED
  if (/^(?:sport-court-green|sport-green|zl-court-green|cen-court-badm-ew)$/.test(n)) return G.COURT_GREEN
  if (n === 'spt-stage-paver') return G.STAGE
  if (n === 'spt-flag-granite') return G.FLAG_PLAT
  if (/redbrick|east-red-brick/.test(n)) return G.REDBRICK
  if (/asphalt|ground-corridor-concrete|ground-cen-concrete|ground-drm-concrete|lake-concrete|spt-concrete|tb-concrete|wc-concrete|zl-concrete/.test(n)) return G.ROAD
  if (/pinktile|greytile|mosaicpath|courtyard-tile|verandatile|square-tile|well-paving|forecourt|paving|paver|concrete/.test(n)) return G.PLAZA
  return G.NONE
}

function classifyPlant(n) {
  if (/^(?:ground|final)-leaf$/.test(n) || /lotus/.test(n)) return F.NONE
  if (/palm-(?:frond|ave|royal|cen|sheath|bark)|lake-palm|palm13|cycad|spt-sago/.test(n)) return F.PALM
  if (/flora-card-broadleaf|canopy-|lake-leaf|willow-leaf|bamboo-leaf|tree-.*(?:leaf|bark)|spt-tree-bark|wc-bark|lake-bark|garden-bark/.test(n)) return F.TREE
  if (/flower|petal/.test(n)) return F.FLOWER
  if (/hedge|shrub|flora-card-shrub|bush|croton|dp-gold-tips|^dx-(?:deep|green|lime)$|well-leaf/.test(n)) return F.SHRUB
  return F.NONE
}

function classifyBridge(n, nodeName = '') {
  if (/bridge-|lake-sidewalk|lake-concrete/.test(n)) return true
  if (/bridge/.test(nodeName) && /concrete|brick|stone|sidewalk|paver|tile/.test(n)) return true
  return false
}

// Dry lakeside decks / courtyards that physically sit above lake level (y ≈ -0.55m)
function isLakesideLandDeck(n, nodeName = '') {
  return /^(?:wc-concrete|wc-brick-rev|wc-red-brick|wc-pergola-floor|dp-courtyard-tile|zl-concrete|zl-sidewalk|zl-square-tile)$/.test(n) ||
    /abutment|peninsula-courtyard/.test(nodeName)
}

function classifyBuilding(n, maxY) {
  if (/campus-edge|eg-nbr-|ac-|lamp|pole|rail|fence|bench|table|chair|stool|sign|plaque|stele|notice|poster|frame|wire|pipe|grate|curb|step|stair|door|win(?!-blue)|glass(?!-blue)|drape|curtain|flag|booth-blue|barrier|track-rail|planter/.test(n)) return B.NONE
  if (maxY < 2.6) return B.NONE

  if (/^(?:dongpo|hefeng|music|tianhan|bianzhou|wc-paifang)-(?:roof|ridge)$/.test(n) || n === 'glaze-green' || n === 'zl-lib-roof') return B.PAVILION
  if (n === 'tb-roof-dark' || n === 'tb-curtain-blue') return B.TRAINING
  if (n === 'spt-gym-roof') return B.GYM
  if (n === 'spt-stage-ceil') return B.STAGE
  if (/^eg-(?:roof-dark|marble|white-tile)/.test(n) && maxY > 5.0) return B.GATE

  const rs = ROOF_MATERIALS[n]
  if (rs === 'glazed' || rs === 'clay') return B.CLAY_RED
  if (rs === 'pavilion') return B.PAVILION
  if (rs === 'metal') return /blue|cyan/.test(n) ? B.TRAINING : B.GYM
  if (rs === 'flat') return B.STANDARD

  if (/glaze-red|red-tile|red-ridge|tilered|clay-roof|clay-tiles/.test(n)) return B.CLAY_RED
  if (/roof|parapet|soffit/.test(n) && maxY > 3.2) return B.STANDARD
  return B.NONE
}

function rasterTri(x0, z0, y0, x1, z1, y1, x2, z2, y2, cb) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)))
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)))
  const minZ = Math.max(0, Math.floor(Math.min(z0, z1, z2)))
  const maxZ = Math.min(H - 1, Math.ceil(Math.max(z0, z1, z2)))
  if (minX > maxX || minZ > maxZ) return
  const denom = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2)
  if (Math.abs(denom) < 1e-6) return
  const inv = 1 / denom
  const dz12 = z1 - z2, dx21 = x2 - x1, dz20 = z2 - z0, dx02 = x0 - x2
  for (let pz = minZ; pz <= maxZ; pz++) {
    const cz = pz + 0.5
    const row = pz * W
    for (let px = minX; px <= maxX; px++) {
      const cx = px + 0.5
      const w0 = (dz12 * (cx - x2) + dx21 * (cz - z2)) * inv
      if (w0 < -1e-4) continue
      const w1 = (dz20 * (cx - x2) + dx02 * (cz - z2)) * inv
      if (w1 < -1e-4) continue
      const w2 = 1 - w0 - w1
      if (w2 < -1e-4) continue
      cb(row + px, w0 * y0 + w1 * y1 + w2 * y2)
    }
  }
}

function rasterPoly(ring, holes, cb) {
  const rings = [ring, ...(holes || [])].map(r => r.map(([x, z]) => [toPx(x), toPz(z)]))
  let minZ = H, maxZ = 0
  for (const [, z] of rings[0]) {
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  const zStart = Math.max(0, Math.floor(minZ))
  const zEnd = Math.min(H - 1, Math.ceil(maxZ))
  const xs = []
  for (let pz = zStart; pz <= zEnd; pz++) {
    const y = pz + 0.5
    xs.length = 0
    for (const r of rings) {
      const n = r.length
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = r[i][1], yj = r[j][1]
        if ((yi > y) !== (yj > y)) {
          xs.push(r[i][0] + ((y - yi) * (r[j][0] - r[i][0])) / (yj - yi))
        }
      }
    }
    xs.sort((a, b) => a - b)
    const row = pz * W
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.floor(xs[k]))
      const x1 = Math.min(W - 1, Math.ceil(xs[k + 1]))
      for (let px = x0; px <= x1; px++) cb(row + px)
    }
  }
}

// 1. Load data/campus.js
const dataCode = fs.readFileSync(path.join(ROOT, 'data', 'campus.js'), 'utf8')
const win = {}
new Function('window', dataCode)(win)
const campusData = await win.__HEPU_CAMPUS_DATA_READY__

// 2. Load .tmp/campus.glb
await MeshoptDecoder.ready
const glb = fs.readFileSync(path.join(ROOT, '.tmp', 'campus.glb'))
const jsonLen = glb.readUInt32LE(12)
const gltf = JSON.parse(glb.toString('utf8', 20, 20 + jsonLen))
let p = 12, bin = null
while (p < glb.length) {
  const n = glb.readUInt32LE(p), type = glb.readUInt32LE(p + 4)
  if (type === 0x004E4942) { bin = glb.subarray(p + 8, p + 8 + n); break }
  p += 8 + n
}
const views = new Map(), accCache = new Map()
function getView(idx) {
  if (views.has(idx)) return views.get(idx)
  const bv = gltf.bufferViews[idx], ext = bv.extensions?.EXT_meshopt_compression
  let out
  if (ext) {
    const bytes = new Uint8Array(ext.count * ext.byteStride)
    MeshoptDecoder.decodeGltfBuffer(bytes, ext.count, ext.byteStride, bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter || 'NONE')
    out = { bytes, stride: ext.byteStride }
  } else {
    out = { bytes: bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength), stride: bv.byteStride || 0 }
  }
  views.set(idx, out)
  return out
}
function getAccessor(idx) {
  if (accCache.has(idx)) return accCache.get(idx)
  const a = gltf.accessors[idx]
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
  const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]
  const { bytes, stride: st } = getView(a.bufferView)
  const stride = st || comps * size, base = a.byteOffset || 0
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out = comps === 1 ? new Uint32Array(a.count) : new Float32Array(a.count * comps)
  const norm = a.normalized
  const read = off => {
    if (a.componentType === 5126) return dv.getFloat32(off, true)
    if (a.componentType === 5125) return dv.getUint32(off, true)
    if (a.componentType === 5123) return dv.getUint16(off, true) / (norm ? 65535 : 1)
    if (a.componentType === 5122) return dv.getInt16(off, true) / (norm ? 32767 : 1)
    if (a.componentType === 5121) return dv.getUint8(off) / (norm ? 255 : 1)
    return dv.getInt8(off) / (norm ? 127 : 1)
  }
  for (let i = 0; i < a.count; i++) {
    for (let c = 0; c < comps; c++) out[i * comps + c] = read(base + i * stride + c * size)
  }
  accCache.set(idx, out)
  return out
}
const parent = new Int32Array(gltf.nodes.length).fill(-1)
const worldMat = new Array(gltf.nodes.length)
gltf.nodes.forEach((n, i) => (n.children || []).forEach(c => (parent[c] = i)))
function getMatrix(i) {
  if (worldMat[i]) return worldMat[i]
  const n = gltf.nodes[i], m = new T.Matrix4()
  if (n.matrix) m.fromArray(n.matrix)
  else m.compose(
    new T.Vector3().fromArray(n.translation || [0, 0, 0]),
    new T.Quaternion().fromArray(n.rotation || [0, 0, 0, 1]),
    new T.Vector3().fromArray(n.scale || [1, 1, 1])
  )
  if (parent[i] >= 0) m.premultiply(getMatrix(parent[i]))
  return (worldMat[i] = m)
}

const N = W * H
const campusMask = new Uint8Array(N)
const groundId = new Uint8Array(N)
const groundH = new Float32Array(N).fill(-99)
const waterMask = new Uint8Array(N)
const dryDeckMask = new Uint8Array(N)
const lotusMask = new Uint8Array(N)
const bridgeMask = new Uint8Array(N)
const bldId = new Uint8Array(N)
const bldH = new Float32Array(N).fill(-99)

// 1-metre resolution plant occupancy grids (495 x 470) so we extract EVERY individual tree, palm, shrub & flowerbed!
const PG_W = WORLD_W, PG_H = WORLD_H
const plantTreeGrid = new Uint8Array(PG_W * PG_H)
const plantPalmGrid = new Uint8Array(PG_W * PG_H)
const plantShrubGrid = new Uint8Array(PG_W * PG_H)
const plantFlowerGrid = new Uint8Array(PG_W * PG_H)

function markPlantGrid(grid, x, z, val = 1) {
  const gx = Math.floor(x - X0), gz = Math.floor(z - Z0)
  if (gx >= 0 && gx < PG_W && gz >= 0 && gz < PG_H) {
    const idx = gz * PG_W + gx
    if (val > grid[idx]) grid[idx] = val
  }
}

rasterPoly(campusData.boundary, null, idx => { campusMask[idx] = 1 })
for (const wb of campusData.waterBodies || []) {
  rasterPoly(wb.polygon, wb.holes, idx => { waterMask[idx] = 1 })
}
rasterPoly(southBankFootprint, null, idx => { waterMask[idx] = 1 })
for (const lb of campusData.lotusBeds || []) {
  if (lb.polygon) rasterPoly(lb.polygon, null, idx => { lotusMask[idx] = 1 })
}

// Seed surveyed plant positions into tree grid
for (const pl of campusData.plants || []) {
  if (!pl.position) continue
  markPlantGrid(plantTreeGrid, pl.position[0], pl.position[1], Math.min(255, Math.round((pl.crownRadius || 2.8) * 10)))
}

const v0 = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3(), norm = new T.Vector3()
let triCount = 0

for (let ni = 0; ni < gltf.nodes.length; ni++) {
  const node = gltf.nodes[ni]
  if (node.mesh == null) continue
  const mesh = gltf.meshes[node.mesh]
  const mat = getMatrix(ni)

  for (const prim of mesh.primitives) {
    if (prim.mode != null && prim.mode !== 4) continue
    const mName = gltf.materials[prim.material]?.name || ''

    const pos = getAccessor(prim.attributes.POSITION)
    const idxArr = prim.indices != null ? getAccessor(prim.indices) : null
    const count = idxArr ? idxArr.length : pos.length / 3

    const isWater = mName === 'lake-water'
    const isLotus = /^lotus-leaf/.test(mName)
    const nodeName = node.name || ''
    const isBridge = classifyBridge(mName, nodeName)
    const isDryDeck = isLakesideLandDeck(mName, nodeName)
    const gClass = classifyGround(mName)
    const pClass = classifyPlant(mName)

    const vCount = pos.length / 3
    const wx = new Float32Array(vCount), wy = new Float32Array(vCount), wz = new Float32Array(vCount)
    let maxY = -1e9
    for (let i = 0; i < vCount; i++) {
      v0.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(mat)
      wx[i] = v0.x; wy[i] = v0.y; wz[i] = v0.z
      if (v0.y > maxY) maxY = v0.y
    }

    // Record real 3D plant vertices directly into the 1m plant grids!
    if (pClass !== F.NONE) {
      const targetGrid = pClass === F.PALM ? plantPalmGrid
        : pClass === F.TREE ? plantTreeGrid
        : pClass === F.FLOWER ? plantFlowerGrid
        : plantShrubGrid
      for (let i = 0; i < vCount; i++) {
        // Skip south-bank cleared strip where old garden foliage was moved onto banks at runtime
        if (wx[i] > -196 && wx[i] < -112 && wz[i] > 125 && wz[i] < 147) continue
        if (wy[i] > 0.2) markPlantGrid(targetGrid, wx[i], wz[i], Math.min(255, Math.max(10, Math.round(wy[i] * 10))))
      }
      continue
    }

    const bClass = classifyBuilding(mName, maxY)
    if (!isWater && !isLotus && !isBridge && !isDryDeck && gClass === G.NONE && bClass === B.NONE) continue

    for (let t = 0; t < count; t += 3) {
      const ia = idxArr ? idxArr[t] : t
      const ib = idxArr ? idxArr[t + 1] : t + 1
      const ic = idxArr ? idxArr[t + 2] : t + 2
      const ax = wx[ia], ay = wy[ia], az = wz[ia]
      const bx = wx[ib], by = wy[ib], bz = wz[ib]
      const cx = wx[ic], cy = wy[ic], cz = wz[ic]

      if (Math.max(ax, bx, cx) < X0 || Math.min(ax, bx, cx) > X0 + WORLD_W) continue
      if (Math.max(az, bz, cz) < Z0 || Math.min(az, bz, cz) > Z0 + WORLD_H) continue

      e1.set(bx - ax, by - ay, bz - az)
      e2.set(cx - ax, cy - ay, cz - az)
      norm.crossVectors(e1, e2)
      const len = norm.length()
      if (len < 1e-6) continue
      norm.divideScalar(len)
      if (norm.y < 0) norm.negate()

      const px0 = toPx(ax), pz0 = toPz(az)
      const px1 = toPx(bx), pz1 = toPz(bz)
      const px2 = toPx(cx), pz2 = toPz(cz)
      const triMaxY = Math.max(ay, by, cy)
      triCount++

      if (isWater) {
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, idx => { waterMask[idx] = 1 })
        continue
      }
      if (isLotus) {
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, idx => { lotusMask[idx] = 1 })
        continue
      }
      if (isBridge && norm.y > 0.35 && triMaxY < 4.5 && triMaxY > -0.3) {
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, idx => { bridgeMask[idx] = 1 })
      }
      if (isDryDeck && norm.y > 0.35 && triMaxY >= -0.05 && triMaxY < 2.2) {
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, idx => { dryDeckMask[idx] = 1 })
      }
      if (gClass !== G.NONE && norm.y > 0.45 && triMaxY < 2.2) {
        const pr = G_PRIO[gClass]
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, (idx, y) => {
          const cur = groundId[idx], curPr = G_PRIO[cur]
          if (cur === G.NONE || pr > curPr || (pr === curPr && y >= groundH[idx] - 0.02)) {
            groundId[idx] = gClass
            groundH[idx] = y
          }
        })
      }
      if (bClass !== B.NONE && norm.y > 0.35 && triMaxY > 2.4) {
        rasterTri(px0, pz0, ay, px1, pz1, by, px2, pz2, cy, (idx, y) => {
          if (y > bldH[idx]) {
            bldId[idx] = bClass
            bldH[idx] = y
          }
        })
      }
    }
  }
}

// Merge clean official building footprints as fallback for any unroofed flat slabs
const kindToB = {
  library: B.PAVILION, pavilion: B.PAVILION, gazebo: B.PAVILION,
  'music-pavilion': B.PAVILION, 'tianhan-pavilion': B.PAVILION, 'pavilion-wing': B.PAVILION,
  training: B.TRAINING, gym: B.GYM, gate: B.GATE, stage: B.STAGE,
}
for (const b of campusData.buildings || []) {
  if (/bulletin|inscription|well|fitness|landscape|facility|guard-booth/.test(b.kind || '')) continue
  const bid = kindToB[b.kind] || B.STANDARD
  const estH = Math.max(4, (b.floors || 2) * 3.4)
  for (const fp of b.footprints || []) {
    rasterPoly(fp, null, idx => {
      if (bldId[idx] === B.NONE) { bldId[idx] = bid; bldH[idx] = estH }
    })
  }
}

// Keep restored southern waterway pristine, then carve out real dry lakeside decks/abutments above water
rasterPoly(southBankFootprint, null, idx => {
  if (!bridgeMask[idx] && !dryDeckMask[idx]) {
    waterMask[idx] = 1
    bldId[idx] = B.NONE
    bldH[idx] = -99
  }
})
for (let i = 0; i < N; i++) {
  if (dryDeckMask[i] && !bridgeMask[i]) waterMask[i] = 0
}

fs.writeFileSync(path.join(OUT_DIR, 'campusMask.bin'), campusMask)
fs.writeFileSync(path.join(OUT_DIR, 'groundId.bin'), groundId)
fs.writeFileSync(path.join(OUT_DIR, 'waterMask.bin'), waterMask)
fs.writeFileSync(path.join(OUT_DIR, 'lotusMask.bin'), lotusMask)
fs.writeFileSync(path.join(OUT_DIR, 'bridgeMask.bin'), bridgeMask)
fs.writeFileSync(path.join(OUT_DIR, 'bldId.bin'), bldId)
fs.writeFileSync(path.join(OUT_DIR, 'bldH.bin'), Buffer.from(bldH.buffer))
fs.writeFileSync(path.join(OUT_DIR, 'plantTreeGrid.bin'), plantTreeGrid)
fs.writeFileSync(path.join(OUT_DIR, 'plantPalmGrid.bin'), plantPalmGrid)
fs.writeFileSync(path.join(OUT_DIR, 'plantShrubGrid.bin'), plantShrubGrid)
fs.writeFileSync(path.join(OUT_DIR, 'plantFlowerGrid.bin'), plantFlowerGrid)

const meta = {
  W, H, X0, Z0, WORLD_W, WORLD_H, PPM,
  PG_W, PG_H,
  track: campusData.track,
  roads: campusData.roads,
  spots: campusData.spots,
  triCount,
}
fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta))
const countNZ = g => g.reduce((s, v) => s + (v > 0 ? 1 : 0), 0)
console.log(`Extracted ${triCount} tris; plant cells: tree=${countNZ(plantTreeGrid)}, palm=${countNZ(plantPalmGrid)}, shrub=${countNZ(plantShrubGrid)}, flower=${countNZ(plantFlowerGrid)}`)
