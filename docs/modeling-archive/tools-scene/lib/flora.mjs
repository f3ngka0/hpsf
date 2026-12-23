// tools/scene/lib/flora.mjs
// 高品质写实植物几何生成器（真叶透明镂空卡片簇 + 球面柔和法线，彻底告别塑料球与粘液感）
import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, addPart, material, THREE } from "./glb.mjs";

const FLORA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/flora");
const FLORA_TEX = (n) => path.join(FLORA_DIR, n);

/** 获取共享的透明镂空真叶卡片材质（按 ctx 缓存，三档自然阳光明暗色阶） */
export function getFloraCardMats(ctx, kind = "broadleaf") {
  const mapFile = FLORA_TEX(`leaf_${kind}.png`);
  const nrmFile = FLORA_TEX(`leaf_${kind}_normal.png`);
  const common = {
    map: mapFile,
    normalMap: nrmFile,
    normalScale: 0.65,
    wrap: "CLAMP_TO_EDGE",
    alphaMode: "MASK",
    alphaCutoff: 0.42,
    doubleSided: true,
    roughness: 0.72,
    metalness: 0.0,
  };
  return {
    light: material(ctx, `flora-card-${kind}-l`, { ...common, color: "#ffffff" }),
    mid: material(ctx, `flora-card-${kind}-m`, { ...common, color: "#eaf4db" }),
    dark: material(ctx, `flora-card-${kind}-d`, { ...common, color: "#cfe0ba" }),
  };
}

/**
 * 在指定枝簇空间内生成多片微拱、多角度交错的真叶卡片（2x2 拱形网格），
 * 顶点法线按树冠球心柔和外指，消除交叉平面的明暗硬缝，兼顾航拍饱满度与人眼近景透叶细节。
 */
export function makeLeafCardCluster(cx, cy, cz, rx, ry, rz, {
  cards = 8,
  rng,
  crownCenter = [cx, cy - ry * 0.4, cz],
  droop = false,
  cardScale = 1.18,
} = {}) {
  const pos = [];
  const norm = [];
  const uv = [];
  const idx = [];
  const [ccx, ccy, ccz] = crownCenter;
  const _rng = rng || makeRng(Math.floor(Math.abs(cx * 97 + cz * 131)) + 7);

  for (let c = 0; c < cards; c++) {
    // 前 45% 为略微拱起的水平/斜倾伞面卡（保证高空俯视不透空），后 55% 为交错斜立侧向卡（保证人眼视角叶影错落）
    const isUmbrella = !droop && c < Math.ceil(cards * 0.45);
    const a = (c / cards) * Math.PI * 2 + (_rng() - 0.5) * 0.7;
    const radF = 0.15 + _rng() * 0.62;
    const ox = cx + Math.cos(a) * rx * radF;
    const oz = cz + Math.sin(a) * rz * radF;
    const oy = cy + (_rng() - 0.48) * ry * (isUmbrella ? 0.85 : 1.05);

    const w = (Math.max(rx, rz) * (0.95 + _rng() * 0.35)) * cardScale;
    const h = (droop ? Math.max(ry * 1.45, rx * 0.95) : w * (0.86 + _rng() * 0.24));

    const yaw = a + (_rng() - 0.5) * 1.1;
    let pitch;
    if (droop) pitch = 0.22 + (_rng() - 0.5) * 0.38; // 垂柳叶簇自然下垂斜角
    else if (isUmbrella) pitch = Math.PI * 0.5 + (_rng() - 0.5) * 0.52;
    else pitch = 0.45 + (_rng() - 0.5) * 0.55;
    const roll = (_rng() - 0.5) * 0.85;

    const eu = new THREE.Euler(pitch, yaw, roll, "YXZ");
    const q = new THREE.Quaternion().setFromEuler(eu);
    const vTmp = new THREE.Vector3();
    const base = pos.length / 3;
    const arch = Math.min(w, h) * 0.14;

    // 5 顶点 4 三角微拱伞面卡（中心微隆起 + 四角展开，体积与面数减半且保留立体弧度）
    const corners = [
      [-0.5 * w, 0.5 * h, -arch * 0.35, 0, 0],
      [0.5 * w, 0.5 * h, -arch * 0.35, 1, 0],
      [0.5 * w, -0.5 * h, -arch * 0.35, 1, 1],
      [-0.5 * w, -0.5 * h, -arch * 0.35, 0, 1],
      [0, 0, arch * 0.42, 0.5, 0.5],
    ];
    for (let ci = 0; ci < 5; ci++) {
      const [lx, ly, lz, tu, tv] = corners[ci];
      vTmp.set(lx, ly, lz).applyQuaternion(q);
      const wx = ox + vTmp.x, wy = oy + vTmp.y, wz = oz + vTmp.z;
      pos.push(wx, wy, wz);
      uv.push(tu, tv);
      let nx = wx - ccx, ny = (wy - ccy) * 1.15 + 0.55, nz = wz - ccz;
      const nl = Math.hypot(nx, ny, nz) || 1;
      norm.push(nx / nl, ny / nl, nz / nl);
    }
    const cIdx = base + 4;
    idx.push(base, base + 3, cIdx, base + 3, base + 2, cIdx, base + 2, base + 1, cIdx, base + 1, base, cIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 合并同材质 BufferGeometry（自动补齐 uv 与 index） */
export function mergeGeos(list) {
  if (!list.length) return null;
  let totalV = 0, totalI = 0;
  for (const g of list) {
    totalV += g.attributes.position.count;
    totalI += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(totalV * 3);
  const norm = new Float32Array(totalV * 3);
  const uv = new Float32Array(totalV * 2);
  const idx = new Uint32Array(totalI);
  let vOff = 0, iOff = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const u = g.attributes.uv ? g.attributes.uv.array : null;
    const vc = g.attributes.position.count;
    pos.set(p, vOff * 3);
    norm.set(n, vOff * 3);
    if (u) uv.set(u, vOff * 2);
    if (g.index) {
      const gi = g.index.array;
      for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
      iOff += gi.length;
    } else {
      for (let k = 0; k < vc; k++) idx[iOff + k] = k + vOff;
      iOff += vc;
    }
    vOff += vc;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** 把非索引几何体按空间位置焊接为共享顶点的索引几何体，彻底消除 Icosahedron 硬棱角 */
function weldGeometry(geom, eps = 1e-4) {
  const posAttr = geom.attributes.position;
  const uvAttr = geom.attributes.uv;
  const inv = 1 / eps;
  const map = new Map();
  const newPos = [];
  const newUv = [];
  const idx = [];
  const srcIdx = geom.index ? geom.index.array : null;
  const count = srcIdx ? srcIdx.length : posAttr.count;
  for (let i = 0; i < count; i++) {
    const vi = srcIdx ? srcIdx[i] : i;
    const px = posAttr.getX(vi), py = posAttr.getY(vi), pz = posAttr.getZ(vi);
    const key = `${Math.round(px * inv)}_${Math.round(py * inv)}_${Math.round(pz * inv)}`;
    let ni = map.get(key);
    if (ni === undefined) {
      ni = newPos.length / 3;
      map.set(key, ni);
      newPos.push(px, py, pz);
      if (uvAttr) newUv.push(uvAttr.getX(vi), uvAttr.getY(vi));
      else newUv.push(0, 0);
    }
    idx.push(ni);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(newPos, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(newUv, 2));
  out.setIndex(idx);
  return out;
}

/** 自然不规则有机叶团/修剪球形灌木（焊接共享顶点 + 树冠球面柔和法线混合，彻底告别硬切面） */
export function organicFoliageGeo(r, {
  x = 0, y = 0, z = 0, scaleX = 1, scaleY = 0.86, scaleZ = 1, amp = 0.18, seed = 1, detail = 1, flatBottom = 0.72,
} = {}) {
  const raw = new THREE.IcosahedronGeometry(r, detail);
  const g = weldGeometry(raw);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const dirs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const len = Math.hypot(px, py, pz) || 1;
    const nx = px / len, ny = py / len, nz = pz / len;
    dirs[i * 3] = nx;
    dirs[i * 3 + 1] = ny;
    dirs[i * 3 + 2] = nz;
    const n1 = Math.sin(nx * 3.7 + seed * 1.3) * Math.cos(ny * 4.1 - seed * 1.9) * Math.sin(nz * 3.9 + seed * 0.7);
    const n2 = Math.cos((nx * 6.3 - nz * 5.7) + seed * 2.7) * Math.sin(ny * 6.1 + seed * 1.1);
    const f = 1.0 + amp * (n1 + 0.45 * n2);
    const yFlat = py < 0 ? flatBottom : 1.0;
    const wx = px * f * scaleX + x;
    const wy = py * f * scaleY * yFlat + y;
    const wz = pz * f * scaleZ + z;
    pos.setXYZ(i, wx, wy, wz);
    // 球面连续 UV，方便精细树叶微凹凸贴图
    uv.setXY(i, Math.atan2(nz, nx) / (Math.PI * 2) + 0.5, ny * 0.5 + 0.5);
  }
  g.computeVertexNormals();
  // 融合 55% 真实曲面平滑法线 + 45% 蓬松树冠朝上球面法线，呈现阳光包裹的层次感
  const nrm = g.attributes.normal;
  for (let i = 0; i < nrm.count; i++) {
    const sx = nrm.getX(i), sy = nrm.getY(i), sz = nrm.getZ(i);
    let rx = dirs[i * 3], ry = dirs[i * 3 + 1] * 0.92 + 0.34, rz = dirs[i * 3 + 2];
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    let bx = sx * 0.55 + rx * 0.45;
    let by = sy * 0.55 + ry * 0.45;
    let bz = sz * 0.55 + rz * 0.45;
    const bl = Math.hypot(bx, by, bz) || 1;
    nrm.setXYZ(i, bx / bl, by / bl, bz / bl);
  }
  return g;
}

/** 校门和椰道共用的弯干与树皮采样。 */
export function photoPalmTrunk({x,z,r,leanX,leanZ,baseY,trunkH,azimuth}) {
  const trunk = new THREE.CylinderGeometry(1,1,trunkH,18,36,true);
  const {position,uv} = trunk.attributes;
  for (let i=0;i<position.count;i++) {
    const t = uv.getY(i);
    const rad = r*(1+0.09*Math.sin(t*Math.PI)-0.28*t+0.46*Math.exp(-42*t));
    const root = Math.sin(uv.getX(i)*Math.PI*12+azimuth)*0.035*Math.exp(-20*t);
    position.setXYZ(i,x+leanX*t*t+(rad+root)*position.getX(i), baseY+t*trunkH,
      z+leanZ*t*t+(rad+root)*position.getZ(i));
    // 原图树干左缘随高度向右倾斜。底部保留深色苔斑，树冠下重复取浅色树皮。
    const v = t < 0.36 ? 0.94 - t*2 : 0.22-0.16*Math.abs(Math.sin((t-0.36)*14));
    const u0 = Math.max(0.06,0.77-v*1.26);
    const u1 = Math.min(0.97,1.48-v*0.7);
    uv.setXY(i,u0+(u1-u0)*Math.abs(Math.sin(uv.getX(i)*Math.PI*2+azimuth)),v);
  }
  trunk.computeVertexNormals();
  return trunk;
}

export function buildRoyalPalmBatch(ctx, parent, namePrefix, palms, M) {
  const trunkGeos = [];
  const shaftGeos = [];
  const frondBuckets = [
    { pos: [], uv: [], idx: [], mat: M.palmLeafLight, name: `${namePrefix}-fronds-light` },
    { pos: [], uv: [], idx: [], mat: M.palmLeafMid, name: `${namePrefix}-fronds-mid` },
    { pos: [], uv: [], idx: [], mat: M.palmLeafDark, name: `${namePrefix}-fronds-dark` },
  ];

  for (const p of palms) {
    const { x, z, h = 14.0, r = 0.34, leanX = 0, leanZ = 0, baseY = 0.12, seed = 1 } = p;
    const rng = makeRng(seed);
    const shaftH = 1.55;
    const trunkH = Math.max(4.0, h - shaftH - 1.5);
    const segs = 5;

    if (p.photoBark) {
      trunkGeos.push(photoPalmTrunk({x,z,r,leanX,leanZ,baseY,trunkH,azimuth:seed*2.4}));
    } else for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const yA = baseY + t0 * trunkH, yB = baseY + t1 * trunkH;
      const radAt = (t) => {
        const flare = t < 0.09 ? 1.36 - t * 4.0 : 1.0;
        const belly = 1.0 + 0.08 * Math.sin(t * Math.PI);
        return r * flare * belly * (1 - 0.26 * t);
      };
      const xA = x + leanX * t0 * t0, zA = z + leanZ * t0 * t0;
      const xB = x + leanX * t1 * t1, zB = z + leanZ * t1 * t1;
      trunkGeos.push(G.cylinder(radAt(t1), radAt(t0), (yB - yA) + 0.06, {
        radialSegments: 6, openEnded: true, x: (xA + xB) / 2, y: yA, z: (zA + zB) / 2, uvScale: 1.0, uvScaleV: 0.7,
      }));
    }

    const topX = x + leanX, topZ = z + leanZ;
    const shaftBaseY = baseY + trunkH;
    shaftGeos.push(G.cylinder(r * 0.62, r * 0.78, shaftH, {
      radialSegments: 6, openEnded: true, x: topX, y: shaftBaseY, z: topZ,
    }));

    const crownY = shaftBaseY + shaftH - 0.14;
    const frondCount = 18 + Math.floor(rng() * 4);
    const span = 2.95 + rng() * 0.65;

    for (let f = 0; f < frondCount; f++) {
      const tier = p.hangingFronds ? f%3 : f < 5 ? 0 : f < 13 ? 1 : 2;
      const angle = (f / frondCount) * Math.PI * 2 + rng() * 0.30;
      const ux = Math.cos(angle), uz = Math.sin(angle);
      const wx = -uz, wz = ux;
      const bkt = frondBuckets[(f + Math.floor(rng() * 2)) % 3];
      const reach = p.hangingFronds ? [0.61,0.76,0.51][tier] : [0.68,1,0.92][tier];
      const fLen = span * reach * (0.88 + rng() * 0.24);
      const archH = tier === 0 ? 1.75 : tier === 1 ? 0.82 : 0.18;
      const droop = p.hangingFronds ? [0.58,2.37,3.53][tier] : [0.42,1.75,2.65][tier];

      const pairs = p.hangingFronds ? 18 : 7;
      for (let k = 0; k < pairs; k++) {
        const t = 0.08 + 0.88 * (k / (pairs - 1));
        const rr = t * fLen;
        const ry = crownY + archH * Math.sin(t * Math.PI * 0.72) - droop * t * t;
        const px = topX + ux * rr, pz = topZ + uz * rr;
        const leafLen = (0.50 + 0.52 * Math.sin(t * Math.PI)) * (0.74 + rng() * 0.22);
        const hw = 0.088;
        for (const side of [-1, 1]) {
          const sAng = 0.68 + rng() * 0.24;
          const dx = ux * Math.cos(sAng) + wx * side * Math.sin(sAng);
          const dz = uz * Math.cos(sAng) + wz * side * Math.sin(sAng);
          const dy = tier === 0 ? 0.12 - t * 0.42 : -(0.42 + 0.52 * t);
          const tipX = px + dx * leafLen, tipZ = pz + dz * leafLen, tipY = ry + dy * leafLen;
          const base = bkt.pos.length / 3;
          bkt.pos.push(
            px - ux * hw, ry + 0.02, pz - uz * hw,
            px + ux * hw, ry + 0.02, pz + uz * hw,
            tipX + ux * hw * 0.35, tipY, tipZ + uz * hw * 0.35,
            tipX - ux * hw * 0.35, tipY, tipZ - uz * hw * 0.35,
          );
          bkt.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
          bkt.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  if (trunkGeos.length) addPart(ctx, parent, `${namePrefix}-trunks`, mergeGeos(trunkGeos), M.palmBark);
  if (shaftGeos.length) addPart(ctx, parent, `${namePrefix}-shafts`, mergeGeos(shaftGeos), M.palmCrownshaft);
  for (const b of frondBuckets) {
    if (!b.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setIndex(b.idx);
    geo.computeVertexNormals();
    addPart(ctx, parent, b.name, geo, b.mat);
  }
}

/** 批量构建独一无二的多叉自然阔叶乔木（弯曲主干 + 3~5 分枝 + 真叶透明镂空叶片簇） */
export function buildBroadleafBatch(ctx, parent, namePrefix, trees, M) {
  const barkGeos = [];
  const leafL = [], leafM = [], leafD = [];
  const cardMats = getFloraCardMats(ctx, "broadleaf");

  for (const t of trees) {
    const { x, z, h = 10.5, crownR = 3.6, baseY = 0.06, airy = false, seed = 1, leanX = 0, leanZ = 0 } = t;
    const rng = makeRng(seed);
    const trunkTopY = baseY + h * (0.36 + rng() * 0.10);
    const midX = x + leanX * 0.45 + (rng() - 0.5) * 0.35;
    const midZ = z + leanZ * 0.45 + (rng() - 0.5) * 0.35;
    const topX = x + leanX + (rng() - 0.5) * 0.45;
    const topZ = z + leanZ + (rng() - 0.5) * 0.45;
    const crownCenter = [topX, baseY + h * 0.62, topZ];
    const starts = [leafL.length,leafM.length,leafD.length];

    barkGeos.push(G.tube([
      [x, baseY, z],
      [midX, baseY + (trunkTopY - baseY) * 0.52, midZ],
      [topX, trunkTopY, topZ],
    ], 0.24 * (h / 10.5), { tubularSegments: 4, radialSegments: 5 }));

    const branchCount = 4 + Math.floor(rng() * 2);
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + rng() * 0.6;
      const bReach = crownR * (0.52 + rng() * 0.34);
      const bTopY = baseY + h * (0.64 + rng() * 0.20);
      const bx = topX + Math.cos(ang) * bReach;
      const bz = topZ + Math.sin(ang) * bReach;
      barkGeos.push(G.tube([
        [topX, trunkTopY - 0.25, topZ],
        [(topX + bx) * 0.5, (trunkTopY + bTopY) * 0.52, (topZ + bz) * 0.5],
        [bx, bTopY, bz],
      ], 0.11 * (h / 10.5), { tubularSegments: 3, radialSegments: 4 }));

      // 每根枝桠挂 2~3 组饱满多角度真叶卡片簇（大幅降低 alphaTest 重绘并保持树冠饱满）
      const subCount = airy ? 2 : 3;
      for (let k = 0; k < subCount; k++) {
        const subAng = ang + (rng() - 0.5) * 1.15;
        const sr = crownR * (0.22 + rng() * 0.58);
        const cx = topX + Math.cos(subAng) * sr;
        const cz = topZ + Math.sin(subAng) * sr;
        const cy = bTopY + (rng() - 0.42) * h * 0.20;
        const rad = crownR * (0.42 + rng() * 0.14);
        const geo = makeLeafCardCluster(cx, cy, cz, rad, rad * 0.74, rad, {
          cards: airy ? 4 : 5,
          rng,
          crownCenter,
          cardScale: 1.56,
        });
        if (k === 0 && cy < baseY + h * 0.72) leafD.push(geo);
        else if ((b + k) % 2 === 0) leafL.push(geo);
        else leafM.push(geo);
      }
    }
    // 顶部收冠真叶簇（保证航拍俯视饱满浓密且边缘自然透光）
    for (let k = 0; k < (airy ? 2 : 3); k++) {
      const a = (k / 3) * Math.PI * 2 + rng() * 0.8;
      const rr = crownR * rng() * 0.36;
      const rad = crownR * (0.48 + rng() * 0.12);
      const geo = makeLeafCardCluster(
        topX + Math.cos(a) * rr,
        baseY + h * (0.80 + rng() * 0.12),
        topZ + Math.sin(a) * rr,
        rad, rad * 0.70, rad,
        { cards: airy ? 4 : 5, rng, crownCenter, cardScale: 1.58 },
      );
      (k % 2 === 0 ? leafL : leafM).push(geo);
    }
    // Fit one ellipsoid across all three material buckets, never per spray.
    const crown = [leafL,leafM,leafD].flatMap((bucket,i)=>bucket.slice(starts[i]));
    const bounds = new THREE.Box3();
    for(const g of crown){
      g.computeBoundingBox();
      bounds.union(g.boundingBox);
    }
    const center=bounds.getCenter(new THREE.Vector3());
    const size=bounds.getSize(new THREE.Vector3()).clampScalar(0.1, Infinity);
    const radiiSq=size.multiply(size);
    const n=new THREE.Vector3();
    for(const g of crown){
      const {position,normal}=g.attributes;
      for(let i=0;i<position.count;i++){
        n.fromBufferAttribute(position,i).sub(center).divide(radiiSq).normalize();
        normal.setXYZ(i,n.x,n.y,n.z);
      }
    }
  }

  if (barkGeos.length) addPart(ctx, parent, `${namePrefix}-bark`, mergeGeos(barkGeos), M.treeBarkDark);
  if (leafL.length) addPart(ctx, parent, `${namePrefix}-leaf-l`, mergeGeos(leafL), cardMats.light);
  if (leafM.length) addPart(ctx, parent, `${namePrefix}-leaf-m`, mergeGeos(leafM), cardMats.mid);
  if (leafD.length) addPart(ctx, parent, `${namePrefix}-leaf-d`, mergeGeos(leafD), cardMats.dark);
}

/** 批量构建自然小叶灌木丛（密集交错真叶卡片簇，边缘叶片清晰分明） */
export function buildShrubBatch(ctx, parent, namePrefix, shrubs, M) {
  const leafL = [], leafM = [], leafD = [];
  const cardMats = getFloraCardMats(ctx, "shrub");
  for (const s of shrubs) {
    const { x, z, r = 0.72, y = 0.14, seed = 1, hScale = 0.84 } = s;
    const rng = makeRng(seed);
    const cy = y + r * hScale * 0.62;
    const geo = makeLeafCardCluster(x, cy, z, r * 0.85, r * hScale * 0.72, r * 0.85, {
      cards: 4,
      rng,
      crownCenter: [x, y + r * 0.25, z],
      cardScale: 1.48,
    });
    if (seed % 3 === 0) leafL.push(geo);
    else if (seed % 3 === 1) leafM.push(geo);
    else leafD.push(geo);
  }
  if (leafL.length) addPart(ctx, parent, `${namePrefix}-l`, mergeGeos(leafL), cardMats.light);
  if (leafM.length) addPart(ctx, parent, `${namePrefix}-m`, mergeGeos(leafM), cardMats.mid);
  if (leafD.length) addPart(ctx, parent, `${namePrefix}-d`, mergeGeos(leafD), cardMats.dark);
}

/** 旅人蕉（扇形展开大型蕉叶，实拍见球场器械室外侧！） */
export function buildTravelerPalm(ctx, parent, name, { x, z, h = 4.6, rotY = 0, baseY = 0.14, seed = 1 }, M) {
  const rng = makeRng(seed);
  const trunkH = h * 0.42;
  addPart(ctx, parent, `${name}-trunk`, G.cylinder(0.14, 0.20, trunkH, {
    radialSegments: 8, x, y: baseY, z,
  }), M.treeBarkGrey);

  const fanY = baseY + trunkH;
  const blades = 9;
  const pos = [], uv = [], idx = [];
  const ux = Math.cos(rotY), uz = Math.sin(rotY);
  const nx = -uz, nz = ux;
  for (let i = 0; i < blades; i++) {
    const t = (i / (blades - 1)) * 2 - 1; // -1 .. +1 扇面展开
    const ang = t * 1.12 + (rng() - 0.5) * 0.08;
    const len = (h * 0.62) * (1.0 - 0.18 * Math.abs(t));
    const dx = Math.sin(ang) * ux, dz = Math.sin(ang) * uz, dy = Math.cos(ang);
    const p0x = x + dx * 0.35, p0y = fanY + dy * 0.35, p0z = z + dz * 0.35;
    const p1x = x + dx * len, p1y = fanY + dy * len, p1z = z + dz * len;
    const pmx = (p0x + p1x) * 0.5, pmy = (p0y + p1y) * 0.5 + 0.06, pmz = (p0z + p1z) * 0.5;
    const w = 0.26;
    const base = pos.length / 3;
    pos.push(
      p0x, p0y, p0z,
      pmx + nx * w, pmy, pmz + nz * w,
      p1x, p1y, p1z,
      pmx - nx * w, pmy, pmz - nz * w,
    );
    uv.push(0, 0, 1, 0.5, 0.5, 1, 0, 0.5);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  addPart(ctx, parent, `${name}-fan`, geo, M.palmLeafMid);
}

/** 造型罗汉松 / 庭院扭干小乔木（真叶卡片层级叶盘） */
export function buildSculptedTree(ctx, parent, name, { x, z, h = 4.2, baseY = 0.16, seed = 1 }, M) {
  const rng = makeRng(seed);
  const cardMats = getFloraCardMats(ctx, "shrub");
  const pts = [
    [x, baseY, z],
    [x + (rng() - 0.5) * 0.55, baseY + h * 0.30, z + (rng() - 0.5) * 0.45],
    [x + (rng() - 0.5) * 0.65, baseY + h * 0.58, z + (rng() - 0.5) * 0.55],
    [x + (rng() - 0.5) * 0.40, baseY + h * 0.80, z + (rng() - 0.5) * 0.40],
  ];
  addPart(ctx, parent, `${name}-trunk`, G.tube(pts, 0.12, { tubularSegments: 5, radialSegments: 5 }), M.treeBarkDark);
  const pads = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.5;
    const rr = 0.45 + rng() * 0.70;
    const py = baseY + h * (0.48 + (i / 6) * 0.42);
    pads.push(makeLeafCardCluster(
      pts[2][0] + Math.cos(a) * rr, py, pts[2][2] + Math.sin(a) * rr,
      0.75 + rng() * 0.22, 0.36, 0.72 + rng() * 0.22,
      { cards: 3, rng, crownCenter: [pts[2][0], baseY + h * 0.55, pts[2][2]], cardScale: 1.38 },
    ));
  }
  addPart(ctx, parent, `${name}-foliage`, mergeGeos(pads), cardMats.dark);
}
