// Offline contract tests for the all-campus snow drifts plan and its WebGPU
// wrapper. No browser or GPU is needed: geometry is validated on the CPU and
// the node material is built with three's TSL graph (the actual runtime path).
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {uniform} from 'three/tsl'
import '../data/campus.js'
import {
  campusDrifts, planCampusDrifts, parseDetailCaps,
  DETAIL_KINDS, DETAIL_CAP_TOTAL, DRIFT_GROUND, DRIFT_WIND,
} from './campus-drifts.js'

const campus = await globalThis.__HEPU_CAMPUS_DATA_READY__
const plan = planCampusDrifts(campus)
const {positions, supports, indices, contacts, stats} = plan
const close = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps

function pointInPoly(x, z, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j]
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside
  }
  return inside
}
function pointSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0
  return Math.hypot(px - ax - dx * t, pz - az - dz * t)
}
function polylineDistance(x, z, points, closed = false) {
  let d = Infinity
  const n = points.length
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i], b = points[(i + 1) % n]
    d = Math.min(d, pointSegment(x, z, a[0], a[1], b[0], b[1]))
  }
  return d
}

test('plan covers all campus districts with real building footprints, not scattered dots', () => {
  assert.ok(campus.buildings.length >= 58)
  assert.equal(stats.baseBuildings, 47)
  assert.equal(stats.baseRuns, 260)
  assert.equal(stats.baseNodes, 6598)
  assert.ok(stats.triangles < 100000, `triangle budget exceeded: ${stats.triangles}`)
  assert.equal(stats.triangles, stats.baseTriangles + stats.capTriangles)
  assert.equal(stats.triangles, indices.length / 3)
  assert.equal(stats.vertices, stats.baseVertices + stats.capVertices)
  assert.equal(positions.length, stats.vertices * 3)
  assert.equal(supports.length, stats.vertices)
  assert.ok(stats.bankLength > 3000 && stats.bankLength < 4500)
  assert.ok(stats.maxBankHeight >= 0.3 && stats.maxBankHeight <= 0.42)

  // Every base run belongs to a real building in data/campus.js, and its wall
  // contact points lie on that building's supplied footprint.
  const campusIds = new Set(campus.buildings.map(b => b.id))
  for (const run of plan.banks) {
    assert.ok(campusIds.has(run.id), `unknown building ${run.id}`)
    assert.ok(run.length > 0 && run.length < 400, `${run.id} run length ${run.length}`)
    assert.ok(run.maxHeight > 0.05 && run.maxHeight <= 0.36, `${run.id} height ${run.maxHeight}`)
    assert.ok(run.maxWidth > 0.2 && run.maxWidth <= 1.3, `${run.id} width ${run.maxWidth}`)
    assert.ok(Number.isFinite(run.a[0]) && Number.isFinite(run.b[1]))
  }

  // Every requested district / building group gets physical base snow.
  const covered = [
    'teaching-1', 'teaching-2', 'office', 'gym', 'stage', 'dorm-3', 'dorm-2', 'dorm-1',
    'dorm-south', 'dorm-bottom', 'laboratory', 'comprehensive', 'art', 'apartments-tower',
    'teacher-1', 'teacher-2', 'teacher-3', 'teacher-4', 'teacher-5', 'teacher-6', 'teacher-7',
    'teacher-east', 'canteen', 'canteen-wing', 'hall', 'library', 'dongpo', 'well',
    'pond-pavilion', 'gate', 'bianzhou', 'equipment', 'garage', 'music-pavilion',
    'tianhan-pavilion', 'bulletin-gallery', 'entrance-inscription', 'guard-booth',
    'staff-activity', 'garbage-shelter', 'newspaper-kiosk', 'south-unmarked-west',
    'south-unmarked-east', 'south-annex-1', 'south-annex-4', 'south-annex-long',
    'garbage-shop-connector',
  ]
  assert.equal(covered.length, 47)
  assert.equal(new Set(covered).size, 47)
  for (const id of covered) {
    const b = plan.byBuilding[id]
    assert.ok(b, `missing ${id}`)
    assert.ok(b.baseRuns >= 1, `${id} has no base run`)
    assert.ok(b.bankLength >= 5, `${id} has only ${b.bankLength}m of snow bank`)
    assert.ok(b.baseTriangles > 0)
  }

  // Explicitly documented satellite / courtyard / facade-only handling.
  for (const [id, reason] of Object.entries({
    'training': 'manual-drifts-preserved',
    'west-fitness': 'open-ground',
    'fitness-ground': 'open-ground',
    'dining-wash': 'enveloped-by-dining-court',
    'dining-pergola': 'cloister-over-water',
    'dining-court': 'courtyard-deck',
    'dining-landscape': 'landscape-deck',
    'dining-west-gate': 'archway-clearance',
    'shop': 'enveloped-by-dorm-south',
    'south-annex-2': 'enveloped-by-south-annex-long',
    'south-annex-3': 'enveloped-by-south-annex-long',
  })) {
    assert.equal(plan.excludedBase[id], reason)
    assert.equal(plan.byBuilding[id]?.baseRuns || 0, 0, `${id} should not get a second base`)
  }
  // Sunken boardwalk rails and roofs already capped by roofCaps stay out.
  assert.equal(DETAIL_CAP_TOTAL, 3004)
  assert.equal(parseDetailCaps().filtered, 66)
  assert.equal(stats.capsSkippedUnderRoofPanels, 0)
  assert.ok(plan.byBuilding.training.caps > 0, 'training keeps detail caps while manual banks stay untouched')
  for (const id of ['dining-court', 'dining-landscape', 'dining-pergola', 'grounds']) {
    assert.ok(plan.byBuilding[id].caps > 0, `${id} detail caps`)
    assert.equal(plan.byBuilding[id].baseRuns, 0)
  }
})

test('detail snow caps come from real horizontal geometry, with sane counts and heights', () => {
  assert.deepEqual(DETAIL_KINDS, ['sill', 'ac', 'canopy', 'rail', 'step', 'planter', 'trim'])
  assert.equal(stats.caps, 3004)
  assert.equal(contacts.caps.length, stats.caps)
  assert.equal(stats.detailRecordsRaw, 3070)
  assert.equal(stats.detailRecordsFilteredBelowGround, 66)
  assert.deepEqual(stats.capKinds, {
    sill: 378, ac: 378, canopy: 34, rail: 1293, step: 198, planter: 416, trim: 307,
  })
  let kindSum = 0
  for (const n of Object.values(stats.capKinds)) kindSum += n
  assert.equal(kindSum, stats.caps)

  // Building attribution follows extracted components on real footprints.
  assert.equal(plan.byBuilding['dorm-3'].caps, 395)
  assert.equal(plan.byBuilding['dorm-2'].caps, 126)
  assert.equal(plan.byBuilding['dorm-1'].caps, 168)
  assert.equal(plan.byBuilding['teacher-1'].caps, 257)
  assert.equal(plan.byBuilding['teacher-7'].caps, 167)
  assert.equal(plan.byBuilding['training'].caps, 69)
  assert.equal(plan.byBuilding['gate'].caps, 77)
  assert.equal(plan.byBuilding['dongpo'].caps, 70)
  assert.equal(plan.byBuilding['dining-court'].caps, 38)
  assert.equal(plan.byBuilding['dining-landscape'].caps, 116)
  assert.equal(plan.byBuilding['dining-pergola'].caps, 13)
  assert.equal(plan.byBuilding['grounds'].caps, 350)

  const has = (kindName, x, z, y) => contacts.caps.some(c =>
    c.kindName === kindName && c.x === x && c.z === z && c.y === y)
  // A few identifiable contacts: dorm-3 sills, teacher-3 ACs, East-gate
  // planters, Dongpo canopy, training steps, pond-pavilion rails,
  // 12-storey teacher apartments roof trim.
  assert.ok(has('sill', 84.573, 9.711, 14.056))
  assert.ok(has('ac', -198.842, -59.415, 19.15))
  assert.ok(has('planter', 133.538, -83.755, 0.405))
  assert.ok(has('canopy', -146.71, 31.405, 2.554))
  assert.ok(has('step', 106.328, -122.5, 0.19))
  assert.ok(has('rail', -136.303, 29.299, 0.248))
  assert.ok(has('trim', 124.063, -183.024, 39.883))

  let insideFootprint = 0
  for (const cap of contacts.caps) {
    assert.ok(DETAIL_KINDS[cap.kind] === cap.kindName, `kind index mismatch for ${cap.kindName}`)
    assert.ok(Number.isFinite(cap.x) && Number.isFinite(cap.z) && Number.isFinite(cap.y))
    assert.ok(cap.x > campus.bounds[0] && cap.x < campus.bounds[2], `cap x ${cap.x}`)
    assert.ok(cap.z > campus.bounds[1] && cap.z < campus.bounds[3], `cap z ${cap.z}`)
    assert.ok(cap.y >= 0.18 && cap.y <= 40, `${cap.kindName} y ${cap.y}`)
    assert.ok(cap.crown >= 0.03 && cap.crown <= 0.095, `crown ${cap.crown}`)
    assert.ok(cap.area >= 0.011 && cap.area <= 40, `area ${cap.area}`)
    if (cap.crown > 0.03) assert.ok(cap.crown > 0.03)
    for (const b of campus.buildings) {
      if ((b.footprints || []).some(poly => pointInPoly(cap.x, cap.z, poly))) { insideFootprint++; break }
    }
  }
  assert.ok(insideFootprint > 600, `expected many caps inside footprints, got ${insideFootprint}`)
  // Highest trim belongs to the 12-storey apartment block (~40m), not a
  // runaway snow pile: every cap is below 40m and min support is 0.21m.
  assert.ok(Math.max(...contacts.caps.map(c => c.y)) <= 39.96)
})

test('all triangles have upward normals and valid, finite buffers', () => {
  assert.ok(positions instanceof Float32Array)
  assert.ok(supports instanceof Float32Array)
  assert.ok(indices instanceof Uint32Array)
  const vertexCount = positions.length / 3
  assert.equal(vertexCount, stats.vertices)
  for (let i = 0; i < positions.length; i++) assert.ok(Number.isFinite(positions[i]), `non-finite position at ${i}`)
  for (let i = 0; i < supports.length; i++) assert.ok(Number.isFinite(supports[i]), `non-finite support at ${i}`)
  assert.equal(indices.length % 3, 0)
  assert.equal(indices.length / 3, 92328)

  let minUnitY = Infinity, maxUnitY = -Infinity, minRawY = Infinity
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    assert.ok(a < vertexCount && b < vertexCount && c < vertexCount)
    assert.ok(a !== b && b !== c && a !== c, 'degenerate index triple')
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2]
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2]
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2]
    const ux = bx - ax, uy = by - ay, uz = bz - az
    const vx = cx - ax, vy = cy - ay, vz = cz - az
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz)
    assert.ok(len > 1e-8, `zero-area triangle at index ${i}`)
    assert.ok(ny > 0, `downward triangle at index ${i}: normal y=${ny}`)
    minRawY = Math.min(minRawY, ny)
    minUnitY = Math.min(minUnitY, ny / len)
    maxUnitY = Math.max(maxUnitY, ny / len)
  }
  assert.ok(minRawY > 0)
  assert.ok(minUnitY > 0.05 && maxUnitY <= 1 + 1e-6, `normal y range ${minUnitY}..${maxUnitY}`)
  // Cross-check with BufferGeometry's own computed vertex normals.
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  const n = geo.attributes.normal
  for (let i = 0; i < n.count; i++) {
    assert.ok(Number.isFinite(n.getX(i)) && Number.isFinite(n.getY(i)) && Number.isFinite(n.getZ(i)))
    assert.ok(n.getY(i) >= -1e-6, `computed vertex normal points down at ${i}`)
  }
  geo.dispose()
})

test('snow heights stay anchored to ground / supports and bank cross-sections are gentle', () => {
  const bankCount = stats.baseVertices, capStart = bankCount, total = stats.vertices
  let minBaseY = Infinity, maxBaseY = -Infinity, minCapY = Infinity, maxCapY = -Infinity
  for (let i = 0; i < bankCount; i++) {
    const y = positions[i * 3 + 1]
    assert.ok(close(supports[i], DRIFT_GROUND - 0.011, 1e-5), `bank support ${supports[i]}`)
    assert.ok(y >= DRIFT_GROUND - 1e-4 && y <= DRIFT_GROUND + 0.4, `bank y ${y}`)
    minBaseY = Math.min(minBaseY, y)
    maxBaseY = Math.max(maxBaseY, y)
  }
  for (let i = capStart; i < total; i++) {
    const y = positions[i * 3 + 1], s = supports[i]
    assert.ok(s >= 0.2 && s <= 39.92, `cap support ${s} at ${i}`)
    assert.ok(y >= s - 1e-4, `cap sinks below support at ${i}: y=${y} s=${s}`)
    assert.ok(y - s <= 0.0955, `cap crown too thick at ${i}: ${y - s}`)
    minCapY = Math.min(minCapY, y)
    maxCapY = Math.max(maxCapY, y)
  }
  assert.ok(minBaseY >= 0.054 && maxBaseY <= 0.415)
  assert.ok(minCapY >= 0.209 && maxCapY <= 39.96)

  // 6598 wall samples: heights 0..0.36, widths 0.06..1.26, centred on walls.
  let maxWallDist = 0, cornerSum = 0, cornerN = 0, normalSum = 0, normalN = 0
  let windSum = 0, windN = 0, leeSum = 0, leeN = 0
  const footprints = new Map(campus.buildings.map(b => [b.id, b.footprints || []]))
  for (const s of contacts.banks) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.y))
    assert.ok(s.height >= 0 && s.height <= 0.36, `height ${s.height}`)
    assert.ok(s.width >= 0.06 && s.width <= 1.3, `width ${s.width}`)
    assert.ok(close(s.ground, DRIFT_GROUND, 1e-6))
    assert.ok(close(s.y, s.ground + s.height, 2e-3), `y mismatch ${s.y} vs ${s.height}`)
    assert.ok(close(Math.hypot(s.outX, s.outZ), 1, 2e-3), `out dir ${s.outX},${s.outZ}`)
    // w0 is the wall lip; the reported sample point is ds[1] = 0.32*width out.
    assert.ok(s.x > s.wallX - 0.5 && s.x < s.wallX + 1.5)
    const wallDist = Math.min(...footprints.get(s.id).map(poly => {
      let d = polylineDistance(s.wallX, s.wallZ, poly, true)
      return d
    }))
    maxWallDist = Math.max(maxWallDist, wallDist)
    if (s.isCorner) { cornerSum += s.height; cornerN++ } else { normalSum += s.height; normalN++ }
    if (s.outX * DRIFT_WIND.x + s.outZ * DRIFT_WIND.z > 0) { windSum += s.height; windN++ } else { leeSum += s.height; leeN++ }
  }
  assert.ok(maxWallDist < 0.04, `wall sample drifts off footprint by ${maxWallDist}`)
  assert.equal(cornerN + normalN, stats.baseNodes)
  assert.equal(windN + leeN, stats.baseNodes)
  assert.ok(cornerN > 300 && normalN > 5500)
  assert.ok(cornerSum / cornerN > normalSum / normalN + 0.04,
    `corner mean ${cornerSum / cornerN} should exceed normal mean ${normalSum / normalN}`)
  assert.ok(windSum / windN > leeSum / leeN + 0.02,
    `windward mean ${windSum / windN} should exceed leeward mean ${leeSum / leeN}`)
})

test('snow banks stay off major roads, out of the lake and out of building interiors', () => {
  const bankCount = stats.baseVertices
  const footprints = []
  for (const b of campus.buildings) for (const poly of (b.footprints || [])) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    footprints.push({id: b.id, poly, x0, z0, x1, z1})
  }
  let minRoadMargin = Infinity, minRoad = null
  let inWater = 0, deepInside = 0, maxLipDepth = 0
  for (let i = 0; i < bankCount; i++) {
    const x = positions[i * 3], z = positions[i * 3 + 2]
    assert.ok(x >= campus.bounds[0] && x <= campus.bounds[2])
    assert.ok(z >= campus.bounds[1] && z <= campus.bounds[3])
    for (const road of campus.roads) {
      const margin = polylineDistance(x, z, road.points) - road.width / 2
      if (margin < minRoadMargin) { minRoadMargin = margin; minRoad = road.name }
    }
    for (const water of campus.waterBodies) {
      if (Array.isArray(water.polygon) && pointInPoly(x, z, water.polygon)) { inWater++; break }
    }
    for (const fp of footprints) {
      if (x < fp.x0 || x > fp.x1 || z < fp.z0 || z > fp.z1) continue
      if (!pointInPoly(x, z, fp.poly)) continue
      const lip = polylineDistance(x, z, fp.poly, true)
      maxLipDepth = Math.max(maxLipDepth, lip)
      if (lip > 0.085) deepInside++
    }
  }
  assert.ok(minRoadMargin > 0.05, `snow bank enters road ${minRoad} (margin ${minRoadMargin})`)
  assert.equal(inWater, 0, 'snow bank vertices inside a lake / pond polygon')
  assert.equal(deepInside, 0, 'snow bank vertices penetrate > 8.5cm into a building footprint')
  assert.ok(maxLipDepth > 0.01 && maxLipDepth <= 0.085, `wall lip depth ${maxLipDepth}`)
})

test('GPU wrapper: one mesh, snow=0 hidden, snow>threshold visible, clean disposal', () => {
  const snow = uniform(0)
  const state = {snow}
  const scene = new T.Scene()
  const noise = new T.DataTexture(new Uint8Array(24 * 24 * 4).fill(128), 24, 24, T.RGBAFormat)
  noise.needsUpdate = true
  const update = campusDrifts(scene, noise, state)
  assert.equal(typeof update, 'function')
  assert.equal(scene.children.length, 1)
  assert.equal(scene.children[0], update.mesh)
  assert.equal(update.mesh.isMesh, true)
  assert.equal(update.mesh.material.type, 'MeshStandardNodeMaterial')
  assert.equal(update.mesh.material.side, T.DoubleSide)
  assert.ok(update.mesh.material.positionNode && update.mesh.material.colorNode)
  assert.equal(update.mesh.geometry.attributes.position.count, plan.stats.vertices)
  assert.equal(update.mesh.geometry.index.count, plan.stats.triangles * 3)
  assert.ok(update.mesh.geometry.attributes.normal)
  assert.equal(update.mesh.castShadow, false)
  assert.equal(update.mesh.receiveShadow, true)
  assert.equal(update.stats.triangles, 92328)
  assert.ok(update.stats.triangles < 100000)

  snow.value = 0
  assert.equal(update(), false)
  assert.equal(update.mesh.visible, false, 'snow=0 must hide the mesh')
  snow.value = 0.05
  assert.equal(update(), false)
  assert.equal(update.mesh.visible, false, 'below threshold stays hidden')
  snow.value = 0.12
  assert.equal(update(), true)
  assert.equal(update.mesh.visible, true)
  snow.value = 1
  assert.equal(update(), true)
  assert.equal(update.mesh.visible, true)
  snow.value = 0
  assert.equal(update(), false)
  assert.equal(update.mesh.visible, false)
  update.dispose()
  assert.equal(scene.children.length, 0)
  noise.dispose()
})

test('a real roof/awning panel suppresses a duplicate canopy cap only at matching height', () => {
  // Bianzhou pavilion canopy at (-166.764, 5.407, 101.689). Same schema as
  // roof-snow.js panels: {type, o, u, v, w, d} with o/u/v{x,y,z}.
  const canopy = contacts.caps.find(c => c.kindName === 'canopy' && c.x === -166.764 && c.z === 101.689)
  assert.ok(canopy, 'known canopy contact')
  const panel = {
    type: 'awning',
    o: {x: canopy.x - 0.5, y: canopy.y, z: canopy.z - 0.5},
    u: {x: 1, y: 0, z: 0}, v: {x: 0, y: 0, z: 1}, w: 1, d: 1,
  }
  const withoutRoof = planCampusDrifts(campus, {panels: [
    {...panel, o: {...panel.o, y: canopy.y + 2}},
  ]})
  assert.equal(withoutRoof.stats.caps, stats.caps)
  assert.equal(withoutRoof.stats.capsSkippedUnderRoofPanels, 0)
  const covered = planCampusDrifts(campus, {panels: [panel]})
  assert.equal(covered.stats.capsSkippedUnderRoofPanels, 1)
  assert.equal(covered.stats.caps, stats.caps - 1)
  assert.equal(covered.stats.capKinds.canopy, stats.capKinds.canopy - 1)
  assert.equal(covered.byBuilding.bianzhou.caps, plan.byBuilding.bianzhou.caps - 1)
  assert.ok(covered.stats.triangles < stats.triangles)
})

test('plan is deterministic and can opt into training base snow when manual drifts are absent', () => {
  // Only run the optional mode once; it should add training wall runs and
  // leave every other building's footprint-derived coverage intact.
  const withTraining = planCampusDrifts(campus, {includeTrainingBase: true})
  assert.ok(withTraining.byBuilding.training.baseRuns > 0)
  assert.ok(withTraining.byBuilding.training.bankLength > 20)
  assert.ok(!('training' in withTraining.excludedBase))
  assert.equal(withTraining.stats.baseBuildings, 48)
  assert.ok(withTraining.stats.triangles < 100000)
  // Determinism of the default plan: no mutable shared RNG state leaks runs.
  const again = planCampusDrifts(campus)
  assert.equal(again.stats.triangles, stats.triangles)
  assert.equal(again.stats.caps, stats.caps)
  assert.equal(again.positions.length, positions.length)
  for (const i of [0, 1, 7, 101, 10001, positions.length - 1]) assert.equal(again.positions[i], positions[i])
  assert.equal(again.contacts.banks.length, contacts.banks.length)
  assert.deepEqual(again.contacts.caps[123], contacts.caps[123])
})
