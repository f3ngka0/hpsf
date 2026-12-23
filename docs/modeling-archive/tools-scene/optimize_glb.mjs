// tools/scene/optimize_glb.mjs
// Build-time mega-optimizer for campus.glb:
//  1. Simplify distant legacy background meshes (campus-edge-greenery, campus-edge-transition)
//  2. Atlas-pack small non-repeating (CLAMP_TO_EDGE) opaque sign/plaque/board textures
//  3. Collapse 380+ untextured solid-color materials -> ~16 canonical PBR buckets via vertex COLOR_0
//  4. Merge same-texture tinted materials (e.g. flora-card-broadleaf-l/m/d -> 1 material) via COLOR_0
//  5. World-bake transforms, pre-compute normals & triplanar UVs, merge by material (2x2 spatial split for giant meshes)
//  6. Batch-compress all embedded textures & atlases to WebP (EXT_texture_webp) via Pillow
//  7. Zero visible quality loss; massive reduction in file size, draw calls, shader count, and load time.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, prune } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PY_SCRIPT = path.join(HERE, "compress_textures.py");

// Special top-level legacy nodes that edit.html / runtime may toggle independently
const PRESERVE_TOP_NODES = new Set([
  "planting",
  "gate-approach",
  "dongpo-surroundings",
  "east-street",
  "west-street",
  "north-street",
  "south-street",
]);

// Exact material classification regexes matching assets/campus-engine.js
const RE_WATER = /^(?:lake-water|water)$/i;
const RE_FOLIAGE = /flora-card|leaf|canopy|frond|bush|hedge|willow|lotus|foliage|pine|banyan|crown|petal|flower|cycad|needle|areca|cycas|sage|olive|moss|croton|variegated|shrub/i;
const RE_FOLIAGE_EXCL = /bark|trunk|stem|wood|pot|soil|earth|bed|curb|wall|brick|stone|rail|sign|board|roof|tile|glass|metal|steel|iron|lamp|pole|water|road|concrete|paver|asphalt|track|court|line|grass|lawn|turf|plaster|terrazzo/i;
const RE_GLASS = /glass|win|curtain/i;
const RE_GLASS_EXCL = /frame|mullion|wood|wing|wall|trim|sill|sign|board|poster|plaque|bar/i;
const RE_METAL = /metal|steel|iron|chrome|silver|gold|brass|alum|pole|hoop/i;
const RE_METAL_EXCL = /wood|stone|brick|concrete|plaster|wall|sign|board|poster|roof|tile|leaf|flower|bamboo/i;
const RE_BARK = /bark|trunk|wood|timber|bamboo-stem/i;
const RE_GLAZED_ROOF = /glazed|clay-roof|music-roof|tianhan-roof|hefeng-roof|paifang-roof|old-tile-roof|roof-tilered/i;
const RE_GRASS = /grass|lawn|turf|edge-transition-terrain|roadside-green/i;
const RE_GRASS_EXCL = /block|paver|stone|glass|metal|sign|wall|roof|tile|leaf|canopy|bush|hedge/i;
const RE_GROUND = /concrete|asphalt|paver|paving|stone|brick|rubble|curb|sidewalk|track|court|plaza|walk|path|terrazzo|sand|soil|earth|forecourt|road/i;
const RE_SIGN_EXCL = /sign|board|poster|plaque|banner|slogan|mural|led|emblem|title|notice|stele|intro|heritage|kiosk|honor|values|callig|mandarin|lattice|stop|warn|chalk|line|lamp|globe|bulb|flag|stripe|yellow/i;
const RE_SMOOTH = /leaf|palm|bark|root|lotus|op13|croton|bush|hedge|canopy|rachis|pine|banyan|frond|crown|trunk|stem|seed|petal|foliage|twig|willow|flower|dp-|cycad|needle|sheath|scar|areca|cycas|sage|olive|moss|variegated|tree/i;
const RE_NO_CAST = /^(?:water|lake|pond|ground-|line$|track$|asphalt$|paving$|green$|sport-rubber|sport-sand|sport-court|sport-pavers|sport-grass|sport-flag-stone|campus-edge|soil|lotus-leaf)/i;
const RE_TEXT_CRISP = /monument|stele|sign|plaque|bulletin|board|poster|mural|slogan|values|honor|notice|kiosk|title|callig|heritage|intro|emblem|banner|map|gate_sign|school_name/i;
const RE_COURT = /court_|track_rubber/i;

const CLAMP_TO_EDGE = 33071;

function classifyMaterial(mat, topNodeName) {
  const nm = mat.getName() || "";
  const isEdge = topNodeName === "campus-edge-greenery" || topNodeName === "campus-edge-transition" || topNodeName === "surrounding-backdrop" || nm.startsWith("campus-edge");
  const em = mat.getEmissiveFactor();
  const isEmissive = em[0] + em[1] + em[2] > 0.05;
  const alphaMode = mat.getAlphaMode() || "OPAQUE";
  const ds = mat.getDoubleSided() ? 1 : 0;

  if (RE_WATER.test(nm)) return { bucket: "lake-water", matName: "lake-water", noCast: true, isWater: true, triplanarScale: 0 };
  if (nm === "line") return { bucket: "line", matName: "line", noCast: true, triplanarScale: 0 };

  const isFoliage = RE_FOLIAGE.test(nm) && !RE_FOLIAGE_EXCL.test(nm);
  const isGlass = RE_GLASS.test(nm) && !RE_GLASS_EXCL.test(nm);
  const isMetal = RE_METAL.test(nm) && !RE_METAL_EXCL.test(nm);
  const isBark = RE_BARK.test(nm);
  const isGlazedRoof = RE_GLAZED_ROOF.test(nm);
  const isGrass = RE_GRASS.test(nm) && !RE_GRASS_EXCL.test(nm);
  const isGround = RE_GROUND.test(nm) && !RE_SIGN_EXCL.test(nm);
  const isSign = RE_SIGN_EXCL.test(nm) || isEmissive;

  let noCast = isEdge || RE_NO_CAST.test(nm) || isGrass || isGround;

  if (alphaMode === "BLEND") {
    if (isGlass) return { bucket: `glass-blend-${ds}`, matName: ds ? "opt-glass-blend-ds" : "opt-glass-blend", noCast: true, triplanarScale: 0 };
    return { bucket: `blend-${ds}`, matName: ds ? "opt-blend-ds" : "opt-blend", noCast: true, triplanarScale: 0 };
  }

  if (isFoliage) {
    if (isEdge) return { bucket: `edge-foliage-${ds}`, matName: ds ? "campus-edge-leaf-ds" : "campus-edge-leaf", noCast: true, triplanarScale: 0 };
    return { bucket: `foliage-${ds}`, matName: ds ? "opt-leaf-solid-ds" : "opt-leaf-solid", noCast: false, triplanarScale: 0 };
  }
  if (isGlass) {
    return { bucket: `glass-${ds}`, matName: ds ? "opt-glass-ds" : "opt-glass", noCast: false, triplanarScale: 0 };
  }
  if (isMetal) {
    const sub = /gold|brass/i.test(nm) ? "gold" : /dark|iron/i.test(nm) ? "dark" : "silver";
    return { bucket: `metal-${sub}-${ds}`, matName: `opt-metal-${sub}${ds ? "-ds" : ""}`, noCast: false, triplanarScale: 0 };
  }
  if (isBark) {
    if (isEdge) return { bucket: `edge-bark-${ds}`, matName: "campus-edge-bark", noCast: true, triplanarScale: 0.55 };
    return { bucket: `bark-${ds}`, matName: ds ? "opt-bark-ds" : "opt-bark", noCast: false, triplanarScale: 0.55 };
  }
  if (isGlazedRoof) {
    return { bucket: `glazed-roof-${ds}`, matName: ds ? "opt-glazed-roof-ds" : "opt-glazed-roof", noCast: false, triplanarScale: 0.45 };
  }
  if (isGrass) {
    return { bucket: `grass-${ds}`, matName: ds ? "ground-opt-grass-ds" : "ground-opt-grass", noCast: true, triplanarScale: 0.4 };
  }
  if (isGround) {
    const sub = /stone|brick|rubble|paver|curb/i.test(nm) ? "stone" : "concrete";
    return { bucket: `ground-${sub}-${ds}`, matName: `ground-opt-${sub}${ds ? "-ds" : ""}`, noCast: true, triplanarScale: 0.32 };
  }
  if (isSign) {
    return { bucket: `sign-${ds}`, matName: ds ? "sign-opt-solid-ds" : "sign-opt-solid", noCast: false, triplanarScale: 0 };
  }
  // Architectural default: preserve special office-mosaic / tile procedural mats
  if (nm === "of-wall") return { bucket: `of-wall-${ds}`, matName: "of-wall", noCast: false, triplanarScale: 1.0 };
  if (nm === "tile" || nm === "t1-tile") return { bucket: `tile-${ds}`, matName: "tile", noCast: false, triplanarScale: 1.0 };
  const sub = /roof/i.test(nm) ? "roof" : "plaster";
  if (isEdge) return { bucket: `edge-arch-${sub}-${ds}`, matName: `campus-edge-${sub}${ds ? "-ds" : ""}`, noCast: true, triplanarScale: 0 };
  return { bucket: `arch-${sub}-${ds}`, matName: `opt-arch-${sub}${ds ? "-ds" : ""}`, noCast: false, triplanarScale: 0.35 };
}

/** Simplify a glTF primitive's triangle mesh in-place using MeshoptSimplifier */
function simplifyPrimitive(doc, buffer, prim, ratio, targetError = 0.05) {
  const posAcc = prim.getAttribute("POSITION");
  if (!posAcc) return;
  const posArr = posAcc.getArray();
  const vCount = posAcc.getCount();
  const idxAcc = prim.getIndices();
  let indices;
  if (idxAcc) {
    indices = new Uint32Array(idxAcc.getArray());
  } else {
    indices = new Uint32Array(vCount);
    for (let i = 0; i < vCount; i++) indices[i] = i;
  }
  const origTris = Math.floor(indices.length / 3);
  if (origTris < 200) return;

  // Weld coincident vertices first so MeshoptSimplifier can collapse shared edges
  // IMPORTANT: use posAcc.getElement(i, el) so normalized Int16 quantized accessors decode to [-1..1] properly!
  // Use tight normalized eps (1e-4 ≈ 2cm on a 400m mesh) so separate trees never weld into spikes!
  const eps = 1e-4;
  const inv = 1 / eps;
  const vMap = new Map();
  const wPos = [];
  const remap = new Uint32Array(vCount);
  const pEl = [0, 0, 0];
  for (let i = 0; i < vCount; i++) {
    posAcc.getElement(i, pEl);
    const x = pEl[0], y = pEl[1], z = pEl[2];
    const key = `${Math.round(x * inv)}_${Math.round(y * inv)}_${Math.round(z * inv)}`;
    let ni = vMap.get(key);
    if (ni === undefined) {
      ni = wPos.length / 3;
      vMap.set(key, ni);
      wPos.push(x, y, z);
    }
    remap[i] = ni;
  }
  const wIdx = new Uint32Array(indices.length);
  let validTris = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]];
    if (a !== b && b !== c && a !== c) {
      wIdx[validTris * 3] = a;
      wIdx[validTris * 3 + 1] = b;
      wIdx[validTris * 3 + 2] = c;
      validTris++;
    }
  }
  const cleanIdx = wIdx.subarray(0, validTris * 3);
  const wPosF32 = new Float32Array(wPos);
  const targetIdxCount = Math.max(96, Math.floor((validTris * ratio)) * 3);
  const [outIdx] = MeshoptSimplifier.simplify(cleanIdx, wPosF32, 3, targetIdxCount, targetError);
  if (!outIdx || outIdx.length >= indices.length) return;

  // Compact used vertices
  const used = new Int32Array(wPosF32.length / 3).fill(-1);
  const fPos = [];
  const fIdx = new Uint32Array(outIdx.length);
  for (let i = 0; i < outIdx.length; i++) {
    const vi = outIdx[i];
    let ni = used[vi];
    if (ni < 0) {
      ni = fPos.length / 3;
      used[vi] = ni;
      fPos.push(wPosF32[vi * 3], wPosF32[vi * 3 + 1], wPosF32[vi * 3 + 2]);
    }
    fIdx[i] = ni;
  }
  posAcc.setArray(new Float32Array(fPos));
  // Drop stale normals/uvs on simplified distant mesh (smooth normals recomputed cleanly downstream)
  for (const sem of prim.listSemantics()) {
    if (sem !== "POSITION") prim.setAttribute(sem, null);
  }
  const finalIdx = fPos.length / 3 <= 65535 ? new Uint16Array(fIdx) : fIdx;
  if (idxAcc) {
    idxAcc.setArray(finalIdx);
  } else {
    prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(finalIdx).setBuffer(buffer));
  }
}

/** Extract world-space triangles (pos, norm, uv, color, index) from a glTF primitive */
function extractWorldPrim(prim, worldMatArr, mat, topNodeName) {
  const posAcc = prim.getAttribute("POSITION");
  if (!posAcc) return null;
  const vCount = posAcc.getCount();
  if (vCount === 0) return null;

  const mat4 = new THREE.Matrix4().fromArray(worldMatArr);
  const normMat3 = new THREE.Matrix3().getNormalMatrix(mat4);
  const det = mat4.determinant();
  const flipWinding = det < 0;

  const posIn = posAcc.getArray();
  const normAcc = prim.getAttribute("NORMAL");
  const uvAcc = prim.getAttribute("TEXCOORD_0");
  const colAcc = prim.getAttribute("COLOR_0");
  const idxAcc = prim.getIndices();

  const nm = mat.getName() || "";
  const isSmooth = RE_SMOOTH.test(nm);
  const hasInputNormal = !!normAcc;

  // Build index array
  let rawIdx;
  if (idxAcc) {
    rawIdx = idxAcc.getArray();
  } else {
    rawIdx = new Uint32Array(vCount);
    for (let i = 0; i < vCount; i++) rawIdx[i] = i;
  }
  const triCount = Math.floor(rawIdx.length / 3);
  if (triCount === 0) return null;

  // Transform positions to world space using getElement() so quantized normalized Int16 accessors decode properly!
  const wPos = new Float32Array(vCount * 3);
  const v3 = new THREE.Vector3();
  const pEl = [0, 0, 0];
  for (let i = 0; i < vCount; i++) {
    posAcc.getElement(i, pEl);
    v3.set(pEl[0], pEl[1], pEl[2]).applyMatrix4(mat4);
    wPos[i * 3] = v3.x;
    wPos[i * 3 + 1] = v3.y;
    wPos[i * 3 + 2] = v3.z;
  }

  // Extract UVs
  const rawUv = uvAcc ? new Float32Array(vCount * 2) : null;
  if (uvAcc) {
    const el = [0, 0];
    for (let i = 0; i < vCount; i++) {
      uvAcc.getElement(i, el);
      rawUv[i * 2] = el[0];
      rawUv[i * 2 + 1] = el[1];
    }
  }

  // Extract existing vertex colors if any
  const rawCol = colAcc ? new Float32Array(vCount * 4) : null;
  if (colAcc) {
    const sz = colAcc.getElementSize();
    const el = [1, 1, 1, 1];
    for (let i = 0; i < vCount; i++) {
      colAcc.getElement(i, el);
      rawCol[i * 4] = el[0];
      rawCol[i * 4 + 1] = el[1];
      rawCol[i * 4 + 2] = el[2];
      rawCol[i * 4 + 3] = sz >= 4 ? el[3] : 1;
    }
  }

  let outPos, outNorm, outUv, outCol, outIdx;

  if (!hasInputNormal && !isSmooth) {
    // Faceted architectural primitive: expand per-triangle with crisp flat face normals
    const nv = triCount * 3;
    outPos = new Float32Array(nv * 3);
    outNorm = new Float32Array(nv * 3);
    outUv = rawUv ? new Float32Array(nv * 2) : null;
    outCol = rawCol ? new Float32Array(nv * 4) : null;
    outIdx = new Uint32Array(nv);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), fn = new THREE.Vector3();
    for (let t = 0; t < triCount; t++) {
      const i0 = rawIdx[t * 3];
      const i1 = rawIdx[t * 3 + (flipWinding ? 2 : 1)];
      const i2 = rawIdx[t * 3 + (flipWinding ? 1 : 2)];
      a.set(wPos[i0 * 3], wPos[i0 * 3 + 1], wPos[i0 * 3 + 2]);
      b.set(wPos[i1 * 3], wPos[i1 * 3 + 1], wPos[i1 * 3 + 2]);
      c.set(wPos[i2 * 3], wPos[i2 * 3 + 1], wPos[i2 * 3 + 2]);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      fn.crossVectors(ab, ac);
      const len = fn.length();
      if (len > 1e-10) fn.divideScalar(len);
      else fn.set(0, 1, 0);
      const verts = [i0, i1, i2];
      for (let k = 0; k < 3; k++) {
        const dst = t * 3 + k;
        const src = verts[k];
        outPos[dst * 3] = wPos[src * 3];
        outPos[dst * 3 + 1] = wPos[src * 3 + 1];
        outPos[dst * 3 + 2] = wPos[src * 3 + 2];
        outNorm[dst * 3] = fn.x;
        outNorm[dst * 3 + 1] = fn.y;
        outNorm[dst * 3 + 2] = fn.z;
        if (outUv) {
          outUv[dst * 2] = rawUv[src * 2];
          outUv[dst * 2 + 1] = rawUv[src * 2 + 1];
        }
        if (outCol) {
          outCol[dst * 4] = rawCol[src * 4];
          outCol[dst * 4 + 1] = rawCol[src * 4 + 1];
          outCol[dst * 4 + 2] = rawCol[src * 4 + 2];
          outCol[dst * 4 + 3] = rawCol[src * 4 + 3];
        }
        outIdx[dst] = dst;
      }
    }
  } else {
    outPos = wPos;
    outUv = rawUv;
    outCol = rawCol;
    outIdx = new Uint32Array(triCount * 3);
    for (let t = 0; t < triCount; t++) {
      outIdx[t * 3] = rawIdx[t * 3];
      outIdx[t * 3 + 1] = rawIdx[t * 3 + (flipWinding ? 2 : 1)];
      outIdx[t * 3 + 2] = rawIdx[t * 3 + (flipWinding ? 1 : 2)];
    }
    outNorm = new Float32Array(vCount * 3);
    if (hasInputNormal) {
      const el = [0, 1, 0];
      for (let i = 0; i < vCount; i++) {
        normAcc.getElement(i, el);
        v3.set(el[0], el[1], el[2]).applyMatrix3(normMat3);
        const l = v3.length();
        if (l > 1e-8) v3.divideScalar(l);
        else v3.set(0, 1, 0);
        outNorm[i * 3] = v3.x;
        outNorm[i * 3 + 1] = v3.y;
        outNorm[i * 3 + 2] = v3.z;
      }
    } else {
      // Compute smooth vertex normals
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const ab = new THREE.Vector3(), ac = new THREE.Vector3(), fn = new THREE.Vector3();
      for (let t = 0; t < triCount; t++) {
        const i0 = outIdx[t * 3], i1 = outIdx[t * 3 + 1], i2 = outIdx[t * 3 + 2];
        a.set(outPos[i0 * 3], outPos[i0 * 3 + 1], outPos[i0 * 3 + 2]);
        b.set(outPos[i1 * 3], outPos[i1 * 3 + 1], outPos[i1 * 3 + 2]);
        c.set(outPos[i2 * 3], outPos[i2 * 3 + 1], outPos[i2 * 3 + 2]);
        fn.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
        for (const vi of [i0, i1, i2]) {
          outNorm[vi * 3] += fn.x;
          outNorm[vi * 3 + 1] += fn.y;
          outNorm[vi * 3 + 2] += fn.z;
        }
      }
      for (let i = 0; i < vCount; i++) {
        const x = outNorm[i * 3], y = outNorm[i * 3 + 1], z = outNorm[i * 3 + 2];
        const l = Math.hypot(x, y, z) || 1;
        outNorm[i * 3] = x / l;
        outNorm[i * 3 + 1] = y / l;
        outNorm[i * 3 + 2] = z / l;
      }
    }
  }

  return { pos: outPos, norm: outNorm, uv: outUv, col: outCol, idx: outIdx, mat, topNodeName };
}

/** Generate triplanar UVs from world pos + norm (matching campus-engine.js __ensureTriplanarUV) */
function makeTriplanarUV(pos, norm, scale) {
  const vc = pos.length / 3;
  const uv = new Float32Array(vc * 2);
  for (let i = 0; i < vc; i++) {
    const ax = Math.abs(norm[i * 3]), ay = Math.abs(norm[i * 3 + 1]), az = Math.abs(norm[i * 3 + 2]);
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    uv[i * 2] = (ay > ax && ay > az ? x : ax > az ? z : x) * scale;
    uv[i * 2 + 1] = (ay > ax && ay > az ? z : y) * scale;
  }
  return uv;
}

/** Shelf-pack rectangles into 2048x2048 atlas pages */
function shelfPack(rects, atlasW = 2048, atlasH = 2048, pad = 4) {
  const sorted = [...rects].sort((a, b) => b.dstH - a.dstH || b.dstW - a.dstW);
  const pages = [];
  for (const r of sorted) {
    const pw = r.dstW + pad * 2;
    const ph = r.dstH + pad * 2;
    let placed = false;
    for (const p of pages) {
      for (const shelf of p.shelves) {
        if (ph <= shelf.h && shelf.x + pw <= atlasW) {
          r.page = p.index;
          r.dstX = shelf.x + pad;
          r.dstY = shelf.y + pad;
          shelf.x += pw;
          p.items.push(r);
          placed = true;
          break;
        }
      }
      if (placed) break;
      if (p.nextY + ph <= atlasH) {
        const shelf = { y: p.nextY, h: ph, x: pw };
        p.nextY += ph;
        p.shelves.push(shelf);
        r.page = p.index;
        r.dstX = pad;
        r.dstY = shelf.y + pad;
        p.items.push(r);
        placed = true;
        break;
      }
    }
    if (!placed) {
      const p = { index: pages.length, nextY: ph, shelves: [{ y: 0, h: ph, x: pw }], items: [] };
      r.page = p.index;
      r.dstX = pad;
      r.dstY = pad;
      p.items.push(r);
      pages.push(p);
    }
  }
  return pages;
}

function buildMergedPrimitives(doc, buffer, gltfMat, items, { needUV, needColor, needAlphaColor, triplanarScale, spatialSplit }) {
  // Skip COLOR_0 entirely if every primitive in this bucket is pure white [1,1,1,1] with no vertex colors
  if (needColor) {
    let anyTint = false;
    for (const it of items) {
      if (it.col) { anyTint = true; break; }
      const b = it.bakeColor || [1, 1, 1, 1];
      if (Math.abs(b[0] - 1) > 0.004 || Math.abs(b[1] - 1) > 0.004 || Math.abs(b[2] - 1) > 0.004 || (needAlphaColor && Math.abs(b[3] - 1) > 0.004)) {
        anyTint = true; break;
      }
    }
    if (!anyTint) needColor = false;
  }
  // Compute combined bounds and total tris
  let totalTris = 0;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const it of items) {
    totalTris += it.idx.length / 3;
    const p = it.pos;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], z = p[i + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  const doSplit = spatialSplit && totalTris > 6000 && Math.max(maxX - minX, maxZ - minZ) > 130;
  const splitX = -40, splitZ = 10;

  // Build chunks: either 1 chunk or 4 quadrants (0..3)
  const chunks = doSplit
    ? [{ pos: [], norm: [], uv: [], col: [], idx: [], wMap: new Map() },
       { pos: [], norm: [], uv: [], col: [], idx: [], wMap: new Map() },
       { pos: [], norm: [], uv: [], col: [], idx: [], wMap: new Map() },
       { pos: [], norm: [], uv: [], col: [], idx: [], wMap: new Map() }]
    : [{ pos: [], norm: [], uv: [], col: [], idx: [], wMap: new Map() }];

  const comps = needAlphaColor ? 4 : 3;

  const pushVert = (ch, px, py, pz, nx, ny, nz, u, v, r, g, b, a) => {
    const k = `${Math.round(px * 500)}_${Math.round(py * 500)}_${Math.round(pz * 500)}_${Math.round(nx * 50)}_${Math.round(ny * 50)}_${Math.round(nz * 50)}` +
      (needUV ? `_${Math.round(u * 2048)}_${Math.round(v * 2048)}` : "") +
      (needColor ? `_${Math.round(r * 255)}_${Math.round(g * 255)}_${Math.round(b * 255)}${comps === 4 ? "_" + Math.round(a * 255) : ""}` : "");
    let vi = ch.wMap.get(k);
    if (vi === undefined) {
      vi = ch.pos.length / 3;
      ch.wMap.set(k, vi);
      ch.pos.push(px, py, pz);
      ch.norm.push(nx, ny, nz);
      if (needUV) ch.uv.push(u, v);
      if (needColor) {
        ch.col.push(r, g, b);
        if (comps === 4) ch.col.push(a);
      }
    }
    return vi;
  };

  for (const it of items) {
    const pos = it.pos;
    const norm = it.norm;
    const uv = it.uv || (needUV && triplanarScale > 0 ? makeTriplanarUV(pos, norm, triplanarScale) : null);
    const col = it.col;
    const bcf = it.bakeColor || [1, 1, 1, 1];
    const idx = it.idx;

    for (let t = 0; t < idx.length; t += 3) {
      const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
      let ch = chunks[0];
      if (doSplit) {
        const cx = (pos[i0 * 3] + pos[i1 * 3] + pos[i2 * 3]) / 3;
        const cz = (pos[i0 * 3 + 2] + pos[i1 * 3 + 2] + pos[i2 * 3 + 2]) / 3;
        ch = chunks[(cx >= splitX ? 1 : 0) + (cz >= splitZ ? 2 : 0)];
      }
      const triVerts = [i0, i1, i2];
      const outTri = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const sv = triVerts[k];
        const u = uv ? uv[sv * 2] : 0;
        const v = uv ? uv[sv * 2 + 1] : 0;
        const r = (col ? col[sv * 4] : 1) * bcf[0];
        const g = (col ? col[sv * 4 + 1] : 1) * bcf[1];
        const b = (col ? col[sv * 4 + 2] : 1) * bcf[2];
        const a = (col ? col[sv * 4 + 3] : 1) * bcf[3];
        outTri[k] = pushVert(ch, pos[sv * 3], pos[sv * 3 + 1], pos[sv * 3 + 2], norm[sv * 3], norm[sv * 3 + 1], norm[sv * 3 + 2], u, v, r, g, b, a);
      }
      if (outTri[0] !== outTri[1] && outTri[1] !== outTri[2] && outTri[0] !== outTri[2]) {
        ch.idx.push(outTri[0], outTri[1], outTri[2]);
      }
    }
  }

  const outPrims = [];
  for (const ch of chunks) {
    if (!ch.idx.length) continue;
    const vc = ch.pos.length / 3;
    const prim = doc.createPrimitive().setMaterial(gltfMat);
    prim.setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(ch.pos)).setBuffer(buffer));
    prim.setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(ch.norm)).setBuffer(buffer));
    if (needUV && ch.uv.length) {
      prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(new Float32Array(ch.uv)).setBuffer(buffer));
    }
    if (needColor && ch.col.length) {
      const comps = needAlphaColor ? 4 : 3;
      const u8 = new Uint8Array(ch.col.length);
      for (let i = 0; i < ch.col.length; i++) {
        const v = ch.col[i];
        u8[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
      }
      prim.setAttribute(
        "COLOR_0",
        doc.createAccessor()
          .setType(comps === 4 ? "VEC4" : "VEC3")
          .setNormalized(true)
          .setArray(u8)
          .setBuffer(buffer),
      );
    }
    const idxArr = vc <= 65535 ? new Uint16Array(ch.idx) : new Uint32Array(ch.idx);
    prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(idxArr).setBuffer(buffer));
    outPrims.push(prim);
  }
  return outPrims;
}

export async function optimizeCampusDoc(doc) {
  const tStart = Date.now();
  await MeshoptSimplifier.ready;
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const buffer = root.listBuffers()[0] ?? doc.createBuffer("campus-opt");

  // 1. Gently simplify distant legacy outer-perimeter greenery (tight error preserves smooth shapes)
  for (const node of root.listNodes()) {
    const nm = node.getName();
    if (nm === "campus-edge-greenery" && node.getMesh()) {
      for (const p of node.getMesh().listPrimitives()) simplifyPrimitive(doc, buffer, p, 0.45, 0.004);
    }
  }

  // 2. Collect static (non-preserved) nodes & extract world-space primitives
  const staticTopNodes = [];
  const extracted = [];
  const texToUsedPrims = new Map();

  for (const top of scene.listChildren()) {
    const topName = top.getName() || "";
    if (PRESERVE_TOP_NODES.has(topName)) continue;
    staticTopNodes.push(top);
    // Drop the legacy pixelated stepped white edge skirt (our seamless countryside ground covers it cleanly!)
    if (topName === "campus-edge-transition") continue;

    const walk = (node) => {
      const mesh = node.getMesh();
      if (mesh) {
        const wm = node.getWorldMatrix();
        for (const prim of mesh.listPrimitives()) {
          const mat = prim.getMaterial();
          if (!mat) continue;
          const ex = extractWorldPrim(prim, wm, mat, topName);
          if (!ex) continue;
          extracted.push(ex);
          const bct = mat.getBaseColorTexture();
          if (bct) {
            if (!texToUsedPrims.has(bct)) texToUsedPrims.set(bct, []);
            texToUsedPrims.get(bct).push(ex);
          }
        }
      }
      for (const ch of node.listChildren()) walk(ch);
    };
    walk(top);
  }

  // 3. Deduplicate textures by image content MD5 across all regions first!
  const md5ToCanonTex = new Map();
  const texToCanon = new Map();
  for (const tex of root.listTextures()) {
    const bytes = tex.getImage();
    if (!bytes || !bytes.byteLength) continue;
    const h = crypto.createHash("md5").update(bytes).digest("hex");
    let canon = md5ToCanonTex.get(h);
    if (!canon) { canon = tex; md5ToCanonTex.set(h, tex); }
    texToCanon.set(tex, canon);
  }
  for (const mat of root.listMaterials()) {
    const bct = mat.getBaseColorTexture();
    if (bct && texToCanon.get(bct) && texToCanon.get(bct) !== bct) mat.setBaseColorTexture(texToCanon.get(bct));
    const nt = mat.getNormalTexture();
    if (nt && texToCanon.get(nt) && texToCanon.get(nt) !== nt) mat.setNormalTexture(texToCanon.get(nt));
    const mrt = mat.getMetallicRoughnessTexture();
    if (mrt && texToCanon.get(mrt) && texToCanon.get(mrt) !== mrt) mat.setMetallicRoughnessTexture(texToCanon.get(mrt));
  }
  // Re-index texToUsedPrims using canonical textures
  const canonTexToUsedPrims = new Map();
  for (const ex of extracted) {
    const bct = ex.mat.getBaseColorTexture();
    if (!bct) continue;
    if (!canonTexToUsedPrims.has(bct)) canonTexToUsedPrims.set(bct, []);
    canonTexToUsedPrims.get(bct).push(ex);
  }

  // Export all canonical textures to a temp directory & inspect actual pixel dims / alpha via Python Pillow
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sfhp-opt-"));
  const allTextures = [...new Set(md5ToCanonTex.values())];
  const texFiles = new Map();
  const inspectPaths = [];
  for (let i = 0; i < allTextures.length; i++) {
    const tex = allTextures[i];
    const imgBytes = tex.getImage();
    if (!imgBytes || !imgBytes.byteLength) continue;
    const mime = tex.getMimeType() || "image/png";
    const ext = mime.includes("jpeg") ? ".jpg" : mime.includes("webp") ? ".webp" : ".png";
    const p = path.join(tmpDir, `tex_${i}${ext}`);
    fs.writeFileSync(p, imgBytes);
    texFiles.set(tex, { idx: i, srcPath: p, name: tex.getName() || `tex_${i}` });
    inspectPaths.push(p);
  }

  const inspectJob = path.join(tmpDir, "inspect.json");
  const inspectOut = path.join(tmpDir, "inspect_out.json");
  fs.writeFileSync(inspectJob, JSON.stringify({ mode: "inspect", paths: inspectPaths, outJson: inspectOut }));
  execFileSync("python", [PY_SCRIPT, inspectJob], { stdio: "inherit" });
  const texMeta = JSON.parse(fs.readFileSync(inspectOut, "utf8"));

  // 4. Determine which non-repeating sign/plaque/board textures can be atlas-packed (opaque + alpha-cutout separately!)
  const atlasCandidates = [];
  const atlasTexSet = new Set();

  for (const [tex, primList] of canonTexToUsedPrims.entries()) {
    const tf = texFiles.get(tex);
    if (!tf) continue;
    const meta = texMeta[tf.srcPath];
    if (!meta || meta.alpha) continue;
    if (Math.max(meta.w, meta.h) > 1024) continue;
    // Ensure ALL primitives using this texture are opaque, un-normal-mapped, un-roughness-mapped, non-glass, non-emissive, and UV in [0,1]
    let ok = true;
    for (const ex of primList) {
      const m = ex.mat;
      const em = m.getEmissiveFactor();
      if (m.getNormalTexture() || m.getMetallicRoughnessTexture() || m.getEmissiveTexture()) { ok = false; break; }
      if ((m.getAlphaMode() || "OPAQUE") !== "OPAQUE") { ok = false; break; }
      if (em[0] + em[1] + em[2] > 0.05) { ok = false; break; }
      const nm = m.getName() || "";
      if ((RE_GLASS.test(nm) && !RE_GLASS_EXCL.test(nm)) || RE_WATER.test(nm) || RE_COURT.test(tf.name)) { ok = false; break; }
      if (!ex.uv) { ok = false; break; }
      let uvOk = true;
      for (let k = 0; k < ex.uv.length; k++) {
        const v = ex.uv[k];
        if (v < -0.02 || v > 1.02) { uvOk = false; break; }
      }
      if (!uvOk) { ok = false; break; }
    }
    if (!ok) continue;
    const cap = RE_TEXT_CRISP.test(tf.name) ? 448 : 320;
    let dw = meta.w, dh = meta.h;
    if (Math.max(dw, dh) > cap) {
      const s = cap / Math.max(dw, dh);
      dw = Math.max(8, Math.round(dw * s));
      dh = Math.max(8, Math.round(dh * s));
    }
    atlasCandidates.push({ tex, srcPath: tf.srcPath, name: tf.name, dstW: dw, dstH: dh, pad: 4 });
    atlasTexSet.add(tex);
  }

  const atlasPages = shelfPack(atlasCandidates, 2048, 2048, 4);
  const atlasRectByTex = new Map();
  for (const r of atlasCandidates) atlasRectByTex.set(r.tex, r);

  // Build Python batch job: atlases + remaining standalone textures -> WebP
  const atlasSpecs = [];
  for (const p of atlasPages) {
    const outPath = path.join(tmpDir, `atlas_${p.index}.webp`);
    p.outPath = outPath;
    atlasSpecs.push({
      outPath,
      width: 2048,
      height: 2048,
      quality: 78,
      items: p.items.map((it) => ({
        srcPath: it.srcPath,
        dstX: it.dstX,
        dstY: it.dstY,
        dstW: it.dstW,
        dstH: it.dstH,
        pad: it.pad,
      })),
    });
  }

  const compressSpecs = [];
  const webpOutByTex = new Map();
  for (const [tex, tf] of texFiles.entries()) {
    if (atlasTexSet.has(tex)) continue;
    const outPath = path.join(tmpDir, `opt_${tf.idx}.webp`);
    const meta = texMeta[tf.srcPath] || { w: 512, h: 512, alpha: false };
    const nm = tf.name.toLowerCase();
    const isNormal = nm.includes("normal");
    const isRough = nm.includes("roughness");
    const isFlora = nm.includes("leaf_") || nm.includes("lotus_leaf") || nm.includes("willow_frond") || nm.includes("shrub_spray");
    const isText = RE_TEXT_CRISP.test(nm);
    const isCourt = RE_COURT.test(nm);
    let maxDim = 320, quality = 74, alphaQuality = 88;
    if (isNormal || isRough) { maxDim = 256; quality = 76; }
    else if (isFlora) { maxDim = 320; quality = 80; alphaQuality = 88; }
    else if (isText) { maxDim = 896; quality = 80; }
    else if (isCourt) { maxDim = 640; quality = 76; }
    else if (Math.max(meta.w, meta.h) >= 1024) { maxDim = 384; quality = 74; }
    compressSpecs.push({ srcPath: tf.srcPath, outPath, maxDim, quality, alphaQuality, hasAlpha: meta.alpha, isNormal });
    webpOutByTex.set(tex, outPath);
  }

  const runJob = path.join(tmpDir, "run.json");
  fs.writeFileSync(runJob, JSON.stringify({ mode: "run", atlases: atlasSpecs, compress: compressSpecs }));
  execFileSync("python", [PY_SCRIPT, runJob], { stdio: "inherit" });

  // Register EXT_texture_webp and replace all standalone texture buffers with WebP
  doc.createExtension(EXTTextureWebP);
  for (const [tex, outPath] of webpOutByTex.entries()) {
    const bytes = fs.readFileSync(outPath);
    tex.setImage(new Uint8Array(bytes)).setMimeType("image/webp");
  }

  // Create glTF textures for each packed atlas page
  const atlasGltfTex = atlasPages.map((p) => {
    const bytes = fs.readFileSync(p.outPath);
    return doc.createTexture(`sign_atlas_${p.index}`).setImage(new Uint8Array(bytes)).setMimeType("image/webp");
  });

  // 5. Group extracted world primitives into merged material buckets
  const bucketMap = new Map();
  const getOrMakeBucket = (key, factory) => {
    if (!bucketMap.has(key)) bucketMap.set(key, factory());
    return bucketMap.get(key);
  };

  const texIdMap = new Map();
  allTextures.forEach((t, i) => texIdMap.set(t, i));

  for (const ex of extracted) {
    const mat = ex.mat;
    const bct = mat.getBaseColorTexture();
    const nt = mat.getNormalTexture();
    const mrt = mat.getMetallicRoughnessTexture();
    const emt = mat.getEmissiveTexture();
    const em = mat.getEmissiveFactor();
    const isEmissive = em[0] + em[1] + em[2] > 0.05;
    const bcf = mat.getBaseColorFactor();
    const ds = mat.getDoubleSided();
    const am = mat.getAlphaMode() || "OPAQUE";
    const ac = mat.getAlphaCutoff();

    if (bct && atlasRectByTex.has(bct)) {
      // Atlas-packed sign/plaque/board! Remap UVs & bake tint into COLOR_0
      const rect = atlasRectByTex.get(bct);
      const uv = ex.uv;
      for (let k = 0; k < uv.length; k += 2) {
        const u = Math.max(0, Math.min(1, uv[k]));
        const v = Math.max(0, Math.min(1, uv[k + 1]));
        uv[k] = (rect.dstX + u * rect.dstW) / 2048;
        uv[k + 1] = (rect.dstY + v * rect.dstH) / 2048;
      }
      ex.bakeColor = bcf;
      const key = `atlas:${rect.page}:${ds ? 1 : 0}`;
      const bkt = getOrMakeBucket(key, () => {
        const m = doc.createMaterial(`sign-atlas-${rect.page}${ds ? "-ds" : ""}`)
          .setBaseColorFactor([1, 1, 1, 1])
          .setRoughnessFactor(0.75)
          .setMetallicFactor(0)
          .setDoubleSided(ds)
          .setBaseColorTexture(atlasGltfTex[rect.page]);
        m.getBaseColorTextureInfo().setWrapS(CLAMP_TO_EDGE).setWrapT(CLAMP_TO_EDGE).setMagFilter(9729).setMinFilter(9987);
        return { mat: m, items: [], needUV: true, needColor: true, needAlphaColor: false, triplanarScale: 0, spatialSplit: false };
      });
      bkt.items.push(ex);
    } else if (!bct && !nt && !mrt && !emt && !isEmissive) {
      // Untextured solid-color material -> collapse into ~16 canonical PBR buckets via COLOR_0!
      const cls = classifyMaterial(mat, ex.topNodeName);
      ex.bakeColor = cls.isWater ? [1, 1, 1, 1] : bcf;
      const isBlend = am === "BLEND";
      const key = `solid:${cls.bucket}`;
      const bkt = getOrMakeBucket(key, () => {
        const m = doc.createMaterial(cls.matName)
          .setBaseColorFactor(cls.isWater ? bcf : [1, 1, 1, 1])
          .setRoughnessFactor(cls.bucket.startsWith("metal") ? 0.28 : cls.bucket.startsWith("glass") ? 0.06 : cls.bucket.startsWith("glazed") ? 0.32 : cls.bucket.startsWith("foliage") ? 0.72 : 0.86)
          .setMetallicFactor(cls.bucket.startsWith("metal") ? 0.75 : cls.bucket.startsWith("glass") ? 0.28 : 0)
          .setDoubleSided(ds || cls.isWater)
          .setAlphaMode(isBlend ? "BLEND" : "OPAQUE");
        return {
          mat: m,
          items: [],
          needUV: cls.matName === "of-wall" || cls.matName === "tile",
          needColor: !cls.isWater,
          needAlphaColor: isBlend,
          triplanarScale: cls.matName === "of-wall" || cls.matName === "tile" ? 1.0 : 0,
          spatialSplit: !cls.isWater,
        };
      });
      bkt.items.push(ex);
    } else if (bct && !emt && !isEmissive) {
      // Standalone textured material (repeating tiles, flora cards, lotus leaves, glass windows, monuments):
      // Merge materials sharing identical texture set + mode + wrap by baking baseColorFactor into COLOR_0!
      const cls = classifyMaterial(mat, ex.topNodeName);
      const bci = mat.getBaseColorTextureInfo();
      const wrapS = bci ? bci.getWrapS() : 10497;
      const wrapT = bci ? bci.getWrapT() : 10497;
      const key = `tex:${texIdMap.get(bct)}:${nt ? texIdMap.get(nt) : -1}:${mrt ? texIdMap.get(mrt) : -1}:${am}:${ac.toFixed(2)}:${ds ? 1 : 0}:${wrapS}:${wrapT}:${cls.bucket}`;
      ex.bakeColor = bcf;
      const isBlend = am === "BLEND";
      const bkt = getOrMakeBucket(key, () => {
        const m = doc.createMaterial(mat.getName() || `opt-tex-${texIdMap.get(bct)}`)
          .setBaseColorFactor([1, 1, 1, 1])
          .setRoughnessFactor(mat.getRoughnessFactor())
          .setMetallicFactor(mat.getMetallicFactor())
          .setDoubleSided(ds)
          .setAlphaMode(am)
          .setAlphaCutoff(ac)
          .setBaseColorTexture(bct);
        m.getBaseColorTextureInfo().setWrapS(wrapS).setWrapT(wrapT).setMagFilter(9729).setMinFilter(9987);
        if (nt) {
          m.setNormalTexture(nt).setNormalScale(mat.getNormalScale());
          const ni = m.getNormalTextureInfo();
          ni.setWrapS(wrapS).setWrapT(wrapT).setMagFilter(9729).setMinFilter(9987);
        }
        if (mrt) {
          m.setMetallicRoughnessTexture(mrt);
          const mi = m.getMetallicRoughnessTextureInfo();
          mi.setWrapS(wrapS).setWrapT(wrapT).setMagFilter(9729).setMinFilter(9987);
        }
        return {
          mat: m,
          items: [],
          needUV: true,
          needColor: true,
          needAlphaColor: isBlend,
          triplanarScale: 0,
          spatialSplit: true,
        };
      });
      bkt.items.push(ex);
    } else {
      // Rare emissive / special material: keep as-is, still merge primitives sharing exact same mat
      const key = `raw:${mat.getName()}:${Math.round(em[0] * 100)}_${Math.round(em[1] * 100)}_${Math.round(em[2] * 100)}:${ds ? 1 : 0}`;
      ex.bakeColor = [1, 1, 1, 1];
      const bkt = getOrMakeBucket(key, () => ({
        mat,
        items: [],
        needUV: !!bct || !!nt || !!emt,
        needColor: false,
        needAlphaColor: false,
        triplanarScale: 0,
        spatialSplit: false,
      }));
      bkt.items.push(ex);
    }
  }

  // 6. Dispose old static nodes and attach clean flat merged meshes under `campus-opt-static`
  const disposeTree = (node) => {
    for (const ch of [...node.listChildren()]) disposeTree(ch);
    const mesh = node.getMesh();
    node.dispose();
    if (mesh && mesh.listParents().length === 0) mesh.dispose();
  };
  for (const top of staticTopNodes) disposeTree(top);

  const staticGroup = doc.createNode("campus-opt-static");
  scene.addChild(staticGroup);

  let mergedMeshCount = 0;
  let mergedPrimCount = 0;
  for (const bkt of bucketMap.values()) {
    const prims = buildMergedPrimitives(doc, buffer, bkt.mat, bkt.items, {
      needUV: bkt.needUV,
      needColor: bkt.needColor,
      needAlphaColor: bkt.needAlphaColor,
      triplanarScale: bkt.triplanarScale,
      spatialSplit: bkt.spatialSplit,
    });
    for (let i = 0; i < prims.length; i++) {
      const mName = `${bkt.mat.getName() || "mesh"}${prims.length > 1 ? `-q${i}` : ""}`;
      const mesh = doc.createMesh(mName).addPrimitive(prims[i]);
      const node = doc.createNode(mName).setMesh(mesh);
      staticGroup.addChild(node);
      mergedMeshCount++;
      mergedPrimCount++;
    }
  }

  // Cleanup temp directory
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}

  // Final dedup & prune unused resources
  await doc.transform(dedup(), prune());

  console.log(
    `[optimize] ${Date.now() - tStart}ms | atlased ${atlasCandidates.length} textures into ${atlasPages.length} pages | ` +
    `merged ${extracted.length} prims -> ${mergedPrimCount} prims (${mergedMeshCount} meshes, ${root.listMaterials().length} mats, ${root.listTextures().length} webp textures)`,
  );
}
