// tools/scene/regions/palms.mjs
// 全局 hero 棕榈：按 data/campus.js plants 的 coconut 世界坐标重生成视觉（data 不动）。
// 单株：粗干（根盘/每 0.3m 环状叶痕/干顶冠基）+ 24~30 片拱形羽状叶 + 2~3 片枯叶；单株 < 9k tri。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decode } from "../data/campus-codec.mjs";
import { G, addPart, addPartMulti, material, THREE } from "../lib/glb.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(HERE, "../../../data/campus.js");

export const REGION = {
  id: "palms",
  anchor: [0, 0, 0],
  // legacy 烘焙棕榈是 planting 合并网格里的 8 个 palm13-* 材质图元（16 prims / 131k tris），
  // 只删这些图元，保留同节点里其它乔木/灌木。
  legacyStripPrimitives: [
    {
      node: "planting",
      materials: [
        "palm13-trunk", "palm13-scar", "palm13-sheath", "palm13-rachis",
        "palm13-leaf-light", "palm13-leaf", "palm13-old-leaf", "palm13-leaf-dark",
      ],
    },
  ],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let PLANTS = null;
function plants() {
  if (!PLANTS) {
    const { data } = decode(DATA_FILE);
    PLANTS = (data.plants || []).filter((p) => (p.kind || p.displayKind) === "coconut" && Array.isArray(p.position));
  }
  return PLANTS;
}

// ---- geometry builders -----------------------------------------------------
// 干：Lathe 剖面，半径随高度收分；每 0.3m 一个“凸-凹”环状叶痕。
function trunkGeometry(h, r0, rTop) {
  const pts = [];
  const band = 0.3;
  for (let y = 0; y <= h + 1e-6; y += band / 2) {
    const t = clamp(y / h, 0, 1);
    // 基部根盘放大，顶部略收
    const flare = y < 0.35 ? (1.42 - 0.42 * (y / 0.35)) : 1;
    const base = (r0 + (rTop - r0) * t) * flare;
    const phase = (y % band) / band;
    const notch = phase < 0.42 ? 0.014 : -0.006;
    pts.push([Math.max(0.06, base + notch), y]);
  }
  return G.lathe(pts, { segments: 7, uvScale: 1.2, uvScaleV: 3 });
}

function rootGeometry(radius) {
  return G.cylinder(radius * 0.8, radius * 1.18, 0.22, { radialSegments: 9 });
}

// 冠基：干顶的叶鞘球
function crownBaseGeometry(r) {
  return G.cylinder(r * 0.82, r * 1.05, 0.5, { radialSegments: 8 });
}

function crownCenterY(h) {
  return h - 0.12;
}

function frondPoint(span, crownY, angle, t, arch = 0.5, droop = 0.55) {
  const ux = Math.cos(angle), uz = Math.sin(angle);
  const r = span * (0.14 + 0.86 * t);
  const y = crownY + arch * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.5) - droop * t * t;
  return [ux * r, y, uz * r, ux, uz];
}

// 一片羽状叶 = 沿弯曲叶轴的两排 leaflets；每个 leaflets 一个窄四边形（2 tri）。
// 把整株所有叶子按材质聚合到 3 个 BufferGeometry（浅/中/深三色），减少 prim。
function buildFronds(R, crownY, frondCount, seed) {
  const light = { positions: [], uvs: [], indices: [] };
  const mid = { positions: [], uvs: [], indices: [] };
  const dark = { positions: [], uvs: [], indices: [] };
  const pairsPerSide = 22; // 每侧 22 片 leaflets（共 44）
  const innerKeys = 7; // 内层 7 片直立
  const w = 0.055; // 叶宽 5.5cm
  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + seed;
    const bucket = [light, mid, dark][f % 3];
    const isInner = f < innerKeys;
    const Lr = isInner ? R * 0.34 : R * 0.6; // 叶轴水平伸出
    const baseLen = isInner ? R * 0.48 : R * 0.68; // 叶片总长（冠幅的另一半）
    const spread = isInner ? 0.5 : 0.3;
    for (let i = 0; i < pairsPerSide; i++) {
      const t = 0.06 + 0.9 * (i / (pairsPerSide - 1));
      const radial = 0.1 * R + t * Lr;
      const ry = isInner
        ? crownY + 0.55 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5)
        : crownY + 0.34 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5) - 1.15 * t * t;
      for (const side of [1, -1]) {
        const len = baseLen * (1 - 0.28 * t);
        const ux = Math.cos(angle), uz = Math.sin(angle);
        // leaf 方向 = 叶轴外法向 + 侧向张开 + 垂直俯仰
        const hx = ux * Math.cos(spread) - uz * side * Math.sin(spread);
        const hz = uz * Math.cos(spread) + ux * side * Math.sin(spread);
        const baseX = ux * radial, baseZ = uz * radial;
        const py = isInner ? (0.35 + 0.5 * t) : -(0.18 + 0.62 * t) * (R / 1.8);
        const tipX = baseX + hx * len, tipZ = baseZ + hz * len;
        const tipY = ry + py;
        // 宽度方向（水平面内垂直叶片方向）
        const wx = -hz, wz = hx;
        const hw = w / 2, tw = w / 3;
        const verts = [
          [baseX - wx * hw, ry + 0.002, baseZ - wz * hw],
          [baseX + wx * hw, ry + 0.002, baseZ + wz * hw],
          [tipX + wx * tw, tipY, tipZ + wz * tw],
          [tipX - wx * tw, tipY, tipZ - wz * tw],
        ];
        const b = bucket.positions.length / 3;
        bucket.positions.push(...verts[0], ...verts[1], ...verts[2], ...verts[3]);
        bucket.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
        bucket.indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }
  }
  return [light, mid, dark].map((b) => {
    if (!b.positions.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uvs, 2));
    g.setIndex(b.indices);
    g.computeVertexNormals();
    return g;
  });
}

// 2~3 片枯叶：从冠基向下垂的黄褐色长条
function buildDeadFronds(span, crownY, count, seed) {
  const pos = [], uv = [], idx = [];
  for (let d = 0; d < count; d++) {
    const angle = (d / count) * Math.PI * 2 + seed * 1.7;
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const w0 = 0.16, w1 = 0.05;
    const r = span * 0.92;
    const p0 = [ux * span * 0.16, crownY - 0.25, uz * span * 0.16];
    const p1 = [ux * r, crownY - 1.15, uz * r];
    const b = pos.length / 3;
    pos.push(
      p0[0] - uz * w0, p0[1], p0[2] + ux * w0,
      p0[0] + uz * w0, p0[1], p0[2] - ux * w0,
      p1[0] + uz * w1, p1[1], p1[2] - ux * w1,
      p1[0] - uz * w1, p1[1], p1[2] + ux * w1,
    );
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function build(doc, ctx, regionNode) {
  const bark = material(ctx, "palm-bark", {
    color: "#6f5a45",
    roughness: 0.95,
    map: path.join(HERE, "../assets/photo-tex/palm_bark.jpg"),
    mapRepeat: [1.4, 8],
  });
  const leafLight = material(ctx, "palm-leaf-light", { color: "#8fbf63", roughness: 0.85, doubleSided: true });
  const leafMid = material(ctx, "palm-leaf", { color: "#5f9648", roughness: 0.85, doubleSided: true });
  const leafDark = material(ctx, "palm-leaf-dark", { color: "#3f7237", roughness: 0.85, doubleSided: true });
  const leafDead = material(ctx, "palm-leaf-dead", { color: "#97743d", roughness: 0.95, doubleSided: true });

  const stats = { palms: 0, tris: 0 };
  for (const p of plants()) {
    const [x, z] = p.position;
    const h = clamp(Number(p.height) || 10, 2.4, 22);
    const prof = p.palmProfile || {};
    const r0 = clamp(Number(prof.trunkRadius) || 0.225, 0.2, 0.25);
    const span = clamp(Number(p.crownRadius) || 3.5, 3.4, 3.8) / 2;
    const fronds = clamp(Math.round(Number(prof.frondCount) || 30), 28, 32);
    const seed = Number(prof.seed || 0) % 1000 / 1000 * Math.PI * 2;

    const node = doc.createNode(`palm-hero-${p.id || stats.palms}`);
    node.setTranslation([x, 0, z]);
    regionNode.addChild(node);
    ctx.stats.nodes++;

    addPart(ctx, node, "trunk", trunkGeometry(h, r0, r0 * 0.72), bark);
    addPart(ctx, node, "root", rootGeometry(r0), bark);
    addPart(ctx, node, "crown-base", crownBaseGeometry(r0), bark);
    const crownY = crownCenterY(h);
    const [gl, gm, gd] = buildFronds(span, crownY, fronds, seed);
    if (gl) addPart(ctx, node, "frond-light", gl, leafLight);
    if (gm) addPart(ctx, node, "frond-mid", gm, leafMid);
    if (gd) addPart(ctx, node, "frond-dark", gd, leafDark);
    addPart(ctx, node, "frond-dead", buildDeadFronds(span, crownY, 3, seed), leafDead);
    stats.palms++;
  }
  console.log(`[palms] ${stats.palms} coconut palms rebuilt from data plants, tris ≈ ${ctx.stats.triangles}`);
  return stats;
}
