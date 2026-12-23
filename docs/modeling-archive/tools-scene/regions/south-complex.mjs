// tools/scene/regions/south-complex.mjs
// 东坡井（灰方砖宽步道+复古砖红十字镂空栏杆+「東坡井」石碑与文物牌+三球灯）
// + 附中教学楼（3层白墙浅蓝檐口+原子书本校徽+东北角「合师附中 / 和谐博学笃行创新」两块大校训石+斑马线）
// + 综合楼（按实拍比例放大：5层淡粉白色+东北角5层圆柱玻璃转角主楼与圆形柱廊+底层骑楼+西北翼楼）
// + 南侧学生宿舍 5 号楼（衔接第二轮小卖部+西大门+中国邮政报刊亭+大车棚+社会主义核心价值观宣传牌）
// + 附中学生宿舍 4 号楼（南苑4层白蓝条宿舍）+ 南侧林荫大道
import { build as buildDongpoWell } from "./dongpo-well-1to1.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { THREE, G, material, addPart, group } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import { mergeGeos, organicFoliageGeo, buildBroadleafBatch } from "../lib/flora.mjs";
import { makeVehicleMaterials, buildScooterBatch, buildBicycleBatch, buildPushcartBatch } from "../lib/vehicles.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);
const CEN = (n) => path.resolve(HERE, "../assets/central", n);

export const REGION = {
  id: "south-complex",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [
    "comprehensive",
    "laboratory",
    "well",
    "dorm-south",
    "dorm-bottom",
    "newspaper-kiosk",
    "stone-passage-groundcover",
    "south-unmarked-west",
    "south-unmarked-east",
    "south-annex-1",
    "south-annex-2",
    "south-annex-3",
    "south-annex-4",
    "south-annex-long",
    "garage",
  ],
  legacyEdits: [],
  legacyClips: [
    // 裁剪南校道、东坡井步道、综合楼与南侧宿舍院内旧路面/路缘/假树（东端 x>18, z∈[86,105.5] 留给第二轮已建南路与小卖部）
    { node: "south-campus", box: [-68.0, 22.0, 98.0, 178.0, -0.5, 4.0] },
    { node: "main", box: [-25.0, 6.0, 90.0, 178.0, -0.5, 4.0] },
    { node: "entrance", box: [-100.0, 19.0, 86.0, 106.0, -0.5, 4.0] },
    { node: "raised-curbs", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "raised-walkways", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "ground-audit-details", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "tree-pits", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "natural-root-beds", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "landscape-details", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "plant-audit-groundcover", box: [-100.0, 19.0, 85.0, 188.0, -0.5, 4.0] },
    { node: "planting", box: [-100.0, 19.0, 86.0, 188.0, -1.0, 30.0] },
    { node: "planting", box: [18.0, 94.0, 105.0, 188.0, -1.0, 30.0] },
  ],
};

function makeMaterials(ctx) {
  return {
    groundConcrete: material(ctx, "ground-sou-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGreyTile: material(ctx, "ground-sou-greytile", {
      map: DRM("grey_sidewalk_tile.jpg"), normalMap: DRM("grey_sidewalk_tile_normal.jpg"), normalScale: 0.85,
      roughnessMap: DRM("grey_sidewalk_tile_roughness.jpg"), color: "#ecebe4", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrassBlock: material(ctx, "ground-sou-grassblock", {
      map: DRM("grass_block_paver.jpg"), normalMap: DRM("grass_block_paver_normal.jpg"), normalScale: 0.85,
      color: "#e6e4dc", roughness: 0.90, wrap: "REPEAT",
    }),
    groundBrick: material(ctx, "ground-sou-brick", {
      map: COR("red_brick_paver.jpg"), normalMap: COR("red_brick_paver_normal.jpg"), normalScale: 0.80,
      roughnessMap: COR("red_brick_paver_roughness.jpg"), color: "#f2e2da", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrass: material(ctx, "ground-sou-grass", { color: "#7f9b62", roughness: 0.96 }),
    groundCurb: material(ctx, "ground-sou-curb", {
      map: COR("road_curb_stone.jpg"), normalMap: COR("road_curb_stone_normal.jpg"), normalScale: 0.75,
      color: "#e2e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    lineYellow: material(ctx, "ground-sou-yline", { color: "#dec05c", roughness: 0.86 }),
    lineWhite: material(ctx, "ground-sou-wline", { color: "#ecece6", roughness: 0.82 }),
    woodRed: material(ctx, "sou-wood-red", { color: "#8e584e", roughness: 0.72 }),
    // 附中教学楼 & 校训大石头
    whitePlaster: material(ctx, "sou-white-plaster", { color: "#f2f3ee", roughness: 0.72, emissive: "#262724" }),
    creamWall: material(ctx, "sou-cream-wall", { color: "#eeede7", roughness: 0.74, emissive: "#222220" }),
    dadoTan: material(ctx, "sou-dado-tan", { color: "#c9b798", roughness: 0.78 }),
    skyBlueTrim: material(ctx, "sou-skyblue-trim", { color: "#7ca8cc", roughness: 0.58 }),
    latticeWhite: material(ctx, "sou-lattice-white", { map: CEN("office_lattice.png"), color: "#f2f3ee", roughness: 0.72, wrap: "REPEAT" }),
    fuzhongEmblem: material(ctx, "sou-fz-emblem", { map: CEN("fuzhong_emblem.png"), roughness: 0.48, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    fzBlueSign: material(ctx, "sou-fz-bluesign", { map: CEN("fz_blue_sign.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    boulderRock: material(ctx, "sou-boulder-rock", { color: "#74726e", roughness: 0.88 }),
    boulderFuzhong: material(ctx, "sou-boulder-fz", { map: CEN("boulder_fuzhong.png"), roughness: 0.82, wrap: "CLAMP_TO_EDGE" }),
    boulderMotto: material(ctx, "sou-boulder-motto", { map: CEN("boulder_motto.png"), roughness: 0.82, wrap: "CLAMP_TO_EDGE" }),
    chalkDark: material(ctx, "sou-chalk-dark", { map: DRM("avenue_chalk_a.png"), roughness: 0.74, wrap: "CLAMP_TO_EDGE" }),
    // 综合楼（晴天淡粉白色 + 暖桃色柱头/柱础 + 四联窗 + 1F 门窗/楼梯/壁画/标语）
    compPink: material(ctx, "sou-comp-pink", {
      map: CEN("comp_pink_wall.png"), color: "#faf2f3", roughness: 0.68, emissive: "#2a2426", wrap: "REPEAT",
    }),
    compPeach: material(ctx, "sou-comp-peach", { color: "#d6a496", roughness: 0.64 }),
    compWin: material(ctx, "sou-comp-win", { map: CEN("comp_win_4pane.png"), color: "#f2f5f4", roughness: 0.34, metalness: 0.12, wrap: "CLAMP_TO_EDGE" }),
    compWinBarred: material(ctx, "sou-comp-win-barred", { map: CEN("comp_win_barred.png"), color: "#f4f6f4", roughness: 0.42, metalness: 0.10, wrap: "CLAMP_TO_EDGE" }),
    compDoorGrey: material(ctx, "sou-comp-door-grey", { map: CEN("comp_door_grey.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    compDoorWood: material(ctx, "sou-comp-door-wood", { map: CEN("comp_door_wood.png"), roughness: 0.60, wrap: "CLAMP_TO_EDGE" }),
    compMural: material(ctx, "sou-comp-mural", { map: CEN("comp_mural_wall.png"), roughness: 0.70, wrap: "CLAMP_TO_EDGE" }),
    compStairNotice: material(ctx, "sou-comp-stair-notice", { map: CEN("comp_stair_notice.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    compSlogan2: material(ctx, "sou-comp-slogan2", { map: CEN("comp_slogan_2f.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    compSlogan3: material(ctx, "sou-comp-slogan3", { map: CEN("comp_slogan_3f.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    compSlogan4: material(ctx, "sou-comp-slogan4", { map: CEN("comp_slogan_4f.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    compSlogan5: material(ctx, "sou-comp-slogan5", { map: CEN("comp_slogan_5f.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    compStep: material(ctx, "sou-comp-step", { color: "#d6d8d4", roughness: 0.76 }),
    compStepDark: material(ctx, "sou-comp-step-dark", { color: "#a4a8a4", roughness: 0.80 }),
    compFloor: material(ctx, "sou-comp-floor", { color: "#e8e0cc", roughness: 0.62 }),
    ironDark: material(ctx, "sou-iron-dark", { color: "#4e5458", roughness: 0.44, metalness: 0.55 }),
    lobbyShadow: material(ctx, "sou-lobby-shadow", { color: "#686c6e", roughness: 0.86 }),
    fireRed: material(ctx, "sou-fire-red", { color: "#cc443e", roughness: 0.40 }),
    lampGlow: material(ctx, "sou-lamp-glow", { color: "#faf6e8", roughness: 0.40, emissive: "#d8d0b4" }),
    woodFrame: material(ctx, "sou-wood-frame", { color: "#8c684e", roughness: 0.72 }),
    roofFlat: material(ctx, "sou-roof-flat", {
      map: COR("roof_concrete_dark.png"), color: "#c2c2bc", roughness: 0.92, wrap: "REPEAT",
    }),
    roofTileRed: material(ctx, "sou-roof-tilered", { color: "#ad7464", roughness: 0.82 }),
    // 南侧宿舍 5 号楼 / 报刊亭 / 大车棚 / 4 号楼
    whiteTile: material(ctx, "sou-white-tile", {
      map: DRM("dorm_white_tile.png"), color: "#f6f7f4", roughness: 0.54, emissive: "#282926", wrap: "REPEAT",
    }),
    dormWin: material(ctx, "sou-dorm-win", { map: DRM("dorm_window.png"), color: "#f2f5f2", roughness: 0.34, metalness: 0.12, wrap: "CLAMP_TO_EDGE" }),
    acBody: material(ctx, "sou-ac-body", { color: "#e6e6e0", roughness: 0.58 }),
    dorm4Sign: material(ctx, "sou-dorm4-sign", { map: CEN("dorm4_sign_v2.png"), roughness: 0.46, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    dorm4Notice: material(ctx, "sou-dorm4-notice", { map: CEN("dorm4_notice_boards.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    dorm4Stop: material(ctx, "sou-dorm4-stop", { map: CEN("dorm4_stop_sign.png"), roughness: 0.50, wrap: "CLAMP_TO_EDGE" }),
    gateSheet: material(ctx, "sou-gate-sheet", { color: "#c4c9cc", roughness: 0.46, metalness: 0.32 }),
    postKiosk: material(ctx, "sou-post-kiosk", { map: CEN("post_kiosk.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    postKioskSide: material(ctx, "sou-post-kiosk-side", { map: CEN("post_kiosk_side.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    postRoof: material(ctx, "sou-post-roof", { color: "#4e7c64", roughness: 0.62 }),
    honorRoll: material(ctx, "sou-honor-roll", { map: CEN("honor_roll_boards.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    guardPsy: material(ctx, "sou-guard-psy", { map: CEN("guard_psy_board.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    shopFascia: material(ctx, "sou-shop-fascia", { map: DRM("shop_fascia_red.png"), roughness: 0.50, wrap: "CLAMP_TO_EDGE" }),
    shopPoster: material(ctx, "sou-shop-poster", { map: DRM("shop_poster_yellow.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE" }),
    shopShutter: material(ctx, "sou-shop-shutter", { map: DRM("shop_shutter.png"), roughness: 0.44, metalness: 0.28, wrap: "REPEAT" }),
    shopFridge: material(ctx, "sou-shop-fridge", { color: "#c25a54", roughness: 0.42 }),
    redBrickWall: material(ctx, "sou-red-brickwall", { map: COR("red_brick_paver.png"), color: "#d6b4a6", roughness: 0.88, wrap: "REPEAT" }),
    valuesBoard: material(ctx, "sou-values-board", { map: CEN("values_board.png"), roughness: 0.52, wrap: "CLAMP_TO_EDGE" }),
    shedRoof: material(ctx, "sou-shed-roof", { color: "#a4c2ce", roughness: 0.48, metalness: 0.24 }),
    steelSilver: material(ctx, "sou-steel-silver", { color: "#c8cdd2", roughness: 0.30, metalness: 0.58 }),
    doorWhite: material(ctx, "sou-door-white", { color: "#e6e8e6", roughness: 0.66 }),
    oldPlaster: material(ctx, "sou-old-plaster", { map: COR("old_grey_plaster.png"), color: "#e4e2da", roughness: 0.88, wrap: "REPEAT" }),
    // 晴天植物材质
    treeBarkDark: material(ctx, "tree-sou-bark-d", { color: "#746a5e", roughness: 0.92 }),
    canopyLight: material(ctx, "canopy-sou-leaf-l", { color: "#8aa86c", roughness: 0.85 }),
    canopyMid: material(ctx, "canopy-sou-leaf-m", { color: "#6f8f56", roughness: 0.86 }),
    canopyDark: material(ctx, "canopy-sou-leaf-d", { color: "#587646", roughness: 0.88 }),
    hedgeBox: material(ctx, "hedge-sou-box", { color: "#60824c", roughness: 0.86 }),
    flowerRed: material(ctx, "flower-sou-red", { color: "#c86c64", roughness: 0.68 }),
  };
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildSouthRoadsAndPromenade(ctx, group(ctx, "south-roads-promenade", parent), M);
  buildDongpoWell(doc, ctx, group(ctx, "dongpo-well-1to1", parent));
  buildFuzhongTeachingAndBoulders(ctx, group(ctx, "fuzhong-teaching-1to1", parent), M);
  buildComprehensiveBuilding(ctx, group(ctx, "comprehensive-bldg-1to1", parent), M);
  buildSouthDormsAndShed(ctx, group(ctx, "south-dorms-shed-1to1", parent), M);
  buildSouthFlora(ctx, group(ctx, "south-flora", parent), M);
}

/* ==================== 1. 南侧东西主校道与综合楼南北道（严格统一标高 top=0.08 / 人行道 top=0.16，路口完全平顺零重叠！） ==================== */
function buildSouthRoadsAndPromenade(ctx, parent, M) {
  const yRoadTop = 0.08;

  // x=-92.8 以西的汇入口和黄线由 grove-dongpo-lake 随坡放样。
  addPart(ctx, parent, "sou-ew-road-conc", G.box(110.8, 0.08, 7.5, {
    x: -37.4, y: 0.04, z: 95.25, uvScale: 19.5, uvScaleV: 1.3,
  }), M.groundConcrete);
  addPart(ctx,parent,"sou-ew-road-yline",mergeGeos([
    G.box(89,.01,.15,{x:-48.3,y:yRoadTop+.006,z:95.25}),
    G.box(7.9,.01,.15,{x:14.05,y:yRoadTop+.006,z:95.25})
  ]),M.lineYellow);

  // 附中教学楼东北角校训石前的标志性白色斑马线（综合楼 TWpBcUs4... 权重高实拍！）
  const zebras = [];
  for (let i = 0; i < 8; i++) {
    zebras.push(G.box(3.4, 0.010, 0.45, { x: -1.8, y: yRoadTop + 0.008, z: 92.2 + i * 0.88 }));
  }
  addPart(ctx, parent, "sou-zebra-crosswalk", mergeGeos(zebras), M.lineWhite);

  // B) 东西主路北侧灰方砖人行道：
  //    - 沿湖路口在游乐场西南角与主路接坡。
  //    - 儿童游乐场南侧 x∈[-92.8, -52.8] 为 3.0m 宽灰方砖人行道（z∈[88.5, 91.5]）+ 贴墙花岗岩边条（实拍 BMU1NaGoy...）
  //    - 球场与东坡井前 x∈[-52.8, -3.6] 拓宽为 5.7m 宽灰方砖林荫大道（z∈[85.8, 91.5]），路口 x∈[-3.6, 11.0] 干净断开！
  addPart(ctx, parent, "sou-play-walk-n", G.box(40.0, 0.16, 3.0, {
    x: -72.8, y: 0.08, z: 90.0, uvScale: 13.5, uvScaleV: 1.0,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-play-curb-n", G.box(40.0, 0.17, 0.20, {
    x: -72.8, y: 0.085, z: 91.48,
  }), M.groundCurb);
  addPart(ctx, parent, "sou-play-wallstrip-n", G.box(40.0, 0.17, 0.36, {
    x: -72.8, y: 0.085, z: 88.68,
  }), M.groundCurb);

  addPart(ctx, parent, "sou-well-promenade-w", G.box(49.2, 0.16, 5.7, {
    x: -28.2, y: 0.08, z: 88.65, uvScale: 16.5, uvScaleV: 1.9,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-well-prom-curb-w", G.box(49.2, 0.17, 0.20, {
    x: -28.2, y: 0.085, z: 91.48,
  }), M.groundCurb);
  addPart(ctx, parent, "sou-well-promenade-e", G.box(7.0, 0.16, 5.7, {
    x: 14.5, y: 0.08, z: 88.65, uvScale: 2.5, uvScaleV: 1.9,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-well-prom-curb-e", G.box(7.0, 0.17, 0.20, {
    x: 14.5, y: 0.085, z: 91.48,
  }), M.groundCurb);

  // 附中教学楼北侧人行道（x ∈ [-98.0, -3.0], z ∈ [99.0, 102.4]，在 x=-3.0 干净收口，绝不横穿综合楼南北路口！）
  addPart(ctx, parent, "sou-fz-walk-w", G.box(95.0, 0.16, 3.4, {
    x: -50.5, y: 0.08, z: 100.7, uvScale: 30.0, uvScaleV: 1.2,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-fz-curb-w", G.box(95.0, 0.17, 0.20, {
    x: -50.5, y: 0.085, z: 99.02,
  }), M.groundCurb);

  // 报刊亭北侧拐角人行道（x ∈ [10.0, 18.0], z ∈ [99.0, 103.0]，无缝衔接第二轮南人行道 x=18.0！）
  addPart(ctx, parent, "sou-kiosk-walk-n", G.box(8.0, 0.16, 4.0, {
    x: 14.0, y: 0.08, z: 101.0, uvScale: 2.8, uvScaleV: 1.4,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-kiosk-curb-n", G.box(8.0, 0.17, 0.20, {
    x: 14.0, y: 0.085, z: 99.02,
  }), M.groundCurb);

  // C) 综合楼东侧与 5 号楼/大车棚之间的平顺南北校道（x ∈ [-3.0, 10.0], z ∈ [99.0, 175.4]，顶面严格 y=0.08，无任何台阶！）
  addPart(ctx, parent, "sou-comp-ns-road", G.box(13.0, 0.08, 76.4, {
    x: 3.5, y: 0.04, z: 137.2, uvScale: 2.4, uvScaleV: 13.0,
  }), M.groundConcrete);
  // 综合楼东骑楼前植草砖人行带（x ∈ [-3.2, -0.4], z ∈ [136.0, 173.0]，顶面 y=0.16）
  addPart(ctx, parent, "sou-comp-e-grassblock", G.box(2.8, 0.16, 37.0, {
    x: -1.8, y: 0.08, z: 154.5, uvScale: 1.6, uvScaleV: 18.5,
  }), M.groundGrassBlock);
  // 综合楼与附中教学楼之间的灰方砖中庭广场（x ∈ [-46.0, -3.0], z ∈ [116.4, 132.5]，顶面 y=0.14）
  addPart(ctx, parent, "sou-comp-court-pave", G.box(43.0, 0.14, 16.1, {
    x: -24.5, y: 0.07, z: 124.45, uvScale: 14.0, uvScaleV: 5.4,
  }), M.groundGreyTile);
  // 5 号楼西山墙、报刊亭、大门、心理宣传屋与大车棚西侧连续灰方砖人行道（x ∈ [10.0, 13.6], z ∈ [103.0, 144.0]，顶面统一 y=0.16！）
  addPart(ctx, parent, "sou-shed-front-walk", G.box(3.6, 0.16, 41.0, {
    x: 11.8, y: 0.08, z: 123.5, uvScale: 1.5, uvScaleV: 15.0,
  }), M.groundGreyTile);
  addPart(ctx, parent, "sou-shed-front-curb", G.box(0.20, 0.17, 41.0, {
    x: 10.05, y: 0.085, z: 123.5,
  }), M.groundCurb);
}

/* ==================== 3. 附中教学楼（1F 贯通穿堂大通道 + 浅蓝门廊/竖向白格栅 + 2F/3F 南北外廊 + 东北角两块校训石） ==================== */
function buildFuzhongTeachingAndBoulders(ctx, parent, M) {
  const x0 = -55.5, x1 = -4.2, w = x1 - x0, cx = (x0 + x1) / 2;
  const zN = 102.4, zS = 116.4, d = zS - zN, cz = (zN + zS) / 2;
  const floors = 3, flH = 3.55, H = floors * flH + 0.55; // 11.2m
  // 1F 中央贯通穿堂通道（#59 / #37 / #05 / #10 实拍：正对北侧校道，直通综合楼中庭院子！）
  const entX = -15.5, pX0 = -17.8, pX1 = -13.2; // 净宽 4.6m，高 3.35m

  // A) 1F 拆分为东西两翼，中间 pX0..pX1 完全贯通不封堵！
  const w1W = pX0 - x0, w1CX = (x0 + pX0) / 2;
  const e1W = x1 - pX1, e1CX = (pX1 + x1) / 2;
  const roomZ0 = 102.8, roomZ1 = 114.2, roomD = roomZ1 - roomZ0, roomCZ = (roomZ0 + roomZ1) / 2;
  addPart(ctx, parent, "fz-1f-west", G.box(w1W, flH, roomD, { x: w1CX, y: flH / 2, z: roomCZ }), M.whitePlaster);
  addPart(ctx, parent, "fz-1f-east", G.box(e1W, flH, roomD, { x: e1CX, y: flH / 2, z: roomCZ }), M.whitePlaster);

  // 2F~3F 主体贯通楼体（教室核 z∈[105.0, 114.2]，南北两侧均为开放外走廊！）
  const upperH = H - flH;
  addPart(ctx, parent, "fz-upper-body", G.box(w, upperH, 9.2, {
    x: cx, y: flH + upperH / 2, z: 109.6,
  }), M.whitePlaster);
  // 2F~3F 穿堂正上方楼梯/办公间凸出段（#59 实拍：中央竖向高窗 + 东侧白色竖格栅百叶）
  addPart(ctx, parent, "fz-upper-entbay", G.box(5.4, upperH, 2.2, {
    x: entX + 0.3, y: flH + upperH / 2, z: 104.0,
  }), M.whitePlaster);

  // 东西山墙延伸覆盖走廊
  addPart(ctx, parent, "fz-gable-e", G.box(0.45, H, d, { x: x1 - 0.22, y: H / 2, z: cz }), M.whitePlaster);
  addPart(ctx, parent, "fz-gable-w", G.box(0.45, H, d, { x: x0 + 0.22, y: H / 2, z: cz }), M.whitePlaster);
  // 屋顶挑檐与天蓝压顶线 + 屋顶红瓦天窗（DJI_0980_f3 航拍右下清晰可见！）
  addPart(ctx, parent, "fz-roof", G.box(w + 1.2, 0.26, d + 1.2, { x: cx, y: H + 0.13, z: cz }), M.roofFlat);
  addPart(ctx, parent, "fz-roof-trim", G.box(w + 1.3, 0.28, d + 1.3, { x: cx, y: H - 0.08, z: cz }), M.skyBlueTrim);
  const monitors=[],tiles=[];
  for(const pair of [-34.8,-10.4])for(const offset of [-1.16,1.16]){
    const x=pair+offset;
    monitors.push(G.box(1.78,.38,5.85,{x,y:H+.43,z:cz}));
    for(const side of [-1,1])tiles.push(G.box(1.13,.13,6.14,{x:x+side*.51,y:H+.76,z:cz,rotZ:-side*.37}));
  }
  addPart(ctx,parent,"fz-roof-monitors",mergeGeos(monitors),M.compStepDark);
  addPart(ctx,parent,"fz-roof-tiles",mergeGeos(tiles),M.roofTileRed);

  // B) 贯通穿堂通道地坪、内墙踢脚线、黑板报、吸顶灯与北侧 4 级花岗岩宽台阶门廊（#59, #37, #10, #28, #30）
  // 1) 门廊与穿堂暖米色瓷砖通铺地面（y = 0.48）+ 南侧整排 1F 敞开走廊地面
  addPart(ctx, parent, "fz-porch-floor", G.box(12.2, 0.36, 2.5, { x: entX, y: 0.30, z: 101.65 }), M.compFloor);
  addPart(ctx, parent, "fz-passage-floor", G.box(pX1 - pX0 + 0.04, 0.36, roomD + 0.2, {
    x: entX, y: 0.30, z: roomCZ,
  }), M.compFloor);
  addPart(ctx, parent, "fz-south-1f-floor", G.box(w - 0.6, 0.36, 2.3, {
    x: cx, y: 0.30, z: 115.25,
  }), M.compFloor);

  // 2) 北侧正对校道的 4 级花岗岩宽台阶（宽 12.6m，从人行道 y=0.16 步步升至门廊 y=0.48，#59 & #10 实拍！）
  const northSteps = [];
  for (let s = 0; s < 4; s++) {
    const sh = 0.08 * (s + 1);
    const sz = 99.32 + s * 0.32;
    northSteps.push(G.box(12.6 - s * 0.20, sh, 0.34, { x: entX, y: 0.16 + sh / 2, z: sz }));
  }
  addPart(ctx, parent, "fz-ent-steps", mergeGeos(northSteps), M.compStep);

  // 3) 浅蓝宽门廊雨棚（#59：底面平整带吸顶灯 + 两侧白色大方柱）
  addPart(ctx, parent, "fz-ent-canopy", G.box(12.4, 0.56, 2.75, { x: entX, y: 3.66, z: 101.52 }), M.skyBlueTrim);
  addPart(ctx, parent, "fz-ent-canopy-soffit", G.box(12.1, 0.08, 2.55, { x: entX, y: 3.36, z: 101.55 }), M.whitePlaster);
  addPart(ctx, parent, "fz-ent-col-w", G.box(0.44, 2.92, 0.44, { x: pX0 - 0.16, y: 1.94, z: 100.52 }), M.whitePlaster);
  addPart(ctx, parent, "fz-ent-col-e", G.box(0.44, 2.92, 0.44, { x: pX1 + 0.16, y: 1.94, z: 100.52 }), M.whitePlaster);

  // 4) 门廊西侧标志性白色阶梯矮墙 + 7 根竖向白色混凝土格栅柱（#59 右侧 & #10 / #28 实拍！）
  const porchDetails = [
    G.box(3.55,.54,.28,{x:-19.75,y:.75,z:100.52}),
    G.box(2.36,.45,.28,{x:-20.345,y:1.245,z:100.52}),
    G.box(1.19,.45,.28,{x:-20.93,y:1.695,z:100.52}),
    // 门廊东侧尽头低矮翼墙（#59 左侧 & #27）
    G.box(0.24, 0.96, 2.15, { x: -9.55, y: 0.96, z: 101.72 }),
  ];
  for (let i = 0; i < 7; i++) {
    porchDetails.push(G.box(.11,2.36,.29,{x:-21.05+i*.44,y:2.18,z:100.52}));
  }
  // 2F/3F 穿堂东侧外立面 5 根白色竖向遮阳格栅（#59 上部左侧！）
  for (let i = 0; i < 5; i++) {
    for (let fl = 1; fl <= 2; fl++) {
      porchDetails.push(G.box(.14,3.5,.42,{
        x:-12.44+i*.48,y:fl*flH+1.775,z:102.51,
      }));
    }
  }
  addPart(ctx, parent, "fz-porch-fins", mergeGeos(porchDetails), M.whitePlaster);
  // 门廊东内角白花格砖采光隔墙（#29 实拍：垂直立于通道东侧内墙边，绝不遮挡教室木门！）+ 蓝色监控提示牌（#03）
  addPart(ctx, parent, "fz-ent-lattice", G.box(0.20, 2.25, 1.45, { x: pX1 + 0.16, y: 1.92, z: 101.98 }), M.latticeWhite);
  addTextPlane(ctx, parent, "fz-porch-door-e", {
    x: -12.35, y: 1.72, z: 102.78, w: 1.02, h: 2.46, facing: "z-", mat: M.compDoorWood, offset: 0.02,
  });
  addTextPlane(ctx, parent, "fz-north-bluesign", {
    x: -4.85, y: 2.15, z: 102.78, w: 0.62, h: 0.92, facing: "z-", mat: M.fzBlueSign, offset: 0.02,
  });

  // 5) 穿堂通道内部：暖黄踢脚线 + 左右两侧壁挂黑板报 + 顶部吸顶灯 + 东墙通道门（#37, #30, #25, #59）
  addPart(ctx, parent, "fz-pass-dado-w", G.box(0.06, 0.36, roomD, { x: pX0 + 0.03, y: 0.66, z: roomCZ }), M.dadoTan);
  addPart(ctx, parent, "fz-pass-dado-e", G.box(0.06, 0.36, roomD, { x: pX1 - 0.03, y: 0.66, z: roomCZ }), M.dadoTan);
  addTextPlane(ctx, parent, "fz-pass-chalk-w", {
    x: pX0 + 0.04, y: 1.85, z: 108.5, w: 4.8, h: 1.28, facing: "x+", mat: M.chalkDark, offset: 0.02,
  });
  addTextPlane(ctx, parent, "fz-pass-chalk-e", {
    x: pX1 - 0.04, y: 1.85, z: 107.2, w: 4.4, h: 1.28, facing: "x-", mat: M.chalkDark, offset: 0.02,
  });
  addTextPlane(ctx, parent, "fz-pass-door-e", {
    x: pX1 - 0.04, y: 1.72, z: 112.4, w: 1.05, h: 2.46, facing: "x-", mat: M.compDoorWood, offset: 0.02,
  });
  const passLamps = [];
  for (const lz of [101.6,105.5,109.5,113.5]) {
    passLamps.push(G.cylinder(.2,.2,.065,{x:entX,y:lz<103?3.26:3.49,z:lz,radialSegments:12}));
  }
  addPart(ctx, parent, "fz-pass-lamps", mergeGeos(passLamps), M.lampGlow);

  // C) 南北外立面走廊、浅蓝腰带、窗户、南院 3 级石阶与银色伸缩铁门（#05, #20, #37, #42, #59）
  const slabs = [], rails = [], trims = [], upperWins = [], southCols = [];
  for (let fl = 0; fl < floors; fl++) {
    const sy = fl * flH + 0.20;
    if (fl > 0) {
      // 北侧 2F/3F 开放外廊 + 护栏 + 蓝边线
      slabs.push(G.box(w, 0.22, 2.75, { x: cx, y: sy, z: zN + 1.38 }));
      rails.push(G.box(w - 0.8, 0.92, 0.16, { x: cx, y: sy + 0.48, z: zN + 0.12 }));
      trims.push(G.box(w + 0.1, 0.20, 0.24, { x: cx, y: sy - 0.08, z: zN + 0.10 }));
      // 南侧 2F/3F 开放外廊 + 护栏 + 蓝边线（#05, #20, #42）
      slabs.push(G.box(w, 0.22, 2.35, { x: cx, y: sy, z: 115.22 }));
      rails.push(G.box(w - 0.8, 0.92, 0.16, { x: cx, y: sy + 0.48, z: zS - 0.12 }));
      trims.push(G.box(w + 0.1, 0.18, 0.22, { x: cx, y: sy + 0.94, z: zS - 0.12 }));
      trims.push(G.box(w + 0.1, 0.18, 0.22, { x: cx, y: sy - 0.08, z: zS - 0.10 }));
    }
    for (let b = 0; b < 11; b++) {
      const bx = x0 + 2.8 + b * 4.55;
      if (fl > 0) {
        // 2F/3F 南北教室窗（穿堂上方为两扇竖高窗）
        if (Math.abs(bx - entX) < 2.2) {
          upperWins.push(G.box(1.15, 2.15, 0.08, { x: entX - 0.95, y: sy + 1.65, z: 102.86 }));
          upperWins.push(G.box(1.15, 2.15, 0.08, { x: entX + 0.95, y: sy + 1.65, z: 102.86 }));
        } else {
          upperWins.push(G.box(2.6, 1.78, 0.08, { x: bx, y: sy + 1.55, z: zN + 2.58 }));
        }
        upperWins.push(G.box(2.6, 1.78, 0.08, { x: bx, y: sy + 1.55, z: roomZ1 + 0.04 }));
      }
    }
  }
  // 南侧外廊各层立柱（避开 1F 穿堂出口 pX0..pX1 及其邻近重复柱！）
  for (let b = 0; b <= 11; b++) {
    const px = x0 + 0.6 + b * 4.55;
    for (let fl = 0; fl < floors; fl++) {
      if (fl === 0 && px > pX0 - 1.2 && px < pX1 + 1.2) continue;
      const colH=flH+(fl===floors-1?.55:0);
      southCols.push(G.box(.32,colH,.32,{x:px,y:fl*flH+colH/2,z:zS-.22}));
    }
  }
  // 1F 穿堂南出口左右紧贴方柱
  southCols.push(G.box(0.36, flH - 0.15, 0.36, { x: pX0 - 0.16, y: flH / 2, z: zS - 0.22 }));
  southCols.push(G.box(0.36, flH - 0.15, 0.36, { x: pX1 + 0.16, y: flH / 2, z: zS - 0.22 }));
  // 南侧 1F 临中庭 3 级连续灰石台阶（z ∈ [116.4, 117.3]，#05, #20, #37）
  for (let s = 0; s < 3; s++) {
    const sh = 0.11 * (3 - s);
    slabs.push(G.box(w - 0.6, sh, 0.32, { x: cx, y: 0.14 + sh / 2, z: zS + 0.16 + s * 0.30 }));
  }
  addPart(ctx, parent, "fz-slabs", mergeGeos(slabs), M.compStep);
  addPart(ctx, parent, "fz-rails", mergeGeos(rails), M.whitePlaster);
  addPart(ctx, parent, "fz-south-cols", mergeGeos(southCols), M.whitePlaster);
  addPart(ctx, parent, "fz-trims", mergeGeos(trims), M.skyBlueTrim);
  addPart(ctx, parent, "fz-wins", mergeGeos(upperWins), M.compWin);

  // 1F 南北防盗网教室窗与南廊深棕木门（避开穿堂通道 pX0..pX1！）
  for (let b = 0; b < 11; b++) {
    const bx = x0 + 2.8 + b * 4.55;
    if (bx > pX0 - 1.4 && bx < pX1 + 1.4) continue;
    // 北侧 1F 防盗网窗（#33, #34, #59）
    addTextPlane(ctx, parent, `fz-1f-nwin-${b}`, {
      x: bx, y: 2.02, z: roomZ0 - 0.02, w: 2.55, h: 1.72, facing: "z-", mat: M.compWinBarred, offset: 0.01,
    });
    // 南侧 1F 廊内窗 + 教室深棕木门（#05, #20, #41）
    addTextPlane(ctx, parent, `fz-1f-swin-${b}`, {
      x: bx - 0.55, y: 2.08, z: roomZ1 + 0.02, w: 2.15, h: 1.62, facing: "z+", mat: M.compWinBarred, offset: 0.01,
    });
    if (b % 2 === 1) {
      addTextPlane(ctx, parent, `fz-1f-sdoor-${b}`, {
        x: bx + 1.25, y: 1.72, z: roomZ1 + 0.02, w: 1.02, h: 2.46, facing: "z+", mat: M.compDoorWood, offset: 0.01,
      });
    }
  }
  // 东侧 1F 北立面补充 2 扇防盗网窗（#01, #59 左侧！）
  for (const [wi, wx] of [-10.8, -7.2].entries()) {
    addTextPlane(ctx, parent, `fz-1f-ewin-${wi}`, {
      x: wx, y: 2.02, z: roomZ0 - 0.02, w: 2.15, h: 1.68, facing: "z-", mat: M.compWinBarred, offset: 0.01,
    });
  }
  // 1F 南侧穿堂口西侧标志性银白菱格伸缩铁门（#05, #37, #42 实拍：宽 4.2m × 高 2.9m）
  const accBars = [
    G.box(4.2, 0.06, 0.06, { x: -20.1, y: 0.52, z: 115.65 }),
    G.box(4.2, 0.06, 0.06, { x: -20.1, y: 3.38, z: 115.65 }),
    G.box(4.2, 0.05, 0.05, { x: -20.1, y: 1.95, z: 115.65 }),
  ];
  for (let gx = -22.1; gx <= -18.05; gx += 0.26) {
    accBars.push(G.box(0.032, 2.86, 0.032, { x: gx, y: 1.95, z: 115.65 }));
  }
  addPart(ctx, parent, "fz-south-accordion-gate", mergeGeos(accBars), M.steelSilver);

  // D) 东山墙标志性：蓝白原子+书本浮雕校徽 + 「附 中 教 学 楼」+ 底层双格黑板报（综合楼 TWpBcUs4... 实拍！）
  addTextPlane(ctx, parent, "fz-east-emblem", {
    x: x1 + 0.06, y: 7.4, z: cz - 0.5, w: 5.8, h: 5.8, facing: "x+", mat: M.fuzhongEmblem, offset: 0.02,
  });
  addTextPlane(ctx, parent, "fz-east-chalk", {
    x: x1 + 0.06, y: 1.75, z: cz - 1.2, w: 5.4, h: 1.35, facing: "x+", mat: M.chalkDark, offset: 0.02,
  });

  const boardZ=cz-1.2;
  const frames=[G.box(.86,.12,5.86,{x:x1+.39,y:2.66,z:boardZ})];
  for(const z of [boardZ-2.72,boardZ,boardZ+2.72])
    frames.push(G.box(.13,1.46,.065,{x:x1+.083,y:1.75,z}));
  for(const y of [1.04,2.46])frames.push(G.box(.18,.075,5.54,{x:x1+.09,y,z:boardZ}));
  addPart(ctx,parent,"fz-east-chalk-frame",mergeGeos(frames),M.skyBlueTrim);
  addPart(ctx,parent,"fz-east-conduit",mergeGeos([G.box(.05,.055,d,{x:x1+.12,y:3.09,z:cz}),G.box(.05,2.94,.055,{x:x1+.12,y:1.62,z:105.16})]),M.ironDark);
  addPart(ctx,parent,"fz-east-notice",G.box(.1,1.21,.76,{x:x1+.48,y:.765,z:105.73}),M.skyBlueTrim);
  addTextPlane(ctx,parent,"fz-east-notice-face",{x:x1+.54,y:.77,z:105.73,w:.68,h:1.02,facing:"x+",mat:M.fzBlueSign,offset:.01});

  // 从北向南看，左边为低卧石，右边为立石。题字贴在各自的平切面上。
  const bed = new THREE.Shape();
  bed.moveTo(-9.22,102.78); bed.lineTo(-9.22,99.28);bed.lineTo(-5.61,99.28);
  bed.quadraticCurveTo(-3.76,99.34,-3.78,101.18);bed.lineTo(-3.78,102.78);bed.closePath();
  addPart(ctx,parent,"fz-boulder-bed",G.prism(bed,.105,{y:.156}),M.groundGrass);
  function inscribedStone(name,x,z,outline,depth,w,h,y,mat){
    const shape=new THREE.Shape(outline.map(([u,v])=>new THREE.Vector2(u,v)));
    const stone=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,bevelThickness:.135,bevelSize:.145});
    stone.translate(x,.24,z);
    addPart(ctx,parent,name,stone,M.boulderRock);
    addTextPlane(ctx,parent,name+"-txt",{x,y,z:z-.135,w,h,facing:"z-",mat,offset:.009});
  }
  inscribedStone("fz-boulder-tall",-7.61,100.15,[[-.88,0],[-.71,1.57],[-.51,2.1],[.03,2.34],[.54,2.17],[.82,1.54],[.74,0]],.95,.93,1.78,1.45,M.boulderFuzhong);
  inscribedStone("fz-boulder-wide",-5.68,100.02,[[-1.07,0],[-1.05,.88],[-.81,1.18],[.16,1.12],[.83,.95],[1.04,.77],[1.15,0]],.81,1.67,.68,.846,M.boulderMotto);
}

/* ==================== 4. 综合楼（敞开式圆厅大柱廊 + 东西双开放楼梯口 + 骑楼底层门窗 + 内院四层红色校训标语） ==================== */
function buildComprehensiveBuilding(ctx, parent, M) {
  // DJI 907、908 和 1071 可见主楼架空层上五排窗，带标语的西翼少一层。
  const floors = 6, flH = 3.75, H = floors * flH + 0.85;
  const rotX = -9.2, rotZ = 132.5, rotR = 6.2;
  const metal = material(ctx,"sou-comp-frame",{color:"#c7c6bd",roughness:0.49});
  const glass = material(ctx,"sou-comp-foyer-glass",{color:"#829795",roughness:0.32,metalness:0.14});
  const shade = material(ctx,"sou-comp-foyer-shadow",{color:"#536663",roughness:0.4});
  const curtain = material(ctx,"sou-comp-drape",{color:"#d7c9ac",roughness:0.88});

  // A) 东北角 1F 完全敞开式圆形柱廊大厅（#53, #12, #14, #44, #71 实拍：彻底拆除原实心圆柱，右侧直通内院！）
  // 1) 3 级圆形花岗岩台阶 + 暖米色圆形地砖大平台（y = 0.48）
  // 只在外露的弧段放样，西端接北廊，南端在东楼梯间前截平。
  for (let s = 0; s < 3; s++) {
    const r = 8.12 - s * .32, x0 = -13.45, z1 = 136;
    const start = -Math.acos((x0 - rotX) / r), end = Math.asin((z1 - rotZ) / r);
    const edge = [new THREE.Vector2(x0, z1)];
    for (let i=0;i<=40;i++) {
      const a = start + (end - start) * i / 40;
      edge.push(new THREE.Vector2(rotX + r * Math.cos(a), rotZ + r * Math.sin(a)));
    }
    addPart(ctx,parent,`comp-rot-step-${s}`,G.prism(new THREE.Shape(edge),.11,{y:.15+s*.11}),s===2?M.compFloor:M.compStepDark);
  }
  const circle = (r,y,h) => G.cylinder(r,r,h,{x:rotX,y,z:rotZ,radialSegments:64});
  addPart(ctx,parent,"comp-rot-1f-canopy",circle(7.51,3.85,.87),M.compPink);
  addPart(ctx,parent,"comp-rot-canopy-lips",mergeGeos([circle(7.59,3.82,.10),circle(7.57,4.53,.09),circle(7.61,4.69,.09)]),M.compStepDark);
  const cofferBeams = [], lights = [];
  for (const off of [-5,-2.5,0,2.5,5]) {
    const len=2*Math.sqrt(7.4**2-(Math.abs(off)+.12)**2);
    cofferBeams.push(G.box(len,.25,.24,{x:rotX,y:3.74,z:rotZ+off}),G.box(.24,.25,len,{x:rotX+off,y:3.74,z:rotZ}));
    lights.push(G.box(.14,.08,1.14,{x:rotX+1.25,y:3.81,z:rotZ+off+1.22}));
  }
  addPart(ctx,parent,"comp-rot-coffer",mergeGeos(cofferBeams),M.whitePlaster);
  addPart(ctx,parent,"comp-rot-lights",mergeGeos(lights),metal);
  const rotCols = [], rotCaps = [];
  for (const angle of [-106,-65,-24,17]) {
    const a=angle*Math.PI/180;
    const pos={x:rotX+6.92*Math.cos(a),z:rotZ+6.92*Math.sin(a),radialSegments:24};
    rotCols.push(G.cylinder(.306,.33,3.19,{...pos,y:.48}));
    for(const [y,top,bottom,h] of [[.48,.47,.48,.12],[.60,.34,.45,.14],[3.49,.42,.31,.16],[3.65,.51,.43,.10],[3.75,.54,.54,.12]])
      rotCaps.push(G.cylinder(top,bottom,h,{...pos,y}));
  }
  rotCols.push(G.box(.48,3.38,.48,{x:-8.6,y:2.17,z:129.6}));
  addPart(ctx,parent,"comp-rot-cols",mergeGeos(rotCols),M.compPink);
  addPart(ctx,parent,"comp-rot-caps",mergeGeos(rotCaps),M.compPeach);
  addPart(ctx,parent,"comp-rot-led",mergeGeos([G.box(.22,.5,2.52,{x:-7.5,y:3.18,z:129.8}),
    ...[128.85,130.75].map(z=>G.box(.04,.44,.04,{x:-7.5,y:3.63,z}))]),M.ironDark);

  // 4) 圆厅后方内退展墙（x = -13.0, z ∈ [130.6, 136.0]，北侧 z<130.6 完全敞开直通内院！）
  //    东面挂标志性金框国画山水大壁画 + 木质展板 + 左侧深色室内通道大门（#53, #71 实拍！）
  addPart(ctx, parent, "comp-rot-backwall", G.box(0.42, flH - 0.15, 5.4, {
    x: -13.2, y: 0.48 + (flH - 0.15) / 2, z: 133.3,
  }), M.creamWall);
  addPart(ctx, parent, "comp-rot-backdado", G.box(0.46, 0.36, 5.4, {
    x: -13.18, y: 0.66, z: 133.3,
  }), M.dadoTan);
  addTextPlane(ctx, parent, "comp-rot-mural", {
    x: -12.96, y: 2.22, z: 132.85, w: 3.85, h: 1.92, facing: "x+", mat: M.compMural, offset: 0.02,
  });
  // 壁画前方立式宣传展板架（#53 实拍）
  const easels=[];
  for(const z of [132.04,133.72]) {
    easels.push(G.box(.08,.9,1.5,{x:-12.28,y:1.36,z,rotZ:.12}));
    for(const dz of [-.61,.61]) for(const side of [-1,1])
      easels.push(G.box(.05,1.39,.06,{x:-12.23+side*.16,y:1.14,z:z+dz,rotZ:side*.23}));
  }
  addPart(ctx,parent,"comp-rot-easels",mergeGeos(easels),M.woodFrame);
  // 展墙南侧室内通道暗门洞（#53 壁画左侧！）
  addPart(ctx, parent, "comp-rot-inner-door", G.box(0.28, 2.55, 1.28, {
    x: -12.92, y: 1.76, z: 135.42,
  }), M.lobbyShadow);

  // 圆厅上部逐开间放置玻璃、窗内护栏、顶层帘褶和通高肋。
  const ribs=[],frames=[],panes=[],darkPanes=[],folds=[];
  const da=Math.PI/12, width=2*rotR*Math.tan(da/2);
  function panel(a,r,y,w,h,d) {
    return G.box(w,h,d,{x:rotX+Math.cos(a)*r,y,z:rotZ+Math.sin(a)*r,rotY:Math.PI/2-a});
  }
  for(let j=0;j<24;j++) {
    const a=j*da;
    ribs.push(panel(a-da/2,rotR+.09,(H+4.65)/2,.19,H-4.65,.32));
    for(let f=1;f<floors;f++) {
      const y=f*flH+.96;
      ((j+f*2)%5===0?darkPanes:panes).push(panel(a,rotR,y+1.34,width+.012,2.78,.08));
      if(f===5) {
        for(let k=-5;k<=5;k++) {
          if(Math.abs(k)<[2,0,3,1][j%4])continue;
          const h=2.51+Math.sin(k*4+j)*.065;
          folds.push(panel(a+k*da/12,rotR+.048,y+2.69-h/2,.14,h,k%2?.034:.064));
        }
      }
      frames.push(panel(a,rotR+.12,y+.99,width,.055,.055));
      for(let k=-4;k<=4;k++)frames.push(panel(a+k*da/10,rotR+.115,y+.48,.022,1,.025));
    }
  }
  for(let f=2;f<=floors;f++) {
    ribs.push(circle(rotR+.1,f*flH-.14,f===floors?1:1.12));
    frames.push(circle(rotR+.14,f*flH+.06,.055));
  }
  ribs.push(circle(rotR+.22,H-.07,.16));
  for(const [name,parts,mat] of [["ribs",ribs,M.compPink],["glass",panes,glass],["shadows",darkPanes,shade],["rail",frames,metal],["curtains",folds,curtain]])
    addPart(ctx,parent,"comp-rot-"+name,mergeGeos(parts),mat);
  addPart(ctx,parent,"comp-rot-roof",circle(rotR-.18,H+.09,.06),M.roofFlat);

  // B) 东翼六层。楼梯间与南侧四个开间共用柱网。
  const ewX0 = -15.0, ewX1 = -3.2, ewW = ewX1 - ewX0, ewCX = (ewX0 + ewX1) / 2;
  const ewZ0 = 136.0, ewZ1 = 172.5, ewD = ewZ1 - ewZ0, ewCZ = (ewZ0 + ewZ1) / 2;
  const eBays = 5, eBayD = ewD / eBays;
  const stair1Z1 = ewZ0 + eBayD;
  addPart(ctx, parent, "comp-ew-1f-rooms", G.box(ewW - 2.9, flH, ewZ1 - stair1Z1, {
    x: ewCX - 1.45, y: flH / 2 + 0.24, z: (stair1Z1 + ewZ1) / 2,
  }), M.creamWall);
  // 骑楼 1F 房间东墙暖黄踢脚线（#50, #49）
  addPart(ctx, parent, "comp-ew-1f-dado", G.box(0.06, 0.36, ewZ1 - stair1Z1, {
    x: ewX1 - 2.88, y: 0.66, z: (stair1Z1 + ewZ1) / 2,
  }), M.dadoTan);
  // 骑楼 1F 暖米色瓷砖走道地面（y = 0.48）+ 东侧 3 级花岗岩连续台阶（#50, #48, #49）
  addPart(ctx, parent, "comp-ew-arcade-floor", G.box(3.0, 0.38, ewD, {
    x: ewX1 - 1.5, y: 0.29, z: ewCZ,
  }), M.compFloor);
  const ewSteps = [];
  for (let s = 0; s < 3; s++) {
    const sh = (.32/3) * (3-s);
    ewSteps.push(G.box(.34,sh,ewD,{x:ewX1+.17+s*.34,y:.16+sh/2,z:ewCZ}));
  }
  addPart(ctx, parent, "comp-ew-steps", mergeGeos(ewSteps), M.compStep);

  // 两处楼梯进深接近、净宽不同，首跑分处中栏两侧。
  addPart(ctx, parent, "comp-st1-back", G.box(0.35, flH, eBayD, { x: -11.4, y: flH / 2 + 0.24, z: (ewZ0 + stair1Z1) / 2 }), M.creamWall);
  addPart(ctx, parent, "comp-st1-nwall", G.box(7.8, flH, 0.28, { x: -7.5, y: flH / 2 + 0.24, z: ewZ0 + 0.16 }), M.creamWall);
  addPart(ctx,parent,"comp-st1-floor",G.box(5.1,.38,eBayD,{x:-8.75,y:.29,z:(ewZ0+stair1Z1)/2}),M.compFloor);
  function returnStair(id,frontX,midZ,width,side,landing) {
    const steps=[],rails=[],slabs=[],run=3.74,rise=flH/2,backX=frontX-run;
    steps.push(G.box(landing,.22,width*2+.16,{x:backX-landing/2,y:.48+rise-.11,z:midZ}));
    for(const sign of [-1,1]){
      const z=midZ+side*sign*(width/2+.08),railZ=midZ+side*sign*.09;
      const y=.48+rise*(sign+1)/2;
      for(let i=0;i<11;i++){
        const x=(sign===-1?frontX:backX)+sign*(i+.5)*run/11,top=y+(i+1)*rise/11;
        steps.push(G.box(run/11,.21,width,{x,y:top-.105,z}));
        rails.push(G.cylinder(.021,.021,.89,{x,y:top,z:railZ,radialSegments:6}));
      }
      const rotZ=sign*Math.atan2(rise,run),len=Math.hypot(run,rise);
      slabs.push(G.box(len,.18,width,{x:frontX-run/2,y:y+rise/2-.16,z,rotZ}));
      rails.push(G.box(len,.064,.065,{x:frontX-run/2,y:y+rise/2+.97,z:railZ,rotZ}));
    }
    addPart(ctx,parent,id+"-steps",mergeGeos(steps),M.compStepDark);
    addPart(ctx,parent,id+"-rails",mergeGeos(rails),M.ironDark);
    addPart(ctx,parent,id+"-soffits",mergeGeos(slabs),M.creamWall);
  }
  returnStair("comp-st1",-4.72,139.38,2.76,1,2.8);
  const extinguishers=[];
  for(const [x,z] of [[-5.45,143.13],[-5.75,143.13],[-37.5,118.94],[-37.82,118.94]]){
    extinguishers.push(G.cylinder(.088,.088,.52,{x,z,y:1.04,radialSegments:10}),
      G.cylinder(.032,.088,.065,{x,z,y:1.56}),G.box(.13,.04,.05,{x,z,y:1.64}));
  }
  addPart(ctx,parent,"comp-extinguishers",mergeGeos(extinguishers),M.fireRed);
  addTextPlane(ctx, parent, "comp-st1-notice", {
    x: -3.13, y: 1.98, z: ewZ0 + 0.02, w: 0.56, h: 0.92, facing: "x+", mat: M.compStairNotice, offset: 0.02,
  });

  // 二层以上悬挑至柱列。
  addPart(ctx, parent, "comp-ew-upper", G.box(ewW, H - flH, ewD, {
    x: ewCX, y: flH + (H - flH) / 2, z: ewCZ, uvScale: ewD / 4.2, uvScaleV: 4.0,
  }), M.compPink);
  addPart(ctx, parent, "comp-ew-roof", G.box(ewW - 0.5, 0.18, ewD - 0.5, {
    x: ewCX, y: H + 0.04, z: ewCZ,
  }), M.roofFlat);

  const ewCols=[],ewCaps=[],ewWins=[],ewPlanters=[],ewBushes=[],ewPipes=[],trims=[],redBushes=[];
  const redLeaf=material(ctx,"sou-burgundy-leaf",{color:"#743835",roughness:.96});
  function planter(x,z,r,seed,red=false){
    ewPlanters.push(G.box(.88,.45,1.66,{x,y:.39,z}),G.box(.98,.095,1.77,{x,y:.625,z}));
    for(const [dz,scale] of [[-.44,.78],[0,1],[.44,.83]]) {
      (red?redBushes:ewBushes).push(organicFoliageGeo(r*scale,{x:x+.06*Math.sin(seed+dz),z:z+dz,y:.68+r*scale*.48,scaleY:.91,seed:seed+Math.round(dz*100),detail:2}));
    }
  }
  planter(-2.64,135.78,.51,9691);
  // 铝窗横亮和窗台沿两侧折返
  function ribbon(x,y,z,w,dir){
    const north=dir===0;
    const at=(u,v,d)=>north?{x:x+u,y:y+v,z:z-d}:{x:x+dir*d,y:y+v,z:z+u,rotY:Math.PI/2};
    ewWins.push(G.box(w,1.95,.1,at(0,0,.025)));
    trims.push(G.box(w+.17,.095,.22,at(0,-1,.078)),G.box(w+.23,.12,.26,at(0,1.08,.082)),G.box(w,.048,.044,at(0,.51,.089)));
    const count=Math.round(w/.82);
    for(let k=0;k<=count;k++)trims.push(G.box(.042,1.95,.044,at(w*(k/count-.5),0,.089)));
  }
  const wallX = ewX1 - 2.9; // -6.1m（骑楼内退门窗墙面）
  for (let i = 0; i <= eBays; i++) {
    const pz = ewZ0 + i * eBayD;
    ewCols.push(G.box(0.50, flH - 0.15, 0.52, { x: ewX1 - 0.30, y: 0.48 + (flH - 0.15) / 2, z: pz }));
    ewCaps.push(G.box(0.62, 0.24, 0.64, { x: ewX1 - 0.30, y: 0.60, z: pz }));
    ewCaps.push(G.box(0.62, 0.24, 0.64, { x: ewX1 - 0.30, y: flH - 0.10, z: pz }));
    // 上部立面竖向凸出壁柱（#50 清晰可见）
    ewCols.push(G.box(0.16, H - flH, 0.44, { x: ewX1 + 0.04, y: flH + (H - flH) / 2, z: pz }));
    // 隔跨安装白色 PVC 雨水落水管（#50, #49）
    if (i > 0 && i % 2 === 1) {
      ewPipes.push(G.cylinder(0.055, 0.055, H - 0.5, { x: ewX1 + 0.12, y: 0.5, z: pz + 0.26, radialSegments: 8 }));
    }
    if (i < eBays) {
      const bz = ewZ0 + (i + 0.5) * eBayD;
      for(let fl=1;fl<floors;fl++){
        const y=fl*flH+2.23;
        ribbon(ewX1,y,bz,i===0?4.24:5.04,1);
        ribbon(ewX0,y,bz,4.92,-1);
      }
      if(i>0){
        planter(ewX1+.59,pz,[0,.54,.49,.55,.66][i],9601+i*7,i===2);
        const doorFirst = i % 2 === 1;
        const doorZ = doorFirst ? bz - 2.32 : bz + 2.32;
        const winZ  = doorFirst ? bz + .78 : bz - .78;
        trims.push(G.box(.2,.085,3.68,{x:wallX+.08,y:1.38,z:winZ}));
        for(let bar=-11;bar<=11;bar++)trims.push(G.box(.024,1.72,.021,{x:wallX+.108,y:2.26,z:winZ+bar*.15}));
        addTextPlane(ctx, parent, `comp-ew-1f-door-${i}`, {
          x: wallX + 0.02, y: 0.48 + 1.28, z: doorZ, w: 1.06, h: 2.56, facing: "x+", mat: M.compDoorGrey, offset: 0.02,
        });
        addTextPlane(ctx, parent, `comp-ew-1f-win-${i}`, {
          x: wallX + 0.02, y: 0.48 + 1.78, z: winZ, w: 3.52, h: 1.72, facing: "x+", mat: M.compWinBarred, offset: 0.02,
        });
      }
    }
  }
  for(let fl=1;fl<=floors;fl++){
    const y=fl*flH+.12;
    trims.push(G.box(.17,.11,ewD+.16,{x:ewX1+.07,y,z:ewCZ}),G.box(ewW+.18,.11,.19,{x:ewCX,y,z:ewZ1+.06}));
  }
  const vents=[];
  for(let fl=0;fl<floors;fl++)for(const x of [-4.42,-6.54,-8.72]){
    const y=fl*flH+2.19;
    vents.push(G.box(.83,1.65,.08,{x,y,z:ewZ1+.02}));
    trims.push(G.box(1.02,.1,.22,{x,y:y+.89,z:ewZ1+.06}),G.box(.83,.04,.05,{x,y:y+.42,z:ewZ1+.08}));
  }
  addPart(ctx,parent,"comp-ew-gable-openings",mergeGeos(vents),shade);
  ewPipes.push(G.cylinder(.067,.067,H,{x:-3.53,z:ewZ1+.22,y:.17}));
  planter(-3.39,172.57,.61,9660);
  addPart(ctx, parent, "comp-ew-cols", mergeGeos(ewCols), M.compPink);
  addPart(ctx, parent, "comp-ew-caps", mergeGeos(ewCaps), M.compPeach);
  addPart(ctx, parent, "comp-ew-pipes", mergeGeos(ewPipes), M.whitePlaster);
  // C) 北翼沿内院开三跨。
  addPart(ctx, parent, "comp-nw-1f", G.box(32.0, flH, 9.6, {
    x: -29.5, y: flH / 2 + 0.24, z: 136.2,
  }), M.creamWall);
  addPart(ctx, parent, "comp-nw-1f-dado", G.box(32.0, 0.36, 0.06, {
    x: -29.5, y: 0.66, z: 131.38,
  }), M.dadoTan);
  addPart(ctx, parent, "comp-nw-arcade-floor", G.box(21.5, 0.38, 2.5, {
    x: -24.2, y: 0.29, z: 130.15,
  }), M.compFloor);
  addPart(ctx, parent, "comp-nw-upper", G.box(32.0, H - flH, 12.0, {
    x: -29.5, y: flH + (H - flH) / 2, z: 135.0, uvScale: 7.5, uvScaleV: 4.0,
  }), M.compPink);
  addPart(ctx, parent, "comp-nw-main-roof", G.box(31.4, 0.18, 11.4, { x: -29.5, y: H + 0.04, z: 135.0 }), M.roofFlat);

  // 北翼内院骑楼台阶、柱列与 1F 木门/防盗网窗（#13 左侧, #18, #19）
  const nwArcadeCols = [], nwArcadeCaps = [], nwArcadeSteps = [];
  for (let s = 0; s < 3; s++) {
    const sh = 0.11 * (3 - s);
    nwArcadeSteps.push(G.box(21.5, sh, 0.32, { x: -24.2, y: 0.14 + sh / 2, z: 128.86 - s * 0.30 }));
  }
  for (let i = 0; i < 4; i++) {
    const px = -33.2 + i * 5.2;
    nwArcadeCols.push(G.box(0.46, flH - 0.15, 0.46, { x: px, y: 0.48 + (flH - 0.15) / 2, z: 129.25 }));
    nwArcadeCaps.push(G.box(0.58, 0.22, 0.58, { x: px, y: 0.59, z: 129.25 }));
    nwArcadeCaps.push(G.box(0.58, 0.22, 0.58, { x: px, y: flH - 0.095, z: 129.25 }));
    if (i < 3) {
      const bx = px + 2.6;
      addTextPlane(ctx, parent, `comp-nw-1f-win-${i}`, {
        x: bx - 0.55, y: 0.48 + 1.76, z: 131.38, w: 2.45, h: 1.68, facing: "z-", mat: M.compWinBarred, offset: 0.02,
      });
      addTextPlane(ctx, parent, `comp-nw-1f-door-${i}`, {
        x: bx + 1.35, y: 0.48 + 1.28, z: 131.38, w: 1.04, h: 2.54, facing: "z-", mat: M.compDoorWood, offset: 0.02,
      });
    }
  }

  // D) 西北前突 5 层翼楼（x ∈ [-45.5, -34.5], z ∈ [118.5, 129.5]：含敞开西楼梯口 #2 + 1F 门窗 + 2F~5F 四排红色校训校风标语 + 2F/3F 连廊天桥！#13, #32, #36, #65, #76）
  const spH = 5 * flH + .85;
  // 1F 内退房间块（仅 z ∈ [122.3, 129.5]，留出北端 z ∈ [118.5, 122.3] 为敞开式楼梯间 #2！）
  addPart(ctx, parent, "comp-sp-1f-rooms", G.box(8.6, flH, 7.2, {
    x: -41.2, y: flH / 2 + 0.24, z: 125.9,
  }), M.creamWall);
  addPart(ctx, parent, "comp-sp-1f-dado", G.box(0.06, 0.36, 7.2, {
    x: -36.88, y: 0.66, z: 125.9,
  }), M.dadoTan);
  addPart(ctx, parent, "comp-sp-arcade-floor", G.box(2.6, 0.38, 11.0, {
    x: -35.65, y: 0.29, z: 124.0,
  }), M.compFloor);
  // 2F~5F 挑出主体 + 屋顶
  addPart(ctx, parent, "comp-nw-spur-upper", G.box(11.0, spH - flH, 11.2, {
    x: -40.0, y: flH + (spH - flH) / 2, z: 124.0, uvScale: 2.8, uvScaleV: 3.6,
  }), M.compPink);
  addPart(ctx, parent, "comp-nw-spur-roof", G.box(10.4, 0.18, 10.6, { x: -40.0, y: spH + 0.04, z: 124.0 }), M.roofFlat);

  // ★ 西翼北端敞开式楼梯口 #2（z ∈ [118.5, 122.3]，#32 备注“这里有楼梯” & #65 & #13 右下实拍！）
  addPart(ctx, parent, "comp-st2-back", G.box(0.35, flH, 3.8, { x: -41.8, y: flH / 2 + 0.24, z: 120.4 }), M.creamWall);
  addPart(ctx, parent, "comp-st2-nwall", G.box(5.2, flH, 0.28, { x: -39.2, y: flH / 2 + 0.24, z: 118.65 }), M.creamWall);
  addPart(ctx, parent, "comp-st2-floor", G.box(5.0, 0.38, 3.8, { x: -39.3, y: 0.29, z: 120.4 }), M.compFloor);
  returnStair("comp-st2",-36.32,120.53,1.61,-1,1.68);

  // 西北翼楼东立面 1F 骑楼台阶、方柱、2 扇深棕教室木门 + 2 扇防盗网大窗（#13 实拍！）
  for (let s = 0; s < 3; s++) {
    const sh = 0.11 * (3 - s);
    nwArcadeSteps.push(G.box(0.32, sh, 11.2, { x: -34.36 + s * 0.30, y: 0.14 + sh / 2, z: 124.0 }));
  }
  for (const pz of [118.85, 122.45, 126.0, 129.25]) {
    nwArcadeCols.push(G.box(0.46, flH - 0.15, 0.46, { x: -34.72, y: 0.48 + (flH - 0.15) / 2, z: pz }));
    nwArcadeCaps.push(G.box(0.58, 0.22, 0.58, { x: -34.72, y: 0.59, z: pz }));
    nwArcadeCaps.push(G.box(0.58, 0.22, 0.58, { x: -34.72, y: flH - 0.095, z: pz }));
  }
  addPart(ctx, parent, "comp-court-cols", mergeGeos(nwArcadeCols), M.compPink);
  addPart(ctx, parent, "comp-court-caps", mergeGeos(nwArcadeCaps), M.compPeach);
  addPart(ctx, parent, "comp-court-steps", mergeGeos(nwArcadeSteps), M.compStep);

  // 1F 中庭西墙 2 扇木门 + 2 扇防盗网大窗 + 盆栽灌木（#13, #32）
  addTextPlane(ctx, parent, "comp-sp-1f-door1", { x: -36.88, y: 0.48 + 1.28, z: 123.05, w: 1.04, h: 2.54, facing: "x+", mat: M.compDoorWood, offset: 0.02 });
  addTextPlane(ctx, parent, "comp-sp-1f-win1",  { x: -36.88, y: 0.48 + 1.76, z: 124.95, w: 2.35, h: 1.68, facing: "x+", mat: M.compWinBarred, offset: 0.02 });
  addTextPlane(ctx, parent, "comp-sp-1f-win2",  { x: -36.88, y: 0.48 + 1.76, z: 127.45, w: 2.15, h: 1.68, facing: "x+", mat: M.compWinBarred, offset: 0.02 });
  addTextPlane(ctx, parent, "comp-sp-1f-door2", { x: -36.88, y: 0.48 + 1.28, z: 128.95, w: 0.96, h: 2.54, facing: "x+", mat: M.compDoorWood, offset: 0.02 });
  planter(-34.04,122.43,.66,9681,true);
  planter(-34.04,126,.61,9682);
  planter(-34.04,128.97,.62,9683);
  for(const [i,x] of [-33,-28,-22.8,-17.6].entries()){
    ewPlanters.push(G.box(1.43,.46,.85,{x,y:.37,z:128.48}));
    ewBushes.push(organicFoliageGeo([.57,.54,.62,.69][i],{x,y:.83,z:128.48,scaleX:1.25,scaleY:.88,seed:9696+i,detail:2}));
  }
  addPart(ctx,parent,"comp-planters",mergeGeos(ewPlanters),M.whiteTile);
  addPart(ctx,parent,"comp-shrubs",mergeGeos(ewBushes),M.hedgeBox);
  addPart(ctx,parent,"comp-red-shrubs",mergeGeos(redBushes),redLeaf);
  const piers=[];
  for(let fl=1;fl<floors;fl++){
    const y=fl*flH+2.23;
    for(const x of [-30.6,-25.4,-20.2])ribbon(x,y,129,4.12,0);
    if(fl===5){
      for(const x of [-42.8,-37.62])ribbon(x,y,129,3.94,0);
      continue;
    }
    for(const z of [120.25,124,127.65])ribbon(-34.5,y,z,2.73,1);
    trims.push(G.box(.15,.09,11.2,{x:-34.46,y:fl*flH+.035,z:124}));
  }
  for(const x of [-33.2,-28,-22.8,-17.6])piers.push(G.box(.46,H-flH+.24,.25,{x,y:(H+flH+.24)/2,z:128.94}));
  for(const z of [118.68,122.18,125.86,129.12])piers.push(G.box(.22,spH-flH+.24,.36,{x:-34.46,y:(spH+flH+.24)/2,z}));
  addPart(ctx,parent,"comp-court-piers",mergeGeos(piers),M.compPink);
  addPart(ctx,parent,"comp-ribbon-windows",mergeGeos(ewWins),M.compWin);
  addPart(ctx,parent,"comp-sills-frames",mergeGeos(trims),metal);

  // 4 排红色浮雕标语（从 2F 到 5F：学风 / 教风 / 校风 / 校训）
  const sloganMats = [M.compSlogan2, M.compSlogan3, M.compSlogan4, M.compSlogan5];
  for (let i = 0; i < 4; i++) {
    const sy = (i + 1) * flH + 0.68;
    addTextPlane(ctx, parent, `comp-sp-slogan-${i + 2}f`, {
      x: -34.35, y: sy, z: 124.0, w: 10.4, h: 0.94, facing: "x+", mat: sloganMats[i], offset: 0.03,
    });
  }

  // E) 连接附中教学楼与综合楼西北翼的 2F / 3F 空中连廊天桥（#13 右上清晰可见！）
  const bridges = [], bridgeRails = [];
  for (const fl of [1, 2]) {
    const by = fl * flH + 0.18;
    bridges.push(G.box(2.1, 0.24, 2.35, { x: -35.6, y: by, z: 117.45 }));
    bridges.push(G.box(0.16, 0.56, 2.35, { x: -34.62, y: by + 0.28, z: 117.45 }));
    // 顶部金属栏杆
    bridgeRails.push(G.box(0.05, 0.05, 2.30, { x: -34.62, y: by + 1.02, z: 117.45 }));
    for (let bz = 116.5; bz <= 118.4; bz += 0.30) {
      bridgeRails.push(G.box(0.03, 0.52, 0.03, { x: -34.62, y: by + 0.78, z: bz }));
    }
  }
  addPart(ctx, parent, "comp-fz-bridges", mergeGeos(bridges), M.compPink);
  addPart(ctx, parent, "comp-fz-bridge-rails", mergeGeos(bridgeRails), M.steelSilver);

  // F) 综合楼南端与四号宿舍楼之间的后院金属栅栏（#46 备注：“正对地方有个铁栅栏，旁边紧挨综合楼”）
  const yardFence=[];
  for(const z of [172.59,173.95,175.31])yardFence.push(G.box(.085,2.35,.085,{x:-5.72,y:1.32,z}));
  for(let y=.28;y<2.5;y+=.14)yardFence.push(G.box(.016,.018,2.9,{x:-5.72,y,z:173.95}));
  for(let z=172.61;z<175.4;z+=.145)yardFence.push(G.box(.017,2.26,.017,{x:-5.72,y:1.35,z}));
  addPart(ctx,parent,"comp-back-fence",mergeGeos(yardFence),M.ironDark);
  addPart(ctx,parent,"comp-alley",G.box(11.8,.12,2.9,{x:-9.1,y:.06,z:173.95}),M.groundConcrete);
}

/* ==================== 5. 南侧宿舍 5 号楼（一楼齐平内嵌小卖部！）+ 路口拐角报刊亭 + 西墙表彰板报 + 大车棚车辆 + 4 号楼 ==================== */
function buildSouthDormsAndShed(ctx, parent, M) {
  // A) 南侧学生宿舍 5 号楼（x ∈ [13.5, 93.5], z ∈ [103.0, 115.0], 3 层 H = 11.2m）
  // 重要纠偏：校园小卖部就在 5 号楼东半段一楼底商（与二三楼外墙齐平，绝不向外凸出！）
  const d5x0 = 13.5, d5x1 = 93.5, d5w = d5x1 - d5x0, d5cx = (d5x0 + d5x1) / 2;
  const d5z0 = 103.0, d5z1 = 115.0, d5d = d5z1 - d5z0, d5cz = (d5z0 + d5z1) / 2;
  const d5H = 11.2;
  addPart(ctx, parent, "dorm5-body", G.box(d5w, d5H, d5d, {
    x: d5cx, y: d5H / 2, z: d5cz,
  }), M.whitePlaster);
  addPart(ctx, parent, "dorm5-roof", G.box(d5w - 0.5, 0.18, d5d - 0.5, { x: d5cx, y: d5H + 0.04, z: d5cz }), M.roofFlat);
  // 2F/3F 浅蓝水平装饰腰带（西半段及西山墙可见，东半段一楼上方为小卖部招牌！）
  addPart(ctx, parent, "dorm5-band-1-w", G.box(38.55, 0.44, d5d + 0.1, { x: 32.725, y: 3.65, z: d5cz }), M.skyBlueTrim);
  addPart(ctx, parent, "dorm5-band-2", G.box(d5w + 0.1, 0.34, d5d + 0.1, { x: d5cx, y: 7.35, z: d5cz }), M.skyBlueTrim);

  // 宿舍 2~3 层窗户 + 西半段 1 层窗户 + 空调外机（齐平立面，绝不冲突）
  const d5Wins = [], d5Acs = [];
  for (let fl = 0; fl < 3; fl++) {
    const fy = 1.85 + fl * 3.55;
    for (let i = 0; i < 16; i++) {
      const wx = d5x0 + 2.6 + i * 4.9;
      if (fl > 0 || wx < 51.5) {
        d5Wins.push(G.box(2.1, 1.55, 0.08, { x: wx, y: fy, z: d5z0 - 0.02 }));
        if (fl > 0 && i % 2 === 0) {
          d5Acs.push(G.box(0.72, 0.50, 0.30, { x: wx + 1.45, y: fy - 0.35, z: d5z0 - 0.16 }));
        }
      }
      d5Wins.push(G.box(2.1, 1.55, 0.08, { x: wx, y: fy, z: d5z1 + 0.02 }));
    }
  }
  addPart(ctx, parent, "dorm5-wins", mergeGeos(d5Wins), M.dormWin);
  addPart(ctx, parent, "dorm5-acs", mergeGeos(d5Acs), M.acBody);

  // B) 齐平内嵌于 5 号楼东半段一楼的「校园小卖部」（x ∈ [52.0, 93.4], z = 103.0，仅轻挑 0.65m 檐口，绝不凸出！）
  const shX0 = 52.0, shX1 = 93.4, shLen = shX1 - shX0, shCX = (shX0 + shX1) / 2;
  addPart(ctx, parent, "shop-1f-eave", G.box(shLen + 0.3, 0.18, 0.72, {
    x: shCX, y: 3.52, z: d5z0 - 0.32,
  }), M.groundCurb);
  // 紧贴 1F 檐口上缘的红底白字「这感觉够爽 · 可口可乐」招牌（分 3 段平贴外墙，其他 79.18,97.11 实拍！）
  const segLen = shLen / 3;
  for (let i = 0; i < 3; i++) {
    const sx = shX0 + (i + 0.5) * segLen;
    addPart(ctx, parent, `shop-fascia-box-${i}`, G.box(segLen - 0.04, 0.88, 0.10, {
      x: sx, y: 4.02, z: d5z0 - 0.06,
    }), M.shopFridge);
    addTextPlane(ctx, parent, `shop-fascia-art-${i}`, {
      x: sx, y: 4.02, z: d5z0 - 0.12, w: segLen - 0.10, h: 0.82, facing: "z-", mat: M.shopFascia, offset: 0.01,
    });
  }
  // 9 间底商门面：银白卷帘门与亮黄「美汁源」海报交替平嵌在 5 号楼一楼墙面 + 门口红色冷柜 + 西端 4 具灭火器
  const bays=9,bayW=(shLen-.8)/bays;
  const uprights=[],lamps=[],fire=[];
  for(let i=0;i<=bays;i++){
    const x=shX0+.4+i*bayW;
    uprights.push(G.box(.24,3.27,.23,{x,y:1.795,z:d5z0-.09}));
    if(i<bays)lamps.push(G.box(1.23,.075,.15,{x:x+bayW*.5,y:3.402,z:d5z0-.44}));
  }
  for(let i=0;i<4;i++){
    const x=shX0+.68+i*.215,z=d5z0-.26;
    fire.push(G.cylinder(.098,.098,.55,{x,y:.16,z}),G.box(.14,.08,.055,{x,y:.745,z}));
  }
  addPart(ctx,parent,"shop-piers",mergeGeos(uprights),material(ctx,"sou-shop-yellow",{color:"#deb250"}));
  addPart(ctx,parent,"shop-lights",mergeGeos(lamps),M.whitePlaster);
  addPart(ctx,parent,"shop-fire",mergeGeos(fire),M.fireRed);
  for (let i = 0; i < bays; i++) {
    const bx = shX0 + 0.4 + (i + 0.5) * bayW;
    const isPoster = (i === 2 || i === 3 || i === 5 || i === 6);
    addTextPlane(ctx, parent, `shop-bay-${i}`, {
      x: bx, y: 1.72, z: d5z0 - 0.02, w: bayW - 0.36, h: 2.95, facing: "z-",
      mat: isPoster ? M.shopPoster : M.shopShutter, offset: 0.01,
    });
  }
  addPart(ctx, parent, "shop-fridge", G.box(0.84, 1.92, 0.65, {
    x: shX0 + 0.4 + 2.68 * bayW, y: 1.12, z: d5z0 - 0.36,
  }), M.shopFridge);

  // C) 5 号楼西北路口拐角「中国邮政 报刊亭」（纠偏至精确路口拐角 x∈[10.6, 13.4], z∈[103.0, 105.6]，用户图 1 & 图 5 实拍！）
  const kx = 12.0, kz = 104.3;
  // 亭体 + 两级阶梯挑檐平屋顶 + 不锈钢包角框
  addPart(ctx, parent, "post-kiosk-body", G.box(2.75, 2.58, 2.55, { x: kx, y: 0.16 + 1.29, z: kz }), M.postRoof);
  addPart(ctx, parent, "post-kiosk-roof1", G.box(3.25, 0.14, 3.05, { x: kx, y: 2.80, z: kz }), M.groundCurb);
  addPart(ctx, parent, "post-kiosk-roof2", G.box(2.85, 0.16, 2.65, { x: kx, y: 2.95, z: kz }), M.postRoof);
  addTextPlane(ctx, parent, "post-kiosk-north", {
    x: kx, y: 1.45, z: kz - 1.29, w: 2.72, h: 2.52, facing: "z-", mat: M.postKioskSide, offset: 0.01,
  });
  addTextPlane(ctx, parent, "post-kiosk-west", {
    x: kx - 1.39, y: 1.45, z: kz, w: 2.52, h: 2.52, facing: "x-", mat: M.postKiosk, offset: 0.01,
  });
  addPart(ctx,parent,"post-corners",mergeGeos([10.61,13.39].flatMap(x=>[103,105.6].map(z=>G.box(.082,2.6,.082,{x,y:1.45,z})))),M.steelSilver);

  // D) 紧挨报刊亭往南挂在 5 号楼西山墙上的两块宽幅绿色表彰板报（用户图 1 实测 279 / 674+882！x = 13.5, z ∈ [106.2, 114.6]）
  addPart(ctx, parent, "dorm5-west-plinth", G.box(0.85, 0.36, 9.2, { x: 13.12, y: 0.34, z: 110.4 }), M.groundCurb);
  addPart(ctx, parent, "dorm5-honor-awning", G.box(0.55, 0.14, 8.6, { x: 13.22, y: 3.12, z: 110.4 }), M.skyBlueTrim);
  addTextPlane(ctx, parent, "dorm5-honor-boards", {
    x: 13.46, y: 1.98, z: 110.4, w: 8.2, h: 1.98, facing: "x-", mat: M.honorRoll, offset: 0.02,
  });

  // E) 5 号楼西侧大门院墙（z∈[115.0, 121.6]）+ 蓝顶门卫心理健康宣传屋（z∈[121.6, 126.6]）（用户图 3 & 宿舍 TWpCWkxjaGp... 实拍！）
  addPart(ctx, parent, "dorm5-gate-wall", G.box(0.42, 2.45, 2.4, { x: 13.5, y: 1.38, z: 116.2 }), M.whitePlaster);
  addPart(ctx, parent, "dorm5-gate-pier", G.box(0.52, 2.75, 0.56, { x: 13.5, y: 1.52, z: 117.55 }), M.whitePlaster);
  const gateBars=[];
  for(const side of [-1,1]){
    const mid=119.6+side*.9;
    for(const off of [-.87,.87])gateBars.push(G.box(.065,1.86,.065,{x:13.5,y:1.15,z:mid+off}));
    for(const y of [.27,.63,1.73])gateBars.push(G.box(.066,.066,1.8,{x:13.5,y,z:mid}));
    for(let k=-4;k<=4;k++){
      const z=mid+k*.19,h=1.94-.12*side*k/4;
      gateBars.push(G.box(.027,h,.027,{x:13.5,y:.24+h/2,z}));
    }
    gateBars.push(G.box(.06,.065,1.82,{x:13.5,y:2.12,z:mid,rotX:side*.15}));
    for(let k=-1;k<=1;k++)for(const dir of [-1,1])for(const v of [-1,1])
      gateBars.push(G.box(.03,.61,.03,{x:13.455,y:1.18+v*.27,z:mid+.55*k+dir*.139,rotX:-dir*v*.477}));
  }
  addPart(ctx,parent,"dorm5-gate-steel",mergeGeos(gateBars),material(ctx,"sou-iron-gate",{color:"#694c40",roughness:.85}));

  // 门卫/心理健康宣传小屋（x ∈ [13.5, 19.2], z ∈ [121.6, 126.6]，浅蓝斜屋顶，西墙挂「抗击疫情·中学生如何维护心理健康」！）
  addPart(ctx, parent, "dorm5-guard-room", G.box(5.7, 2.85, 5.0, { x: 16.35, y: 1.58, z: 124.1 }), M.whitePlaster);
  addPart(ctx, parent, "dorm5-guard-roof", G.box(6.2, 0.16, 5.4, { x: 16.35, y: 3.08, z: 124.1, rotZ: -0.10 }), M.skyBlueTrim);
  addTextPlane(ctx, parent, "dorm5-guard-board", {
    x: 13.48, y: 1.72, z: 124.1, w: 3.9, h: 1.72, facing: "x-", mat: M.guardPsy, offset: 0.02,
  });

  // F) 大车棚（规划图未标出！x ∈ [15.4, 36.4], z ∈ [127.4, 138.0]）+ 棚内电动车/自行车/8辆双轮手推板车 + 门前「社会主义核心价值观」宣传牌
  const cX0 = 15.4, cX1 = 36.4, cZ0 = 127.4, cZ1 = 138.0;
  const cW = cX1 - cX0, cD = cZ1 - cZ0, cCX = (cX0 + cX1) / 2, cCZ = (cZ0 + cZ1) / 2;
  addPart(ctx, parent, "big-shed-floor", G.box(cW + 1.0, 0.16, cD + 1.0, { x: cCX, y: 0.08, z: cCZ }), M.groundConcrete);
  addPart(ctx, parent, "big-shed-roof-n", G.box(cW + 0.6, 0.10, cD * 0.54, { x: cCX, y: 3.18, z: cCZ - cD * 0.25, rotX: -0.14 }), M.shedRoof);
  addPart(ctx, parent, "big-shed-roof-s", G.box(cW + 0.6, 0.10, cD * 0.54, { x: cCX, y: 3.18, z: cCZ + cD * 0.25, rotX: 0.14 }), M.shedRoof);
  const shPosts = [];
  for (let px = cX0 + 0.5; px <= cX1 - 0.3; px += 4.0) {
    for(const pz of [cZ0+.4,cCZ,cZ1-.4]){
      const h=pz===cCZ?3.31:2.61;
      shPosts.push(G.cylinder(.055,.055,h,{x:px,y:.16,z:pz,radialSegments:8}));
    }
    shPosts.push(G.box(.08,.08,cD,{x:px,y:2.74,z:cCZ}));
    for(const side of [-1,1]){
      shPosts.push(G.box(.1,.105,cD*.535,{x:px,y:3.084,z:cCZ+side*cD*.25,rotX:side*.14}));
      for(let k=0;k<5;k++){
        const h=.66-k*.122;
        shPosts.push(G.box(.052,h,.052,{x:px,y:2.76+h/2,z:cCZ+side*(.3+k*.86)}));
      }
    }
  }
  addPart(ctx, parent, "big-shed-posts", mergeGeos(shPosts), M.steelSilver);

  // 车棚内的真实停放车辆（宿舍 TWpCWUxjaGpsbGVUREEh 实拍：前排电动车与自行车 + 后排成排 8 辆双轮木板手推车！）
  const VM = makeVehicleMaterials(ctx, "shedveh");
  buildScooterBatch(ctx, parent, "big-shed-scooters", [
    { x: 18.2, z: 130.5, y: 0.16, rotY: 0.25, color: "white", box: false },
    { x: 20.5, z: 129.6, y: 0.16, rotY: -0.15, color: "blue", box: true },
    { x: 22.8, z: 129.8, y: 0.16, rotY: 0.10, color: "grey", box: false },
    { x: 25.0, z: 129.6, y: 0.16, rotY: -0.20, color: "red", box: true },
  ], VM);
  buildBicycleBatch(ctx, parent, "big-shed-bikes", [
    { x: 27.6, z: 129.5, y: 0.16, rotY: 0.05 },
    { x: 28.8, z: 129.6, y: 0.16, rotY: -0.08 },
    { x: 30.0, z: 129.5, y: 0.16, rotY: 0.12 },
    { x: 31.2, z: 129.6, y: 0.16, rotY: -0.04 },
    { x: 32.4, z: 129.5, y: 0.16, rotY: 0.06 },
  ], VM);
  const carts = [];
  for (let i = 0; i < 8; i++) {
    carts.push({ x: 18.2 + i * 2.1, z: 135.4, y: 0.16, rotY: Math.PI + (i % 3 - 1) * 0.06 });
  }
  buildPushcartBatch(ctx, parent, "big-shed-pushcarts", carts, VM);

  // 车棚南侧紧邻的老红砖房（用户图 3 右边缘实拍可见！）
  addPart(ctx, parent, "big-shed-south-brickhouse", G.box(14.5, 3.6, 5.4, {
    x: 22.8, y: 1.8, z: 141.6, uvScale: 5.0, uvScaleV: 1.5,
  }), M.redBrickWall);
  addPart(ctx, parent, "big-shed-south-roof", G.box(15.0, 0.22, 5.8, { x: 22.8, y: 3.68, z: 141.6 }), M.roofFlat);

  // 车棚西端正对校道的「社会主义核心价值观」12 格长宣传牌 + 不锈钢垃圾桶（用户图 3 实拍！）
  addPart(ctx, parent, "values-board-frame", G.box(0.16, 1.85, 9.6, { x: 13.6, y: 2.02, z: 132.6 }), M.whitePlaster);
  addTextPlane(ctx, parent, "values-board-face", {
    x: 13.50, y: 2.02, z: 132.6, w: 9.4, h: 1.72, facing: "x-", mat: M.valuesBoard, offset: 0.01,
  });
  for (const lz of [128.6, 131.2, 134.0, 136.6]) {
    addPart(ctx, parent, `values-leg-${lz}`, G.cylinder(0.04, 0.04, 1.15, { x: 13.6, y: 0.16, z: lz, radialSegments: 8 }), M.steelSilver);
  }
  addPart(ctx, parent, "values-trashbin", G.box(0.36, 0.72, 0.54, { x: 12.6, y: 0.56, z: 138.2 }), M.steelSilver);

  // G) 附中学生宿舍 4 号楼 / 南苑宿舍（x ∈ [-21.0, 29.0], z ∈ [175.4, 187.8], 4 层 H = 14.2m，#47 / #52 / #79 实拍 1:1 还原！）
  const d4x0 = -21.0, d4x1 = 29.0, d4w = d4x1 - d4x0, d4cx = (d4x0 + d4x1) / 2;
  const d4z0 = 175.4, d4z1 = 187.8, d4d = d4z1 - d4z0, d4cz = (d4z0 + d4z1) / 2;
  const d4flH = 3.48, d4H = 14.2;
  // 正门内凹门洞（x ∈ [4.8, 9.4], 正对校道东半侧，#47 & #52 实拍！）+ 西侧双蓝竖框楼梯间（x ∈ [0.2, 4.4], 中心 sx = 2.3！）
  const gateX0 = 4.8, gateX1 = 9.4, gateW = gateX1 - gateX0, gateCX = (gateX0 + gateX1) / 2, gateH = 3.65;
  const shaftCX = 2.3, shaftW = 4.2;

  // 1F 主体拆分为西段/东段 + 门厅后段，留出 2.8m 深内凹正门门厅（绝不是糊在实心墙上的灰块！）
  addPart(ctx, parent, "dorm4-1f-west", G.box(gateX0 - d4x0, gateH, d4d, {
    x: (d4x0 + gateX0) / 2, y: gateH / 2, z: d4cz,
  }), M.whitePlaster);
  addPart(ctx, parent, "dorm4-1f-east", G.box(d4x1 - gateX1, gateH, d4d, {
    x: (gateX1 + d4x1) / 2, y: gateH / 2, z: d4cz,
  }), M.whitePlaster);
  addPart(ctx, parent, "dorm4-1f-gateback", G.box(gateW + 0.2, gateH, d4d - 2.8, {
    x: gateCX, y: gateH / 2, z: d4z0 + 2.8 + (d4d - 2.8) / 2,
  }), M.lobbyShadow);
  addPart(ctx, parent, "dorm4-gate-floor", G.box(gateW + 0.1, 0.14, 3.0, {
    x: gateCX, y: 0.07, z: d4z0 + 1.4,
  }), M.compStep);

  // 2F~4F 整层贯通主体 + 屋顶 + 楼梯间屋顶机房（正对楼梯间中心 shaftCX = 2.3）
  addPart(ctx, parent, "dorm4-upper", G.box(d4w, d4H - gateH, d4d, {
    x: d4cx, y: gateH + (d4H - gateH) / 2, z: d4cz,
  }), M.whitePlaster);
  addPart(ctx, parent, "dorm4-roof", G.box(d4w - 0.5, 0.18, d4d - 0.5, { x: d4cx, y: d4H + 0.04, z: d4cz }), M.roofFlat);
  addPart(ctx, parent, "dorm4-penthouse", G.box(4.6, 2.7, 5.0, { x: shaftCX, y: d4H + 1.35, z: d4z0 + 2.8 }), M.whitePlaster);

  // 浅蓝水平层间线条 + 楼梯间左右双竖蓝边框（白底蓝框，还原 #47 & #52 实拍！）
  const d4Bands = [
    G.box(0.36, d4H + 0.06, 0.12, { x: shaftCX - shaftW / 2 + 0.18, y: d4H / 2, z: d4z0 - 0.03 }),
    G.box(0.36, d4H + 0.06, 0.12, { x: shaftCX + shaftW / 2 - 0.18, y: d4H / 2, z: d4z0 - 0.03 }),
  ];
  for (let fl = 1; fl <= 4; fl++) {
    d4Bands.push(G.box(d4w + 0.08, 0.22, d4d + 0.08, { x: d4cx, y: fl * d4flH + 0.10, z: d4cz }));
  }
  addPart(ctx, parent, "dorm4-bands", mergeGeos(d4Bands), M.skyBlueTrim);

  // 楼梯间各层横窗 + 「附中学生宿舍 / 4号楼」标志 + 1F 蓝白宿舍管理公告栏（#47, #52）
  const d4Wins = [], d4Acs = [], d4Vents = [];
  // 3F & 4F 楼梯间横窗
  d4Wins.push(G.box(2.15, 1.05, 0.08, { x: shaftCX, y: 3 * d4flH + 1.65, z: d4z0 - 0.04 }));
  d4Wins.push(G.box(2.15, 1.05, 0.08, { x: shaftCX, y: 2 * d4flH + 1.65, z: d4z0 - 0.04 }));
  // 2F 楼梯间防盗网窗 + 上方「附中学生宿舍 4号楼」大字
  addTextPlane(ctx, parent, "dorm4-shaft-2f-win", {
    x: shaftCX, y: d4flH + 1.15, z: d4z0 - 0.04, w: 2.25, h: 1.25, facing: "z-", mat: M.compWinBarred, offset: 0.02,
  });
  addTextPlane(ctx, parent, "dorm4-sign", {
    x: shaftCX, y: d4flH + 2.65, z: d4z0 - 0.05, w: 3.35, h: 1.42, facing: "z-", mat: M.dorm4Sign, offset: 0.02,
  });
  // 1F 楼梯间蓝白公告栏 + 下方两扇小铁窗 + 门口小花坛盆栽台（#47）
  addTextPlane(ctx, parent, "dorm4-notice-boards", {
    x: shaftCX, y: 2.22, z: d4z0 - 0.04, w: 3.10, h: 1.22, facing: "z-", mat: M.dorm4Notice, offset: 0.02,
  });
  addTextPlane(ctx, parent, "dorm4-shaft-1f-w1", {
    x: shaftCX - 0.85, y: 0.92, z: d4z0 - 0.04, w: 1.05, h: 0.86, facing: "z-", mat: M.compWinBarred, offset: 0.02,
  });
  addTextPlane(ctx, parent, "dorm4-shaft-1f-w2", {
    x: shaftCX + 0.95, y: 0.92, z: d4z0 - 0.04, w: 0.82, h: 0.86, facing: "z-", mat: M.compWinBarred, offset: 0.02,
  });
  addPart(ctx, parent, "dorm4-terrace", G.box(6.4, 0.20, 2.2, { x: 1.1, y: 0.14, z: d4z0 - 1.1 }), M.compStep);
  addPart(ctx, parent, "dorm4-terrace-bush", organicFoliageGeo(0.42, { x: 0.2, y: 0.56, z: d4z0 - 0.8, scaleY: 0.82, seed: 9695, detail: 1 }), M.hedgeBox);

  // ★ 学生宿舍四号楼 1:1 真实四扇铁艺+银灰钢板大门（x ∈ [4.8, 9.4], y ∈ [0.12, 3.65]，#47 & #52 实拍！）
  const d4GateDark = [
    // 外钢框 + 顶部亮窗横梁 + 门扇分格竖框 + 中腰横杠
    G.box(gateW, 0.10, 0.10, { x: gateCX, y: 3.60, z: d4z0 + 0.12 }),
    G.box(gateW, 0.09, 0.10, { x: gateCX, y: 2.76, z: d4z0 + 0.12 }),
    G.box(gateW, 0.07, 0.08, { x: gateCX, y: 1.50, z: d4z0 + 0.12 }),
    G.box(gateW, 0.08, 0.08, { x: gateCX, y: 0.16, z: d4z0 + 0.12 }),
    G.box(0.10, gateH, 0.10, { x: gateX0 + 0.05, y: gateH / 2, z: d4z0 + 0.12 }),
    G.box(0.10, gateH, 0.10, { x: gateX1 - 0.05, y: gateH / 2, z: d4z0 + 0.12 }),
    G.box(0.08, 2.66, 0.09, { x: gateX0 + 1.05, y: 1.46, z: d4z0 + 0.12 }),
    G.box(0.08, 2.66, 0.09, { x: gateX1 - 1.05, y: 1.46, z: d4z0 + 0.12 }),
    G.box(0.07, 2.66, 0.09, { x: gateCX, y: 1.46, z: d4z0 + 0.12 }),
  ];
  // 顶部亮窗铁栅栏 + 两侧固定侧窗全高竖条 + 中间双开门上半部竖条
  for (let gx = gateX0 + 0.22; gx <= gateX1 - 0.18; gx += 0.19) {
    d4GateDark.push(G.box(0.028, 0.80, 0.028, { x: gx, y: 3.18, z: d4z0 + 0.12 }));
    const inCenterLeaves = gx > gateX0 + 1.08 && gx < gateX1 - 1.08;
    if (inCenterLeaves) {
      d4GateDark.push(G.box(0.028, 1.24, 0.028, { x: gx, y: 2.13, z: d4z0 + 0.12 }));
    } else {
      d4GateDark.push(G.box(0.028, 2.58, 0.028, { x: gx, y: 1.46, z: d4z0 + 0.12 }));
    }
  }
  addPart(ctx, parent, "dorm4-gate-frame", mergeGeos(d4GateDark), M.steelSilver);
  // 中间双扇铁门下半截实心浅灰银钢板（#47 & #52 最核心特征！）
  addPart(ctx, parent, "dorm4-gate-leaf-l", G.box(1.18, 1.28, 0.04, {
    x: gateCX - 0.63, y: 0.84, z: d4z0 + 0.12,
  }), M.gateSheet);
  addPart(ctx, parent, "dorm4-gate-leaf-r", G.box(1.18, 1.28, 0.04, {
    x: gateCX + 0.63, y: 0.84, z: d4z0 + 0.12,
  }), M.gateSheet);
  // 门框西侧蓝底白字「闲人止步」牌 + 东侧白色钟形石墩（#47 实拍！）
  addTextPlane(ctx, parent, "dorm4-stop-sign", {
    x: 4.52, y: 1.88, z: d4z0 - 0.05, w: 0.56, h: 0.76, facing: "z-", mat: M.dorm4Stop, offset: 0.02,
  });
  addPart(ctx, parent, "dorm4-bollard", G.cylinder(0.24, 0.34, 0.62, {
    x: 9.85, y: 0.08, z: d4z0 - 1.35, radialSegments: 12,
  }), M.whitePlaster);

  // 宿舍左右两翼 + 大门上方 2F~4F 卧室窗、防盗网、排风小窗与成排空调外机（#47, #52）
  const dormBaysX = [-17.8, -13.0, -8.2, -3.2, 7.1, 12.2, 17.0, 21.8, 26.2];
  for (let fl = 0; fl < 4; fl++) {
    const fy = fl * d4flH + 1.88;
    for (const wx of dormBaysX) {
      if (fl === 0 && wx === 7.1) continue; // 1F 大门洞留空
      if (fl <= 1) {
        addTextPlane(ctx, parent, `dorm4-bwin-${fl}-${wx}`, {
          x: wx, y: fy, z: d4z0 - 0.03, w: 2.15, h: 1.52, facing: "z-", mat: M.compWinBarred, offset: 0.01,
        });
      } else {
        d4Wins.push(G.box(2.15, 1.52, 0.08, { x: wx, y: fy, z: d4z0 - 0.03 }));
      }
      // 旁边小排风方窗 + 窗下空调外机（#47 清晰特征！）
      d4Vents.push(G.box(0.58, 0.58, 0.08, { x: wx - 1.55, y: fy + 0.32, z: d4z0 - 0.03 }));
      if (fl >= 1 || wx < 0) {
        d4Acs.push(G.box(0.72, 0.50, 0.32, { x: wx - 0.65, y: fy - 1.02, z: d4z0 - 0.18 }));
        d4Vents.push(G.cylinder(.172,.172,.035,{x:wx-.73,y:fy-1.02,z:d4z0-.365,rotX:Math.PI/2,radialSegments:14}));
      }
    }
  }
  addPart(ctx, parent, "dorm4-wins", mergeGeos(d4Wins), M.dormWin);
  addPart(ctx, parent, "dorm4-vents", mergeGeos(d4Vents), M.ironDark);
  addPart(ctx, parent, "dorm4-acs", mergeGeos(d4Acs), M.acBody);
  const pipes=[],pots=[],plants=[];
  for(const x of [gateX0-.3,shaftCX-2.08,shaftCX+2.04,gateX1+4.19]){
    pipes.push(G.cylinder(.057,.057,d4H,{x,y:.12,z:d4z0-.17}));
  }
  for(const y of [3.18,3.28,6.97])pipes.push(G.box(d4w,.04,.04,{x:d4cx,y,z:d4z0-.21}));
  addPart(ctx,parent,"dorm4-service-pipes",mergeGeos(pipes),M.compStepDark);
  for(const [i,[x,z,r]] of [[-2.37,173.86,.26],[-3.16,173.54,.17],[1.49,174.85,.24],[1.95,174.71,.18],[10.72,174.66,.31]].entries()){
    pots.push(G.cylinder(r,.71*r,r*1.57,{x,y:.085,z}));
    plants.push(organicFoliageGeo(r*1.49,{x,y:.11+2.66*r,z,scaleY:i===1?1.62:1.18,seed:9851+i,detail:2}));
  }
  addPart(ctx,parent,"dorm4-pots",mergeGeos(pots),M.woodFrame);
  addPart(ctx,parent,"dorm4-potted-plants",mergeGeos(plants),M.hedgeBox);

  // H) 5 号楼南侧背景建筑（替代旧 south-unmarked-east，保持晴天自然背景完整）
  addPart(ctx, parent, "south-bg-east", G.box(44.0, 18.0, 12.0, {
    x: 61.5, y: 9.0, z: 136.5, uvScale: 8.0, uvScaleV: 4.5,
  }), M.oldPlaster);
  addPart(ctx, parent, "south-bg-east-roof", G.box(43.2, 0.18, 11.2, { x: 61.5, y: 18.04, z: 136.5 }), M.roofFlat);
}

/* ==================== 6. 南侧林荫大道、东坡井周边与综合楼前独一无二高大阔叶乔木 ==================== */
function buildSouthFlora(ctx, parent, M) {
  const southTrees = [
    // 1) 南侧人行道规整单排行道树（附中教学楼段紧贴路缘 z=99.45 且避让穿堂门口，彻底杜绝树冠穿进楼顶！）
    { x: -93.0, z: 100.3, baseY: 0.16, h: 10.6, crownR: 3.3, seed: 9701 },
    { x: -81.0, z: 100.3, baseY: 0.16, h: 11.0, crownR: 3.4, seed: 9702 },
    { x: -69.0, z: 100.3, baseY: 0.16, h: 10.8, crownR: 3.4, seed: 9703 },
    { x: -57.0, z: 100.1, baseY: 0.16, h: 11.0, crownR: 3.3, seed: 9704 },
    { x: -45.0, z: 99.45, baseY: 0.16, h: 9.6,  crownR: 2.6, seed: 9705 },
    { x: -34.0, z: 99.45, baseY: 0.16, h: 9.8,  crownR: 2.6, seed: 9706 },
    { x: -23.5, z: 99.45, baseY: 0.16, h: 9.6,  crownR: 2.5, seed: 9707 },
    { x:-8.66,z:101.49,baseY:.25,h:11.85,crownR:2.91,leanX:-.84,leanZ:-2.58,airy:true,seed:9708 },
    // 2) 北侧人行道规整单排行道树（游乐场南沿 4 株 + 东坡井步道北沿 3 株，彻底让开东坡井与球场视线！）
    { x: -85.0, z: 90.4,  baseY: 0.16, h: 10.4, crownR: 3.2, seed: 9719 },
    { x: -75.0, z: 90.4,  baseY: 0.16, h: 10.8, crownR: 3.3, seed: 9720 },
    { x: -65.0, z: 90.4,  baseY: 0.16, h: 10.5, crownR: 3.2, seed: 9721 },
    { x: -55.0, z: 90.4,  baseY: 0.16, h: 10.6, crownR: 3.2, seed: 9722 },
    { x: -36.5, z: 86.5,  baseY: 0.16, h: 11.0, crownR: 3.4, seed: 9709 },
    { x: -15.5, z: 86.5,  baseY: 0.16, h: 11.2, crownR: 3.4, seed: 9710 },
    { x: -5.5,  z: 86.5,  baseY: 0.16, h: 10.8, crownR: 3.3, seed: 9711 },
    { x: 11.5,  z: 88.8,  baseY: 0.16, h: 11.2, crownR: 3.5, seed: 9723 },
    // 校道西侧的入口树与东侧车棚外树列之间留出圆厅正面视线。
    {x:-1.96,z:119.57,baseY:.14,h:11.68,crownR:3.9,leanX:.69,leanZ:.34,seed:9712},
    {x:10.94,z:121.86,baseY:.16,h:9.83,crownR:3.36,leanX:-.86,leanZ:-.47,seed:9713},
    {x:11.52,z:128.55,baseY:.16,h:11.72,crownR:4.21,leanX:-1.14,leanZ:.75,seed:9714},
    {x:11.16,z:137.82,baseY:.16,h:10.68,crownR:4.05,leanX:-.61,leanZ:-.54,seed:9715},
    {x:11.85,z:146.32,baseY:.08,h:12.28,crownR:4.52,leanX:-.96,leanZ:-.48,seed:9718},
    {x:11.28,z:154.56,baseY:.08,h:11.34,crownR:4.28,leanX:-1.4,leanZ:.56,seed:9716},
    {x:11.97,z:162.49,baseY:.08,h:12.87,crownR:4.62,leanX:-.28,leanZ:.18,seed:9730},
    {x:10.84,z:169.45,baseY:.08,h:10.82,crownR:3.64,leanX:-.74,leanZ:.42,seed:9717},
    {x:15.93,z:170.84,baseY:.08,h:15.57,crownR:3.35,leanX:.87,leanZ:.39,airy:true,seed:9731},
  ];
  const pits=[],edges=[];
  for(const {x,z,baseY,seed} of southTrees){
    if(seed===9708||x< -92.8)continue;
    const w=seed<9712?1.11:1.38;
    pits.push(G.box(w,.08,w,{x,y:baseY-.018,z}));
    for(const side of [-1,1]){
      edges.push(G.box(.09,.105,w+.18,{x:x+side*(w/2+.045),y:baseY-.01,z}));
      edges.push(G.box(w,.105,.09,{x,y:baseY-.01,z:z+side*(w/2+.045)}));
    }
  }
  addPart(ctx,parent,"sou-tree-beds",mergeGeos(pits),M.groundGrass);
  addPart(ctx,parent,"sou-tree-borders",mergeGeos(edges),M.groundCurb);
  buildBroadleafBatch(ctx, parent, "sou-broadleaf", southTrees, M);
}
