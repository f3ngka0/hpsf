// tools/scene/regions/gate-env.mjs
// 校门区环境（task-10）：红瓦报栏楼、题字墙、棕榈花池。独立 region，世界坐标。
//
// 坐标依据：
//  - 红瓦报栏楼：西立面在 x=101，体量 x 101..106.5 / z -81..-59 / 高 3.4；四坡(歇山)红琉璃筒瓦顶，
//    檐口出挑 0.8m、四角起翘、正脊/垂脊红脊饰；西立面白方瓷砖 + 连续玻璃报栏。
//  - 题字墙：中心 (90.5,-78)，11.5×0.5，面高 2.6 + 压顶 0.28，面朝东；金行书「珠乡园丁的摇篮」+
//    深褐投影 + 落款「邹斌 题」+ 右侧小铜牌；墙脚 1.2m 红花绿篱花池，上/左/右深褐石带包边。
//  - 棕榈花池：数据新增的 x≈101 两株，只补 0.6m 圆花池（(101,-72.7) 已有 gate 花池，此处只补 (101,-82.3)）。

import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, material, addPart, group, THREE } from "../lib/glb.mjs";
import { addTextPlane, addRingPlanter, addFacadeJoints } from "../lib/details.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(HERE, "../assets");
const ENV = (n) => path.join(ASSETS, "gate-env", n);
const PHOTO = (n) => path.join(ASSETS, "photo-tex", n);
const GATE = (n) => path.join(ASSETS, "gate", n);

export const REGION = {
  id: "gate-env",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [],
  // 门区内横穿题字墙前脸的 legacy 田径场围栏（白色 zigzag，sports-surfaces 节点里的
  // sport-rail / white 图元）：按世界空间盒删三角形，只移除墙前一截，不删整节点。
  legacyClips: [{ node: "sports-surfaces", materials: ["sport-rail", "white"], box: [86, 97, -85, -71, 0, 3] }],
  legacyEdits: [],
};

const R = {
  // 红瓦报栏楼
  xW: 101.0, xE: 106.5, // 西/东立面
  zN: -81.0, zS: -59.0, // 北/南端（z 越负越北）
  h: 3.4,
  eaveY: 3.42,
  ridgeY: 4.55,
  over: 0.8, // 檐口出挑
  // 题字墙
  wx: 90.5, wz: -78.0, wLen: 11.5, wThick: 0.5, wPanelH: 2.6, wCapH: 0.28,
  // 棕榈花池
  planters: [[101.0, -82.3]],
};

function makeMaterials(ctx) {
  const M = {};
  M.wallTile = material(ctx, "env-white-tile", {
    map: ENV("wall_tile.png"), color: "#ffffff", roughness: 0.62,
  });
  M.plinth = material(ctx, "env-plinth-black", { map: PHOTO("plinth_black.jpg"), color: "#ffffff", roughness: 0.55 });
  M.roof = material(ctx, "env-roof-red-tile", { map: ENV("roof_tile_rep.png"), color: "#ffffff", roughness: 0.5 });
  M.ridge = material(ctx, "env-roof-red-glaze", { map: ENV("roof_tile_rep.png"), color: "#f0d8cf", roughness: 0.32, metalness: 0.08 });
  M.fascia = material(ctx, "env-fascia-white", { color: "#eeeade", roughness: 0.55 });
  M.frameWhite = material(ctx, "env-cabinet-frame", { color: "#e9e8e2", roughness: 0.45 });
  M.glass = material(ctx, "env-cabinet-glass", { color: "#1f2a24", opacity: 0.22, roughness: 0.1, metalness: 0.12, doubleSided: true });
  M.back = material(ctx, "env-cabinet-back", { color: "#141614", roughness: 0.8 });
  M.posterA = material(ctx, "env-poster-a", { map: ENV("poster_a.png"), roughness: 0.6 });
  M.posterB = material(ctx, "env-poster-b", { map: ENV("poster_b.png"), roughness: 0.6 });
  M.posterPhotoA = material(ctx, "env-poster-photo-a", { map: ENV("poster_photo_a.png"), color: "#e2ded6", roughness: 0.55 });
  M.posterPhotoB = material(ctx, "env-poster-photo-b", { map: ENV("poster_photo_b.png"), color: "#e2ded6", roughness: 0.55 });
  M.darkGlass = material(ctx, "env-window-dark", { color: "#2a3631", roughness: 0.25, metalness: 0.15 });
  // 题字墙：浅白灰细纹大理石（自产 marble_fine，避免 photo-tex 里的大块深色反光格）
  M.stone = material(ctx, "env-wall-stone", { map: GATE("marble_fine.png"), color: "#f4f2ec", roughness: 0.5, wrap: "REPEAT" });
  M.band = material(ctx, "env-wall-band", { color: "#4a3527", roughness: 0.5 });
  M.coping = material(ctx, "env-wall-coping", { color: "#3a2a1d", roughness: 0.45 });
  M.joint = material(ctx, "env-wall-joint", { color: "#c9c4b8", roughness: 0.7 });
  M.goldText = material(ctx, "env-zhu-text", { map: ENV("zhu_text.png"), alphaMode: "BLEND", roughness: 0.4, metalness: 0.1, emissive: "#5d4519", emissiveStrength: 0.35 });
  M.goldSig = material(ctx, "env-zhu-sig", { map: ENV("zhu_sig.png"), alphaMode: "BLEND", roughness: 0.4, metalness: 0.1, emissive: "#5d4519", emissiveStrength: 0.3 });
  M.plaque = material(ctx, "env-bronze-plaque", { map: GATE("plaque_pier.png"), roughness: 0.35, metalness: 0.55 });
  M.brick = material(ctx, "env-planter-brick", { map: PHOTO("planter_brick.jpg"), color: "#c9ad98", roughness: 0.7 });
  M.rimStone = material(ctx, "env-planter-rim", { color: "#9d988c", roughness: 0.65 });
  M.soil = material(ctx, "env-planter-soil", { color: "#5f4d39", roughness: 0.9 });
  M.leaf = material(ctx, "env-shrup-leaf", { map: PHOTO("hedge_leaf.jpg"), color: "#a9c08a", roughness: 0.75 });
  M.flower = material(ctx, "env-flower-red", { color: "#c6322b", roughness: 0.55, emissive: "#2d0704", emissiveStrength: 0.4 });
  return M;
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildRedtile(ctx, group(ctx, "bulletin-redtile", parent), M);
  buildInscriptionWall(ctx, group(ctx, "inscription-wall", parent), M);
  buildPlanters(ctx, group(ctx, "palm-planters", parent), M);
}

/* ============================ 红瓦报栏楼 ============================ */

function buildRedtile(ctx, parent, M) {
  const g = group(ctx, "redtile-body", parent);
  const x0 = R.xW, x1 = R.xE, z0 = R.zN, z1 = R.zS;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const tile = 1.2; // 红筒瓦贴图每 repeat ≈ 1.2m

  // 主体：白方瓷砖墙（贴图一块=2.4m 墙，8×8 方砖；长面精确）
  addPart(ctx, g, "redtile-walls", G.box(w, R.h, d, {
    x: cx, y: R.h / 2, z: cz, uvScale: d / 2.4, uvScaleV: R.h / 2.4,
  }), M.wallTile);

  // 黑勒脚（西立面下沿）
  addPart(ctx, g, "redtile-plinth", G.box(0.22, 0.42, d + 0.04, { x: x0 - 0.09, y: 0.21, z: cz }), M.plinth);

  // 西立面报栏：连续玻璃橱窗（框 + 玻璃 + 张贴 + 黑底）
  const bz0 = cz - 10.2, bz1 = cz + 10.2; // 报栏带范围
  const bays = 6, gap = 0.28, bw = (bz1 - bz0 - gap * (bays - 1)) / bays;
  for (let i = 0; i < bays; i += 1) {
    const zA = bz0 + i * (bw + gap);
    const zc = zA + bw / 2;
    addPart(ctx, g, `redtile-cabinet-back-${i}`, G.plane(bw, 2.0, { x: x0 - 0.01, y: 1.5, z: zc, rotY: -Math.PI / 2 }), M.back);
    // 每格张贴略不同：实拍报栏照片为主（两张裁切），穿插自绘白纸海报
    const posterMat = [M.posterPhotoA, M.posterA, M.posterPhotoB, M.posterPhotoA, M.posterB, M.posterPhotoB][i % 6];
    addPart(ctx, g, `redtile-cabinet-poster-${i}`, G.plane(bw - 0.1, 1.9, { x: x0 - 0.05, y: 1.5, z: zc, rotY: -Math.PI / 2 }), posterMat);
    addPart(ctx, g, `redtile-cabinet-glass-${i}`, G.plane(bw, 2.0, { x: x0 - 0.12, y: 1.5, z: zc, rotY: -Math.PI / 2 }), M.glass);
    // 边框（白）：上下横档 + 两侧竖档
    addPart(ctx, g, `redtile-cabinet-top-${i}`, G.box(0.16, 0.1, bw + gap * 0.6, { x: x0 - 0.06, y: 2.55, z: zc }), M.frameWhite);
    addPart(ctx, g, `redtile-cabinet-sill-${i}`, G.box(0.16, 0.12, bw + gap * 0.6, { x: x0 - 0.06, y: 0.45, z: zc }), M.frameWhite);
  }
  for (let i = 0; i <= bays; i += 1) {
    const z = bz0 - gap / 2 + i * (bw + gap);
    addPart(ctx, g, `redtile-cabinet-post-${i}`, G.box(0.16, 2.1, gap, { x: x0 - 0.06, y: 1.5, z }), M.frameWhite);
  }

  // 橱窗上方小方窗（带竖向防盗栏，参考实拍）
  for (let i = 0; i < 7; i += 1) {
    const z = bz0 + 1.4 + i * ((bz1 - bz0 - 2.8) / 6);
    addPart(ctx, g, `redtile-window-${i}`, G.plane(0.72, 0.5, { x: x0 - 0.02, y: 3.03, z, rotY: -Math.PI / 2 }), M.darkGlass);
    addPart(ctx, g, `redtile-window-sill-${i}`, G.box(0.1, 0.06, 0.8, { x: x0 - 0.05, y: 2.75, z }), M.frameWhite);
    for (let b = 0; b < 3; b += 1) {
      addPart(ctx, g, `redtile-window-bar-${i}-${b}`, G.box(0.03, 0.5, 0.03, { x: x0 - 0.03, y: 3.03, z: z - 0.22 + b * 0.22 }), M.plinth);
    }
  }

  // 四坡（歇山）红瓦顶：由几何生成（长坡 + 两端坡 + 正脊/垂脊 + 四角起翘）
  const xr = (x0 - R.over + x1 + R.over) / 2;
  const xe0 = x0 - R.over, xe1 = x1 + R.over;
  const ze0 = z0 - 0.9, ze1 = z1 + 0.9;
  const ridgeRun = (xe1 - xe0) / 2; // 45° 戗脊进深
  const zr0 = ze0 + ridgeRun, zr1 = ze1 - ridgeRun;
  addPart(ctx, g, "redtile-roof", hippedRoofGeometry({
    x0: xe0, x1: xe1, z0: ze0, z1: ze1, eaveY: R.eaveY,
    xr, yr: R.ridgeY, zr0, zr1, tile,
  }), M.roof);

  // 白滴水檐（四边）
  addPart(ctx, g, "redtile-fascia-w", G.box(0.16, 0.16, ze1 - ze0 + 0.16, { x: xe0 + 0.06, y: R.eaveY - 0.06, z: (ze0 + ze1) / 2 }), M.fascia);
  addPart(ctx, g, "redtile-fascia-e", G.box(0.16, 0.16, ze1 - ze0 + 0.16, { x: xe1 - 0.06, y: R.eaveY - 0.06, z: (ze0 + ze1) / 2 }), M.fascia);
  addPart(ctx, g, "redtile-fascia-n", G.box(xe1 - xe0 + 0.16, 0.16, 0.16, { x: xr, y: R.eaveY - 0.06, z: ze0 + 0.06 }), M.fascia);
  addPart(ctx, g, "redtile-fascia-s", G.box(xe1 - xe0 + 0.16, 0.16, 0.16, { x: xr, y: R.eaveY - 0.06, z: ze1 - 0.06 }), M.fascia);

  // 正脊
  addPart(ctx, g, "redtile-ridge", G.tube([
    [xr, R.ridgeY + 0.07, zr0 - 0.12],
    [xr, R.ridgeY + 0.12, (zr0 + zr1) / 2],
    [xr, R.ridgeY + 0.07, zr1 + 0.12],
  ], 0.13, { radialSegments: 8 }), M.ridge);
  // 正脊两端脊饰（红色上翘）
  for (const [i, z] of [[0, zr0 - 0.18], [1, zr1 + 0.18]]) {
    addPart(ctx, g, `redtile-ridge-end-${i}`, G.box(0.26, 0.4, 0.34, { x: xr, y: R.ridgeY + 0.26, z }), M.ridge);
    addPart(ctx, g, `redtile-ridge-tail-${i}`, G.tube([
      [xr, R.ridgeY + 0.44, z], [xr, R.ridgeY + 0.58, z + (i ? 0.14 : -0.14)], [xr, R.ridgeY + 0.86, z + (i ? 0.26 : -0.26)],
    ], 0.075, { radialSegments: 6 }), M.ridge);
  }

  // 四条垂脊 + 四角起翘
  const corners = [
    { x: xe0, z: ze0, dz: -1, dx: -1, rz: zr0, end: 0 },
    { x: xe0, z: ze1, dz: 1, dx: -1, rz: zr1, end: 1 },
    { x: xe1, z: ze0, dz: -1, dx: 1, rz: zr0, end: 2 },
    { x: xe1, z: ze1, dz: 1, dx: 1, rz: zr1, end: 3 },
  ];
  for (const c of corners) {
    // 起翘的角脊曲线（从檐角向斜上方翘起）
    const tipX = c.x + c.dx * 0.34, tipZ = c.z + c.dz * 0.34;
    const pts = [
      [c.x + c.dx * 0.02, R.eaveY + 0.02, c.z + c.dz * 0.02],
      [c.x + c.dx * 0.16, R.eaveY + 0.08, c.z + c.dz * 0.16],
      [c.x + c.dx * 0.26, R.eaveY + 0.15, c.z + c.dz * 0.26],
      [tipX, R.eaveY + 0.28, tipZ],
    ];
    addPart(ctx, g, `redtile-corner-upturn-${c.end}`, G.tube(pts, 0.075, { radialSegments: 8 }), M.ridge);
    addPart(ctx, g, `redtile-corner-finial-${c.end}`, G.box(0.12, 0.16, 0.12, { x: tipX, y: R.eaveY + 0.36, z: tipZ }), M.ridge);
    // 垂脊：角部 → 正脊端点
    addPart(ctx, g, `redtile-hip-ridge-${c.end}`, G.tube([
      [tipX, R.eaveY + 0.28, tipZ],
      [(c.x + xr) / 2, (R.eaveY + R.ridgeY) / 2 + 0.10, (c.z + c.rz) / 2],
      [xr, R.ridgeY + 0.06, c.rz],
    ], 0.085, { radialSegments: 8 }), M.ridge);
  }
}

/** 四坡屋顶几何：4 个坡面（2 长坡 + 2 三角端坡），返回带法线/UV 的非索引三角形。 */
function hippedRoofGeometry({ x0, x1, z0, z1, eaveY, xr, yr, zr0, zr1, tile }) {
  const pos = [], uv = [], idx = [];
  const pushTri = (a, b, c, ua, ub, uc) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    if (n[1] < 0) {
      [b, c] = [c, b];
      [ub, uc] = [uc, ub];
    }
    const len = Math.hypot(...n) || 1;
    n = n.map((v) => v / len);
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    uv.push(...ua, ...ub, ...uc);
    idx.push(base, base + 1, base + 2);
    return n;
  };
  const slope = Math.hypot(xr - x0, yr - eaveY) / tile;
  const addQuadWest = () => {
    // 西长坡：檐边 (x0,z0)-(x0,z1)，脊 (xr,zr0)-(xr,zr1)
    const A = [x0, eaveY, z0], B = [x0, eaveY, z1], C = [xr, yr, zr1], D = [xr, yr, zr0];
    const uA = 0, uB = (z1 - z0) / tile;
    pushTri(A, B, C, [uA, 0], [uB, 0], [uB, slope]);
    pushTri(A, C, D, [uA, 0], [uB, slope], [uA, slope]);
  };
  const addQuadEast = () => {
    const A = [x1, eaveY, z0], B = [x1, eaveY, z1], C = [xr, yr, zr1], D = [xr, yr, zr0];
    const uA = (z1 - z0) / tile, uB = 0;
    pushTri(A, B, C, [uA, 0], [uB, 0], [uB, slope]);
    pushTri(A, C, D, [uA, 0], [uB, slope], [uA, slope]);
  };
  const addHip = (zEave, zRidge) => {
    const A = [x0, eaveY, zEave], B = [x1, eaveY, zEave], C = [xr, yr, zRidge];
    const u0 = 0, u1 = (x1 - x0) / tile, uR = (xr - x0) / tile;
    const v = Math.hypot(xr - x0, yr - eaveY) / tile;
    pushTri(A, B, C, [u0, 0], [u1, 0], [uR, v]);
  };
  addQuadWest();
  addQuadEast();
  addHip(z0, zr0);
  addHip(z1, zr1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* ============================ 题字墙 ============================ */

function buildInscriptionWall(ctx, parent, M) {
  const g = group(ctx, "inscription-body", parent);
  const { wx, wz, wLen, wThick, wPanelH, wCapH } = R;
  const z0 = wz - wLen / 2, z1 = wz + wLen / 2;
  const x0 = wx - wThick / 2, x1 = wx + wThick / 2;
  const cz = wz;

  // 黑勒脚
  addPart(ctx, g, "inscription-plinth", G.box(wThick + 0.16, 0.3, wLen + 0.16, { x: wx, y: 0.15, z: cz }), M.plinth);
  // 主墙面板（浅色石材）
  addPart(ctx, g, "inscription-panel", G.box(wThick, wPanelH, wLen, {
    x: wx, y: 0.3 + wPanelH / 2, z: cz, uvScale: wLen / 1.2, uvScaleV: wPanelH / 1.2,
  }), M.stone);
  // 压顶
  addPart(ctx, g, "inscription-coping", G.box(wThick + 0.2, wCapH, wLen + 0.2, { x: wx, y: 0.3 + wPanelH + wCapH / 2, z: cz }), M.coping);

  // 深褐石带包边：上 + 左右，略凸出东立面 3cm
  const bandX = x1 + 0.03;
  addPart(ctx, g, "inscription-band-top", G.box(0.06, 0.2, wLen, { x: bandX, y: 0.3 + wPanelH - 0.1, z: cz }), M.band);
  addPart(ctx, g, "inscription-band-left", G.box(0.06, wPanelH, 0.36, { x: bandX, y: 0.3 + wPanelH / 2, z: z1 - 0.18 }), M.band);
  addPart(ctx, g, "inscription-band-right", G.box(0.06, wPanelH, 0.36, { x: bandX, y: 0.3 + wPanelH / 2, z: z0 + 0.18 }), M.band);

  // 墙板细缝（横竖浅缝，仅 4mm 凸出）
  addFacadeJoints(ctx, g, "inscription-joints", {
    x: x1 + 0.004, z0: z0 + 0.32, z1: z1 - 0.32, facing: "x+",
    ys: [0.95, 1.6, 2.25],
    jointsU: Array.from({ length: 10 }, (_, i) => z0 + 0.6 + i * 1.05),
    mats: { joint: M.joint }, width: 0.006, depth: 0.004, proud: 0.004,
  });
  // 金色题字（含深褐投影贴图）：7 字高约 0.55，居中留白
  addTextPlane(ctx, g, "inscription-zhu", { x: x1, y: 1.58, z: wz, w: 5.0, h: 0.73, facing: "x+", mat: M.goldText, offset: 0.06 });
  // 落款「邹斌 题」（右下）
  addTextPlane(ctx, g, "inscription-signature", { x: x1, y: 0.92, z: wz - 2.55, w: 0.8, h: 0.25, facing: "x+", mat: M.goldSig, offset: 0.06 });
  // 右侧小铜牌（竖牌 + 边框）
  addPart(ctx, g, "inscription-plaque-frame", G.box(0.08, 1.2, 0.46, { x: x1 + 0.02, y: 1.55, z: wz - 4.55 }), M.coping);
  addTextPlane(ctx, g, "inscription-plaque", { x: x1, y: 1.55, z: wz - 4.55, w: 0.4, h: 1.1, facing: "x+", mat: M.plaque, offset: 0.075 });

  // 墙脚红花花池（1.2m 深）
  const bedX0 = x1, bedX1 = x1 + 1.2;
  const bedW = bedX1 - bedX0;
  addPart(ctx, g, "inscription-bed-curb", G.box(bedW, 0.24, wLen + 0.1, { x: (bedX0 + bedX1) / 2, y: 0.12, z: cz }), M.brick);
  addPart(ctx, g, "inscription-bed-soil", G.box(bedW - 0.12, 0.06, wLen - 0.02, { x: (bedX0 + bedX1) / 2, y: 0.25, z: cz }), M.soil);
  // 低绿篱贴墙；红花成两排靠外，保证从东侧可见
  addPart(ctx, g, "inscription-hedge", G.box(0.34, 0.5, wLen - 0.4, { x: bedX0 + 0.2, y: 0.52, z: cz, uvScale: 6, uvScaleV: 1 }), M.leaf);
  for (let i = 0; i < 16; i += 1) {
    const z = z0 + 0.6 + i * 0.66;
    for (let r = 0; r < 2; r += 1) {
      const x = bedX0 + 0.55 + r * 0.4;
      addPart(ctx, g, `inscription-flower-${i}-${r}`, G.sphere(0.13, { x, y: 0.4, z, widthSegments: 8, heightSegments: 6 }), M.flower);
      addPart(ctx, g, `inscription-flower-leaf-${i}-${r}`, G.sphere(0.17, { x: x - 0.08, y: 0.3, z: z + 0.06, widthSegments: 8, heightSegments: 6 }), M.leaf);
    }
  }
}

/* ============================ 棕榈花池 ============================ */

function buildPlanters(ctx, parent, M) {
  for (const [x, z] of R.planters) {
    addRingPlanter(ctx, parent, `env-planter-${Math.round(x)}-${Math.round(-z)}`, {
      x, z, r: 0.5, h: 0.42, mats: { brick: M.brick, rimStone: M.rimStone, soil: M.soil },
    });
  }
}
