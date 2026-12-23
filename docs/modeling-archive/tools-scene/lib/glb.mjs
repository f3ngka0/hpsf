// tools/scene/lib/glb.mjs
// three.js BufferGeometry -> gltf-transform primitives, materials, textures, nodes.
// All geometry is built in WORLD coordinates (metres, +x east, +y up, -z north);
// parts are appended as named nodes under a region group so QA / assembly stays readable.

import * as THREE from "three";
import fs from "node:fs";

const WHITE = [1, 1, 1];

// ---------------------------------------------------------------- color ----
// Colors are given in sRGB (hex string / 0xRRGGBB / [r,g,b] 0..1) and converted
// to linear baseColorFactor as glTF expects.
export function linearRGB(color) {
  const c = new THREE.Color();
  if (typeof color === "string") c.setStyle(color, THREE.SRGBColorSpace);
  else if (typeof color === "number") c.setHex(color, THREE.SRGBColorSpace);
  else c.setRGB(color[0], color[1], color[2], THREE.SRGBColorSpace);
  return [c.r, c.g, c.b];
}

// -------------------------------------------------------------- context ----
export function createContext(doc, { bufferName = "region-geometry" } = {}) {
  const root = doc.getRoot();
  const scene = root.listScenes()[0] ?? doc.createScene("Scene");
  // GLB allows a single binary chunk: reuse the first buffer (legacy), keep images/accessors together.
  const buffer = root.listBuffers()[0] ?? doc.createBuffer(bufferName);
  return {
    doc,
    root,
    scene,
    buffer,
    materialCache: new Map(),
    textureCache: new Map(),
    stats: { nodes: 0, primitives: 0, triangles: 0, materials: 0, textures: 0 },
  };
}

// --------------------------------------------------------------- texture ---
export function texture(ctx, file, { name, mime } = {}) {
  const abs = file;
  const key = abs;
  if (ctx.textureCache.has(key)) return ctx.textureCache.get(key);
  const bytes = fs.readFileSync(abs);
  const ext = (mime ?? guessMime(abs)).toLowerCase();
  const tex = ctx.doc
    .createTexture(name ?? sanitizeName(abs.split(/[\\/]/).pop()))
    .setImage(new Uint8Array(bytes))
    .setMimeType(ext);
  ctx.textureCache.set(key, tex);
  ctx.stats.textures++;
  return tex;
}

// glTF wrap/filter enums are numeric (TextureInfo.WrapMode / MinFilter).
const WRAP_CODES = { REPEAT: 10497, CLAMP_TO_EDGE: 33071, MIRRORED_REPEAT: 33648 };
const MAG_LINEAR = 9729, MIN_LINEAR_MIPMAP_LINEAR = 9987;

function guessMime(p) {
  const e = p.split(".").pop().toLowerCase();
  if (e === "png") return "image/png";
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "webp") return "image/webp";
  throw new Error(`unsupported texture type ${p}`);
}

export function sanitizeName(s) {
  return String(s).replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 60);
}

// -------------------------------------------------------------- material ---
/**
 * material(ctx, name, opts)
 *  color/emissive: sRGB hex/array; roughness, metalness (0..1), opacity,
 *  map: png path, mapRepeat: [su,sv] (texture is REPEAT), emissive, doubleSided,
 *  alphaMode: "BLEND" | "MASK" | null.
 */
export function material(ctx, name, opts = {}) {
  const key = JSON.stringify([name, opts]);
  if (ctx.materialCache.has(key)) return ctx.materialCache.get(key);
  const m = ctx.doc.createMaterial(name);
  const rgb = linearRGB(opts.color ?? WHITE);
  const alpha = opts.opacity ?? 1;
  m.setBaseColorFactor([rgb[0], rgb[1], rgb[2], alpha]);
  m.setRoughnessFactor(clamp01(opts.roughness ?? 0.8));
  m.setMetallicFactor(clamp01(opts.metalness ?? 0));
  if (opts.emissive) {
    const e = linearRGB(opts.emissive);
    const strength = opts.emissiveStrength ?? 1;
    m.setEmissiveFactor([e[0] * strength, e[1] * strength, e[2] * strength]);
  }
  if (opts.doubleSided) m.setDoubleSided(true);
  if (opts.alphaMode) m.setAlphaMode(opts.alphaMode);
  else if (alpha < 1) m.setAlphaMode("BLEND");
  if (opts.alphaCutoff !== undefined) m.setAlphaCutoff(opts.alphaCutoff);
  if (opts.map) {
    m.setBaseColorTexture(texture(ctx, opts.map));
    const info = m.getBaseColorTextureInfo();
    const wrap = WRAP_CODES[opts.wrap ?? "REPEAT"] ?? WRAP_CODES.REPEAT;
    info.setWrapS(wrap).setWrapT(wrap).setMagFilter(MAG_LINEAR).setMinFilter(MIN_LINEAR_MIPMAP_LINEAR);
  }
  if (opts.normalMap) {
    m.setNormalTexture(texture(ctx, opts.normalMap));
    if (opts.normalScale !== undefined) m.setNormalScale(opts.normalScale);
    const info = m.getNormalTextureInfo();
    const wrap = WRAP_CODES[opts.wrap ?? "REPEAT"] ?? WRAP_CODES.REPEAT;
    info.setWrapS(wrap).setWrapT(wrap).setMagFilter(MAG_LINEAR).setMinFilter(MIN_LINEAR_MIPMAP_LINEAR);
  }
  if (opts.roughnessMap) {
    m.setMetallicRoughnessTexture(texture(ctx, opts.roughnessMap));
    const info = m.getMetallicRoughnessTextureInfo();
    const wrap = WRAP_CODES[opts.wrap ?? "REPEAT"] ?? WRAP_CODES.REPEAT;
    info.setWrapS(wrap).setWrapT(wrap).setMagFilter(MAG_LINEAR).setMinFilter(MIN_LINEAR_MIPMAP_LINEAR);
  }
  ctx.materialCache.set(key, m);
  ctx.stats.materials++;
  return m;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// -------------------------------------------------------------- geometry ---
// Every helper returns a three.js BufferGeometry positioned/rotated into world space.

/** Bake transform into geometry: scale -> rotateZ/X/Y -> translate. */
export function place(geometry, { x = 0, y = 0, z = 0, rotX = 0, rotY = 0, rotZ = 0, scale = 1 } = {}) {
  if (scale !== 1) geometry.scale(scale, scale, scale);
  if (rotX) geometry.rotateX(rotX);
  if (rotY) geometry.rotateY(rotY);
  if (rotZ) geometry.rotateZ(rotZ);
  geometry.translate(x, y, z);
  return geometry;
}

export function scaleUV(geometry, su = 1, sv = su) {
  if (su === 1 && sv === 1) return geometry;
  const uv = geometry.getAttribute("uv");
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geometry;
}

/**
 * glTF textures have v=0 at the TOP row of the image (three's GLTFLoader sets flipY=false),
 * while three's PlaneGeometry has v=0 at the bottom edge. For text/sign textures that must
 * read upright, flip V (or generate a pre-flipped image).
 */
export function flipUV(geometry, { u = false, v = false } = {}) {
  const uv = geometry.getAttribute("uv");
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i), y = uv.getY(i);
    uv.setXY(i, u ? 1 - x : x, v ? 1 - y : y);
  }
  uv.needsUpdate = true;
  return geometry;
}

export const G = {
  /** Axis-aligned box; (x,y,z) is the CENTER of the box. */
  box(w, h, d, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Cylinder, (x,y,z) = base center when base=true (default), else center. */
  cylinder(rTop, rBottom, h, o = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, o.radialSegments ?? 20, 1, !!o.openEnded);
    if (o.base !== false) g.translate(0, h / 2, 0);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Tube through given points [[x,y,z],...]. */
  tube(points, radius, o = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), !!o.closed, o.curveType ?? "catmullrom", o.tension ?? 0.5);
    const g = new THREE.TubeGeometry(curve, o.tubularSegments ?? Math.max(16, points.length * 8), radius, o.radialSegments ?? 8, !!o.closed);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Lathe (profile in x/y, revolved around local Y), can be positioned. */
  lathe(points, o = {}) {
    const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), o.segments ?? 24, o.phiStart ?? 0, o.phiLength ?? Math.PI * 2);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Flat plane in XY (u=v=world x/y) then rotated; default faces +z. uv 0..1. */
  plane(w, h, o = {}) {
    const g = new THREE.PlaneGeometry(w, h, o.segmentsX ?? 1, o.segmentsY ?? 1);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    if (o.uvFlipV) flipUV(g, { v: true });
    return place(g, o);
  },
  /** Arbitrary 2D shape filled in plane (u,v) -> world x/y, then rotated/placed. */
  shape(shape, o = {}) {
    const g = new THREE.ShapeGeometry(shape, o.curveSegments ?? 24);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Shape extruded along its local +z; world placement via node/place. */
  extrude(shape, o = {}) {
    const depth = o.depth ?? 0.2;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: !!o.bevelEnabled,
      bevelThickness: o.bevelThickness ?? 0.02,
      bevelSize: o.bevelSize ?? 0.02,
      bevelSegments: o.bevelSegments ?? 1,
      curveSegments: o.curveSegments ?? 24,
      steps: 1,
    });
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /**
   * Facade extrusion: 2D shape in (u,v) where u -> world z, v -> world y,
   * extruded towards -x, so the front cap sits at world x = xFace.
   * Local shape (0,y) is world z = zOffset.
   */
  facade(shape, o = {}) {
    const depth = o.depth ?? 1;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: !!o.bevelEnabled,
      bevelThickness: o.bevelThickness ?? 0.02,
      bevelSize: o.bevelSize ?? 0.02,
      bevelSegments: o.bevelSegments ?? 1,
      curveSegments: o.curveSegments ?? 32,
      steps: 1,
    });
    // shape x -> world z ; extrude z -> world -x
    g.rotateY(-Math.PI / 2);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    g.translate(o.xFace ?? 0, 0, o.zBase ?? 0);
    if (o.yBase) g.translate(0, o.yBase, 0);
    return g;
  },
  /** Torus in XY plane facing +z (rotate with rotY/rotX to face a wall). */
  torus(radius, tube, o = {}) {
    const g = new THREE.TorusGeometry(radius, tube, o.radialSegments ?? 8, o.tubularSegments ?? 36, o.arc ?? Math.PI * 2);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /** Sphere centred at (x,y,z). */
  sphere(radius, o = {}) {
    const g = new THREE.SphereGeometry(radius, o.widthSegments ?? 18, o.heightSegments ?? 12);
    scaleUV(g, o.uvScale ?? 1, o.uvScaleV ?? o.uvScale ?? 1);
    return place(g, o);
  },
  /**
   * 垂直棱柱：shape 在 (u,v)=(世界 x, 世界 z) 平面，沿 y 从 0 挤到 height。
   * 用于带切角的塔楼平面轮廓。
   */
  prism(shape, height, o = {}) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: o.curveSegments ?? 8, steps: 1 });
    g.rotateX(Math.PI / 2); // 挤出方向 +z -> +y? rotateX(+90): z -> -y，故先到 -y 再抬升
    g.translate(0, height, 0);
    return place(g, o);
  },
};

// ------------------------------------------------------------- assembly ----
function ensureIndex(geometry) {
  if (geometry.getIndex()) return geometry;
  const count = geometry.getAttribute("position").count;
  const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  for (let i = 0; i < count; i++) arr[i] = i;
  geometry.setIndex(new THREE.BufferAttribute(arr, 1));
  return geometry;
}

function accessor(ctx, name, type, array) {
  return ctx.doc.createAccessor(name).setType(type).setArray(array).setBuffer(ctx.buffer);
}

function toFloat32(attr) {
  if (attr.array instanceof Float32Array && !attr.normalized) return attr.array;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) {
    for (let k = 0; k < attr.itemSize; k++) {
      let v = attr.getComponent(i, k);
      if (attr.normalized) v = attr.array instanceof Int16Array ? v / 32767 : attr.array instanceof Int8Array ? v / 127 : v;
      out[i * attr.itemSize + k] = v;
    }
  }
  return out;
}

/**
 * Converts a three.js BufferGeometry into a gltf-transform primitive.
 * Guarantees POSITION/NORMAL/UV(float32) + indices and a material.
 */
export function makeAttributeAccessors(ctx, geometry, name, mat = null) {
  ensureIndex(geometry);
  const posAttr = geometry.getAttribute("position");
  if (!posAttr) throw new Error(`geometry ${name} has no position attribute`);
  const pos = toFloat32(posAttr);
  let normalAttr = geometry.getAttribute("normal");
  if (!normalAttr) {
    geometry.computeVertexNormals();
    normalAttr = geometry.getAttribute("normal");
  }
  const nrm = toFloat32(normalAttr);
  const uvAttr = geometry.getAttribute("uv");
  let uv = uvAttr ? toFloat32(uvAttr) : null;
  if (!uv && mat?.getBaseColorTexture?.()) {
    // side walls of extrusions may still need UVs; fall back to zeros (colour factor only)
    console.warn(`[glb] geometry ${name} has no UV but material has a texture; using zero UVs`);
    uv = new Float32Array(posAttr.count * 2);
  }
  const out = {
    position: accessor(ctx, `${name}-pos`, "VEC3", pos),
    normal: accessor(ctx, `${name}-nrm`, "VEC3", nrm),
    uv: uv ? accessor(ctx, `${name}-uv`, "VEC2", uv) : null,
    count: posAttr.count,
  };
  const colorAttr = geometry.getAttribute("color");
  if (colorAttr) out.color = accessor(ctx, `${name}-color`, "VEC3", toFloat32(colorAttr));
  return out;
}

function primitiveFromAccessors(ctx, attrs, mat, indices) {
  const prim = ctx.doc.createPrimitive().setMaterial(mat).setIndices(indices);
  prim.setAttribute("POSITION", attrs.position);
  prim.setAttribute("NORMAL", attrs.normal);
  if (attrs.uv) prim.setAttribute("TEXCOORD_0", attrs.uv);
  if (attrs.color) prim.setAttribute("COLOR_0", attrs.color);
  return prim;
}

export function primitive(ctx, geometry, mat, { name = "part" } = {}) {
  const attrs = makeAttributeAccessors(ctx, geometry, name);
  const index = geometry.getIndex();
  const idxArr = index.array instanceof Uint32Array ? new Uint32Array(index.array) : new Uint16Array(index.array);
  const prim = primitiveFromAccessors(ctx, attrs, mat, accessor(ctx, `${name}-idx`, "SCALAR", idxArr));
  ctx.stats.primitives++;
  ctx.stats.triangles += idxArr.length / 3;
  return prim;
}

/**
 * 多材质图元：ExtrudeGeometry 等自带 groups（0=端盖 1=侧壁），
 * 每个 group 生成一个 primitive，共享同一份顶点 accessor，避免数据膨胀。
 * materials: 按 group.materialIndex 取，缺省用 materials[0]。
 */
export function addPartMulti(ctx, parent, name, geometry, materials) {
  ensureIndex(geometry);
  const attrs = makeAttributeAccessors(ctx, geometry, name);
  const idx = geometry.getIndex();
  const groups = geometry.groups && geometry.groups.length
    ? geometry.groups
    : [{ start: 0, count: idx.count, materialIndex: 0 }];
  const mesh = ctx.doc.createMesh(`${name}-mesh`);
  for (const [gi, g] of groups.entries()) {
    const mat = materials[g.materialIndex] ?? materials[0];
    const sub = idx.array.slice(g.start, g.start + g.count);
    const subArr = sub instanceof Uint32Array ? new Uint32Array(sub) : new Uint16Array(sub);
    const prim = primitiveFromAccessors(ctx, attrs, mat, accessor(ctx, `${name}-idx-${gi}`, "SCALAR", subArr));
    mesh.addPrimitive(prim);
    ctx.stats.primitives++;
    ctx.stats.triangles += subArr.length / 3;
  }
  const node = ctx.doc.createNode(name).setMesh(mesh);
  parent.addChild(node);
  ctx.stats.nodes++;
  return node;
}

/** Add one node with one mesh primitive. Geometry stays in world space. */
export function addPart(ctx, parent, name, geometry, mat) {
  return addPartMulti(ctx, parent, name, geometry, [mat]);
}

/** Convenience: create a group node under parent (or scene root). */
export function group(ctx, name, parent = ctx.scene) {
  const node = ctx.doc.createNode(name);
  parent.addChild(node);
  ctx.stats.nodes++;
  return node;
}

/** Add several geometries sharing one material as separate named nodes. */
export function addParts(ctx, parent, prefix, material, geometries) {
  return geometries.map((g, i) => addPart(ctx, parent, `${prefix}-${i + 1}`, g, material));
}

// ------------------------------------------------------ legacy material -----
/**
 * 复用 legacy GLB 里的真材质（含 baseColorTexture / wrap / UV set）。
 * 默认在同一 Document 内克隆（贴图按引用共享，不重复打包）；跨 Document 时按图像字节复制。
 * 用法：copyLegacyMaterial(doc, doc, "gate-marble", "gate2-marble", { roughness: 0.75 })
 */
export function copyLegacyMaterial(doc, legacyDoc, oldName, newName, opts = {}) {
  const srcRoot = (legacyDoc ?? doc).getRoot();
  const src = srcRoot.listMaterials().find((m) => m.getName() === oldName);
  if (!src) {
    console.warn(`[glb] legacy material "${oldName}" not found`);
    return null;
  }
  let mat;
  if ((legacyDoc ?? doc) === doc) {
    mat = src.clone().setName(newName);
  } else {
    mat = doc.createMaterial(newName);
    mat.setBaseColorFactor(src.getBaseColorFactor());
    mat.setRoughnessFactor(src.getRoughnessFactor());
    mat.setMetallicFactor(src.getMetallicFactor());
    mat.setEmissiveFactor(src.getEmissiveFactor());
    mat.setAlphaMode(src.getAlphaMode());
    mat.setDoubleSided(src.getDoubleSided());
    const tex = src.getBaseColorTexture();
    const info = src.getBaseColorTextureInfo();
    if (tex && tex.getImage()) {
      const t = doc
        .createTexture(`${newName}-base`)
        .setImage(new Uint8Array(tex.getImage()))
        .setMimeType(tex.getMimeType() ?? "image/png");
      mat.setBaseColorTexture(t);
      if (info) mat.getBaseColorTextureInfo().setWrapS(info.getWrapS()).setWrapT(info.getWrapT()).setTexCoord(info.getTexCoord());
    }
  }
  if (opts.roughness != null) mat.setRoughnessFactor(opts.roughness);
  if (opts.metalness != null) mat.setMetallicFactor(opts.metalness);
  if (opts.baseColorFactor) mat.setBaseColorFactor(opts.baseColorFactor);
  if (opts.emissiveFactor) mat.setEmissiveFactor(opts.emissiveFactor);
  if (opts.alphaMode) mat.setAlphaMode(opts.alphaMode);
  if (opts.doubleSided != null) mat.setDoubleSided(opts.doubleSided);
  return mat;
}

// ---------------------------------------------------------------- helpers ---
/** Rectangle outline shape (u,v) used with G.facade. */
export function rectShape(u0, v0, u1, v1) {
  const s = new THREE.Shape();
  s.moveTo(u0, v0);
  s.lineTo(u1, v0);
  s.lineTo(u1, v1);
  s.lineTo(u0, v1);
  s.closePath();
  return s;
}

/**
 * Extruded wall with an arched opening: outer rect + arch-shaped hole.
 * (u,v) in metres; arch springs at v=springY with radius r centered on u=centerU.
 */
export function archWallShape({ u0, u1, v0, v1, centerU, springY, radius }) {
  const outer = rectShape(u0, v0, u1, v1);
  const hole = new THREE.Path();
  hole.moveTo(centerU - radius, v0 - 0.001); // start at bottom, just outside outer
  hole.lineTo(centerU - radius, springY);
  hole.absarc(centerU, springY, radius, Math.PI, 0, true);
  hole.lineTo(centerU + radius, v0 - 0.001);
  hole.closePath();
  outer.holes.push(hole);
  return outer;
}

/** A curved arch band shape (like a rainbow) between inner/outer radii. */
export function archBandShape({ centerU, springY, rInner, rOuter, u0, u1, baseV }) {
  const s = new THREE.Shape();
  s.moveTo(centerU - rOuter, baseV);
  s.lineTo(centerU - rInner, baseV);
  s.absarc(centerU, springY, rInner, Math.PI, 0, true);
  s.lineTo(centerU + rOuter, baseV);
  s.absarc(centerU, springY, rOuter, 0, Math.PI, false);
  s.closePath();
  return s;
}

/**
 * 弧形（弓形）拱带的平面轮廓：以内弦 [centerU±halfSpan]、矢高 rise 的段弧为拱腹，
 * 向外加 thickness 厚度的等厚弧带；返回 THREE.Shape（u=世界z，v=世界y），供 G.facade 挤出。
 * 端部落在 springY 水平线上，便于与墩身/墙体拼接。
 */
export function segmentalArchBandShape({ centerU, halfSpan, springY, rise, thickness = 0.5 }) {
  const rInner = (halfSpan * halfSpan + rise * rise) / (2 * rise);
  const cy = springY + rise - rInner; // 圆心 y
  const chord = springY - cy; // 弦到圆心的高差
  const rOuter = rInner + thickness;
  if (rOuter * rOuter < chord * chord) throw new Error("arch thickness too small");
  const outerHalf = Math.sqrt(rOuter * rOuter - chord * chord);
  const aIn0 = Math.atan2(chord, -halfSpan);
  const aIn1 = Math.atan2(chord, halfSpan);
  const aOut0 = Math.atan2(chord, outerHalf);
  const aOut1 = Math.atan2(chord, -outerHalf);
  const s = new THREE.Shape();
  s.moveTo(centerU - outerHalf, springY);
  s.lineTo(centerU - halfSpan, springY);
  s.absarc(centerU, cy, rInner, aIn0, aIn1, true);
  s.lineTo(centerU + outerHalf, springY);
  s.absarc(centerU, cy, rOuter, aOut0, aOut1, false);
  s.closePath();
  return { shape: s, rInner, rOuter, cy, outerHalf, innerHalf: halfSpan };
}

/** 拱带外弧到顶部水平线之间的拱肩墙轮廓（下边界为外弧，上边界 y=topY）。 */
export function archSpandrelShape({ centerU, halfSpan, springY, rise, thickness = 0.5, topY, sidePad = 0 }) {
  const { rOuter, cy, outerHalf } = segmentalArchBandShape({ centerU, halfSpan, springY, rise, thickness });
  const chord = springY - cy;
  const aOut0 = Math.atan2(chord, outerHalf);
  const aOut1 = Math.atan2(chord, -outerHalf);
  const z0 = centerU - outerHalf - sidePad;
  const z1 = centerU + outerHalf + sidePad;
  const s = new THREE.Shape();
  s.moveTo(z0, topY);
  s.lineTo(z0, springY);
  s.lineTo(centerU - outerHalf, springY);
  s.absarc(centerU, cy, rOuter, aOut1, aOut0, true); // 从左侧到右侧，经过拱顶
  s.lineTo(z1, springY);
  s.lineTo(z1, topY);
  s.closePath();
  return s;
}

/** Rounded rectangle path for plaques. */
export function roundedRectPath(u0, v0, u1, v1, r) {
  const p = new THREE.Path();
  p.moveTo(u0 + r, v0);
  p.lineTo(u1 - r, v0);
  p.absarc(u1 - r, v0 + r, r, -Math.PI / 2, 0, false);
  p.lineTo(u1, v1 - r);
  p.absarc(u1 - r, v1 - r, r, 0, Math.PI / 2, false);
  p.lineTo(u0 + r, v1);
  p.absarc(u0 + r, v1 - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(u0, v0 + r);
  p.absarc(u0 + r, v0 + r, r, Math.PI, Math.PI * 1.5, false);
  p.closePath();
  return p;
}

export { THREE };
