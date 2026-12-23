// tools/scene/regions/west-canteen.mjs
// 饭堂区域（学生食堂三层主楼、露天长条洗手池、水泥大院与红地坪球场、橘黄墙青瓦配房、
// 白色老礼堂主厅与北厅、临湖蓝白瓷砖绿藤长廊、双联蓝砖苏铁花坛、西门「合浦县东坡亭景区」
// 传统琉璃瓦牌坊、西岸白瓷砖配电房与变压器院、西岸临湖栏杆步道与绿化）1:1 实拍重构模块
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { G, material, addPart, group, flipUV } from "../lib/glb.mjs";
import {
  makeRng, mergeGeos, organicFoliageGeo, buildBroadleafBatch,
  makeLeafCardCluster, getFloraCardMats,
} from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CAN = (n) => path.resolve(HERE, "../assets/canteen", n);
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const LAK = (n) => path.resolve(HERE, "../assets/lake", n);

export const REGION = {
  id: "west-canteen",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [
    "canteen",
    "canteen-wing",
    "hall",
    "staff-activity",
    "dining-wash",
    "dining-pergola",
    "dining-court",
    "dining-landscape",
    "dining-west-gate",
    "canteen-link",
  ],
  legacyEdits: [],
  legacyClips: [
    // 只裁剪 west-pond 沿湖路的饭堂南半段（保留 z < 34 的西北岸路段）
    { node: "west-pond", box: [-268.0, -187.0, 34.0, 132.0, -1.5, 2.0] },
    // 裁剪饭堂区旧地形与旧杂物（保留 x < -266 的校外西街与 z > 142 的南街）
    { node: "terrain", box: [-267.0, -192.5, 34.5, 142.0, -1.5, 2.0] },
    { node: "planting", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 32.0] },
    { node: "landscape-details", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 8.0] },
    { node: "ground-audit-details", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 6.0] },
    { node: "ground-audit-roadside", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 6.0] },
    { node: "tree-pits", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 6.0] },
    { node: "natural-root-beds", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 6.0] },
    { node: "raised-curbs", box: [-267.0, -188.0, 34.5, 142.0, -1.5, 6.0] },
    { node: "campus-edge-transition", box: [-267.0, -193.0, 34.5, 142.0, -1.5, 2.0] },
    { node: "campus-edge-greenery", box: [-267.0, -193.0, 34.5, 142.0, -1.5, 28.0] },
  ],
};

// ---------------- 几何辅助工具 ----------------

function worldBox(w, h, d, tileU = 1, tileV = 1) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute("uv");
  const norm = geo.getAttribute("normal");
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i);
    const v = uv.getY(i);
    if (nx > 0.5) uv.setXY(i, (u * d) / tileU, (v * h) / tileV);
    else if (ny > 0.5) uv.setXY(i, (u * w) / tileU, (v * d) / tileV);
    else uv.setXY(i, (u * w) / tileU, (v * h) / tileV);
  }
  return flipUV(geo);
}

function tx(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")),
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(m);
  return geo;
}

function makeSignBox(w, h, d) {
  return flipUV(new THREE.BoxGeometry(w, h, d), { v: true });
}

function flatPoly(pts, yBot, yTop, uvScale = 6) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: yTop - yBot, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBot, 0);
  const pos = geo.getAttribute("pos") || geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (Math.abs(norm.getY(i)) > 0.5) uv.setXY(i, px / uvScale, pz / uvScale);
    else uv.setXY(i, (px + pz) / uvScale, py / 2.0);
  }
  return flipUV(geo);
}

function wallAlong(pts, thickness, yBot, yTop, tileU = 2.0, tileV = 1.0) {
  const geos = [];
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) continue;
    const ang = Math.atan2(-(z2 - z1), x2 - x1);
    geos.push(tx(worldBox(len + thickness * 0.35, h, thickness, tileU, tileV), (x1 + x2) * 0.5, cy, (z1 + z2) * 0.5, 0, ang, 0));
  }
  return geos;
}

// 精准三角形人字山墙填充（沿 X 跨度或 Z 跨度）
function gablePrism(spanW, riseH, lengthL, alongX = true) {
  const shape = new THREE.Shape();
  shape.moveTo(-spanW * 0.5, 0);
  shape.lineTo(spanW * 0.5, 0);
  shape.lineTo(0, riseH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lengthL, bevelEnabled: false });
  geo.translate(0, 0, -lengthL * 0.5);
  if (alongX) {
    // 沿 X 轴挤出，人字面向东/西，跨度沿 Z
    geo.rotateY(Math.PI / 2);
  }
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + pos.getZ(i)) / 4.0, pos.getY(i) / 4.0);
  }
  return flipUV(geo);
}

// 双坡屋顶板（屋脊沿 X 轴，两坡朝北/南）
function pitchedRoofPair(lengthX, spanZ, riseH, eaveOverX = 0.45, eaveOverZ = 0.55, thick = 0.16) {
  const halfZ = spanZ * 0.5 + eaveOverZ;
  const slopeLen = Math.hypot(halfZ, riseH + (eaveOverZ / (spanZ * 0.5)) * riseH);
  const slopeAng = Math.atan2(riseH, spanZ * 0.5);
  const fullX = lengthX + eaveOverX * 2;
  const geos = [];
  for (const side of [-1, 1]) {
    const g = worldBox(fullX, thick, slopeLen, 2.2, 2.2);
    const cz = side * (halfZ * 0.5);
    const cy = riseH - (halfZ * 0.5) * Math.tan(slopeAng) + thick * 0.5;
    geos.push(tx(g, 0, cy, cz, side * slopeAng, 0, 0));
  }
  // 屋脊压瓦条
  geos.push(tx(worldBox(fullX + 0.08, 0.24, 0.34, 2.0, 0.5), 0, riseH + 0.10, 0));
  return geos;
}

function blob(rx, ry, rz, rng, x, y, z) {
  const g = organicFoliageGeo(1, rng);
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return g;
}

export function build(doc, ctx, root) {
  const rng = makeRng(20261214);
  const GROUND_Y = 0.08;

  // =========================================================================
  // 材质库（阳光肉眼校准 + 复用全校 PBR 水泥路与红砖贴图）
  // =========================================================================
  const M = {
    // 复用全校统一 PBR 道路质感（与东坡石拱桥/东坡亭广场零色差衔接！）
    concrete: material(ctx, "wc-concrete", {
      map: COR("concrete_slab.jpg"),
      normalMap: COR("concrete_slab_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"),
      color: "#e6e4de",
      roughness: 1.0,
    }),
    redBrick: material(ctx, "wc-red-brick", {
      map: COR("red_brick_paver.jpg"),
      normalMap: COR("red_brick_paver_normal.jpg"),
      normalScale: 0.80,
      roughnessMap: COR("red_brick_paver_roughness.jpg"),
      color: "#e2cac0",
      roughness: 1.0,
    }),
    curbStone: material(ctx, "wc-curb-stone", {
      map: COR("road_curb_stone.jpg"),
      normalMap: COR("road_curb_stone_normal.jpg"),
      normalScale: 0.68,
      color: "#dcdad2",
      roughness: 0.88,
    }),
    // 饭堂区专属建筑材质
    canteenYellow: material(ctx, "wc-canteen-yellow", { map: CAN("canteen_yellow_wall.jpg"), color: "#ffffff", roughness: 0.84 }),
    wingOrange: material(ctx, "wc-wing-orange", { map: CAN("wing_orange_wall.jpg"), color: "#ffffff", roughness: 0.85 }),
    hallWhite: material(ctx, "wc-hall-white", { map: CAN("hall_white_plaster.jpg"), color: "#ffffff", roughness: 0.88 }),
    clayRoof: material(ctx, "wc-clay-roof", { map: CAN("old_clay_tile_roof.jpg"), color: "#d8d6d0", roughness: 0.90 }),
    clayRoofRust: material(ctx, "wc-clay-roof-rust", { map: CAN("old_clay_tile_roof.jpg"), color: "#c4b0a2", roughness: 0.90 }),
    flatRoofGrey: material(ctx, "wc-flat-roof", { color: "#8c8e8a", roughness: 0.92 }),
    canteenWin: material(ctx, "wc-canteen-win", { map: CAN("canteen_glass_win.jpg"), color: "#ffffff", roughness: 0.25, metalness: 0.15 }),
    canteenMainDoor: material(ctx, "wc-canteen-door", { map: CAN("canteen_main_door.jpg"), color: "#ffffff", roughness: 0.35 }),
    whiteTrim: material(ctx, "wc-white-trim", { color: "#ecece6", roughness: 0.78 }),
    greyTrim: material(ctx, "wc-grey-trim", { color: "#c4c6c0", roughness: 0.84 }),
    darkGreyLine: material(ctx, "wc-dark-line", { color: "#767a7c", roughness: 0.85 }),
    redApron: material(ctx, "wc-red-apron", { color: "#b6685e", roughness: 0.82 }),
    brightTileFloor: material(ctx, "wc-bright-tile", { color: "#eceae2", roughness: 0.38 }),
    redCourt: material(ctx, "wc-red-court", { map: CAN("red_court_paving.jpg"), color: "#ffffff", roughness: 0.88 }),
    roadWhite: material(ctx, "wc-road-white", { color: "#ecece8", roughness: 0.72 }),
    roadYellow: material(ctx, "wc-road-yellow", { color: "#dfb84c", roughness: 0.75 }),
    // 卷闸门、蓝门、金属、水箱、栏杆
    rollerWhite: material(ctx, "wc-roller-white", { color: "#dde0e2", roughness: 0.52, metalness: 0.22 }),
    hallBlueDoor: material(ctx, "wc-hall-blue-door", { color: "#60a6c8", roughness: 0.62 }),
    darkWoodDoor: material(ctx, "wc-dark-wood-door", { color: "#7a5244", roughness: 0.75 }),
    substationDoor: material(ctx, "wc-sub-door", { color: "#864642", roughness: 0.58, metalness: 0.15 }),
    stainless: material(ctx, "wc-stainless", { color: "#cfd6da", roughness: 0.28, metalness: 0.72 }),
    galvIron: material(ctx, "wc-galv-iron", { color: "#aeb6bc", roughness: 0.44, metalness: 0.58 }),
    darkIron: material(ctx, "wc-dark-iron", { color: "#444c4e", roughness: 0.50, metalness: 0.45 }),
    redStar: material(ctx, "wc-red-star", { color: "#c84840", roughness: 0.65 }),
    // 长廊与花坛瓷砖
    pergolaWhiteTile: material(ctx, "wc-pergola-white", { map: CAN("pergola_white_tile.jpg"), color: "#ffffff", roughness: 0.36 }),
    pergolaBlueTile: material(ctx, "wc-pergola-blue", { map: CAN("pergola_blue_tile.jpg"), color: "#ffffff", roughness: 0.34 }),
    pergolaGreenBeam: material(ctx, "wc-pergola-green", { color: "#4e8a6c", roughness: 0.76 }),
    pergolaFloor: material(ctx, "wc-pergola-floor", { map: CAN("pergola_mosaic_floor.jpg"), color: "#ffffff", roughness: 0.66 }),
    subWhiteTile: material(ctx, "wc-sub-white", { map: CAN("substation_white_tile.jpg"), color: "#ffffff", roughness: 0.45 }),
    transformerGreen: material(ctx, "wc-transformer-green", { color: "#587c62", roughness: 0.60, metalness: 0.25 }),
    // 宣传牌、告示牌、牌坊
    safetyBoard: material(ctx, "wc-safety-board", { map: CAN("hall_safety_board.jpg"), color: "#ffffff", roughness: 0.60 }),
    signBlue: material(ctx, "wc-sign-blue", { color: "#3d8ec4", roughness: 0.58 }),
    signGreen: material(ctx, "wc-sign-green", { color: "#7ea882", roughness: 0.72 }),
    orangeRing: material(ctx, "wc-orange-ring", { color: "#e67438", roughness: 0.55 }),
    // 牌坊西门材质
    paifangPillar: material(ctx, "wc-paifang-pillar", { color: "#aa6e58", roughness: 0.80 }),
    paifangRoof: material(ctx, "wc-paifang-roof", { map: CAN("glaze_green_roof.jpg"), color: "#ffffff", roughness: 0.38 }),
    paifangRidge: material(ctx, "wc-paifang-ridge", { color: "#c8784e", roughness: 0.65 }),
    paifangPlaqueW: material(ctx, "wc-paifang-plaque-w", { map: CAN("west_gate_plaque_w.jpg"), color: "#ffffff", roughness: 0.52 }),
    paifangPlaqueE: material(ctx, "wc-paifang-plaque-e", { map: CAN("west_gate_plaque_e.jpg"), color: "#ffffff", roughness: 0.62 }),
    paifangIron: material(ctx, "wc-paifang-iron", { map: CAN("west_gate_iron.jpg"), color: "#ffffff", roughness: 0.46, metalness: 0.32 }),
    // 临湖护栏（与东岸一致）
    railRed: material(ctx, "wc-rail-red", { color: "#b85c48", roughness: 0.74 }),
    brickRev: material(ctx, "wc-brick-rev", { map: LAK("brick_revetment.png"), color: "#c8c2b4", roughness: 0.90 }),
    // 植物与花丛
    bark: material(ctx, "wc-bark", { color: "#766452", roughness: 0.92 }),
    leafLush: material(ctx, "wc-leaf-lush", { color: "#5e9e4a", roughness: 0.82 }),
    leafBright: material(ctx, "wc-leaf-bright", { color: "#7ab858", roughness: 0.78 }),
    leafDeep: material(ctx, "wc-leaf-deep", { color: "#487c3c", roughness: 0.86 }),
    cycadLeaf: material(ctx, "wc-cycad-leaf", { color: "#3d7a42", roughness: 0.72, doubleSided: true }),
    shrubYellow: material(ctx, "wc-shrub-yellow", { color: "#98ba48", roughness: 0.82 }),
    flowerOrange: material(ctx, "wc-flower-orange", { color: "#e4843a", roughness: 0.76 }),
    flowerRed: material(ctx, "wc-flower-red", { color: "#d45652", roughness: 0.76 }),
    lampGlass: material(ctx, "wc-lamp-glass", { color: "#f6f2e2", roughness: 0.25 }),
  };

  // =========================================================================
  // 1. 饭堂片区整体统一水泥地坪 + 局部特色铺装 + 停车与道路标线
  // =========================================================================
  const groundGrp = group(ctx, "west-canteen-ground", root);

  // 严格沿东坡湖西岸线、东坡石拱桥西端 (-188.3,114.1)..(-186.5,120.6) 及南湖西岸 (-196.0) 围合的整块水泥平地！
  const mainGroundPoly = [
    [-266.0, 35.4],
    [-218.2, 35.8],
    [-209.0, 36.4],
    [-203.8, 42.4],
    [-194.0, 53.5],
    [-193.5, 74.5],
    [-193.8, 89.0],
    [-194.6, 113.8],
    [-188.1, 114.1],
    [-186.4, 120.6],
    [-195.8, 121.2],
    [-195.8, 137.0],
    [-266.0, 137.0],
  ];
  addPart(ctx, groundGrp, "wc-main-concrete-deck", flatPoly(mainGroundPoly, -0.25, GROUND_Y + 0.005, 6.0), M.concrete);

  // 补齐西门直道在西岸驳岸转角（x∈[-196,-186], z∈[114,121.2]）下方的厚实砖石桥台托底，避免桥头悬空
  const westAbutPoly = [
    [-196.2, 113.5], [-188.0, 113.9], [-186.3, 120.8], [-196.2, 121.6],
  ];
  addPart(ctx, groundGrp, "wc-bridge-west-abutment", flatPoly(westAbutPoly, -2.14, GROUND_Y - 0.02, 2.5), M.brickRev);

  // 食堂东门外亮白大地砖走道（实拍 #09, #11, DJI_0983_f2）
  addPart(ctx, groundGrp, "wc-canteen-east-tilewalk",
    tx(worldBox(3.6, 0.04, 13.8, 1.2, 1.2), -212.2, GROUND_Y + 0.014, 49.6), M.brightTileFloor);

  // 食堂东侧至临湖长廊北端的褪色砖红老球场（实拍 #12, #15, #23）
  const redCourtPoly = [
    [-210.4, 45.2], [-197.4, 48.0], [-197.4, 62.6], [-210.4, 62.6],
  ];
  addPart(ctx, groundGrp, "wc-east-red-court", flatPoly(redCourtPoly, GROUND_Y - 0.01, GROUND_Y + 0.012, 5.0), M.redCourt);
  // 砖红球场白色框线
  const rcLines = [
    tx(worldBox(10.4, 0.012, 0.12, 1, 1), -204.2, GROUND_Y + 0.018, 50.8),
    tx(worldBox(10.4, 0.012, 0.12, 1, 1), -204.2, GROUND_Y + 0.018, 61.2),
    tx(worldBox(0.12, 0.012, 10.4, 1, 1), -209.4, GROUND_Y + 0.018, 56.0),
    tx(worldBox(0.12, 0.012, 10.4, 1, 1), -199.0, GROUND_Y + 0.018, 56.0),
    tx(worldBox(10.4, 0.012, 0.10, 1, 1), -204.2, GROUND_Y + 0.018, 56.0),
  ];
  addPart(ctx, groundGrp, "wc-east-red-court-lines", mergeGeos(rcLines), M.roadWhite);

  // 食堂水泥大院白色停车与队列标线（实拍 DJI_0983_f2, DJI_0429_f5, #10, #20）
  const courtLines = [
    // 主纵横分区白线
    tx(worldBox(33.5, 0.010, 0.12, 1, 1), -234.0, GROUND_Y + 0.013, 72.5),
    tx(worldBox(0.12, 0.010, 14.5, 1, 1), -243.0, GROUND_Y + 0.013, 70.5),
    tx(worldBox(0.12, 0.010, 12.0, 1, 1), -217.5, GROUND_Y + 0.013, 72.5),
    // 院西侧一排车位短横线
    ...Array.from({ length: 5 }, (_, i) => tx(worldBox(0.10, 0.010, 2.2, 1, 1), -246.5 + i * 3.2, GROUND_Y + 0.013, 71.4)),
    // 西门入口道路白色虚线中线 + 北侧斜车位标线（实拍 DJI_0297_f3, #03, #05）
    ...Array.from({ length: 7 }, (_, i) => tx(worldBox(2.4, 0.010, 0.14, 1, 1), -213.6 - i * 4.8, GROUND_Y + 0.013, 125.8)),
    tx(worldBox(24.0, 0.010, 0.12, 1, 1), -233.5, GROUND_Y + 0.013, 125.6),
    ...Array.from({ length: 8 }, (_, i) =>
      tx(worldBox(0.11, 0.010, 4.2, 1, 1), -222.5 - i * 2.9, GROUND_Y + 0.013, 123.5, 0, -0.28, 0)
    ),
    // 礼堂北侧门前白框线（实拍 DJI_0429_f5）
    tx(worldBox(5.2, 0.010, 0.12, 1, 1), -210.8, GROUND_Y + 0.013, 92.2),
    tx(worldBox(5.2, 0.010, 0.12, 1, 1), -210.8, GROUND_Y + 0.013, 96.4),
    tx(worldBox(0.12, 0.010, 4.2, 1, 1), -208.2, GROUND_Y + 0.013, 94.3),
  ];
  addPart(ctx, groundGrp, "wc-court-road-lines", mergeGeos(courtLines), M.roadWhite);

  // 按桥面切向起笔，缓弯接西门车道，避免桥端留下断头线。
  const bend=new THREE.CubicBezierCurve3(
    new THREE.Vector3(-187.45,0,117.36),new THREE.Vector3(-201,0,121.48),
    new THREE.Vector3(-208,0,122),new THREE.Vector3(-211,0,125.8));
  const left=[],right=[];
  for(let i=0;i<=20;i++){
    const {x,z}=bend.getPoint(i/20),t=bend.getTangent(i/20);
    left.push([x-.085*t.z,z+.085*t.x]);
    right.push([x+.085*t.z,z-.085*t.x]);
  }
  addPart(ctx,groundGrp,"wc-bridge-west-yellow",
    flatPoly([...left,...right.reverse()],GROUND_Y+.006,GROUND_Y+.02),M.roadYellow);

  // =========================================================================
  // 2. 学生食堂三层主楼（鹅黄外墙、三圈水平挑檐、9跨宽窗、东西双外挂楼梯、
  //    东门花岗岩玻璃主入口、屋顶双不锈钢卧式水箱）
  // =========================================================================
  const canGrp = group(ctx, "student-canteen-main", root);
  const cX = -234.0, cZ = 47.75;   // X ∈ [-254.0, -214.0] (40m), Z ∈ [39.0, 56.5] (17.5m)
  const cW = 40.0, cD = 17.5, cH = 10.6;

  // 主体鹅黄三层体量 + 暗红踢脚走廊地坪 + 灰水泥平屋顶 + 女儿墙
  addPart(ctx, canGrp, "canteen-body", tx(worldBox(cW, cH, cD, 4.0, 4.0), cX, GROUND_Y + cH * 0.5, cZ), M.canteenYellow);
  addPart(ctx, canGrp, "canteen-roof", tx(worldBox(cW + 1.1, 0.32, cD + 1.2, 6.0, 6.0), cX, GROUND_Y + cH + 0.16, cZ), M.flatRoofGrey);
  // 屋顶女儿墙压边
  const parapetG = [
    tx(worldBox(cW + 1.1, 0.42, 0.28, 3, 1), cX, GROUND_Y + cH + 0.42, cZ - cD * 0.5 - 0.46),
    tx(worldBox(cW + 1.1, 0.42, 0.28, 3, 1), cX, GROUND_Y + cH + 0.42, cZ + cD * 0.5 + 0.46),
    tx(worldBox(0.28, 0.42, cD + 1.1, 3, 1), cX - cW * 0.5 - 0.42, GROUND_Y + cH + 0.42, cZ),
    tx(worldBox(0.28, 0.42, cD + 1.1, 3, 1), cX + cW * 0.5 + 0.42, GROUND_Y + cH + 0.42, cZ),
  ];
  addPart(ctx, canGrp, "canteen-parapet", mergeGeos(parapetG), M.greyTrim);

  // 南侧一楼底层红砖走廊基座（实拍 DJI_0304_f1）
  addPart(ctx, canGrp, "canteen-south-apron", tx(worldBox(cW + 0.4, 0.14, 1.65, 2, 1), cX, GROUND_Y + 0.07, cZ + cD * 0.5 + 0.72), M.redApron);

  // 三圈标志性水平浅灰白雨篷/挑檐带（一楼顶、二楼窗间、三楼顶，见 DJI_0983_f2 & DJI_0304_f1！）
  const corniceGeos = [];
  for (const [cy, ext] of [[3.55, 0.65], [7.25, 0.55], [10.45, 0.78]]) {
    corniceGeos.push(tx(worldBox(cW + ext * 2, 0.20, cD + ext * 2, 4, 0.5), cX, GROUND_Y + cy, cZ));
  }
  // 窗台白线脚与立面立柱分缝（9跨）
  for (let i = 0; i <= 9; i++) {
    const px = cX - cW * 0.5 + 0.6 + i * ((cW - 1.2) / 9);
    corniceGeos.push(tx(worldBox(0.28, cH - 0.3, 0.14, 1, 3), px, GROUND_Y + cH * 0.5, cZ + cD * 0.5 + 0.04));
    corniceGeos.push(tx(worldBox(0.28, cH - 0.3, 0.14, 1, 3), px, GROUND_Y + cH * 0.5, cZ - cD * 0.5 - 0.04));
  }
  addPart(ctx, canGrp, "canteen-cornices", mergeGeos(corniceGeos), M.whiteTrim);

  // 南/北立面 9 跨多排铝合金推拉玻璃大窗 + 一楼防盗网 + 入口蓝门牌
  const canWins = [], canGrilles = [], canDoors = [], canSigns = [];
  const baySpan = (cW - 1.6) / 9;
  for (let i = 0; i < 9; i++) {
    const bx = cX - cW * 0.5 + 0.8 + (i + 0.5) * baySpan;
    const winW = baySpan - 0.75;
    // 南立面（朝院子）
    const sz = cZ + cD * 0.5 + 0.05;
    // 1F：第2跨与第8跨为食堂南侧出入口，其余为带白色防盗网大窗 + 上高窗
    if (i === 1 || i === 7) {
      canDoors.push(tx(worldBox(2.1, 2.35, 0.12, 1, 1), bx, GROUND_Y + 1.24, sz));
      canSigns.push(tx(worldBox(1.15, 0.55, 0.06, 1, 1), bx - 1.45, GROUND_Y + 1.55, sz + 0.03));
    } else {
      canWins.push(tx(makeSignBox(winW, 1.35, 0.08), bx, GROUND_Y + 1.65, sz));
      // 白色防盗网竖条
      for (let g = -3; g <= 3; g++) {
        canGrilles.push(tx(worldBox(0.035, 1.35, 0.12, 1, 1), bx + g * (winW / 7.5), GROUND_Y + 1.65, sz + 0.04));
      }
      canGrilles.push(tx(worldBox(winW, 0.04, 0.12, 1, 1), bx, GROUND_Y + 1.25, sz + 0.04));
      canGrilles.push(tx(worldBox(winW, 0.04, 0.12, 1, 1), bx, GROUND_Y + 2.05, sz + 0.04));
    }
    // 1F 上高窗带（挑檐下方）
    canWins.push(tx(makeSignBox(winW, 0.88, 0.08), bx, GROUND_Y + 2.92, sz));
    // 2F 宽幅玻璃窗
    canWins.push(tx(makeSignBox(winW, 1.42, 0.08), bx, GROUND_Y + 5.75, sz));
    // 3F 上下排高挑玻璃窗（极有辨识度！）
    canWins.push(tx(makeSignBox(winW, 1.45, 0.08), bx, GROUND_Y + 8.55, sz));
    // 北立面（朝后湖/北岸）同样规整三层大窗
    const nz = cZ - cD * 0.5 - 0.05;
    canWins.push(tx(makeSignBox(winW, 1.50, 0.08), bx, GROUND_Y + 2.10, nz));
    canWins.push(tx(makeSignBox(winW, 1.45, 0.08), bx, GROUND_Y + 5.75, nz));
    canWins.push(tx(makeSignBox(winW, 1.45, 0.08), bx, GROUND_Y + 8.55, nz));
  }
  // 东立面（朝临湖广场）：一楼两侧大窗+防盗网，二三楼3跨宽窗
  const ez = cX + cW * 0.5 + 0.05;
  for (const dz of [-5.2, 5.2]) {
    canWins.push(tx(makeSignBox(3.4, 1.65, 0.08), ez, GROUND_Y + 1.90, cZ + dz, 0, Math.PI / 2, 0));
    for (let g = -3; g <= 3; g++) {
      canGrilles.push(tx(worldBox(0.10, 1.65, 0.035, 1, 1), ez + 0.04, GROUND_Y + 1.90, cZ + dz + g * 0.48));
    }
  }
  for (const dz of [-5.0, 0, 5.0]) {
    canWins.push(tx(makeSignBox(3.2, 1.45, 0.08), ez, GROUND_Y + 5.75, cZ + dz, 0, Math.PI / 2, 0));
    canWins.push(tx(makeSignBox(3.2, 1.45, 0.08), ez, GROUND_Y + 8.55, cZ + dz, 0, Math.PI / 2, 0));
  }
  // 东立面正中「示范食堂」花岗岩玻璃主大门（实拍 #17，门高 3.35m 稳落于 3.55m 水平挑檐下方零穿模）
  addPart(ctx, canGrp, "canteen-east-main-door",
    tx(makeSignBox(4.3, 3.35, 0.18), ez + 0.04, GROUND_Y + 1.68, cZ, 0, Math.PI / 2, 0), M.canteenMainDoor);

  addPart(ctx, canGrp, "canteen-windows", mergeGeos(canWins), M.canteenWin);
  addPart(ctx, canGrp, "canteen-grilles", mergeGeos(canGrilles), M.whiteTrim);
  addPart(ctx, canGrp, "canteen-south-doors", mergeGeos(canDoors), M.canteenWin);
  addPart(ctx, canGrp, "canteen-south-signs", mergeGeos(canSigns), M.signBlue);

  // 食堂南立面左右两座标志性外挂直跑楼梯 + 东端二楼悬挑休息平台（实拍 DJI_0983_f2, #08, #16, #71）
  const stairWallG = [], stairWhiteG = [], stairIronG = [];
  function buildExteriorStair(xStart, xEnd, zFace, yTop, dirX) {
    // 梯段斜梁与踏步底墙（鹅黄实墙+白色斜栏板+金属扶手）
    const span = Math.abs(xEnd - xStart);
    const steps = 20;
    for (let s = 0; s < steps; s++) {
      const f = (s + 0.5) / steps;
      const sx = xStart + (xEnd - xStart) * f;
      const sy = GROUND_Y + yTop * f;
      const stepW = span / steps + 0.06;
      // 实体阶梯下方三角鹅黄支撑墙
      stairWallG.push(tx(worldBox(stepW, sy - GROUND_Y, 1.55, 2, 2), sx, GROUND_Y + (sy - GROUND_Y) * 0.5, zFace + 0.85));
      // 白色外侧栏板边条
      stairWhiteG.push(tx(worldBox(stepW, 0.34, 0.14, 1, 1), sx, sy + 0.18, zFace + 1.62));
      // 白色扶手栏杆立柱
      if (s % 2 === 0) {
        stairIronG.push(tx(worldBox(0.05, 0.85, 0.05, 1, 1), sx, sy + 0.65, zFace + 1.62));
      }
    }
    // 斜拉顶扶手 + 斜雨篷遮檐（见 DJI_0983_f2！）
    const diag = Math.hypot(span, yTop);
    const pitch = Math.atan2(yTop, span) * dirX;
    const mx = (xStart + xEnd) * 0.5;
    stairIronG.push(tx(worldBox(diag, 0.06, 0.07, 1, 1), mx, GROUND_Y + yTop * 0.5 + 1.06, zFace + 1.62, 0, 0, pitch));
    stairWhiteG.push(tx(worldBox(diag + 0.4, 0.14, 1.85, 2, 1), mx, GROUND_Y + yTop * 0.5 + 2.45, zFace + 0.92, 0, 0, pitch));
    // 顶部休息平台（紧收在建筑山墙内侧，绝不悬空探出）
    stairWhiteG.push(tx(worldBox(1.8, 0.22, 1.80, 1, 1), xEnd + dirX * 0.72, GROUND_Y + yTop, zFace + 0.88));
    stairWhiteG.push(tx(worldBox(1.8, 0.90, 0.12, 1, 1), xEnd + dirX * 0.72, GROUND_Y + yTop + 0.48, zFace + 1.72));
  }
  // 东端楼梯（从 x=-221.2 向东爬至 x=-214.8 二楼拐角）
  buildExteriorStair(-221.2, -214.8, cZ + cD * 0.5, 3.85, 1);
  // 西端楼梯（从 x=-246.2 向西爬至 x=-252.2 二楼平台，顶部平台稳收于 x=-253.8 不超出西山墙！）
  buildExteriorStair(-246.2, -252.2, cZ + cD * 0.5, 4.00, -1);
  // 东立面二楼转角阳台休息平台（实拍 #16，稳靠南端不遮主门）
  stairWhiteG.push(tx(worldBox(1.65, 0.22, 3.8, 1, 1), cX + cW * 0.5 + 0.82, GROUND_Y + 3.85, cZ + 6.9));
  stairWhiteG.push(tx(worldBox(0.14, 0.92, 3.8, 1, 1), cX + cW * 0.5 + 1.60, GROUND_Y + 4.35, cZ + 6.9));
  addPart(ctx, canGrp, "canteen-stair-walls", mergeGeos(stairWallG), M.canteenYellow);
  addPart(ctx, canGrp, "canteen-stair-trim", mergeGeos(stairWhiteG), M.whiteTrim);
  addPart(ctx, canGrp, "canteen-stair-rails", mergeGeos(stairIronG), M.galvIron);

  // 东楼梯底墙面挂着的 2 个标志性橘色救生圈（实拍 #71！）
  addPart(ctx, canGrp, "canteen-lifebuoys", mergeGeos([
    tx(new THREE.TorusGeometry(0.32, 0.09, 8, 16), -216.2, GROUND_Y + 1.35, cZ + cD * 0.5 + 1.66),
    tx(new THREE.TorusGeometry(0.32, 0.09, 8, 16), -215.4, GROUND_Y + 1.35, cZ + cD * 0.5 + 1.66),
  ]), M.orangeRing);

  // 屋顶靠西侧 2 个大型卧式不锈钢太阳能热水罐（实拍 DJI_0983_f2, #42, #43）
  const tankG = [], tankFrameG = [];
  for (const txOff of [-9.5, -5.0]) {
    const rx = cX + txOff, rz = cZ - 2.2, ry = GROUND_Y + cH + 0.32;
    tankG.push(tx(new THREE.CylinderGeometry(0.95, 0.95, 2.5, 16), rx, ry + 1.35, rz, Math.PI / 2, 0, 0));
    tankG.push(tx(new THREE.SphereGeometry(0.95, 14, 10), rx, ry + 1.35, rz - 1.25));
    tankG.push(tx(new THREE.SphereGeometry(0.95, 14, 10), rx, ry + 1.35, rz + 1.25));
    for (const sx of [-0.65, 0.65]) {
      for (const sz of [-0.9, 0.9]) {
        tankFrameG.push(tx(worldBox(0.12, 0.95, 0.12, 1, 1), rx + sx, ry + 0.48, rz + sz));
      }
    }
  }
  addPart(ctx, canGrp, "canteen-roof-tanks", mergeGeos(tankG), M.stainless);
  addPart(ctx, canGrp, "canteen-roof-tank-frames", mergeGeos(tankFrameG), M.galvIron);

  // =========================================================================
  // 3. 院内露天带顶棚长条洗手池（6跨白柱 + 红边灰顶棚 + 双面长白瓷砖水槽 + 遮阳小伞）
  //    + 食堂西院墙与西墙内侧简易停车棚
  // =========================================================================
  const washGrp = group(ctx, "dining-wash-pavilion", root);
  const wX = -229.8, wZ = 62.2, wL = 20.8, wW = 3.55, wH = 2.85;
  // 顶棚灰水泥平板 + 暗红檐边（实拍 DJI_0429_f5, DJI_0983_f2）
  addPart(ctx, washGrp, "wash-roof-top", tx(worldBox(wL + 0.9, 0.18, wW + 0.8, 3, 2), wX, GROUND_Y + wH + 0.12, wZ), M.flatRoofGrey);
  addPart(ctx, washGrp, "wash-roof-edge", tx(worldBox(wL + 1.0, 0.16, wW + 0.9, 3, 1), wX, GROUND_Y + wH + 0.02, wZ), M.redApron);

  // 6跨（7对）白色瓷砖方柱 + 中间贯通双面白色长水槽 + 16 个不锈钢水龙头
  const washPillars = [], washTaps = [];
  for (let i = 0; i <= 6; i++) {
    const px = wX - wL * 0.5 + 0.5 + i * ((wL - 1.0) / 6);
    washPillars.push(tx(worldBox(0.32, wH, 0.32, 0.5, 1.5), px, GROUND_Y + wH * 0.5, wZ - wW * 0.5 + 0.28));
    washPillars.push(tx(worldBox(0.32, wH, 0.32, 0.5, 1.5), px, GROUND_Y + wH * 0.5, wZ + wW * 0.5 - 0.28));
    // 柱间横梁
    washPillars.push(tx(worldBox(0.24, 0.28, wW - 0.3, 1, 1), px, GROUND_Y + wH - 0.16, wZ));
  }
  // 中间长条洗手槽底座 + 挡水背板 + 两侧槽壁
  washPillars.push(tx(worldBox(wL - 0.8, 0.78, 1.25, 2, 1), wX, GROUND_Y + 0.39, wZ));
  washPillars.push(tx(worldBox(wL - 0.8, 0.42, 0.14, 2, 1), wX, GROUND_Y + 0.98, wZ));
  washPillars.push(tx(worldBox(wL - 0.8, 0.20, 0.12, 2, 1), wX, GROUND_Y + 0.84, wZ - 0.58));
  washPillars.push(tx(worldBox(wL - 0.8, 0.20, 0.12, 2, 1), wX, GROUND_Y + 0.84, wZ + 0.58));
  addPart(ctx, washGrp, "wash-structure", mergeGeos(washPillars), M.pergolaWhiteTile);

  for (let i = 0; i < 14; i++) {
    const fx = wX - wL * 0.5 + 1.4 + i * ((wL - 2.8) / 13);
    for (const side of [-1, 1]) {
      washTaps.push(tx(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), fx, GROUND_Y + 1.02, wZ + side * 0.18, Math.PI / 2, 0, 0));
    }
  }
  addPart(ctx, washGrp, "wash-faucets", mergeGeos(washTaps), M.stainless);

  // 食堂西院墙（鹅黄色+白墙裙，见 DJI_0983_f2 & #01）与西墙内侧简易浅灰铁皮坡顶棚
  addPart(ctx, washGrp, "canteen-west-wall",
    tx(worldBox(0.36, 2.75, 48.0, 4, 2), -256.2, GROUND_Y + 1.38, 63.5), M.canteenYellow);
  addPart(ctx, washGrp, "canteen-west-shed-roof",
    tx(worldBox(3.4, 0.12, 14.5, 2, 2), -254.3, GROUND_Y + 2.35, 68.5, 0, 0, -0.18), M.rollerWhite);
  const shedPosts = [];
  for (let i = 0; i < 5; i++) {
    shedPosts.push(tx(new THREE.CylinderGeometry(0.055, 0.055, 2.08, 8), -252.8, GROUND_Y + 1.04, 62.0 + i * 3.25));
  }
  addPart(ctx, washGrp, "canteen-west-shed-posts", mergeGeos(shedPosts), M.galvIron);

  // =========================================================================
  // 4. 院南一排橘黄墙青瓦配房（4个白卷闸门 + 空调外机 + 东山墙白卷闸门，实拍 DJI_0429_f5, #18, #26）
  // =========================================================================
  const wingGrp = group(ctx, "canteen-orange-wing", root);
  const wgX = -233.0, wgZ = 83.6, wgL = 37.6, wgD = 7.4, wgH = 3.35, wgRise = 1.65;
  addPart(ctx, wingGrp, "wing-body", mergeGeos([
    tx(worldBox(wgL, wgH, wgD, 4, 3), wgX, GROUND_Y + wgH * 0.5, wgZ),
    tx(gablePrism(wgD, wgRise, wgL, true), wgX, GROUND_Y + wgH, wgZ),
    // 西端稍高直角转角小仓库（见 DJI_0429_f5 右上角）
    tx(worldBox(6.8, wgH + 0.35, 8.8, 3, 3), -249.6, GROUND_Y + (wgH + 0.35) * 0.5, 81.8),
  ]), M.wingOrange);
  addPart(ctx, wingGrp, "wing-roof", mergeGeos([
    ...pitchedRoofPair(wgL, wgD, wgRise, 0.35, 0.45, 0.14).map((g) => tx(g, wgX, GROUND_Y + wgH, wgZ)),
    ...pitchedRoofPair(8.8, 6.8, 1.55, 0.30, 0.35, 0.14).map((g) => tx(g, -249.6, GROUND_Y + wgH + 0.35, 81.8, 0, Math.PI / 2, 0)),
  ]), M.clayRoof);

  // 北立面（朝食堂院子）：4 个白卷闸门 + 窗 + 空调外机；东山墙：1 个白卷闸门 + 左窗 + 右绿牌（#26）
  const wgRollers = [], wgWins = [], wgAc = [], wgWoodDoors = [];
  const wgNorthZ = wgZ - wgD * 0.5 - 0.05;
  for (const rx of [-244.5, -236.5, -227.5, -219.5]) {
    wgRollers.push(tx(worldBox(2.45, 2.55, 0.12, 1, 1), rx, GROUND_Y + 1.28, wgNorthZ));
  }
  for (const wx of [-241.0, -231.5, -223.8, -216.2]) {
    wgWins.push(tx(makeSignBox(1.55, 1.30, 0.08), wx, GROUND_Y + 1.75, wgNorthZ));
  }
  wgWoodDoors.push(tx(worldBox(1.5, 2.4, 0.12, 1, 1), -233.6, GROUND_Y + 1.20, wgNorthZ));
  for (const ax of [-242.5, -229.8, -221.6]) {
    wgAc.push(tx(worldBox(0.82, 0.58, 0.32, 1, 1), ax, GROUND_Y + 0.45, wgNorthZ - 0.16));
  }
  // 东山墙（x = -214.2，见 #26）
  const wgEastX = wgX + wgL * 0.5 + 0.05;
  wgRollers.push(tx(worldBox(0.14, 2.65, 2.25, 1, 1), wgEastX, GROUND_Y + 1.33, wgZ + 0.15));
  wgWins.push(tx(makeSignBox(1.45, 1.35, 0.08), wgEastX, GROUND_Y + 1.75, wgZ + 2.35, 0, Math.PI / 2, 0));
  addPart(ctx, wingGrp, "wing-east-greenboard",
    tx(worldBox(0.08, 1.25, 2.25, 1, 1), wgEastX + 0.02, GROUND_Y + 1.65, wgZ - 2.15), M.signGreen);

  addPart(ctx, wingGrp, "wing-rollers", mergeGeos(wgRollers), M.rollerWhite);
  addPart(ctx, wingGrp, "wing-windows", mergeGeos(wgWins), M.canteenWin);
  addPart(ctx, wingGrp, "wing-ac", mergeGeos(wgAc), M.whiteTrim);
  addPart(ctx, wingGrp, "wing-doors", mergeGeos(wgWoodDoors), M.darkWoodDoor);

  // =========================================================================
  // 5. 白色历史老礼堂北厅（活动中心/食品安全宣传栏）+ 南大礼堂主厅（红五角星、蓝双开门、石台阶）
  //    + 礼堂南贴建窄仓库平房（完全按 DJI_0302_f3, DJI_0429_f5, DJI_0297_f3, #22, #29 重建！）
  // =========================================================================
  const hallGrp = group(ctx, "old-auditorium-complex", root);

  // (5A) 北厅（原教工活动中心 / 食品安全宣传厅）X ∈ [-247.5, -214.8], Z ∈ [88.4, 102.0]
  const nhX = -231.15, nhZ = 95.2, nhL = 32.7, nhD = 13.6, nhH = 5.0, nhRise = 3.1;
  addPart(ctx, hallGrp, "north-hall-body", mergeGeos([
    tx(worldBox(nhL, nhH, nhD, 4, 4), nhX, GROUND_Y + nhH * 0.5, nhZ),
    tx(gablePrism(nhD, nhRise, nhL, true), nhX, GROUND_Y + nhH, nhZ),
  ]), M.hallWhite);
  addPart(ctx, hallGrp, "north-hall-roof", mergeGeos(
    pitchedRoofPair(nhL, nhD, nhRise, 0.35, 0.45, 0.16).map((g) => tx(g, nhX, GROUND_Y + nhH, nhZ))
  ), M.clayRoofRust);

  // 北厅东立面（见 #22）：小红五角星、浅蓝木门、宽大「食品安全宣传栏」橱窗
  const nhEastX = nhX + nhL * 0.5 + 0.05;
  addPart(ctx, hallGrp, "north-hall-star",
    tx(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 5), nhEastX + 0.04, GROUND_Y + nhH + 1.85, nhZ, 0, 0, Math.PI / 2),
    M.redStar);
  addPart(ctx, hallGrp, "north-hall-door",
    tx(worldBox(0.14, 2.55, 1.85, 1, 1), nhEastX, GROUND_Y + 1.28, nhZ - 0.8), M.hallBlueDoor);
  addPart(ctx, hallGrp, "north-hall-safety-board",
    tx(makeSignBox(4.8, 2.05, 0.12), nhEastX + 0.05, GROUND_Y + 1.85, nhZ + 3.4, 0, Math.PI / 2, 0), M.safetyBoard);
  addPart(ctx, hallGrp, "north-hall-board2",
    tx(makeSignBox(2.6, 1.55, 0.10), nhEastX + 0.05, GROUND_Y + 1.75, nhZ - 4.1, 0, Math.PI / 2, 0), M.safetyBoard);

  // (5B) 南大礼堂主厅（地标老白礼堂！X ∈ [-249.0, -214.0], Z ∈ [102.2, 117.6]）
  const shX = -231.5, shZ = 109.9, shL = 35.0, shD = 15.4, shH = 6.0, shRise = 3.7;
  const shEastX = shX + shL * 0.5; // -214.0
  addPart(ctx, hallGrp, "main-hall-body", mergeGeos([
    tx(worldBox(shL, shH, shD, 5, 4), shX, GROUND_Y + shH * 0.5, shZ),
    tx(gablePrism(shD, shRise, shL, true), shX, GROUND_Y + shH, shZ),
    // 东正面凸出微高的经典礼堂门厅立面（见 DJI_0297_f3 & DJI_0302_f3！）
    tx(worldBox(0.85, shH + 1.2, 6.4, 2, 3), shEastX + 0.35, GROUND_Y + (shH + 1.2) * 0.5, shZ),
    tx(gablePrism(6.8, 1.65, 0.90, true), shEastX + 0.35, GROUND_Y + shH + 1.2, shZ),
    // 左右翼略高的白墙女儿墙边框
    tx(worldBox(0.32, shH + 0.55, 4.4, 2, 3), shEastX + 0.10, GROUND_Y + (shH + 0.55) * 0.5, shZ + 5.4),
    tx(worldBox(0.32, shH + 0.55, 4.4, 2, 3), shEastX + 0.10, GROUND_Y + (shH + 0.55) * 0.5, shZ - 5.4),
  ]), M.hallWhite);
  addPart(ctx, hallGrp, "main-hall-roof", mergeGeos(
    pitchedRoofPair(shL, shD, shRise, 0.40, 0.45, 0.18).map((g) => tx(g, shX, GROUND_Y + shH, shZ))
  ), M.clayRoof);

  // 礼堂东正面细部：门厅大五角星、天蓝色双开木门、四格高亮窗、五级浅灰石台阶、立面深灰网格饰线、三块青绿宣传栏（见 DJI_0297_f3!）
  addPart(ctx, hallGrp, "main-hall-star",
    tx(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 5), shEastX + 0.84, GROUND_Y + shH + 2.0, shZ, 0, 0, Math.PI / 2),
    M.redStar);
  addPart(ctx, hallGrp, "main-hall-blue-door",
    tx(worldBox(0.16, 2.75, 2.85, 1, 1), shEastX + 0.78, GROUND_Y + 2.08, shZ), M.hallBlueDoor);
  addPart(ctx, hallGrp, "main-hall-door-transom",
    tx(makeSignBox(2.85, 0.72, 0.14), shEastX + 0.80, GROUND_Y + 3.82, shZ, 0, Math.PI / 2, 0), M.canteenWin);

  // 五级宽阔石台阶（从门前平台铺向东）
  const hallSteps = [];
  for (let s = 0; s < 5; s++) {
    const stepH = (5 - s) * 0.15;
    hallSteps.push(tx(worldBox(0.42, stepH, 4.8 + s * 0.16, 1, 0.5), shEastX + 0.95 + s * 0.40, GROUND_Y + stepH * 0.5, shZ));
  }
  addPart(ctx, hallGrp, "main-hall-steps", mergeGeos(hallSteps), M.greyTrim);

  // 礼堂东正面左右翼标志性深灰网格分割线 + 门厅横额饰条（DJI_0297_f3 非常显眼！）
  const hallLines = [];
  for (const zSide of [-1, 1]) {
    const zBase = shZ + zSide * 5.4;
    for (const yL of [0.85, 2.55, 4.35, 5.85]) {
      hallLines.push(tx(worldBox(0.06, 0.08, 4.4, 1, 1), shEastX + 0.28, GROUND_Y + yL, zBase));
    }
    for (const zOff of [-2.1, -0.7, 0.7, 2.1]) {
      hallLines.push(tx(worldBox(0.06, 5.7, 0.08, 1, 1), shEastX + 0.28, GROUND_Y + 3.3, zBase + zOff));
    }
  }
  // 门厅顶檐水平饰带
  hallLines.push(tx(worldBox(0.18, 0.22, 6.6, 1, 1), shEastX + 0.80, GROUND_Y + 4.45, shZ));
  hallLines.push(tx(worldBox(0.18, 0.26, 6.8, 1, 1), shEastX + 0.82, GROUND_Y + shH + 1.15, shZ));
  addPart(ctx, hallGrp, "main-hall-grid-lines", mergeGeos(hallLines), M.darkGreyLine);

  // 南翼墙底挂着的三块青绿边框校园宣传展板（实拍 DJI_0297_f3）
  const hallBoards = [];
  for (let i = 0; i < 3; i++) {
    hallBoards.push(tx(makeSignBox(1.15, 1.05, 0.08), shEastX + 0.34, GROUND_Y + 1.55, shZ + 3.8 + i * 1.42, 0, Math.PI / 2, 0));
  }
  addPart(ctx, hallGrp, "main-hall-boards", mergeGeos(hallBoards), M.safetyBoard);

  // 礼堂南贴建老仓库窄平房（X ∈ [-245.5, -222.5], Z ∈ [117.6, 121.6]，实拍 #03 & #05）
  const swX = -234.0, swZ = 119.6, swL = 23.0, swD = 4.0, swH = 3.15;
  addPart(ctx, hallGrp, "hall-south-annex-body",
    tx(worldBox(swL, swH, swD, 4, 2), swX, GROUND_Y + swH * 0.5, swZ), M.hallWhite);
  addPart(ctx, hallGrp, "hall-south-annex-roof",
    tx(worldBox(swL + 0.5, 0.16, swD + 0.7, 3, 2), swX, GROUND_Y + swH + 0.35, swZ + 0.1, 0.18, 0, 0), M.clayRoof);
  const swWins = [];
  for (const wx of [-242.5, -238.5, -234.8, -226.5]) {
    swWins.push(tx(makeSignBox(1.45, 1.35, 0.08), wx, GROUND_Y + 1.75, swZ + swD * 0.5 + 0.04));
  }
  addPart(ctx, hallGrp, "hall-south-annex-wins", mergeGeos(swWins), M.canteenWin);
  addPart(ctx, hallGrp, "hall-south-annex-door",
    tx(worldBox(2.2, 2.35, 0.12, 1, 1), -230.5, GROUND_Y + 1.18, swZ + swD * 0.5 + 0.04), M.greyTrim);

  // =========================================================================
  // 6. 临湖蓝白瓷砖绿藤长廊（44m长 13跨、上白下蓝方柱、深绿藤架、翠绿炮仗花蔓藤、
  //    双排白砖长凳、复古彩花水磨石地面、西侧红砖小径）
  // =========================================================================
  const perGrp = group(ctx, "lakeside-vine-pergola", root);
  const pN = [-200.4, 60.8], pS = [-199.6, 104.2];
  const pLen = Math.hypot(pS[0] - pN[0], pS[1] - pN[1]);
  const pAng = Math.atan2(-(pS[1] - pN[1]), pS[0] - pN[0]) + Math.PI / 2; // 局部 Z 沿长廊由北向南
  const pCx = (pN[0] + pS[0]) * 0.5, pCz = (pN[1] + pS[1]) * 0.5;
  const pW = 4.0, pH = 3.18;
  const pBays = 13;

  const pBlueG = [], pWhiteG = [], pGreenG = [], pBenchG = [], pVineBright = [], pVineLush = [], pFlowerG = [];
  // 复古彩花地坪抬高 0.16m
  const pFloorGeo = tx(worldBox(pW + 0.16, 0.16, pLen + 0.4, 2.4, 2.4), 0, 0.08, 0);
  // 西侧紧贴长廊 1.25m 宽红褐色压花砖小走道（实拍 #28）
  const pRedWalkGeo = tx(worldBox(1.28, 0.03, pLen + 1.6, 1.5, 1.5), -pW * 0.5 - 0.72, 0.015, 0.2);

  for (let i = 0; i <= pBays; i++) {
    const lz = -pLen * 0.5 + i * (pLen / pBays);
    for (const side of [-1, 1]) {
      const lx = side * (pW * 0.5 - 0.22);
      // 下段 1.05m 天蓝瓷砖柱脚 + 上段 2.13m 白瓷砖方柱
      pBlueG.push(tx(worldBox(0.42, 1.05, 0.42, 0.6, 0.8), lx, 0.16 + 0.525, lz));
      pWhiteG.push(tx(worldBox(0.40, 2.13, 0.40, 0.6, 1.2), lx, 0.16 + 1.05 + 1.065, lz));
    }
    // 顶部横向绿梁
    pGreenG.push(tx(worldBox(pW + 0.55, 0.30, 0.24, 1, 1), 0, 0.16 + pH, lz));
    // 柱间双排白瓷砖长条坐凳（跳过首尾出入跨，方便通行）
    if (i < pBays) {
      const midZ = lz + (pLen / pBays) * 0.5;
      const segL = (pLen / pBays) - 0.42;
      for (const side of [-1, 1]) {
        const bx = side * (pW * 0.5 - 0.24);
        pBenchG.push(tx(worldBox(0.44, 0.09, segL, 1, 1), bx, 0.16 + 0.44, midZ));
        pBenchG.push(tx(worldBox(0.32, 0.40, 0.18, 1, 1), bx, 0.16 + 0.20, midZ - segL * 0.28));
        pBenchG.push(tx(worldBox(0.32, 0.40, 0.18, 1, 1), bx, 0.16 + 0.20, midZ + segL * 0.28));
      }
      // 每跨之间 3 根横向细藤架格栅
      for (let k = 1; k <= 3; k++) {
        const rz = lz + (k / 4) * (pLen / pBays);
        pGreenG.push(tx(worldBox(pW + 0.42, 0.14, 0.10, 1, 1), 0, 0.16 + pH + 0.12, rz));
      }
    }
  }
  // 顶部两根贯通纵梁 + 浅灰白瓷砖外檐饰带（实拍 #13, #14）
  for (const side of [-1, 1]) {
    pGreenG.push(tx(worldBox(0.28, 0.36, pLen + 0.8, 1, 4), side * (pW * 0.5 - 0.22), 0.16 + pH, 0));
    pWhiteG.push(tx(worldBox(0.10, 0.24, pLen + 0.85, 1, 4), side * (pW * 0.5 + 0.24), 0.16 + pH + 0.14, 0));
  }
  // 顶部厚实葱郁的爬藤绿蓬（连绵起伏、不死板，并带少量炮仗花橙点，见 DJI_0429_f5！）
  for (let i = 0; i < 42; i++) {
    const f = i / 41;
    const vz = -pLen * 0.5 + f * pLen;
    const vx = (rng() - 0.5) * 1.4;
    const target = i % 2 === 0 ? pVineLush : pVineBright;
    target.push(blob(2.25 + rng() * 0.55, 0.48 + rng() * 0.26, 1.55 + rng() * 0.45, rng, vx, 0.16 + pH + 0.46, vz));
    // 两侧垂下一点点自然藤须
    if (i % 3 === 0) {
      const s = i % 2 === 0 ? 1 : -1;
      pVineLush.push(blob(0.45, 0.65, 0.55, rng, s * (pW * 0.5 + 0.25), 0.16 + pH - 0.05, vz));
    }
    if (i % 5 === 1) {
      pFlowerG.push(blob(0.32, 0.22, 0.34, rng, (rng() - 0.5) * 3.2, 0.16 + pH + 0.58, vz));
    }
  }

  addPart(ctx, perGrp, "pergola-floor", tx(pFloorGeo, pCx, GROUND_Y, pCz, 0, pAng, 0), M.pergolaFloor);
  addPart(ctx, perGrp, "pergola-red-walk", tx(pRedWalkGeo, pCx, GROUND_Y, pCz, 0, pAng, 0), M.redBrick);
  addPart(ctx, perGrp, "pergola-blue-bases", tx(mergeGeos(pBlueG), pCx, GROUND_Y, pCz, 0, pAng, 0), M.pergolaBlueTile);
  addPart(ctx, perGrp, "pergola-white-cols", tx(mergeGeos(pWhiteG), pCx, GROUND_Y, pCz, 0, pAng, 0), M.pergolaWhiteTile);
  addPart(ctx, perGrp, "pergola-green-beams", tx(mergeGeos(pGreenG), pCx, GROUND_Y, pCz, 0, pAng, 0), M.pergolaGreenBeam);
  addPart(ctx, perGrp, "pergola-benches", tx(mergeGeos(pBenchG), pCx, GROUND_Y, pCz, 0, pAng, 0), M.whiteTrim);
  addPart(ctx, perGrp, "pergola-vines-lush", tx(mergeGeos(pVineLush), pCx, GROUND_Y, pCz, 0, pAng, 0), M.leafLush);
  addPart(ctx, perGrp, "pergola-vines-bright", tx(mergeGeos(pVineBright), pCx, GROUND_Y, pCz, 0, pAng, 0), M.leafBright);
  addPart(ctx, perGrp, "pergola-flowers", tx(mergeGeos(pFlowerG), pCx, GROUND_Y, pCz, 0, pAng, 0), M.flowerOrange);

  // =========================================================================
  // 7. 长廊南端标志性「双联天蓝瓷砖半圆苏铁花坛」（实拍 DJI_0302_f3, DJI_0297_f3, #24, #29!）
  // =========================================================================
  const plGrp = group(ctx, "blue-cycad-planter", root);
  const plWallG = [], plTopG = [], cycadTrunkG = [], cycadFrondG = [], plBushGreen = [], plBushYellow = [], plBushRed = [];
  function addPlanterLobe(cx, cz, r, h = 0.50) {
    plWallG.push(tx(new THREE.CylinderGeometry(r, r * 1.02, h, 24), cx, GROUND_Y + h * 0.5, cz));
    plTopG.push(tx(new THREE.TorusGeometry(r - 0.06, 0.08, 8, 24), cx, GROUND_Y + h, cz, Math.PI / 2, 0, 0));
  }
  // 三个连环圆润小岛拼出实拍里的波浪三连蓝瓷砖花坛（DJI_0302_f3 前景！）
  addPlanterLobe(-202.2, 112.0, 1.55, 0.48); // 西瓣（高苏铁）
  addPlanterLobe(-199.9, 111.0, 1.45, 0.48); // 中瓣（红花绿灌木）
  addPlanterLobe(-197.6, 109.7, 1.85, 0.50); // 东瓣（大苏铁+黄绿灌木）

  function addCycad(cx, cz, trunkH, frondR, count = 22) {
    cycadTrunkG.push(tx(new THREE.CylinderGeometry(0.22, 0.30, trunkH, 10), cx, GROUND_Y + 0.46 + trunkH * 0.5, cz));
    const topY = GROUND_Y + 0.46 + trunkH;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.14;
      const tilt = i % 2 === 0 ? 0.88 : 1.24;
      const fLen = frondR * (i % 2 === 0 ? 1.15 : 0.95);
      // 舒展羽状弧形苏铁叶（实拍 #29 蓬松放射大铁树！）
      const blade = new THREE.PlaneGeometry(0.38, fLen, 1, 4);
      const pos = blade.getAttribute("position");
      for (let v = 0; v < pos.count; v++) {
        const py = pos.getY(v) + fLen * 0.5;
        const u = py / fLen;
        pos.setY(v, py);
        pos.setZ(v, -Math.pow(u, 1.7) * 0.58);
        pos.setX(v, pos.getX(v) * Math.sin(u * Math.PI * 0.90 + 0.10));
      }
      blade.computeVertexNormals();
      cycadFrondG.push(tx(blade, cx, topY, cz, tilt, a, 0));
    }
  }
  addCycad(-202.2, 112.0, 0.92, 1.38, 22);
  addCycad(-197.6, 109.7, 0.72, 1.55, 24);
  // 花坛内缤纷灌木与红花
  plBushYellow.push(
    blob(1.15, 0.52, 1.15, rng, -202.2, GROUND_Y + 0.76, 112.0),
    blob(1.42, 0.58, 1.38, rng, -197.6, GROUND_Y + 0.80, 109.7),
  );
  plBushGreen.push(
    blob(1.22, 0.72, 1.18, rng, -199.9, GROUND_Y + 0.86, 111.0),
    blob(0.85, 0.55, 0.85, rng, -198.6, GROUND_Y + 0.74, 110.4),
  );
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    plBushRed.push(blob(0.24, 0.22, 0.24, rng, -199.9 + Math.cos(a) * 0.65, GROUND_Y + 1.16 + (k % 2) * 0.14, 111.0 + Math.sin(a) * 0.62));
  }
  addPart(ctx, plGrp, "planter-blue-walls", mergeGeos(plWallG), M.pergolaBlueTile);
  addPart(ctx, plGrp, "planter-top-rim", mergeGeos(plTopG), M.whiteTrim);
  addPart(ctx, plGrp, "planter-cycad-trunks", mergeGeos(cycadTrunkG), M.bark);
  addPart(ctx, plGrp, "planter-cycad-fronds", mergeGeos(cycadFrondG), M.cycadLeaf);
  addPart(ctx, plGrp, "planter-shrub-green", mergeGeos(plBushGreen), M.leafLush);
  addPart(ctx, plGrp, "planter-shrub-yellow", mergeGeos(plBushYellow), M.shrubYellow);
  addPart(ctx, plGrp, "planter-flowers-red", mergeGeos(plBushRed), M.flowerRed);

  // =========================================================================
  // 8. 西岸临湖红棕仿木柱白压顶护栏 + 复古黑色庭院路灯（实拍 #21, DJI_0302_f3）
  // =========================================================================
  const railGrp = group(ctx, "west-shore-railing", root);
  const shoreLine = [
    [-218.0, 36.2],
    [-209.0, 36.8],
    [-203.8, 42.8],
    [-194.4, 53.7],
    [-193.9, 74.5],
    [-194.2, 89.0],
    [-194.9, 113.5],
    [-189.0, 114.2],
  ];
  const rBaseG = [], rTopG = [], rRedPostG = [], rPierG = [];
  for (let i = 0; i < shoreLine.length - 1; i++) {
    const [x1, z1] = shoreLine[i], [x2, z2] = shoreLine[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(-(z2 - z1), x2 - x1);
    const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
    rBaseG.push(tx(worldBox(len + 0.12, 0.24, 0.26, 2, 0.5), mx, GROUND_Y + 0.12, mz, 0, ang, 0));
    rTopG.push(tx(worldBox(len + 0.12, 0.11, 0.22, 2, 0.2), mx, GROUND_Y + 0.92, mz, 0, ang, 0));
    // 每 2.6m 一个白石方墩，每段间 5 根棕红圆立柱
    const spans = Math.max(1, Math.round(len / 2.6));
    for (let s = 0; s <= spans; s++) {
      const f = s / spans;
      const px = x1 + (x2 - x1) * f, pz = z1 + (z2 - z1) * f;
      rPierG.push(tx(worldBox(0.24, 0.98, 0.28, 0.5, 1), px, GROUND_Y + 0.49, pz, 0, ang, 0));
      if (s < spans) {
        for (let b = 1; b <= 5; b++) {
          const bf = (s + b / 6) / spans;
          const bx = x1 + (x2 - x1) * bf, bz = z1 + (z2 - z1) * bf;
          rRedPostG.push(tx(new THREE.CylinderGeometry(0.038, 0.042, 0.68, 7), bx, GROUND_Y + 0.56, bz));
        }
      }
    }
  }
  addPart(ctx, railGrp, "west-rail-base", mergeGeos(rBaseG), M.curbStone);
  addPart(ctx, railGrp, "west-rail-top", mergeGeos(rTopG), M.whiteTrim);
  addPart(ctx, railGrp, "west-rail-piers", mergeGeos(rPierG), M.whiteTrim);
  addPart(ctx, railGrp, "west-rail-posts", mergeGeos(rRedPostG), M.railRed);

  // 临湖步道 5 盏复古黑色单头庭院路灯（见 #21 & DJI_0302_f3）
  const lampPoleG = [], lampBulbG = [];
  for (const [lx, lz] of [[-194.8, 56.5], [-194.4, 70.0], [-194.5, 83.5], [-194.8, 97.5], [-195.2, 108.8]]) {
    lampPoleG.push(tx(new THREE.CylinderGeometry(0.055, 0.085, 3.25, 8), lx, GROUND_Y + 1.62, lz));
    lampPoleG.push(tx(new THREE.CylinderGeometry(0.15, 0.19, 0.28, 8), lx, GROUND_Y + 0.14, lz));
    lampPoleG.push(tx(new THREE.ConeGeometry(0.22, 0.18, 8), lx, GROUND_Y + 3.55, lz));
    lampBulbG.push(tx(new THREE.CylinderGeometry(0.14, 0.11, 0.28, 8), lx, GROUND_Y + 3.36, lz));
  }
  addPart(ctx, railGrp, "west-shore-lamp-poles", mergeGeos(lampPoleG), M.darkIron);
  addPart(ctx, railGrp, "west-shore-lamp-bulbs", mergeGeos(lampBulbG), M.lampGlass);

  // =========================================================================
  // 9. 西门牌坊「合浦县东坡亭景区」（按红字实拍尺寸 #59 & 高清图 #69 1:1 精细重建！）
  //    X = -247.3, Z = 126.8, 总宽 11.4m (中门5.0m + 边门各2.0m + 4根0.6m赭红柱)
  // =========================================================================
  const gateGrp = group(ctx, "west-gate-paifang", root);
  const gX = -247.3, gZ = 126.8;
  // 4 根赭红砂岩方柱局部 Z 坐标：中跨净宽 5.0m → 中柱 ±2.80m；边门净宽 2.0m → 边柱 ±5.40m
  const pPillarG = [], pRoofG = [], pRidgeG = [], pWhiteDecorG = [], pIronG = [];
  for (const [pz, h] of [[-5.4, 4.7], [-2.8, 6.7], [2.8, 6.7], [5.4, 4.7]]) {
    pPillarG.push(tx(worldBox(0.68, h, 0.60, 1, 2), 0, h * 0.5, pz));
    // 柱墩底座
    pPillarG.push(tx(worldBox(0.84, 0.55, 0.76, 1, 1), 0, 0.275, pz));
  }
  // 中跨横梁 + 边跨横梁
  pPillarG.push(tx(worldBox(0.56, 0.45, 5.2, 1, 2), 0, 4.10, 0));
  pPillarG.push(tx(worldBox(0.56, 0.40, 5.2, 1, 2), 0, 5.55, 0));
  pPillarG.push(tx(worldBox(0.52, 0.36, 2.2, 1, 1), 0, 3.35, -4.1));
  pPillarG.push(tx(worldBox(0.52, 0.36, 2.2, 1, 1), 0, 3.35, 4.1));

  // 中跨檐下 4 组经典灰白雕花斗拱（见 #59 & #69！）
  for (const dz of [-1.7, -0.58, 0.58, 1.7]) {
    pWhiteDecorG.push(tx(worldBox(0.50, 0.52, 0.72, 1, 1), 0, 6.02, dz));
    pWhiteDecorG.push(tx(worldBox(0.76, 0.18, 0.86, 1, 1), 0, 6.32, dz));
  }
  // 牌坊三重翡翠绿琉璃瓦双坡飞檐（中跨高屋顶 + 两侧跌落边屋顶）
  function addPaifangRoof(cz, spanZ, yEave, depthX, riseH) {
    const halfX = depthX * 0.5;
    const slopeLen = Math.hypot(halfX, riseH);
    const slopeAng = Math.atan2(riseH, halfX);
    for (const side of [-1, 1]) {
      pRoofG.push(tx(worldBox(slopeLen, 0.16, spanZ, 1.5, 2.2), side * (halfX * 0.5), yEave + riseH * 0.5, cz, 0, 0, -side * slopeAng));
    }
    // 橙红瓦脊 + 翘角脊兽
    pRidgeG.push(tx(worldBox(0.32, 0.28, spanZ + 0.35, 1, 2), 0, yEave + riseH + 0.12, cz));
    for (const s of [-1, 1]) {
      pRidgeG.push(tx(worldBox(0.28, 0.42, 0.28, 1, 1), 0, yEave + riseH + 0.34, cz + s * (spanZ * 0.48), s * 0.22, 0, 0));
    }
  }
  addPaifangRoof(0, 7.6, 6.48, 2.35, 1.05);       // 中跨高挑正顶
  addPaifangRoof(-4.45, 3.45, 4.45, 1.85, 0.72);  // 北边跨低顶
  addPaifangRoof(4.45, 3.45, 4.45, 1.85, 0.72);   // 南边跨低顶
  // 中跨顶正中火焰宝珠 + 一对鳌鱼吻兽（#69！）
  pRidgeG.push(tx(new THREE.SphereGeometry(0.24, 10, 8), 0, 7.90, 0));
  pRidgeG.push(tx(worldBox(0.24, 0.56, 0.36, 1, 1), 0, 7.95, -1.65));
  pRidgeG.push(tx(worldBox(0.24, 0.56, 0.36, 1, 1), 0, 7.95, 1.65));

  // 西侧「合浦县东坡亭景区」金字红木匾 + 东侧彩绘仿古横额（精准朝向东西两面！）
  addPart(ctx, gateGrp, "paifang-plaque-west",
    tx(makeSignBox(4.95, 1.18, 0.12), gX - 0.30, GROUND_Y + 4.82, gZ, 0, -Math.PI / 2, 0), M.paifangPlaqueW);
  addPart(ctx, gateGrp, "paifang-plaque-east",
    tx(makeSignBox(4.95, 1.18, 0.12), gX + 0.30, GROUND_Y + 4.82, gZ, 0, Math.PI / 2, 0), M.paifangPlaqueE);

  // 封闭浅灰蓝传统花格双开大铁门（中门 5.0m + 两边门各 2.0m）
  pIronG.push(tx(makeSignBox(2.45, 2.75, 0.10), 0, 1.38, -1.24, 0, Math.PI / 2, 0));
  pIronG.push(tx(makeSignBox(2.45, 2.75, 0.10), 0, 1.38, 1.24, 0, Math.PI / 2, 0));
  pIronG.push(tx(makeSignBox(1.96, 2.65, 0.10), 0, 1.33, -4.1, 0, Math.PI / 2, 0));
  pIronG.push(tx(makeSignBox(1.96, 2.65, 0.10), 0, 1.33, 4.1, 0, Math.PI / 2, 0));
  // 门顶防攀铁栅栏栏杆
  const gateFenceTop = [];
  for (let i = -22; i <= 22; i++) {
    gateFenceTop.push(tx(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 5), 0, 3.10, i * 0.22));
  }
  gateFenceTop.push(tx(worldBox(0.05, 0.05, 10.6, 1, 1), 0, 3.45, 0));
  // 牌坊南/北侧衔接校界短围墙（封死边缝）
  pWhiteDecorG.push(tx(worldBox(0.36, 2.6, 4.2, 2, 2), 0, 1.30, 7.6));
  pWhiteDecorG.push(tx(worldBox(0.36, 2.6, 3.5, 2, 2), 0, 1.30, -7.2));

  addPart(ctx, gateGrp, "paifang-pillars", tx(mergeGeos(pPillarG), gX, GROUND_Y, gZ), M.paifangPillar);
  addPart(ctx, gateGrp, "paifang-roofs", tx(mergeGeos(pRoofG), gX, GROUND_Y, gZ), M.paifangRoof);
  addPart(ctx, gateGrp, "paifang-ridges", tx(mergeGeos(pRidgeG), gX, GROUND_Y, gZ), M.paifangRidge);
  addPart(ctx, gateGrp, "paifang-decor", tx(mergeGeos(pWhiteDecorG), gX, GROUND_Y, gZ), M.whiteTrim);
  addPart(ctx, gateGrp, "paifang-iron-gates", tx(mergeGeos(pIronG), gX, GROUND_Y, gZ), M.paifangIron);
  addPart(ctx, gateGrp, "paifang-top-bars", tx(mergeGeos(gateFenceTop), gX, GROUND_Y, gZ), M.darkIron);

  // =========================================================================
  // 10. 桥西端南侧「白小瓷砖平顶配电房 + 镀锌铁栅栏室外变压器院」（实拍 #25, #27, #32, DJI_0297_f3!）
  //     整体稳居西门通道南侧陆地（X ∈ [-207.8, -197.4], Z ∈ [124.2, 130.6]），离开南湖西岸 1.6m+！
  // =========================================================================
  const subGrp = group(ctx, "west-bridge-substation", root);
  const sX = -204.6, sZ = 127.6, sRot = 0.04;
  // 配电房白瓷砖主体 + 浅灰水泥挑檐平板顶
  addPart(ctx, subGrp, "substation-body",
    tx(worldBox(5.8, 3.35, 5.2, 1.8, 1.8), sX, GROUND_Y + 1.68, sZ, 0, sRot, 0), M.subWhiteTile);
  addPart(ctx, subGrp, "substation-roof",
    tx(worldBox(6.4, 0.24, 5.8, 2, 0.4), sX, GROUND_Y + 3.45, sZ, 0, sRot, 0), M.whiteTrim);
  // 东立面枣红色双开铁门 + 北立面防盗网玻璃窗（实拍 #25 & DJI_0297_f3）
  addPart(ctx, subGrp, "substation-doors",
    tx(tx(worldBox(0.10, 2.35, 1.55, 1, 1), 2.92, 1.18, -0.35), sX, GROUND_Y, sZ, 0, sRot, 0), M.substationDoor);
  addPart(ctx, subGrp, "substation-win",
    tx(makeSignBox(1.55, 1.25, 0.08), sX + 0.45, GROUND_Y + 1.95, sZ - 2.66, 0, sRot, 0), M.canteenWin);

  // 配电房东侧镀锌银灰铁栅栏变压器小院（稳居陆地 X ∈ [-201.6, -197.4]，距水岸 1.6m！）
  const fenceG = [], tfGreenG = [], tfPoleG = [];
  const fPts = [[-201.6, 124.8], [-197.4, 124.6], [-197.4, 130.0], [-201.6, 130.2]];
  for (let i = 0; i < fPts.length - 1; i++) {
    const [x1, z1] = fPts[i], [x2, z2] = fPts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(-(z2 - z1), x2 - x1);
    const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
    fenceG.push(tx(worldBox(len, 0.06, 0.06, 1, 1), mx, GROUND_Y + 0.30, mz, 0, ang, 0));
    fenceG.push(tx(worldBox(len, 0.06, 0.06, 1, 1), mx, GROUND_Y + 2.05, mz, 0, ang, 0));
    const bars = Math.max(4, Math.round(len / 0.22));
    for (let b = 0; b <= bars; b++) {
      const bf = b / bars;
      fenceG.push(tx(new THREE.CylinderGeometry(0.018, 0.018, 2.20, 5), x1 + (x2 - x1) * bf, GROUND_Y + 1.10, z1 + (z2 - z1) * bf));
    }
  }
  // 院内墨绿色大型箱式变压器 + 2 根水泥电线杆与横担支架（实拍 #27 & DJI_0297_f3）
  tfGreenG.push(tx(worldBox(1.55, 1.35, 1.15, 1, 1), -199.4, GROUND_Y + 2.85, 127.4));
  tfPoleG.push(
    tx(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 10), -200.3, GROUND_Y + 3.8, 127.4),
    tx(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 10), -198.5, GROUND_Y + 3.8, 127.4),
    tx(worldBox(2.5, 0.14, 0.18, 1, 1), -199.4, GROUND_Y + 2.15, 127.4),
    tx(worldBox(2.8, 0.12, 0.14, 1, 1), -199.4, GROUND_Y + 5.65, 127.4),
    tx(worldBox(2.8, 0.12, 0.14, 1, 1), -199.4, GROUND_Y + 6.75, 127.4),
  );
  addPart(ctx, subGrp, "substation-fence", mergeGeos(fenceG), M.galvIron);
  addPart(ctx, subGrp, "substation-transformer", mergeGeos(tfGreenG), M.transformerGreen);
  addPart(ctx, subGrp, "substation-poles", mergeGeos(tfPoleG), M.greyTrim);
  // 南湖西岸收边路缘（从桥西南端顺接向南，利落分隔陆地与南湖水面）
  addPart(ctx, subGrp, "south-west-shore-curb",
    tx(worldBox(0.32, 0.24, 15.6, 2, 0.4), -196.0, GROUND_Y + 0.10, 129.0), M.curbStone);

  // 配电房以西沿西门道路南侧的校界矮墙 + 整齐绿化带（还原 DJI_0297_f3 左侧葱郁道路边界）
  addPart(ctx, subGrp, "west-road-south-wall",
    tx(worldBox(40.0, 2.35, 0.34, 4, 2), -227.0, GROUND_Y + 1.18, 134.8), M.hallWhite);
  addPart(ctx, subGrp, "west-road-south-curb",
    tx(worldBox(38.0, 0.24, 0.22, 2, 0.3), -226.5, GROUND_Y + 0.12, 131.6), M.curbStone);

  // =========================================================================
  // 11. 饭堂区实拍核验的标志性乔木与灌木（每棵严格对照航拍机位，绝不挡道/穿屋！）
  // =========================================================================
  const vegGrp = group(ctx, "west-canteen-vegetation", root);
  const floraM = {
    treeBarkDark: M.bark,
    canopyLight: M.leafBright,
    canopyMid: M.leafLush,
    canopyDark: M.leafDeep,
  };

  // (11A) 2 棵特大型标志古树（食堂东北角大榕树 + 礼堂东侧/长廊旁参天大老树，升级为真叶卡片簇）
  const heroTrunks = [], heroLeafL = [], heroLeafM = [], heroLeafD = [];
  function addHeroTree(x, z, scale = 1.0) {
    heroTrunks.push(tx(new THREE.CylinderGeometry(0.45 * scale, 0.72 * scale, 4.8 * scale, 10), x, GROUND_Y + 2.4 * scale, z));
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + 0.3;
      heroTrunks.push(tx(new THREE.CylinderGeometry(0.16 * scale, 0.28 * scale, 3.6 * scale, 7),
        x + Math.cos(a) * 1.1 * scale, GROUND_Y + 5.2 * scale, z + Math.sin(a) * 1.1 * scale,
        Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45));
    }
    const hCenter = [x, GROUND_Y + 6.6 * scale, z];
    heroLeafM.push(makeLeafCardCluster(x, GROUND_Y + 7.8 * scale, z, 3.8 * scale, 2.2 * scale, 3.6 * scale, { cards: 14, rng, crownCenter: hCenter, cardScale: 1.38 }));
    for (let c = 0; c < 10; c++) {
      const a = (c / 10) * Math.PI * 2 + rng() * 0.3;
      const dist = (2.6 + rng() * 1.7) * scale;
      const rr = (2.1 + rng() * 0.8) * scale;
      const ry = (1.45 + rng() * 0.6) * scale;
      const bucket = c % 3 === 0 ? heroLeafL : (c % 3 === 1 ? heroLeafM : heroLeafD);
      bucket.push(makeLeafCardCluster(x + Math.cos(a) * dist, GROUND_Y + (6.2 + rng() * 2.0) * scale, z + Math.sin(a) * dist, rr, ry, rr, { cards: 9, rng, crownCenter: hCenter, cardScale: 1.36 }));
    }
  }
  addHeroTree(-206.8, 43.2, 1.12); // 食堂东北角超大榕树（DJI_0304_f1）
  addHeroTree(-205.2, 100.6, 1.05); // 礼堂东侧/长廊旁标志性参天大树（DJI_0302_f3 正中 & #73）
  const wcCardMats = getFloraCardMats(ctx, "broadleaf");
  addPart(ctx, vegGrp, "wc-hero-trunks", mergeGeos(heroTrunks), M.bark);
  addPart(ctx, vegGrp, "wc-hero-leaf-l", mergeGeos(heroLeafL), wcCardMats.light);
  addPart(ctx, vegGrp, "wc-hero-leaf-m", mergeGeos(heroLeafM), wcCardMats.mid);
  addPart(ctx, vegGrp, "wc-hero-leaf-d", mergeGeos(heroLeafD), wcCardMats.dark);

  // (11B) 临湖长廊东侧岸边绿树 + 西门路南侧绿化带树列
  const trees = [
    // 长廊东侧紧贴柱脚的 4 棵护岸小乔木（把 2.5m 临湖步道完全让出，见 DJI_0302_f3 & #28）
    { x: -197.6, z: 100.5, baseY: GROUND_Y, h: 6.4, crownR: 2.3 },
    { x: -197.6, z: 87.5, baseY: GROUND_Y, h: 6.2, crownR: 2.2 },
    { x: -197.6, z: 75.0, baseY: GROUND_Y, h: 6.0, crownR: 2.1 },
    { x: -197.8, z: 63.5, baseY: GROUND_Y, h: 6.5, crownR: 2.3 },
    // 食堂东北岸沿湖绿荫（衔接北岸）
    { x: -214.5, z: 38.2, baseY: GROUND_Y, h: 7.4, crownR: 2.8 },
    // 西门道路南侧绿化带常绿树（实拍 DJI_0297_f3 左上，避开配电房与行车通道）
    { x: -210.5, z: 132.8, baseY: GROUND_Y, h: 7.5, crownR: 2.4 },
    { x: -217.5, z: 133.0, baseY: GROUND_Y, h: 7.8, crownR: 2.5 },
    { x: -224.8, z: 133.0, baseY: GROUND_Y, h: 7.4, crownR: 2.4 },
    { x: -232.0, z: 133.2, baseY: GROUND_Y, h: 7.6, crownR: 2.5 },
    { x: -239.2, z: 133.2, baseY: GROUND_Y, h: 7.2, crownR: 2.3 },
  ].map((t, i) => ({ ...t, seed: 820 + i * 17 }));
  buildBroadleafBatch(ctx, vegGrp, "wc-broadleaf-trees", trees, floraM);

  // 西门道路南侧低矮绿篱灌木带 + 岸边少量野灌点缀
  const shrubG = [];
  for (let i = 0; i < 16; i++) {
    shrubG.push(blob(1.45, 0.85 + rng() * 0.35, 1.25, rng, -209.0 - i * 2.2, GROUND_Y + 0.55, 133.2 + (rng() - 0.5) * 0.4));
  }
  addPart(ctx, vegGrp, "wc-south-road-shrubs", mergeGeos(shrubG), M.leafLush);

  return {
    buildings: 6,
    pergolaBays: pBays,
    trees: trees.length + 2,
  };
}
