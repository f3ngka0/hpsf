import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three/webgpu'
import { float, vec3 } from 'three/tsl'
import campusGlassDefault, {
  campusGlass, glassProfile, GLASS_MATERIALS, GLASS_PROFILES, GLASS_EXCLUSIONS, GLASS_LAYOUT,
} from './campus-glass.js'

// Every glazed material confirmed against the decoded campus GLB
// (material name + mesh node name + world-space pane planes).
const REQUIRED_GLASS = [
  'cen-office-win-bronze', 'cen-office-frosted', 'cen-office-woodwin',
  'cen-t2-win', 'cen-t2-winbarred',
  'cen-t1-windbl', 'cen-t1-wintri', 'cen-t1-stairwin',
  'wc-canteen-win', 'spt-window', 'spt-win-green', 'spt-gym-win-high',
  'zl-pane', 'eg-glass-green', 'ave-win-glass', 'drm-window',
  'sou-comp-win', 'sou-comp-win-barred', 'sou-dorm-win', 'sou-comp-foyer-glass',
  'ntd-win', 'ne-win', 'ne-glass', 'dx-glass', 'ec-dark-win',
]
const REQUIRED_EXCLUDED = [
  'spt-bb-glass', 'zl-lobby', 'zl-dark-hall', 'zl-lib-door', 'cen-t1-lattice',
  'lamp-glass', 'sou-lamp-glow', 'well-glass',
  'ne-win-frame', 'drm-window-alu', 'ave-glass-mullion', 'new-window-shutter',
  'east-wing-pane-frame', 'win-blind', 'glass-door', 'glass-roof-canopy',
  'winter', 'winter-road', 'glass-tank', 'glass-display', 'win-sign',
  'tb-win-blue', 'tb-dark-glass', 'tb-front-reflection', 'tb-curtain-blue', '冬窗',
]

test('required real glass materials are classified (25 glass + drape alias)', () => {
  for (const name of REQUIRED_GLASS) {
    assert.ok(Object.hasOwn(GLASS_MATERIALS, name), `${name} must be mapped`)
    assert.equal(glassProfile(name), GLASS_MATERIALS[name], `${name} profile lookup`)
  }
  // The glazed drum's crown drape is carried as a dedicated non-striped profile.
  assert.equal(glassProfile('sou-comp-drape'), 'drape')
  const mapped = Object.keys(GLASS_MATERIALS)
  assert.equal(mapped.length, 26)
  assert.equal(mapped.filter((n) => n !== 'sou-comp-drape').length, 25)
  for (const name of mapped) assert.ok(GLASS_PROFILES[GLASS_MATERIALS[name]], `profile exists for ${name}`)
})

test('excluded glass-looking materials stay untouched', () => {
  for (const name of REQUIRED_EXCLUDED) {
    assert.equal(glassProfile(name), null, `${name} must not be lit as glass`)
  }
  for (const name of Object.keys(GLASS_EXCLUSIONS)) {
    if (name.startsWith('tb-')) continue
    assert.equal(glassProfile(name), null, `${name} listed in exclusions`)
  }
  const mat = new T.MeshStandardNodeMaterial()
  mat.name = 'spt-bb-glass'
  const out = campusGlass(mat, float(0.8), float(0.7))
  assert.equal(mat.colorNode ?? null, null)
  assert.equal(mat.roughnessNode ?? null, null)
  assert.ok(typeof out?.mul === 'function', 'returns a zero TSL node, not undefined')
})

test('unseen window/glass/pane names fall back robustly; frames/lamps do not', () => {
  const expected = {
    'new-building-window': 'fallback-glazing',
    'lab-glass-01': 'fallback-glazing',
    'wing-pane': 'fallback-glazing',
    'annex-transom': 'fallback-glazing',
    'x-winbarred': 'fallback-glazing',
    'x-win-green': 'fallback-glazing',
    'wing-dark-glass': 'fallback-dark',
    'smoked-pane-l3': 'fallback-dark',
  }
  for (const [name, key] of Object.entries(expected)) {
    assert.equal(glassProfile(name), key, `${name} → ${key}`)
    const mat = new T.MeshStandardNodeMaterial()
    mat.name = name
    const out = campusGlass(mat, float(0.8), float(0.7))
    assert.ok(mat.colorNode, `${name} colorNode assigned`)
    assert.ok(mat.roughnessNode, `${name} roughnessNode assigned`)
    assert.ok(typeof out?.mul === 'function', `${name} returns node`)
  }
  for (const name of ['', null, undefined, 'oak-floor', 'stair-tread', 'winter', 'glass-frame', 'window-frame', 'lamp-glass', 'glass-wool', 'pane-mullion', 'window-cleaner']) {
    assert.equal(glassProfile(name), null, `${String(name)} is not glass`)
  }
})

test('every classified material builds TSL color/roughness/emission nodes (WebGPU/WebGL2 node graph)', () => {
  const names = [...Object.keys(GLASS_MATERIALS), 'new-building-window', 'wing-dark-glass']
  for (const name of names) {
    const mat = new T.MeshStandardNodeMaterial()
    mat.name = name
    const out = campusGlass(mat, float(0.85), float(0.7))
    assert.ok(mat.colorNode, `${name}: colorNode`)
    assert.ok(mat.roughnessNode, `${name}: roughnessNode`)
    assert.ok(typeof out?.mul === 'function', `${name}: emission node`)
    assert.notEqual(out, undefined)
    // numeric uniforms are accepted as a convenience for tests/audits
    const m2 = new T.MeshStandardNodeMaterial()
    m2.name = name
    const out2 = campusGlass(m2, 0.6, 0.5)
    assert.ok(m2.colorNode && typeof out2?.mul === 'function', `${name}: numeric args`)
  }
  const day = new T.MeshStandardNodeMaterial()
  day.name = 'cen-t2-win'
  const dayOut = campusGlass(day, float(0), float(0))
  assert.ok(day.colorNode && dayOut, 'night=0 graph still builds')
})

test('profile table: shared scenes, densities and night state are frozen constants', () => {
  assert.ok(Object.isFrozen(GLASS_PROFILES))
  assert.ok(Object.isFrozen(GLASS_MATERIALS))
  assert.ok(Object.isFrozen(GLASS_EXCLUSIONS))
  assert.ok(Object.isFrozen(GLASS_LAYOUT))
  for (const [key, p] of Object.entries(GLASS_PROFILES)) {
    assert.ok(Object.isFrozen(p), `${key} frozen`)
    assert.ok(p.density > 0 && p.density <= 1, `${key} density`)
    assert.ok(p.intensity > 0, `${key} intensity`)
    assert.ok(p.nightMix > 0 && p.nightMix <= 1, `${key} nightMix`)
    assert.ok(p.nightRough > 0 && p.nightRough < 1, `${key} nightRough`)
  }
  const scenes = new Set(Object.values(GLASS_PROFILES).map((p) => p.scene))
  for (const s of ['classroom', 'office', 'dorm', 'canteen', 'gym', 'library', 'lobby', 'stair', 'oldWood', 'pavilion', 'backdrop', 'apartment', 'drape']) {
    assert.ok(scenes.has(s), `scene ${s} used by a profile`)
  }
  assert.ok(GLASS_PROFILES.office.density < GLASS_PROFILES.classroom.density)
  assert.ok(GLASS_PROFILES.backdrop.density < GLASS_PROFILES.apartment.density)
  assert.ok(GLASS_PROFILES.apartment.density < GLASS_PROFILES.dorm.density)
  assert.ok(GLASS_PROFILES.dorm.density < GLASS_PROFILES.canteen.density)
  assert.ok(GLASS_PROFILES.canteen.density < GLASS_PROFILES.drum.density)
  assert.equal(GLASS_PROFILES.drape.scene, 'drape')
  assert.equal(GLASS_MATERIALS['sou-comp-drape'], 'drape')
  assert.equal(GLASS_MATERIALS['cen-t2-winbarred'], 'classroom-low')
  assert.ok(GLASS_PROFILES['classroom-low'].density < GLASS_PROFILES.classroom.density)
  assert.equal(typeof campusGlassDefault, 'function')
})

test('measured layout constants match GLB geometry', () => {
  const { foyerDrum, library, t1, t2, canteen, gym, avenue, south, office, blocks } = GLASS_LAYOUT
  // Comprehensive building glazed drum: 24 facets, radius 6.2, 5 storeys × 3.75 m from y=4.175
  assert.deepEqual([foyerDrum.sectors, foyerDrum.radius, foyerDrum.floor, foyerDrum.floors, foyerDrum.base], [24, 6.2, 3.75, 5, 4.175])
  // Library reading rotunda: 16 sectors, 10 m lantern
  assert.deepEqual([library.sectors, library.height, library.cx, library.cz], [16, 10, -182, -27.8])
  assert.deepEqual([t1.floor, t1.wingA.start, t1.wingA.pitch], [3.5, -89.8, 4.25])
  assert.deepEqual([t2.floor, t2.base, t2.facadeA.pitch, t2.facadeB.cuts.length], [3.55, -0.2, 4.1, 2])
  assert.deepEqual([canteen.start, canteen.pitch, canteen.floor, canteen.base], [-251.07, 4.265, 2.8, 4.43])
  assert.deepEqual([gym.start, gym.pitch, gym.floor], [-15.82, 3.157, 11.5])
  assert.deepEqual([avenue.first, avenue.housePitch, avenue.floor, avenue.base], [-55.25, 24, 3.1, 3.9])
  assert.deepEqual([south.dorm5.start, south.dorm5.pitch, south.dorm5.floor], [16.1, 4.9, 3.55])
  assert.deepEqual([south.dorm4.start, south.dorm4.pitch, south.dorm4.floor], [-17.8, 4.89, 3.48])
  assert.deepEqual([south.fz.start, south.fz.pitch, south.comp.ribbonStart, south.comp.ribbonPitch], [-52.7, 4.55, 139.65, 7.3])
  assert.deepEqual([office.mainStart, office.mainPitch, office.topStart, office.topPitch], [-15.68, 3.45, -16.25, 2.3])
  assert.equal(blocks.ntdPitch, 3.6)
  assert.equal(blocks.genericPitch, 4.2)
})

test('no pow() on signed differences (WGSL/GLSL pow is undefined for negative bases)', () => {
  const src = readFileSync(new URL('./campus-glass.js', import.meta.url), 'utf8')
  assert.equal(/\.pow\s*\(|\bpow\s*\(/.test(src), false, 'squaring must use x.mul(x); pow() is banned in night-glass shaders')
  assert.ok(src.includes('const sq = (x) => x.mul(x)'), 'square helper present')
  // Signed gaussian helpers receive differences that change sign across a pane.
  assert.ok(src.includes('const neg2 = (a, b) => sq(a).add(sq(b)).negate()'))
})
