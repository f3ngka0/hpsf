// tools/scene/regions/gate.mjs
// 东校门区 v1 —— 按 recon/gate/spec.json（gate-v1-2026-12-13）实现。
//
// 局部坐标（spec.gate.local）：原点 = 东立面与门洞中线的地面交点，local +x=东（朝校外），
// local +z=南，local y=上；门楼向西(内)延伸 9.5m。整组挂在 group 节点 `gate` 下，
// group translation = REGION.anchor = (154, 0, -75)（spec.gate.position），
// `assemble.mjs --shift-z` 可整体平移（layout 最终位待定）。
//
// 造型要点：
//   南墩 6×12.3m / 北塔 6×13.2m，两墩间 7m 门洞；段弧形拱（R7.26，矢高0.9，拱脚8.0，拱顶8.9）；
//   拱券 0.55 厚、外凸 0.10；拱券内侧 0.25m 深棕 #6b5541，其余拱腹白灰石；
//   拱上题字带 8.0~11.8m，白灰石材+金题字+深褐落款；
//   北塔东南 45° 切角 1.0m；圆窗 6 个（东立面 3 行×2 列，d1.1）+ 切角圆窗 2 个 + 南墩圆窗 2 个；
//   4 块竖铜牌、黑花岗岩勒脚 0.56、两级叠涩压顶、黑色架空电缆。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  G, material, addPart, addPartMulti, THREE,
  segmentalArchBandShape, archSpandrelShape,
} from "../lib/glb.mjs";
import {
  addCircleWindow, addSquareWindow, addFacadeJoints, addRingPlanter,
  addRetractableDoor, addTextPlane, addPlaqueFrame, addBarrierArm, addGuardBooth, addNoticeBoard,
} from "../lib/details.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(HERE, "../assets");
const TEX = (n) => path.join(ASSETS, "gate", n);
const PHOTO = (n) => path.join(ASSETS, "photo-tex", n);

/** 段弧形拱条带的平面轮廓：半径 rIn..rOut 之间、且**水平限定在拱跨 z∈[-halfSpan,+halfSpan]** 的弧带。
 *  v2e lead 观察：旧写法的角度区间按外弧自己的起拱点取，导致环带在两侧水平外扩成“翅膀”
 *  （压到圆窗/竖牌）。这里直接按 z 采样：内弧、外弧都在 z=±halfSpan 处垂直收口，
 *  收口边从 (z=±halfSpan, yInner) 竖直到 (z=±halfSpan, yOuter)，与实拍拱环一致。 */
function segmentalArchStripShape({ centerU = 0, halfSpan, springY, rise, rIn, rOut, seg = 56 }) {
  const R = (halfSpan * halfSpan + rise * rise) / (2 * rise);
  const cy = springY + rise - R;
  const zClamp = (r) => Math.min(halfSpan, r - 1e-6);
  const yArc = (r, z) => cy + Math.sqrt(r * r - z * z);
  const pts = [];
  for (let i = 0; i <= seg; i++) {
    const z = -zClamp(rIn) + (2 * zClamp(rIn) * i) / seg;
    pts.push([z, yArc(rIn, z)]);
  }
  for (let i = 0; i <= seg; i++) {
    const z = zClamp(rOut) - (2 * zClamp(rOut) * i) / seg;
    pts.push([z, yArc(rOut, z)]);
  }
  const s = new THREE.Shape();
  s.moveTo(centerU + pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) s.lineTo(centerU + p[0], p[1]);
  s.closePath();
  return { shape: s, R, cy, rInner: R };
}

export const REGION = {
  id: "gate",
  // v2d：v2c 构建漏掉了 v1 命令行里的旧节点移除，导致 gate-approach/entrance-inscription/
  // bulletin-gallery 与新区重复；改由 REGION 声明，保证任何 assemble 调用都一致。
  removeNodes: ["gate", "guard-booth", "gate-approach", "entrance-inscription", "bulletin-gallery"],
  // v2：门按 spec 东立面/门洞真实中线对齐（HANDOFF §7.2）；局部坐标不变。
  anchor: [154, 0, -77.5],
  rotationDeg: 0,
  // 旧图门位在 z=-62.5，`north-boundary-wall` 沿 z=-140.5..-72.2 的南端现在穿新门洞。
  // [8] 机位 (143.2,-78.6) 看 yaw337：z-82..-105 的墙仍挡在门前，裁到 z≤-105（只留更北段）。
  legacyEdits: [{ node: "north-boundary-wall", worldZMax: -105 }],
};

export const DIM = {
  xFace: 0,
  xBack: -9.5,
  zNorthEdge: -9.5,
  zNorthIn: -3.5,
  zSouthIn: 3.5,
  zSouthEdge: 9.5,
  heightS: 12.3,
  heightN: 13.2,
  storey: 3.3,
  plinth: 0.56,
  opening: { z0: -3.5, z1: 3.5, spring: 8.0, crown: 8.9, rise: 0.9, radius: 7.26 },
  arch: { band: 0.55, ringFaceDepth: 1.2, darkLip: 0.22, bandTop: 11.8 },
  chamfer: 1.0,
};

// 门区道具/家具集中表（世界坐标：x 东 / z 南；y 默认 0.06 铺装面）。
// v3 拿到 recon/gate/spec-v3.json 后只改这里（门上可动道具/家具位置），几何主体保持不动。
export const PROPS = {
  // 门洞内（西侧）栏杆门/道闸
  retractable: { x: 149.4, z0: -80.9, z1: -74.1, y: 0.06, h: 1.75 },
  // v3 c4/c6：道闸杆臂横跨半车道（post 在门楼西立面以西）
  barrierIn: { x: 144.6, z: -80.5, armLen: 3.5, dir: 1 },
  barrierOut: { x: 145.4, z: -74.6, armLen: 3.5, dir: -1 },
  // 门内岗亭：必须在门楼西立面（world x=144.5）之外；v3 (142.2,-72.4)
  booth: { x: 142.2, z: -72.4, w: 2.4, d: 3.0, h: 2.9 },
  // v3 新增北侧通道岗亭（骑校界）、门外行人门（pr-08b 二选一实现）
  booth2: { x: 147.0, z: -89.2, w: 2.6, d: 3.0, h: 2.9 },
  pedestrian: { x: 157.6, z0: -85.5, z1: -82.5, h: 1.9 },
  // v3：门外 A 字牌与三连板全在 x>154 的门外前庭
  aFrames: [
    { x: 159.9, z: -72.3 },
    { x: 160.6, z: -72.7 },
  ],
  displayBoards: [
    { x: 160.5, z: -89.6 },
    { x: 160.8, z: -88.8 },
    { x: 161.1, z: -88.5 },
  ],
  // v3 [9]：门外前庭北侧独立值班室 9×4.5×7（南立面 z=-83.45 放 5 铜牌）
  gatehouse: { x: 164.0, z: -85.75, w: 9.0, d: 4.5, h: 7.0 },
  // v3 pr-01 五球灯原值 (150.26,-82.79) 嵌入门楼实体；按 surveyor 建议西移 x≈142.0（置信度 medium）
  lampWest: { x: 142.0, z: -82.79 },
  trashBin: { x: 110.0, z: -82.4 },
  speedBump: { x: 161.8, z: -77.5, len: 16 },
  manhole: { x: 160.5, z: -83.5 },
  grate: { x: 160.4, z: -79.5 },
  // 棕榈 13 株（spec.environment.planting）
  palms: [
    [101, -72.7], [110, -72.5], [118.5, -72.6], [127, -72.8], [136, -72.6], [145, -72.7],
    [106, -82.4], [114.5, -82.3], [123, -82.5], [131.5, -82.3], [140, -82.4], [148, -82.2], [96, -68],
  ],
  cycads: [[103.5, -69.7], [104, -74.2]],
  // 18 个球状绿篱：只在两侧种植带（world z=-71.6 / -83.5），不进 7m 车道
  hedges: [
    [144.4, -71.6], [136.8, -71.6], [129.2, -71.6], [121.6, -71.6], [114.0, -71.6], [106.4, -71.6], [98.8, -71.6],
    [142.0, -83.5], [134.4, -83.5], [126.8, -83.5], [119.2, -83.5], [111.6, -83.5], [104.0, -83.5], [96.4, -83.5],
    [140.6, -71.3], [125.0, -71.3], [109.4, -71.3], [93.8, -71.3],
  ],
};

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildBody(ctx, parent, M);
  buildGround(ctx, parent, M);
  buildFurniture(ctx, parent, M);
  return { dims: DIM };
}

// ---------------------------------------------------------------- 材质 ----
function makeMaterials(ctx) {
  // v2d：按 lead 要求用实拍 variant：photo-tex/marble_white 取样 + 程序化灰色脉络，
  // 生成 marble_vein.png（768 无缝，1 个 UV tile ≈ 2.5m 板材）。
  const marble = TEX("marble_vein.png");
  const concrete = PHOTO("concrete_plaza.jpg");
  const M = {
    // emissive 用于抵消 HemisphereLight 橄榄绿 groundColor 对背光/朝下面染绿，
    // 取值克制（约 10~18% 亮度），只做中和不做自发光灯。
    marble: material(ctx, "gate2-marble", { map: marble, color: "#f7f6f2", roughness: 0.45, emissive: "#3a3731", wrap: "REPEAT" }),
    marbleGrey: material(ctx, "gate2-marble-grey", { map: marble, color: "#efeeea", roughness: 0.48, emissive: "#373430", wrap: "REPEAT" }),
    band: material(ctx, "gate2-band-stone", { map: marble, color: "#f4f3ef", roughness: 0.45, emissive: "#35322d", wrap: "REPEAT" }),
    frame: material(ctx, "gate2-frame", { map: marble, color: "#faf8f2", roughness: 0.45, emissive: "#3d3a34", wrap: "REPEAT" }),
    plinth: material(ctx, "gate2-granite", { color: "#3c3c3e", roughness: 0.48, metalness: 0.03 }),
    // 浅灰细缝：不再用深橄榄色粗条，避免像绿色横带/黑网
    joint: material(ctx, "gate2-joint", { color: "#cfccc3", roughness: 0.88, emissive: "#35322c" }),
    soffitDark: material(ctx, "gate2-soffit-dark", { color: "#5c4a3d", roughness: 0.62, emissive: "#332620" }),
    // v2d lead P0：实拍拱腹主体是白/米白（近 #d8d5ce），深棕只在外缘一条 0.22m 窄带。
    soffitLight: material(ctx, "gate2-soffit-light", { color: "#d8d5ce", roughness: 0.85, emissive: "#5d5c56" }),
    // 檐口底面专用面板：朝下面只吃 HemisphereLight ground 色（引擎 groundColor 偏橄榄绿），
    // 用较高中性 emissive 覆盖原底面，避免整圈橄榄绿横带；仅门楼局部，不改全局光照。
    // [lead P0] 顶帽/檐口上沿两圈被看成橄榄绿：把面板 emissive 从暖灰 #8a877f 改成
    // 中性冷灰，着色更接近白灰石，不再偏橄榄/土黄。
    soffitPanel: material(ctx, "gate2-soffit-panel", { color: "#d6d8d3", roughness: 0.9, emissive: "#6f726c" }),
    glass: material(ctx, "gate2-glass", { color: "#1e3a2c", roughness: 0.16, metalness: 0.08, emissive: "#0e1d14" }),
    dark: material(ctx, "gate2-dark", { color: "#15191a", roughness: 0.6 }),
    steel: material(ctx, "gate2-steel", { color: "#a9adb0", roughness: 0.3, metalness: 0.7 }),
    white: material(ctx, "gate2-white", { color: "#f0ede5", roughness: 0.6 }),
    bronze: material(ctx, "gate2-bronze-frame", { color: "#4a3520", roughness: 0.6, metalness: 0.3 }),
    concrete: material(ctx, "gate2-concrete-apron", { map: concrete, color: "#96958f", roughness: 0.92, wrap: "REPEAT" }),
    concreteRoad: material(ctx, "gate2-concrete-road", { map: concrete, color: "#98968f", roughness: 0.92, wrap: "REPEAT" }),
    concretePlaza: material(ctx, "gate2-concrete-plaza", { map: concrete, color: "#a9a49a", roughness: 0.92, wrap: "REPEAT" }),
    asphalt: material(ctx, "gate2-asphalt", { map: PHOTO("asphalt_road.jpg"), color: "#6d6d6a", roughness: 0.95, wrap: "REPEAT" }),
    street: material(ctx, "gate2-street", { map: PHOTO("asphalt_road.jpg"), color: "#8a877f", roughness: 0.95, wrap: "REPEAT" }),
    // 红砖带提亮（实拍为浅粉陶土砖，不再近黑）
    brick: material(ctx, "gate2-brick-paving", { map: fs.existsSync(PHOTO("planter_brick.jpg")) ? PHOTO("planter_brick.jpg") : marble, color: "#d7a48b", roughness: 0.93, wrap: "REPEAT" }),
    curb: material(ctx, "gate2-curb", { color: "#b8b6ae", roughness: 0.78 }),
    yellow: material(ctx, "gate2-yellow", { color: "#c9a227", roughness: 0.5 }),
    soil: material(ctx, "gate2-soil", { color: "#4a3f33", roughness: 0.95 }),
    rimStone: material(ctx, "gate2-rim-stone", { color: "#b3ada0", roughness: 0.8 }),
    boothBlue: material(ctx, "gate2-booth-blue", { color: "#2f6fb5", roughness: 0.5 }),
    boothWall: material(ctx, "gate2-booth-wall", { color: "#dfe3e6", roughness: 0.55 }),
    boothRoof: material(ctx, "gate2-booth-roof", { color: "#c9cdd0", roughness: 0.55, metalness: 0.15 }),
    barrierBody: material(ctx, "gate2-barrier-body", { color: "#e8e8e8", roughness: 0.5 }),
    barrierArm: material(ctx, "gate2-barrier-arm", { color: "#d03a2e", roughness: 0.5, metalness: 0.1 }),
    cable: material(ctx, "gate2-cable", { color: "#101112", roughness: 0.8 }),
    hedge: material(ctx, "gate2-hedge", { map: fs.existsSync(PHOTO("hedge_leaf.jpg")) ? PHOTO("hedge_leaf.jpg") : marble, color: "#9bb07a", roughness: 0.95, wrap: "REPEAT" }),
    cycad: material(ctx, "gate2-cycad", { color: "#4e5c3a", roughness: 0.9 }),
    treeBark: material(ctx, "gate2-tree-bark", { color: "#6b6257", roughness: 0.9 }),
    treeLeaf: material(ctx, "gate2-tree-leaf", { color: "#40513a", roughness: 0.9 }),
    noticeWhite: material(ctx, "gate2-notice-white", { color: "#f0efe8", roughness: 0.6 }),
    manhole: material(ctx, "gate2-manhole", { color: "#5d5c57", roughness: 0.75 }),
  };
  const mk = (name, file, opts) => (fs.existsSync(file) ? material(ctx, name, { map: file, wrap: "CLAMP_TO_EDGE", ...opts }) : null);
  M.inscription = mk("gate2-inscription", TEX("inscription_gold.png"), { alphaMode: "BLEND", roughness: 0.42, metalness: 0.25 });
  M.signature = mk("gate2-signature", TEX("signature.png"), { alphaMode: "BLEND", roughness: 0.6 });
  M.plaqueS1 = mk("gate2-plaque-s1", TEX("plaque_s1.png"), { roughness: 0.6, metalness: 0.2 });
  M.plaqueS2 = mk("gate2-plaque-s2", TEX("plaque_s2.png"), { roughness: 0.6, metalness: 0.2 });
  M.plaqueN1 = mk("gate2-plaque-n1", TEX("plaque_n1.png"), { roughness: 0.6, metalness: 0.2 });
  M.plaqueN2 = mk("gate2-plaque-n2", TEX("plaque_n2.png"), { roughness: 0.6, metalness: 0.2 });
  M.noticeBlue = mk("gate2-notice-blue", TEX("notice_blue.png"), { roughness: 0.5 });
  M.inscriptionShadow = mk("gate2-inscription-shadow", TEX("inscription_gold.png"), {
    alphaMode: "BLEND", color: "#5b4a2a", opacity: 0.9, roughness: 0.8,
  });
  // [9] 值班室南立面 5 块水平铜牌（实拍：3 左 + 2 右，深棕底米色字）
  for (const [i, f] of ["plaque_gh1.png", "plaque_gh2.png", "plaque_gh3.png", "plaque_gh4.png", "plaque_gh5.png"].entries()) {
    M[`plaqueGh${i + 1}`] = mk(`gate2-plaque-gh${i + 1}`, TEX(f), { roughness: 0.55 });
  }
  return M;
}

// ------------------------------------------------------------ 门楼主体 ----
function buildBody(ctx, parent, M) {
  const { xBack, xFace, zNorthEdge, zNorthIn, zSouthIn, zSouthEdge, heightS, heightN, plinth } = DIM;
  const zMidN = (zNorthEdge + zNorthIn) / 2;
  const zMidS = (zSouthIn + zSouthEdge) / 2;

  // 1) 黑色花岗岩勒脚（两墩 + 门洞侧壁）
  addPart(ctx, parent, "gate2-plinth-s", G.box(xFace - xBack + 0.12, plinth, zSouthEdge - zSouthIn, {
    x: (xFace + xBack) / 2, y: plinth / 2, z: zMidS,
  }), M.plinth);
  addPart(ctx, parent, "gate2-plinth-n", G.box(xFace - xBack + 0.12, plinth, zNorthIn - zNorthEdge, {
    x: (xFace + xBack) / 2, y: plinth / 2, z: zMidN,
  }), M.plinth);
  for (const [i, z] of [zSouthIn - 0.15, zNorthIn + 0.15].entries()) {
    addPart(ctx, parent, `gate2-jamb-plinth-${i}`, G.box(xFace - xBack, plinth, 0.3, { x: (xFace + xBack) / 2, y: plinth / 2, z }), M.plinth);
  }

  // 2) 南墩（素面高墩）
  addPart(ctx, parent, "gate2-pier-s", G.box(xFace - xBack, heightS - plinth, zSouthEdge - zSouthIn, {
    x: (xFace + xBack) / 2, y: plinth + (heightS - plinth) / 2, z: zMidS, uvScale: 3.6, uvScaleV: 4.6,
  }), M.marble);

  // 3) 北塔（带东南 45° 切角），棱柱
  const c = DIM.chamfer;
  const towerPoly = new THREE.Shape();
  towerPoly.moveTo(xBack, zNorthEdge);
  towerPoly.lineTo(xFace, zNorthEdge);
  towerPoly.lineTo(xFace, zNorthIn + c);
  towerPoly.lineTo(xFace - c, zNorthIn);
  towerPoly.lineTo(xBack, zNorthIn);
  towerPoly.closePath();
  addPart(ctx, parent, "gate2-tower-n", G.prism(towerPoly, heightN - plinth, {
    y: plinth, x: 0, z: 0, uvScale: 0.4,
  }), M.marbleGrey);

  // 4) 两级叠涩压顶
  for (const [id, h, z0, z1] of [["s", heightS, zSouthIn, zSouthEdge], ["n", heightN, zNorthEdge, zNorthIn]]) {
    const zm = (z0 + z1) / 2, w = z1 - z0;
    addPart(ctx, parent, `gate2-cornice-1-${id}`, G.box(xFace - xBack + 0.9, 0.45, w + 0.9, {
      x: (xFace + xBack) / 2 + 0.1, y: h - 0.45, z: zm, uvScale: 4.2, uvScaleV: 0.18,
    }), M.frame);
    addPart(ctx, parent, `gate2-cornice-2-${id}`, G.box(xFace - xBack + 0.5, 0.35, w + 0.5, {
      x: (xFace + xBack) / 2 + 0.05, y: h - 0.35, z: zm, uvScale: 4.0, uvScaleV: 0.14,
    }), M.frame);
    // 底面中性面板（遮住两圈朝下橄榄绿带；下沿各降 1cm，避免共面闪烁）
    addPart(ctx, parent, `gate2-cornice-soffit-1-${id}`, G.box(xFace - xBack + 0.86, 0.02, w + 0.86, {
      x: (xFace + xBack) / 2 + 0.1, y: h - 0.46, z: zm,
    }), M.soffitPanel);
    addPart(ctx, parent, `gate2-cornice-soffit-2-${id}`, G.box(xFace - xBack + 0.46, 0.02, w + 0.46, {
      x: (xFace + xBack) / 2 + 0.05, y: h - 0.36, z: zm,
    }), M.soffitPanel);
  }

  // 5) 拱券（外凸 0.10）：两条相邻的段弧条带。实拍拱腹主体白/米白，
  //    深棕窄带（0.22m）在**外缘**（靠立面一侧）：径向 rIn..rIn+0.33 白灰，
  //    rIn+0.33..rIn+0.55 深棕；同 front 面、无重叠，避免共面斑马纹。
  const { z0, z1, spring, rise, radius } = DIM.opening;
  const half = (z1 - z0) / 2;
  const rOpening = (half * half + rise * rise) / (2 * rise);
  const whiteStrip = segmentalArchStripShape({
    halfSpan: half, springY: spring, rise, rIn: rOpening, rOut: rOpening + DIM.arch.band - DIM.arch.darkLip,
  });
  addPartMulti(ctx, parent, "gate2-arch-soffit", G.facade(whiteStrip.shape, {
    depth: DIM.arch.ringFaceDepth, xFace: xFace + 0.1, curveSegments: 56, uvScale: 0.42,
  }), [M.marble, M.soffitLight]); // 正面白石；0.33m 白灰拱腹为主体
  const darkStrip = segmentalArchStripShape({
    halfSpan: half, springY: spring, rise, rIn: rOpening + DIM.arch.band - DIM.arch.darkLip, rOut: rOpening + DIM.arch.band,
  });
  addPartMulti(ctx, parent, "gate2-arch-lip", G.facade(darkStrip.shape, {
    depth: DIM.arch.ringFaceDepth, xFace: xFace + 0.1, curveSegments: 56, uvScale: 0.42,
  }), [M.marble, M.soffitDark]); // 外缘 0.22m 深棕窄带
  // v2e：spandrel 只保留拱上三角区（同样限定 |z|≤halfSpan，竖直收口到 topY），
  // 不再向两墩横向延伸（旧 archSpandrelShape 同角度 bug 会压竖牌）。
  const bandR = (half * half + rise * rise) / (2 * rise);
  // v2e 补：spandrel 底弧半径比拱带外缘大 2cm，避免两者在 r=bandR+band 处共面产生虚线缝。
  const rOuterBand = bandR + DIM.arch.band + 0.02;
  const bandCy = spring + rise - bandR;
  const spandrelPts = [];
  for (let i = 0; i <= 64; i++) {
    const z = -half + (2 * half * i) / 64;
    spandrelPts.push([z, bandCy + Math.sqrt(rOuterBand * rOuterBand - z * z)]);
  }
  spandrelPts.push([half, DIM.arch.bandTop], [-half, DIM.arch.bandTop]);
  const bandWall = new THREE.Shape();
  bandWall.moveTo(spandrelPts[0][0], spandrelPts[0][1]);
  for (const p of spandrelPts.slice(1)) bandWall.lineTo(p[0], p[1]);
  bandWall.closePath();
  addPartMulti(ctx, parent, "gate2-arch-band", G.facade(bandWall, {
    depth: DIM.arch.ringFaceDepth, xFace, curveSegments: 64, uvScale: 0.42,
  }), [M.band, M.soffitLight]);

  // 6) 面层石缝：不规则大板（横 1.1~1.4m / 竖约 1.2m），细浅槽
  addFacadeJoints(ctx, parent, "gate2-joints-band", {
    x: xFace, z0: z0 - 0.2, z1: z1 + 0.2, ys: [9.15, 10.4, 11.5], jointsU: [-2.6, -1.2, 0.2, 1.6, 3.0],
    facing: "x+", mats: M,
  });
  for (const [id, zA, zB, zMid, H] of [["s", zSouthIn, zSouthEdge, zMidS, heightS], ["n", zNorthEdge, zNorthIn, zMidN, heightN]]) {
    addFacadeJoints(ctx, parent, `gate2-joints-${id}`, {
      x: xFace, z0: zA, z1: zB,
      ys: (id === "s" ? [1.1, 2.25, 3.5, 4.7, 5.85, 7.1, 8.35, 9.4, 10.6, 11.6] : [1.15, 2.4, 3.6, 4.8, 6.15, 7.4, 8.5, 9.7, 10.9, 12.0]).filter((y) => y < H - 0.5),
      jointsU: id === "s" ? [4.2, 5.4, 6.7, 7.9, 8.9] : [-8.9, -7.7, -6.4, -5.2, -4.0],
      facing: "x+", mats: M,
    });
  }

  // 6b) 北塔东侧转角（p1 右侧竖墙）：补强分缝 + 空调孔
  addFacadeJoints(ctx, parent, "gate2-joints-tower-e", {
    x: xFace, z0: -9.25, z1: -3.8,
    ys: [1.2, 2.1, 3.0, 3.9, 4.8, 5.9, 7.0, 8.1, 9.2, 10.3, 11.4, 12.2].filter((y) => y < heightN - 0.45),
    jointsU: [-9.1, -8.0, -6.9, -5.8, -4.7],
    facing: "x+", mats: M, width: 0.014, depth: 0.008, proud: 0.02,
  });
  for (const [i, [y, z]] of [[8.7, -8.4], [5.5, -7.5]].entries()) {
    addPart(ctx, parent, `gate2-ac-frame-${i}`, G.box(0.02, 0.5, 0.5, { x: xFace + 0.01, y, z }), M.white);
    addPart(ctx, parent, `gate2-ac-hole-${i}`, G.box(0.04, 0.4, 0.4, { x: xFace + 0.02, y, z }), M.dark);
  }

  // 7) 圆窗洞（v2d：右侧 x885,y430 处 8.3m 行圆窗被拱券白环穿过）
  //    拱券外缘在 y8.3 处 |z|≈4.08、y11.5 处为竖向直边 |z|=4.54；窗圈外半径 0.64m。
  //    北塔列由 -5.0/-6.7 外移到 -5.6/-7.1，南墩由 5.25 外移到 5.65：
  //    窗圈左缘 4.96/5.01，与 4.54 直边留 0.42~0.47m 净距（≥0.2m 要求）。
  for (const [ri, y] of [5.4, 8.3, 11.5].entries()) {
    for (const [ci, z] of [-5.6, -7.1].entries()) {
      addCircleWindow(ctx, parent, `gate2-port-${ri}-${ci}`, { x: xFace, y, z, r: 0.55, facing: "x+", mats: M });
    }
  }
  for (const [i, y] of [6.8, 10.5].entries()) {
    addCircleWindow(ctx, parent, `gate2-port-s-${i}`, { x: xFace, y, z: 5.65, r: 0.55, facing: "x+", mats: M });
  }

  // 8) 北塔切角面：方窗 + 圆窗
  const chamferCenter = { x: xFace - c / 2, z: zNorthIn + c / 2 };
  const chamferYaw = Math.PI / 4; // 法线 (+x,+z) SE
  addChamferRect(ctx, parent, "gate2-chamfer-win", M, chamferCenter, 5.1, 0.9, 1.5, chamferYaw);
  addChamferRect(ctx, parent, "gate2-chamfer-win2", M, chamferCenter, 7.5, 1.0, 1.2, chamferYaw);
  for (const [i, y] of [8.3, 11.5].entries()) {
    addChamferHole(ctx, parent, `gate2-chamfer-port-${i}`, M, chamferCenter, y, 0.45, chamferYaw);
  }

  // 9) 东立面竖铜牌（南墩 2 / 北塔 2）
  const plaqueDefs = [
    { id: "s1", z: 5.8, w: 0.72, h: 5.0, y: 3.7, mat: M.plaqueS1 },
    { id: "s2", z: 3.9, w: 0.6, h: 5.0, y: 3.8, mat: M.plaqueS2 },
    { id: "n1", z: -5.8, w: 0.6, h: 4.4, y: 3.8, mat: M.plaqueN1 },
    { id: "n2", z: -7.3, w: 0.6, h: 4.2, y: 4.0, mat: M.plaqueN2 },
  ];
  for (const d of plaqueDefs) {
    addPlaqueFrame(ctx, parent, `gate2-plaque-${d.id}-frame`, { x: xFace, y: d.y, z: d.z, w: d.w, h: d.h, facing: "x+", mat: M.bronze });
    if (d.mat) addTextPlane(ctx, parent, `gate2-plaque-${d.id}`, { x: xFace, y: d.y, z: d.z, w: d.w - 0.04, h: d.h - 0.06, facing: "x+", mat: d.mat, offset: 0.045 });
  }

  // 10) 拱上题字 + 落款（深褐）
  if (M.inscription) {
    // 假厚度：暗面文字错位 2cm，让金字有投影层次（贴图仍为一张 PNG）
    if (M.inscriptionShadow) {
      addTextPlane(ctx, parent, "gate2-inscription-shadow", { x: xFace, y: (9.66 + 10.71) / 2 - 0.035, z: -0.03, w: 6.5, h: 1.05, facing: "x+", mat: M.inscriptionShadow, offset: 0.02 });
    }
    addTextPlane(ctx, parent, "gate2-inscription", { x: xFace, y: (9.66 + 10.71) / 2, z: 0, w: 6.5, h: 1.05, facing: "x+", mat: M.inscription, offset: 0.035 });
    if (M.signature) addTextPlane(ctx, parent, "gate2-signature", { x: xFace, y: (9.1 + 9.56) / 2, z: -2.2, w: 0.9, h: 0.46, facing: "x+", mat: M.signature, offset: 0.035 });
  }

  // 11) 门楼前上方 3 条黑色架空电缆（沿 z 方向，略下垂；不压题字）
  for (const [i, [x, y, sag]] of [[4.6, 15.3, 0.3], [5.4, 16.1, 0.34], [6.2, 14.7, 0.26]].entries()) {
    addPart(ctx, parent, `gate2-cable-${i}`, G.tube([
      [x, y, -16], [x, y - sag, 0], [x, y, 16],
    ], 0.018, { tubularSegments: 24, radialSegments: 5 }), M.cable);
  }
}

function addChamferRect(ctx, parent, name, M, center, y, w, h, yaw) {
  const nx = Math.cos(yaw), nz = Math.sin(yaw);
  addPart(ctx, parent, `${name}-glass`, G.box(w, h, 0.06, {
    rotY: yaw, x: center.x + nx * 0.03, y, z: center.z + nz * 0.03,
  }), M.glass);
  for (const [tag, u, v, ww, hh] of [
    ["top", 0, h / 2 + 0.045, w + 0.18, 0.09],
    ["bottom", 0, -h / 2 - 0.045, w + 0.18, 0.09],
    ["left", -w / 2 - 0.045, 0, 0.09, h],
    ["right", w / 2 + 0.045, 0, 0.09, h],
  ]) {
    // 在切角面内平移：沿切角面水平方向 (cos yaw, 0, -sin yaw)? 45° 面上水平方向 = (cos(-45),0,sin(-45)) 相对法线
    const alongX = Math.cos(yaw + Math.PI / 2), alongZ = Math.sin(yaw + Math.PI / 2);
    const cx = center.x + nx * 0.06 + alongX * u;
    const cz = center.z + nz * 0.06 + alongZ * u;
    addPart(ctx, parent, `${name}-${tag}`, G.box(ww, hh, 0.11, { rotY: yaw, x: cx, y: y + v, z: cz }), M.frame);
  }
}

function addChamferHole(ctx, parent, name, M, center, y, r, yaw) {
  const nx = Math.cos(yaw), nz = Math.sin(yaw);
  addPart(ctx, parent, `${name}-glass`, G.cylinder(r, r, 0.05, {
    base: false, radialSegments: 28, rotX: Math.PI / 2, rotY: yaw, x: center.x + nx * 0.04, y, z: center.z + nz * 0.04,
  }), M.glass);
  addPart(ctx, parent, `${name}-ring`, G.torus(r + 0.02, 0.065, {
    rotY: yaw, x: center.x + nx * 0.05, y, z: center.z + nz * 0.05, radialSegments: 8, tubularSegments: 36,
  }), M.frame);
}

// ---------------------------------------------------------------- 地面 ----
function buildGround(ctx, parent, M) {
  const y0 = 0.06;
  // 门外混凝土前庭（实拍门外是灰色沥青/水泥街面，只留门前约 3m 混凝土带）
  addPart(ctx, parent, "gate2-apron", G.box(3.2, 0.06, 22, { x: 1.6, y: y0 / 2, z: 0, uvScale: 1.4, uvScaleV: 3.2 }), M.concrete);
  addPart(ctx, parent, "gate2-street", G.box(8.3, 0.06, 22, { x: 7.35, y: y0 / 2, z: 0, uvScale: 4.6, uvScaleV: 3.2 }), M.street);
  // 门外东缘路缘石（临东圩路）
  addPart(ctx, parent, "gate2-curb-east", G.box(0.3, 0.12, 22, { x: 11.6, y: 0.06, z: 0 }), M.curb);

  // 门内棕榈道（7m 宽，水泥，黄虚线）
  addPart(ctx, parent, "gate2-road", G.box(52, 0.06, 7, { x: -26, y: y0 / 2, z: 0, uvScale: 8.6, uvScaleV: 1.2 }), M.concreteRoad);
  for (let i = 0; i < 12; i++) {
    addPart(ctx, parent, `gate2-line-${i}`, G.box(2, 0.012, 0.15, { x: -4 - i * 4, y: y0 + 0.004, z: 0 }), M.yellow);
  }
  // 两侧红砖人行带 + 路缘石
  for (const [i, z] of [5.15, -5.15].entries()) {
    addPart(ctx, parent, `gate2-sidewalk-${i}`, G.box(52, 0.09, 3, { x: -26, y: 0.045, z, uvScale: 26, uvScaleV: 1.5 }), M.brick);
    addPart(ctx, parent, `gate2-curb-${i}`, G.box(52, 0.12, 0.3, { x: -26, y: 0.06, z: z - Math.sign(z) * 1.65 }), M.curb);
  }
  // 门外前庭与街道之间降坡（沥青浅条，数据道路已覆盖，仅补边）
  addPart(ctx, parent, "gate2-street-apron", G.box(0.6, 0.05, 22, { x: 12.1, y: 0.05, z: 0 }), M.asphalt);

  // 减速带（PROPS.speedBump = world x162 / z-77.5，16m 长，26 段）
  const sb = PROPS.speedBump;
  const sbX = sb.x - REGION.anchor[0], sbZ = sb.z - REGION.anchor[2];
  addPart(ctx, parent, "gate2-speedbump", G.box(0.35, 0.06, sb.len, { x: sbX, y: 0.09, z: sbZ }), M.yellow);
  for (let i = 0; i < 26; i++) {
    addPart(ctx, parent, `gate2-speedbump-b-${i}`, G.box(0.36, 0.012, 0.6, { x: sbX, y: 0.126, z: sbZ - 7.5 + i * 0.6 }), M.dark);
  }

  // 井盖 + 雨水篦子（略高于地面 1cm，防共面）
  const mhX = PROPS.manhole.x - REGION.anchor[0], mhZ = PROPS.manhole.z - REGION.anchor[2];
  const grX = PROPS.grate.x - REGION.anchor[0], grZ = PROPS.grate.z - REGION.anchor[2];
  addPart(ctx, parent, "gate2-manhole", G.cylinder(0.35, 0.35, 0.03, { radialSegments: 24, x: mhX, y: y0, z: mhZ }), M.manhole);
  addPart(ctx, parent, "gate2-grate", G.box(1.2, 0.03, 0.4, { x: grX, y: y0, z: grZ }), M.dark);
  for (let i = 0; i < 5; i++) {
    addPart(ctx, parent, `gate2-grate-s-${i}`, G.box(1.0, 0.006, 0.04, { x: grX, y: y0 + 0.026, z: grZ - 0.14 + i * 0.07 }), M.joint);
  }

  // 13 株棕榈的圆形花池（坐标来自 spec.environment.planting，world -> local）
  for (const [i, [wx, wz]] of PROPS.palms.entries()) {
    addRingPlanter(ctx, parent, `gate2-palm-planter-${i}`, { x: wx - REGION.anchor[0], z: wz - REGION.anchor[2], y: y0, r: 0.58, h: 0.12, mats: M });
  }

  // 18 个球状绿篱（PROPS.hedges 世界坐标，全部在种植带内）
  for (const [i, [wx, wz]] of PROPS.hedges.entries()) {
    const x = wx - REGION.anchor[0], z = wz - REGION.anchor[2];
    addPart(ctx, parent, `gate2-hedge-${i}`, G.sphere(0.52, { x, y: y0 + 0.34, z, scale: 0.95 }), M.hedge);
    addPart(ctx, parent, `gate2-hedge-${i}-b`, G.sphere(0.38, { x: x + 0.32, y: y0 + 0.28, z: z + 0.18 }), M.hedge);
  }

  // 2 株苏铁
  for (const [i, [wx, wz]] of PROPS.cycads.entries()) {
    const x = wx - REGION.anchor[0], z = wz - REGION.anchor[2];
    addPart(ctx, parent, `gate2-cycad-${i}-trunk`, G.cylinder(0.16, 0.2, 0.9, { radialSegments: 10, x, y: y0, z }), M.cycad);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      addPart(ctx, parent, `gate2-cycad-${i}-frond-${k}`, G.sphere(0.34, {
        x: x + Math.cos(a) * 0.62, y: y0 + 0.95, z: z + Math.sin(a) * 0.62, scale: 0.75,
      }), M.cycad);
    }
  }
}

// ------------------------------------------------------- 门区小件/家具 ----
function buildFurniture(ctx, parent, M) {
  const L = (x, z) => [x - REGION.anchor[0], z - REGION.anchor[2]];

  // 伸缩门（PROPS.retractable：world x149.4，全高 1.75，含机头）
  const rd = PROPS.retractable;
  const [rdX, rdZ0] = L(rd.x, rd.z0);
  const rdZ1 = rd.z1 - REGION.anchor[2];
  addRetractableDoor(ctx, parent, "gate2-retractable", { x: rdX, z0: rdZ0, z1: rdZ1, y: rd.y, h: rd.h, mats: M });
  addPart(ctx, parent, "gate2-retractable-motor", G.box(0.42, 0.5, 0.55, {
    x: rdX, y: rd.y + rd.h + 0.2, z: rdZ1 + 0.28,
  }), M.dark);
  // 门内白色告示板（0.62x0.92，贴伸缩门）
  addPart(ctx, parent, "gate2-notice-white", G.plane(0.62, 0.92, {
    rotY: Math.PI / 2, x: rdX + 0.05, y: 1.55, z: 0.35, uvFlipV: false,
  }), M.noticeWhite);

  // 两道道闸（PROPS.barrierIn/Out，均在门洞净空 z -81..-74 内）
  for (const [name, p] of [["gate2-boom-in", PROPS.barrierIn], ["gate2-boom-out", PROPS.barrierOut]]) {
    const [bx, bz] = L(p.x, p.z);
    addBarrierArm(ctx, parent, name, { x: bx, z: bz, y: 0.06, armLen: p.armLen, mats: M, dir: p.dir });
  }

  // 门内岗亭（PROPS.booth=world (142.2,-72.4)，在门楼西立面之外）
  const bt = PROPS.booth;
  const [bX, bZ] = L(bt.x, bt.z);
  addGuardBooth(ctx, parent, "gate2-booth", { x: bX, z: bZ, y: 0.06, w: bt.w, d: bt.d, h: bt.h, mats: {
    ...M, blueRoof: M.boothRoof, boothWall: M.boothWall, plinth: M.boothBlue,
  } });

  // 门外 A 字牌（x>154.75，不进门洞净空；[7][8] 要求）
  for (const [i, p] of PROPS.aFrames.entries()) {
    const [ax, az] = L(p.x, p.z);
    addAFrameProp(ctx, parent, `gate2-aframe-${i}`, { x: ax, z: az, y: 0.06, mats: M });
  }

  // v3 北侧通道岗亭（骑校界，门楼北侧）
  const b2 = PROPS.booth2;
  const [b2X, b2Z] = L(b2.x, b2.z);
  addGuardBooth(ctx, parent, "gate2-booth-north", { x: b2X, z: b2Z, y: 0.06, w: b2.w, d: b2.d, h: b2.h, mats: {
    ...M, blueRoof: M.boothRoof, boothWall: M.boothWall, plinth: M.boothBlue,
  } });

  // v3 pr-08b 行人门：门外前庭北侧 3m 金属栏门（二选一，本版实现门外位置）
  const pg = PROPS.pedestrian;
  const pgX = pg.x - REGION.anchor[0];
  const pgZ0 = pg.z0 - REGION.anchor[2], pgZ1 = pg.z1 - REGION.anchor[2];
  addPedestrianGate(ctx, parent, "gate2-pedestrian", { x: pgX, z0: pgZ0, z1: pgZ1, y: 0.06, h: pg.h, mats: M });

  // v3 pr-01 五球灯（原 (150.26,-82.79) 嵌体，西移至 x142.0 保留，置信度 medium）
  const lw = PROPS.lampWest;
  const [lwX, lwZ] = L(lw.x, lw.z);
  addFiveBallLamp(ctx, parent, "gate2-lamp-west", { x: lwX, z: lwZ, y: 0.06, mats: M });

  // v3 pr-15 垃圾桶（world 110,-82.4）
  const tb = PROPS.trashBin;
  const [tbX, tbZ] = L(tb.x, tb.z);
  addTrashBin(ctx, parent, "gate2-trashbin", { x: tbX, z: tbZ, y: 0.06, mats: M });

  // v3 [9] 门外前庭北侧独立值班室（9×4.5×7，南立面 5 铜牌+墨绿窗）
  buildGatehouse(ctx, parent, M);

  // 门外三连蓝色展板（v3 (160.5,-89.6)/(160.8,-88.8)/(161.1,-88.5)，朝东）
  for (const [i, p] of PROPS.displayBoards.entries()) {
    const [dx, dz] = L(p.x, p.z);
    addNoticeBoard(ctx, parent, `gate2-board-${i}`, { x: dx, y: 1.15, z: dz, w: 0.9, h: 1.25, facing: "x+", matBoard: M.noticeBlue, mats: M });
  }
}

/** 简易 A 字广告牌（两块斜板 + 顶铰），朝 +x。 */
function addAFrameProp(ctx, parent, name, { x, z, y = 0.06, mats }) {
  for (const [i, side] of [1, -1].entries()) {
    addPart(ctx, parent, `${name}-panel-${i}`, G.box(0.04, 1.02, 0.75, {
      rotZ: side * 0.19, x: x + side * 0.15, y: y + 0.51, z,
    }), mats.noticeBlue);
  }
  addPart(ctx, parent, `${name}-hinge`, G.box(0.1, 0.05, 0.86, { x, y: y + 1.03, z }), mats.steel);
  addPart(ctx, parent, `${name}-foot-0`, G.box(0.06, 0.05, 0.86, { x: x + 0.26, y: y + 0.03, z }), mats.steel);
  addPart(ctx, parent, `${name}-foot-1`, G.box(0.06, 0.05, 0.86, { x: x - 0.26, y: y + 0.03, z }), mats.steel);
}

/** v3 pr-08b 行人门：3m 宽扁钢栏门，门框 + 立杆，沿 z 布置、朝 +x。 */
function addPedestrianGate(ctx, parent, name, { x, z0, z1, y = 0.06, h = 1.9, mats }) {
  const len = Math.abs(z1 - z0);
  const zc = (z0 + z1) / 2;
  addPart(ctx, parent, `${name}-post-0`, G.box(0.12, h + 0.15, 0.12, { x, y: y + (h + 0.15) / 2, z: z0 }), mats.steel);
  addPart(ctx, parent, `${name}-post-1`, G.box(0.12, h + 0.15, 0.12, { x, y: y + (h + 0.15) / 2, z: z1 }), mats.steel);
  addPart(ctx, parent, `${name}-rail-top`, G.box(0.08, 0.06, len, { x, y: y + h, z: zc }), mats.steel);
  addPart(ctx, parent, `${name}-rail-bot`, G.box(0.08, 0.06, len, { x, y: y + 0.15, z: zc }), mats.steel);
  const n = Math.max(4, Math.round(len / 0.22));
  for (let i = 0; i < n; i++) {
    addPart(ctx, parent, `${name}-slat-${i}`, G.box(0.04, h - 0.2, 0.05, {
      x, y: y + 0.15 + (h - 0.2) / 2, z: z0 + (i + 0.5) * (len / n),
    }), mats.steel);
  }
}

/** v3 pr-01 五球灯：8.6m 灯杆 + 5 个白球灯罩。 */
function addFiveBallLamp(ctx, parent, name, { x, z, y = 0.06, mats }) {
  addPart(ctx, parent, `${name}-base`, G.cylinder(0.24, 0.3, 0.16, { radialSegments: 12, x, y, z }), mats.plinth);
  addPart(ctx, parent, `${name}-pole`, G.cylinder(0.055, 0.075, 7.7, { radialSegments: 10, x, y: y + 3.85, z }), mats.steel);
  const ballY = y + 7.85;
  addPart(ctx, parent, `${name}-ball-top`, G.sphere(0.24, { x, y: ballY + 0.6, z }), mats.white);
  for (const [i, [dx, dz]] of [[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]].entries()) {
    addPart(ctx, parent, `${name}-arm-${i}`, G.box(0.05, 0.05, Math.hypot(dx, dz), {
      x: x + dx / 2, y: ballY + 0.02, z: z + dz / 2,
      rotY: Math.atan2(dx, dz),
    }), mats.steel);
    addPart(ctx, parent, `${name}-ball-${i}`, G.sphere(0.22, { x: x + dx, y: ballY, z: z + dz }), mats.white);
  }
}

/** v3 pr-15 垃圾桶：墨绿桶身 + 深灰顶盖。 */
function addTrashBin(ctx, parent, name, { x, z, y = 0.06, mats }) {
  addPart(ctx, parent, `${name}-body`, G.cylinder(0.26, 0.3, 0.88, { radialSegments: 14, x, y: y + 0.44, z }), mats.cycad);
  addPart(ctx, parent, `${name}-lid`, G.cylinder(0.3, 0.3, 0.07, { radialSegments: 14, x, y: y + 0.915, z }), mats.dark);
}

/**
 * v3 [9] 门外前庭北侧独立值班室。体块 9×4.5×7，南立面 z=-83.45：
 * 白铝窗框+墨绿玻璃（2 窗 + 1 门），5 块深铜牌横排；平屋顶 + 白色女儿墙。
 */
function buildGatehouse(ctx, parent, M) {
  const g = PROPS.gatehouse;
  const cx = g.x - REGION.anchor[0], cz = g.z - REGION.anchor[2];
  const w = g.w, d = g.d, h = g.h;
  const y0 = 0.06;
  const zS = cz + d / 2; // 南立面（朝街，z 更大）

  addPart(ctx, parent, "gate2-gatehouse-pad", G.box(w + 1.1, 0.06, d + 1.1, { x: cx, y: 0.05, z: cz, uvScale: 1.5 }), M.concretePlaza);
  addPart(ctx, parent, "gate2-gatehouse", G.box(w, h, d, { x: cx, y: y0 + h / 2, z: cz }), M.marble);
  addPart(ctx, parent, "gate2-gatehouse-plinth", G.box(w + 0.06, 0.5, d + 0.06, { x: cx, y: y0 + 0.25, z: cz }), M.plinth);
  // 平屋顶 + 两级白色女儿墙压顶
  addPart(ctx, parent, "gate2-gatehouse-roof", G.box(w + 0.5, 0.25, d + 0.5, { x: cx, y: y0 + h + 0.125, z: cz }), M.white);
  addPart(ctx, parent, "gate2-gatehouse-parapet", G.box(w + 0.7, 0.5, d + 0.7, { x: cx, y: y0 + h + 0.5, z: cz }), M.white);
  addPart(ctx, parent, "gate2-gatehouse-cap", G.box(w + 0.9, 0.16, d + 0.9, { x: cx, y: y0 + h + 0.83, z: cz }), M.marbleGrey);

  // 南立面（实拍 gate9_gatehouse_wall.jpg）：白铝框双扇窗（墨绿玻璃 + 上亮子）
  // + 窗台石 + 3 左 2 右深棕铜牌（米色字，不再用 5 个纯黄块）。
  const face = zS + 0.02;
  const winCx = cx + 0.55, winW = 1.85, winH = 1.25, sillY = y0 + 1.02;
  const winCy = sillY + winH / 2;
  addPart(ctx, parent, "gate2-gatehouse-win-frame", G.box(winW, winH, 0.1, { x: winCx, y: winCy, z: zS }), M.white);
  // v2d 修正：白框盒前表面在 zS+0.05，墨绿玻璃必须更凸出，否则被白框盖住。
  addPart(ctx, parent, "gate2-gatehouse-win-glass", G.box(winW - 0.16, winH - 0.16, 0.04, { x: winCx, y: winCy, z: zS + 0.062 }), M.glass);
  // 中竖梃 + 上部横梃（形成 2 扇 + 2 亮子，贴近实拍双扇窗）
  addPart(ctx, parent, "gate2-gatehouse-win-mullion", G.box(0.05, winH - 0.12, 0.05, { x: winCx, y: winCy, z: zS + 0.085 }), M.white);
  addPart(ctx, parent, "gate2-gatehouse-win-transom", G.box(winW - 0.12, 0.05, 0.05, {
    x: winCx, y: sillY + winH * 0.72, z: zS + 0.085,
  }), M.white);
  addPart(ctx, parent, "gate2-gatehouse-win-sill", G.box(winW + 0.26, 0.08, 0.2, { x: winCx, y: sillY - 0.045, z: zS + 0.05 }), M.white);
  // 窗左侧蓝色圆标（实拍里是蓝色圆形标识，简化成薄圆盘）
  addPart(ctx, parent, "gate2-gatehouse-badge", G.cylinder(0.3, 0.3, 0.03, {
    radialSegments: 28, rotX: Math.PI / 2, x: cx - 3.0, y: y0 + 1.65, z: zS + 0.02,
  }), M.noticeBlue);
  // 牌位（局部 u 沿立面 x 方向；3 左 2 右，随实拍错落而非一排）
  const ghPlaques = [
    ["plaqueGh1", -2.35, 3.55, 0.86, 0.44],
    ["plaqueGh2", -2.45, 2.98, 0.70, 0.38],
    ["plaqueGh3", -2.15, 2.38, 0.78, 0.40],
    ["plaqueGh4", 2.20, 3.50, 0.66, 0.42],
    ["plaqueGh5", 2.20, 2.84, 0.66, 0.46],
  ];
  for (const [id, dx, py, w, h] of ghPlaques) {
    addPart(ctx, parent, `gate2-gatehouse-${id}-back`, G.box(w + 0.07, h + 0.07, 0.05, { x: cx + dx, y: y0 + py, z: zS + 0.02 }), M.bronze);
    if (M[id]) addTextPlane(ctx, parent, `gate2-gatehouse-${id}`, { x: cx + dx, y: y0 + py, z: zS + 0.05, w, h, facing: "z+", mat: M[id], offset: 0.012 });
  }
}
