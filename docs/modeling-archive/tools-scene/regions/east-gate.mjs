// tools/scene/regions/east-gate.mjs
// 东校门 1:1 重建（严格依据 DJI_0278 / DJI_0458 / DJI_0459 / DJI_0460 与校门 11 张实拍）
// 坐标约定：世界坐标（anchor=[0,0,0]），中轴 z=-77.5，东立面最外沿 x=154.5，西立面 x=145.0，总宽 19.0m（z∈[-87.0,-68.0]）。

import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, material, addPart, addPartMulti, group, THREE } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);

export const REGION = {
  id: "east-gate",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [],
  // 校门[0]、DJI_0459_f1 中街道与前庭连续，旧绿篱正好横在入口中央。
  siteClips: [{ node: "campus-edge-greenery", materials: ["final-hedge"], box: [169,176,-81,-73,-1,2] }],
};

const ZC = -77.5; // 门洞东西中轴
const X_WEST = 145.0; // 西立面（朝校内）
const X_S1 = 154.5; // 东立面第一级退台（最外侧）
const X_S2 = 153.36; // 东立面第二级退台（带圆窗与外牌）
const X_S3 = 152.18; // 东立面第三级退台（临拱洞，带圆窗与内牌）
const H_TOWER = 12.8; // 南北塔楼等高
const PLINTH_H = 0.60; // 黑花岗岩勒脚

function makeMaterials(ctx) {
  // 全部按晴天肉眼真实观感取色：低饱和、自然通透、拒绝纯黑窟窿与刺眼大红大蓝
  return {
    marble: material(ctx, "eg-marble", {
      map: COR("gate_marble.png"), color: "#f6f7f5", roughness: 0.48, emissive: "#3a3b38", wrap: "REPEAT",
    }),
    marbleTrim: material(ctx, "eg-marble-trim", {
      map: COR("gate_marble.png"), color: "#f0f1ee", roughness: 0.50, emissive: "#545550", wrap: "REPEAT",
    }),
    soffitLight: material(ctx, "eg-soffit-light", {
      color: "#eaeae6", roughness: 0.72, emissive: "#828480",
    }),
    soffitEdge: material(ctx, "eg-soffit-edge", {
      color: "#9a948c", roughness: 0.65, emissive: "#44403a",
    }),
    whiteTile: material(ctx, "eg-white-tile", {
      map: COR("gate_white_tile.png"), color: "#f6f7f5", roughness: 0.54, emissive: "#2c2d2b", wrap: "REPEAT",
    }),
    // 花岗岩勒脚：日光下肉眼是中深青石板灰，不是纯黑
    plinth: material(ctx, "eg-granite-black", { color: "#393639", roughness: 0.56, metalness: 0.04 }),
    roofDark: material(ctx, "eg-roof-dark", { map: COR("roof_concrete_dark.png"), color: "#68605d", roughness: 0.90, wrap: "REPEAT" }),
    // 门楼圆窗/方窗玻璃：日光下反天光的柔和灰蓝绿玻璃，告别黑窟窿
    glassDark: material(ctx, "eg-glass-green", { color: "#587670", roughness: 0.22, metalness: 0.14, emissive: "#243432" }),
    winFrame: material(ctx, "eg-win-frame", { color: "#dadcd8", roughness: 0.48 }),
    darkMetal: material(ctx, "eg-dark-metal", { color: "#6e7378", roughness: 0.52, metalness: 0.28 }),
    steel: material(ctx, "eg-steel", { color: "#c2c7cb", roughness: 0.30, metalness: 0.60 }),
    shutterBrown: material(ctx, "eg-shutter-brown", { color: "#8c6e64", roughness: 0.62 }),
    boothBlue: material(ctx, "eg-booth-blue", { color: "#355d92", roughness: 0.52 }),
    boothWall: material(ctx, "eg-booth-wall", { color: "#eef0f2", roughness: 0.52 }),
    boothRoof: material(ctx, "eg-booth-roof", { color: "#727b84", roughness: 0.62, metalness: 0.15 }),
    // 柔和日照暖珊瑚红灯笼，不再像大红暗血球
    redLantern: material(ctx, "eg-lantern-red", { color: "#b82e29", roughness: 0.48, emissive: "#4a1e18", emissiveStrength: 0.25 }),
    gold: material(ctx, "eg-gold", { color: "#c8ac68", roughness: 0.38, metalness: 0.45 }),
    barrierRed: material(ctx, "eg-barrier-red", { color: "#b03130", roughness: 0.54 }),
    barrierWhite: material(ctx, "eg-barrier-white", { color: "#f2f3f0", roughness: 0.52 }),
    redNotice: material(ctx, "eg-red-notice", { color: "#be6860", roughness: 0.60 }),
    blueBadge: material(ctx, "eg-blue-badge", { color: "#5a88b8", roughness: 0.50 }),
    yellow: material(ctx, "eg-yellow", { color: "#b3a070", roughness: 0.62 }),
    cable: material(ctx, "eg-cable", { color: "#4e5256", roughness: 0.85 }),
    archFascia: material(ctx, "eg-arch-fascia", {
      map: COR("DJI_0278_f4_00h00m15s.jpg"), roughness: 0.58, emissive: "#5b5c56", wrap: "CLAMP_TO_EDGE",
    }),
    plaqueS1: material(ctx, "eg-plaque-s1", { map: COR("gate_plaque_s1.png"), roughness: 0.50, metalness: 0.15, wrap: "CLAMP_TO_EDGE" }),
    plaqueS2: material(ctx, "eg-plaque-s2", { map: COR("gate_plaque_s2.png"), roughness: 0.44, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    plaqueN1: material(ctx, "eg-plaque-n1", { map: COR("gate_plaque_n1.png"), roughness: 0.44, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    plaqueN2: material(ctx, "eg-plaque-n2", { map: COR("gate_plaque_n2.png"), roughness: 0.50, metalness: 0.15, wrap: "CLAMP_TO_EDGE" }),
    innerP1: material(ctx, "eg-inner-p1", { map: COR("inner_plaque_1.png"), roughness: 0.46, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    innerP2: material(ctx, "eg-inner-p2", { map: COR("inner_plaque_2.png"), roughness: 0.46, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    innerP3: material(ctx, "eg-inner-p3", { map: COR("inner_plaque_3.png"), roughness: 0.46, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    innerP4: material(ctx, "eg-inner-p4", { map: COR("inner_plaque_4.png"), roughness: 0.46, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    innerP5: material(ctx, "eg-inner-p5", { map: COR("inner_plaque_5.png"), roughness: 0.46, metalness: 0.25, wrap: "CLAMP_TO_EDGE" }),
    signAF1: material(ctx, "eg-sign-af1", { map: COR("sign_aframe_1.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE" }),
    signAF2: material(ctx, "eg-sign-af2", { map: COR("sign_aframe_2.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE" }),
    signPed: material(ctx, "eg-sign-ped", { map: COR("sign_ped_entry.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE" }),
    // 两侧街面邻楼材质（清亮温暖，低饱和）
    nbrPinkTile: material(ctx, "eg-nbr-pink", { map: COR("gate_white_tile.png"), color: "#f2e8e8", roughness: 0.58, wrap: "REPEAT" }),
    nbrBrick: material(ctx, "eg-nbr-brick", { map: COR("training_tile_beige.png"), color: "#d0ab96", roughness: 0.72, wrap: "REPEAT" }),
    nbrPlaster: material(ctx, "eg-nbr-plaster", { map: COR("old_grey_plaster.png"), color: "#e4e2dc", roughness: 0.82, wrap: "REPEAT" }),
    nbrAwning: material(ctx, "eg-nbr-awning", { color: "#e8e6de", roughness: 0.60 }),
    nbrBlueRoof: material(ctx, "eg-nbr-blue-roof", { color: "#90b0c8", roughness: 0.58 }),
    nbrRedFrame: material(ctx, "eg-nbr-red-frame", { color: "#9a6664", roughness: 0.58 }),
    boardRedFrame: material(ctx, "eg-board-red-frame", { color: "#9c625c", roughness: 0.60 }),
    boardBlack: material(ctx, "eg-board-black", { color: "#565a5e", roughness: 0.85 }),
    groundForecourt: material(ctx, "ground-corridor-forecourt", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
  };
}

// DJI_0278_f4：圆窗在朝向门道的侧壁，外面是平直石板。按侧面轮廓开孔，
// 玻璃沉入 14cm，避免正视时出现正圆贴片。西侧首层退让给北侧行人入口。
function buildTower(ctx, parent, tag, side, M) {
  const steps = [
    [3.5, 4.68, X_S3, 151.58],
    [4.68, 5.94, X_S2, 152.76],
    [5.94, 9.5, X_S1, null],
  ];
  const deckY = H_TOWER - 0.67;
  for (const [i, [a, b, east, holeX]] of steps.entries()) {
    const jamb = ZC + side * a;
    const z = ZC + side * (a + b) / 2;
    const west = X_WEST + 0.08;
    const cutback = tag === "n" && i === 0;
    const foot = cutback ? 148.55 : west;
    const key = tag + i;
    addPart(ctx, parent, "plinth-" + key, G.box(east + 0.025 - foot, PLINTH_H, b-a, {
      x: (east + 0.025 + foot) / 2, y: PLINTH_H / 2, z,
    }), M.plinth);
    const wall = new THREE.Shape();
    wall.moveTo(foot, PLINTH_H);
    wall.lineTo(east, PLINTH_H);
    wall.lineTo(east, deckY);
    wall.lineTo(west, deckY);
    if (cutback) {
      wall.lineTo(west, 3.15);
      wall.lineTo(foot, 3.15);
    }
    wall.closePath();
    if (holeX) {
      for (const y of [5.03, 7.74, 10.45]) {
        const hole = new THREE.Path();
        hole.absarc(holeX, y, 0.365, 0, Math.PI * 2, true);
        wall.holes.push(hole);
        addPart(ctx, parent, "porthole-" + key + "-" + y, G.cylinder(0.37, 0.37, 0.025, {
          base: false, radialSegments: 32, rotX: Math.PI / 2, x: holeX, y, z: jamb + side * 0.15,
        }), M.glassDark);
      }
      addPart(ctx, parent, "cap-" + key, G.box(0.62, 1.04, 0.56, {
        x: east + 0.30, y: H_TOWER - 0.52, z,
      }), M.marbleTrim);
    }
    addPart(ctx, parent, "body-" + key, G.extrude(wall, {
      depth: b-a, z: Math.min(jamb, ZC + side*b), uvScale: 0.38, curveSegments: 16,
    }), M.marble);
  }

  // DJI_0458_f1 可见的阶梯形女儿墙与内凹防水层，沿外轮廓向内缩进。
  function outline(t) {
    const points = [[X_WEST+t,3.5+t], [X_S3-t,3.5+t], [X_S3-t,4.68+t],
      [X_S2-t,4.68+t], [X_S2-t,5.94+t], [X_S1-t,5.94+t], [X_S1-t,9.5-t], [X_WEST+t,9.5-t]];
    return points.map(([x,d]) => new THREE.Vector2(x, ZC + side*d));
  }
  const rim = new THREE.Shape(outline(0));
  rim.holes.push(new THREE.Path(outline(0.16).reverse()));
  addPart(ctx, parent, "parapet-" + tag, G.prism(rim, H_TOWER-deckY, { y: deckY }), M.marble);
  addPart(ctx, parent, "roof-deck-" + tag, G.prism(new THREE.Shape(outline(0.16)), 0.05, { y: deckY }), M.roofDark);
}

/** 矩形窗（沿 X 或 Z 墙面） */
function addRectWin(ctx, parent, name, { x, y, z, w, h, facing, M, frameMat }) {
  const fm = frameMat || M.winFrame;
  const alongX = facing === "x+" || facing === "x-";
  const sign = facing === "x+" || facing === "z+" ? 1 : -1;
  const gOff = sign * 0.025;
  const fOff = sign * 0.05;
  if (alongX) {
    addPart(ctx, parent, `${name}-g`, G.box(0.03, h, w, { x: x + gOff, y, z }), M.glassDark);
    addPart(ctx, parent, `${name}-t`, G.box(0.08, 0.08, w + 0.14, { x: x + fOff, y: y + h / 2 + 0.03, z }), fm);
    addPart(ctx, parent, `${name}-b`, G.box(0.08, 0.08, w + 0.14, { x: x + fOff, y: y - h / 2 - 0.03, z }), fm);
    addPart(ctx, parent, `${name}-l`, G.box(0.08, h, 0.08, { x: x + fOff, y, z: z - w / 2 - 0.03 }), fm);
    addPart(ctx, parent, `${name}-r`, G.box(0.08, h, 0.08, { x: x + fOff, y, z: z + w / 2 + 0.03 }), fm);
    addPart(ctx, parent, `${name}-m`, G.box(0.05, h, 0.045, { x: x + fOff, y, z }), fm);
    addPart(ctx, parent, name+"-tr", G.box(0.05, 0.045, w, {x:x+fOff, y:y+h*0.22, z}), fm);
  } else {
    addPart(ctx, parent, `${name}-g`, G.box(w, h, 0.03, { x, y, z: z + gOff }), M.glassDark);
    addPart(ctx, parent, `${name}-t`, G.box(w + 0.14, 0.08, 0.08, { x, y: y + h / 2 + 0.03, z: z + fOff }), fm);
    addPart(ctx, parent, `${name}-b`, G.box(w + 0.14, 0.08, 0.08, { x, y: y - h / 2 - 0.03, z: z + fOff }), fm);
    addPart(ctx, parent, `${name}-l`, G.box(0.08, h, 0.08, { x: x - w / 2 - 0.03, y, z: z + fOff }), fm);
    addPart(ctx, parent, `${name}-r`, G.box(0.08, h, 0.08, { x: x + w / 2 + 0.03, y, z: z + fOff }), fm);
    addPart(ctx, parent, `${name}-m`, G.box(0.045, h, 0.05, { x, y, z: z + fOff }), fm);
    addPart(ctx, parent, `${name}-tr`, G.box(w, 0.045, 0.05, { x, y: y + h * 0.22, z: z + fOff }), fm);
  }
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildGateStructure(ctx, group(ctx, "gate-structure", parent), M);
  buildGatePassageAndCheckpoint(ctx, group(ctx, "gate-checkpoint", parent), M);
  buildEastForecourtAndNeighbors(ctx, group(ctx, "gate-east-street", parent), M);
}

/* =========================== 1. 对称三退台东校门主体 =========================== */
function buildGateStructure(ctx, parent, M) {
  // 上层成对布置，首层按机位分开处理：side = -1（北塔 z∈[-87,-81]）, side = +1（南塔 z∈[-74,-68]）
  for (const [tag, side] of [["n", -1], ["s", 1]]) {
    const g = group(ctx, `tower-${tag}`, parent);
    buildTower(ctx, g, tag, side, M);
    const cut = side < 0 ? 1.18 : 0;
    const czT = ZC + side * (6.5 + cut/2);
    addPart(ctx, g, "west-tile-" + tag, G.box(0.08, H_TOWER - 0.95, 6-cut, {
      x: X_WEST + 0.04, y: (H_TOWER - 0.67 + 0.28) / 2, z: czT,
      uvScale: 3.75, uvScaleV: 7.4,
    }), M.whiteTile);
    addPart(ctx, g, "west-base-" + tag, G.box(0.12, 0.28, 6-cut, {
      x: X_WEST + 0.02, y: 0.14, z: czT,
    }), M.plinth);

    if (cut) addPart(ctx, g, "west-overhang", G.box(0.08, H_TOWER-0.67-3.15, cut, {
      x: X_WEST + 0.04, y: (H_TOWER-0.67+3.15)/2, z: ZC-3.5-cut/2, uvScaleV: 5.2,
    }), M.whiteTile);
    // 西立面四层矩形窗（北塔两列窗 + 底层监控室棕色卷帘门；南塔一列窗）
    if (tag === "n") {
      for (const [fi, fy] of [4.3, 7.3, 10.3].entries()) {
        for (const [ci, wz] of [ZC - 5.0, ZC - 7.8].entries()) {
          addRectWin(ctx, g, `west-win-n-${fi}-${ci}`, { x: X_WEST - 0.01, y: fy, z: wz, w: 1.35, h: 1.55, facing: "x-", M });
        }
      }
      // 二层挂空调外机（校门[4][5] 清晰可见）
      addPart(ctx, g, "west-n-ac", G.box(0.36, 0.56, 0.82, { x: X_WEST - 0.20, y: 5.5, z: ZC - 6.4 }), M.boothWall);
      // 底层校园监控室棕色卷帘门 + 门楣字牌
      addPart(ctx, g, "west-n-shutter", G.box(0.12, 2.55, 2.35, { x: X_WEST - 0.03, y: 1.30, z: ZC - 6.2 }), M.shutterBrown);
      addPart(ctx, g, "west-n-shutter-sign", G.box(0.08, 0.36, 2.6, { x: X_WEST - 0.06, y: 2.82, z: ZC - 6.2 }), M.darkMetal);
    } else {
      for (const [fi, fy] of [4.3, 7.3, 10.3].entries()) {
        addRectWin(ctx, g, `west-win-s-${fi}`, { x: X_WEST - 0.01, y: fy, z: ZC + 5.6, w: 1.35, h: 1.55, facing: "x-", M });
      }
    }

    // 门洞内侧壁（朝向 7m 通道内）：2层与3层各设一扇深框矩形窗（DJI_0278_f5 / 校门[1]）
    const jambZ = ZC + side * 3.5;
    const jambFacing = side === -1 ? "z+" : "z-";
    for (const [fi, fy] of [4.32, 6.79].entries()) {
      addRectWin(ctx, g, `jamb-win-${tag}-${fi}`, {
        x: 150.14, y: fy, z: jambZ, w: 1.55, h: 1.65, facing: jambFacing, M, frameMat: M.darkMetal,
      });
    }
  }

  // 门洞北内侧壁底层（1:1 复原 校门[9]：墨绿框双扇窗 + 5 块荣誉铜牌 + 蓝色圆标！）
  const jNorth = group(ctx, "jamb-north-ground", parent);
  const zJN = ZC - 3.5; // -81.0，朝南 z+
  addRectWin(ctx, jNorth, "jn-double-win", {
    x: 150.8, y: 1.87, z: zJN, w: 1.46, h: 1.51, facing: "z+", M,
  });
  // 5 块水平铜牌（窗左 3 块 + 窗右 2 块，精确参照校门[9]）
  const innerPlaques = [
    [M.innerP1, 149.62, 2.60, 0.62, 0.42],
    [M.innerP2, 148.96, 2.02, 0.50, 0.40],
    [M.innerP3, 149.62, 2.02, 0.62, 0.40],
    [M.innerP4, 151.91, 2.60, 0.46, 0.42],
    [M.innerP5, 151.91, 2.02, 0.46, 0.42],
  ];
  for (const [i, [mat, px, py, pw, ph]] of innerPlaques.entries()) {
    addPart(ctx, jNorth, `jn-plaque-back-${i}`, G.box(pw + 0.05, ph + 0.05, 0.04, { x: px, y: py, z: zJN + 0.025 }), M.darkMetal);
    addTextPlane(ctx, jNorth, `jn-plaque-${i}`, { x: px, y: py, z: zJN + 0.055, w: pw, h: ph, facing: "z+", mat, offset: 0.008 });
  }
  // 窗左下蓝色圆形二维码标
  addPart(ctx, jNorth, "jn-qr-badge", G.cylinder(0.20, 0.20, 0.02, {
    base: false, radialSegments: 20, rotX: Math.PI / 2, x: 148.95, y: 1.35, z: zJN + 0.03,
  }), M.blueBadge);
  // 北内侧壁门洞（西侧）
  addPart(ctx, jNorth, "jn-door", G.box(1.15, 2.35, 0.08, { x: 147.0, y: 1.18, z: zJN - 1.16 }), M.darkMetal);

  // 校门[1] 的小窗在第二级退台侧面。
  for (const side of [-1,1]) {
    addRectWin(ctx,parent,"return-win-"+side,{
      x:152.76, y:1.83, z:ZC+side*4.68, w:0.48, h:1.35, facing:side===1?"z-":"z+", M,
    });
  }

  // 门洞南内侧壁底层：门窗
  addPart(ctx, parent, "js-door", G.box(1.15, 2.35, 0.08, { x: 148.0, y: 1.18, z: ZC + 3.5 - 0.02 }), M.darkMetal);
  addRectWin(ctx, parent, "js-win", { x: 150.1, y: 1.85, z: ZC + 3.5, w: 1.5, h: 1.35, facing: "z-", M });

  // DJI_0278_f4：700px 跨度中弧段约 490px，矢高约 85px，两端各有一段平肩。
  const archG = group(ctx, "gate-arch-bridge", parent);
  const halfSpan = 3.50, curved = 2.45, springY = 7.80, rise = 0.86;
  const bridgeTop = 10.34, bridgeDepth = 2.35, bridgeXEast = 150.99;
  const R = (curved ** 2 + rise ** 2) / (2 * rise);
  const cy = springY + rise - R;
  const archY = u => Math.abs(u) >= curved ? springY : cy + Math.sqrt(R*R-u*u);

  // 拱桥实体（Shape u=localZ∈[-halfSpan,+halfSpan], v=y：下沿弧线，上沿 bridgeTop）
  const seg = 60;
  const archShape = new THREE.Shape();
  for (let i = 0; i <= seg; i++) {
    const u = -halfSpan + (2 * halfSpan * i) / seg;
    const vy = archY(u);
    if (i === 0) archShape.moveTo(u, vy);
    else archShape.lineTo(u, vy);
  }
  archShape.lineTo(halfSpan, bridgeTop);
  archShape.lineTo(-halfSpan, bridgeTop);
  archShape.closePath();

  const archGeo = G.facade(archShape, {
    depth: bridgeDepth, xFace: bridgeXEast, zBase: ZC, curveSegments: 48, uvScale: 0.35,
  });
  addPartMulti(ctx, archG, "arch-bridge-body", archGeo, [M.marble, M.soffitLight]);

  // 拱腹前缘的窄收边伸出题字面。
  const lipShape = new THREE.Shape();
  for (let i = 0; i <= seg; i++) {
    const u = -halfSpan + (2 * halfSpan * i) / seg;
    const vy = archY(u) - 0.015;
    if (i === 0) lipShape.moveTo(u, vy);
    else lipShape.lineTo(u, vy);
  }
  for (let i = seg; i >= 0; i--) {
    const u = -halfSpan + (2 * halfSpan * i) / seg;
    const vy = archY(u) + 0.035;
    lipShape.lineTo(u, vy);
  }
  lipShape.closePath();
  addPartMulti(ctx, archG, "arch-lip", G.facade(lipShape, {
    depth: 0.035, xFace: bridgeXEast + 0.018, zBase: ZC, curveSegments: 48, uvScale: 0.5,
  }), [M.marbleTrim, M.soffitEdge]);

  // 直接把原帧映射到拱形面，保留笔画、投影和落款。四角为 1400×788 预览的像素。
  // 本地形状水平轴朝画面右侧，旋转后为世界 -Z。
  const panel = G.shape(archShape);
  const { position, uv } = panel.attributes;
  for (let i=0; i<position.count; i++) {
    const u = (position.getX(i)+halfSpan)/(2*halfSpan);
    const v = (bridgeTop-position.getY(i))/(bridgeTop-springY);
    const px = THREE.MathUtils.lerp(401+693*u,406+674*u,v);
    const py = THREE.MathUtils.lerp(191-10*u,424-8*u,v);
    uv.setXY(i,px/1400,py/788);
  }
  panel.rotateY(Math.PI/2).translate(bridgeXEast+0.012,0,ZC);
  addPart(ctx, archG, "gate-title-panel", panel, M.archFascia);

  addPart(ctx, archG, "arch-bed", G.box(2.08, 0.06, 7, {
    x: bridgeXEast-1.17, y: bridgeTop+0.03, z: ZC,
  }), M.roofDark);
  for (const dz of [-3,-1.5,0,1.5,3]) {
    addPart(ctx, archG, "arch-strut-" + dz, G.box(2.3, 0.035, 0.035, {
      x: bridgeXEast-1.17, y: bridgeTop+0.14, z: ZC+dz,
    }), M.steel);
  }
  for (const d of [0.1,2.24]) {
    addPart(ctx, archG, "arch-edge-" + d, G.box(0.12,0.16,7,{
      x: bridgeXEast-d, y: bridgeTop+0.08, z: ZC,
    }), M.marbleTrim);
  }
  addPart(ctx, archG, "arch-center-pole", G.tube([
    [150.8,bridgeTop,ZC],[150.8,10.88,ZC],[151.93,11.67,ZC],
  ], 0.035, { radialSegments: 7 }), M.darkMetal);
  addPart(ctx, archG, "arch-light", G.box(0.33,0.08,0.24,{
    x:151.95,y:11.68,z:ZC,rotZ:0.48,
  }), M.darkMetal);

  // ---------- 东立面四块竖铜牌（1:1 按 DJI_0459_f1/f2 摆在 Step 2 与 Step 3，顶部在 y≈4.3m，清晰低于 y=5.65m 圆窗） ----------
  const plaques = [
    { id: "s1", x: X_S2, z: ZC + 5.34, y: 2.55, w: 0.44, h: 2.85, mat: M.plaqueS1 },
    { id: "s2", x: X_S3, z: ZC + 4.09, y: 2.75, w: 0.50, h: 3.15, mat: M.plaqueS2 },
    { id: "n1", x: X_S3, z: ZC - 4.09, y: 2.75, w: 0.50, h: 3.15, mat: M.plaqueN1 },
    { id: "n2", x: X_S2, z: ZC - 5.34, y: 2.65, w: 0.46, h: 2.95, mat: M.plaqueN2 },
  ];
  for (const p of plaques) {
    addPart(ctx, parent, `plaque-${p.id}-back`, G.box(0.04, p.h + 0.06, p.w + 0.06, {
      x: p.x + 0.025, y: p.y, z: p.z,
    }), M.darkMetal);
    addTextPlane(ctx, parent, `plaque-${p.id}-face`, {
      x: p.x + 0.05, y: p.y, z: p.z, w: p.w, h: p.h, facing: "x+", mat: p.mat, offset: 0.008,
    });
  }
  // 南外墩旁红色小公告牌（DJI_0459_f1 实拍）
  addPart(ctx, parent, "plaque-s-red-notice", G.box(0.03, 0.7, 0.34, {
    x: X_S2 + 0.025, y: 2.15, z: ZC + 4.87,
  }), M.redNotice);
}

/* ====================== 2. 门洞内铁栅门/红灯笼 + 校内门卫关卡 ====================== */
function buildGatePassageAndCheckpoint(ctx, parent, M) {
  const y0 = 0.06;

  // 1) 门洞内上方轻钢桁架 + 4 个喜庆红灯笼（DJI_0278 / DJI_0458 / DJI_0459 / 校门[4][5]）
  const xTruss = 148.25, yTruss = 5.52;
  addPart(ctx, parent, "truss-top", G.box(0.08, 0.07, 7.0, { x: xTruss, y: yTruss + 0.22, z: ZC }), M.steel);
  addPart(ctx, parent, "truss-bot", G.box(0.08, 0.07, 7.0, { x: xTruss, y: yTruss - 0.14, z: ZC }), M.steel);
  for (let i = 0; i < 20; i++) {
    const z = ZC - 3.5 + i * 0.35;
    const up = i % 2 ? 0.17 : -0.17;
    addPart(ctx, parent, "truss-bar-"+i, G.tube([
      [xTruss,yTruss+0.04+up,z], [xTruss,yTruss+0.04-up,z+0.35],
    ], 0.012, { tubularSegments: 1, radialSegments: 5 }), M.steel);
  }
  // DJI_0278_f4 的扁圆灯笼。顶部、底座和穗子共用一根轴。
  for (const [i, dz] of [-2.16,-0.72,0.72,2.16].entries()) {
    const opts = { x: xTruss, y: yTruss - 0.75, z: ZC + dz, segments: 12 };
    addPart(ctx, parent, "lantern-"+i, G.lathe([
      [0.12,-0.30],[0.27,-0.26],[0.42,-0.14],[0.46,0],[0.42,0.14],[0.27,0.26],[0.12,0.30],
    ], { ...opts, segments: 28 }), M.redLantern);
    addPart(ctx, parent, "hanger-"+i, G.lathe([
      [0.14,0.30],[0.13,0.36],[0.012,0.36],[0.012,0.62],
    ], opts), M.gold);
    addPart(ctx, parent, "tassel-"+i, G.lathe([
      [0.035,-0.94],[0.012,-0.45],[0.115,-0.45],[0.14,-0.30],
    ], opts), M.gold);
  }

  // 2) 门洞内双开不锈钢铁栅门（半开，中间留人车通行口，DJI_0459_f1）
  const xGate = 148.6;
  for (const [side, z0, z1] of [["s", ZC + 1.15, ZC + 3.45], ["n", ZC - 3.45, ZC - 1.15]]) {
    const len = z1 - z0, zm = (z0 + z1) / 2;
    addPart(ctx, parent, `swing-top-${side}`, G.box(0.06, 0.06, len, { x: xGate, y: y0 + 1.72, z: zm }), M.steel);
    addPart(ctx, parent, `swing-mid-${side}`, G.box(0.06, 0.05, len, { x: xGate, y: y0 + 0.92, z: zm }), M.steel);
    addPart(ctx, parent, `swing-bot-${side}`, G.box(0.06, 0.06, len, { x: xGate, y: y0 + 0.14, z: zm }), M.steel);
    const nBars = 15;
    for (let k = 0; k <= nBars; k++) {
      const bz = z0 + (len * k) / nBars;
      addPart(ctx, parent, `swing-bar-${side}-${k}`, G.box(0.035, 1.62, 0.035, { x: xGate, y: y0 + 0.93, z: bz }), M.steel);
    }
    // 门扇上的蓝色安全提示牌
    addPart(ctx, parent, `swing-sign-${side}`, G.box(0.03, 0.36, 1.04, { x: xGate + 0.055, y: y0 + 1.39, z: zm }), side === "n" ? M.boothBlue : M.boothWall);
  }

  // DJI_0458_f2：岗亭在南侧人行道上，后缘留出通道。
  const bx = 141.6, bz = -72.51, bw = 4.2, bd = 2.78;
  addPart(ctx, parent, "booth-s-base", G.box(bw, 0.92, bd, { x: bx, y: y0 + 0.46, z: bz }), M.boothWall);
  addPart(ctx, parent, "booth-s-glass", G.box(bw - 0.12, 1.15, bd - 0.12, { x: bx, y: y0 + 1.48, z: bz }), M.glassDark);
  // 四角立柱
  for (const [ci, [dx, dz]] of [[-1, -1], [-1, 1], [1, -1], [1, 1]].entries()) {
    addPart(ctx, parent, `booth-s-col-${ci}`, G.box(0.14, 1.22, 0.14, {
      x: bx + dx * (bw / 2 - 0.07), y: y0 + 1.48, z: bz + dz * (bd / 2 - 0.07),
    }), M.boothWall);
  }
  // 醒目亮蓝色门楣檐口 + 深灰波形坡顶（DJI_0458_f2 俯视非常明显）
  addPart(ctx, parent, "booth-s-fascia", G.box(bw + 0.55, 0.44, bd + 0.55, { x: bx, y: y0 + 2.28, z: bz }), M.boothBlue);
  addPart(ctx, parent, "booth-s-roof", G.box(bw + 0.72, 0.24, bd + 0.72, { x: bx, y: y0 + 2.60, z: bz }), M.boothRoof);

  for (let i = -2; i <= 2; i++) {
    addPart(ctx, parent, "booth-mullion-"+i, G.box(0.05,1.17,bd, {
      x:bx+i*0.69, y:y0+1.48, z:bz,
    }), M.winFrame);
  }
  for (const i of [-1,0,1]) {
    addPart(ctx, parent, "booth-end-"+i, G.box(bw,1.17,0.05, {
      x:bx,y:y0+1.48,z:bz+i*0.65,
    }), M.winFrame);
  }
  for (let i=0; i<18; i++) {
    addPart(ctx,parent,"booth-rib-"+i,G.box(bw+0.71,0.035,0.035,{
      x:bx,y:y0+2.735,z:bz-1.66+i*0.195,
    }),M.boothRoof);
  }

  // 4) 双道闸 + 行人闸机 + 车牌识别立柱 + 内侧橡胶减速带（校门[8][9] / DJI_0458_f2）
  const xBar = 143.8;
  // 北侧入口道闸（杆向南伸）
  addPart(ctx, parent, "barrier-n-box", G.box(0.36, 1.12, 0.34, { x: xBar, y: y0 + 0.56, z: ZC - 3.15 }), M.darkMetal);
  addPart(ctx, parent, "barrier-n-arm", G.box(0.08, 0.10, 2.85, { x: xBar, y: y0 + 0.92, z: ZC - 1.65 }), M.barrierWhite);
  for (let i = 0; i < 4; i++) {
    addPart(ctx, parent, `barrier-n-red-${i}`, G.box(0.09, 0.105, 0.32, { x: xBar, y: y0 + 0.92, z: ZC - 2.65 + i * 0.65 }), M.barrierRed);
  }
  // 南侧出口道闸（杆向北伸）
  addPart(ctx, parent, "barrier-s-box", G.box(0.36, 1.12, 0.34, { x: xBar, y: y0 + 0.56, z: ZC + 2.95 }), M.darkMetal);
  addPart(ctx, parent, "barrier-s-arm", G.box(0.08, 0.10, 2.85, { x: xBar, y: y0 + 0.92, z: ZC + 1.45 }), M.barrierWhite);
  for (let i = 0; i < 4; i++) {
    addPart(ctx, parent, `barrier-s-red-${i}`, G.box(0.09, 0.105, 0.32, { x: xBar, y: y0 + 0.92, z: ZC + 0.45 + i * 0.65 }), M.barrierRed);
  }
  // 车牌识别摄像立柱 + 不锈钢人行三辊闸（南侧）
  addPart(ctx, parent, "lpr-post-s", G.box(0.24, 1.45, 0.24, { x: xBar - 0.65, y: y0 + 0.72, z: ZC + 3.05 }), M.steel);
  addPart(ctx, parent, "turnstile-s", G.box(0.95, 0.98, 0.32, { x: xBar - 0.85, y: y0 + 0.49, z: ZC + 3.32 }), M.steel);
  addPart(ctx, parent, "lpr-post-n", G.box(0.22, 1.38, 0.22, { x: xBar - 0.55, y: y0 + 0.69, z: ZC - 3.35 }), M.darkMetal);

  // 内侧黑黄橡胶减速带（x=140.6）
  addPart(ctx, parent, "bump-in-base", G.box(0.36, 0.045, 6.8, { x: 140.6, y: y0 + 0.022, z: ZC }), M.darkMetal);
  for (let i = 0; i < 7; i++) {
    addPart(ctx, parent, `bump-in-y-${i}`, G.box(0.37, 0.048, 0.42, { x: 140.6, y: y0 + 0.024, z: ZC - 3.0 + i * 1.0 }), M.yellow);
  }

  // 5) 北侧不锈钢栅栏 + 蓝牌「← 行人、电动车入口」+ 后方白瓷砖红框大公告栏（校门[8][9]）
  // 校门[9] 正对窗时同时看见栏门正面，栏门沿 X，向西接至道闸旁。
  const x0 = 143.98, x1 = 148.52, zF = -80.98;
  for (const y of [0.19,1.51,1.69]) {
    addPart(ctx, parent, "ped-cross-"+y, G.box(x1-x0,0.04,0.04,{
      x:(x0+x1)/2,y:y0+y,z:zF,
    }),M.steel);
  }
  for (let k=0; k<=28; k++) {
    const support = k%14 === 0;
    const radius = support ? 0.038 : 0.014;
    addPart(ctx,parent,"ped-rod-"+k,G.cylinder(radius,radius,support?1.72:1.50,{
      radialSegments: 8, openEnded:true, x:x0+(x1-x0)*k/28,y:y0+(support?0:0.18),z:zF,
    }),M.steel);
  }
  addTextPlane(ctx, parent, "ped-entry-sign", {
    x:145.96,y:y0+1.23,z:zF,w:0.78,h:0.45,facing:"z+",mat:M.signPed,offset:0.06,
  });
  addPart(ctx,parent,"jamb-conduit",G.tube([
    [148.65,0.64,-80.96],[148.65,3.18,-80.96],[152.17,3.18,-80.96],
  ],0.025,{curveType:"catmullrom",tension:0,tubularSegments:6,radialSegments:6}),M.steel);
  // 过道后方红框黑板，沿老灰楼矮墙布置，面向南侧。
  addPart(ctx,parent,"north-board-wall",G.box(3.5,2.30,0.22,{x:143.12,y:1.21,z:-85.72}),M.whiteTile);
  addPart(ctx,parent,"north-board-frame",G.box(3.02,1.41,0.06,{x:143.12,y:1.39,z:-85.57}),M.boardRedFrame);
  addPart(ctx,parent,"north-board-inner",G.box(2.76,1.12,0.04,{x:143.12,y:1.39,z:-85.52}),M.boardBlack);
}

/* ==================== 3. 门外混凝土前庭 + 标识牌 + 东西两侧街面邻楼 ==================== */
function buildEastForecourtAndNeighbors(ctx, parent, M) {
  const y0 = 0.06;

  // 人行道在校门处断开。铺装只到路缘，车道缺口沿旧沥青的四个角补齐。
  function pave(name,polygon,top,repeat,mat){
    const shape=new THREE.Shape(polygon.map(([x,z])=>new THREE.Vector2(x,z)));
    const g=G.prism(shape,top+.09,{y:-.09});
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/repeat,position.getZ(i)/repeat);
    addPart(ctx,parent,name,g,mat);
  }
  const north=[171.383,-80.925],south=[171.094,-74.894];
  pave("east-forecourt",[[154.5,-94],[168.94,-94],[170.08,-80.85],north,south,
    [169.75,-74.82],[166.2,-61],[154.5,-61]],y0,5,M.groundForecourt);
  pave("street-apron",[north,[174.275,-81.105],[174.619,-75.1],south],.055,2,
    material(ctx,"eg-entry-asphalt",{map:COR("../legacy-tex/ground-asphalt.webp"),wrap:"REPEAT",roughness:1}));

  // 门前两条极浅旧黄色停让线（实拍 DJI_0459_f1 非常淡，不再用 4 条亮黄粗线）
  for (let i = 0; i < 2; i++) {
    addPart(ctx, parent, `fore-yline-${i}`, G.box(0.07, 0.006, 11.5, {
      x: 156.8 + i * 2.4, y: y0 + 0.004, z: ZC,
    }), M.yellow);
  }

  // 门外铸钢黑黄减速带（x=161.5，全宽 17m）
  addPart(ctx, parent, "bump-out-base", G.box(0.42, 0.055, 17.2, { x: 161.5, y: y0 + 0.028, z: ZC }), M.darkMetal);
  for (let i = 0; i < 16; i++) {
    addPart(ctx, parent, `bump-out-y-${i}`, G.box(0.43, 0.058, 0.46, {
      x: 161.5, y: y0 + 0.030, z: ZC - 8.1 + i * 1.08,
    }), M.yellow);
  }

  // 门外南侧：2 块蓝色 A 字牌 + 3 块红白竖展板（DJI_0459_f1 实拍）
  const afs = [
    [155.2, ZC + 8.35, M.signAF1],
    [155.2, ZC + 7.45, M.signAF2],
  ];
  for (const [i, [ax, az, mat]] of afs.entries()) {
    addPart(ctx, parent, `aframe-bk-${i}`, G.box(0.06, 1.08, 0.80, { x: ax, y: y0 + 0.56, z: az, rotZ: -0.14 }), M.darkMetal);
    addPart(ctx,parent,"aframe-fc-"+i,G.plane(0.76,1.02,{
      rotY:Math.PI/2, rotZ:-0.14, x:ax+0.042, y:y0+0.554, z:az, uvFlipV:true,
    }),mat);
  }
  for (let i = 0; i < 3; i++) {
    addPart(ctx, parent, `s-board-${i}`, G.box(0.75, 1.18, 0.06, {
      x: 155.1 + i * 0.75, y: y0 + 0.62, z: ZC + 6.95, rotX: 0.14,
    }), i === 0 ? M.redNotice : M.boothWall);
  }

  // 门外北侧：3 块斜立蓝色展板（DJI_0459_f1 / 校门[1]）
  for (let i = 0; i < 3; i++) {
    addPart(ctx, parent, `n-board-${i}`, G.box(0.82, 1.24, 0.06, {
      x: 155.0 + i * 0.82, y: y0 + 0.64, z: ZC - 6.95, rotX: -0.14,
    }), M.boothBlue);
    addPart(ctx,parent,"board-text-"+i,G.plane(0.78,1.19,{
      rotX:-0.14, x:155.0+i*0.82, y:y0+0.647, z:ZC-6.906, uvFlipV:true,
    }),i===1 ? M.signAF2 : M.signAF1);
  }

  // 门外上方黑色架空电缆（高空 3 条 + 街前低位 1 束，DJI_0459_f2 / 校门[0]）
  for (const [i, [cx, cy, sag, rad]] of [
    [158.6, 13.8, 0.35, 0.022],
    [159.4, 14.4, 0.38, 0.020],
    [160.2, 13.2, 0.30, 0.020],
    [162.5, 6.22, 0.23, 0.034],
  ].entries()) {
    addPart(ctx, parent, `street-cable-${i}`, G.tube([
      [cx, cy, ZC - 18], [cx, cy - sag, ZC], [cx, cy, ZC + 18],
    ], rad, { tubularSegments: 20, radialSegments: 5 }), M.cable);
  }

  // ---------- 紧贴校门北侧的街面 4 层粉白瓷砖商住楼（DJI_0458_f1 / DJI_0460_f1 / 校门[0]） ----------
  const nn = group(ctx, "neighbor-north-shop", parent);
  const nnX0 = 146.5, nnX1 = 155.4, nnZ0 = -98.5, nnZ1 = -87.0;
  const nnW = nnX1 - nnX0, nnD = nnZ1 - nnZ0, nnCX = (nnX0 + nnX1) / 2, nnCZ = (nnZ0 + nnZ1) / 2;
  addPart(ctx, nn, "nn-body", G.box(nnW, 13.8, nnD, {
    x: nnCX, y: 6.9, z: nnCZ, uvScale: nnD / 2.0, uvScaleV: 13.8 / 2.0,
  }), M.nbrPinkTile);
  addPart(ctx, nn, "nn-roof-shed", G.box(4.8, 2.2, nnD - 1.2, { x: nnCX + 1.2, y: 14.9, z: nnCZ }), M.nbrBlueRoof);
  for (const [i,fy] of [3.97,7.25,10.47].entries()) {
    const wz = i===1 ? -91.74 : -88.35;
    addPart(ctx,nn,"nn-ac-"+i,G.box(0.38,0.60,0.86,{x:nnX1+0.19,y:fy,z:wz}),M.boothWall);
    addPart(ctx,nn,"nn-vent-"+i,G.cylinder(0.22,0.22,0.042,{
      base:false,x:nnX1+0.398,y:fy,z:wz+0.09,rotZ:Math.PI/2,
    }),M.darkMetal);
  }
  // 东立面红框三层窗 + 底层木门
  for (const [fi, fy] of [5.0, 8.3, 11.5].entries()) {
    for (const [ci, wz] of [-89.8, -94.6].entries()) {
      addRectWin(ctx, nn, `nn-win-${fi}-${ci}`, { x: nnX1, y: fy, z: wz, w: 2.3, h: 1.8, facing: "x+", M, frameMat: M.nbrRedFrame });
    }
  }
  addPart(ctx, nn, "nn-shop-door", G.box(0.12, 2.7, 2.5, { x: nnX1 + 0.04, y: 1.35, z: -89.8 }), M.shutterBrown);
  addPart(ctx, nn, "nn-shop-sign", G.box(0.10, 0.85, 3.2, { x: nnX1 + 0.06, y: 3.1, z: -89.8 }), M.boothWall);

  // ---------- 紧贴校门南侧的街面 3 层红陶砖商住楼（DJI_0458_f1 / DJI_0460_f1 / 校门[0]） ----------
  const ns = group(ctx, "neighbor-south-shop", parent);
  const nsX0 = 146.5, nsX1 = 155.0, nsZ0 = -68.0, nsZ1 = -56.5;
  const nsW = nsX1 - nsX0, nsD = nsZ1 - nsZ0, nsCX = (nsX0 + nsX1) / 2, nsCZ = (nsZ0 + nsZ1) / 2;
  addPart(ctx, ns, "ns-body", G.box(nsW, 10.6, nsD, {
    x: nsCX, y: 5.3, z: nsCZ, uvScale: nsD / 2.4, uvScaleV: 10.6 / 2.4,
  }), M.nbrBrick);
  addPart(ctx, ns, "ns-side-plaster", G.box(nsW - 0.1, 10.4, 0.16, {
    x: nsCX, y: 5.2, z: nsZ0 + 0.04, uvScale: 2.5, uvScaleV: 3.0,
  }), M.nbrPlaster);
  addPart(ctx, ns, "ns-roof-awning", G.box(nsW + 0.4, 0.22, nsD + 0.4, {
    x: nsCX, y: 11.8, z: nsCZ, rotZ: -0.06,
  }), M.nbrAwning);
  for (const [fi, fy] of [4.8, 8.0].entries()) {
    for (const [ci, wz] of [-64.8, -60.2].entries()) {
      addRectWin(ctx, ns, `ns-win-${fi}-${ci}`, { x: nsX1, y: fy, z: wz, w: 2.4, h: 1.65, facing: "x+", M, frameMat: M.darkMetal });
    }
  }
  for (const x of [147,151,154.65]) for (const z of [-67.65,-62.3,-56.9]) {
    const h = 1.14-(x-nsCX)*0.06;
    addPart(ctx,ns,"roof-post-"+x+"-"+z,G.box(0.08,h,0.08,{x,y:10.6+h/2,z}),M.darkMetal);
  }
  // 底层深绿雨棚
  addPart(ctx, ns, "ns-ground-awning", G.box(2.0, 0.14, nsD - 1.0, {
    x: nsX1 + 0.95, y: 2.85, z: nsCZ, rotZ: -0.18,
  }), M.glassDark);
}
