// tools/scene/regions/central-academic.mjs
// 1:1 实拍精修版：
// 1) 办公楼（5层白灰马赛克深格栅+5F通长茶色玻璃与菱形小窗+砖红门廊大电子屏+双盆栽与安全展板+西北花格砖塔与双坡台阶+东北北突翼+北草坪三层彩花坛）
// 2) 第二教学楼（按实测厘米尺寸还原：20m宽西翼带凹入角廊+中央3大教室对称外廊与2048px校训校风+西南真3D斜拱门厅与值日岗/粉红板报+东翼中空外廊与「第二教学楼」立体字+北侧凸肋柱与红砖树道）
// 3) 第一教学楼（东4层主楼+西5层蓝白横条附楼：背面双通高采光楼梯间+高清三联铝窗与窗台线，正面1F二级灰绿瓷砖开放外廊+蓝教室门+伸缩铁门+「东坡书法室」牌匾，东山墙「第一教学楼」+两块学科方法展板+白板）
// 4) 一二教庭院折线白瓷砖路沿、东缘明沟排水盖板、2座不锈钢双面垃圾桶、精准羽叶散尾葵与星冠苏铁、中轴校道与向内下沉金黄大理石球场看台
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { G, place, material, addPart, group } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import {terraceTrees,terraceY} from "../lib/lotus-terrace.mjs";
import {
  makeRng, mergeGeos, organicFoliageGeo,
  buildRoyalPalmBatch, buildBroadleafBatch,
} from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);
const CEN = (n) => path.resolve(HERE, "../assets/central", n);

export const REGION = {
  id: "central-academic",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [
    "office",
    "office-landscape",
    "teaching-1",
    "teaching-2",
    "teaching2-garden-fixtures",
  ],
  legacyEdits: [],
  legacyClips: [
    { node: "main", box: [-25.0, 6.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "cross", box: [-100.0, 26.0, 54.0, 64.0, -0.5, 4.0] },
    { node: "entrance", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "raised-curbs", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "raised-walkways", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "ground-audit-details", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "tree-pits", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "natural-root-beds", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "landscape-details", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "plant-audit-groundcover", box: [-100.0, 25.0, -6.5, 91.5, -0.5, 4.0] },
    { node: "terrain", materials: ["courtyard-natural-grass"], box: [-94.0, -23.0, 19.0, 44.5, 0.05, 0.5] },
    { node: "sports-surfaces", box: [-51.0, -3.5, 61.0, 87.2, -0.5, 4.0] },
    { node: "campus-edge-greenery", box: [-100.0, -44.0, 58.0, 94.0, -1.5, 25.0] },
    { node: "planting", box: [-98.0, 24.0, -6.5, 88.0, -1.0, 30.0] },
  ],
};

/**
 * 等比例世界坐标 UV 盒子：6 个面各自按真实宽高映射平铺纹理，
 * 彻底杜绝大跨度建筑墙面或山墙的贴图拉伸与发糊。
 */
function worldBox(w, h, d, tileU = 2.0, tileV = tileU, o = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  // Three.js BoxGeometry 6 个面顺序: +X(d,h), -X(d,h), +Y(w,d), -Y(w,d), +Z(w,h), -Z(w,h)
  const dims = [
    [d / tileU, h / tileV],
    [d / tileU, h / tileV],
    [w / tileU, d / tileU],
    [w / tileU, d / tileU],
    [w / tileU, h / tileV],
    [w / tileU, h / tileV],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  return place(g, o);
}

/** 单面精准贴图面板（支持任意朝向，绝无侧面拉伸，无 Z-fighting） */
function makeWallPanel(w, h, { x = 0, y = 0, z = 0, facing = "z+" } = {}) {
  const rotY = { "z+": 0, "z-": Math.PI, "x+": Math.PI / 2, "x-": -Math.PI / 2 }[facing] ?? 0;
  return G.plane(w, h, { x, y, z, rotY, uvFlipV: true });
}

function makeMaterials(ctx) {
  return {
    groundConcrete: material(ctx, "ground-cen-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    groundMosaicPath: material(ctx, "ground-cen-mosaicpath", {
      map: CEN("office_mosaic_path.png"), color: "#e6e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    groundPinkWalk: material(ctx, "ground-cen-pinkwalk", {
      color: "#c89a98", roughness: 0.88,
    }),
    groundPinkTile: material(ctx, "ground-cen-pinktile", {
      map: CEN("pink_embossed_tile.png"), color: "#eedcdc", roughness: 0.86, wrap: "REPEAT",
    }),
    groundDrainGrate: material(ctx, "ground-cen-drain", {
      map: CEN("drain_grate.png"), color: "#e2e2dc", roughness: 0.84, wrap: "REPEAT",
    }),
    groundGreyTile: material(ctx, "ground-cen-greytile", {
      map: DRM("grey_sidewalk_tile.jpg"), normalMap: DRM("grey_sidewalk_tile_normal.jpg"), normalScale: 0.85,
      roughnessMap: DRM("grey_sidewalk_tile_roughness.jpg"), color: "#ecebe4", roughness: 1.0, wrap: "REPEAT",
    }),
    groundVerandaTile: material(ctx, "ground-cen-verandatile", {
      map: DRM("grey_sidewalk_tile.jpg"), normalMap: DRM("grey_sidewalk_tile_normal.jpg"), normalScale: 0.75,
      color: "#dce2da", roughness: 0.78, wrap: "REPEAT",
    }),
    groundGrass: material(ctx, "ground-cen-grass", {
      map:CEN("../lake/woodland_grass.png"),color:"#f2ecd0",roughness:0.98,wrap:"REPEAT",
    }),
    groundCurb: material(ctx, "ground-cen-curb", {
      map: COR("road_curb_stone.jpg"), normalMap: COR("road_curb_stone_normal.jpg"), normalScale: 0.75,
      color: "#e2e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    lineWhite: material(ctx, "ground-cen-wline", {
      color: "#ecece6", roughness: 0.82,
    }),
    lineYellow: material(ctx, "ground-cen-yline", {
      color: "#dec05c", roughness: 0.86,
    }),
    // 办公楼材质
    officeMosaic: material(ctx, "cen-office-mosaic", {
      map: CEN("office_mosaic.png"), color: "#f4f6f2", roughness: 0.62, emissive: "#2c2e2c", wrap: "REPEAT",
    }),
    officeLattice: material(ctx, "cen-office-lattice", {
      map: CEN("office_lattice.png"), color: "#eceee8", roughness: 0.74, wrap: "REPEAT",
    }),
    officePlaster: material(ctx, "cen-office-plaster", { color: "#e4e4dc", roughness: 0.80, emissive: "#2e302c" }),
    officeRedGranite: material(ctx, "cen-office-redgranite", {
      map: DRM("dorm_portico_stone.png"), color: "#eeded6", roughness: 0.50, wrap: "REPEAT",
    }),
    officeLed: material(ctx, "cen-office-led", {
      map: CEN("office_led_screen.png"), roughness: 0.42, emissive: "#222020", wrap: "CLAMP_TO_EDGE",
    }),
    officeMandarin: material(ctx, "cen-office-mandarin", {
      map: CEN("office_mandarin_sign.png"), roughness: 0.50, wrap: "CLAMP_TO_EDGE",
    }),
    officeBoards: material(ctx, "cen-office-boards", {
      map: CEN("office_boards.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE",
    }),
    officeSafetyEasel: material(ctx, "cen-office-safety", {
      map: CEN("office_safety_easel.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE",
    }),
    officeCorrBoard: material(ctx, "cen-office-corrboard", {
      map: CEN("office_corridor_board.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE",
    }),
    officeEastNotice: material(ctx, "cen-office-e-notice", {
      map: DRM("office_east_notice.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE",
    }),
    officeFrostedGlass: material(ctx, "cen-office-frosted", {
      color: "#8aa4a0", roughness: 0.36, metalness: 0.14,
    }),
    officeWinBronze: material(ctx, "cen-office-win-bronze", {
      map: CEN("office_win_bronze.png"), color: "#f4f0ec", roughness: 0.30, metalness: 0.16, wrap: "REPEAT",
    }),
    officeWoodWin: material(ctx, "cen-office-woodwin", {
      map: CEN("office_wood_win.png"), color: "#f2ece6", roughness: 0.46, wrap: "CLAMP_TO_EDGE",
    }),
    darkRecess: material(ctx, "cen-dark-recess", { color: "#4e5458", roughness: 0.88 }),
    blackboardGreen: material(ctx, "cen-blackboard-green", { color: "#5e7462", roughness: 0.82 }),
    flowerRed: material(ctx, "flower-cen-red", { color: "#c25852", roughness: 0.72, doubleSided: true }),
    flowerGold: material(ctx, "flower-cen-gold", { color: "#cfac4e", roughness: 0.76, doubleSided: true }),
    flowerLime: material(ctx, "flower-cen-lime", { color: "#98be64", roughness: 0.80 }),
    potTerracotta: material(ctx, "cen-pot-terra", { color: "#9c705c", roughness: 0.82 }),
    // 第一/第二教学楼材质（高清竖条白瓷砖 + 多种高清窗户）
    whiteVertTile: material(ctx, "cen-white-verttile", {
      map: CEN("t12_vertical_tile.png"), color: "#f8f9f6", roughness: 0.52, emissive: "#2e302e", wrap: "REPEAT",
    }),
    whiteSmoothWall: material(ctx, "cen-white-smooth", { color: "#eff0ea", roughness: 0.76, emissive: "#2e302e" }),
    blueBand: material(ctx, "cen-blue-band", { color: "#a8c0d4", roughness: 0.60 }),
    blueBandVivid: material(ctx, "cen-blue-vivid", { color: "#5c92bc", roughness: 0.56 }),
    t1WinTri: material(ctx, "cen-t1-wintri", {
      map: CEN("t1_win_tripartite.png"), color: "#f6f8f6", roughness: 0.32, metalness: 0.12, wrap: "CLAMP_TO_EDGE",
    }),
    t1WinDbl: material(ctx, "cen-t1-windbl", {
      map: CEN("t1_win_double.png"), color: "#f6f8f6", roughness: 0.32, metalness: 0.12, wrap: "CLAMP_TO_EDGE",
    }),
    t1StairWin: material(ctx, "cen-t1-stairwin", {
      map: CEN("t1_stair_window.png"), color: "#f6f8f6", roughness: 0.30, metalness: 0.14, wrap: "CLAMP_TO_EDGE",
    }),
    t1EastBoards: material(ctx, "cen-t1-eastboards", {
      map: CEN("t1_east_boards.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE",
    }),
    t1Calligraphy: material(ctx, "cen-t1-callig", {
      map: CEN("t1_calligraphy_plaque.png"), roughness: 0.58, wrap: "CLAMP_TO_EDGE",
    }),
    t2Win: material(ctx, "cen-t2-win", {
      map: CEN("t2_win_green.png"), color: "#f6f8f6", roughness: 0.32, metalness: 0.12, wrap: "CLAMP_TO_EDGE",
    }),
    t2WinBarred: material(ctx, "cen-t2-winbarred", {
      map: CEN("t2_win_barred.png"), color: "#f6f8f6", roughness: 0.36, metalness: 0.14, wrap: "CLAMP_TO_EDGE",
    }),
    ironGate: material(ctx, "cen-iron-gate", {
      map: CEN("iron_gate_diamond.png"), color: "#f2f4f4", roughness: 0.36, metalness: 0.45, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE",
    }),
    noSmokeSign: material(ctx, "cen-nosmoke-sign", {
      map: CEN("nosmoking_cctv_sign.png"), roughness: 0.48, wrap: "CLAMP_TO_EDGE",
    }),
    t2PorchPink: material(ctx, "cen-t2-porchpink", {
      map: CEN("t2_porch_pink_board.png"), roughness: 0.60, wrap: "CLAMP_TO_EDGE",
    }),
    t2DutyPodium: material(ctx, "cen-t2-dutypodium", {
      map: CEN("t2_duty_podium.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE",
    }),
    fireExtRed: material(ctx, "cen-fireext-red", { color: "#c44e46", roughness: 0.42 }),
    doorSkyBlue: material(ctx, "cen-door-skyblue", { color: "#68a8c6", roughness: 0.56 }),
    doorWood: material(ctx, "cen-door-wood", { color: "#8c644c", roughness: 0.72 }),
    corridorFloor: material(ctx, "cen-corr-floor", { color: "#eae6dc", roughness: 0.66, emissive: "#383a36" }),
    roofFlat: material(ctx, "cen-roof-flat", {
      map: COR("roof_concrete_dark.png"), color: "#c6c6c0", roughness: 0.90, wrap: "REPEAT",
    }),
    t1Sign: material(ctx, "cen-t1-sign", { map: CEN("t1_sign.png"), roughness: 0.42, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    t2Sign: material(ctx, "cen-t2-sign", { map: CEN("t2_sign.png"), roughness: 0.42, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    t2Motto1: material(ctx, "cen-t2-m1", { map: CEN("t2_motto_1.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    t2Motto2: material(ctx, "cen-t2-m2", { map: CEN("t2_motto_2.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    t2Motto3: material(ctx, "cen-t2-m3", { map: CEN("t2_motto_3.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    t2Motto4: material(ctx, "cen-t2-m4", { map: CEN("t2_motto_4.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    // 球场栏杆 / 金黄大理石看台 / 三球灯
    yellowMarble: material(ctx, "cen-yellow-marble", {
      map: CEN("yellow_marble.png"), color: "#f4e6d0", roughness: 0.48, wrap: "REPEAT",
    }),
    fenceBrick: material(ctx, "cen-fence-brick", { color: "#c49e88", roughness: 0.82 }),
    steelSilver: material(ctx, "cen-steel-silver", { color: "#ccd2d8", roughness: 0.28, metalness: 0.60 }),
    acBody: material(ctx, "cen-ac-body", { color: "#eaeae4", roughness: 0.56 }),
    acFront: material(ctx, "cen-ac-front", { map: DRM("ac_front.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    lampPole: material(ctx, "cen-lamp-pole", { color: "#587266", roughness: 0.48, metalness: 0.35 }),
    lampGlobe: material(ctx, "cen-lamp-globe", { color: "#faf6ec", roughness: 0.28, emissive: "#eee6d2", emissiveStrength: 0.35 }),
    // 晴天自然植物材质
    palmBark: material(ctx, "palm-cen-bark", {
      map: COR("royal_palm_bark.png"), color: "#e0e1d8", roughness: 0.86, wrap: "REPEAT",
    }),
    palmCrownshaft: material(ctx, "palm-cen-sheath", { color: "#72945c", roughness: 0.62 }),
    palmLeafLight: material(ctx, "palm-cen-frond-l", { color: "#88a868", roughness: 0.78, doubleSided: true }),
    palmLeafMid: material(ctx, "palm-cen-frond-m", { color: "#688e52", roughness: 0.80, doubleSided: true }),
    palmLeafDark: material(ctx, "palm-cen-frond-d", { color: "#527642", roughness: 0.82, doubleSided: true }),
    treeBarkDark: material(ctx, "tree-cen-bark-d", { color: "#746a5e", roughness: 0.92 }),
    treeBarkPaper: material(ctx, "tree-cen-paperbark", { color: "#bfb8a8", roughness: 0.90 }),
    canopyLight: material(ctx, "canopy-cen-leaf-l", { color: "#8aa86c", roughness: 0.85 }),
    canopyMid: material(ctx, "canopy-cen-leaf-m", { color: "#6f8f56", roughness: 0.86 }),
    canopyDark: material(ctx, "canopy-cen-leaf-d", { color: "#587646", roughness: 0.88 }),
    hedgeBox: material(ctx, "hedge-cen-box", { color: "#668c50", roughness: 0.86 }),
    // 儿童游乐场与中央羽球/排球场 1:1 晴天材质
    playRubberTeal: material(ctx, "cen-play-rubber-teal", {
      map: CEN("play_rubber_teal.png"), color: "#eef6f2", roughness: 0.88, wrap: "REPEAT",
    }),
    playRubberRed: material(ctx, "cen-play-rubber-red", {
      map: CEN("play_rubber_red.png"), color: "#f6ebe8", roughness: 0.88, wrap: "REPEAT",
    }),
    playBrickWall: material(ctx, "cen-play-brick", {
      map: CEN("play_brick_wall.png"), color: "#f2e6de", roughness: 0.84, wrap: "REPEAT",
    }),
    courtPinkApron: material(ctx, "cen-court-pink", {
      map: CEN("court_pink_apron.png"), color: "#f6ecec", roughness: 0.88, wrap: "REPEAT",
    }),
    courtBadmintonEW: material(ctx, "cen-court-badm-ew", {
      map: CEN("court_badminton_ew.png"), color: "#f4f8f4", roughness: 0.84, wrap: "CLAMP_TO_EDGE",
    }),
    courtVolleyballNS: material(ctx, "cen-court-volley-ns", {
      map: CEN("court_volleyball_ns.png"), color: "#f4f8f4", roughness: 0.84, wrap: "CLAMP_TO_EDGE",
    }),
    poleYellow: material(ctx, "cen-pole-yellow", { color: "#e4c248", roughness: 0.42, metalness: 0.28 }),
    netMesh: material(ctx, "cen-net-mesh", {
      color: "#f4f6f2", roughness: 0.72, opacity: 0.52, alphaMode: "BLEND", doubleSided: true,
    }),
    pitSoil: material(ctx, "cen-pit-soil", { color: "#766654", roughness: 0.96 }),
    playRed: material(ctx, "cen-play-red", { color: "#dc4c42", roughness: 0.44 }),
    playOrange: material(ctx, "cen-play-orange", { color: "#eb8a34", roughness: 0.42 }),
    playYellow: material(ctx, "cen-play-yellow", { color: "#f0c83c", roughness: 0.42 }),
    playGreen: material(ctx, "cen-play-green", { color: "#48a85c", roughness: 0.44 }),
    playTeal: material(ctx, "cen-play-teal", { color: "#2c9898", roughness: 0.44 }),
    playBlue: material(ctx, "cen-play-blue", { color: "#3c7ec8", roughness: 0.44 }),
    playPink: material(ctx, "cen-play-pink", { color: "#e89ca4", roughness: 0.46 }),
    playWood: material(ctx, "cen-play-wood", { color: "#9c7048", roughness: 0.78 }),
    playWhite: material(ctx, "cen-play-white", { color: "#f4f4ee", roughness: 0.48 }),
    playDarkMetal: material(ctx, "cen-play-metal", { color: "#485258", roughness: 0.50, metalness: 0.45 }),
  };
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildCentralRoadsAndCourts(ctx, group(ctx, "central-roads-courts", parent), M);
  buildOfficeBuildingAndLawn(ctx, group(ctx, "office-building-1to1", parent), M);
  buildTeaching2(ctx, group(ctx, "teaching-2-1to1", parent), M);
  buildTeaching1AndCourtyard(ctx, group(ctx, "teaching-1-courtyard-1to1", parent), M);
  buildCentralFloraAndLamps(ctx, group(ctx, "central-flora-lamps", parent), M);
}

/* ==================== 1. 中心主校道（严格非重叠 top=0.08）、球场围栏与向内下沉金黄大理石看台 ==================== */
function buildCentralRoadsAndCourts(ctx, parent, M) {
  const yRoadTop = 0.08;

  // A) 中轴南北校道（一二教东端与办公楼西端之间：x ∈ [-24.2, -17.4], z ∈ [-5.6, 54.4]）
  addPart(ctx, parent, "cen-main-ns-road", G.box(6.8, 0.08, 60.0, {
    x: -20.8, y: 0.04, z: 24.4, uvScale: 1.2, uvScaleV: 10.0,
  }), M.groundConcrete);

  // B) 办公楼正南广场（x ∈ [-17.4, 24.4], z ∈ [47.5, 54.4]，含白色停车标线！）
  addPart(ctx, parent, "office-south-plaza", G.box(41.8, 0.08, 6.9, {
    x: 3.5, y: 0.04, z: 50.95, uvScale: 7.0, uvScaleV: 1.2,
  }), M.groundConcrete);
  const offPark = [];
  for (const px of [-15.2, -12.6, -10.0, -7.4, 14.0, 16.6, 19.2, 21.8]) {
    offPark.push(G.box(0.08, 0.008, 4.2, { x: px, y: yRoadTop + 0.005, z: 52.2 }));
  }
  offPark.push(G.box(10.4, 0.008, 0.08, { x: -11.3, y: yRoadTop + 0.005, z: 50.1 }));
  offPark.push(G.box(10.4, 0.008, 0.08, { x: 17.9, y: yRoadTop + 0.005, z: 50.1 }));
  addPart(ctx, parent, "office-south-parking", mergeGeos(offPark), M.lineWhite);

  // C) 东西向中心校道（第一教学楼南侧通往办公楼南广场：x ∈ [-98.0, 24.4], z ∈ [54.4, 62.2]）
  addPart(ctx, parent, "cen-cross-ew-road", G.box(122.4, 0.08, 7.8, {
    x: -36.8, y: 0.04, z: 58.3, uvScale: 20.0, uvScaleV: 1.3,
  }), M.groundConcrete);

  // D) 中央南北林荫大道（精确夹在西球场东缘 x=-3.6 与东球场西缘 x=11.0 之间）
  addPart(ctx, parent, "cen-plaza-south-link", G.box(14.6, 0.08, 29.3, {
    x: 3.7, y: 0.04, z: 76.85, uvScale: 2.5, uvScaleV: 5.0,
  }), M.groundConcrete);
  addPart(ctx, parent, "cen-plaza-yline", G.box(0.14, 0.010, 28.5, {
    x: 3.7, y: yRoadTop + 0.006, z: 76.8,
  }), M.lineYellow);
  const wLines = [];
  for (let i = 0; i < 4; i++) {
    const pz = 66.0 + i * 6.2;
    wLines.push(G.box(2.4, 0.008, 0.10, { x: 8.4, y: yRoadTop + 0.006, z: pz - 2.4 }));
    wLines.push(G.box(2.4, 0.008, 0.10, { x: 8.4, y: yRoadTop + 0.006, z: pz + 2.4 }));
    wLines.push(G.box(0.10, 0.008, 4.9, { x: 7.2, y: yRoadTop + 0.006, z: pz }));
    wLines.push(G.box(2.4, 0.008, 0.10, { x: -1.0, y: yRoadTop + 0.006, z: pz - 2.4 }));
    wLines.push(G.box(2.4, 0.008, 0.10, { x: -1.0, y: yRoadTop + 0.006, z: pz + 2.4 }));
    wLines.push(G.box(0.10, 0.008, 4.9, { x: 0.2, y: yRoadTop + 0.006, z: pz }));
  }
  addPart(ctx, parent, "cen-plaza-wlines", mergeGeos(wLines), M.lineWhite);

  // E) 中央羽毛球/排球场 1:1 翻新（彻底取代杂乱旧球场！实测 ESEpzaGo... 484cm 水泥路 + 322cm 粉红边坪）
  // 1) 游乐场与羽毛球场之间的 4.8m 宽南北向混凝土步行道（x ∈ [-52.8, -48.0], z ∈ [62.2, 85.8]，备注「这个方向有一条水泥路路」）
  addPart(ctx, parent, "playground-east-walkway", G.box(4.8, 0.08, 23.6, {
    x: -50.4, y: 0.04, z: 74.0, uvScale: 1.0, uvScaleV: 4.5,
  }), M.groundConcrete);

  // 2) 统一清爽的粉红水泥球场底坪（x ∈ [-48.0, -3.9], z ∈ [62.2, 85.8], topY = 0.12）+ 北沿混凝土路沿石
  addPart(ctx, parent, "west-courts-pink-apron", G.box(44.1, 0.12, 23.6, {
    x: -25.95, y: 0.06, z: 74.0, uvScale: 7.5, uvScaleV: 4.2,
  }), M.courtPinkApron);
  addPart(ctx, parent, "west-courts-north-curb", G.box(23.2, 0.16, 0.22, {
    x: -36.4, y: 0.08, z: 62.25,
  }), M.groundCurb);

  // 3) 西侧 3 块东西向羽毛球场（cx = -36.6, cz = 66.2 / 74.0 / 81.8, 每块 13.4m × 6.1m，黄杆白网！实拍 CRE1NaGp...）
  const badmPoles = [], badmNets = [];
  for (const [bi, bz] of [66.2, 74.0, 81.8].entries()) {
    addPart(ctx, parent, `west-badm-court-${bi}`, G.plane(13.4, 6.1, {
      x: -36.6, y: 0.128, z: bz, rotX: -Math.PI / 2,
    }), M.courtBadmintonEW);
    // 两侧黄钢球网柱 + 半透白网格球网（沿南北横跨球场中央 x = -36.6）
    badmPoles.push(
      G.cylinder(0.035, 0.040, 1.56, { x: -36.6, y: 0.12, z: bz - 3.12, radialSegments: 8 }),
      G.cylinder(0.035, 0.040, 1.56, { x: -36.6, y: 0.12, z: bz + 3.12, radialSegments: 8 }),
    );
    badmNets.push(
      G.box(0.02, 0.72, 6.18, { x: -36.6, y: 1.24, z: bz }),
      G.box(0.035, 0.06, 6.22, { x: -36.6, y: 1.62, z: bz }),
    );
  }

  // 4) 东侧 2 块南北向排球/羽毛球场（cx = -19.8 / -10.2, cz = 74.0, 每块 8.0m × 17.5m，黄杆白网！实拍平面规划 X=-18.2）
  for (const [vi, vx] of [-19.8, -10.2].entries()) {
    addPart(ctx, parent, `west-volley-court-${vi}`, G.plane(8.0, 17.5, {
      x: vx, y: 0.128, z: 74.0, rotX: -Math.PI / 2,
    }), M.courtVolleyballNS);
    badmPoles.push(
      G.cylinder(0.042, 0.048, 2.25, { x: vx - 4.12, y: 0.12, z: 74.0, radialSegments: 8 }),
      G.cylinder(0.042, 0.048, 2.25, { x: vx + 4.12, y: 0.12, z: 74.0, radialSegments: 8 }),
    );
    badmNets.push(
      G.box(8.18, 0.92, 0.02, { x: vx, y: 1.82, z: 74.0 }),
      G.box(8.22, 0.07, 0.035, { x: vx, y: 2.30, z: 74.0 }),
    );
  }
  addPart(ctx, parent, "west-courts-poles", mergeGeos(badmPoles), M.poleYellow);
  addPart(ctx, parent, "west-courts-nets", mergeGeos(badmNets), M.netMesh);

  // 5) 球场边规整方形树池（西缘 3 处 + 北缘 2 处，实拍 ESEpzaGo... & CQk1NaGp...）
  const courtPits = [[-46.6, 63.2], [-46.6, 72.5], [-46.6, 82.0], [-34.5, 62.9], [-25.6, 62.9]];
  const pitSoilGeos = [], pitCurbGeos = [];
  for (const [px, pz] of courtPits) {
    pitSoilGeos.push(G.box(1.15, 0.13, 1.15, { x: px, y: 0.068, z: pz }));
    pitCurbGeos.push(
      G.box(1.32, 0.15, 0.10, { x: px, y: 0.078, z: pz - 0.62 }),
      G.box(1.32, 0.15, 0.10, { x: px, y: 0.078, z: pz + 0.62 }),
      G.box(0.10, 0.15, 1.14, { x: px - 0.62, y: 0.078, z: pz }),
      G.box(0.10, 0.15, 1.14, { x: px + 0.62, y: 0.078, z: pz }),
    );
  }
  addPart(ctx, parent, "west-courts-pit-soil", mergeGeos(pitSoilGeos), M.pitSoil);
  addPart(ctx, parent, "west-courts-pit-curb", mergeGeos(pitCurbGeos), M.groundCurb);

  // 6) 实拍精准围栏：排球场北围栏（仅东半 x∈[-24.8, -3.7]，西半羽毛球场无北栏！）+ 排球场南围栏（东端留入口）+ 东缘向内两级金黄大理石看台
  buildSilverFence(ctx, parent, "badm-fence-n", -24.8, 62.2, -3.7, 62.2, M);
  buildSilverFence(ctx, parent, "badm-fence-s", -24.8, 85.6, -6.5, 85.6, M);
  addPart(ctx, parent, "badm-bleacher-backwall", G.box(0.30, 0.78, 23.0, { x: -3.75, y: 0.39, z: 73.7 }), M.fenceBrick);
  addPart(ctx, parent, "badm-bleacher-in-hi", G.box(0.58, 0.78, 22.8, { x: -4.18, y: 0.39, z: 73.7, uvScale: 0.6, uvScaleV: 18.0 }), M.yellowMarble);
  addPart(ctx, parent, "badm-bleacher-in-lo", G.box(0.58, 0.42, 22.8, { x: -4.76, y: 0.21, z: 73.7, uvScale: 0.6, uvScaleV: 18.0 }), M.yellowMarble);

  // F) 东侧南排球/篮球场北围栏（精确收口于 x=31.8 严丝合缝接一号楼南门柱！）+ 西缘向内下沉两级金黄大理石看台
  buildSilverFence(ctx, parent, "scourt-fence-n-turn", 11.1, 62.8, 31.8, 62.8, M);
  addPart(ctx, parent, "scourt-bleacher-backwall", G.box(0.30, 0.78, 23.8, { x: 11.15, y: 0.39, z: 74.8 }), M.fenceBrick);
  addPart(ctx, parent, "scourt-bleacher-in-hi", G.box(0.58, 0.78, 23.6, { x: 11.58, y: 0.39, z: 74.8, uvScale: 0.6, uvScaleV: 19.0 }), M.yellowMarble);
  addPart(ctx, parent, "scourt-bleacher-in-lo", G.box(0.58, 0.42, 23.6, { x: 12.16, y: 0.21, z: 74.8, uvScale: 0.6, uvScaleV: 19.0 }), M.yellowMarble);

  // G) 1:1 儿童游乐场（X ∈ [-92.8, -52.8], Z ∈ [62.2, 88.5]，完全取代空白草坪！）
  buildChildrenPlayground(ctx, group(ctx, "children-playground-1to1", parent), M);
}

/** 1:1 还原一教南侧儿童游乐场（红砖矮墙白球柱+银铁栏杆拱形大门+青绿/砖红塑胶地垫+红顶大滑梯+黄顶城堡滑梯+蜂巢攀爬架+木屋秋千+粉色攀爬球+弹簧摇摇马） */
function buildChildrenPlayground(ctx, parent, M) {
  const x0 = -92.8, x1 = -52.8, z0 = 62.2, z1 = 88.5;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const yFloor = 0.14;

  // 1) 西侧衔接沿湖路的平滑混凝土支路（x ∈ [-98.0, -92.8], z ∈ [62.2, 91.5]，让 DJI_0436_f2 左侧路口彻底贯通！）
  addPart(ctx, parent, "play-west-link-road", G.box(5.4, 0.08, 29.3, {
    x: -95.4, y: 0.04, z: 76.85, uvScale: 1.0, uvScaleV: 5.0,
  }), M.groundConcrete);

  // 2) 游乐场青绿 EPDM 塑胶软地垫 + 北沿/东沿砖红塑胶边带（实拍 Bek1NaGo / BeE1NaGp / ESEpzaGo！）
  addPart(ctx, parent, "play-floor-teal", G.box(w - 0.3, yFloor, d - 0.3, {
    x: cx, y: yFloor / 2, z: cz, uvScale: 10.0, uvScaleV: 6.5,
  }), M.playRubberTeal);
  addPart(ctx, parent, "play-floor-red-n", G.box(w - 0.8, 0.012, 2.2, {
    x: cx, y: yFloor + 0.006, z: z0 + 1.35, uvScale: 12.0, uvScaleV: 1.0,
  }), M.playRubberRed);
  addPart(ctx, parent, "play-floor-red-e", G.box(2.1, 0.012, d - 2.7, {
    x: x1 - 1.35, y: yFloor + 0.006, z: (z0 + 2.45 + z1 - 0.25) / 2, uvScale: 1.0, uvScaleV: 8.0,
  }), M.playRubberRed);

  // 3) 四周陶红瓷砖矮墙 + 方砖柱墩白石球 + 银色竖杆带底圆环围栏 + 东侧拱形双开铁艺大门（z ∈ [75.8, 79.4]）
  const wallGeos = [], ballGeos = [], steelGeos = [];
  const addFenceSide = (ax, az, bx, bz, skipMin = null, skipMax = null) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const isX = Math.abs(dx) >= Math.abs(dz);
    const spans = Math.max(2, Math.round(len / 3.6));
    for (let i = 0; i <= spans; i++) {
      const t = i / spans;
      const px = ax + dx * t, pz = az + dz * t;
      const coord = isX ? px : pz;
      const inGap = skipMin !== null && coord > skipMin + 0.2 && coord < skipMax - 0.2;
      if (!inGap) {
        wallGeos.push(worldBox(0.42, 1.92, 0.42, 0.8, 0.8, { x: px, y: 0.96, z: pz }));
        ballGeos.push(G.sphere(0.14, { x: px, y: 2.04, z: pz, widthSegments: 10, heightSegments: 8 }));
      }
      if (i < spans) {
        const t1 = (i + 1) / spans;
        const mx = ax + dx * ((t + t1) / 2), mz = az + dz * ((t + t1) / 2);
        const mc = isX ? mx : mz;
        const segLen = len / spans;
        if (skipMin !== null && mc >= skipMin && mc <= skipMax) continue;
        // 红砖矮墙底座 (高 0.58m)
        wallGeos.push(worldBox(isX ? segLen : 0.28, 0.58, isX ? 0.28 : segLen, 1.4, 0.6, { x: mx, y: 0.29, z: mz }));
        // 银色上下横杆 + 竖向栅栏杆 + 底部小装饰圆环
        steelGeos.push(
          G.box(isX ? segLen : 0.05, 0.05, isX ? 0.05 : segLen, { x: mx, y: 0.68, z: mz }),
          G.box(isX ? segLen : 0.05, 0.05, isX ? 0.05 : segLen, { x: mx, y: 0.88, z: mz }),
          G.box(isX ? segLen : 0.05, 0.05, isX ? 0.05 : segLen, { x: mx, y: 1.82, z: mz }),
        );
        const nP = Math.max(4, Math.floor(segLen / 0.22));
        for (let k = 1; k < nP; k++) {
          const f = t + (t1 - t) * (k / nP);
          steelGeos.push(G.box(0.022, 1.24, 0.022, { x: ax + dx * f, y: 1.28, z: az + dz * f }));
        }
      }
    }
  };
  addFenceSide(x0, z0, x1, z0); // 北墙
  addFenceSide(x0, z1, x1, z1); // 南墙
  addFenceSide(x0, z0, x0, z1); // 西墙
  addFenceSide(x1, z0, x1, z1, 75.8, 79.4); // 东墙（大门留口）

  // 东侧大门双柱 + 拱顶双扇银色铁艺大门（实拍 BeE1NaGp & CRE1NaGp！）
  for (const gz of [75.8, 79.4]) {
    wallGeos.push(worldBox(0.48, 2.25, 0.48, 0.8, 0.8, { x: x1, y: 1.125, z: gz }));
    ballGeos.push(G.sphere(0.16, { x: x1, y: 2.38, z: gz, widthSegments: 10, heightSegments: 8 }));
  }
  const gateCZ = 77.6, gateW = 3.2;
  steelGeos.push(
    G.box(0.06, 0.06, gateW, { x: x1, y: 0.22, z: gateCZ }),
    G.box(0.06, 0.06, gateW, { x: x1, y: 1.12, z: gateCZ }),
    G.box(0.06, 0.06, gateW, { x: x1, y: 2.02, z: gateCZ }),
  );
  for (let k = -7; k <= 7; k++) {
    const gz = gateCZ + k * 0.21;
    const archH = 2.02 + 0.42 * Math.cos((k / 7.5) * (Math.PI / 2));
    steelGeos.push(G.box(0.026, archH - 0.22, 0.026, { x: x1, y: 0.22 + (archH - 0.22) / 2, z: gz }));
  }
  addPart(ctx, parent, "play-fence-brick", mergeGeos(wallGeos), M.playBrickWall);
  addPart(ctx, parent, "play-fence-balls", mergeGeos(ballGeos), M.playWhite);
  addPart(ctx, parent, "play-fence-steel", mergeGeos(steelGeos), M.steelSilver);
  // 大门蓝色提示小牌
  addPart(ctx, parent, "play-gate-bluesign", G.box(0.04, 0.42, 0.30, { x: x1 + 0.06, y: 1.32, z: gateCZ + 0.45 }), M.playBlue);

  // 4) 场地内 3 座圆形红砖树池 + 场地西南路口圆树池与圆交通镜（实拍 DJI_0436_f2！）
  const ringPts = [
    [-71.8, 77.8, 1.35, yFloor], // 游乐场中央大树树池
    [-55.2, 83.2, 1.05, yFloor], // 东南角小树树池
    [-89.2, 83.8, 1.05, yFloor], // 西南角树池
  ];
  const ringBrick = [], ringSoil = [];
  for (const [rx, rz, rr, baseY] of ringPts) {
    ringSoil.push(G.cylinder(rr - 0.14, rr - 0.14, 0.18, { x: rx, y: baseY, z: rz, radialSegments: 16 }));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      ringBrick.push(G.box(0.24, 0.26, rr * 0.48, {
        x: rx + Math.cos(a) * rr, y: baseY + 0.13, z: rz + Math.sin(a) * rr, rotY: -a,
      }));
    }
  }
  // 0436 的低圆树池与 442、445 的方树穴同在方砖平台上。
  for(const [i,{x,z,r}] of terraceTrees.entries()){
    if(i){
      ringSoil.push(G.box(2*r,.12,2*r,{x,y:terraceY-.082,z}));
      continue;
    }
    ringSoil.push(G.cylinder(r-.08,r-.08,.23,{x,y:terraceY-.12,z,radialSegments:40}));
    for(let k=0;k<36;k++){
      const a=k*Math.PI/18;
      ringBrick.push(G.box(.2,.225,.24,{
        x:x+Math.cos(a)*r,y:terraceY+.102,z:z+Math.sin(a)*r,rotY:-a,
      }));
    }
  }
  addPart(ctx, parent, "play-tree-rings", mergeGeos(ringBrick), M.playBrickWall);
  addPart(ctx, parent, "play-tree-soil", mergeGeos(ringSoil), M.pitSoil);
  // 路口圆形反光指示牌（DJI_0436_f2 左前路灯旁）
  addPart(ctx, parent, "junction-sign-pole", G.cylinder(0.035, 0.04, 2.35, { x: -93.6, y: 0.16, z: 91.1, radialSegments: 8 }), M.steelSilver);
  const sign=group(ctx,"junction-sign-disc",parent);
  const disc=(r,x,h)=>G.cylinder(r,r,h,{x,y:2.25,z:91.1,base:false,rotZ:Math.PI/2,radialSegments:40});
  addPart(ctx,sign,"junction-sign-back",disc(.362,-93.6,.052),M.playRed);
  addPart(ctx,sign,"junction-sign-face",disc(.303,-93.568,.018),M.playWhite);
  const arrow=new THREE.Shape([[.105,-.184],[.105,.06],[-.038,.06],[-.038,-.014],
    [-.204,.104],[-.038,.222],[-.038,.149],[.14,.149],[.188,.1],[.188,-.184]]
    .map(([z,y])=>new THREE.Vector2(-z,y)));
  addPart(ctx,sign,"junction-right-turn",new THREE.ExtrudeGeometry(arrow,{depth:.009,bevelEnabled:false})
    .rotateY(Math.PI/2).translate(-93.557,2.25,91.1),material(ctx,"junction-ink",{color:"#222829"}));

  // 5) 游乐设施集合容器（按颜色合批，低 DrawCall 又鲜亮！）
  const bRed = [], bOrg = [], bYel = [], bGrn = [], bTeal = [], bBlu = [], bPnk = [], bWod = [], bWht = [], bMtl = [];

  // A. 标志性彩色蜂巢六角钻洞攀爬架 (-60.8, 82.8，实拍 Bek1NaGo / BeE1NaGp 正前景！)
  const addHexPod = (px, py, pz, r, colArrA, colArrB) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const sx = px + Math.cos(a) * r * 0.86;
      const sy = py + Math.sin(a) * r * 0.86;
      const tgt = k % 2 === 0 ? colArrA : colArrB;
      tgt.push(G.box(r * 0.92, 0.14, r * 0.96, { x: sx, y: sy, z: pz, rotZ: a + Math.PI / 2 }));
    }
  };
  const hcx = -60.8, hcz = 82.6, hr = 0.68;
  addHexPod(hcx - 1.25, yFloor + hr, hcz + 0.15, hr, bGrn, bYel);
  addHexPod(hcx,        yFloor + hr, hcz - 0.10, hr, bRed, bBlu);
  addHexPod(hcx + 1.25, yFloor + hr, hcz + 0.15, hr, bGrn, bRed);
  addHexPod(hcx - 0.62, yFloor + hr * 2.45, hcz, hr, bRed, bYel);
  addHexPod(hcx + 0.62, yFloor + hr * 2.45, hcz, hr, bGrn, bBlu);

  // B. 主大型红顶热带椰树组合滑梯 (-63.8, 72.8，实拍 Bek1NaGo 中景最高设施！)
  const sx = -63.8, sz = 72.8;
  // 4 根主立柱 + 两层游戏平台
  for (const [ox, oz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3], [3.4, -1.0], [3.4, 1.0]]) {
    bMtl.push(G.cylinder(0.06, 0.06, 4.4, { x: sx + ox, y: yFloor, z: sz + oz, radialSegments: 8 }));
  }
  bYel.push(
    G.box(2.8, 0.16, 2.8, { x: sx, y: yFloor + 1.75, z: sz }),
    G.box(2.2, 0.16, 2.2, { x: sx + 2.3, y: yFloor + 1.35, z: sz }),
  );
  // 护栏与彩色装饰侧板 + 透明半球观景窗
  bBlu.push(
    G.box(2.6, 0.92, 0.12, { x: sx, y: yFloor + 2.28, z: sz - 1.32 }),
    G.box(0.12, 0.92, 2.0, { x: sx + 3.4, y: yFloor + 1.88, z: sz }),
  );
  bYel.push(G.box(0.12, 0.95, 2.4, { x: sx + 1.32, y: yFloor + 2.28, z: sz }));
  bWht.push(G.sphere(0.42, { x: sx + 1.55, y: yFloor + 2.25, z: sz + 0.2, widthSegments: 10, heightSegments: 8 }));
  // 2 座红顶亭盖 + 绿色椰叶顶饰
  bRed.push(
    G.cylinder(0.22, 1.95, 1.05, { x: sx, y: yFloor + 4.35, z: sz, radialSegments: 4, rotY: Math.PI / 4 }),
    G.cylinder(0.18, 1.45, 0.85, { x: sx + 2.3, y: yFloor + 3.75, z: sz, radialSegments: 4, rotY: Math.PI / 4 }),
  );
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    bGrn.push(G.box(0.85, 0.08, 0.24, {
      x: sx + Math.cos(a) * 0.45, y: yFloor + 5.42, z: sz + Math.sin(a) * 0.45, rotY: -a, rotZ: -0.25,
    }));
  }
  // 标志性橙色大弯滑梯（朝南滑出）+ 黄色直滑梯（朝东滑出）+ 北侧登梯
  for (let i = 0; i < 6; i++) {
    const f = i / 5;
    const ang = f * 0.72;
    const cxS = sx - 0.5 - Math.sin(ang) * 1.4;
    const czS = sz + 1.35 + f * 3.1;
    const cyS = yFloor + 1.70 * (1 - f) + 0.22;
    bOrg.push(G.box(0.82, 0.14, 0.85, { x: cxS, y: cyS, z: czS, rotX: 0.46, rotY: -ang * 0.6 }));
    bOrg.push(
      G.box(0.08, 0.34, 0.85, { x: cxS - 0.38, y: cyS + 0.15, z: czS, rotX: 0.46, rotY: -ang * 0.6 }),
      G.box(0.08, 0.34, 0.85, { x: cxS + 0.38, y: cyS + 0.15, z: czS, rotX: 0.46, rotY: -ang * 0.6 }),
    );
  }
  bYel.push(G.box(2.8, 0.14, 0.78, { x: sx + 4.5, y: yFloor + 0.76, z: sz, rotZ: -0.45 }));
  bWht.push(G.box(0.85, 0.14, 2.4, { x: sx - 1.9, y: yFloor + 0.92, z: sz - 0.6, rotZ: 0.62 }));

  // C. 西北黄色圆顶城堡组合滑梯 (-80.2, 70.5，实拍 BME1NaGo 远处左后！)
  const yx = -80.2, yz = 70.5;
  for (const [ox, oz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
    bMtl.push(G.cylinder(0.055, 0.055, 3.6, { x: yx + ox, y: yFloor, z: yz + oz, radialSegments: 8 }));
  }
  bYel.push(
    G.box(2.3, 0.16, 2.3, { x: yx, y: yFloor + 1.55, z: yz }),
    G.sphere(1.38, { x: yx, y: yFloor + 3.55, z: yz, widthSegments: 12, heightSegments: 8 }),
    G.box(2.2, 0.85, 0.12, { x: yx, y: yFloor + 2.05, z: yz - 1.12 }),
    G.box(2.5, 0.14, 0.72, { x: yx + 2.1, y: yFloor + 0.82, z: yz + 0.3, rotZ: -0.48 }), // 东侧黄滑梯
    G.box(0.72, 0.14, 2.5, { x: yx - 0.3, y: yFloor + 0.82, z: yz + 2.1, rotX: 0.48 }),  // 南侧黄滑梯
  );
  bWht.push(G.box(0.82, 0.14, 2.2, { x: yx + 0.2, y: yFloor + 0.85, z: yz - 1.9, rotX: -0.58 })); // 白色攀岩坡
  bRed.push(G.box(0.55, 0.45, 0.14, { x: yx, y: yFloor + 2.1, z: yz + 1.12 }));

  // D. 西南木质小木屋 + 绿人字顶 + A 字秋千攀爬架 (-80.5, 81.8，实拍 BME1NaGo 中景！)
  const wx = -80.5, wz = 81.8;
  for (const [ox, oz] of [[-1.1, -0.9], [1.1, -0.9], [-1.1, 0.9], [1.1, 0.9]]) {
    bWod.push(G.box(0.14, 2.8, 0.14, { x: wx + ox, y: yFloor + 1.4, z: wz + oz }));
  }
  bWod.push(
    G.box(2.3, 0.14, 1.9, { x: wx, y: yFloor + 1.15, z: wz }),
    G.box(2.2, 0.75, 0.08, { x: wx, y: yFloor + 1.58, z: wz + 0.90 }),
    G.box(0.75, 0.12, 1.85, { x: wx - 1.65, y: yFloor + 0.62, z: wz, rotZ: 0.56 }), // 木楼梯
  );
  bGrn.push(
    G.box(2.6, 0.10, 1.35, { x: wx, y: yFloor + 3.05, z: wz - 0.52, rotX: -0.52 }),
    G.box(2.6, 0.10, 1.35, { x: wx, y: yFloor + 3.05, z: wz + 0.52, rotX: 0.52 }),
  );
  bBlu.push(G.box(0.12, 0.95, 1.45, { x: wx + 1.08, y: yFloor + 1.65, z: wz }));
  // 东侧相连 A 字秋千架
  bWod.push(
    G.box(2.8, 0.14, 0.14, { x: wx + 2.5, y: yFloor + 2.55, z: wz }),
    G.box(0.12, 2.75, 0.12, { x: wx + 3.7, y: yFloor + 1.32, z: wz - 0.72, rotX: 0.28 }),
    G.box(0.12, 2.75, 0.12, { x: wx + 3.7, y: yFloor + 1.32, z: wz + 0.72, rotX: -0.28 }),
  );
  bOrg.push(G.box(0.55, 0.06, 0.28, { x: wx + 2.4, y: yFloor + 0.68, z: wz }));
  bMtl.push(
    G.cylinder(0.014, 0.014, 1.85, { x: wx + 2.18, y: yFloor + 0.68, z: wz, radialSegments: 6 }),
    G.cylinder(0.014, 0.014, 1.85, { x: wx + 2.62, y: yFloor + 0.68, z: wz, radialSegments: 6 }),
  );

  // E. 粉色网格半球攀爬穹顶 (-71.5, 70.5，实拍 BME1NaGo / Bek1NaGo 大树旁！)
  const dxD = -71.5, dzD = 70.5;
  bPnk.push(G.sphere(1.45, { x: dxD, y: yFloor + 0.25, z: dzD, widthSegments: 8, heightSegments: 6 }));
  bWht.push(G.cylinder(1.50, 1.54, 0.22, { x: dxD, y: yFloor, z: dzD, radialSegments: 8 }));

  // F. 6 组彩色弹簧摇摇马/摩托车（南侧前排 3 组：青绿推土机+鲜绿摩托+珊瑚橙滑板车，北侧红带 3 组！实拍 BME1NaGo！）
  const rockers = [
    [-71.2, 84.8, bTeal, 0.15],
    [-73.5, 84.5, bGrn,  0.18],
    [-75.8, 84.2, bOrg,  0.12],
    [-76.5, 64.6, bBlu, -0.10],
    [-72.0, 64.6, bGrn,  0.05],
    [-67.5, 64.6, bYel, -0.08],
  ];
  for (const [rx, rz, colArr, rotY] of rockers) {
    bMtl.push(G.cylinder(0.11, 0.12, 0.34, { x: rx, y: yFloor, z: rz, radialSegments: 8 }));
    colArr.push(
      G.box(0.88, 0.42, 0.30, { x: rx, y: yFloor + 0.56, z: rz, rotY }),
      G.box(0.28, 0.26, 0.26, { x: rx + Math.cos(rotY) * 0.28, y: yFloor + 0.84, z: rz - Math.sin(rotY) * 0.28, rotY }),
    );
    bBlu.push(G.box(0.06, 0.22, 0.34, { x: rx + Math.cos(rotY) * 0.22, y: yFloor + 0.94, z: rz - Math.sin(rotY) * 0.22, rotY }));
  }

  addPart(ctx, parent, "play-eq-red",    mergeGeos(bRed),  M.playRed);
  addPart(ctx, parent, "play-eq-orange", mergeGeos(bOrg),  M.playOrange);
  addPart(ctx, parent, "play-eq-yellow", mergeGeos(bYel),  M.playYellow);
  addPart(ctx, parent, "play-eq-green",  mergeGeos(bGrn),  M.playGreen);
  addPart(ctx, parent, "play-eq-teal",   mergeGeos(bTeal), M.playTeal);
  addPart(ctx, parent, "play-eq-blue",   mergeGeos(bBlu),  M.playBlue);
  addPart(ctx, parent, "play-eq-pink",   mergeGeos(bPnk),  M.playPink);
  addPart(ctx, parent, "play-eq-wood",   mergeGeos(bWod),  M.playWood);
  addPart(ctx, parent, "play-eq-white",  mergeGeos(bWht),  M.playWhite);
  addPart(ctx, parent, "play-eq-metal",  mergeGeos(bMtl),  M.playDarkMetal);
}

function buildSilverFence(ctx, parent, name, x0, z0, x1, z1, M) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const isX = Math.abs(dx) >= Math.abs(dz);
  addPart(ctx, parent, `${name}-base`, G.box(isX ? len : 0.30, 0.48, isX ? 0.30 : len, { x: cx, y: 0.24, z: cz }), M.fenceBrick);
  const bars = [
    G.box(isX ? len : 0.06, 0.06, isX ? 0.06 : len, { x: cx, y: 0.62, z: cz }),
    G.box(isX ? len : 0.06, 0.06, isX ? 0.06 : len, { x: cx, y: 2.38, z: cz }),
  ];
  const posts = Math.max(2, Math.floor(len / 2.8));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    bars.push(G.box(0.08, 2.08, 0.08, { x: x0 + dx * t, y: 1.50, z: z0 + dz * t }));
  }
  const pickets = Math.floor(len / 0.36);
  for (let i = 1; i < pickets; i++) {
    const t = i / pickets;
    bars.push(G.box(0.026, 1.84, 0.026, { x: x0 + dx * t, y: 1.50, z: z0 + dz * t }));
  }
  addPart(ctx, parent, `${name}-steel`, mergeGeos(bars), M.steelSilver);
}

/* ==================== 2. 办公楼（1:1 精修：5F通长茶色玻璃+菱形小窗+双坡台阶+东北北突翼+三层花坛） ==================== */
// DJI_0445、0962、0964：双坡旧瓦、中央山花、东端水箱及两侧封檐。
function buildOfficeRoof(ctx,parent,M,cx,H,w,zN,zS){
  const run=(zS-zN)/2+0.18,rise=1.24,zc=(zN+zS)/2;
  const tiles=material(ctx,"off-clay-tiles",{map:CEN("office-tiles.jpg"),roughness:0.94});
  const roof=[],edges=[];
  for(const dir of [-1,1]){
    roof.push(G.box(w-0.36,0.17,Math.hypot(run,rise),{
      x:cx,y:H+rise/2+0.16,z:zc+dir*run/2,rotX:dir*Math.atan(rise/run),uvScale:5,uvScaleV:5,
    }));
    edges.push(G.box(w,0.18,0.19,{x:cx,y:H+0.06,z:zc+dir*run}));
  }
  const profile=new THREE.Shape();
  profile.moveTo(-run,0);profile.lineTo(-run,0.58);profile.lineTo(0,rise+0.45);
  profile.lineTo(run,0.58);profile.lineTo(run,0);profile.closePath();
  for(const x of [cx-w/2,cx+w/2-0.24]){
    edges.push(G.extrude(profile,{depth:0.24,x,y:H-0.02,z:zc,rotY:Math.PI/2}));
  }
  const gable=new THREE.Shape();
  gable.moveTo(-5.3,0);gable.lineTo(-5.3,0.65);gable.lineTo(0,2.38);
  gable.lineTo(5.3,0.65);gable.lineTo(5.3,0);gable.closePath();
  edges.push(G.extrude(gable,{depth:0.25,x:cx,y:H,z:zS-0.24}));
  edges.push(G.box(w,0.62,0.23,{x:cx,y:H+0.31,z:zS-0.13}));
  roof.push(G.cylinder(0.14,0.14,w-0.36,{base:false,x:cx,y:H+rise+0.24,z:zc,rotZ:Math.PI/2,uvScale:1,uvScaleV:10}));
  const tankX=cx+w/2-2.16;
  roof.push(G.box(3.35,0.22,4.12,{x:tankX,y:H+0.09,z:zN-2.06,uvScale:0.6,uvScaleV:2}));
  addPart(ctx,parent,"off-pitched-roof",mergeGeos(roof),tiles);
  addPart(ctx,parent,"off-gable-and-eaves",mergeGeos(edges),M.officePlaster);
  const tank=[G.cylinder(0.47,0.47,1.67,{base:false,x:tankX,y:H+0.86,z:zN-0.93,rotX:Math.PI/2})];
  for(const dz of [-1.58,-0.32]){
    tank.push(G.box(0.89,0.27,0.08,{x:tankX,y:H+0.32,z:zN+dz}));
    tank.push(G.torus(0.474,0.023,{x:tankX,y:H+0.86,z:zN+dz}));
  }
  addPart(ctx,parent,"off-water-tank",mergeGeos(tank),M.steelSilver);
}

function buildOfficeBuildingAndLawn(ctx, parent, M) {
  const x0 = -17.4, x1 = 24.4, w = x1 - x0, cx = (x0 + x1) / 2; // 41.8m wide, cx = 3.5
  const zN = 28.3, zS = 47.5, d = zS - zN, cz = (zN + zS) / 2;   // 19.2m deep
  const flH = 3.55, mainH = 4 * flH + 0.5; // 14.7m（1~4层）
  const topH = 3.45; // 5层全景茶色玻璃层
  const H = mainH + topH; // 18.15m

  // 1) 主体体块（世界等比例马赛克 UV，1F 中央留 5.6m 贯通穿堂）
  const breezeW = 5.6;
  const sideW = (w - breezeW) / 2; // 18.1m
  const bodyD = d - 2.6; // 16.6m (z ∈ [30.9, 47.5])
  const bodyCZ = zS - bodyD / 2;

  addPart(ctx, parent, "off-1f-w", worldBox(sideW, flH, bodyD, 3.0, 3.0, {
    x: x0 + sideW / 2, y: flH / 2, z: bodyCZ,
  }), M.officeMosaic);
  addPart(ctx,parent,"off-1f-e",mergeGeos([
    worldBox(sideW-3.4,flH,bodyD,3,3,{x:x1-(sideW-3.4)/2,y:flH/2,z:bodyCZ}),
    worldBox(3.4,flH,bodyD-5,3,3,{x:cx+breezeW/2+1.7,y:flH/2,z:bodyCZ+2.5}),
  ]),M.officeMosaic);
  // DJI_0964：走廊北望可见楼梯井，底层通道在楼梯西侧。
  const stairW=3.4, stairX=cx+breezeW/2, stairZ=zN+2.6;
  const upper=[];
  for(const [a,b] of [[x0,stairX],[stairX+stairW,x1]]){
    upper.push(worldBox(b-a,H-flH,bodyD,3,3,{x:(a+b)/2,y:(flH+H)/2,z:bodyCZ}));
  }
  upper.push(worldBox(stairW,H-flH,bodyD-5,3,3,{
    x:stairX+stairW/2,y:(flH+H)/2,z:bodyCZ+2.5,
  }));
  addPart(ctx,parent,"off-upper-body",mergeGeos(upper),M.officeMosaic);
  const stair=[],guard=[];
  for(let fl=0;fl<4;fl++){
    const sy=fl*flH+(fl?0.19:0.41);
    const rise=((fl+1)*flH+0.19-sy)/20;
    for(let n=0;n<20;n++){
      const forward=n<10;
      stair.push(G.box(1.62,0.20,0.31,{
        x:stairX+(forward?2.53:0.87),y:sy+rise*(n+1)-0.1,
        z:stairZ+0.15+(forward?n:19-n)*0.3,
      }));
    }
    stair.push(G.box(stairW,0.2,1.95,{x:stairX+1.7,y:sy+rise*10-0.1,z:stairZ+3.975}));
    guard.push(G.box(0.07,0.85,3.05,{x:stairX+1.7,y:sy+rise*5+0.44,z:stairZ+1.51,rotX:-Math.atan(rise/0.30)}));
  }
  addPart(ctx,parent,"off-stair-flights",mergeGeos(stair),M.groundCurb);
  addPart(ctx,parent,"off-stair-spine",mergeGeos(guard),M.officePlaster);
  // 穿堂地坪接前后廊，南门台阶顶面高于北廊。
  const passage=G.box(breezeW,0.13,bodyD+0.8,{x:cx,y:0.523,z:bodyCZ+0.4,uvScale:3,uvScaleV:9});
  const pp=passage.attributes.position;
  for(let i=0;i<pp.count;i++)pp.setY(i,pp.getY(i)+0.345*((pp.getZ(i)-stairZ)/(bodyD+0.8)-0.5));
  addPart(ctx,parent,"off-breeze-floor",passage,M.corridorFloor);
  buildOfficeRoof(ctx,parent,M,cx,H,w,zN,zS);

  // 2) 南立面（z = 47.5）：左右 4 跨深凹井字格遮阳框 + 5F 整排通长茶色玻璃 + 中央半圆弧玻璃窗 + 5F 菱形小窗！
  const gridWingW = 13.8; // 左右深井字格翼宽（各 4 跨）
  const midRecessW = w - 2 * gridWingW; // 中央 14.2m 门廊与弧形窗区
  const gridGeos = [], winBronzeGeos = [], acB = [], acF = [];

  for (const side of [-1, 1]) {
    const sx0 = side < 0 ? x0 : x1 - gridWingW;
    const bayW = gridWingW / 4;
    // 1F~4F 深井字格竖肋与横板
    for (let i = 0; i <= 4; i++) {
      gridGeos.push(worldBox(0.32, mainH, 0.92, 3.0, 3.0, { x: sx0 + i * bayW, y: mainH / 2, z: zS + 0.42 }));
    }
    for (let fl = 0; fl <= 4; fl++) {
      gridGeos.push(worldBox(gridWingW + 0.16, 0.28, 0.96, 3.0, 3.0, { x: sx0 + gridWingW / 2, y: fl * flH + 0.36, z: zS + 0.44 }));
    }
    // 1F~4F 每跨高清茶色多格玻璃窗 + 成对空调外机
    for (let i = 0; i < 4; i++) {
      const bx = sx0 + (i + 0.5) * bayW;
      for (let fl = 0; fl < 4; fl++) {
        const fy = 1.85 + fl * flH;
        winBronzeGeos.push(makeWallPanel(bayW - 0.85, 2.25, { x: bx, y: fy, z: zS + 0.04, facing: "z+" }));
        // 实拍里成对或错落的白色空调外机
        if (i === 0 || i === 3 || (i + fl) % 2 === 1) {
          acB.push(G.box(0.76, 0.52, 0.32, { x: bx - 0.72, y: fy - 0.82, z: zS + 0.32 }));
          acF.push(makeWallPanel(0.72, 0.48, { x: bx - 0.72, y: fy - 0.82, z: zS + 0.49, facing: "z+" }));
          if (i === 3 && fl < 3) {
            acB.push(G.box(0.76, 0.52, 0.32, { x: bx - 0.72, y: fy - 0.24, z: zS + 0.32 }));
            acF.push(makeWallPanel(0.72, 0.48, { x: bx - 0.72, y: fy - 0.24, z: zS + 0.49, facing: "z+" }));
          }
        }
      }
    }
    // 5F 整排连续通长茶色玻璃带（分成 6 格清晰拼接，无拉伸！）
    const pW = gridWingW / 6;
    for (let k = 0; k < 6; k++) {
      winBronzeGeos.push(makeWallPanel(pW - 0.08, 2.25, {
        x: sx0 + (k + 0.5) * pW, y: mainH + 1.75, z: zS + 0.06, facing: "z+",
      }));
    }
    // 底层矮白马赛克红边花池 + 整齐修剪方绿篱
    addPart(ctx, parent, `off-s-planter-${side > 0 ? "e" : "w"}`, worldBox(gridWingW - 0.2, 0.54, 1.38, 2.6, 2.6, {
      x: sx0 + gridWingW / 2, y: 0.27, z: zS + 1.05,
    }), M.officeMosaic);
    addPart(ctx, parent, `off-s-planter-rim-${side > 0 ? "e" : "w"}`, G.box(gridWingW - 0.16, 0.08, 1.42, {
      x: sx0 + gridWingW / 2, y: 0.56, z: zS + 1.05,
    }), M.officeRedGranite);
    addPart(ctx, parent, `off-s-hedge-${side > 0 ? "e" : "w"}`, G.box(gridWingW - 0.65, 0.78, 0.92, {
      x: sx0 + gridWingW / 2, y: 0.92, z: zS + 1.05,
    }), M.hedgeBox);
  }

  // 中央区（2F~4F）两侧宽 4 格横窗 + 中央 3F/4F 半圆形弧窗（带白马赛克弧形腰带！）+ 5F 凸起菱形小窗墙！
  for (const dxOff of [-4.5, 4.5]) {
    for (let fl = 1; fl <= 3; fl++) {
      const fy = fl * flH + 1.9;
      winBronzeGeos.push(makeWallPanel(3.6, 2.15, { x: cx + dxOff, y: fy, z: zS + 0.04, facing: "z+" }));
    }
  }
  // 3F & 4F 标志性半圆形玻璃弧窗 + 中间白色马赛克弧形腰带 + 顶雨篷
  addPart(ctx, parent, "off-arc-win-3f", G.cylinder(2.15, 2.15, 2.15, {
    x: cx, y: 2 * flH + 0.95, z: zS - 0.2, radialSegments: 16, uvScale: 4, uvScaleV: 1,
  }), M.officeWinBronze);
  addPart(ctx, parent, "off-arc-band", G.cylinder(2.30, 2.30, 1.35, {
    x: cx, y: 3 * flH - 0.35, z: zS - 0.2, radialSegments: 16, uvScale: 2, uvScaleV: 0.6,
  }), M.officeMosaic);
  addPart(ctx, parent, "off-arc-win-4f", G.cylinder(2.15, 2.15, 2.25, {
    x: cx, y: 3 * flH + 1.0, z: zS - 0.2, radialSegments: 16, uvScale: 4, uvScaleV: 1,
  }), M.officeWinBronze);
  addPart(ctx, parent, "off-arc-canopy", G.cylinder(2.42, 2.42, 0.28, {
    x: cx, y: 4 * flH - 0.1, z: zS - 0.2, radialSegments: 16,
  }), M.officeMosaic);
  // 5F 中央白色马赛克突出墙 + 菱形小窗（办公楼 TWpDKkxNaGp... 实拍！）
  addPart(ctx, parent, "off-5f-mid-gable", worldBox(5.2, topH + 0.8, 0.9, 3.0, 3.0, {
    x: cx, y: mainH + (topH + 0.8) / 2, z: zS + 0.3,
  }), M.officeMosaic);
  addPart(ctx, parent, "off-5f-diamond-win", G.box(1.12, 1.12, 0.22, {
    x: cx, y: mainH + 1.85, z: zS + 0.72, rotZ: Math.PI / 4,
  }), M.officeWinBronze);

  addPart(ctx, parent, "off-s-grid", mergeGeos(gridGeos), M.officeMosaic);
  addPart(ctx, parent, "off-s-wins", mergeGeos(winBronzeGeos), M.officeWinBronze);
  addPart(ctx, parent, "off-s-acb", mergeGeos(acB), M.acBody);
  addPart(ctx, parent, "off-s-acf", mergeGeos(acF), M.acFront);

  // 3) 中央砖红花岗岩门廊 + 5 级宽红石台阶 + 大电子屏 + 双盆栽 + 两块倾斜「安全教育」展板 + 穿堂板报！
  for(let s=0;s<5;s++){
    const depth=3.9-0.36*s;
    addPart(ctx,parent,`off-step-${s}`,G.box(8.8-s*0.32,0.135*(s+1),depth-0.8,{
      x:cx,y:0.08+0.0675*(s+1),z:zS+(depth+0.8)/2,
    }),M.officeRedGranite);
  }
  addPart(ctx, parent, "off-port-col-l", G.box(0.68, 4.4, 0.68, { x: cx - 3.05, y: 2.2, z: zS + 1.95 }), M.officeRedGranite);
  addPart(ctx, parent, "off-port-col-r", G.box(0.68, 4.4, 0.68, { x: cx + 3.05, y: 2.2, z: zS + 1.95 }), M.officeRedGranite);
  addPart(ctx, parent, "off-port-beam", G.box(7.3, 0.92, 2.6, { x: cx, y: 4.45, z: zS + 1.25 }), M.officeRedGranite);
  // 门廊上方大 LED 电子屏（白色宽框 + 两侧立式音箱）
  addPart(ctx, parent, "off-led-frame", G.box(5.8, 3.45, 0.34, { x: cx, y: 6.65, z: zS + 1.72 }), M.officePlaster);
  addTextPlane(ctx, parent, "off-led-face", {
    x: cx, y: 6.65, z: zS + 1.90, w: 5.4, h: 3.10, facing: "z+", mat: M.officeLed, offset: 0.01,
  });
  // 穿堂右侧正面「请讲普通话 / 请写规范字」标牌
  addTextPlane(ctx, parent, "off-mandarin-sign", {
    x: cx + 4.45, y: 2.55, z: zS + 0.04, w: 2.55, h: 1.28, facing: "z+", mat: M.officeMandarin, offset: 0.02,
  });
  // 穿堂内墙两侧宣传板报（用户备注：通道有板报！）
  addTextPlane(ctx, parent, "off-breeze-board-w", {
    x: cx - breezeW / 2 + 0.04, y: 2.15, z: zS - 3.6, w: 3.4, h: 1.6, facing: "x+", mat: M.officeCorrBoard, offset: 0.02,
  });
  addTextPlane(ctx, parent, "off-breeze-board-e", {
    x: cx + breezeW / 2 - 0.04, y: 2.15, z: zS - 3.6, w: 3.4, h: 1.6, facing: "x-", mat: M.officeCorrBoard, offset: 0.02,
  });
  // 门廊两侧石台上的两盆散尾小棕榈 + 两块倾斜立式「安全教育知识宣传专栏」展板！
  for (const side of [-1, 1]) {
    const px = cx + side * 3.85, pz = zS + 2.05;
    addPart(ctx, parent, `off-pot-${side > 0 ? "e" : "w"}`, G.cylinder(0.32, 0.24, 0.44, { x: px, y: 0.72, z: pz, radialSegments: 12 }), M.potTerracotta);
    addPart(ctx, parent, `off-potleaf-${side > 0 ? "e" : "w"}`, organicFoliageGeo(0.62, {
      x: px, y: 1.48, z: pz, scaleX: 1.15, scaleY: 0.85, scaleZ: 1.15, amp: 0.26, seed: side > 0 ? 8811 : 8812, detail: 1,
    }), M.canopyLight);
    // 倾斜展板支架 + 画面
    const ex = cx + side * 6.0, ez = zS + 2.55;
    addPart(ctx, parent, `off-easel-leg-${side > 0 ? "e" : "w"}`, mergeGeos([
      G.box(0.05, 1.85, 0.05, { x: ex - 0.9, y: 0.92, z: ez - 0.18, rotX: 0.14 }),
      G.box(0.05, 1.85, 0.05, { x: ex + 0.9, y: 0.92, z: ez - 0.18, rotX: 0.14 }),
      G.box(0.05, 1.65, 0.05, { x: ex - 0.9, y: 0.82, z: ez + 0.26, rotX: -0.22 }),
      G.box(0.05, 1.65, 0.05, { x: ex + 0.9, y: 0.82, z: ez + 0.26, rotX: -0.22 }),
    ]), M.steelSilver);
    addPart(ctx, parent, `off-easel-face-${side > 0 ? "e" : "w"}`, G.plane(2.15, 1.38, {
      x: ex, y: 1.25, z: ez + 0.08, rotX: -0.18, uvFlipV: true,
    }), M.officeSafetyEasel);
  }

  // 4) 北立面（z = 28.3）：1~5层开放外走廊 + 露在墙面外侧(z = 30.84)的木门与多格木窗 + 1F伸缩铁门与党务政务公开栏 + 西北花格砖塔 + 东北北突翼！
  const nSlabs=[],nRails=[],nWins=[],nPanels=[],nTrim=[],joinery=[],knobs=[];
  const timber=[M.doorWood,material(ctx,"office-door-walnut",{color:"#572e25"}),
    material(ctx,"office-door-ochre",{color:"#986542"}),material(ctx,"office-door-grey",{color:"#c4c7bf"})];
  const sets=timber.map(()=>[]);
  // 从西往东记录木门及木窗位置，梯口两侧不是等间距的重复开间。
  const doors=[-12.7,-9.6,-6.25,-4.58,-1.02,2.55,10.35,13.36,15.05,18.62,21.97];
  const windows=[-11.2,-7.82,-2.86,0.87,4.48,11.74,16.88,20.25];
  const finish=[[1,0,0,1,2,0,0,1,2,0,1],[0,1,2,1,0,1,1,1,0,0,2],
    [1,0,1,2,1,0,1,2,0,1,0],[2,1,0,2,0,2,1,0,1,1,0],[3,3,3,3,0,0,0,2,1,1,0]];
  for(let fl=0;fl<5;fl++){
    const sy=fl*flH+(fl?0.08:0.30);
    nSlabs.push(G.box(w,0.22,2.6,{x:cx,y:sy,z:zN+1.3,uvScale:16}));
    if(fl){
      nRails.push(G.box(33.85,1.1,0.18,{x:3.325,y:sy+0.6,z:zN+0.10,uvScale:4,uvScaleV:1}));
      nTrim.push(G.box(33.85,0.07,0.23,{x:3.325,y:sy+1.18,z:zN+0.10}));
    }
    doors.forEach((x,i)=>{
      if(!fl&&x>0&&x<stairX)return;
      sets[finish[fl][i]].push(G.box(0.93,2.24,0.09,{x,y:sy+1.23,z:stairZ-0.04}));
      knobs.push(G.box(0.105,0.045,0.095,{x:x+0.34,y:sy+1.11,z:stairZ-0.12}));
      for(const dx of [-0.49,0.49])joinery.push(G.box(0.055,2.61,0.13,{x:x+dx,y:sy+1.415,z:stairZ-0.06}));
      for(const dy of [2.34,2.68])joinery.push(G.box(1.04,0.058,0.13,{x,y:sy+dy,z:stairZ-0.06}));
      nPanels.push(makeWallPanel(0.94,0.34,{x,y:sy+2.49,z:stairZ-0.06,facing:"z-"}));
    });
    for(const x of windows){
      if(!fl&&x>0&&x<stairX)continue;
      nWins.push(makeWallPanel(1.08,1.85,{x,y:sy+1.79,z:stairZ-0.05,facing:"z-"}));
      for(const dx of [-0.54,0,0.54])joinery.push(G.box(0.046,1.87,0.11,{x:x+dx,y:sy+1.79,z:stairZ-0.06}));
      for(const dy of [1.54,2.18,2.71])joinery.push(G.box(1.1,0.048,0.12,{x,y:sy+dy,z:stairZ-0.06}));
      nTrim.push(G.box(1.18,0.08,0.19,{x,y:sy+0.84,z:stairZ-0.08}));
    }
  }
  for(const [i,geos] of sets.entries()){
    addPart(ctx,parent,"off-n-doors-"+i,mergeGeos(geos),timber[i]);
  }
  addPart(ctx,parent,"off-door-handles",mergeGeos(knobs),M.steelSilver);
  addPart(ctx,parent,"off-joinery",mergeGeos(joinery),M.doorWood);
  addPart(ctx,parent,"off-n-transoms",mergeGeos(nPanels),M.officeWoodWin);
  addPart(ctx,parent,"off-n-coping",mergeGeos(nTrim),M.officePlaster);
  // 顶层挑檐封顶
  nSlabs.push(G.box(w, 0.32, 2.8, { x: cx, y: H - 0.16, z: zN + 1.4 }));
  addPart(ctx, parent, "off-n-slabs", mergeGeos(nSlabs), M.corridorFloor);
  addPart(ctx,parent,"off-n-rails",mergeGeos(nRails),material(ctx,"off-aged-rail",{map:CEN("office-rail.jpg"),roughness:0.96}));
  addPart(ctx, parent, "off-n-wins", mergeGeos(nWins), M.officeWoodWin);
  // 1F 北侧中央伸缩铁门 + 「党务政务公开栏」（办公楼 TWpET0xNaGp... 实拍！）
  addPart(ctx,parent,"off-n-irongate",makeWallPanel(1.7,2.62,{x:stairX+0.85,y:1.72,z:stairZ-0.04,facing:"z-"}),M.ironGate);
  addTextPlane(ctx,parent,"off-n-partyboard",{
    x:stairX+0.85,y:1.82,z:stairZ-0.09,w:1.62,h:1.25,facing:"z-",mat:M.officeCorrBoard,offset:0.02,
  });

  // 西北角通高花格砖采光塔（x ∈ [-17.4, -13.6], z ∈ [25.6, 29.8]）+ 东侧底层绿黑板（办公楼 TWpETkxNaGp... 实拍！）
  addPart(ctx, parent, "off-nw-tower", G.box(3.8, H + 1.2, 4.2, {
    x: x0 + 1.9, y: (H + 1.2) / 2, z: zN - 0.6,
  }), M.officePlaster);
  addTextPlane(ctx, parent, "off-nw-lattice-n", {
    x: x0 + 1.9, y: H * 0.54, z: zN - 2.72, w: 2.35, h: H * 0.84, facing: "z-", mat: M.officeLattice, offset: 0.02,
  });
  addPart(ctx, parent, "off-nw-blackboard-e", G.box(0.08, 1.45, 3.2, {
    x: x0 + 3.84, y: 1.85, z: zN - 0.6,
  }), M.blackboardGreen);

  // 东北角北突 5 层转角小翼（东墙连续延至 z=31.1 封闭走廊端头，绝不留空洞！#23 & #32 实拍！）
  addPart(ctx, parent, "off-ne-wing-wall", G.box(1.1, H + 0.5, 7.0, {
    x: x1 - 0.55, y: (H + 0.5) / 2, z: 27.6,
  }), M.officePlaster);
  const neBalcs = [];
  for (let fl = 0; fl < 5; fl++) {
    const sy = fl * flH + 0.12;
    neBalcs.push(G.box(3.2, 0.22, 4.1, { x: x1 - 2.6, y: sy, z: zN - 2.05 }));
    if (fl > 0) {
      neBalcs.push(
        G.box(0.18, 1.08, 4.1, { x: x1 - 4.15, y: sy + 0.56, z: zN - 2.05 }),
        G.box(3.2, 1.08, 0.18, { x: x1 - 2.6, y: sy + 0.56, z: zN - 4.02 }),
      );
    }
  }
  neBalcs.push(G.box(3.2, 0.34, 4.1, { x: x1 - 2.6, y: H - 0.16, z: zN - 2.05 }));
  addPart(ctx, parent, "off-ne-wing-balcs", mergeGeos(neBalcs), M.officePlaster);

  // 5) 西山墙与东山墙：4 层开放凹入半圆弧挑阳台 + 弧形不锈钢护栏 + 5F 顶弧遮阳板（东山墙统一水刷石无缝外立面，阳台精准对齐 #30/#32 实拍 z=33.8！）
  const balcGeosW = [], balcGeosE = [], balcRails = [], balcRecess = [];
  for (const [side, gx, bz] of [[-1, x0, cz + 1.2], [1, x1, 33.8]]) {
    const targetArr = side < 0 ? balcGeosW : balcGeosE;
    for (let fl = 1; fl <= 4; fl++) {
      const by = fl * flH + 0.15;
      targetArr.push(G.cylinder(1.52, 1.52, 0.96, {
        x: gx + side * 0.05, y: by, z: bz, radialSegments: 16, uvScale: 2, uvScaleV: 0.4,
      }));
      balcRails.push(G.torus(1.49, 0.032, {
        x: gx + side * 0.05, y: by + 1.15, z: bz, rotX: Math.PI / 2, radialSegments: 6, tubularSegments: 18,
      }));
      balcRecess.push(G.box(0.14, 2.25, 1.50, {
        x: gx + side * 0.07, y: by + 1.15, z: bz,
      }));
    }
    targetArr.push(G.cylinder(1.56, 1.56, 0.36, {
      x: gx + side * 0.05, y: 5 * flH + 0.15, z: bz, radialSegments: 16,
    }));
  }
  addPart(ctx, parent, "off-side-balconies-w", mergeGeos(balcGeosW), M.officeMosaic);
  addPart(ctx, parent, "off-side-balconies-e", mergeGeos(balcGeosE), M.officePlaster);
  addPart(ctx, parent, "off-side-balc-rails", mergeGeos(balcRails), M.steelSilver);
  addPart(ctx, parent, "off-side-balc-doors", mergeGeos(balcRecess), M.darkRecess);

  // 东山墙整体无缝水刷石饰面（消除 z=31 拼接色差！#30 / #32 / DJI_0963_f2 实拍！）+ 细水平分格线
  addPart(ctx, parent, "off-e-facade-skin", G.box(0.08, H + 0.5, 23.4, {
    x: x1 + 0.01, y: (H + 0.5) / 2, z: 35.8,
  }), M.officePlaster);
  const eJoints = [];
  for (let fl = 1; fl <= 4; fl++) {
    eJoints.push(G.box(0.03, 0.04, 23.3, { x: x1 + 0.05, y: fl * flH, z: 35.8 }));
  }
  addPart(ctx, parent, "off-e-joints", mergeGeos(eJoints), M.groundCurb);

  // 西山墙底层混凝土基座 + 3 块高清学科提分技巧展板；东山墙连续底层基座 + 浅青绿磨砂高窗 + 落水管 + 蓝底值班电话双牌（#30 / #32 实拍！）
  addPart(ctx, parent, "off-w-plinth", G.box(0.45, 0.62, bodyD + 0.4, {
    x: x0 - 0.18, y: 0.31, z: bodyCZ,
  }), M.groundCurb);
  addPart(ctx, parent, "off-e-plinth", G.box(0.52, 0.48, 23.5, {
    x: x1 + 0.22, y: 0.24, z: 35.85,
  }), M.groundCurb);
  addPart(ctx, parent, "off-e-pipe", mergeGeos([
    G.cylinder(0.052, 0.052, 5.6, { x: x1 + 0.10, y: 0.48, z: 27.6, radialSegments: 8 }),
    G.box(0.42, 0.08, 0.08, { x: x1 + 0.28, y: 0.52, z: 27.6 }),
    G.cylinder(0.048, 0.048, 0.48, { x: x1 + 0.46, y: 0.04, z: 27.6, radialSegments: 8 }),
  ]), M.whiteSmoothWall);
  // 2 扇浅青灰磨砂横高窗（带细灰框，贴墙不突兀，1:1 还原 #32！）
  for (const [wi, wz, ww] of [[1, 26.1, 1.55], [2, 29.0, 1.45]]) {
    addPart(ctx, parent, `off-e-winframe-${wi}`, G.box(0.06, 0.84, ww + 0.12, { x: x1 + 0.04, y: 2.38, z: wz }), M.groundCurb);
    addPart(ctx, parent, `off-e-win-${wi}`, G.box(0.04, 0.72, ww, { x: x1 + 0.06, y: 2.38, z: wz }), M.officeFrostedGlass);
  }
  addTextPlane(ctx, parent, "off-east-notice", {
    x: x1 + 0.06, y: 2.28, z: 31.6, w: 1.55, h: 0.78, facing: "x+", mat: M.officeEastNotice, offset: 0.02,
  });
  addTextPlane(ctx, parent, "off-west-boards", {
    x: x0 - 0.05, y: 1.72, z: cz + 1.2, w: 10.6, h: 1.85, facing: "x-", mat: M.officeBoards, offset: 0.02,
  });
  // 178、191、DJI_0964：从双推行带上来，沿花格塔北面向东再折向南，直达外廊。
  const towerEast=x0+3.8,towerNorth=zN-2.70,walkNorth=23.48;
  const landingY=0.41,roadY=0.08,walkEast=towerEast+2.00;
  const run=1.08,stepRise=(landingY-roadY)/3;
  const nwSteps=[];
  // 把踏步分段，两个推行带的位置留出整段净宽，避免斜面与踏鼻交叉。
  const cuts=[walkNorth,23.89,24.22,24.88,25.21,towerNorth];
  for(let i=0;i<cuts.length-1;i++){
    const width=cuts[i+1]-cuts[i],z=(cuts[i+1]+cuts[i])/2;
    if(i%2){
      const ramp=new THREE.Shape();
      ramp.moveTo(x0-run,roadY);ramp.lineTo(x0,landingY);
      ramp.lineTo(x0,0);ramp.lineTo(x0-run,0);ramp.closePath();
      nwSteps.push(G.extrude(ramp,{depth:width,z:cuts[i]}));
    }else{
      for(let s=0;s<3;s++){
        const height=roadY+(3-s)*stepRise;
        nwSteps.push(G.box(run/3,height,width,{x:x0-(s+0.5)*run/3,y:height/2,z}));
      }
    }
  }
  addPart(ctx,parent,"off-nw-ramp-steps",mergeGeos(nwSteps),M.groundCurb);

  const patio=G.box(w,0.12,27.3,{x:cx,y:0.03,z:14.65,uvScale:14,uvScaleV:10});
  const edging=[];
  function paving(points,height){
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
    const g=G.prism(shape,height);
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/2.5,position.getZ(i)/2.5);
    return g;
  }
  const right=20.2,front=zN-2,lip=0.34;
  const top=paving([[x0,walkNorth],[walkEast,walkNorth],[walkEast,front],[right,front],
    [right,zN],[towerEast,zN],[towerEast,towerNorth],[x0,towerNorth]],landingY);
  const lower=paving([[walkEast,walkNorth],[walkEast+lip,walkNorth],[walkEast+lip,front-lip],
    [right,front-lip],[right,front],[walkEast,front]],0.25);
  addPart(ctx,parent,"off-n-lawn-walk",mergeGeos([patio,top,lower]),M.groundPinkWalk);
  const grass=[],pathR=3.49,half=1.03;
  for(const [dir,points] of [
    [-1,[[cx-half,3.2],[-17.3,3.2],[-17.3,walkNorth-0.06],[walkEast+lip+0.05,walkNorth-0.06],
      [walkEast+lip+0.05,front-lip-0.05],[cx-half,front-lip-0.05]]],
    [1,[[cx+half,3.2],[22.8,3.2],[22.8,13.4],[19.05,13.4],[19.05,23.48],[18.25,23.48],[18.25,25.94],[cx+half,25.94]]],
  ]){
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
    const lawn=G.prism(shape,0.14);
    const {position,uv}=lawn.attributes;
    for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/7.6,position.getZ(i)/7.6);
    grass.push(lawn);
    for(let i=0;i<points.length;i++){
      const [ax,az]=points[i],[bx,bz]=points[(i+1)%points.length];
      edging.push(G.box(Math.hypot(bx-ax,bz-az),0.09,0.095,{x:(ax+bx)/2,y:0.115,z:(az+bz)/2,rotY:-Math.atan2(bz-az,bx-ax)}));
    }
    const stem=G.box(half*2,0.15,7.96,{x:cx,y:0.075,z:14.6+dir*7.40,uvScale:1,uvScaleV:4});
    addPart(ctx,parent,"off-n-path-"+dir,stem,M.groundMosaicPath);
  }
  addPart(ctx,parent,"off-n-grass",mergeGeos(grass),M.groundGrass);
  addPart(ctx,parent,"off-n-lawn-trim",mergeGeos(edging),M.groundCurb);
  const circle=G.cylinder(pathR,pathR,0.17,{x:cx,y:0,z:14.6,radialSegments:56,uvScale:3.5,uvScaleV:3.5});
  addPart(ctx,parent,"off-n-mosaic-circle",circle,M.groundMosaicPath);
  addPart(ctx,parent,"off-n-flower-soil",G.cylinder(1.29,1.29,0.24,{x:cx,y:0,z:14.6,radialSegments:36}),M.pitSoil);
  // 外圈一圈小花盆 + 浅绿草本 + 中圈多簇金黄变叶木 + 中心放射状挺拔红叶朱蕉剑叶！（告别低模圆锥感！）
  const potRing = [], limeRing = [], goldTufts = [], redBlades = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const px = cx + Math.cos(a) * 1.28, pz = 14.6 + Math.sin(a) * 1.28;
    potRing.push(G.cylinder(0.16, 0.12, 0.24, { x: px, y: 0.17, z: pz, radialSegments: 8 }));
    limeRing.push(organicFoliageGeo(0.24, { x: px, y: 0.45, z: pz, amp: 0.24, seed: 8901 + i, detail: 1 }));
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.15;
    const r = 0.85 + (i % 2) * 0.11;
    goldTufts.push(organicFoliageGeo(0.42, {
      x: cx + Math.cos(a) * r, y: 0.56 + (i % 2) * 0.12, z: 14.6 + Math.sin(a) * r,
      scaleX: 1.1, scaleY: 0.85, scaleZ: 1.1, amp: 0.26, seed: 8950 + i, detail: 1,
    }));
  }
  // 中心 26 片挺拔放射状红叶朱蕉剑叶
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.12;
    const r0 = 0.12 + (i % 3) * 0.18;
    const h = 0.85 + (i % 4) * 0.16;
    const tilt = 0.22 + (i % 3) * 0.18;
    redBlades.push(G.plane(0.20, h, {
      x: cx + Math.cos(a) * (r0 + 0.22), y: 0.55 + h * 0.42, z: 14.6 + Math.sin(a) * (r0 + 0.22),
      rotY: -a + Math.PI / 2, rotX: tilt,
    }));
  }
  addPart(ctx, parent, "off-n-flower-pots", mergeGeos(potRing), M.potTerracotta);
  addPart(ctx, parent, "off-n-flower-lime", mergeGeos(limeRing), M.flowerLime);
  addPart(ctx, parent, "off-n-flower-gold", mergeGeos(goldTufts), M.flowerGold);
  addPart(ctx, parent, "off-n-flower-red", mergeGeos(redBlades), M.flowerRed);
}

/* ==================== 3. 第二教学楼（按实测厘米尺寸 1:1 重构：20m西翼+斜拱门厅+中空东山墙+北红砖树道） ==================== */
// 七幅红布的坐标来自 DJI_0957。DJI_0961 记录了第三层西幅的下垂和褶皱。
function teachingBanners(ctx,parent){
  const strips=[];
  for(const [row,fl,east] of [[0,4,0],[1,4,1],[2,2,0],[3,2,1],[4,1,0],[5,0,0],[6,0,1]]){
    const g=new THREE.PlaneGeometry(12.15,0.64,36,3);
    const {position:p,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i),v=1-uv.getY(i);
      const sag=Math.sin(Math.PI*u);
      const loose=row===2?0.32*THREE.MathUtils.smoothstep(u,0.35,0.43)*(1-THREE.MathUtils.smoothstep(u,0.88,1)):0;
      p.setXYZ(i,p.getX(i)+(east?-41.95:-54.64),fl*3.55+(fl?1.16:0.78)-0.60*v-0.04*sag-loose*(1-v),
        10.31+0.048*sag+0.018*Math.sin(31*u+row)+loose*0.25);
      uv.setXY(i,u,(row*64+10+v*44+loose*66*(1-v))/448);
    }
    g.computeVertexNormals();
    strips.push(g);
  }
  addPart(ctx,parent,"t2-graduation-cloth",mergeGeos(strips),
    material(ctx,"t2-survey-banners",{map:CEN("t2-cloth.jpg"),roughness:0.88,wrap:"CLAMP_TO_EDGE"}));
}

function buildTeaching2(ctx, parent, M) {
  const x0 = -91.6, x1 = -24.4; // 总宽 67.2m
  const zN = -2.2;
  const flH = 3.55, floors = 5, H = floors * flH + 0.65; // 18.40m

  // 实测尺寸分块：
  // 西翼：x ∈ [-91.6, -71.6] (实测 2000cm = 20.0m), z ∈ [-2.2, 20.3] (实测 2250cm = 22.5m)
  // 中央主楼：x ∈ [-71.6, -32.2] (39.4m), 教室核 z ∈ [-2.2, 7.6], 南外廊 z ∈ [7.6, 10.2]
  // 东翼：x ∈ [-32.2, -24.4] (7.8m), z ∈ [-2.2, 15.7] (17.9m, 较主楼南外廊南突 5.5m，实测 548cm!)
  const wx0 = -91.6, wx1 = -71.6, wW = 20.0, wD = 22.5, wCX = (wx0 + wx1) / 2, wCZ = zN + wD / 2;
  const mx0 = -71.6, mx1 = -32.2, midW = mx1 - mx0, mCX = (mx0 + mx1) / 2;
  const ex0 = -32.2, ex1 = -24.4, eW = ex1 - ex0, eD = 17.9, eCX = (ex0 + ex1) / 2, eCZ = zN + eD / 2;
  const zCorrS=10.2;
  // 577、578 的长边沿东西向。东侧净开口 4.69 m，南角柱 45 cm，靠走廊一端为 88 cm 方柱。
  const porchEast=wx1+8.81,porchSouth=zCorrS+0.88+4.69+0.45;
  const deckY=0.41,gateN=7.84,gateS=9.88;

  const bandGeos = [], win6Geos = [], winBarGeos = [], doorGeos = [], steelGeos = [];
  const acB = [], acF = [], slabGeos = [], parapetGeos = [], gateGeos = [];

  // ---------- A) 西翼（20m × 22.5m，东南内角带 5 层凹入角廊 + 双横条 concrete 护栏） ----------
  // 主体分成两块，在东南内角 (x ∈ [-74.0, -71.6], z ∈ [17.8, 20.3]) 真实留空做出 5 层凹入角廊！
  addPart(ctx, parent, "t2-west-main", worldBox(wW - 2.4, H, wD, 2.2, 2.2, {
    x: wx0 + (wW - 2.4) / 2, y: H / 2, z: wCZ,
  }), M.whiteVertTile);
  // 西翼在走廊尽头真正开洞，铁闸退到侧墙内。闸门右手边才是朝南的教室蓝门。
  const strip=[];
  for(const [a,b] of [[zN,gateN],[gateS,zN+wD-2.5]]){
    strip.push(worldBox(2.4,H,b-a,2.2,2.2,{x:wx1-1.2,y:H/2,z:(a+b)/2}));
  }
  strip.push(worldBox(2.4,H-3.50,gateS-gateN,2.2,2.2,{x:wx1-1.2,y:(H+3.5)/2,z:(gateN+gateS)/2}));
  addPart(ctx,parent,"t2-west-e-strip",mergeGeos(strip),M.whiteVertTile);
  addPart(ctx,parent,"t2-west-entry-interior",G.box(0.07,3.5,gateS-gateN,{
    x:wx1-2.34,y:1.75,z:(gateN+gateS)/2,
  }),M.darkRecess);
  addPart(ctx, parent, "t2-west-roof", G.box(wW - 0.5, 0.18, wD - 0.5, { x: wCX, y: H + 0.04, z: wCZ }), M.roofFlat);
  // 西北角高出 1.7m 的楼梯间顶塔
  addPart(ctx, parent, "t2-nw-stair-top", worldBox(5.6, 1.85, 5.2, 2.2, 2.2, {
    x: wx0 + 2.8, y: H + 0.92, z: zN + 2.6,
  }), M.whiteVertTile);
  // 东南角凹入角廊：蓝白瓷砖凹壁 + 边柱 + 每层双横条白混凝土护栏（第二教学楼 TWpEZEtj... 实拍！）
  addPart(ctx, parent, "t2-w-loggia-col", worldBox(0.58, H, 0.58, 2.0, 2.0, {
    x: wx1 - 0.29, y: H / 2, z: zN + wD - 0.29,
  }), M.whiteVertTile);
  addPart(ctx, parent, "t2-w-loggia-back", G.box(2.35, H, 0.12, {
    x: wx1 - 1.2, y: H / 2, z: zN + wD - 2.48,
  }), M.blueBand);
  addPart(ctx, parent, "t2-w-loggia-side", G.box(0.12, H, 2.45, {
    x: wx1 - 2.38, y: H / 2, z: zN + wD - 1.25,
  }), M.blueBand);
  for (let fl = 0; fl < floors; fl++) {
    const fy = fl * flH;
    slabGeos.push(G.box(2.4, 0.22, 2.5, { x: wx1 - 1.2, y: fy + 0.11, z: zN + wD - 1.25 }));
    // 双横条混凝土镂空护栏（南面与东面各两根）
    for (const ry of [0.55, 0.92]) {
      parapetGeos.push(G.box(1.9, 0.16, 0.16, { x: wx1 - 1.45, y: fy + ry, z: zN + wD - 0.14 }));
      parapetGeos.push(G.box(0.16, 0.16, 1.9, { x: wx1 - 0.14, y: fy + ry, z: zN + wD - 1.45 }));
    }
    // 顶部横梁
    parapetGeos.push(G.box(2.4, 0.36, 0.28, { x: wx1 - 1.2, y: fy + flH - 0.18, z: zN + wD - 0.14 }));
    parapetGeos.push(G.box(0.28, 0.36, 2.4, { x: wx1 - 0.14, y: fy + flH - 0.18, z: zN + wD - 1.2 }));
  }
  // 西翼南立面（z = 20.3）：5 列绿框窗（4宽+1中）+ 水平浅蓝腰带 + 顶西南角双广播高音喇叭
  const wWinXs = [-89.5,-86.1,-82.55,-78.72,-75.27];
  const wWinWs = [1.91,2.05,2.74,3.38,1.58];
  for (let fl = 0; fl < floors; fl++) {
    const fy = fl * flH + 1.78;
    bandGeos.push(G.box(wW - 2.35, 0.42, 0.06, { x: wx0 + (wW - 2.4) / 2, y: fl * flH + 1.55, z: zN + wD + 0.02 }));
    bandGeos.push(G.box(0.06, 0.42, wD + 0.06, { x: wx0 - 0.02, y: fl * flH + 1.55, z: wCZ }));
    if(fl>0)bandGeos.push(G.box(0.06, 0.42, wD - 2.45, { x: wx1 + 0.02, y: fl * flH + 1.55, z: zN + (wD - 2.5) / 2 }));
    else for(const [a,b] of [[zN,gateN],[gateS,zN+wD-2.5]]){
      bandGeos.push(G.box(0.06,0.42,b-a,{x:wx1+0.02,y:1.55,z:(a+b)/2}));
    }
    const targetArr = fl < 2 ? winBarGeos : win6Geos;
    for (let i = 0; i < wWinXs.length; i++) {
      // 西翼底层前四跨是错层高窗，只有最东侧的窗延伸到低窗台。
      if(fl===0&&i<4){
        const hi=[1.98,1.72,1.47,1.14][i];
        targetArr.push(makeWallPanel([2.82,2.98,3.27,3.5][i],3.18-hi,{
          x:wWinXs[i],y:(3.18+hi)/2,z:zN+wD+0.075,facing:"z+",
        }));
      }else{
        targetArr.push(makeWallPanel(wWinWs[i],2.15,{x:wWinXs[i],y:fy,z:zN+wD+0.075,facing:"z+"}));
      }
    }
    // 西山墙（x = -91.6）每层 4 扇窗
    for (let k = 0; k < 4; k++) {
      targetArr.push(makeWallPanel(2.35, 2.05, { x: wx0 - 0.05, y: fy, z: zN + 4.2 + k * 4.7, facing: "x-" }));
    }
  }
  // 西翼西南屋顶双灰高音喇叭
  addPart(ctx, parent, "t2-sw-speakers", mergeGeos([
    G.cylinder(0.24, 0.08, 0.42, { x: wx0 + 0.5, y: H + 0.45, z: zN + wD - 0.3, rotX: 1.2, rotZ: 0.4 }),
    G.cylinder(0.24, 0.08, 0.42, { x: wx0 + 0.9, y: H + 0.45, z: zN + wD - 0.3, rotX: 1.2, rotZ: -0.3 }),
  ]), M.steelSilver);

  // ---------- B) 中央 5 层教学主楼 + 南侧开放外廊（x ∈ [-71.6, -32.2]，3 间对称教室 + 2048px 校训校风！） ----------
  addPart(ctx, parent, "t2-mid-body", worldBox(midW, H, 9.8, 2.2, 2.2, {
    x: mCX, y: H / 2, z: zN + 4.9,
  }), M.whiteVertTile);
  addPart(ctx, parent, "t2-mid-roof", G.box(midW - 0.4, 0.18, 12.2, { x: mCX, y: H + 0.04, z: zN + 6.2 }), M.roofFlat);

  teachingBanners(ctx,parent);
  const mottoMats=[M.t2Motto4,M.t2Motto3,M.t2Motto2,M.t2Motto1];
  const transoms=[],doorTrim=[],handles=[],lamps=[];
  for (let fl = 0; fl < floors; fl++) {
    const sy=fl===0?deckY-0.11:fl*flH+0.15;
    if(fl===0){
      addPart(ctx,parent,"t2-s-corridor-ground",mergeGeos([
        G.box(midW,deckY,2.6,{x:mCX,y:deckY/2,z:8.9,uvScale:22,uvScaleV:1.45}),
        G.box(2.4,deckY,gateS-gateN,{x:wx1-1.2,y:deckY/2,z:(gateN+gateS)/2}),
      ]),M.corridorFloor);
      parapetGeos.push(worldBox(mx1-porchEast,1.32,0.30,2,2,{x:(porchEast+mx1)/2,y:0.66,z:zCorrS-0.15}));
    } else {
      slabGeos.push(G.box(midW,0.22,2.7,{x:mCX,y:sy,z:zN+11.15}));
      // 2F~5F 白瓷砖走廊栏板 + 不锈钢顶部扶手管 + 清晰校训/校风/教风/学风标语！
      parapetGeos.push(worldBox(midW, 1.18, 0.22, 2.0, 2.0, { x: mCX, y: sy + 0.62, z: zCorrS - 0.11 }));
      steelGeos.push(G.box(midW, 0.05, 0.05, { x: mCX, y: sy + 1.34, z: zCorrS - 0.10 }));
      for (let sx = mx0 + 1.2; sx <= mx1 - 1.0; sx += 3.2) {
        steelGeos.push(G.box(0.04, 0.18, 0.04, { x: sx, y: sy + 1.25, z: zCorrS - 0.10 }));
      }
      addTextPlane(ctx, parent, `t2-motto-${fl}`, {
        x: mCX, y: sy + 0.64, z: zCorrS + 0.03, w: 32.0, h: 1.08, facing: "z+", mat: mottoMats[fl - 1], offset: 0.01,
      });
    }
    // 走廊顶梁
    for (let k = 0; k < 8; k++) {
      slabGeos.push(G.box(0.24, 0.28, 2.5, { x: mx0 + 2.4 + k * 4.9, y: (fl+1)*flH - 0.07, z: zN + 11.05 }));
    }
    // 3 间完全对称教室单元：[蓝门][窄窗1.15m][宽窗2.75m][窄窗1.15m][蓝门]（TWpEZktj... 实测！）
    // 东端标尺：大窗 275、窄窗 115、门 92 厘米。西侧两扇相邻门间还多一扇门。
    const winArr=fl<2?winBarGeos:win6Geos;
    for(const tx of [-65.70,-50.56,-38.42]){
      for(const dx of [-3.19,0,3.19]){
        winArr.push(makeWallPanel(dx?1.15:2.75,2.30,{x:tx+dx,y:sy+1.96,z:7.66,facing:"z+"}));
        doorTrim.push(G.box(dx?1.22:2.85,0.07,0.15,{x:tx+dx,y:sy+0.79,z:7.67}));
      }
    }
    for(const x of [-70.37,-61.14,-59.07,-55.17,-45.97,-43.68,-33.58]){
      doorGeos.push(G.box(0.92,2.11,0.10,{x,y:sy+1.16,z:7.65}));
      transoms.push(makeWallPanel(0.92,0.43,{x,y:sy+2.425,z:7.67,facing:"z+"}));
      handles.push(G.box(0.12,0.04,0.10,{x:x+0.34,y:sy+1.09,z:7.74}));
      for(const dx of [-0.49,0.49])doorTrim.push(G.box(0.052,2.57,0.13,{x:x+dx,y:sy+1.39,z:7.65}));
    }
    for(let k=0;k<6;k++)lamps.push(G.cylinder(0.145,0.145,0.068,{
      x:mx0+3+k*6.46,y:(fl+1)*flH-0.024,z:8.96,radialSegments:10,
    }));
  }
  addPart(ctx,parent,"t2-overlights",mergeGeos(transoms),M.t2WinBarred);
  addPart(ctx,parent,"t2-room-trim",mergeGeos(doorTrim),M.groundCurb);
  addPart(ctx,parent,"t2-door-handles",mergeGeos(handles),M.steelSilver);
  addPart(ctx,parent,"t2-corridor-lights",mergeGeos(lamps),M.whiteSmoothWall);
  slabGeos.push(G.box(midW, 0.38, 2.8, { x: mCX, y: H - 0.19, z: zN + 11.15 }));
  // 1F 东走廊端头伸缩铁门（实测 176cm）+ 走廊前立式白色移动公告板！
  gateGeos.push(makeWallPanel(1.76, 2.85, { x: mx1 - 0.12, y: 1.55, z: zN + 11.1, facing: "x-" }));
  addPart(ctx, parent, "t2-1f-white-easel", mergeGeos([
    G.box(2.05, 1.25, 0.06, { x: -58.5, y: 0.95, z: zCorrS + 0.42, rotX: -0.14 }),
  ]), M.whiteSmoothWall);
  steelGeos.push(
    G.box(0.04, 1.55, 0.04, { x: -59.4, y: 0.78, z: zCorrS + 0.32 }),
    G.box(0.04, 1.55, 0.04, { x: -57.6, y: 0.78, z: zCorrS + 0.32 }),
  );

  // 门厅朝南为一整跨弧形墙，朝东为矩形开口。两侧共用东南角柱。
  const pW=porchEast-wx1,pD=porchSouth-zCorrS,pH=4.65;
  const roofX=(wx1+porchEast)/2,roofZ=(zCorrS+porchSouth)/2;
  const steps=[];
  for(let k=0;k<3;k++){
    const extra=0.30*(2-k),height=0.08+(k+1)*(deckY-0.08)/3;
    steps.push(G.box(pW+extra,height,pD+extra,{
      x:roofX+extra/2,y:height/2,z:roofZ+extra/2,uvScale:9,uvScaleV:6,
    }));
  }
  addPart(ctx,parent,"t2-porch-steps",mergeGeos(steps),M.groundGreyTile);
  const cap=[
    worldBox(pW,0.68,pD,2,2,{x:roofX,y:pH-0.34,z:roofZ}),
    worldBox(0.45,3.98,0.45,2,2,{x:porchEast-0.225,y:1.99,z:porchSouth-0.225}),
    worldBox(0.88,3.98,0.88,2,2,{x:porchEast-0.44,y:1.99,z:zCorrS+0.44}),
    G.box(pW,0.35,0.35,{x:roofX,y:3.845,z:zCorrS+0.18}),
  ];
  const arch=new THREE.Shape();
  arch.moveTo(0,deckY);
  arch.lineTo(0.20,deckY);
  arch.quadraticCurveTo(2.43,3.35,pW-0.45,pH-0.72);
  arch.lineTo(pW-0.45,pH-0.68);
  arch.lineTo(0,pH-0.68);
  arch.closePath();
  cap.push(G.extrude(arch,{depth:0.45,x:wx1,y:0,z:porchSouth-0.45,uvScale:0.45,uvScaleV:0.45}));
  addPart(ctx,parent,"t2-porch-arch-and-columns",mergeGeos(cap),M.whiteVertTile);
  bandGeos.push(
    G.box(pW+0.04,0.27,pD+0.04,{x:roofX,y:pH-0.24,z:roofZ}),
    G.box(0.47,0.38,0.47,{x:porchEast-0.225,y:1.67,z:porchSouth-0.225}),
    G.box(0.9,0.38,0.9,{x:porchEast-0.44,y:1.67,z:zCorrS+0.44}),
  );
  addPart(ctx,parent,"t2-porch-roof-felt",G.box(pW-0.32,0.08,pD-0.32,{
    x:roofX,y:pH+0.04,z:roofZ,uvScale:2,
  }),M.roofFlat);
  const pipes=[];
  for(const x of [wx1+0.12,wx1+0.28]){
    pipes.push(G.cylinder(0.043,0.043,4.58,{x,y:0.22,z:porchSouth+0.08,radialSegments:8}));
    for(const y of [0.45,2.28,4.46])pipes.push(G.box(0.12,0.07,0.22,{x,y,z:porchSouth}));
  }
  addPart(ctx,parent,"t2-porch-rainpipes",mergeGeos(pipes),M.darkRecess);

  // 531、532：站在东侧台阶向西看，左起是展架、值日岗、灭火器和伸缩门。
  const gateZ=(gateN+gateS)/2,gateWidth=gateS-gateN;
  gateGeos.push(makeWallPanel(gateWidth,2.36,{x:wx1-0.055,y:deckY+1.18,z:gateZ,facing:"x+"}));
  const grilles=[];
  for(const z of [gateN,gateS]){
    grilles.push(G.box(0.12,3.1,0.075,{x:wx1,y:1.95,z}));
  }
  grilles.push(G.box(0.12,0.08,gateWidth,{x:wx1,y:2.79,z:gateZ}));
  for(let j=1;j<15;j++)grilles.push(G.box(0.03,0.71,0.026,{x:wx1,y:3.16,z:gateN+j*gateWidth/15}));
  addPart(ctx,parent,"t2-porch-gate-frame",mergeGeos(grilles),M.darkRecess);
  const rack=[],boardZ=13.76;
  addPart(ctx,parent,"t2-porch-pinkboard",G.plane(2.65,1.30,{
    x:wx1+0.48,y:1.59,z:boardZ,rotX:-0.17,rotY:Math.PI/2,uvFlipV:true,
  }),M.t2PorchPink);
  for(const side of [-1,1]){
    const z=boardZ+side*1.32;
    rack.push(G.box(0.035,1.87,0.035,{x:wx1+0.53,y:1.32,z,rotZ:0.17}),
      G.box(0.035,1.60,0.035,{x:wx1+0.24,y:1.19,z,rotZ:-0.16}));
  }
  rack.push(G.box(0.045,0.05,2.68,{x:wx1+0.59,y:0.94,z:boardZ}));
  // 墙上六块通知框，底部与活动展架错开。
  const notices=[];
  for(let i=0;i<6;i++){
    notices.push(G.box(0.052,0.65,0.48,{x:wx1+0.071,y:2.66,z:14.57-i*0.515}));
  }
  addPart(ctx,parent,"t2-porch-notice-board",G.box(0.06,0.72,3.13,{x:wx1+0.03,y:2.66,z:13.28}),M.doorWood);
  const deskX=wx1+1.39,deskZ=11.34;
  notices.push(G.box(0.72,0.07,2.02,{x:deskX,y:deckY+0.88,z:deskZ}),
    G.box(0.68,0.83,0.64,{x:deskX,y:deckY+0.415,z:deskZ+0.66}),
    G.box(0.04,0.05,1.90,{x:deskX-0.29,y:deckY+0.22,z:deskZ}));
  for(const dx of [-0.30,0.30])for(const dz of [-0.95,0.95]){
    notices.push(G.box(0.05,0.87,0.05,{x:deskX+dx,y:deckY+0.435,z:deskZ+dz}));
  }
  addPart(ctx,parent,"t2-porch-desk-and-notices",mergeGeos(notices),M.whiteSmoothWall);
  addTextPlane(ctx,parent,"t2-porch-duty-sign",{
    x:deskX+0.36,y:deckY+0.44,z:deskZ+0.64,w:0.63,h:0.86,facing:"x+",mat:M.t2DutyPodium,offset:0.014,
  });
  const fire=[];
  for(const z of [11.09,11.34]){
    fire.push(G.cylinder(0.081,0.081,0.47,{x:wx1+0.16,y:1.41,z,radialSegments:10}));
    rack.push(G.box(0.075,0.05,0.16,{x:wx1+0.16,y:1.91,z}));
  }
  addPart(ctx,parent,"t2-porch-ironwork",mergeGeos(rack),M.darkRecess);
  addPart(ctx,parent,"t2-porch-fireext",mergeGeos(fire),M.fireExtRed);
  addTextPlane(ctx,parent,"t2-porch-nosmoke",{
    x:wx1+0.065,y:2.54,z:11.24,w:0.68,h:0.86,facing:"x+",mat:M.noSmokeSign,offset:0.014,
  });

  // ---------- D) 东翼（x ∈ [-32.2, -24.4], z ∈ [-2.2, 15.7]：南双列蓝竖条窗 + 东山墙真中空外廊与「第二教学楼」立体字！） ----------
  // 为东山墙中央 (z ∈ [7.0, 10.6]) 的 2F~5F 留出真实中空挑空凹槽，将东翼分为北块、南块和底层实体！
  const eNorthD = 9.2;  // z ∈ [-2.2, 7.0]
  const eGapD = 3.4;    // z ∈ [7.0, 10.4]（中空挑空外廊与 1F 伸缩铁门处！）
  const eSouthD = 5.3;  // z ∈ [10.4, 15.7]（实测南突 548cm！）
  addPart(ctx, parent, "t2-east-north", worldBox(eW, H, eNorthD, 2.2, 2.2, {
    x: eCX, y: H / 2, z: zN + eNorthD / 2,
  }), M.whiteVertTile);
  addPart(ctx, parent, "t2-east-south", worldBox(eW, H, eSouthD, 2.2, 2.2, {
    x: eCX, y: H / 2, z: zN + eNorthD + eGapD + eSouthD / 2,
  }), M.whiteVertTile);
  // 中空段内部后墙（留出 2.6m 真实阴影景深！）+ 顶层屋面封口 + 东北楼梯间顶塔 (+1.7m)
  addPart(ctx, parent, "t2-east-loggia-back", worldBox(eW - 2.6, H, eGapD, 2.2, 2.2, {
    x: ex0 + (eW - 2.6) / 2, y: H / 2, z: zN + eNorthD + eGapD / 2,
  }), M.whiteSmoothWall);
  addPart(ctx, parent, "t2-east-roof", G.box(eW - 0.4, 0.18, eD - 0.4, { x: eCX, y: H + 0.04, z: eCZ }), M.roofFlat);
  addPart(ctx, parent, "t2-ne-stair-top", worldBox(5.6, 1.85, 5.2, 2.2, 2.2, {
    x: ex1 - 2.8, y: H + 0.92, z: zN + 2.6,
  }), M.whiteVertTile);
  // 1F 东山墙中央入口：实测 174cm 宽伸缩铁门 + 2 级花岗岩台阶 + 两侧外墙封合
  addPart(ctx, parent, "t2-e-1f-wall-n", worldBox(0.35, flH, 0.85, 2.0, 2.0, { x: ex1 - 0.18, y: flH / 2, z: 7.42 }), M.whiteVertTile);
  addPart(ctx, parent, "t2-e-1f-wall-s", worldBox(0.35, flH, 0.85, 2.0, 2.0, { x: ex1 - 0.18, y: flH / 2, z: 9.98 }), M.whiteVertTile);
  addPart(ctx, parent, "t2-e-1f-lintel", worldBox(0.35, 0.88, eGapD, 2.0, 2.0, { x: ex1 - 0.18, y: flH - 0.44, z: 8.70 }), M.whiteVertTile);
  gateGeos.push(makeWallPanel(1.74, 2.65, { x: ex1 - 0.12, y: 1.48, z: 8.70, facing: "x+" }));
  addPart(ctx, parent, "t2-e-steps", mergeGeos([
    G.box(0.76, 0.16, 2.5, { x: ex1 + 0.38, y: 0.08, z: 8.70 }),
    G.box(0.42, 0.30, 2.5, { x: ex1 + 0.21, y: 0.15, z: 8.70 }),
  ]), M.groundGreyTile);
  // 2F~5F 东山墙 4 层真实中空外廊楼板 + 矮白瓷砖护栏 + 不锈钢管扶手！（第二教学楼 TWpENUtj... 实拍！）
  for (let fl = 1; fl < floors; fl++) {
    const sy = fl * flH;
    slabGeos.push(G.box(2.7, 0.22, eGapD, { x: ex1 - 1.35, y: sy + 0.11, z: 8.70 }));
    parapetGeos.push(worldBox(0.22, 0.82, eGapD, 2.0, 2.0, { x: ex1 - 0.11, y: sy + 0.42, z: 8.70 }));
    bandGeos.push(G.box(0.26, 0.22, eGapD + 0.04, { x: ex1 - 0.11, y: sy + 0.56, z: 8.70 }));
    steelGeos.push(G.box(0.05, 0.05, eGapD, { x: ex1 - 0.12, y: sy + 1.08, z: 8.70 }));
  }
  slabGeos.push(G.box(2.7, 0.38, eGapD, { x: ex1 - 1.35, y: H - 0.19, z: 8.70 }));

  // 东翼水平浅蓝腰带 + 南立面实测 2 列绿窗与 2 条垂直浅蓝装饰带（TWpEaEtj... 实拍！）
  for (let fl = 0; fl < floors; fl++) {
    const fy = fl * flH + 1.85;
    // 东山墙（避开中空廊段）+ 西内墙 + 南立面蓝带
    bandGeos.push(G.box(0.06, 0.42, eNorthD + 0.04, { x: ex1 + 0.02, y: fl * flH + 1.62, z: zN + eNorthD / 2 }));
    bandGeos.push(G.box(0.06, 0.42, eSouthD + 0.04, { x: ex1 + 0.02, y: fl * flH + 1.62, z: 10.4 + eSouthD / 2 }));
    bandGeos.push(G.box(0.06, 0.42, eSouthD + 0.04, { x: ex0 - 0.02, y: fl * flH + 1.62, z: 10.4 + eSouthD / 2 }));
    bandGeos.push(G.box(eW + 0.06, 0.42, 0.06, { x: eCX, y: fl * flH + 1.62, z: zN + eD + 0.02 }));
    const winArr = fl < 2 ? winBarGeos : win6Geos;
    winArr.push(makeWallPanel(1.76, 2.38, { x: eCX - 1.95, y: fy, z: zN + eD + 0.05, facing: "z+" }));
    winArr.push(makeWallPanel(1.76, 2.38, { x: eCX + 1.95, y: fy, z: zN + eD + 0.05, facing: "z+" }));
  }
  // 南立面贯穿 5 层的 2 条垂直浅蓝装饰条
  bandGeos.push(
    G.box(0.46, H - 0.4, 0.05, { x: eCX - 1.95, y: H / 2, z: zN + eD + 0.02 }),
    G.box(0.46, H - 0.4, 0.05, { x: eCX + 1.95, y: H / 2, z: zN + eD + 0.02 }),
  );
  // 东山墙标志性立体字「第 二 教 学 楼」（2F 北半段）+ 1F 南角「无烟校园 / 监控区域」蓝牌！
  addTextPlane(ctx, parent, "t2-east-sign", {
    x: ex1 + 0.05, y: 5.25, z: 2.8, w: 5.4, h: 1.35, facing: "x+", mat: M.t2Sign, offset: 0.02,
  });
  addTextPlane(ctx, parent, "t2-east-nosmoke", {
    x: ex1 + 0.05, y: 2.05, z: 14.3, w: 0.88, h: 1.32, facing: "x+", mat: M.noSmokeSign, offset: 0.02,
  });
  // DJI_0957、0960：平屋面外围有矮墙，西翼东南角为白色卫星天线。
  const parapets=[],caps=[],drains=[];
  const outline=[[wx0,zN],[ex1,zN],[ex1,15.7],[ex0,15.7],[ex0,10.2],
    [wx1,10.2],[wx1,20.3],[wx0,20.3],[wx0,zN]];
  for(let i=1;i<outline.length;i++){
    const [x0,z0]=outline[i-1],[x1,z1]=outline[i];
    const length=Math.hypot(x1-x0,z1-z0);
    const tr={x:(x0+x1)/2,z:(z0+z1)/2,rotY:-Math.atan2(z1-z0,x1-x0)};
    parapets.push(worldBox(length,0.54,0.19,2,2,{...tr,y:H+0.26}));
    caps.push(G.box(length+0.07,0.07,0.24,{...tr,y:H+0.554}));
  }
  for(const x of [wx0+2.8,ex1-2.8]){
    caps.push(G.box(5.83,0.17,5.4,{x,y:H+1.93,z:zN+2.6}));
    drains.push(G.box(1.04,1.68,0.09,{x,y:H+0.98,z:zN+5.23}));
  }
  addPart(ctx,parent,"t2-roof-walls",mergeGeos(parapets),M.whiteVertTile);
  addPart(ctx,parent,"t2-roof-caps",mergeGeos(caps),M.groundCurb);
  addPart(ctx,parent,"t2-roof-doors",mergeGeos(drains),M.doorWood);
  const dish=new THREE.SphereGeometry(1.02,24,8,0,Math.PI*2,0,0.93);
  dish.scale(1,0.40,1).rotateX(-0.86).translate(-73.98,H+1.07,18.96);
  addPart(ctx,parent,"t2-west-dish",dish,material(ctx,"t2-dish",{doubleSided:true,color:"#e1e3dc"}));
  steelGeos.push(G.cylinder(0.061,0.082,1.26,{x:-73.98,y:H+0.12,z:18.96}),
    G.tube([[-74,H+1.3,18.8],[-74,H+0.95,19.48]],0.03,{tubularSegments:2,radialSegments:6}));

  // 北侧篮球场反拍，中央窄窗，两侧各六个正常开间。
  const finGeos = [];
  for(const x of [-84.65,-76.45,-68.25,-60.05,-55.95,-47.75,-39.55,-31.35]){
    finGeos.push(worldBox(0.32,H,0.42,2,2,{x,y:H/2,z:zN-0.18}));
  }
  addPart(ctx, parent, "t2-n-fins", mergeGeos(finGeos), M.whiteVertTile);

  for (let fl = 0; fl < floors; fl++) {
    const fy = fl * flH + 1.78;
    bandGeos.push(G.box(x1 - x0 + 0.08, 0.38, 0.06, { x: (x0 + x1) / 2, y: fl * flH + 1.62, z: zN - 0.02 }));
    const winArr = fl === 0 ? winBarGeos : win6Geos;
    const northCenters=[-82.6,-78.5,-74.4,-70.3,-66.2,-62.1,-58,-53.9,-49.8,-45.7,-41.6,-37.5,-33.4];
    for(const [i,x] of northCenters.entries()){
      winArr.push(makeWallPanel(i===6?1.93:2.75,2.18,{x,y:fy,z:zN-0.09,facing:"z-"}));
      if(i===6||![0,2,3,5,7,9,10,12].includes(i)&&fl!==0)continue;
      const ay=fl?fy-1.46:0.46;
      acB.push(G.box(0.89,0.58,0.38,{x:x+0.47,y:ay,z:zN-0.235}));
      acF.push(makeWallPanel(0.83,0.53,{x:x+0.47,y:ay,z:zN-0.434,facing:"z-"}));
    }
    // 东西两端楼梯间错半层大绿窗（TWpBT0tz... & TWpBUEtz... 实拍！）
    if (fl < 4) {
      win6Geos.push(
        makeWallPanel(2.45, 2.25, { x: wx0 + 4.3, y: (fl + 0.5) * flH + 1.4, z: zN - 0.06, facing: "z-" }),
        makeWallPanel(2.45, 2.25, { x: ex1 - 4.3, y: (fl + 0.5) * flH + 1.4, z: zN - 0.06, facing: "z-" }),
      );
    }
    // 拐角小卫生间窗
    win6Geos.push(
      makeWallPanel(0.95, 1.15, { x: wx0 + 1.4, y: fy, z: zN - 0.06, facing: "z-" }),
      makeWallPanel(0.95, 1.15, { x: ex1 - 1.4, y: fy, z: zN - 0.06, facing: "z-" }),
    );
  }

  // 北侧步行道（混凝土中道 + 两侧暖粉红压花方砖！TWpBTUtz... & TWpEMEtj... 实拍！）
  addPart(ctx, parent, "t2-n-walk-center", G.box(68.2, 0.08, 1.85, {
    x: -57.8, y: 0.04, z: -4.05, uvScale: 12, uvScaleV: 0.6,
  }), M.groundConcrete);
  addPart(ctx, parent, "t2-n-walk-pink-s", G.box(68.2, 0.09, 0.90, {
    x: -57.8, y: 0.045, z: -2.68, uvScale: 24, uvScaleV: 0.45,
  }), M.groundPinkTile);
  addPart(ctx, parent, "t2-n-walk-pink-n", G.box(68.2, 0.09, 0.90, {
    x: -57.8, y: 0.045, z: -5.42, uvScale: 24, uvScaleV: 0.45,
  }), M.groundPinkTile);

  // 合并提交所有第二教学楼批次网格
  addPart(ctx, parent, "t2-slabs", mergeGeos(slabGeos), M.corridorFloor);
  addPart(ctx, parent, "t2-parapets", mergeGeos(parapetGeos), M.whiteVertTile);
  addPart(ctx, parent, "t2-blue-bands", mergeGeos(bandGeos), M.blueBand);
  addPart(ctx, parent, "t2-wins-6pane", mergeGeos(win6Geos), M.t2Win);
  addPart(ctx, parent, "t2-wins-barred", mergeGeos(winBarGeos), M.t2WinBarred);
  addPart(ctx, parent, "t2-doors", mergeGeos(doorGeos), M.doorSkyBlue);
  addPart(ctx, parent, "t2-steel", mergeGeos(steelGeos), M.steelSilver);
  addPart(ctx, parent, "t2-irongates", mergeGeos(gateGeos), M.ironGate);
  addPart(ctx, parent, "t2-ac-body", mergeGeos(acB), M.acBody);
  addPart(ctx, parent, "t2-ac-front", mergeGeos(acF), M.acFront);
}

/* ==================== 4. 第一教学楼（背面双采光楼梯间+高清三联窗，正面二级瓷砖走廊+书法室）+ 一二教庭院 ==================== */
function buildTeaching1AndCourtyard(ctx, parent, M) {
  const x0 = -92.9, x1 = -24.1;
  const zN = 44.2, zS = 54.4, d = zS - zN, cz = (zN + zS) / 2;

  // ---------- A) 东侧 4 层主教学楼（x ∈ [-68.0, -24.1], 教室核 z ∈ [44.2, 51.8], 南走廊 z ∈ [51.8, 54.4], H = 14.4m） ----------
  const eX0 = -68.0, eX1 = -24.1, eW = eX1 - eX0, eCX = (eX0 + eX1) / 2;
  const eFlH = 3.50, eH = 4 * eFlH + 0.4; // 14.4m
  const coreD = 7.6; // z ∈ [44.2, 51.8]
  const coreCZ = zN + coreD / 2;

  addPart(ctx, parent, "t1-east-body", worldBox(eW, eH, coreD, 2.2, 2.2, {
    x: eCX, y: eH / 2, z: coreCZ,
  }), M.whiteVertTile);
  // DJI_0957 一教的瓦面在北廊边缘有一道深色落水槽，屋面东端有检修口。
  const tile=material(ctx,"t1-aged-tile",{map:CEN("t1-roof.jpg"),roughness:0.98});
  addPart(ctx,parent,"t1-east-roof",G.box(eW+0.65,0.23,d+0.96,{
    x:eCX,y:eH+0.26,z:cz,rotX:-0.046,uvScale:5,uvScaleV:2.4,
  }),tile);
  const flashing=[G.box(eW+0.68,0.15,0.24,{x:eCX,y:eH-0.04,z:zN-0.42})];
  for(const x of [-67.70,-57.50,-37.60,-24.82]){
    flashing.push(G.cylinder(0.058,0.058,eH-0.22,{x,y:0.18,z:zN-0.25,radialSegments:8}));
    for(const y of [1.15,4.52,8.02,11.52,14.20])flashing.push(G.box(0.16,0.07,0.31,{x,y,z:zN-0.14}));
  }
  flashing.push(G.box(1.57,0.18,1.44,{x:-29.2,y:eH+0.49,z:50.8}));
  addPart(ctx,parent,"t1-gutter-and-pipes",mergeGeos(flashing),M.groundCurb);

  // 北背面（z = 44.2）高清 1:1 还原：双通高采光楼梯间（x = -37.8 & -57.2）+ 精确三联教室窗与窗台线！
  const triWins = [], dblWins = [], sillGeos = [], bandPale = [], bandVivid = [];
  const stairXs = [-37.8, -57.2];
  // 4 个三联教室大窗中心 X + 1 个中央单联窄窗 X（办公楼 TWpEQkxNaGp... & 第一教学楼 TWpCekxNaGp... 实拍！）
  const triCenters=[-30.20,-42.8,-52.2,-62.6];
  const narrowCenter=-47.5;

  // 底层混凝土散水基座
  addPart(ctx, parent, "t1-n-plinth", G.box(eW + 0.2, 0.34, 0.45, { x: eCX, y: 0.17, z: zN - 0.12 }), M.groundCurb);

  for (let fl = 0; fl < 4; fl++) {
    const fy = fl * eFlH + 1.82;
    const sillY = fl * eFlH + 0.80;
    // 连续微挑白色混凝土窗台线（避开两个通高楼梯间！）
    for (const [sx0, sx1] of [[-36.2, -24.4], [-55.6, -39.4], [-67.8, -58.8]]) {
      sillGeos.push(G.box(sx1 - sx0, 0.14, 0.16, { x: (sx0 + sx1) / 2, y: sillY, z: zN - 0.08 }));
    }
    // 三联高清铝框大窗（1024px 清晰纹理，绝不模糊！）
    for(const [i,tx] of triCenters.entries()){
      const width=[8.12,6.75,6.75,7.37][i];
      triWins.push(makeWallPanel(width,1.96,{x:tx,y:fy,z:zN-0.085,facing:"z-"}));
      for(const dx of [-0.235,0.235])sillGeos.push(G.box(0.16,2.01,0.16,{x:tx+dx*width,y:fy,z:zN-0.10}));
    }
    // 中央单联窄窗
    dblWins.push(makeWallPanel(1.95, 1.96, { x: narrowCenter, y: fy, z: zN - 0.05, facing: "z-" }));
    // 东山墙 4 条浅蓝横腰带（含北角短折边！）
    bandPale.push(G.box(0.06, 0.46, coreD + 0.06, { x: eX1 + 0.02, y: fl * eFlH + 2.88, z: coreCZ }));
    bandPale.push(G.box(1.4, 0.42, 0.06, { x: eX1 - 0.7, y: fl * eFlH + 2.88, z: zN - 0.02 }));
  }
  // 2 座通高 4 层垂直采光楼梯间窗（使用专用 1024px 竖向楼梯间贴图，彻底清晰！）
  const stairWinGeos = [];
  for (const sx of stairXs) {
    stairWinGeos.push(makeWallPanel(2.65, 13.0, { x: sx, y: 7.25, z: zN - 0.06, facing: "z-" }));
  }
  addPart(ctx, parent, "t1-stair-wins", mergeGeos(stairWinGeos), M.t1StairWin);
  // 1F 北墙 2 台白色空调外机（TWpEbUtj... 实拍！）
  addPart(ctx, parent, "t1-n-ac-b", mergeGeos([
    G.box(0.82, 0.56, 0.34, { x: -49.5, y: 0.62, z: zN - 0.22 }),
    G.box(0.82, 0.56, 0.34, { x: -55.0, y: 0.62, z: zN - 0.22 }),
  ]), M.acBody);
  addPart(ctx, parent, "t1-n-ac-f", mergeGeos([
    makeWallPanel(0.76, 0.50, { x: -49.5, y: 0.62, z: zN - 0.40, facing: "z-" }),
    makeWallPanel(0.76, 0.50, { x: -55.0, y: 0.62, z: zN - 0.40, facing: "z-" }),
  ]), M.acFront);

  // 南正面开放走廊（z ∈ [51.8, 54.4]：1F 二级灰绿方砖开放台阶 + 教室蓝门 + 三联大窗 + 双伸缩铁门 + 「东坡书法室」牌匾！）
  const corrSlabs = [], corrRails = [], corrCols = [], t1Doors = [], t1Gates = [];
  // 近景 524–528，首层走廊前缘为连续开放台阶，门窗分隔柱退至内墙。
  for(let i=0;i<2;i++){
    const depth=3.21-0.32*i;
    addPart(ctx,parent,"t1-veranda-step-"+i,G.box(eW+0.66-0.32*i,0.13*(i+1),depth,{
      x:eCX+0.07,y:0.08+0.065*(i+1),z:zN+coreD+depth/2,uvScale:72,uvScaleV:5,
    }),M.groundVerandaTile);
  }
  const frames=[],fittings=[];
  for(const x of [-67.78,-58.98,-56.14,-47.36,-39.09,-36.56,-25.26,-24.30]){
    corrCols.push(worldBox(0.26,3.46,0.31,1.8,1.8,{x,y:1.91,z:51.91}));
  }
  for(let i=0;i<9;i++){
    const x=eX0+0.24+i*(eW-0.48)/8;
    for(let fl=0;fl<4;fl++)corrCols.push(G.box(0.22,0.25,2.63,{x,y:3.54+fl*eFlH,z:53.11}));
  }
  // 1F~4F 南走廊内墙（z = 51.8）：教室三联窗 + 淡天蓝木门 + 1F 两处楼梯间伸缩铁门 + 「东坡书法室」竖牌！
  for (let fl = 0; fl < 4; fl++) {
    const sy=fl===0?0.34:fl*eFlH+0.12;
    if (fl > 0) {
      corrSlabs.push(G.box(eW, 0.24, 2.65, { x: eCX, y: sy, z: zS - 1.32 }));
      corrRails.push(worldBox(eW, 1.10, 0.22, 2.2, 2.2, { x: eCX, y: sy + 0.62, z: zS - 0.12 }));
      bandPale.push(G.box(eW + 0.04, 0.24, 0.06, { x: eCX, y: sy + 0.14, z: zS + 0.01 }));
    }
    for(const [i,tx] of triCenters.entries()){
      const x=i===0?-30.56:tx+0.46;
      const width=i===0?7.04:6.16;
      triWins.push(makeWallPanel(width,2.02,{x,y:sy+1.82,z:51.87,facing:"z+"}));
      for(const dx of [-0.5,-0.25,0.25,0.5]){
        frames.push(G.box(0.16,2.45,0.21,{x:x+dx*width,y:sy+1.77,z:51.88}));
      }
      frames.push(G.box(width+0.18,0.075,0.23,{x,y:sy+0.81,z:51.91}));
      for(const dx of i===0?[-4.48,4.35]:[-3.80]){
        const doorX=x+dx;
        t1Doors.push(G.box(0.96,2.27,0.11,{x:doorX,y:sy+1.135,z:51.85}));
        dblWins.push(makeWallPanel(0.96,0.53,{x:doorX,y:sy+2.55,z:51.88,facing:"z+"}));
        fittings.push(G.box(0.13,0.04,0.08,{x:doorX+0.34,y:sy+1.04,z:51.95}));
      }
    }
    if (fl === 0) {
      for (const sx of stairXs) {
        t1Gates.push(makeWallPanel(2.2, 2.65, { x: sx, y: 1.65, z: zN + coreD + 0.08, facing: "z+" }));
      }
    }
  }
  addPart(ctx,parent,"t1-window-frames",mergeGeos(frames),M.whiteVertTile);
  addPart(ctx,parent,"t1-door-handles",mergeGeos(fittings),M.steelSilver);
  addTextPlane(ctx,parent,"t1-calligraphy-plaque",{
    x:-34.46,y:1.96,z:52.02,w:0.42,h:1.39,facing:"z+",mat:M.t1Calligraphy,offset:0.02,
  });

  // 一教东墙高权重近照 528，沿电表箱绕线后跨过校道。
  const cable=[];
  for(const dy of [0,0.075,-0.067]){
    cable.push(G.tube([[eX1+0.18,4.38+dy,51.9],[eX1+0.36,4.22+dy,50.25],
      [eX1+0.24,4.12+dy,48.1],[eX1+0.18,4.26+dy,46.1],[eX1+0.16,4.19+dy,44.13]],
      0.024,{radialSegments:5,tubularSegments:16}));
  }
  cable.push(G.torus(0.17,0.032,{x:eX1+0.36,y:4.16,z:50.34,rotY:Math.PI/2}));
  addPart(ctx,parent,"t1-east-cabling",mergeGeos(cable),M.darkRecess);

  // 东山墙（x = -24.1，TWpCeUxNaGp... 权重高实拍！）：立体字「第 一 教 学 楼」+ 右上大白板 + 左上电箱与无烟/监控牌 + 下方两块学科展板！
  addTextPlane(ctx, parent, "t1-east-sign", {
    x: eX1 + 0.06, y: 7.0, z: coreCZ, w: 6.4, h: 1.55, facing: "x+", mat: M.t1Sign, offset: 0.02,
  });
  addPart(ctx, parent, "t1-east-whiteboard", G.box(0.08, 1.68, 3.4, {
    x: eX1 + 0.06, y: 4.15, z: coreCZ - 1.6,
  }), M.whiteSmoothWall);
  addTextPlane(ctx, parent, "t1-east-nosmoke", {
    x: eX1 + 0.06, y: 3.55, z: coreCZ + 2.4, w: 0.85, h: 1.28, facing: "x+", mat: M.noSmokeSign, offset: 0.02,
  });
  addPart(ctx, parent, "t1-east-elecbox", mergeGeos([
    G.box(0.28, 0.65, 0.52, { x: eX1 + 0.14, y: 4.68, z: coreCZ + 2.45 }),
    G.box(0.24, 0.48, 0.42, { x: eX1 + 0.12, y: 4.65, z: coreCZ + 3.05 }),
  ]), M.officePlaster);
  addTextPlane(ctx, parent, "t1-east-boards", {
    x: eX1 + 0.06, y: 1.72, z: coreCZ - 0.15, w: 6.8, h: 1.85, facing: "x+", mat: M.t1EastBoards, offset: 0.02,
  });

  // ---------- B) 西侧 5 层蓝白横条附楼（x ∈ [-92.9, -68.0], z ∈ [44.2, 54.4], H = 18.2m，TWpCekxNaGp... 1:1 还原！） ----------
  const wX0 = -92.9, wX1 = -68.0, wW = wX1 - wX0, wCX = (wX0 + wX1) / 2;
  const wFlH = 3.50, wH = 5 * wFlH + 0.7; // 18.2m
  addPart(ctx, parent, "t1-west-body", worldBox(wW, wH, d, 2.2, 2.2, {
    x: wCX, y: wH / 2, z: cz,
  }), M.whiteVertTile);
  addPart(ctx, parent, "t1-west-roof", G.box(wW - 0.5, 0.18, d - 0.5, { x: wCX, y: wH + 0.05, z: cz }), M.roofFlat);
  // 顶部凸出檐口线脚
  addPart(ctx, parent, "t1-west-cornice", worldBox(wW + 0.25, 0.42, d + 0.25, 2.0, 2.0, {
    x: wCX, y: wH - 0.22, z: cz,
  }), M.whiteVertTile);

  // 5 层醒目亮蓝色水平腰带（贯穿每层窗间墙，四面闭合！）+ 实拍精确 6 列窗（1窄楼梯窗 + 5等宽双联窗）
  for (let fl = 0; fl < 5; fl++) {
    const fy = fl * wFlH + 1.75;
    bandVivid.push(
      G.box(wW + 0.08, 0.56, 0.06, { x: wCX, y: fy - 0.18, z: zN - 0.02 }),
      G.box(wW + 0.08, 0.56, 0.06, { x: wCX, y: fy - 0.18, z: zS + 0.02 }),
      G.box(0.06, 0.56, d + 0.08, { x: wX0 - 0.02, y: fy - 0.18, z: cz }),
      G.box(0.06, 0.56, d + 0.08, { x: wX1 + 0.02, y: fy - 0.18, z: cz }),
    );
    // 东边缘 1 列窄楼梯窗 + 5 列等宽双联窗
    dblWins.push(
      makeWallPanel(1.35, 1.85, { x: wX1 - 1.65, y: fy, z: zN - 0.06, facing: "z-" }),
      makeWallPanel(1.35, 1.85, { x: wX1 - 1.65, y: fy, z: zS + 0.06, facing: "z+" }),
    );
    for (let b = 0; b < 5; b++) {
      const bx = wX1 - 4.8 - b * 4.25;
      dblWins.push(
        makeWallPanel(2.35, 1.88, { x: bx, y: fy, z: zN - 0.06, facing: "z-" }),
        makeWallPanel(2.35, 1.88, { x: bx, y: fy, z: zS + 0.06, facing: "z+" }),
      );
    }
    // 西山墙小窗
    dblWins.push(makeWallPanel(1.2, 1.5, { x: wX0 - 0.06, y: fy, z: cz, facing: "x-" }));
  }
  // 2 根垂直白色雨水管（TWpCekxNaGp... 实拍！）
  addPart(ctx, parent, "t1-west-pipes", mergeGeos([
    G.cylinder(0.07, 0.07, wH - 0.4, { x: wX1 - 2.6, y: 0.08, z: zN - 0.10, radialSegments: 8 }),
    G.cylinder(0.07, 0.07, wH - 0.4, { x: wX1 - 6.8, y: 0.08, z: zN - 0.10, radialSegments: 8 }),
  ]), M.whiteSmoothWall);

  addPart(ctx, parent, "t1-wins-tri", mergeGeos(triWins), M.t1WinTri);
  addPart(ctx, parent, "t1-wins-dbl", mergeGeos(dblWins), M.t1WinDbl);
  addPart(ctx, parent, "t1-sills", mergeGeos(sillGeos), M.whiteSmoothWall);
  addPart(ctx, parent, "t1-bands-pale", mergeGeos(bandPale), M.blueBand);
  addPart(ctx, parent, "t1-bands-vivid", mergeGeos(bandVivid), M.blueBandVivid);
  addPart(ctx, parent, "t1-corr-slabs", mergeGeos(corrSlabs), M.corridorFloor);
  addPart(ctx, parent, "t1-corr-rails", mergeGeos(corrRails), M.whiteVertTile);
  addPart(ctx, parent, "t1-corr-cols", mergeGeos(corrCols), M.whiteVertTile);
  addPart(ctx, parent, "t1-doors", mergeGeos(t1Doors), M.doorSkyBlue);
  addPart(ctx, parent, "t1-irongates", mergeGeos(t1Gates), M.ironGate);

  // ---------- C) 一二教庭院混凝土前场、折线白瓷砖路沿、东缘明沟盖板、西侧步行道与 2 座不锈钢垃圾桶！ ----------
  // DJI_0957–0960：门厅前的铺地和草地共用边界，东西直段间有一道明显斜折。
  const edge=[[-91.6,23.05],[-66.4,23.05],[-59.4,18.77],[-24.6,18.77]];
  const patch=(pts,h,scale)=>{
    const g=G.prism(new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,z))),h);
    const {position:p,uv}=g.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/scale,p.getZ(i)/scale);
    return g;
  };
  const plaza=[...edge,[-24.2,18.77],[-24.2,15.7],[-32.2,15.7],[-32.2,10.2],
    [-71.6,10.2],[-71.6,20.3],[-91.6,20.3]];
  addPart(ctx,parent,"t2-forecourt",patch(plaza,0.08,5.6),M.groundConcrete);
  addPart(ctx,parent,"t12-lawn-poly",patch([...edge,[-24.6,44.2],[-91.6,44.2]],0.14,7.6),M.groundGrass);
  const curbGeos=[];
  for(let k=1;k<edge.length;k++){
    const [ax,az]=edge[k-1],[bx,bz]=edge[k];
    const len=Math.hypot(bx-ax,bz-az);
    curbGeos.push(worldBox(len+0.05,0.22,0.18,1,0.6,{
      x:(ax+bx)/2,y:0.11,z:(az+bz)/2,rotY:-Math.atan2(bz-az,bx-ax),
    }));
  }
  addPart(ctx,parent,"t12-lawn-curb-north",mergeGeos(curbGeos),M.whiteVertTile);

  // 东缘沿主校道平铺的明沟排水盖板（办公楼 TWpEQkxNaGp... & 第一教学楼 TWpCMUxNaGp... 实拍！取代生硬白墙）
  addPart(ctx,parent,"t12-east-drain-grate",G.box(0.50,0.09,25.43,{
    x:-24.4,y:0.045,z:31.485,uvScale:0.4,uvScaleV:16,
  }),M.groundDrainGrate);

  // 3) 2 座不锈钢双面垃圾桶（实拍精确位置：门厅前路沿折角处 + 东半段北路沿，TWpEbEtj... 备注「注意垃圾桶位置」！）
  const binGeos=[],liners=[];
  for(const [x,z] of [[-59.35,18.54],[-34.03,18.53]]){
    binGeos.push(G.tube([[x-0.29,0.08,z],[x-0.29,1.27,z],[x-0.275,1.37,z],
      [x-0.20,1.40,z],[x+0.20,1.40,z],[x+0.275,1.37,z],[x+0.29,1.27,z],[x+0.29,0.08,z]],
      0.023,{radialSegments:8,tubularSegments:32}));
    binGeos.push(G.box(0.53,0.235,0.035,{x,y:1.23,z}),
      G.box(0.55,0.025,0.34,{x,y:0.93,z}),G.box(0.51,0.44,0.31,{x,y:0.49,z}));
    liners.push(G.box(0.47,0.02,0.27,{x,y:0.712,z}));
  }
  addPart(ctx,parent,"t12-trash-bins",mergeGeos(binGeos),M.steelSilver);
  addPart(ctx,parent,"t12-bin-openings",mergeGeos(liners),M.darkRecess);

  // 4) 第二教学楼西侧混凝土步行道 + 东西两侧修剪整齐的绿篱（在 z∈[15.6, 18.6] 留出 3m 开口直通湖心亭楼梯步道！）
  addPart(ctx, parent, "t2-west-walkway", G.box(3.4, 0.08, 48.0, {
    x: -93.8, y: 0.04, z: 21.8, uvScale: 0.8, uvScaleV: 8.0,
  }), M.groundConcrete);
  addPart(ctx, parent, "t2-west-hedge-outer", mergeGeos([
    G.box(1.15, 0.95, 17.2, { x: -96.2, y: 0.48, z: 7.0 }),
    G.box(1.15, 0.95, 24.8, { x: -96.2, y: 0.48, z: 31.1 }),
  ]), M.hedgeBox);
  addPart(ctx, parent, "t2-west-hedge-inner", G.box(0.95, 0.82, 22.0, {
    x: -92.15, y: 0.42, z: 9.0,
  }), M.hedgeBox);
}

/* ==================== 5. 1:1 真片状羽叶散尾葵、星冠苏铁、大王椰子、林荫乔木与三球路灯 ==================== */
/** 辅助：向顶点桶追加一条带真实尖瓣羽状小叶的轻盈拱形棕榈羽叶（彻底告别粗圆管感！） */
function pushPinnateFrond(bkt, ox, oy, oz, angle, fLen, archH, droop, pairs, leafletScale, hw, rng) {
  const ux = Math.cos(angle), uz = Math.sin(angle);
  const wx = -uz, wz = ux;
  // 细叶轴中脉（窄条）
  for (let k = 0; k < pairs; k++) {
    const t0 = 0.05 + 0.92 * (k / pairs);
    const t1 = 0.05 + 0.92 * ((k + 1) / pairs);
    const r0 = t0 * fLen, r1 = t1 * fLen;
    const y0 = oy + archH * Math.sin(t0 * Math.PI * 0.75) - droop * t0 * t0;
    const y1 = oy + archH * Math.sin(t1 * Math.PI * 0.75) - droop * t1 * t1;
    const x0 = ox + ux * r0, z0 = oz + uz * r0;
    const x1 = ox + ux * r1, z1 = oz + uz * r1;
    const rw = Math.min(hw*0.42,0.024);
    const b0 = bkt.pos.length / 3;
    bkt.pos.push(
      x0 - wx * rw, y0, z0 - wz * rw,
      x0 + wx * rw, y0, z0 + wz * rw,
      x1 + wx * rw, y1, z1 + wz * rw,
      x1 - wx * rw, y1, z1 - wz * rw,
    );
    bkt.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    bkt.idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);

    // 左右成对尖瓣羽状小叶
    const t = (t0 + t1) * 0.5;
    const px = (x0 + x1) * 0.5, py = (y0 + y1) * 0.5, pz = (z0 + z1) * 0.5;
    const env = Math.sin(t * Math.PI);
    const lLen = (0.28 + 0.52 * env) * leafletScale * (0.85 + rng() * 0.25);
    for (const side of [-1, 1]) {
      const sAng = 0.78 + rng() * 0.22;
      const dx = ux * Math.cos(sAng) + wx * side * Math.sin(sAng);
      const dz = uz * Math.cos(sAng) + wz * side * Math.sin(sAng);
      const dy = (0.14 - 0.58 * t) * leafletScale;
      const tipX = px + dx * lLen, tipY = py + dy * lLen, tipZ = pz + dz * lLen;
      const base = bkt.pos.length / 3;
      bkt.pos.push(
        px - ux * hw, py + 0.01, pz - uz * hw,
        px + ux * hw, py + 0.01, pz + uz * hw,
        tipX + ux * hw * 0.31, tipY, tipZ + uz * hw * 0.31,
        tipX - ux * hw * 0.31, tipY, tipZ - uz * hw * 0.31,
      );
      bkt.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      bkt.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
}

function flushBucket(ctx, parent, name, bkt, mat) {
  if (!bkt.pos.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(bkt.pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(bkt.uv, 2));
  geo.setIndex(bkt.idx);
  geo.computeVertexNormals();
  addPart(ctx, parent, name, geo, mat);
}

/** 真实多茎真羽叶散尾葵生成器（细竹节多茎 + 轻盈拱垂羽状叶 + 底部浓绿萌蘖叶丛！） */
function buildArecaPalmClusters(ctx, parent, name, clusters, M) {
  const stems = [];
  const bLight = { pos: [], uv: [], idx: [] };
  const bMid   = { pos: [], uv: [], idx: [] };
  const bDark  = { pos: [], uv: [], idx: [] };
  const buckets = [bLight, bMid, bDark];

  for (const cp of clusters) {
    const rng = makeRng(cp.seed);
    const count = cp.stems ?? 8;
    // 底部 12 片茂密萌蘖羽叶（实拍散尾葵根部丰满翠绿！）
    for (let b = 0; b < 12; b++) {
      const ba = (b / 12) * Math.PI * 2 + rng() * 0.35;
      const bkt = buckets[b % 3];
      pushPinnateFrond(bkt, cp.x + Math.cos(ba) * 0.25, 0.45 + rng() * 0.55, cp.z + Math.sin(ba) * 0.25,
        ba, 1.12+rng()*0.54, 1.55, 1.29, 7, 1.08, 0.105, rng);
    }
    // 细竹节主茎干 + 每茎顶部 7 片飘逸拱垂羽叶
    for (let s = 0; s < count; s++) {
      const a = (s / count) * Math.PI * 2 + rng() * 0.45;
      const spread = (0.55 + rng() * 0.75) * (cp.spread ?? 1.0);
      const sh = cp.h * ((s%4===1?0.47:0.72)+rng()*0.31);
      const tx = cp.x + Math.cos(a) * spread;
      const tz = cp.z + Math.sin(a) * spread;
      stems.push(G.tube([
        [cp.x + Math.cos(a) * 0.16, 0.12, cp.z + Math.sin(a) * 0.16],
        [cp.x + Math.cos(a) * spread * 0.52, sh * 0.55, cp.z + Math.sin(a) * spread * 0.52],
        [tx, sh, tz],
      ], 0.052, { tubularSegments: 5, radialSegments: 6 }));
      for (let f = 0; f < 7; f++) {
        const fa = (f / 7) * Math.PI * 2 + rng() * 0.45;
        const tier = f < 2 ? 0 : 1;
        const bkt = buckets[(s + f) % 3];
        pushPinnateFrond(bkt, tx, sh, tz, fa,
          (tier === 0 ? 1.42 : 1.93) + rng() * 0.39,
          tier === 0 ? 1.40 : 0.88,
          tier === 0 ? 0.83 : 1.90,
          8, 1.23, 0.103, rng);
      }
    }
  }
  addPart(ctx, parent, `${name}-stems`, mergeGeos(stems), M.palmBark);
  flushBucket(ctx, parent, `${name}-leaf-l`, bLight, M.palmLeafLight);
  flushBucket(ctx, parent, `${name}-leaf-m`, bMid, M.palmLeafMid);
  flushBucket(ctx, parent, `${name}-leaf-d`, bDark, M.palmLeafDark);
}

/** 真实星冠苏铁生成器（粗短棕鳞干 + 双层 24 片放射状硬挺羽状剑叶！） */
function buildCycads(ctx, parent, name, items, M) {
  const trunks = [];
  const bDark = { pos: [], uv: [], idx: [] };
  const bMid  = { pos: [], uv: [], idx: [] };
  for (const c of items) {
    const rng = makeRng(c.seed);
    const th = c.h ?? 1.05;
    const sc = c.scale ?? 1.0;
    trunks.push(G.cylinder(0.21, 0.26, th, { x: c.x, y: 0.12, z: c.z, radialSegments: 10 }));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + rng() * 0.14;
      const upper = i % 2 === 0;
      const bkt = upper ? bMid : bDark;
      pushPinnateFrond(bkt, c.x, th + 0.06, c.z, a,
        (upper ? 1.08 : 1.38) * sc,
        upper ? 0.78 : 0.42,
        upper ? 0.32 : 0.68,
        9, 0.56 * sc, 0.036, rng);
    }
  }
  addPart(ctx, parent, `${name}-trunks`, mergeGeos(trunks), M.treeBarkDark);
  flushBucket(ctx, parent, `${name}-fronds-d`, bDark, M.palmLeafDark);
  flushBucket(ctx, parent, `${name}-fronds-m`, bMid, M.palmLeafMid);
}

function buildCentralFloraAndLamps(ctx, parent, M) {
  // 1) 办公楼北侧沿鹅卵石路排布的 6 株高大英雄大王椰子 + 羽毛球场南缘 3 株棕榈
  const officePalms = [
    { x: -13.5, z: 2.8, h: 13.8, r: 0.34, leanX: -0.15, leanZ: 0.12, baseY: 0.08, seed: 9101 },
    { x: -6.2,  z: 2.8, h: 14.4, r: 0.35, leanX: 0.10,  leanZ: 0.18, baseY: 0.08, seed: 9102 },
    { x: 1.2,   z: 2.8, h: 13.6, r: 0.34, leanX: -0.12, leanZ: -0.10, baseY: 0.08, seed: 9103 },
    { x: 8.6,   z: 2.8, h: 14.2, r: 0.35, leanX: 0.16,  leanZ: 0.14, baseY: 0.08, seed: 9104 },
    { x: 15.8,  z: 2.8, h: 13.4, r: 0.33, leanX: -0.10, leanZ: 0.20, baseY: 0.08, seed: 9105 },
    { x: 21.6,  z: 2.8, h: 12.8, r: 0.32, leanX: 0.18,  leanZ: -0.12, baseY: 0.08, seed: 9106 },
  ];
  buildRoyalPalmBatch(ctx, parent, "cen-palms", officePalms, M);

  // 2) 一二教庭院精准 1:1 散尾葵 + 羽毛球场西北角标志性散尾葵（实拍 CQk1NaGp！清理遮挡东坡井与球场的杂乱灌木）
  buildArecaPalmClusters(ctx, parent, "cen-areca", [
    // DJI_0960 东翼向西俯视及草坪反拍，三簇散尾葵围成三角形。
    {x:-38.7,z:24.5,h:5.5,stems:8,spread:1.18,seed:9201},
    {x:-54.8,z:27.2,h:4.7,stems:7,spread:0.90,seed:9202},
    {x:-46.3,z:35.8,h:6.15,stems:10,spread:1.36,seed:9203},
    { x: 18.2,  z: 21.4, h: 4.8, stems: 7, spread: 0.95, seed: 9206 }, // 办公楼东北草坪转角散尾葵（紧贴车棚西侧草地，DJI_0963_f2 实拍！）
    { x: -46.8, z: 63.2, h: 3.8, stems: 7, spread: 0.85, seed: 9207 }, // 羽毛球场西北角实拍散尾葵丛
  ], M);

  // 3) 精准星冠苏铁（二教东翼南端 2 株 + 一教东北草坪 1 株 + 办公楼北草坪 2 株，TWpEN0tj... & TWpEQkxNaGp... 实拍！）
  buildCycads(ctx, parent, "cen-cycads", [
    {x:-26.5,z:21.65,h:1.11,scale:1.04,seed:9301},
    {x:-29.2,z:20.9,h:0.89,scale:0.87,seed:9302},
    {x:-31.1,z:38.9,h:1.35,scale:1.15,seed:9303},
    { x: -10.0, z: 6.2,  h: 1.05, scale: 1.00, seed: 9304 },
    { x: 11.5,  z: 6.2,  h: 1.05, scale: 1.00, seed: 9305 },
  ], M);

  // 4) 第二教学楼北侧红砖步行道 9 株行道乔木 + 西侧步行道 5 株遮阴大树 + 中心校道与球场周边 17 株阔叶乔木！
  const t2NorthTrees = [
    { x: -87.0, z: -5.4, h: 7.4, crownR: 2.8, seed: 9501 },
    { x: -79.5, z: -5.4, h: 8.2, crownR: 3.1, seed: 9502 },
    { x: -72.0, z: -5.4, h: 7.6, crownR: 2.9, seed: 9503 },
    { x: -64.5, z: -5.4, h: 9.2, crownR: 3.4, seed: 9504 }, // 中央最高大圆冠乔木（TWpBT0tz... 实拍！）
    { x: -57.0, z: -5.4, h: 7.8, crownR: 2.9, seed: 9505 },
    { x: -49.5, z: -5.4, h: 8.4, crownR: 3.1, seed: 9506 },
    { x: -42.0, z: -5.4, h: 7.6, crownR: 2.8, seed: 9507 },
    { x: -34.5, z: -5.4, h: 8.0, crownR: 3.0, seed: 9508 },
    { x: -27.5, z: -5.4, h: 7.5, crownR: 2.8, seed: 9509 },
  ];
  const t2WestTrees = [
    { x: -97.6, z: 2.0,  h: 11.2, crownR: 4.0, seed: 9511 },
    { x: -97.6, z: 12.5, h: 11.8, crownR: 4.2, seed: 9512 },
    { x: -97.6, z: 23.0, h: 10.8, crownR: 3.9, seed: 9513 },
    { x: -97.6, z: 33.5, h: 11.4, crownR: 4.1, seed: 9514 },
    { x: -97.6, z: 43.0, h: 10.6, crownR: 3.8, seed: 9515 },
  ];
  // 整理后的清爽克制阔叶乔木（精准对应树池与路口，彻底告别挡路挡场地的乱树海！）
  const centralTrees = [
    // 中央南北校道东侧（东球场西沿）3 株高挑行道树
    { x: 11.5,  z: 61.2, h: 11.2, crownR: 3.4, seed: 9403 },
    { x: 10.4,  z: 70.5, h: 11.6, crownR: 3.5, leanX: -0.25, seed: 9404 },
    { x: 10.4,  z: 81.0, h: 11.4, crownR: 3.4, seed: 9405 },
    // 中央南北校道西侧（西排球场北/东沿）3 株整齐遮阴树
    { x: -14.5, z: 61.2, h: 10.8, crownR: 3.4, seed: 9401 },
    { x: -3.2,  z: 61.2, h: 11.4, crownR: 3.5, seed: 9402 },
    { x: -2.9,  z: 74.5, h: 10.8, crownR: 3.3, seed: 9410 },
    // 羽毛球场边方形树池内的 4 株通透小乔木（实拍 ESEpzaGo & CRE1NaGp！）
    { x: -46.6, z: 72.5, h: 7.4,  crownR: 2.3, seed: 9406 },
    { x: -46.6, z: 82.0, h: 7.8,  crownR: 2.4, seed: 9407 },
    { x: -34.5, z: 62.9, h: 8.6,  crownR: 2.7, seed: 9408 },
    { x: -25.6, z: 62.9, h: 8.2,  crownR: 2.5, seed: 9409 },
    // 儿童游乐场圆形树池内 3 株大遮阴树 + 沿湖路口圆树池 1 株标志性大树（实拍 BME1NaGo / BeE1NaGp / DJI_0436_f2！）
    { x: -71.8, z: 77.8, h: 11.8, crownR: 4.3, baseY: 0.14, seed: 9414 }, // 游乐场中央标志性大树
    { x: -55.2, z: 83.2, h: 9.2,  crownR: 2.8, baseY: 0.14, seed: 9415 }, // 游乐场东南角树池
    { x: -89.2, z: 83.8, h: 9.6,  crownR: 3.0, baseY: 0.14, seed: 9416 }, // 游乐场西南角树池
    ...terraceTrees.map((p,i)=>({...p,baseY:terraceY+(i?-.032:.092)})),
  ];
  buildBroadleafBatch(ctx, parent, "cen-broadleaf", [...t2NorthTrees, ...t2WestTrees, ...centralTrees], M);

  // 5) 沿东西主干道北路沿整齐排布的复古球形庭院路灯（实拍 DJI_0436_f2 & BMU1NaGo：精准贴路沿不挡步道！）
  const lampPts = [[-94.8, 91.2], [-78.0, 91.2], [-62.0, 91.2], [-46.0, 91.2], [-31.0, 91.2], [-16.0, 91.2], [-4.2, 91.2], [10.4, 88.5]];
  const poleGeos = [], globeGeos = [];
  for (const [lx, lz] of lampPts) {
    const isSingle = lx < -50.0;
    poleGeos.push(G.cylinder(0.055, 0.085, 3.85, { x: lx, y: 0.16, z: lz, radialSegments: 8 }));
    if (isSingle) {
      globeGeos.push(G.sphere(0.22, { x: lx, y: 4.18, z: lz, widthSegments: 10, heightSegments: 8 }));
    } else {
      poleGeos.push(G.box(0.75, 0.06, 0.06, { x: lx, y: 3.82, z: lz }));
      globeGeos.push(G.sphere(0.20, { x: lx, y: 4.22, z: lz, widthSegments: 10, heightSegments: 8 }));
      globeGeos.push(G.sphere(0.18, { x: lx - 0.36, y: 3.98, z: lz, widthSegments: 10, heightSegments: 8 }));
      globeGeos.push(G.sphere(0.18, { x: lx + 0.36, y: 3.98, z: lz, widthSegments: 10, heightSegments: 8 }));
    }
  }
  addPart(ctx, parent, "cen-lamp-poles", mergeGeos(poleGeos), M.lampPole);
  addPart(ctx, parent, "cen-lamp-globes", mergeGeos(globeGeos), M.lampGlobe);
}
