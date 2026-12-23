// Verifies the campus material layer against every material entry in the
// exported campus glTF (955 entries, including shared/duplicated names), plus
// the legacy winter surface bridge and TSL helper construction.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vec3, float, positionWorld } from 'three/tsl';
import {
  MATERIAL_KINDS, ROOF_KINDS, GROUND_KINDS, SNOW_RECEIVING_KINDS, REVIEW_MATERIALS,
  CAMPUS_WINDOW_ZONES,
  classifyMaterialInfo, classifyMaterial, isRoofSurface, isBuildingGlass, isLampGlow,
  surfaceSnowWeight, legacySurfaceKind,
  roofFinishNodes, roofFinish, makeRoofFinishSample,
  windowSpill, facadeGlow, windowSpillAt
} from './campus-materials.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const gltfPath = path.resolve(here, '../.tmp/gltf.json');
const gltf = JSON.parse(fs.readFileSync(gltfPath, 'utf8'));

// Material index -> names of nodes/meshes that actually use it. This mirrors
// how world.js/finishMaterial is called (per material, with its mesh context).
function buildMeshContext() {
  const contexts = new Map();
  const add = (materialIndex, meshName) => {
    if (materialIndex == null) return;
    if (!contexts.has(materialIndex)) contexts.set(materialIndex, []);
    const list = contexts.get(materialIndex);
    const name = meshName || '';
    if (!list.includes(name)) list.push(name);
  };
  for (const node of gltf.nodes || []) {
    if (node.mesh == null) continue;
    const mesh = gltf.meshes?.[node.mesh];
    if (!mesh) continue;
    const label = node.name || mesh.name || `mesh-${node.mesh}`;
    for (const prim of mesh.primitives || []) add(prim.material, label);
  }
  return contexts;
}

function scanAllMaterials() {
  const contexts = buildMeshContext();
  const kindCounts = Object.fromEntries(MATERIAL_KINDS.map((k) => [k, 0]));
  const unclassified = [];
  const contextFlips = [];
  const kindExamples = Object.fromEntries(MATERIAL_KINDS.map((k) => [k, []]));
  const names = new Set();
  let entries = 0;

  gltf.materials.forEach((material, index) => {
    entries++;
    const name = material.name || '';
    names.add(name);
    const meshes = contexts.get(index) || [];
    const noCtx = classifyMaterialInfo(name);
    const perMesh = meshes.map((mesh) => ({ mesh, info: classifyMaterialInfo(name, mesh) }));

    // Resolve one kind per material entry by majority of its actual mesh uses;
    // ties are resolved deterministically by first glTF use.
    let resolved = noCtx;
    if (perMesh.length) {
      const tally = new Map();
      for (const { info } of perMesh) {
        if (!tally.has(info.kind)) tally.set(info.kind, { n: 0, info });
        tally.get(info.kind).n++;
      }
      let best = null;
      for (const entry of tally.values()) if (!best || entry.n > best.n) best = entry;
      resolved = best.info;
    }

    assert.ok(MATERIAL_KINDS.includes(resolved.kind), `unknown kind ${resolved.kind} for ${name}`);
    assert.equal(typeof resolved.reason, 'string');
    const values = [resolved.kind, resolved.snowWeight, resolved.reason];
    assert.ok(values.every((v) => v !== undefined), `incomplete info for ${name}`);
    assert.ok(Number.isFinite(resolved.snowWeight) && resolved.snowWeight >= 0 && resolved.snowWeight <= 1,
      `bad snowWeight for ${name}: ${resolved.snowWeight}`);

    kindCounts[resolved.kind]++;
    if (kindExamples[resolved.kind].length < 8) kindExamples[resolved.kind].push(name);
    if (/unclassified \(review needed\)/.test(resolved.reason)) unclassified.push(name);

    const meshKinds = [...new Set(perMesh.map((x) => x.info.kind))];
    if (meshKinds.length > 1 || (meshKinds.length === 1 && meshKinds[0] !== noCtx.kind)) {
      contextFlips.push(`${name}:${noCtx.kind}→${meshKinds.join('/')}`);
    }
    // Every per-mesh answer must also be a valid kind.
    for (const { mesh, info } of perMesh) {
      assert.ok(MATERIAL_KINDS.includes(info.kind), `unknown context kind ${info.kind} for ${name} on ${mesh}`);
    }
  });
  return { entries, names, kindCounts, unclassified, contextFlips, kindExamples, contexts };
}

test('全量扫描 .tmp/gltf.json：955 个材质全部有语义分类，报告统计/未分类/争议名单', () => {
  const scan = scanAllMaterials();
  const { entries, names, kindCounts, unclassified, contextFlips, kindExamples } = scan;

  assert.equal(entries, 955, 'expected the full 955-entry material table from campus glTF');
  assert.equal(gltf.materials.length, entries);
  assert.ok(names.size > 400, 'material names should be deduplicated only for reporting');

  // No glTF material may fall through to the unknown-material fallback.
  assert.deepEqual(unclassified, [], `unclassified glTF materials: ${unclassified.join(', ')}`);

  // Every declared review material must actually exist in this glTF.
  const disputed = Object.keys(REVIEW_MATERIALS).filter((name) => names.has(name));
  const missingReview = Object.keys(REVIEW_MATERIALS).filter((name) => !names.has(name));
  assert.deepEqual(missingReview, [], `REVIEW_MATERIALS contains names absent from glTF: ${missingReview.join(', ')}`);
  assert.ok(disputed.length >= 25, 'review list should cover the shared/ambiguous materials');

  const stats = Object.fromEntries(MATERIAL_KINDS.map((k) => [k, kindCounts[k]]));
  const sum = Object.values(stats).reduce((a, b) => a + b, 0);
  assert.equal(sum, entries, 'kind counts must sum to all material entries');
  assert.deepEqual([...SNOW_RECEIVING_KINDS].every((k) => MATERIAL_KINDS.includes(k)), true);

  console.log(`[snow-scan] entries=${entries} uniqueNames=${names.size} unclassified=${unclassified.length} [${unclassified.join(', ')}]`);
  console.log(`[snow-scan] kindCounts=${JSON.stringify(stats)}`);
  console.log('[snow-scan] examples=' + JSON.stringify(kindExamples));
  console.log(`[snow-scan] disputed(${disputed.length})=` + disputed.map((n) => `${n}:${classifyMaterialInfo(n).kind}`).join(', '));
  console.log(`[snow-scan] contextSensitive(${contextFlips.length})=` + contextFlips.join(', '));
});

test('高风险错类回归：屋顶瓦不被当玻璃，墙/金属/门/设备/东序共享材质语义正确', () => {
  const has = new Set(gltf.materials.map((m) => m.name));
  const expected = {
    // glazed ceramic roof tiles / glazes must be pitched roofs
    'ec-red-glazed-tile': 'pitched-roof', 'ave-red-glazed-tile': 'pitched-roof',
    'glaze-red': 'pitched-roof', 'glaze-green': 'pitched-roof', 'glaze-gold': 'pitched-roof',
    'wc-clay-roof': 'pitched-roof', 'wc-clay-roof-rust': 'pitched-roof', 'wc-paifang-roof': 'pitched-roof',
    'dongpo-roof': 'pitched-roof', 'hefeng-roof': 'pitched-roof', 'music-roof': 'pitched-roof',
    'tianhan-roof': 'pitched-roof', 'zl-lib-roof': 'pitched-roof', 'sou-roof-tilered': 'pitched-roof',
    'ne-art-red-roof': 'pitched-roof', 'drm-roof-brown': 'pitched-roof',
    // flat / corrugated roofs and awnings
    'tb-roof-dark': 'roof', 'ne-grey-roof': 'roof', 'wc-flat-roof': 'roof', 'ec-roof-dark': 'roof',
    'sou-roof-flat': 'roof', 'ave-roof-dark': 'roof', 'dx-tar': 'roof',
    'sou-shed-roof': 'metal-roof', 'sou-post-roof': 'metal-roof', 'eg-booth-roof': 'metal-roof',
    'drm-shed-white': 'metal-roof', 'ntd-cycle-shelter': 'metal-roof',
    // real glazing and non-building glass / court glass-named materials
    'tb-win-blue': 'glass', 'eg-glass-green': 'glass', 'spt-bb-glass': 'glass',
    'blueglass': 'ground-paved', 'wc-canteen-win': 'glass', 'zl-pane': 'glass',
    // painted walls and vehicle/equipment paint colours are not snow ground
    'wc-canteen-yellow': 'wall', 'wc-wing-orange': 'wall', 'eg-yellow': 'wall',
    'pavilion-red': 'wall', 'music-pink': 'wall', 'ave-garb-in': 'wall', 'ave-old-warm': 'wall',
    'wc-hall-white': 'wall', 'tb-concrete': 'wall', 'ntd-wall-grey': 'wall', 'dx-pink': 'wall',
    'dx-red': 'wall', 'dx-cement': 'wall',
    // metal hardware / kiosks / barriers / fire equipment / AC / shutters
    'sou-post-kiosk': 'metal', 'sou-post-kiosk-side': 'metal', 'tb-kiosk-blue': 'metal',
    'ntd-ac': 'metal', 'sou-gate-sheet': 'metal', 'wc-transformer-green': 'metal',
    'cen-fireext-red': 'metal', 'tb-hydrant-red': 'metal', 'eg-barrier-red': 'metal',
    'dx-frame': 'metal', 'dx-shutter': 'metal', 'ave-garb-baffle': 'metal',
    // ground markings / stepped floors / grass-block and woodland semantics
    'line': 'ground-paved', 'tb-worn-yellow': 'ground-paved', 'dongpo-floor-red': 'ground-paved',
    'ave-joint': 'ground-paved', 'lake-concrete': 'ground-paved', 'ground-corridor-concrete': 'ground-paved',
    'ground-woodland': 'ground-grass', 'spt-track-grass': 'ground-grass', 'lake-water': 'water',
    'palm-frond-mid': 'foliage', 'hedge-dwarf-green': 'foliage',
    // doors/wood, play equipment, lake bed, review defaults
    'ec-wood-frame': 'wood', 'ave-wood-frame': 'wood', 'sou-wood-frame': 'wood',
    'spt-gym-boards-e': 'wood', 'office-door-ochre': 'wood', 'cen-door-skyblue': 'wood',
    'cen-play-white': 'other', 'cen-play-brick': 'other', 'cen-play-metal': 'other',
    'lake-bed': 'other', 'spt-light-grey': 'wall', 'drm-cap-brown': 'stone',
    // Dongxu shared palm/building/scooter materials
    'dx-green': 'foliage', 'dx-deep': 'foliage', 'dx-lime': 'foliage', 'dx-bark': 'trunk',
    // context-resolved defaults for shared materials
    'zl-weathered': 'stone', 'zl-clay': 'masonry', 'zl-gate': 'other', 'zl-lib-trim': 'metal',
    'well-inside': 'stone', 'sou-skyblue-trim': 'wall', 'lake-rail-red': 'metal',
    'ave-road-paint': 'ground-paved', 'ave-ridge': 'pitched-roof', 'wc-roller-white': 'metal',
    'eg-booth-blue': 'other', 'rhapis-fans': 'foliage', 'ave-cordyline': 'foliage',
    // non-snowable signage keeps the explicit other bucket
    'ave-garb-sign': 'other', 'eg-sign-af1': 'other', 'tb-sign-blue': 'other'
  };
  for (const [name, kind] of Object.entries(expected)) {
    assert.ok(has.has(name), `test expectation references missing glTF material: ${name}`);
    assert.equal(classifyMaterial(name), kind, `${name} should be ${kind}`);
  }
  // Explicitly verify the glazed-tile set contains no glass entries.
  for (const name of ['ec-red-glazed-tile', 'ave-red-glazed-tile', 'glaze-red', 'glaze-green', 'glaze-gold']) {
    assert.equal(isRoofSurface(name), true, `${name} must be a roof surface`);
    assert.equal(isBuildingGlass(name), false, `${name} must not be building glass`);
  }
  // Inputs are normalized and unknown inputs fail closed to other(0).
  assert.equal(classifyMaterial('  TB-Win-Blue  '), 'glass');
  const unknown = classifyMaterialInfo('zz-made-up-object-xyz');
  assert.equal(unknown.kind, 'other');
  assert.equal(unknown.snowWeight, 0);
  assert.match(unknown.reason, /unclassified/);
  assert.equal(classifyMaterialInfo('').kind, 'other');
});

test('共享材质按 mesh 上下文解析（glazing/roof/ground/wood/trunk/DX）', () => {
  const cases = [
    ['wc-roller-white', 'shed-roof-mesh', 'metal-roof', true],
    ['wc-roller-white', 'roller-shutter-mesh', 'metal', false],
    ['sou-post-roof', 'post-kiosk-body-mesh', 'metal', false],
    ['sou-post-roof', 'post-kiosk-roof-mesh', 'metal-roof', true],
    ['sou-skyblue-trim', 'guard-roof-trim-mesh', 'metal-roof', true],
    ['sou-skyblue-trim', 'guard-wall-band-mesh', 'wall', false],
    ['eg-glass-green', 'glass-ground-awning-mesh', 'glass', false],
    ['eg-glass-green', 'eg-main-glass-mesh', 'glass', false],
    ['zl-pane', 'hut-doors-mesh', 'wood', false],
    ['zl-pane', 'lib-cabinet-pane-mesh', 'wood', false],
    ['zl-pane', 'lib-glass-pane-mesh', 'glass', false],
    ['dx-glass', 'dx-parked-01-dx-glass-mesh', 'glass', false],
    ['dx-glass', 'dongxu-dx-glass-mesh', 'glass', false],
    ['zl-clay', 'lib-porch-tile-mesh', 'pitched-roof', true],
    ['zl-clay', 'lib-floor-mesh', 'ground-paved', true],
    ['zl-clay', 'lib-bricks-mesh', 'masonry', false],
    ['zl-weathered', 'hut-roof-mesh', 'pitched-roof', true],
    ['zl-weathered', 'lib-ceiling-slab-mesh', 'masonry', false],
    ['zl-weathered', 'shore-coping-mesh', 'stone', true],
    ['zl-recess', 'lib-ceiling-mesh', 'masonry', false],
    ['zl-recess', 'shore-piers-mesh', 'stone', false],
    ['zl-gate', 'lib-grilles-mesh', 'metal', false],
    ['zl-gate', 'scooter-tires-mesh', 'other', false],
    ['zl-gate', 'culvert-shadow-mesh', 'other', false],
    ['lake-rail-red', 'bridge-wall-mesh', 'wall', false],
    ['lake-rail-red', 'lake-rails-mesh', 'metal', false],
    ['ave-road-paint', 'lamp-globes-mesh', 'lamp', false],
    ['ave-road-paint', 'garden-path-mesh', 'ground-paved', true],
    ['ave-ridge', 'fascia-number-mesh', 'other', false],
    ['ave-ridge', 'gallery-roll-tiles-mesh', 'pitched-roof', true],
    ['well-inside', 'well-lamp-mesh', 'lamp', false],
    ['well-inside', 'well-interior-mesh', 'stone', false],
    ['ne-grey-roof', 'art-entry-steps-mesh', 'stone', true],
    ['ne-grey-roof', 'art-flat-roof-mesh', 'roof', true],
    ['drm-cap-brown', 'd1-ridge-mesh', 'pitched-roof', true],
    ['drm-cap-brown', 'd3-yard-lines-mesh', 'ground-paved', true],
    ['drm-cap-brown', 'd2-bwall-cap-mesh', 'stone', true],
    ['drm-cap-brown', 'd2-bwall-fan-lattice-mesh', 'wood', false],
    ['spt-light-grey', 'annex-w-roof-mesh', 'roof', true],
    ['spt-light-grey', 'fitness-sw-benches-mesh', 'wood', true],
    ['spt-light-grey', 'courts-north-tree-pits-mesh', 'soil', true],
    ['spt-light-grey', 'association-lightGrey-mesh', 'wall', false],
    ['dx-cement', 'dx-royal-trunks-mesh', 'trunk', true],
    ['dx-cement', 'dongxu-dx-cement-mesh', 'wall', false],
    ['dx-green', 'dx-royal-fronds-mid-mesh', 'foliage', true],
    ['dx-green', 'dx-royal-shafts-mesh', 'trunk', true],
    ['dx-red', 'dx-parked-01-dx-red-mesh', 'metal', false],
    ['dx-red', 'dongxu-dx-red-mesh', 'wall', false]
  ];
  for (const [name, mesh, kind, snowable] of cases) {
    const info = classifyMaterialInfo(name, mesh);
    assert.equal(info.kind, kind, `${name} @ ${mesh}`);
    assert.equal(info.snowable, snowable, `${name} @ ${mesh} snowable`);
  }
});

test('建筑玻璃/屋顶/灯罩语义与积雪权值：墙窗金属不挂雪，水平帽檐薄雪', () => {
  // Building glazing predicates
  assert.equal(isBuildingGlass('tb-win-blue'), true);
  assert.equal(isBuildingGlass('wc-canteen-win'), true);
  assert.equal(isBuildingGlass('ne-glass'), true);
  assert.equal(isBuildingGlass('blueglass'), false, 'blue sports court is not glass');
  assert.equal(isBuildingGlass('spt-bb-glass'), false, 'backboard glass is not building glazing');
  assert.equal(isBuildingGlass('eg-glass-green'), true);
  assert.equal(isBuildingGlass('eg-glass-green', 'glass-ground-awning-mesh'), false);
  assert.equal(isBuildingGlass('dx-glass'), true);
  assert.equal(isBuildingGlass('dx-glass', 'dx-parked-01-dx-glass-mesh'), false);
  assert.equal(isBuildingGlass('zl-pane'), true);
  assert.equal(isBuildingGlass('zl-pane', 'hut-doors-mesh'), false);

  // Roof predicate
  assert.equal(isRoofSurface('wc-clay-roof'), true);
  assert.equal(isRoofSurface('ec-red-glazed-tile'), true);
  assert.equal(isRoofSurface('tb-roof-dark'), true);
  assert.equal(isRoofSurface('eg-nbr-blue-roof'), true);
  assert.equal(isRoofSurface('sou-shed-roof'), true);
  assert.equal(isRoofSurface('wc-canteen-yellow'), false);
  assert.equal(isRoofSurface('tb-win-blue'), false);
  assert.equal(isRoofSurface('eg-steel'), false);

  // Dedicated light organs vs frames/poles/baked emissive faces
  assert.equal(isLampGlow('cen-lamp-globe'), true);
  assert.equal(isLampGlow('eg-lantern-red'), true);
  assert.equal(isLampGlow('wc-lamp-glass'), true);
  assert.equal(isLampGlow('well-glass'), true);
  assert.equal(isLampGlow('tb-beacon-red'), true);
  assert.equal(isLampGlow('ave-road-paint'), false);
  assert.equal(isLampGlow('ave-road-paint', 'gallery-lamp-globes-mesh'), true);
  assert.equal(isLampGlow('well-inside'), false);
  assert.equal(isLampGlow('well-inside', 'well-lamp-mesh'), true);
  assert.equal(isLampGlow('ec-lamp-neck'), false);
  assert.equal(isLampGlow('spt-lamp-pole'), false);
  assert.equal(isLampGlow('eg-soffit-light'), false, 'baked soffit is emissive, not a diffuser');
  assert.equal(classifyMaterial('eg-soffit-light'), 'emissive');

  // Full snow roofs, partial ground, light vegetation sampling
  assert.ok(Math.abs(surfaceSnowWeight('wc-clay-roof') - 0.98) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('sou-shed-roof') - 0.78) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('tb-roof-dark') - 1.0) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('spt-track-grass') - 1.0) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('ground-corridor-concrete') - 0.72) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('soil-tb-bed') - 0.9) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('palm-frond-mid') - 0.34) < 1e-9);
  assert.ok(Math.abs(surfaceSnowWeight('spt-tree-bark') - 0.22) < 1e-9);

  // Vertical envelope / glazing / frames / props never get a coat
  for (const [name, mesh] of [
    ['wc-canteen-yellow', ''], ['concrete', ''], ['tb-concrete', ''], ['ntd-wall-grey', ''], ['wc-hall-white', ''],
    ['tb-win-blue', ''], ['eg-glass-green', 'glass-ground-awning-mesh'], ['spt-bb-glass', ''], ['zl-pane', 'lib-glass-pane-mesh'],
    ['eg-steel', ''], ['tb-alu-frame', ''], ['ntd-ac', ''], ['sou-gate-sheet', ''], ['dx-frame', ''], ['dx-shutter', ''],
    ['sou-post-kiosk', 'post-kiosk-stand-mesh'], ['eg-lantern-red', ''], ['eg-soffit-light', ''], ['ave-garb-sign', ''],
    ['lake-bed', ''], ['lake-water', ''], ['cen-play-white', ''], ['drm-cap-brown', 'd2-bwall-fan-lattice-mesh'],
    ['wc-canteen-door', ''], ['zl-weathered', ''], ['zl-recess', ''], ['ave-stone-urn', '']
  ]) {
    assert.equal(surfaceSnowWeight(name, mesh), 0, `vertical/non-snowable ${name} @ ${mesh}`);
    assert.equal(classifyMaterialInfo(name, mesh).snowable, false);
  }

  // Horizontal caps/ledges/tables/benches accept a thin layer, even when the
  // parent material kind (stone/wood/metal/masonry) is normally vertical.
  const horizontalCases = [
    ['eg-marble-trim', 'eg-marble-cap-mesh', 0.52],
    ['eg-steel', 'kiosk-ledge-mesh', 0.34],
    ['mu-bench-grey', '', 0.48],
    ['music-table', '', 0.48],
    ['sou-old-plaster', 'masonry-wall-cap-mesh', 0.45],
    ['drm-cap-brown', 'd2-bwall-cap-mesh', 0.52]
  ];
  for (const [name, mesh, weight] of horizontalCases) {
    assert.ok(Math.abs(surfaceSnowWeight(name, mesh) - weight) < 1e-9,
      `${name} @ ${mesh} seed weight should be ${weight}, got ${surfaceSnowWeight(name, mesh)}`);
  }
  // Wall cap is still a wall, never a snow ledge by itself.
  assert.equal(surfaceSnowWeight('wc-hall-white', 'wall-cap-mesh'), 0);
  assert.equal(surfaceSnowWeight('zl-weathered', 'shore-coping-mesh'), 0.52);
  assert.equal(surfaceSnowWeight('wc-roller-white', 'shed-roof-mesh'), 0.78);
  assert.equal(surfaceSnowWeight('wc-roller-white', 'roller-shutter-mesh'), 0);
});

test('legacySurfaceKind 兼容旧 surfaceKind 六语义与 winter 测试预期', () => {
  const legacy = {
    'lake-water': 'lake', 'lake-concrete': 'path', 'spt-track-grass': 'field',
    'hedge-dwarf-green': 'bush', 'tb-roof-dark': 'ledge', 'palm-frond-mid': 'leaf',
    'palm-frond-light': 'leaf', 'palm-sheath-green': 'ledge', 'spt-tree-bark': 'ledge',
    'ground-corridor-concrete': 'path'
  };
  for (const [name, expected] of Object.entries(legacy)) {
    assert.equal(legacySurfaceKind(name), expected, `${name} legacy mapping`);
  }
  // The new layer exposes the real semantic kinds that the legacy six-code
  // vocabulary collapses into 'ledge' (roofs, glass, walls, metal, lamps...).
  assert.equal(classifyMaterial('tb-roof-dark'), 'roof');
  assert.equal(classifyMaterial('tb-win-blue'), 'glass');
  assert.equal(classifyMaterial('spt-track-grass'), 'ground-grass');
  assert.equal(classifyMaterial('hedge-dwarf-green'), 'foliage');
  assert.equal(classifyMaterial('palm-frond-mid'), 'foliage');
  assert.equal(classifyMaterial('lake-concrete'), 'ground-paved');
  // Direct new-kind inputs support callers that already resolved kind.
  assert.equal(legacySurfaceKind('water'), 'lake');
  assert.equal(legacySurfaceKind('ground-grass'), 'field');
  assert.equal(legacySurfaceKind('ground-paved'), 'path');
  assert.equal(legacySurfaceKind('foliage'), 'leaf');
  assert.equal(legacySurfaceKind('roof'), 'ledge');
  assert.equal(legacySurfaceKind('glass'), 'ledge');
});

test('窗户/灯溅射 CPU twin：训练楼暖光定位、远处归零、可注入区带与点灯', () => {
  assert.ok(CAMPUS_WINDOW_ZONES.length >= 20);
  for (const zone of CAMPUS_WINDOW_ZONES) {
    assert.ok(Number.isFinite(zone.center[0]) && Number.isFinite(zone.center[1]));
    assert.ok(Number.isFinite(zone.half[0]) && zone.half[0] > 0);
    assert.ok(Number.isFinite(zone.half[1]) && zone.half[1] > 0);
    assert.ok(zone.radius > 0 && zone.yMax > 0 && zone.weight > 0);
  }
  assert.equal(CAMPUS_WINDOW_ZONES.some((z) => z.name === 'training'), true);

  // Inside the training building ground zone (122.8, -121.5, half 15/36):
  // deterministic AABB falloff gives 0.95 * warm [1, .61, .30].
  const warm = windowSpillAt(122.8, 0.2, -90);
  assert.ok(Math.abs(warm[0] - 0.95) < 1e-9);
  assert.ok(Math.abs(warm[1] - 0.95 * 0.61) < 1e-9);
  assert.ok(Math.abs(warm[2] - 0.95 * 0.30) < 1e-9);
  assert.ok(warm[0] > warm[1] && warm[1] > warm[2], 'spill must stay warm');
  // Level scales linearly.
  const halfLevel = windowSpillAt(122.8, 0.2, -90, { level: 0.5 });
  assert.ok(Math.abs(halfLevel[0] - warm[0] * 0.5) < 1e-9);
  // Far away from campus: zero.
  assert.deepEqual(windowSpillAt(5000, 0, 5000), [0, 0, 0]);
  // High above the zone: height fade kills it.
  assert.deepEqual(windowSpillAt(122.8, 80, -90, { zones: CAMPUS_WINDOW_ZONES }), [0, 0, 0]);

  // Exact synthetic zone + lamp twin (same formula as TSL windowSpill).
  const opts = {
    zones: [{ center: [0, 0], half: [10, 10], yMax: 5, heightFade: 4, radius: 10, weight: 1, color: [1, 0.5, 0.25] }],
    lamps: [{ position: [0, 0, 0], radius: 4, weight: 0.5, color: [0, 1, 0] }]
  };
  const close = (a, b) => Math.abs(a - b) < 1e-9;
  const atCenter = windowSpillAt(0, 0, 0, opts);
  assert.ok(close(atCenter[0], 1) && close(atCenter[1], 1) && close(atCenter[2], 0.25), `center=${atCenter}`);
  const atEdge = windowSpillAt(15, 0, 0, opts);
  // x outside half-extent by 5m -> t=(1-5/10)=.5 -> t^2=.25; lamp is out of range.
  assert.ok(close(atEdge[0], 0.25) && close(atEdge[1], 0.125) && close(atEdge[2], 0.0625), `edge=${atEdge}`);
  assert.deepEqual(windowSpillAt(0, 9, 0, opts), [0, 0, 0]);
});

test('TSL 辅助：roofFinishNodes / roofFinish / windowSpill / facadeGlow 构建不抛错且保留底材质', () => {
  // Pure builder accepts null/procedural/function noise, vectors/arrays/Color.
  const baseArr = [0.55, 0.33, 0.25];
  const nodes = roofFinishNodes(baseArr, null, { snow: 1, melt: 0.3, night: 0.4, radiance: 1.2 }, { eave: 0.35, baseTint: 0.07 });
  assert.ok(nodes.colorNode && nodes.coverage && nodes.roughnessMix && nodes.snowTint);
  assert.ok(nodes.wind && nodes.eave && nodes.macro && nodes.fine);
  assert.deepEqual(baseArr, [0.55, 0.33, 0.25], 'builder must not mutate base colour');
  const fnNoise = roofFinishNodes(vec3(0.45, 0.28, 0.2), (uv) => uv.x.mul(0.5).add(uv.y.mul(0.5)), { snow: 1 }, {});
  assert.ok(fnNoise.colorNode);
  const withEaveY = roofFinishNodes([0.4, 0.4, 0.4], null, { snow: 1 }, { eaveY: 8, eaveBand: 2.5 });
  assert.ok(withEaveY.eave);

  // roofFinish wraps existing colour + rough/metal nodes, does not overwrite
  // numeric material.color, keeps existing userData, and returns the material.
  const sample = makeRoofFinishSample({ metalness: 0.3 });
  sample.userData = { custom: 'keep-me' };
  const oldColor = vec3(0.5, 0.3, 0.2);
  sample.colorNode = oldColor;
  const oldR = float(0.4);
  const oldM = float(0.3);
  sample.roughnessNode = oldR;
  sample.metalnessNode = oldM;
  const beforeR = sample.color.r;
  const returned = roofFinish(sample, null, { snow: 1, melt: 0.22, night: 0.45, radiance: 1.3 }, { eave: 0.28, snowColor: [0.82, 0.88, 0.94] });
  assert.equal(returned, sample);
  assert.notEqual(sample.colorNode, oldColor, 'wraps the previous colorNode instead of dropping it');
  assert.notEqual(sample.roughnessNode, oldR);
  assert.notEqual(sample.metalnessNode, oldM);
  assert.equal(sample.color.r, beforeR, 'numeric material.color is preserved as base data');
  assert.equal(sample.userData.custom, 'keep-me');
  assert.equal(sample.userData.roofSnow, true);

  // Opt-out switches leave previous roughness/metalness nodes untouched.
  const untouched = makeRoofFinishSample();
  const rNode = float(0.35);
  const mNode = float(0.55);
  untouched.roughnessNode = rNode;
  untouched.metalnessNode = mNode;
  roofFinish(untouched, null, { snow: 1 }, { roughness: false, metalness: false });
  assert.equal(untouched.roughnessNode, rNode);
  assert.equal(untouched.metalnessNode, mNode);
  assert.ok(untouched.colorNode);

  // A default sample with no base nodes also builds cleanly.
  const plain = roofFinish(makeRoofFinishSample(), null, { snow: 0.9, melt: 0.35, night: 0.2 }, {});
  assert.equal(plain.userData.roofSnow, true);
  assert.ok(plain.roughnessNode && plain.metalnessNode);

  // Window spill / facade glow TSL graphs with default and custom zones/lamps.
  const spillDefault = windowSpill();
  assert.ok(spillDefault && typeof spillDefault === 'object');
  const spillAtArray = windowSpill([122.8, 0.2, -90]);
  assert.ok(spillAtArray && typeof spillAtArray === 'object');
  const spillCustom = windowSpill(positionWorld, {
    zones: [{ center: [122.8, -121.5], half: [15, 36], yMax: 25, heightFade: 5, radius: 14, weight: 0.9, color: [1, 0.6, 0.3] }],
    lamps: [{ position: [120, 4, -95], radius: 12, weight: 0.6, color: [1, 0.55, 0.25] }],
    level: 0.8
  });
  assert.ok(spillCustom && typeof spillCustom === 'object');
  const facade = facadeGlow(positionWorld, float(0.85), { night: float(0.6), strength: 1.15 });
  assert.ok(facade && typeof facade === 'object');
  const facadeNumeric = facadeGlow([0, 0, 0], 0.5, { night: 0.5, strength: 0.8 });
  assert.ok(facadeNumeric && typeof facadeNumeric === 'object');
});
