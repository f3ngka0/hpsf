import {
  Fn, If, positionWorld, normalWorldGeometry, cameraPosition, materialColor, materialRoughness,
  vec3, float, mix, atan
} from 'three/tsl'

const PI = Math.PI
const TAU = Math.PI * 2

// ───────────────────────────────────────────────────────────────────────────
// Hepu campus glass at night — whole-campus interior programme.
//
// Every rule below was measured from the decoded campus GLB (material name +
// mesh-node name + world-space panes), not guessed from the material name.
// trainingGlass() stays the reference for the training building (tb-*); this
// module owns every other glazed material on campus and deliberately leaves
// frames, recesses, shutters, backboards and interior lining alone.
//
// Integration (see snowfield.js coat()):
//   const glass = glassProfile(name)
//   if (glass) emission = mix(emission, campusGlass(m, windows, night), night)
//
// campusGlass(m, windows, night) is called ONCE per node material. It sets
// m.colorNode / m.roughnessNode itself (day = original material, night = dark
// glass) and RETURNS the night emission node, already multiplied by the
// façade-facing mask. Replaces the old generic /window|glass|win-blue/ branch.
// ───────────────────────────────────────────────────────────────────────────

const freeze = (o) => Object.freeze(o)

// Measured façade grids (world units / metres). Kept public for audits.
export const GLASS_LAYOUT = freeze({
  office: freeze({ mainStart: -15.68, mainPitch: 3.45, topStart: -16.25, topPitch: 2.3, floor: 3.55, base: 0.075 }),
  woodWindow: freeze({ start: -11.2, pitch: 3.45, floor: 3.5, base: 0.34 }),
  t1: freeze({ floor: 3.5, wingA: freeze({ start: -89.8, pitch: 4.25 }), triCuts: freeze([-57.1, -47.2, -36.45]), triCenters: freeze([-62.3, -51.9, -42.5, -30.4]), triSpans: freeze([6.8, 7.0, 7.0, 8.0]) }),
  t2: freeze({ floor: 3.55, base: -0.2, facadeA: freeze({ start: -82.6, pitch: 4.1 }), facadeB: freeze({ cuts: freeze([-58, -45]), centers: freeze([-65.7, -50.56, -38.42]), spans: freeze([7.2, 7.4, 7.4]) }), facadeC: freeze({ start: -89.5, pitch: 3.5 }), facadeD: freeze({ start: 2.0, pitch: 4.7 }), facadeE: freeze({ start: -30.25, pitch: 3.9 }) }),
  canteen: freeze({ start: -251.07, pitch: 4.265, gableStart: 42.6, gablePitch: 5.15, floor: 2.8, base: 4.43 }),
  gym: freeze({ start: -15.82, pitch: 3.157, floor: 11.5 }),
  library: freeze({ cx: -182, cz: -27.8, sectors: 16, height: 10 }),
  foyerDrum: freeze({ cx: -9.2, cz: 132.5, sectors: 24, radius: 6.2, floor: 3.75, base: 4.175, floors: 5 }),
  avenue: freeze({ first: -55.25, housePitch: 24, floor: 3.1, base: 3.9 }),
  south: freeze({ fz: freeze({ start: -52.7, pitch: 4.55, floor: 3.55, base: 0.08 }), comp: freeze({ ribbonStart: 139.65, ribbonPitch: 7.3, northStart: -42.8, northPitch: 5.58, westStart: 120.25, westPitch: 3.7, floor: 3.75, base: 4.105 }), dorm4: freeze({ start: -17.8, pitch: 4.89, floor: 3.48, base: 0.14 }), dorm5: freeze({ start: 16.1, pitch: 4.9, floor: 3.55, base: 0.075 }) }),
  blocks: freeze({ genericPitch: 4.2, genericFloor: 3.4, ntdPitch: 3.6, ntdFloor: 3.05, aptPitch: 4.0, aptFloor: 3.0, artPitch: 4.4, artFloor: 3.6, dxPitch: 4.3, dxFloor: 3.2 }),
})

// Shared TSL profiles. `density` = share of rooms switched on at windows=1.
export const GLASS_PROFILES = freeze({
  office: freeze({ scene: 'office', density: 0.30, intensity: 1.75, photo: true, nightMix: 0.94, nightRough: 0.52 }),
  'office-frosted': freeze({ scene: 'office', density: 0.36, intensity: 1.55, photo: true, nightMix: 0.96, nightRough: 0.62, frosted: 0.55 }),
  'old-wood': freeze({ scene: 'oldWood', density: 0.23, intensity: 1.9, photo: true, nightMix: 0.93, nightRough: 0.58 }),
  classroom: freeze({ scene: 'classroom', density: 0.56, intensity: 1.7, photo: true, nightMix: 0.93, nightRough: 0.54 }),
  'classroom-low': freeze({ scene: 'classroom', density: 0.36, intensity: 1.6, photo: true, nightMix: 0.93, nightRough: 0.54 }),
  stair: freeze({ scene: 'stair', density: 0.78, intensity: 1.55, photo: true, nightMix: 0.95, nightRough: 0.56 }),
  canteen: freeze({ scene: 'canteen', density: 0.72, intensity: 1.6, photo: true, nightMix: 0.92, nightRough: 0.5 }),
  gym: freeze({ scene: 'gym', density: 0.7, intensity: 1.75, photo: false, nightMix: 0.86, nightRough: 0.46 }),
  'gym-annex': freeze({ scene: 'office', density: 0.30, intensity: 1.5, photo: true, nightMix: 0.93, nightRough: 0.55, frosted: 0.25 }),
  library: freeze({ scene: 'library', density: 0.86, intensity: 1.5, photo: false, nightMix: 0.9, nightRough: 0.5 }),
  drum: freeze({ scene: 'lobby', density: 0.92, intensity: 1.55, photo: false, nightMix: 0.9, nightRough: 0.42 }),
  drape: freeze({ scene: 'drape', density: 0.9, intensity: 1.15, photo: false, nightMix: 0.55, nightRough: 0.8 }),
  dorm: freeze({ scene: 'dorm', density: 0.4, intensity: 1.7, photo: true, nightMix: 0.95, nightRough: 0.6 }),
  'office-ribbon': freeze({ scene: 'office', density: 0.36, intensity: 1.75, photo: false, nightMix: 0.9, nightRough: 0.5 }),
  pavilion: freeze({ scene: 'pavilion', density: 0.5, intensity: 1.45, photo: false, nightMix: 0.86, nightRough: 0.5 }),
  backdrop: freeze({ scene: 'backdrop', density: 0.19, intensity: 1.7, photo: true, nightMix: 0.9, nightRough: 0.58 }),
  apartment: freeze({ scene: 'apartment', density: 0.27, intensity: 1.7, photo: true, nightMix: 0.93, nightRough: 0.58 }),
  'fallback-glazing': freeze({ scene: 'classroom', density: 0.36, intensity: 1.5, photo: true, nightMix: 0.93, nightRough: 0.55 }),
  'fallback-dark': freeze({ scene: 'apartment', density: 0.25, intensity: 1.6, photo: false, nightMix: 0.9, nightRough: 0.5 }),
})

// Exact material → profile. 26 materials (25 glazing + 1 glazed-drum crown drape).
export const GLASS_MATERIALS = freeze({
  'cen-office-win-bronze': 'office',
  'cen-office-frosted': 'office-frosted',
  'cen-office-woodwin': 'old-wood',
  'cen-t2-win': 'classroom',
  'cen-t2-winbarred': 'classroom-low',
  'cen-t1-windbl': 'classroom',
  'cen-t1-wintri': 'classroom',
  'cen-t1-stairwin': 'stair',
  'wc-canteen-win': 'canteen',
  'spt-window': 'gym',
  'spt-win-green': 'gym-annex',
  'spt-gym-win-high': 'gym',
  'zl-pane': 'library',
  'eg-glass-green': 'pavilion',
  'ave-win-glass': 'backdrop',
  'ec-dark-win': 'backdrop',
  'sou-comp-foyer-glass': 'drum',
  'sou-comp-drape': 'drape',
  'sou-comp-win': 'office-ribbon',
  'sou-comp-win-barred': 'classroom-low',
  'sou-dorm-win': 'dorm',
  'ntd-win': 'dorm',
  'ne-win': 'apartment',
  'ne-glass': 'apartment',
  'dx-glass': 'apartment',
  'drm-window': 'pavilion',
})

// Glass-looking names in the GLB that must NOT receive interior lighting.
export const GLASS_EXCLUSIONS = freeze({
  'spt-bb-glass': 'basketball backboards (sports equipment)',
  'zl-lobby': 'library interior partition lining behind the rotunda glass',
  'zl-dark-hall': 'library landing shadow box (interior darkness, no glass)',
  'zl-lib-door': 'library shutters/grilles, not glazing',
  'zl-gate': 'scooter tyres / culvert shadow, not glazing',
  'zl-recess': 'stone piers, steps and recess slabs',
  'zl-lib-iron': 'library ironwork frames',
  'cen-t1-lattice': 'decorative lattice screen',
  'cen-net-mesh': 'sports netting',
  'cen-dark-recess': 'dark recesses',
  'lamp-glass': 'lamp globes (lamps branch)',
  'sou-lamp-glow': 'lamp glow discs (lamps branch)',
  'well-glass': 'well water surface token',
  'spt-dust': 'dust card, not glazing',
  'cen-iron-gate': 'iron gate leaves',
  'tb-beacon-red': 'training building handled by trainingGlass',
})

const EXCLUDE_TOKEN = /(?:lamp|lantern|globe|bulb|light|recess|shadow|frame|mullion|lattice|grille|grill|iron|alu|timber|wood|shutter|blind|curtain|backboard|well|water|tank|vehicle|car|sign|board|screen|shelf|cabinet|door|gate|roof|mesh|net|pole|post|sill|trim|rail|fence|cup|bottle|jar|counter|table|display|monitor|phone|led|louver|awning|drain|grate|pipe|duct|cable|switch|socket|wool|fiber|cleaner|washer|wiper|frosted-glass-paint|glaze-)/i
const MATCH_TOKEN = /(?:^|[-_])(?:win(?:dow)?(?:s|barred|blue|green)?(?:[-_\d]|$)|glass(?:es)?(?:[-_\d]|$)|pane(?:s|[-_\d]|$)|glazing|sash|transom|overlight)/i

// Returns the profile key for a material name, or null when it is not ours.
export function glassProfile(name) {
  if (typeof name !== 'string' || !name) return null
  if (name.startsWith('tb-')) return null // trainingGlass() reference branch stays in charge
  if (Object.prototype.hasOwnProperty.call(GLASS_MATERIALS, name)) return GLASS_MATERIALS[name]
  if (Object.prototype.hasOwnProperty.call(GLASS_EXCLUSIONS, name)) return null
  if (name === '冬窗') return null // generated winter panes use the legacy branch
  if (EXCLUDE_TOKEN.test(name)) return null
  if (!MATCH_TOKEN.test(name)) return null
  return /dark|smoked|tint|black|bronze|grey|gray/i.test(name) ? 'fallback-dark' : 'fallback-glazing'
}

// ───────────────────────────────────────────────────────────────────────────
// TSL helpers
// ───────────────────────────────────────────────────────────────────────────
const TAU_N = TAU

function row(u, y, start, pitch, H, base, zoom = 1, salt = 0) {
  const off = u.sub(start).div(pitch).add(0.5)
  const bay = off.floor()
  const across = off.fract().sub(0.5).mul(zoom)
  const rel = y.sub(base).div(H)
  return { bay, fl: rel.floor(), fy: rel.fract(), across, salt }
}

// Piecewise room groups (triple windows, hotel-style bays): thresholds on u.
function bins(u, y, cuts, centers, spans, H, base) {
  let bay = float(cuts.length)
  let across = u.sub(centers[cuts.length]).div(spans[cuts.length])
  for (let i = cuts.length - 1; i >= 0; i--) {
    const c = u.lessThan(cuts[i])
    bay = c.select(float(i), bay)
    across = c.select(u.sub(centers[i]).div(spans[i]), across)
  }
  const rel = y.sub(base).div(H)
  return { bay, fl: rel.floor(), fy: rel.fract(), across, salt: 0 }
}

const KEYS = ['bay', 'fl', 'fy', 'across', 'salt']
function combine(cond, A, B) {
  const o = {}
  for (const k of KEYS) o[k] = (k === 'salt' && typeof A[k] === 'number' && typeof B[k] === 'number') ? (cond.select(float(A[k]), float(B[k]))) : cond.select(A[k], B[k])
  // Storey height is a plain JS number shared by both alternatives of a
  // layout switch (scenes use it for slat/blind frequency).
  if (A.H !== undefined || B.H !== undefined) o.H = A.H ?? B.H
  return o
}

function roomIds(L, salt) {
  const s = L.bay.mul(7.31).add(L.fl.mul(13.77)).add(L.salt ?? 0).add(salt)
  return [s.sin().mul(43758.5453).fract(), s.mul(1.618).add(3.7).sin().mul(24634.6345).fract()]
}

// Never exponentiate signed differences: WGSL/GLSL pow is undefined for
// negative bases. Squaring is always written as x * x.
const sq = (x) => x.mul(x)
const neg2 = (a, b) => sq(a).add(sq(b)).negate()
const gauss2 = (a, b, k) => neg2(a, b).mul(k).exp()

// ───────────────────────────────────────────────────────────────────────────
// Shared interior scenes. Each returns a linear HDR colour (no lit factor).
// across ∈ [-0.5, 0.5] within a room bay, fy = fract(storey height).
// ───────────────────────────────────────────────────────────────────────────
function scClassroom(a, fy, id, id2, H) {
  const tube = a.mul(3).add(0.5).fract().sub(0.5).abs()
  const line = tube.smoothstep(0.02, 0.105).oneMinus()
  const base = fy.mul(0.30).add(0.66)
  const board = fy.smoothstep(0.15, 0.42).mul(0.22).add(0.78)
  const white = mix(vec3(0.90, 0.82, 0.66), vec3(1.0, 0.90, 0.72), id)
  const warm = mix(vec3(0.80, 0.57, 0.36), white, id.mul(0.55).add(0.45))
  const open = warm.mul(line.mul(0.58).add(0.64)).mul(base).mul(board)
  const slat = fy.mul(H.mul(72)).sin().mul(0.13).add(0.87)
  const blind = vec3(0.84, 0.70, 0.50).mul(0.62).mul(slat.mul(0.75).add(0.30)).mul(fy.mul(0.35).add(0.42))
  return mix(open, blind, id2.smoothstep(0.60, 0.72).mul(0.85))
}

function scOffice(a, fy, id, id2, H) {
  const probe = id.smoothstep(0.055, 0.125).oneMinus() // lowest ids get overhead troffers
  const troffer = a.abs().smoothstep(0.05, 0.14).oneMinus().mul(fy.smoothstep(0.60, 0.92))
  const neutral = vec3(0.96, 0.82, 0.60)
  const dx = id.sub(0.5).mul(0.7)
  const desk = gauss2(a.sub(dx), fy.sub(0.46), 13).mul(vec3(1.0, 0.62, 0.30))
  const blinds = id2.smoothstep(0.45, 0.62)
  const slat = fy.mul(H.mul(76)).sin().mul(0.12).add(0.88)
  const blindMask = blinds.mul(fy.smoothstep(0.22, 0.34))
  const amb = neutral.mul(fy.mul(0.30).add(0.56)).mul(probe.mul(0.60).add(0.32)).mul(mix(float(1), slat.mul(0.55).add(0.30), blindMask))
  return amb.add(neutral.mul(troffer).mul(probe).mul(0.62)).add(desk.mul(probe.oneMinus()).mul(0.98)).add(desk.mul(0.22).mul(probe))
}

function scDorm(a, fy, id, id2) {
  const dx = id.sub(0.5).mul(0.62)
  const pool = gauss2(a.sub(dx), fy.sub(0.50), 14)
  const lamp = mix(vec3(0.94, 0.58, 0.28), vec3(0.97, 0.78, 0.50), id2.smoothstep(0.3, 0.8))
  const amb = vec3(0.92, 0.55, 0.26).mul(fy.mul(0.22).add(0.16)).mul(0.40)
  const open = lamp.mul(pool.mul(0.98).add(0.50)).add(amb)
  const folds = a.mul(34).add(id.mul(17)).sin().mul(0.12).add(0.86)
  const drawn = vec3(0.80, 0.52, 0.30).mul(0.42).mul(folds).mul(fy.mul(0.28).add(0.68))
  let light = mix(open, drawn, id2.smoothstep(0.52, 0.66).mul(0.82))
  const cool = id2.smoothstep(0.90, 0.96)
  light = mix(light, vec3(0.62, 0.76, 0.88).mul(pool.mul(0.60).add(0.26)).mul(0.72), cool.mul(0.8))
  return light
}

function scCanteen(a, fy, id) {
  const p = a.mul(TAU_N * 2).cos().mul(0.5).add(0.5)
  const p2 = p.mul(p)
  const spots = p2.mul(p2)
  const wash = fy.mul(0.26).add(0.68)
  const warm = vec3(0.98, 0.72, 0.40)
  const hot = vec3(1.0, 0.88, 0.62)
  return warm.mul(wash).mul(0.72).add(hot.mul(spots).mul(fy.smoothstep(0.25, 0.90)).mul(0.42)).mul(id.mul(0.16).add(0.92))
}

function scGym(a, fy, id2) {
  const gx = a.mul(3).add(0.5).fract().sub(0.5)
  const spot = gauss2(gx, fy.sub(0.86), 62)
  const led = mix(vec3(0.88, 0.82, 0.68), vec3(0.78, 0.84, 0.88), id2)
  const wash = fy.mul(0.34).add(0.44)
  return led.mul(wash).mul(0.56).add(vec3(0.96, 0.87, 0.68).mul(spot).mul(1.05))
}

function scLibrary(a, fy, id, id2) {
  const warm = mix(vec3(0.96, 0.68, 0.36), vec3(1.0, 0.82, 0.52), id)
  const book = fy.sub(0.12).mul(30).sin().mul(0.10).add(0.90)
  const upper = fy.smoothstep(0.35, 0.72)
  return warm.mul(fy.mul(0.38).add(0.56)).mul(mix(book, float(1), upper)).mul(id.mul(0.22).add(0.90))
    .add(vec3(1.0, 0.86, 0.60).mul(fy.smoothstep(0.66, 0.96)).mul(id2.mul(0.25).add(0.35)).mul(a.mul(TAU_N * 2).cos().mul(0.5).add(0.5)))
}

function scLobby(a, fy, id, id2) {
  const warm = mix(vec3(0.98, 0.72, 0.40), vec3(1.0, 0.82, 0.54), id2)
  const wash = fy.mul(0.30).add(0.68)
  const chandelier = gauss2(a, fy.sub(0.90), 18)
  const uplight = fy.smoothstep(0.02, 0.25).oneMinus()
  const diag = a.mul(1.15).sub(fy.sub(0.5).mul(1.35)).abs().smoothstep(0.035, 0.11).oneMinus()
  return warm.mul(wash).mul(0.74).add(vec3(1.0, 0.86, 0.60).mul(chandelier).mul(0.55)).add(vec3(0.90, 0.55, 0.26).mul(uplight).mul(0.20))
    .mul(diag.mul(-0.20).add(1)).mul(id.mul(0.14).add(0.93))
}

function scStair(a, fy, id2) {
  const warm = vec3(0.95, 0.70, 0.40)
  const landingD = fy.sub(0.52)
  const landing = sq(landingD).mul(22).negate().exp()
  const flight = a.mul(0.9).sub(fy.sub(0.5).mul(1.5)).abs().smoothstep(0.05, 0.14).oneMinus()
  const wash = warm.mul(fy.mul(0.22).add(0.46)).mul(flight.mul(-0.22).add(1))
  return wash.add(vec3(1.0, 0.84, 0.56).mul(landing).mul(sq(a).mul(8).negate().exp()).mul(0.75)).mul(id2.mul(0.25).add(0.86))
}

function scOldWood(a, fy, id, id2) {
  const dx = id.sub(0.5).mul(0.35)
  const pool = gauss2(a.sub(dx), fy.sub(0.46), 10)
  const amber = mix(vec3(0.96, 0.58, 0.26), vec3(1.0, 0.72, 0.40), id2)
  const barA = a.abs().smoothstep(0.028, 0.062)
  const barB = fy.sub(0.56).abs().smoothstep(0.035, 0.075)
  const muntin = barA.mul(barB) // 0 on the cross bars, 1 in the lights
  return amber.mul(pool.mul(0.95).add(0.34)).mul(muntin.mul(0.32).add(0.68)).mul(id.mul(0.3).add(0.82))
}

function scPavilion(a, fy, id) {
  const lamp = gauss2(a, fy.sub(0.72), 13)
  const warm = vec3(0.98, 0.66, 0.34)
  return warm.mul(fy.mul(0.28).add(0.50)).mul(0.55).add(vec3(1.0, 0.78, 0.46).mul(lamp).mul(0.70)).mul(id.mul(0.2).add(0.86))
}

function scBackdrop(a, fy, id, id2) {
  const folds = a.mul(19).add(id.mul(23)).sin().mul(0.16).add(0.84)
  const folds2 = a.mul(7.3).add(id2.mul(11)).sin().mul(0.10).add(0.90)
  const warm = mix(vec3(0.92, 0.56, 0.27), vec3(0.98, 0.74, 0.44), id2)
  const drawn = id2.smoothstep(0.28, 0.50)
  const pool = sq(fy.sub(0.45)).mul(5).negate().exp()
  const base = warm.mul(fy.mul(0.24).add(0.48)).mul(pool.mul(0.45).add(0.58))
  return mix(base.mul(folds).mul(folds2), base.mul(0.48).mul(folds2), drawn)
}

function scApartment(a, fy, id, id2, H) {
  const dx = id.sub(0.5).mul(0.7)
  const pool = gauss2(a.sub(dx), fy.sub(0.50), 11)
  const tone = mix(vec3(0.95, 0.66, 0.36), vec3(0.90, 0.84, 0.70), id2.smoothstep(0.35, 0.8))
  const slat = fy.mul(H.mul(72)).sin().mul(0.12).add(0.88)
  const open = tone.mul(pool.mul(0.95).add(0.30)).mul(fy.mul(0.2).add(0.78))
  const covered = tone.mul(0.55).mul(slat.mul(0.6).add(0.35)).mul(fy.mul(0.3).add(0.5))
  let light = mix(open, covered, id2.smoothstep(0.50, 0.64).mul(0.8))
  light = light.add(vec3(0.42, 0.58, 0.86).mul(pool).mul(id2.smoothstep(0.86, 0.95)).mul(0.55))
  return light
}

// scene selector shared by every layout: density/intensity may be nodes.
function shade(scene, L, salt, w, density, intensity) {
  const [id, id2] = roomIds(L, salt)
  const lit = w.mul(density).sub(id).smoothstep(0, 0.055)
  const H = float(L.H ?? 3.4)
  let c
  switch (scene) {
    case 'classroom': c = scClassroom(L.across, L.fy, id, id2, H); break
    case 'office': c = scOffice(L.across, L.fy, id, id2, H); break
    case 'dorm': c = scDorm(L.across, L.fy, id, id2); break
    case 'canteen': c = scCanteen(L.across, L.fy, id); break
    case 'gym': c = scGym(L.across, L.fy, id2); break
    case 'library': c = scLibrary(L.across, L.fy, id, id2); break
    case 'lobby': c = scLobby(L.across, L.fy, id, id2); break
    case 'stair': c = scStair(L.across, L.fy, id2); break
    case 'oldWood': c = scOldWood(L.across, L.fy, id, id2); break
    case 'pavilion': c = scPavilion(L.across, L.fy, id); break
    case 'backdrop': c = scBackdrop(L.across, L.fy, id, id2); break
    case 'apartment': c = scApartment(L.across, L.fy, id, id2, H); break
    default: c = scClassroom(L.across, L.fy, id, id2, H)
  }
  return c.mul(lit).mul(intensity)
}

// Add H inside the JS layout object so shade() sees the storey height.
const withH = (L, H) => { L.H = H; return L }

const sideSalt = (xFacing, p, k = 1.3, base = 0) => xFacing.select(float(k), float(0)).add(base)

// ───────────────────────────────────────────────────────────────────────────
// Measured layouts per material
// ───────────────────────────────────────────────────────────────────────────
function t2Layout(p, u, xFacing) {
  const y = p.y, z = p.z
  const K = GLASS_LAYOUT.t2
  const A = withH(row(u, y, K.facadeA.start, K.facadeA.pitch, K.floor, K.base, 1.5), K.floor)
  const B = withH(bins(u, y, K.facadeB.cuts, K.facadeB.centers, K.facadeB.spans, K.floor, K.base + 0.4), K.floor)
  const E = withH(row(u, y, K.facadeE.start, K.facadeE.pitch, K.floor, K.base, 1.7), K.floor)
  const C = withH(row(u, y, K.facadeC.start, K.facadeC.pitch, K.floor, K.base, 1.15), K.floor)
  let Z = C
  Z = combine(z.lessThan(17.5), E, Z)
  Z = combine(z.lessThan(12), B, Z)
  Z = combine(z.lessThan(1), A, Z)
  const D = withH(row(p.z, y, K.facadeD.start, K.facadeD.pitch, K.floor, K.base, 1.9), K.floor)
  return { L: combine(xFacing, D, Z), L2: Z, L3: D, A, B, C, D, E }
}

function t1TriLayout(p, u, xFacing) {
  const y = p.y, K = GLASS_LAYOUT.t1
  const tri = withH(bins(u, y, K.triCuts, K.triCenters, K.triSpans, K.floor, 0.24), K.floor)
  const wingA = withH(row(u, y, K.wingA.start, K.wingA.pitch, K.floor, 0.24, 1.55), K.floor)
  return combine(u.lessThan(-68.5), wingA, tri)
}

function t1WindblLayout(p, u, xFacing) {
  const y = p.y, z = p.z, x = p.x, K = GLASS_LAYOUT.t1
  const wingA = withH(row(u, y, K.wingA.start, K.wingA.pitch, K.floor, 0.0, 1.55), K.floor)
  const east = withH(row(u, y, -64.5, 5.0, K.floor, 0.0, 1.35), K.floor)
  const face = combine(x.lessThan(-68.5), wingA, east)
  const gable = withH(row(z, y, 49.3, 3.0, K.floor, 0.0, 1.0), K.floor)
  return combine(xFacing, gable, face)
}

function canteenLayout(p, u, xFacing) {
  const y = p.y, K = GLASS_LAYOUT.canteen
  const mainX = withH(row(u, y, K.start, K.pitch, K.floor, K.base, 1.32), K.floor)
  const gable = withH(row(p.z, y, K.gableStart, K.gablePitch, K.floor, K.base, 1.4), K.floor)
  const main = combine(xFacing, gable, mainX)
  const wing = withH(row(u, y, -241.0, 5.5, 3.5, 0.075, 2.0), 3.5)
  const annexX = withH(row(p.z, y, 85.95, 5.0, 3.5, 0.075, 1.8), 3.5)
  const old = combine(xFacing, annexX, wing)
  return { main, old, isOld: p.z.greaterThan(60.0) }
}

// South complex: Fuzhong teaching, comprehensive building, dorm 4, dorm 5.
function southDormLayout(p, u) {
  const y = p.y, K = GLASS_LAYOUT.south
  const dorm4 = withH(row(u, y, K.dorm4.start, K.dorm4.pitch, K.dorm4.floor, K.dorm4.base, 2.1), K.dorm4.floor)
  const dorm5 = withH(row(u, y, K.dorm5.start, K.dorm5.pitch, K.dorm5.floor, K.dorm5.base, 2.2), K.dorm5.floor)
  return { dorm4, dorm5 }
}

function southCompLayout(p, u, xFacing) {
  const y = p.y, z = p.z, x = p.x, K = GLASS_LAYOUT.south, C = K.comp
  const slab = withH(row(z, y, C.ribbonStart, C.ribbonPitch, C.floor, C.base, 1.5), C.floor)
  const north = withH(row(x, y, C.northStart, C.northPitch, C.floor, C.base, 1.3), C.floor)
  const west = withH(row(z, y, C.westStart, C.westPitch, C.floor, C.base, 1.5), C.floor)
  const xWalls = combine(z.lessThan(134), west, slab)
  const comp = combine(xFacing, xWalls, north)
  const fz = withH(row(u, y, K.fz.start, K.fz.pitch, K.fz.floor, K.fz.base, 1.8), K.fz.floor)
  return { comp, fz }
}

// ───────────────────────────────────────────────────────────────────────────
// Public node builder
// ───────────────────────────────────────────────────────────────────────────
export function campusGlass(mat, windows, night) {
  const name = mat?.name ?? ''
  const key = glassProfile(name)
  if (!key) return vec3(0, 0, 0)
  const P = GLASS_PROFILES[key]
  const w = (typeof windows?.saturate === 'function' ? windows : float(windows ?? 0.7)).saturate()
  const nightAmt = (typeof night?.saturate === 'function' ? night : float(night ?? 0)).saturate()
  const nAmt = nightAmt.mul(P.nightMix)

  // Night surface state: photo-textured panes sink into dark glass; dark tinted
  // panes keep a hint of their tint. Day (night=0) returns the original exactly.
  const baseColor = mat.colorNode ?? materialColor.rgb
  const nightTint = P.photo ? vec3(0.017, 0.033, 0.060) : vec3(0.011, 0.022, 0.042)
  mat.colorNode = mix(baseColor, nightTint, nAmt)
  const roughBase = mat.roughnessNode ?? materialRoughness
  mat.roughnessNode = mix(roughBase, float(P.nightRough), nAmt)

  const p = positionWorld
  const absN = normalWorldGeometry.abs()
  const xFacing = absN.x.greaterThan(absN.z)
  const facing = absN.y.saturate().oneMinus()
  const u = xFacing.select(p.z, p.x)
  const y = p.y

  // Skip all procedural room-grid & interior math during daytime (night === 0).
  return Fn(() => {
    const out = vec3(0, 0, 0).toVar()
    If(nightAmt.greaterThan(0.005), () => {
      // Cool sky reflection, shared by every glazed profile (same family as trainingGlass).
      const eye = cameraPosition.sub(p).normalize()
      const rise = y.div(30).saturate()
      const blue = mix(vec3(0.008, 0.018, 0.036), vec3(0.030, 0.058, 0.108), rise)
      const sheen = eye.y.mul(0.5).add(0.5).saturate().mul(0.42).add(0.72)
      const reflection = blue.mul(sheen)

      let light

  const prof = (fn, salt) => fn()
  switch (key) {
    // ── Central academic building ──────────────────────────────────────────
    case 'office': { // cen-office-win-bronze: south porch + top floor, curved bay in the main grid
      const K = GLASS_LAYOUT.office
      const top = y.greaterThan(14.8)
      const a = withH(row(u, y, K.topStart, K.topPitch, K.floor, K.base, 1.04), K.floor)
      const b = withH(row(u, y, K.mainStart, K.mainPitch, K.floor, K.base, 1.33), K.floor)
      const L = combine(top, a, b)
      const dens = L.fl.lessThan(0.5).select(0.34, 0.30)
      light = shade('office', L, 3, w, dens, P.intensity)
      break
    }
    case 'office-frosted': {
      const K = GLASS_LAYOUT.office
      const L = withH(row(u, y, K.mainStart, K.mainPitch, K.floor, K.base, 1.33), K.floor)
      const dens = L.fl.lessThan(0.5).select(0.40, 0.34)
      const c = shade('office', L, 4, w, dens, P.intensity)
      light = mix(c, vec3(0.95, 0.78, 0.52).mul(0.62).mul(w.mul(0.9)), float(P.frosted))
      break
    }
    case 'old-wood': { // cen-office-woodwin: north small-pane timber windows + door transoms
      const K = GLASS_LAYOUT.woodWindow
      const L = withH(row(u, y, K.start, K.pitch, K.floor, K.base, 1.25), K.floor)
      const transom = L.fy.greaterThan(0.62).select(0.72, 1.0)
      light = shade('oldWood', L, 5, w, 0.24, P.intensity).mul(transom)
      break
    }
    // ── T2 teaching building (courtyard) ───────────────────────────────────
    case 'classroom': {
      if (name === 'cen-t2-win') {
        const { L } = t2Layout(p, u, xFacing)
        light = shade('classroom', L, p.z.div(7).floor().mul(1.9).add(31), w, 0.56, P.intensity)
      } else if (name === 'cen-t1-wintri') {
        const L = t1TriLayout(p, u, xFacing)
        light = shade('classroom', L, p.z.div(7).floor().mul(1.7).add(43), w, 0.56, P.intensity)
      } else { // cen-t1-windbl
        const L = t1WindblLayout(p, u, xFacing)
        const transom = L.fy.greaterThan(0.62).select(0.72, 1.0)
        light = shade('classroom', L, p.z.div(7).floor().mul(1.3).add(41), w, 0.55, P.intensity).mul(transom)
      }
      break
    }
    case 'classroom-low': {
      if (name === 'cen-t2-winbarred') {
        const { L } = t2Layout(p, u, xFacing)
        const dens = L.fl.lessThan(0.5).select(0.38, 0.33)
        light = shade('classroom', L, p.z.div(7).floor().mul(1.9).add(31), w, dens, P.intensity)
      } else { // sou-comp-win-barred: Fuzhong 1F, comprehensive 1F, dorm 4 lower floors
        const l = vec3(0, 0, 0).toVar()
        const fzCond = p.x.greaterThan(-62).and(p.x.lessThan(0)).and(p.z.greaterThan(96)).and(p.z.lessThan(120.5))
        const compCond = p.z.greaterThan(116).and(p.z.lessThan(172)).and(p.z.greaterThan(134).or(p.x.greaterThan(-50).and(p.x.lessThan(5))))
        If(p.z.greaterThan(172), () => {
          const { dorm4 } = southDormLayout(p, u)
          l.assign(shade('dorm', dorm4, 101, w, dorm4.fl.lessThan(2).select(0.36, 0.34), P.intensity))
        }).ElseIf(fzCond.not().and(compCond), () => {
          const { comp } = southCompLayout(p, u, xFacing)
          const compDens = comp.fl.lessThan(0).select(0.40, 0.33)
          l.assign(shade('classroom', comp, sideSalt(xFacing, p, 0.9, 97).add(p.x.lessThan(-9).select(0.4, 1.3)), w, compDens, P.intensity))
        }).Else(() => {
          const { fz } = southCompLayout(p, u, xFacing)
          l.assign(shade('classroom', fz, sideSalt(xFacing, p, 1.0, 91).add(p.z.div(8).floor().mul(1.37)), w, 0.38, P.intensity))
        })
        light = l
      }
      break
    }
    case 'stair': { // cen-t1-stairwin: two full-height stair strips
      const y = p.y
      const L = withH(bins(u, y, [-47.5], [-57.4, -37.6], [11.5, 11.5], 3.5, 0.0), 3.5)
      light = shade('stair', L, 47, w, 0.80, P.intensity)
      break
    }
    case 'dorm': { // sou-dorm-win: dorm 5 two-sided slab + dorm 4 upper floors
      if (name === 'sou-dorm-win') {
        const l = vec3(0, 0, 0).toVar()
        If(p.z.greaterThan(172), () => {
          const { dorm4 } = southDormLayout(p, u)
          l.assign(shade('dorm', dorm4, 101, w, 0.42, P.intensity))
        }).Else(() => {
          const { dorm5 } = southDormLayout(p, u)
          l.assign(shade('dorm', dorm5, 103, w, 0.42, P.intensity))
        })
        light = l
      } else { // ntd-win: seven north teacher-dorm blocks
        const K = GLASS_LAYOUT.blocks
        const L = withH(row(u, y, 0, K.ntdPitch, K.ntdFloor, 0.2, 1.45), K.ntdFloor)
        const band = p.x.add(p.z).div(23).floor()
        light = shade('dorm', L, sideSalt(xFacing, p, 1.7, 107).add(band.mul(2.31)), w, 0.38, P.intensity)
      }
      break
    }
    // ── Canteen ────────────────────────────────────────────────────────────
    case 'canteen': { // wc-canteen-win: main hall + gable/doors vs old wing, annex, substation
      const l = vec3(0, 0, 0).toVar()
      If(p.z.greaterThan(60.0), () => {
        const { old } = canteenLayout(p, u, xFacing)
        l.assign(shade('oldWood', old, sideSalt(xFacing, p, 1.1, 57), w, 0.28, 1.75))
      }).Else(() => {
        const { main } = canteenLayout(p, u, xFacing)
        const dens = main.fl.lessThan(0).select(0.78, 0.60)
        l.assign(shade('canteen', main, sideSalt(xFacing, p, 1.5, 53).add(p.z.div(9).floor().mul(1.1)), w, dens, P.intensity))
      })
      light = l
      break
    }
    // ── Sports complex ─────────────────────────────────────────────────────
    case 'gym': {
      if (name === 'spt-window') { // hall-window: 14 bays × 3 tiers + giant end walls
        const K = GLASS_LAYOUT.gym
        const zf = withH(row(u, y, K.start, K.pitch, K.floor, 0.0, 1.3), K.floor)
        const xf = withH(row(p.z, y, -13.5, 13.8, K.floor, 0.0, 1.0), K.floor)
        const L = combine(xFacing, xf, zf)
        light = shade('gym', L, sideSalt(xFacing, p, 1.2, 59).add(p.z.div(12).floor().mul(0.9)), w, 0.68, P.intensity)
      } else { // spt-gym-win-high: stage side louver-backs
        const L = withH(row(p.z, y, -33.0, 3.0, 11.5, 0.0, 1.25), 11.5)
        light = shade('gym', L, 67, w, 0.80, P.intensity)
      }
      break
    }
    case 'gym-annex': { // spt-win-green: low annex / stage / PE offices
      const zf = withH(row(u, y, -11.25, 4.0, 3.2, 0.075, 1.6), 3.2)
      const xf = withH(row(p.z, y, -30.5, 2.5, 3.2, 0.075, 1.3), 3.2)
      const L = combine(xFacing, xf, zf)
      const c = shade('office', L, sideSalt(xFacing, p, 1.1, 61), w, 0.32, P.intensity)
      light = mix(c, vec3(0.94, 0.80, 0.56).mul(0.58).mul(w.mul(0.9)), float(P.frosted))
      break
    }
    // ── Library rotunda (reading lantern) ──────────────────────────────────
    case 'library': { // zl-pane: 16-sided glazed rotunda, lower ring + clerestory ring
      const K = GLASS_LAYOUT.library
      const dx = p.x.sub(K.cx), dz = p.z.sub(K.cz)
      const sec = atan(dz, dx).add(PI).div(TAU_N).mul(K.sectors)
      const bay = sec.floor()
      const across = sec.fract().sub(0.5)
      const fy = y.div(K.height).fract()
      const fl = y.greaterThan(7.6).select(1.0, 0.0)
      const L = { bay, across, fy, fl, salt: 71 }
      const dens = fl.greaterThan(0.5).select(0.80, 0.88)
      light = shade('library', L, 71, w, dens, P.intensity)
      break
    }
    // ── East gate small glazing (gate towers / pavilions) ──────────────────
    case 'pavilion': {
      if (name === 'drm-window') { // east-dorm shelter / kiosk glazing
        const L = withH(row(u, y, 0, 4.0, 3.3, 0.2, 1.5), 3.3)
        light = shade('pavilion', L, sideSalt(xFacing, p, 1.4, 127), w, 0.54, P.intensity)
      } else { // eg-glass-green: many small six-face panes in the gate towers, checkpoint, kiosks
        const L = withH(row(u, y, 0, 3.2, 3.4, 0.2, 1.4), 3.4)
        light = shade('pavilion', L, sideSalt(xFacing, p, 1.4, 131), w, 0.42, 1.05)
      }
      break
    }
    // ── East avenue neighbours + southwest gallery neighbours ──────────────
    case 'backdrop': {
      if (name === 'ave-win-glass') {
        const K = GLASS_LAYOUT.avenue
        const l = vec3(0, 0, 0).toVar()
        If(p.z.greaterThan(88).and(y.lessThan(4.0)), () => {
          // tiny garbage-shelter connector window
          l.assign(shade('pavilion', withH(row(u, y, 0, 3.2, 3.0, 0.2, 1.2), 3.0), 77, w, 0.5, 1.0))
        }).Else(() => {
          const house = p.z.sub(K.first).add(12).div(K.housePitch).floor()
          const rel = y.sub(K.base).div(K.floor)
          const across = p.z.sub(house.mul(K.housePitch).add(K.first + 12)).div(8.0)
          const L = { bay: house, fl: rel.floor(), fy: rel.fract(), across, salt: 73 }
          l.assign(shade('backdrop', withH(L, K.floor), 73, w, 0.19, P.intensity))
        })
        light = l
      } else { // ec-dark-win: south-gallery neighbours + old-grey stair glass box; skip rooftop tank
        const l = vec3(0, 0, 0).toVar()
        If(p.x.greaterThan(134), () => {
          const oldGrey = withH(row(p.z, y, -96.2, 3.0, 3.0, 2.7, 1.3), 3.0)
          const tank = p.x.greaterThan(139.5).and(y.greaterThan(14.6))
          l.assign(shade('stair', oldGrey, 79, w, 0.55, 1.35).mul(tank.oneMinus()))
        }).Else(() => {
          const zf = withH(row(u, y, 106.5, 4.0, 3.2, 1.5, 2.0), 3.2)
          const sbwW = withH(row(p.z, y, -67.2, 3.2, 3.2, 1.5, 2.0), 3.2)
          const sbm = withH(row(u, y, 116.5, 3.8, 3.2, 1.5, 1.7), 3.2)
          const front = combine(p.x.lessThan(113), zf, sbm)
          const neighbour = combine(xFacing, sbwW, front)
          l.assign(shade('backdrop', neighbour, sideSalt(xFacing, p, 1.3, 79).add(p.x.lessThan(113).select(0.0, 1.7)), w, 0.19, P.intensity))
        })
        light = l
      }
      break
    }
    // ── Comprehensive building glass drum (five-storey lantern stair) ──────
    case 'drum': { // sou-comp-foyer-glass: 24 facets, 5 storeys
      const K = GLASS_LAYOUT.foyerDrum
      const sec = atan(p.z.sub(K.cz), p.x.sub(K.cx)).add(PI).div(TAU_N).mul(K.sectors)
      const bay = sec.floor()
      const across = sec.fract().sub(0.5)
      const rel = y.sub(K.base).div(K.floor)
      const L = { bay, fl: rel.floor(), fy: rel.fract(), across, salt: 83 }
      const dens = float(P.density)
      light = shade('lobby', withH(L, K.floor), 83, w, dens, P.intensity)
      break
    }
    case 'drape': { // sou-comp-drape: crown drape above the drum — soft even light, no stripes
      const fy = y.sub(19.8).div(2.6).saturate()
      const lit = w.smoothstep(0.08, 0.55).mul(0.9)
      const g = fy.mul(0.25).add(0.55)
      light = vec3(0.84, 0.55, 0.28).mul(g).mul(0.55).mul(lit).mul(P.intensity)
      break
    }
    // ── Comprehensive building upper ribbon windows ────────────────────────
    case 'office-ribbon': { // sou-comp-win: main slab east+west, north wing, west small wing
      const l = vec3(0, 0, 0).toVar()
      // Fuzhong teaching upper floors share this material: classroom bays.
      const fzCond = p.x.greaterThan(-62).and(p.x.lessThan(0)).and(p.z.greaterThan(96)).and(p.z.lessThan(120.5))
      If(fzCond, () => {
        const { fz } = southCompLayout(p, u, xFacing)
        l.assign(shade('classroom', fz, sideSalt(xFacing, p, 1.0, 91).add(p.z.div(8).floor().mul(1.37)), w, 0.56, 1.65))
      }).Else(() => {
        const { comp } = southCompLayout(p, u, xFacing)
        l.assign(shade('office', comp, sideSalt(xFacing, p, 1.1, 97).add(p.z.lessThan(134).and(xFacing).select(0.8, 0.0)), w, 0.36, P.intensity))
      })
      light = l
      break
    }
    // ── Apartments / art studios / Dongxu north ────────────────────────────
    case 'apartment': {
      const K = GLASS_LAYOUT.blocks
      if (name === 'dx-glass') {
        const L = withH(row(u, y, 0, K.dxPitch, K.dxFloor, 0.3, 1.35), K.dxFloor)
        const parked = y.lessThan(1.75).and(p.x.lessThan(181)).and(p.z.greaterThan(-160))
        light = shade('apartment', L, sideSalt(xFacing, p, 1.5, 113), w, 0.27, P.intensity).mul(parked.select(0.0, 1.0))
      } else {
        const l = vec3(0, 0, 0).toVar()
        const saltBase = sideSalt(xFacing, p, 1.5, 109)
        const teCond = p.x.lessThan(33).and(p.z.lessThan(-127)).and(p.z.greaterThan(-160))
        const artCond = p.x.greaterThan(31).and(p.x.lessThan(90)).and(p.z.greaterThan(-172))
        If(artCond, () => {
          const artL = withH(row(u, y, 0, K.artPitch, K.artFloor, 0.0, 1.4), K.artFloor)
          l.assign(shade('classroom', artL, saltBase.add(5.3), w, 0.30, 1.35))
        }).ElseIf(teCond, () => {
          const teL = withH(row(u, y, 0, 4.0, 3.2, 0.4, 1.4), 3.2)
          l.assign(shade('apartment', teL, saltBase.add(3.1), w, 0.30, P.intensity))
        }).Else(() => {
          const aptL = withH(row(u, y, 0, K.aptPitch, K.aptFloor, 0.3, 1.45), K.aptFloor)
          l.assign(shade('apartment', aptL, saltBase.add(0.0), w, 0.27, P.intensity))
        })
        if (name === 'ne-glass') { // art-vehicle-* parked cars: no interior light
          const car = y.lessThan(1.75).and(p.x.greaterThan(78.5)).and(p.z.greaterThan(-148)).and(p.z.lessThan(-142)).and(p.x.lessThan(90))
          l.assign(l.mul(car.select(0.0, 1.0)))
        }
        light = l
      }
      break
    }
    // ── Unseen *window* / *glass* / *pane* materials: generic room grid ─────
    default: {
      const dark = key === 'fallback-dark'
      const H = dark ? 3.4 : 3.4
      const L = withH(row(u, y, 0, 4.2, H, 0.1, 1.45), H)
      const scene = dark ? 'dorm' : 'classroom'
      light = shade(scene, L, sideSalt(xFacing, p, 1.2, 137), w, dark ? 0.26 : 0.36, P.intensity)
    }
  }

      out.assign(reflection.add(light).mul(facing))
    })
    return out
  })()
}

export default campusGlass
