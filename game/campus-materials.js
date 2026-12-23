// Campus-wide snow material semantics and reusable TSL snow/light helpers.
//
// This module is deliberately data-free at import time: classification is pure
// and works both at build time (world.js) and at runtime (snowfield coat). The
// geometry-derived light zones are plain constants so Node tests, CPU snow
// drift logic and TSL shader graphs share exactly the same falloff.

import {
  vec2, vec3, float, mix, sin, cos, abs, fract, clamp, max, smoothstep, texture,
  positionWorld
} from 'three/tsl';
import { MeshStandardNodeMaterial } from 'three/webgpu';

export const MATERIAL_KINDS = Object.freeze([
  'roof', 'pitched-roof', 'metal-roof', 'glass', 'metal', 'wall', 'wood',
  'masonry', 'stone', 'ground-paved', 'ground-grass', 'soil', 'water',
  'foliage', 'trunk', 'lamp', 'emissive', 'other'
]);

export const ROOF_KINDS = Object.freeze(new Set(['roof', 'pitched-roof', 'metal-roof']));
export const GROUND_KINDS = Object.freeze(new Set(['ground-paved', 'ground-grass', 'soil']));
export const SNOW_RECEIVING_KINDS = Object.freeze(new Set([
  ...ROOF_KINDS, ...GROUND_KINDS, 'foliage', 'trunk', 'stone', 'wood', 'masonry', 'metal'
]));

// Materials whose name alone is insufficient or misleading. They are resolved
// conservatively without mesh context, and must be checked per mesh by the
// caller. Exported so tests and integrators share one review list.
export const REVIEW_MATERIALS = Object.freeze({
  'wc-roller-white': 'shed roof sheet vs vertical roller shutter',
  'lake-rail-red': 'red bridge wall vs rails/caps/stele frame',
  'zl-pane': 'library glazing vs timber hut doors/cabinet panels',
  'zl-weathered': 'shore stone vs weathered hut roof/ceiling masonry',
  'zl-recess': 'stone recesses/thresholds vs library ceiling masonry',
  'zl-gate': 'library grilles vs scooter tyres vs culvert shadow',
  'zl-clay': 'clay bricks vs library porch tile vs clay floor',
  'zl-mint': 'timber library material guessed from exact table (may be painted envelope)',
  'ave-road-paint': 'road paint vs lamp diffuser',
  'ave-ridge': 'clay ridge/roll tiles vs fascia sign numbers',
  'sou-skyblue-trim': 'wall band/notice trim vs metal guard roof/awning',
  'sou-post-roof': 'kiosk roof vs kiosk body',
  'well-inside': 'well opening interior vs lamp diffuser',
  'well-frames': 'wood well frames vs sign frame',
  'ne-grey-roof': 'flat grey roof vs art entry steps',
  'eg-glass-green': 'building glazing vs non-building glass ground awning',
  'dx-glass': 'building glazing vs parked scooter windscreen',
  'tb-smoke': 'smoked glass assumed; could be dark painted trim',
  'drm-cap-brown': 'ridge tile / masonry cap / wood lattice / yard paint by mesh',
  'spt-light-grey': 'annex roofs / painted benches / tree-pits / wall finish by mesh',
  'bianzhou-trim': 'balustrade and trims treated as stone (could be painted metal)',
  'wc-paifang-pillar': 'pillar treated as stone by heuristic (material name lacks stone token)',
  'wc-pergola-blue': 'blue bases + planter walls treated as wall',
  'wc-pergola-green': 'green beams treated as timber (could be painted metal)',
  'sou-comp-pink': 'piers/columns/bridges treated as stone (may be pink render)',
  'dx-tar': 'tar-like dark envelope guessed flat roof; verify mesh usage',
  'tb-garage-dark': 'dark garage openings treated as non-snowable prop/void',
  'eg-booth-blue': 'notice boards + booth fascia share one material; treated as other',
  'dongpo-mirror': 'mirror/decor prop under other (not counted as building glass)',
  'wc-canteen-door': 'door leaves (painted/composite) put in non-snowable wood bucket',
  'wc-hall-blue-door': 'door leaves (painted/composite) put in non-snowable wood bucket',
  'office-door-ochre': 'door leaves (painted/composite) put in non-snowable wood bucket',
  'cen-door-skyblue': 'door leaves (painted/composite) put in non-snowable wood bucket',
  'spt-door-blue': 'door leaves (painted/composite) put in non-snowable wood bucket',
  'ntd-door-blue': 'door leaves (painted/composite) put in non-snowable wood bucket'
});

const GLASS_NAMES = new Set([
  'tb-front-reflection', 'tb-curtain-blue', 'tb-win-blue', 'tb-dark-glass', 'tb-smoke',
  'eg-glass-green', 'eg-win-frame', 'eg-nbr-red-frame', 'ave-win-glass', 'wc-canteen-win',
  'ne-glass', 'ne-win', 'cen-office-win-bronze', 'cen-office-woodwin', 'cen-office-frosted',
  'cen-t1-windbl', 'cen-t1-wintri', 'cen-t1-stairwin', 'cen-t2-win', 'cen-t2-winbarred',
  'sou-comp-win', 'sou-comp-win-barred', 'sou-comp-foyer-glass', 'sou-dorm-win',
  'spt-window', 'spt-win-green', 'spt-gym-win-high', 'spt-bb-glass', 'ec-dark-win',
  'ntd-win', 'drm-window', 'dx-glass', 'zl-pane', 'blueglass'
]);

// Materials that are (or contain) a real light organ. Never infer this from
// emissiveFactor: dozens of walls/tiles use a tiny baked emissive too.
const LAMP_GLOW_NAMES = new Set([
  'cen-lamp-globe', 'ec-lamp-globe', 'eg-lantern-red', 'lamp-glass', 'wc-lamp-glass',
  'spt-lamp-head', 'sou-lamp-glow', 'well-glass', 'tb-beacon-red'
]);
const EMISSIVE_SURFACE_NAMES = new Set([
  'cen-office-led', 'eg-soffit-light', 'eg-soffit-edge', 'spt-stage-ceil', 'spt-soffit',
  'eg-arch-fascia'
]);

const PITCHED_ROOF_NAMES = new Set([
  'wc-clay-roof', 'wc-clay-roof-rust', 'wc-paifang-roof', 'wc-paifang-ridge',
  'ec-old-tile-roof', 'ec-red-glazed-tile', 'ec-red-ridge', 't1-aged-tile',
  'off-clay-tiles', 'sou-roof-tilered', 'drm-roof-brown', 'ne-art-red-roof',
  'zl-lib-roof', 'bianzhou-roof', 'dongpo-roof', 'dongpo-ridge', 'dongpo-gable-red',
  'hefeng-roof', 'music-roof', 'tianhan-roof', 'glaze-red', 'glaze-green', 'glaze-gold',
  'ave-red-glazed-tile'
]);

const METAL_ROOF_NAMES = new Set([
  'eg-booth-roof', 'eg-nbr-awning', 'eg-nbr-blue-roof', 'spt-gym-roof', 'sou-shed-roof',
  'tb-kiosk-roof', 'ne-art-shed-blue', 'drm-shed-white', 'drm-shed-cyan', 'drm-shed-blue',
  'ntd-cycle-shelter'
]);

const FLAT_OR_GENERIC_ROOF_NAMES = new Set([
  'cen-roof-flat', 'wc-flat-roof', 'wc-roller-white', 'eg-roof-dark', 'ave-roof-dark',
  'ave-equip-roof', 'ave-equip-ridge', 'ave-ridge', 'ec-roof-dark', 'sou-roof-flat',
  'sou-post-roof', 'drm-roof-flat', 'ntd-roof-grey', 'ne-grey-roof', 'tb-roof-dark',
  'dx-tar'
]);

const STONE_EXACT = new Set([
  'lake-concrete', 'red-sculp', 'red-sculp-base', 'red-sculp-top', 'sou-boulder-fz',
  'sou-boulder-motto', 'sou-boulder-rock', 'sou-comp-peach', 'sou-comp-pink',
  'grove-granite', 'grove-pebble', 'grove-hex', 'well-ring', 'well-red', 'well-stele',
  'well-paving', 'retaining-red-cap', 'bianzhou-base', 'wc-paifang-pillar', 'ec-mon-plinth',
  'sushi-marble', 'tianhan-stele', 'ave-stone-urn', 'zl-wet-stone',
  'zl-bank-rock', 'lake-mosaic-pier', 'lake-baluster-ochre', 'dp-grass-block-stone',
  'grass-block-white', 'ground-ave-grassblock', 'ground-sou-grassblock',
  'ec-mon-west', 'ec-mon-east', 'ec-planter-rim', 'ec-planter-maroon', 'bianzhou-trim'
]);

const GROUND_EXACT = new Set([
  'blueglass', 'sport-court-green', 'sport-green', 'spt-court-surf', 'spt-floor-green',
  'spt-floor-red', 'spt-stage-paver', 'spt-track-rubber', 'spt-line-white', 'spt-old-stripes',
  'spt-white-clean', 'spt-bb-glass', 'avenue-yellow', 'cen-corr-floor', 'drm-corr-floor',
  'sou-comp-floor', 'sou-comp-step', 'sou-comp-step-dark', 'wc-pergola-floor', 'wc-red-court',
  'wc-red-apron', 'wc-road-white', 'wc-road-yellow', 'ground-woodland', 'garden-slabs',
  'garden-trail', 'east-red-brick-pavers', 'paving', 'paver', 'lake-concrete', 'lake-sidewalk-greytile',
  'lake-road-curb', 'lake-road-yellow', 'zl-red-tile', 'zl-square-tile', 'zl-lobby',
  'zl-track', 'zl-court-green', 'zl-sidewalk', 'zl-white-line', 'cen-t2-porchpink',
  'cen-court-badm-ew', 'cen-court-volley-ns', 'cen-court-pink', 'tb-step-tile',
  'tb-step-edge', 'tb-parking', 'drm-step-beige', 'grove-hex', 'ground-ave-grassblock',
  'ground-sou-grassblock', 'grass-block-white', 'dp-grass-block-stone', 'retaining-red-cap',
  'line', 'tb-worn-yellow', 'dongpo-floor-red', 'ave-joint'
]);

const METAL_EXACT = new Set([
  'ave-iron', 'ave-steel', 'ave-equip-plinth', 'ave-equip-vent', 'ave-equip-ridge',
  'cen-iron-gate', 'cen-steel-silver', 'cen-lamp-pole', 'cen-pole-yellow', 'cen-play-metal',
  'drm-iron-dark', 'drm-steel-silver', 'drm-eyebrow-grey', 'drm-recess', 'ec-lamp-cup',
  'ec-lamp-neck', 'ec-lamp-pole', 'ec-steel', 'eg-dark-metal', 'eg-steel', 'eg-gold',
  'ave-garb-baffle', 'eg-cable', 'fitness-pipe', 'lake-steel', 'lake-rail-red', 'lamp-iron',
  'mu-brushed-steel', 'ntd-ochre-rail', 'ntd-rail-metal', 'off-aged-rail', 'sou-iron-dark',
  'sou-iron-gate', 'sou-steel-silver', 'sou-comp-frame', 'sou-lamp-glow', 'spt-alloy',
  'spt-iron', 'spt-pole-white', 'spt-rail-redbrown', 'spt-steel-silver', 'tb-alu-frame',
  'tb-dark-frame', 'tb-steel', 'wc-dark-iron', 'wc-galv-iron', 'wc-paifang-iron',
  'wc-rail-red', 'wc-stainless', 'zl-galv', 'zl-lib-iron', 'zl-lib-trim',
  'spt-green-table', 'sou-post-kiosk', 'sou-post-kiosk-side', 'sou-gate-sheet',
  'eg-barrier-red', 'eg-barrier-white', 'tb-kiosk-blue', 'tb-hydrant-red', 'ntd-ac',
  'wc-transformer-green', 'cen-fireext-red', 'drm-fire-red', 'sou-fire-red'
]);

const WOOD_EXACT = new Set([
  'ave-wood-frame', 'bianzhou-door', 'cen-door-wood', 'cen-play-wood', 'drm-door-wood',
  'ec-wood-frame', 'lake-wood-brown', 'mu-bench-grey', 'mu-bench-red', 'office-door-walnut',
  'shedveh-cart-wood', 'sou-comp-door-wood', 'sou-wood-frame', 'spt-green-table',
  'spt-timber', 'wc-dark-wood-door', 'well-frames', 'willow-terrazzo', 'zl-lib-door',
  'zl-mint', 'zl-wood', 'music-table', 'spt-gym-boards-e', 'spt-gym-boards-w',
  'cen-office-lattice', 'wc-pergola-green'
]);

const OTHER_EXACT = new Set([
  'campus-blue-map', 'cen-ac-body', 'cen-ac-front', 'cen-blackboard-green', 'cen-nosmoke-sign',
  'cen-office-boards', 'cen-office-corrboard', 'cen-office-e-notice', 'cen-office-mandarin',
  'cen-office-mosaic', 'cen-office-safety', 'cen-t1-callig', 'cen-t1-eastboards',
  'cen-t1-sign', 'cen-t2-dutypodium', 'cen-t2-m1', 'cen-t2-m2', 'cen-t2-m3', 'cen-t2-m4',
  'cen-t2-sign', 'cen-pit-soil', 'culture-scroll', 'd3veh-seat', 'd3veh-tire', 'dongpo-info',
  'dongpo-plaque', 'dongpo-portrait', 'drm-ac-body', 'drm-ac-front', 'drm-board-1',
  'drm-board-2', 'drm-board-3', 'drm-cotton-0', 'drm-cotton-1', 'drm-cotton-2',
  'drm-cotton-3', 'drm-cotton-4', 'drm-d1-gate-signs', 'drm-d2-gable-posters',
  'drm-d2-gate-posters', 'drm-sign-1', 'drm-sign-2', 'drm-sign-3', 'drm-south-banner',
  'drm-staff-shed-sign', 'ec-bulletin-c1', 'ec-bulletin-p1', 'eg-blue-badge', 'eg-board-black',
  'eg-board-red-frame', 'eg-plaque-n1', 'eg-plaque-n2', 'eg-plaque-s1', 'eg-plaque-s2',
  'eg-red-notice', 'eg-sign-af1', 'eg-sign-af2', 'eg-sign-ped', 'eg-inner-p1', 'eg-inner-p2',
  'eg-inner-p3', 'eg-inner-p4', 'eg-inner-p5', 'final-dark', 'garbage-shelter?', 'hefeng-plaque',
  'hefeng-safety', 'hefeng-sixno', 'campus-edge-apron', 'campus-edge-bark-bg',
  'campus-edge-facade-res', 'campus-edge-facade-shop', 'campus-edge-facade-tower',
  'campus-edge-leaf-card', 'campus-edge-road', 'campus-edge-roof', 'campus-edge-shutters',
  'campus-edge-tile', 'campus-edge-walk', 'wc-red-star', 'wc-orange-ring', 'eg-booth-blue',
  'tb-garage-dark', 'dongpo-inner-rose', 'dongpo-mirror', 'sou-guard-psy', 'sou-shop-fascia',
  'lake-warn', 'junction-ink', 'lake-bed'
]);

const TRUNK_RE = /(?:^|[-])(?:bark|trunk|trunks|stem|stems|culm|culms|canes|sheath|rachis|scar)(?:$|[-])/;
const FOLIAGE_RE = /(?:leaf|leaves|frond|foliage|hedge|shrub|cycad|topiary|bamboo|willow|palm|flower|lotus|duckweed|pine-leaf|sago|canopy|moss|vine|reed|fern|spray-alpha|foliage-card|flora-card|edge-foliage)/;
const GRASS_RE = /(?:grass(?!block)|weedy)/;

const has = (s, token) => s === token || s.includes(token);
const tokenRe = (re) => (s) => re.test(s);

function norm(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function result(kind, reason, extra = {}) {
  const snow = snowWeightFor(kind, extra.name || '', extra.mesh || '', extra);
  return Object.freeze({
    kind, name: extra.name || '', mesh: extra.mesh || '', reason,
    buildingGlass: kind === 'glass' && extra.buildingGlass !== false,
    roof: ROOF_KINDS.has(kind), lamp: kind === 'lamp',
    snowable: snow > 0, snowWeight: snow,
    ...extra
  });
}

// Returns the "installation" kind, then trims it by context. `meshName` is
// optional: with it, shared materials (eg-glass-green, wc-roller-white, sou-post-roof,
// zl-pane, ...) resolve correctly; without it the dominant / conservative kind wins.
export function classifyMaterialInfo(rawName, rawMesh = '') {
  const name = norm(rawName);
  const mesh = norm(rawMesh);
  const base = { name, mesh };
  if (!name) return result('other', 'empty material name', base);

  // 1) Explicit background / billboard sets: never let them enter snow coating.
  if (name.startsWith('campus-edge-')) return result('other', 'background edge set (not a real snow surface)', base);
  if (name === 'final-leaf' || name === 'final-hedge') return result('foliage', 'final foliage', base);
  if (name === 'final-dark') return result('other', 'final backdrop material', base);
  if (name === 'edge-foliage-moss' || name === 'edge-foliage-sage') return result('foliage', 'edge planting', base);
  if (name === 'edge-transition-terrain') return result('soil', 'edge terrain', base);
  if (name === 'campus-blue-map') return result('other', 'campus map (not snow surface)', base);
  if (name === 'blueglass') return result('ground-paved', 'blue sports court surface, not glass', base);
  if (name === 'spt-bb-glass') return result('glass', 'basketball backboard glass (not a building window)', { ...base, buildingGlass: false });
  if (name.startsWith('cen-play-')) return result('other', 'painted play equipment (incl. brick/wood/metal colour names), not structure', base);
  if (name === 'ground-woodland') return result('ground-grass', 'woodland floor and planting cover', base);
  if (name === 'wc-dark-line') return result('wall', 'dark grid joints on hall envelope (not ground marking)', base);
  if (name === 'lake-bed') return result('other', 'submerged lake bed (never snow-coated)', base);
  if (name === 'ave-cordyline' || name === 'rhapis-fans') return result('foliage', 'cordyline / rhapis fan foliage', base);

  // 2) Context-sensitive shared materials (must precede the generic rules).
  if (name === 'wc-roller-white') {
    if (/(?:shed-roof|roof)/.test(mesh)) return result('metal-roof', 'white roller-door sheet used as shed roof', base);
    return result('metal', 'white roller shutter (vertical metal)', base);
  }
  if (name === 'sou-post-roof') {
    if (/body/.test(mesh)) return result('metal', 'kiosk body shares roof material name', base);
    return result('metal-roof', 'post kiosk roof', base);
  }
  if (name === 'sou-skyblue-trim') {
    if (/(?:roof|awning)/.test(mesh)) return result('metal-roof', 'guard roof / honor awning', base);
    return result('wall', 'skyblue wall band / notice board trim', base);
  }
  if (name === 'eg-glass-green') {
    if (/awning/.test(mesh)) return result('glass', 'glass ground awning (glass roof, not snowable)', { ...base, buildingGlass: false });
    return result('glass', 'green architectural glazing', base);
  }
  if (name === 'zl-pane') {
    if (/(?:hut-doors|lib-cabinet)/.test(mesh)) return result('wood', 'zl-pane on timber doors/cabinet', base);
    return result('glass', 'library glass pane', base);
  }
  if (name === 'dx-glass') {
    if (/parked/.test(mesh)) return result('glass', 'parked scooter windscreen', { ...base, buildingGlass: false });
    return result('glass', 'dongxu building glass', base);
  }
  if (name === 'zl-clay') {
    if (/porch-tile/.test(mesh)) return result('pitched-roof', 'library porch clay tiles', base);
    if (/floor/.test(mesh)) return result('ground-paved', 'library clay floor', base);
    return result('masonry', 'clay bricks', base);
  }
  if (name === 'zl-weathered') {
    if (/hut-roof/.test(mesh)) return result('pitched-roof', 'weathered hut roof', base);
    if (/(?:ceiling-slab|lib-details)/.test(mesh)) return result('masonry', 'weathered masonry / ceiling', base);
    return result('stone', 'weathered shore/library stone', base);
  }
  if (name === 'zl-recess') return result(/lib-ceiling/.test(mesh) ? 'masonry' : 'stone', 'recesses and thresholds', base);
  if (name === 'zl-gate') {
    if (/grilles/.test(mesh)) return result('metal', 'library grille', base);
    if (/tires/.test(mesh)) return result('other', 'scooter rubber tyres', base);
    return result('other', 'culvert shadow / non-solid grille void', base);
  }
  if (name === 'zl-lib-trim') return result('metal', 'trim, rails and openwork (shared with scooter body)', base);
  if (name === 'lake-rail-red') {
    if (/wall/.test(mesh)) return result('wall', 'red painted bridge wall', base);
    return result('metal', 'red rails / caps / stele frame', base);
  }
  if (name === 'ave-ridge') {
    if (/fascia-number|numbers/.test(mesh)) return result('other', 'fascia sign numbers', base);
    if (/roll-tiles|roof/.test(mesh)) return result('pitched-roof', 'avenue gallery clay ridge/roll tiles', base);
    return result('pitched-roof', 'clay ridge/roll tile material', base);
  }
  if (name === 'ave-road-paint') {
    if (/(?:lamp-globes|garb-light)/.test(mesh)) return result('lamp', 'shared road-paint white used as lamp diffuser', base);
    return result('ground-paved', 'white road paint / carton', base);
  }
  if (name === 'well-inside') {
    if (/lamp/.test(mesh)) return result('lamp', 'well lamp diffuser', base);
    return result('stone', 'well opening interior', base);
  }
  if (name === 'ne-grey-roof') {
    if (/steps/.test(mesh)) return result('stone', 'art entry steps share grey roof material name', base);
    return result('roof', 'northeast grey flat roof', base);
  }
  if (name === 'well-paving') return result('ground-paved', 'well court paving', base);
  if (name === 'well-grate') return result('metal', 'well grating/support', base);
  if (name === 'well-heritage') return result('stone', 'well heritage stone', base);
  if (name === 'well-slits') return result('stone', 'well openwork', base);
  if (name === 'well-intro' || name === 'well-frames') return result(name === 'well-frames' ? 'wood' : 'other', 'well signage/frame', base);
  if (name === 'well-bark') return result('trunk', 'well tree bark', base);
  if (name === 'well-leaf') return result('foliage', 'well foliage', base);
  if (name === 'drm-cap-brown') {
    if (/ridge/.test(mesh)) return result('pitched-roof', 'brown ridge tile on dormitory gable', base);
    if (/yard-lines|paving/.test(mesh)) return result('ground-paved', 'brown yard paint shares cap material', base);
    if (/lattice/.test(mesh)) return result('wood', 'brown geometric lattice (non-snowable)', base);
    return result('stone', 'brown masonry cap / ridge / trim (shared material)', base);
  }
  if (name === 'spt-light-grey') {
    if (/roof/.test(mesh)) return result('roof', 'light-grey flat annex roof', base);
    if (/bench/.test(mesh)) return result('wood', 'painted light-grey fitness bench slats', base);
    if (/tree-pits/.test(mesh)) return result('soil', 'light-grey tree-pit surround material', base);
    return result('wall', 'light-grey painted architectural finish', base);
  }
  if (name === 'dx-cement' && /royal-trunks|trunk/.test(mesh)) return result('trunk', 'royal palm trunk shares cement material', base);
  if (name === 'dx-green' && /royal-shafts|shaft/.test(mesh)) return result('trunk', 'royal palm shaft shares green frond material', base);
  if (name === 'dx-green' || name === 'dx-lime' || name === 'dx-deep') return result('foliage', 'dongxu royal-palm fronds', base);
  if (name === 'dx-bark') return result('trunk', 'dongxu broadleaf bark', base);
  if (name === 'dx-frame') return result('metal', 'dongxu metal frame', base);
  if (name === 'dx-shutter') return result('metal', 'dongxu metal shutter', base);
  if ((name === 'dx-red' || name === 'dx-dark') && /parked/.test(mesh)) return result('metal', 'parked scooter body shares paint colour', base);

  // 3) Real light organs / glowing architectural surfaces.
  if (LAMP_GLOW_NAMES.has(name)) return result('lamp', 'dedicated lamp/lantern diffuser material', base);
  if (EMISSIVE_SURFACE_NAMES.has(name)) return result('emissive', 'baked glowing soffit / LED face (not a lamp diffuser)', base);
  if (name === 'ec-lamp-neck') return result('metal', 'lantern neck/fitting, weak emissive is baked trim', base);
  if (name === 'cen-lamp-pole' || name === 'ec-lamp-pole' || name === 'ec-lamp-cup') return result('metal', 'lamp pole/cup hardware', base);

  // 4) Roofs before glass: glaze-red/glaze-green/glazed-tile are ceramic roof
  // words, not glazing. Corrugated and flat roofs also precede glazing rules.
  if (PITCHED_ROOF_NAMES.has(name)) return result('pitched-roof', 'clay/glazed pitched or ornamental roof', base);
  if (METAL_ROOF_NAMES.has(name)) return result('metal-roof', 'corrugated/shed/kiosk metal roof', base);
  if (FLAT_OR_GENERIC_ROOF_NAMES.has(name)) {
    if (name === 'wc-roller-white') return result(/roof/.test(mesh) ? 'metal-roof' : 'metal', 'roller sheet roof/vertical context', base);
    if (name === 'sou-post-roof') return result(/body/.test(mesh) ? 'metal' : 'metal-roof', 'kiosk roof/body context', base);
    return result('roof', 'flat/generic roof (dx-tar is a conservative roof guess)', base);
  }
  if (/roof/.test(name)) {
    if (/(?:tile|tiles|clay|glazed|ridge|gable|slate)/.test(name)) return result('pitched-roof', 'tile/clay roof token', base);
    if (/(?:metal|steel|iron|alum|shed|awning|kiosk|booth|roller|equip|gym)/.test(name)) return result('metal-roof', 'metal/shed roof token', base);
    return result('roof', 'generic roof token', base);
  }
  if (name === 'eg-nbr-awning' || name === 'eg-nbr-blue-roof' || name === 'eg-booth-roof') return result('metal-roof', 'metal awning/booth roof', base);

  // 5) Glass: frames first, then real glazing/reflective curtain walls.
  if (/(?:frame|frames)/.test(name) && !/glass|win(?!frame)|wood|timber|walnut/.test(name)) return result('metal', 'metal frame material', base);
  if (name === 'eg-win-frame' || name === 'eg-nbr-red-frame' || name === 'tb-dark-frame' || name === 'tb-alu-frame') return result('metal', 'window/door metal frame, not glass', base);
  if (GLASS_NAMES.has(name)) return result('glass', 'architectural glazing/reflective window material', base);
  if (/(?:^|[-])(?:glass|glazing|glazed|pane|curtain-blue|front-reflection|smoke|frosted)(?:$|[-])/.test(name)) {
    if (/glazed-tile|^-*glaze/.test(name)) return result('pitched-roof', 'glazed ceramic roof tile, not glass', base);
    return result('glass', 'glass/glazing token', base);
  }
  if (/(?:^|[-])(?:win|wins|window|windows|winblue|winbarred|woodwin|windbl|wintri|stairwin)(?:$|[-])/.test(name)) return result('glass', 'window token', base);
  if (name === 'sou-comp-drape') return result('other', 'curtain fabric (not glazing)', base);

  // 6) Ground cover, water and soil (before grass/leaf word matching).
  if (name === 'lake-water') return result('water', 'lake water', base);
  if (/soil/.test(name) || /(?:^|[-])(?:earth|terrain|sand|dust|woodland)(?:$|[-])/.test(name)) return result('soil', 'soil/sand/earth material', base);
  if (/(?:grass.?block)/.test(name) || name === 'grass-block-white' || name === 'dp-grass-block-stone') return result('ground-paved', 'grass-block pavement, not foliage', base);
  if (GRASS_RE.test(name) || /^ground-.*grass/.test(name) || /(?<!a)grass$/.test(name)) return result('ground-grass', 'lawn / track grass / garden grass', base);
  if (name === 'ground-woodland') return result('ground-grass', 'woodland floor', base);

  // 7) Vegetation: bark/trunks before leaves so bark names cannot be foliage.
  if (TRUNK_RE.test(name) || /(?:palm-shaft|palm-sheath|palm-sheath-green|palm13-(?:rachis|scar|sheath|trunk)|bamboo-stem|grove-culm|rhapis-canes|sago)/.test(name)) {
    if (/bark|trunk|stem|culm|canes|sheath|rachis|scar|shaft/.test(name)) return result('trunk', 'bark/trunk/stem', base);
  }
  if (FOLIAGE_RE.test(name)) {
    if (name === 'willow-curb' || name === 'willow-terrazzo') return result('ground-paved', 'willow-named hardscape, not foliage', base);
    return result('foliage', 'leaf/frond/hedge/shrub/flower/canopy', base);
  }
  if (/bark|trunk|stem|culm|canes|sheath|rachis|scar|shaft/.test(name) && !/frame|rail|pole/.test(name)) return result('trunk', 'bark/trunk token', base);

  // 8) Paved ground.
  if (name.startsWith('ground-')) return result('ground-paved', 'ground-* hardscape', base);
  if (GROUND_EXACT.has(name)) return result('ground-paved', 'explicit paved/court/step material', base);
  if (/(?:paving|paver|pavers|sidewalk|walkway|asphalt|road-|road$|apron|court|forecourt|plaza|trail|corr-floor|corridor-concrete)/.test(name)) {
    if (/(?:door|gate|sign|cotton|rail)/.test(name)) {
      // guarded: door/gate/sign/rail materials are not ground
    } else {
      return result('ground-paved', 'paved/court/road token', base);
    }
  }
  if (/(?:floor$|step$|step-dark$|porch-tile|porchpink|corr-floor|dining|terrazzo)/.test(name)) return result('ground-paved', 'floor/step hardscape token', base);
  if (/(?:^|[-])(?:walk|road|curb|forecourt|paving)$/.test(name)) return result('ground-paved', 'paved hardscape suffix', base);
  if (/^(?:tb-parking|lake-sidewalk|east-red-brick-pavers|garden-slabs)/.test(name)) return result('ground-paved', 'explicit hardscape', base);

  // 9) Wood before metal (so ave-wood-frame etc. stay wood).
  if (WOOD_EXACT.has(name)) return result('wood', 'timber/wooden furniture or framing', base);
  if (/door/.test(name)) return result('wood', 'door leaf/frame (painted timber, metal or composite)', base);
  if (/(?:^|[-])(?:wood|wooden|timber|walnut|bench|table|deck)(?:$|[-])/.test(name)) {
    if (/(?:car|veh|bike|cycles|cabinet|frame)/.test(name) && !/(?:wood|timber|walnut|bench|table|deck)/.test(name)) return result('metal', 'vehicle frame', base);
    return result('wood', 'wood/timber token', base);
  }

  // 10) Vehicles: body = metal, rubber/seat = other.
  if (/(?:veh-|bike-|cycles-|scooter-|dx-parking-|tb-car-)/.test(name)) {
    if (/(?:tire|tyre|seat|basket|bell)/.test(name)) return result('other', 'rubber/seat vehicle part', base);
    if (/glass/.test(name)) return result('glass', 'vehicle glazing', { ...base, buildingGlass: false });
    return result('metal', 'vehicle body/chassis', base);
  }

  // 11) Stone / masonry / walls.
  if (/(?:^|[-])(?:stone|stones|granite|marble|slate|rock|rubble|voussoir|boulder|stele|terrazzo|pebble|sandstone|limestone|basalt|stool|urn|sculpt|sculpture|sculp|mon-p?linth)(?:$|[-])/.test(name) || /granite/.test(name) || STONE_EXACT.has(name)) {
    return result('stone', 'stone/marble/granite/sculpture', base);
  }
  if (/(?:brick|plaster|stucco|masonry|adobe|mud|cladding|verttile|wall)$/.test(name) || /(?:brick|plaster|stucco|masonry|adobe)/.test(name)) {
    return result('masonry', 'brick/plaster/masonry wall', base);
  }
  if (name === 'ne-clay' || name === 'cen-pot-terra') return result('masonry', 'terracotta / clay architectural material', base);
  if (name === 'sou-cream-wall' || name === 'sou-dado-tan' || name === 'sou-lobby-shadow' || name === 'sou-comp-foyer-shadow' || name === 'zl-dark-hall' || name === 'zl-patches') return result('wall', 'wall panel / recess / baked shadow', base);

  // 12) Other signs, fabric, equipment, rubber and small props.
  if (OTHER_EXACT.has(name)) return result('other', 'sign/notice/fabric/equipment prop', base);
  if (/(?:sign|poster|board|boards|plaque|notice|banner|slogan|motto|mural|chalk|callig|scroll|portrait|info|emblem|crest|flag|bulletin|tourist|safety|values|honor-roll|stop|badge|marking|survey|dish|map|pencil|poster|stop|fire-marking)/.test(name)) {
    return result('other', 'signage/notice/banner/equipment prop', base);
  }
  if (/(?:^|[-])(?:cotton|drape|cloth|banner|flag|rubber|tire|tyre|seat|spray-alpha|cushion|lifebuoy)(?:$|[-])/.test(name)) return result('other', 'fabric/rubber/soft prop', base);
  if (/(?:carton|litter|trash|bin$|cage$|fridge)/.test(name)) return result('other', 'equipment/street prop', base);

  // 13) Metal hardware and rails before wall fallback.
  if (METAL_EXACT.has(name)) return result('metal', 'metal hardware/rail/pipe/frame', base);
  if (/(?:metal|steel|iron|galvan|galv|alloy|alumin|alu-|rail|rail-|railing|pipe|silver|copper|zinc|brass|shutter|roller|grate|grille|grilles|hoop|cable|pole|mesh|cage)/.test(name)) {
    return result('metal', 'metal hardware/rail/pipe/shutter', base);
  }
  if (/(?:^|[-])(?:gold|golden)(?:$|[-])/.test(name)) return result('metal', 'gold trim ornament', base);

  // 14) Building envelope fallback tokens.
  const WALL_PAINT_NAMES = new Set([
    'wc-canteen-yellow', 'wc-wing-orange', 'wc-pergola-blue', 'eg-nbr-pink', 'eg-yellow',
    'cen-blue-vivid', 'music-pink', 'pavilion-red', 'ave-old-warm', 'ave-garb-in',
    'sou-shop-yellow', 'ntd-balcony-in', 'ne-apt-apricot', 'ne-tower-red', 'ne-sky',
    'ne-art-mint', 'ne-warm', 'ne-te-coral', 'ne-blush'
  ]);
  if (WALL_PAINT_NAMES.has(name)) return result('wall', 'painted architectural wall/trim surface', base);
  if (/^dx-/.test(name)) return result('wall', 'dongxu painted architectural material', base);
  if (/(?:wall|facade|body|plinth|trim|sill|sills|band|stripe|dado|lintel|quoin|parapet|coping|gable|pediment|entablature|cornice|arcade|colonnade|pier|pillar|column|recess|panel)/.test(name)) {
    return result('wall', 'architectural envelope token', base);
  }
  if (/(?:tile|tiles)$/.test(name)) return result('wall', 'tile finish (not roof/ground context)', base);
  if (/(?:^|[-])(?:concrete|cement|finish|render|paint|white|cream|ivory|grey|gray)(?:$|[-])/.test(name)) {
    // A last, conservative envelope guess. Explicit unpainted concrete/cement
    // walls are still flagged by the test's review list as heuristic unless
    // they match a stronger rule above.
    return result('wall', 'generic architectural finish token', base);
  }

  return result('other', 'unclassified (review needed)', base);
}

export function classifyMaterial(name, meshName = '') {
  return classifyMaterialInfo(name, meshName).kind;
}

export function isRoofSurface(name, meshName = '') {
  return ROOF_KINDS.has(classifyMaterial(name, meshName));
}

export function isBuildingGlass(name, meshName = '') {
  return classifyMaterialInfo(name, meshName).buildingGlass === true;
}

export function isLampGlow(name, meshName = '') {
  return classifyMaterialInfo(name, meshName).lamp === true;
}

// Snow load by semantic category. Vertical walls, glazing, frames, railings,
// signs and lamps return 0. Horizontal caps/ledges get a small thin layer.
function snowWeightFor(kind, name, mesh, extra = {}) {
  const horizontalToken = /(?:cap|caps|top|tops|ledge|sill|sills|coping|plinth|table|bench|seat|awning|hex|steps?|stage|floor|roof|ridge)/;
  const horizontalMesh = horizontalToken.test(mesh);
  // A shared material name with "cap" (e.g. drm-cap-brown also used on a
  // vertical fan lattice) must not make every mesh context horizontal.
  const verticalMesh = /(?:lattice|grille|frame|shutter|balcony|door|facade|wall(?!-cap)|body|stand)/.test(mesh);
  const horizontal = horizontalMesh || (horizontalToken.test(name) && !verticalMesh);
  if (kind === 'pitched-roof') return 0.98;
  if (kind === 'metal-roof') return 0.78;
  if (kind === 'roof') return 1.0;
  if (kind === 'ground-grass') return 1.0;
  if (kind === 'ground-paved') return 0.72;
  if (kind === 'soil') return 0.9;
  if (kind === 'foliage') return 0.34;
  if (kind === 'trunk') return 0.22;
  if (kind === 'stone') return horizontal ? 0.52 : 0;
  if (kind === 'masonry' || kind === 'wall') return horizontal && kind === 'masonry' ? 0.45 : 0;
  if (kind === 'wood') return horizontal ? 0.48 : 0;
  if (kind === 'metal') return horizontal ? 0.34 : 0;
  return 0;
}

export function surfaceSnowWeight(name, meshName = '') {
  return classifyMaterialInfo(name, meshName).snowWeight;
}

// Drop-in semantic bridge for snowfield.surfaceKind's six legacy codes
// ('lake' | 'bush' | 'leaf' | 'field' | 'path' | 'ledge'). This keeps
// winter.test.js semantics (lake-concrete -> path, tb-roof-dark -> ledge,
// palm-frond-mid -> leaf, spt-track-grass -> field, hedge-dwarf-green -> bush)
// while callers that need real snowability should use classifyMaterial /
// surfaceSnowWeight instead of the catch-all 'ledge'.
export function legacySurfaceKind(nameOrKind, meshName = '') {
  const rawName = norm(nameOrKind);
  const direct = MATERIAL_KINDS.includes(rawName) && meshName === '';
  const info = direct ? { kind: rawName, name: rawName } : classifyMaterialInfo(nameOrKind, meshName);
  if (info.kind === 'water') return 'lake';
  if (info.kind === 'foliage') return /hedge|shrub|bush|croton/.test(info.name || rawName) ? 'bush' : 'leaf';
  if (info.kind === 'ground-grass' || info.kind === 'soil') return 'field';
  if (info.kind === 'ground-paved') return 'path';
  if (info.kind === 'stone' && (info.name || rawName) === 'lake-concrete') return 'path';
  return 'ledge';
}

// ---------------------------------------------------------------------------
// Building window/lamp spill for near-ground snow and airborne flakes.
// Zones are AABBs in world XZ (derived from real window meshes in the glTF),
// not point lights, so they remain stable with the geometry. Pass `{ zones }`
// or `{ lamps: [{ position, radius, weight, color }] }` to refine/extend.
// ---------------------------------------------------------------------------
export const CAMPUS_WINDOW_ZONES = Object.freeze([
  { name: 'training', center: [122.8, -121.5], half: [15, 36], yMax: 25, radius: 14, weight: 0.95, color: [1.0, 0.61, 0.30] },
  { name: 'central-office', center: [3.5, 40], half: [21, 10], yMax: 18, radius: 10, weight: 0.78, color: [1.0, 0.66, 0.36] },
  { name: 'teaching-1', center: [-58.5, 49], half: [35, 6], yMax: 17, radius: 9, weight: 0.60, color: [1.0, 0.60, 0.31] },
  { name: 'teaching-2', center: [-58, 9], half: [35, 11], yMax: 18, radius: 9, weight: 0.65, color: [1.0, 0.62, 0.33] },
  { name: 'dorm-1', center: [62.5, 50], half: [28, 4.5], yMax: 13, radius: 8, weight: 0.52, color: [1.0, 0.64, 0.35] },
  { name: 'dorm-2', center: [62.5, 24], half: [28, 4.5], yMax: 10, radius: 8, weight: 0.52, color: [1.0, 0.64, 0.35] },
  { name: 'dorm-3', center: [62, 4], half: [28, 6], yMax: 16, radius: 8, weight: 0.52, color: [1.0, 0.64, 0.35] },
  { name: 'comprehensive', center: [-24, 145], half: [22, 27], yMax: 23, radius: 11, weight: 0.70, color: [1.0, 0.62, 0.32] },
  { name: 'fuzhong-teaching', center: [-30, 108.5], half: [24, 6], yMax: 10, radius: 8, weight: 0.50, color: [1.0, 0.60, 0.31] },
  { name: 'south-dorms-courtyard', center: [36, 139], half: [55, 36], yMax: 13, radius: 9, weight: 0.34, color: [1.0, 0.61, 0.32] },
  { name: 'north-teacher-dorms', center: [-176, -75], half: [92, 39], yMax: 21, radius: 7, weight: 0.22, color: [1.0, 0.60, 0.32] },
  { name: 'northeast-apartments', center: [111, -183], half: [21, 16], yMax: 37, radius: 10, weight: 0.55, color: [1.0, 0.63, 0.34] },
  { name: 'art-building', center: [60, -155], half: [29, 14], yMax: 18, radius: 9, weight: 0.50, color: [1.0, 0.62, 0.33] },
  { name: 'canteen-west', center: [-234, 63], half: [22, 26], yMax: 10, radius: 10, weight: 0.60, color: [1.0, 0.61, 0.30] },
  { name: 'old-auditorium', center: [-233, 115], half: [16, 8], yMax: 5, radius: 8, weight: 0.40, color: [1.0, 0.58, 0.29] },
  { name: 'zhongshan-library', center: [-182, -27], half: [9.5, 6], yMax: 10, radius: 8, weight: 0.50, color: [1.0, 0.60, 0.30] },
  { name: 'sports-gym', center: [5, -14], half: [22, 13], yMax: 11, radius: 9, weight: 0.50, color: [1.0, 0.60, 0.30] },
  { name: 'south-gallery', center: [124, -61], half: [22, 10], yMax: 13, radius: 8, weight: 0.45, color: [1.0, 0.62, 0.33] },
  { name: 'east-gate', center: [145, -79], half: [10, 12], yMax: 13, radius: 8, weight: 0.50, color: [1.0, 0.60, 0.30] },
  { name: 'north-old-buildings', center: [140, -92], half: [5, 5], yMax: 17, radius: 7, weight: 0.35, color: [1.0, 0.61, 0.32] },
  { name: 'dongxu-north', center: [187, -127], half: [45, 70], yMax: 30, radius: 10, weight: 0.35, color: [1.0, 0.62, 0.33] }
]);

const DEFAULT_COLOR = Object.freeze([1.0, 0.61, 0.30]);
const asFloat = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function zoneAt(x, y, z, zone) {
  const c = zone.center || [0, 0];
  const h = zone.half || [zone.radius || 8, zone.radius || 8];
  const dx = Math.max(Math.abs(x - c[0]) - h[0], 0);
  const dz = Math.max(Math.abs(z - c[1]) - h[1], 0);
  const dist = Math.hypot(dx, dz);
  const radius = Math.max(asFloat(zone.radius, 8), 1e-4);
  const t = Math.max(0, Math.min(1, 1 - dist / radius));
  const yMax = asFloat(zone.yMax, 20);
  const fade = Math.max(asFloat(zone.heightFade, 4), 1e-4);
  const hFactor = Math.max(0, Math.min(1, 1 - Math.max(y - yMax, 0) / fade));
  const att = t * t * hFactor * asFloat(zone.weight, 1);
  return att;
}

// CPU twin of windowSpill(): returns linear RGB [r,g,b] at a world position.
export function windowSpillAt(x, y, z, opts = {}) {
  const out = [0, 0, 0];
  const zones = opts.zones === undefined ? CAMPUS_WINDOW_ZONES : opts.zones;
  for (const zone of zones) {
    const c = zone.color || DEFAULT_COLOR;
    const att = zoneAt(x, y, z, zone);
    out[0] += c[0] * att; out[1] += c[1] * att; out[2] += c[2] * att;
  }
  for (const lamp of opts.lamps || []) {
    const p = lamp.position || [0, 0, 0];
    const dist = Math.hypot(x - p[0], y - p[1], z - p[2]);
    const radius = Math.max(asFloat(lamp.radius, 4), 1e-4);
    const t = Math.max(0, Math.min(1, 1 - dist / radius));
    const att = t * t * asFloat(lamp.weight, 1);
    const c = lamp.color || DEFAULT_COLOR;
    out[0] += c[0] * att; out[1] += c[1] * att; out[2] += c[2] * att;
  }
  const level = asFloat(opts.level, 1);
  return [out[0] * level, out[1] * level, out[2] * level];
}

// TSL: vec3 warm light spilling from building windows (and optional lamps) onto
// snow/flying flakes. `samplePos` should be in the same world units as
// positionWorld. Multiply by night/windows downstream (see facadeGlow).
export function windowSpill(samplePos = positionWorld, opts = {}) {
  const pos = samplePos && samplePos.isNode ? samplePos : vec3(...(Array.isArray(samplePos) ? samplePos : [0, 0, 0]));
  const zones = opts.zones === undefined ? CAMPUS_WINDOW_ZONES : opts.zones;
  let total = vec3(0, 0, 0);
  for (const zone of zones) {
    const c = zone.center || [0, 0];
    const h = zone.half || [zone.radius || 8, zone.radius || 8];
    const q = abs(pos.xz.sub(vec2(c[0], c[1]))).sub(vec2(h[0], h[1]));
    const qMax = max(q, vec2(0, 0));
    const dist = qMax.length();
    const radius = max(float(asFloat(zone.radius, 8)), float(1e-4));
    const t = clamp(float(1).sub(dist.div(radius)), 0, 1);
    const yMax = float(asFloat(zone.yMax, 20));
    const fade = float(Math.max(asFloat(zone.heightFade, 4), 1e-4));
    const above = max(pos.y.sub(yMax), float(0));
    const hFactor = clamp(float(1).sub(above.div(fade)), 0, 1);
    const att = t.mul(t).mul(hFactor).mul(float(asFloat(zone.weight, 1)));
    const col = zone.color || DEFAULT_COLOR;
    total = total.add(vec3(col[0], col[1], col[2]).mul(att));
  }
  for (const lamp of opts.lamps || []) {
    const p = lamp.position || [0, 0, 0];
    const delta = pos.sub(vec3(p[0], p[1], p[2]));
    const dist = delta.length();
    const radius = max(float(asFloat(lamp.radius, 4)), float(1e-4));
    const t = clamp(float(1).sub(dist.div(radius)), 0, 1);
    const att = t.mul(t).mul(float(asFloat(lamp.weight, 1)));
    const col = lamp.color || DEFAULT_COLOR;
    total = total.add(vec3(col[0], col[1], col[2]).mul(att));
  }
  const level = opts.level && opts.level.isNode ? opts.level : float(asFloat(opts.level, 1));
  return total.mul(level);
}

// TSL convenience: window spill gated by scene glow state. `windows` and
// `opts.night` may be numbers or TSL nodes (`state.windows`, `state.night`).
export function facadeGlow(samplePos, windows = 1, opts = {}) {
  const w = windows && windows.isNode ? windows : float(asFloat(windows, 1));
  const night = opts.night && opts.night.isNode ? opts.night : float(asFloat(opts.night, 1));
  const strength = opts.strength && opts.strength.isNode ? opts.strength : float(asFloat(opts.strength, 1));
  return windowSpill(samplePos, opts)
    .mul(clamp(w, 0, 1.5))
    .mul(clamp(night, 0, 1))
    .mul(strength);
}

// ---------------------------------------------------------------------------
// Roof snow shading
// ---------------------------------------------------------------------------

function nodeValue(v, fallback = 0) {
  if (v && v.isNode) return v;
  return float(asFloat(v, fallback));
}

function colorNode3(color, fallback = [0.84, 0.89, 0.94]) {
  if (color && color.isNode) return color;
  if (Array.isArray(color)) return vec3(asFloat(color[0], fallback[0]), asFloat(color[1], fallback[1]), asFloat(color[2], fallback[2]));
  if (color && typeof color === 'object' && 'r' in color) return vec3(asFloat(color.r, fallback[0]), asFloat(color.g, fallback[1]), asFloat(color.b, fallback[2]));
  return vec3(fallback[0], fallback[1], fallback[2]);
}

function sampleNoise(noise, coord) {
  if (typeof noise === 'function') {
    const out = noise(coord);
    return out && out.isNode ? out : float(asFloat(out, 0));
  }
  if (noise && noise.isTexture) return texture(noise, coord).r;
  if (noise && noise.isNode) return noise;
  return null;
}

// Pure TSL node builder for roof snow. It keeps the real roof albedo visible
// through wind streaks and melt windows, adds anisotropic wind ripples along
// the fall line and a thicker eave drift, and returns the coverage masks so
// callers can also blend roughness/metalness. `noise` may be: null (procedural),
// a TSL texture node, a scalar TSL node, or a function (uvNode) => scalar node.
export function roofFinishNodes(baseColor, noise = null, state = {}, opts = {}) {
  const base = colorNode3(baseColor);
  const pos = opts.position && opts.position.isNode ? opts.position : positionWorld;
  const s0 = state || {};
  const snow = clamp(nodeValue(s0.snow, 1), 0, 1);
  const melt = clamp(nodeValue(opts.melt !== undefined ? opts.melt : s0.melt, 0.24), 0, 1);
  const night = clamp(nodeValue(s0.night, 0), 0, 1);
  const radiance = clamp(nodeValue(s0.radiance, 1), 0.2, 2.0);

  const slopeDir = opts.slopeDir || [1, 0.35];
  const len = Math.hypot(asFloat(slopeDir[0], 1), asFloat(slopeDir[1], 0.35)) || 1;
  const dx = asFloat(slopeDir[0], 1) / len;
  const dz = asFloat(slopeDir[1], 0.35) / len;
  // s runs down/up the fall line, t across it: wind streaks stretch along s.
  const s = pos.x.mul(dx).add(pos.z.mul(dz));
  const t = pos.z.mul(dx).sub(pos.x.mul(dz));

  const macroUv = vec2(s.mul(0.055), t.mul(0.14));
  const fineUv = vec2(s.mul(0.21), t.mul(0.55));
  const macroN = sampleNoise(noise, macroUv);
  const fineN = sampleNoise(noise, fineUv);

  const macroProc = sin(s.mul(0.37).add(sin(t.mul(0.21).add(1.7)).mul(2.2))).mul(0.5).add(0.5);
  const windProc = sin(t.mul(2.25).add(s.mul(0.23)).add(sin(s.mul(0.31)).mul(1.6))).mul(0.5).add(0.5);
  const fineProc = sin(t.mul(7.1).add(s.mul(1.1)).add(macroProc.mul(3.0))).mul(0.5).add(0.5);

  const macro = macroN ? mix(macroProc, clamp(macroN, 0, 1), 0.62) : macroProc;
  const windRaw = windProc.mul(0.62).add(macro.mul(0.38));
  const wind = fineN ? mix(windRaw, clamp(fineN, 0, 1), 0.42) : windRaw;
  const windS = smoothstep(0.18, 0.82, wind);
  const fine = fineN ? mix(fineProc, clamp(fineN, 0, 1), 0.55) : fineProc;

  // Eave drift: explicit eave mask > explicit eaveY/roofBase, otherwise a
  // conservative macro-drift proxy so the helper is usable without extra data.
  let eave;
  if (opts.eave !== undefined) {
    eave = clamp(nodeValue(opts.eave, 0), 0, 1);
  } else if (opts.eaveY !== undefined) {
    const ey = nodeValue(opts.eaveY, 0);
    const band = nodeValue(opts.eaveBand, 1.8);
    eave = clamp(float(1).sub(smoothstep(ey, ey.add(band), pos.y)), 0, 1);
  } else {
    eave = smoothstep(0.32, 0.78, macro);
  }

  // Coverage field: snow amount opens coverage; wind scours streaks; melt
  // reveals tile colour first in exposed streaks. Full snow stays near-white
  // with layered tone rather than flat pure white.
  const baseCover = snow.mul(mix(0.70, 1.04, windS)).sub(melt.mul(mix(0.10, 0.52, windS)));
  const eaveCover = eave.mul(snow).mul(mix(0.72, 0.99, windS)).mul(float(1).sub(melt.mul(0.22)));
  const coverage = clamp(max(baseCover, eaveCover), 0, 1);

  // Tile bleed/tint: snow carries a little of the underlying tile colour, so
  // terracotta, grey slate and dark metal roofs keep distinct cold character.
  const snowBase = colorNode3(opts.snowColor, [0.84, 0.89, 0.94]);
  const tintAmount = asFloat(opts.baseTint, 0.065);
  const snowTint = mix(snowBase, base, tintAmount);
  const windShade = mix(0.79, 1.0, windS);
  const grainShade = mix(0.93, 1.025, fine);
  const eaveShade = mix(0.95, 1.035, eave);
  const nightTint = mix(vec3(1, 1, 1), vec3(0.58, 0.68, 0.88), night);
  const radianceMul = float(1).add(radiance.sub(1).mul(0.25));
  const snowLayer = snowTint.mul(windShade).mul(grainShade).mul(eaveShade).mul(nightTint).mul(radianceMul);
  const colorNode = mix(base, snowLayer, coverage);
  const roughnessMix = coverage.mul(0.84);

  return { colorNode, coverage, roughnessMix, snowTint, wind: windS, eave, macro, fine };
}

// Attach layered roof shading to a TSL material. Preserves an existing
// colorNode (e.g. masonryFinish/weathering colour) by wrapping it; if absent,
// starts from material.color. Roughness/metalness are blended toward icy snow
// only where coverage is present (pass { roughness: false, metalness: false }
// to leave them untouched). Returns the same material.
export function roofFinish(material, noise = null, state = {}, opts = {}) {
  if (!material) return material;
  let baseColor = opts.baseColor;
  if (!baseColor) {
    if (material.colorNode) baseColor = material.colorNode;
    else {
      const c = material.color || { r: 0.5, g: 0.5, b: 0.5 };
      baseColor = vec3(asFloat(c.r, 0.5), asFloat(c.g, 0.5), asFloat(c.b, 0.5));
    }
  }
  const nodes = roofFinishNodes(baseColor, noise, state, opts);
  material.colorNode = nodes.colorNode;

  if (opts.roughness !== false) {
    const baseRough = material.roughnessNode ? material.roughnessNode : float(asFloat(material.roughness, 0.72));
    material.roughnessNode = mix(baseRough, float(asFloat(opts.snowRoughness, 0.82)), nodes.roughnessMix);
  }
  if (opts.metalness !== false) {
    const baseMetal = material.metalnessNode ? material.metalnessNode : float(asFloat(material.metalness, 0));
    material.metalnessNode = mix(baseMetal, float(0.0), nodes.coverage.mul(0.92));
  }
  material.userData = material.userData || {};
  material.userData.roofSnow = true;
  return material;
}

// A tiny self-check factory used by tests and smoke tooling: a disposable
// standard material with plain numeric colour/roughness/metalness.
export function makeRoofFinishSample(opts = {}) {
  const m = new MeshStandardNodeMaterial();
  m.color.setRGB(0.55, 0.33, 0.25);
  m.roughness = 0.78;
  m.metalness = opts.metalness !== undefined ? opts.metalness : 0.2;
  return m;
}
