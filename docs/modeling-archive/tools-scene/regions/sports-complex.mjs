// tools/scene/regions/sports-complex.mjs
// 全校实拍复核 02，体育馆、舞台和运动场。估算依据见 docs/photo-rebuild.md。
import { buildHall, buildAnnexOffice, buildStageRig } from "./sports-hall.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { G, place, material, addPart, group } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import {
  makeRng, mergeGeos, organicFoliageGeo, buildBroadleafBatch,
} from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPT = (n) => path.resolve(HERE, "../assets/sports", n);

export const REGION = {
  id: "sports-complex",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [
    "gym",
    "stage",
    "sports-annexes",
    "sports",
  ],
  legacyEdits: [],
  // 站点旧宿舍网格残留了一株穿入东山墙的乔木和一株紧挨第六棵大王椰的重复树。
  // 东侧栏杆转角树由本区按 EYkw4 重建。这两株不在当前 east-dorms 源码里。
  siteClips: [
    ...["bark","leaf-l","leaf-m","leaf-d"].map(part => ({
      node:"dorm-broadleaf-"+part, box:[23,35,-9,1.5,-0.2,13],
    })),
    ...["trunks","shafts","fronds-light","fronds-mid","fronds-dark"].map(part => ({
      node:"dorm-palms-"+part, box:[17,26,-0.2,6.95,-0.2,15],
    })),
  ],
  legacyClips: [
    // 精确裁剪旧操场、南北球场与旧围栏，不触及南侧排球场(z>60)和东侧摇篮碑区(x>92.5)
    { node: "sports-surfaces", box: [-93.0, 93.5, -130.0, -5.0, -0.5, 25.0] },
    // 体育馆东侧南北道北段（z < -1.5，南段归 east-dorms）
    { node: "gym-road", box: [24.0, 33.0, -43.0, -1.4, -0.5, 2.0] },
    // 清理本区域旧低模树木、树坑、路缘、杂项（避开 east-corridor x>91.8 和 grove-dongpo-lake x<-93 / fitness-pit）
    { node: "planting", box: [-97.5, 91.5, -132.0, -2.5, -1.0, 30.0] },
    { node: "tree-pits", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "natural-root-beds", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "raised-curbs", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "raised-walkways", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "ground-audit-details", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "landscape-details", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "plant-audit-groundcover", box: [-97.5, 91.5, -132.0, -2.5, -0.5, 4.0] },
    { node: "entrance", box: [-94.0, 91.5, -45.0, -2.5, -0.5, 2.0] },
  ],
};

/* ---------------- 几何工具 ---------------- */

function worldBox(w, h, d, tileU = 2.0, tileV = tileU, o = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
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

/** 构造贴墙单面矩形板（用于窗、牌匾、宣传栏、门等），自带正向法线 */
function wallPanel(w, h, { x = 0, y = 0, z = 0, facing = "z+" } = {}) {
  const rotMap = { "z+": 0, "z-": Math.PI, "x+": Math.PI / 2, "x-": -Math.PI / 2 };
  const g = new THREE.PlaneGeometry(w, h);
  return place(g, { x, y, z, rotY: rotMap[facing] ?? 0 });
}

/** 水平多边形棱柱（世界坐标 XZ，绝对不翻转 Z，带世界平铺 UV） */
function flatPoly(pts, yBot, yTop, uvScale = 4.0) {
  const n = pts.length;
  const v2 = pts.map(([x, z]) => new THREE.Vector2(x, -z)); // -z 保证 CCW 朝上
  const tris = THREE.ShapeUtils.triangulateShape(v2, []);
  const pos = [];
  const norm = [];
  const uvs = [];

  // 顶面（法线 +Y）
  for (const [a, b, c] of tris) {
    for (const idx of [a, b, c]) {
      const [px, pz] = pts[idx];
      pos.push(px, yTop, pz);
      norm.push(0, 1, 0);
      uvs.push(px / uvScale, pz / uvScale);
    }
  }
  // 侧面
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % n];
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    // 外法线（针对顺时针/逆时针自动保证侧面可见，按双三角形输出）
    const nx = -dz / len, nz = dx / len;
    const q = [
      [x0, yBot, z0, 0, 0],
      [x1, yBot, z1, len / uvScale, 0],
      [x1, yTop, z1, len / uvScale, (yTop - yBot) / uvScale],
      [x0, yTop, z0, 0, (yTop - yBot) / uvScale],
    ];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[k][0], q[k][1], q[k][2]);
      norm.push(nx, 0, nz);
      uvs.push(q[k][3], q[k][4]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/** 构造体育场椭圆跑道（标准两直线+两半圆）轮廓点（逆时针，面向 +Y） */
function stadiumPoints(xL, xR, cz, R, segPerArc = 36) {
  const pts = [];
  // 东半圆：角度从 -pi/2 -> +pi/2（北 -> 东 -> 南）
  for (let i = 0; i <= segPerArc; i++) {
    const a = -Math.PI / 2 + (i / segPerArc) * Math.PI;
    pts.push([xR + Math.cos(a) * R, cz + Math.sin(a) * R]);
  }
  // 西半圆：角度从 +pi/2 -> 3*pi/2（南 -> 西 -> 北）
  for (let i = 0; i <= segPerArc; i++) {
    const a = Math.PI / 2 + (i / segPerArc) * Math.PI;
    pts.push([xL + Math.cos(a) * R, cz + Math.sin(a) * R]);
  }
  return pts;
}

/** 沿开放或闭合折线生成连续水平扁带（如跑道白分道线、草坪边线） */
function ribbonAlong(pts, width, y, closed = false) {
  const n = pts.length;
  const hw = width * 0.5;
  const pos = [], norm = [], uvs = [];
  const count = closed ? n : n - 1;
  let dist = 0;
  for (let i = 0; i < count; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % n];
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const nx = -dz / len, nz = dx / len;
    const p00 = [x0 + nx * hw, y, z0 + nz * hw];
    const p01 = [x0 - nx * hw, y, z0 - nz * hw];
    const p10 = [x1 + nx * hw, y, z1 + nz * hw];
    const p11 = [x1 - nx * hw, y, z1 - nz * hw];
    for (const p of [p00, p10, p11, p00, p11, p01]) {
      pos.push(p[0], p[1], p[2]);
      norm.push(0, 1, 0);
    }
    uvs.push(0, dist, 0, dist + len, 1, dist + len, 0, dist, 1, dist + len, 1, dist);
    dist += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

/** 沿折线生成圆角双层钢管护栏（复刻操场西/北/升旗台围栏特征） */
function buildPipeFence(pts, { baseY = 0.08, height = 0.96, midY = 0.54, step = 2.4, r = 0.026 } = {}) {
  const geos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const total = Math.hypot(bx - ax, bz - az);
    const segs = Math.max(1, Math.round(total / step));
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const xm = (x0 + x1) * 0.5, zm = (z0 + z1) * 0.5;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const rotY = Math.atan2(x1 - x0, z1 - z0);
      // 立柱
      geos.push(G.cylinder(r, r, height, { radialSegments: 7, x: x0, y: baseY, z: z0 }));
      if (i === pts.length - 2 && s === segs - 1) {
        geos.push(G.cylinder(r, r, height, { radialSegments: 7, x: x1, y: baseY, z: z1 }));
      }
      const point = (u,v) => [xm+Math.sin(rotY)*u,baseY+v,zm+Math.cos(rotY)*u];
      const half=len*0.5;
      const pipe=(points,segments=1)=>geos.push(G.tube(points,r,{tubularSegments:segments,radialSegments:6,tension:0}));
      pipe([point(-half,0.26),point(half,0.26)]);
      if (len < 1) {
        pipe([point(-half,height),point(half,height)]);
        continue;
      }
      for(const d of [-1,1]){
        pipe([point(d*half,height),point(d*(half-0.14),height)]);
        pipe([point(d*(half-0.14),height),point(d*(half-0.07),height-0.14),
          point(d*(half-0.14),midY+0.03),point(d*(half-0.29),midY)],6);
      }
      pipe([point(-half+0.14,height),point(half-0.14,height)]);
      pipe([point(-half+0.29,midY),point(half-0.29,midY)]);
    }
  }
  return mergeGeos(geos);
}

/* ---------------- 材质库（自然日光肉眼校准） ---------------- */

function makeMaterials(ctx) {
  return {
    soffit: material(ctx,"spt-soffit",{color:"#d1cbbd",emissive:"#645f58"}),
    window: material(ctx, "spt-window", {color:"#627879",opacity:0.48,doubleSided:true,roughness:0.27}),
    iron: material(ctx, "spt-iron", {color:"#343536",metalness:0.28}),
    alloy: material(ctx, "spt-alloy", {color:"#747876",metalness:0.33}),
    table: material(ctx, "spt-green-table", {color:"#215c50"}),
    timber: material(ctx, "spt-timber", {color:"#905937"}),
    courtGreen: material(ctx, "spt-floor-green", {color:"#568984",roughness:0.56}),
    courtRed: material(ctx, "spt-floor-red", {color:"#ae5754",roughness:0.54}),
    slogan: material(ctx,"spt-slogan",{map:SPT("hall-11.jpeg")}),
    crest: material(ctx, "spt-crest", {map:SPT("hall-7.jpeg")}),
    motto: material(ctx, "spt-motto", {map:SPT("hall-10.jpeg")}),
    gymWall: material(ctx, "spt-gym-wall", { map: SPT("gym_wall.png"), roughness: 0.88 }),
    gymPlinth: material(ctx, "spt-gym-plinth", { map: SPT("gym_plinth.png"), roughness: 0.90 }),
    gymRoof: material(ctx, "spt-gym-roof", { map: SPT("gym_roof.png"), color:"#757173", roughness: 0.86 }),
    gymWinTall: material(ctx, "spt-gym-win-tall", { map: SPT("gym_win_tall.png"), roughness: 0.35, metalness: 0.15 }),
    gymWinHigh: material(ctx, "spt-gym-win-high", { map: SPT("gym_win_high.png"), roughness: 0.55 }),
    gymSignTyk: material(ctx, "spt-gym-sign-tyk", { map: SPT("gym_sign_tyk.png"), roughness: 0.65, wrap: "CLAMP_TO_EDGE" }),
    gymBoardsW: material(ctx, "spt-gym-boards-w", { map: SPT("gym_boards_west.png"), roughness: 0.55, wrap: "CLAMP_TO_EDGE" }),
    gymBoardsE: material(ctx, "spt-gym-boards-e", { map: SPT("gym_boards_east.png"), roughness: 0.55, wrap: "CLAMP_TO_EDGE" }),
    assocSign: material(ctx, "spt-assoc-sign", { map: SPT("assoc_sign.png"), roughness: 0.55, wrap: "CLAMP_TO_EDGE" }),
    refugeSign: material(ctx, "spt-refuge-sign", { map: SPT("refuge_sign.png"), roughness: 0.50, wrap: "CLAMP_TO_EDGE" }),
    stagePaver: material(ctx, "spt-stage-paver", { map: SPT("stage_paver.png"), roughness: 0.85 }),
    flagGranite: material(ctx, "spt-flag-granite", { map: SPT("flag_granite.png"), roughness: 0.38, metalness: 0.08 }),
    chinaFlag: material(ctx, "spt-china-flag", { map: SPT("china_flag.png"), roughness: 0.68, doubleSided: true, wrap: "CLAMP_TO_EDGE" }),
    trackRubber: material(ctx, "spt-track-rubber", { map: SPT("track_rubber.png"), color:"#bcacad", roughness: 0.88 }),
    faded: material(ctx,"spt-old-stripes",{color:"#d9a89b",opacity:0.46}),
    dusty: material(ctx,"spt-dust",{map:SPT("sand_pit.png"),opacity:0.39}),
    trackGrass: material(ctx, "spt-track-grass", { map: SPT("track_grass.png"), color:"#bfc59b", roughness: 0.92 }),
    courtSurface: material(ctx, "spt-court-surf", { map: SPT("court_surface.png"), roughness: 0.80, wrap: "CLAMP_TO_EDGE" }),
    drainGrate: material(ctx, "spt-drain-grate", { map: SPT("drain_grate.png"), roughness: 0.86 }),
    sandPit: material(ctx, "spt-sand-pit", { map: SPT("sand_pit.png"), roughness: 0.95 }),
    concrete: material(ctx, "spt-concrete", {
      map: SPT("concrete_clean.jpg"), normalMap: SPT("concrete_clean_normal.jpg"), normalScale: 0.70,
      roughnessMap: SPT("concrete_clean_roughness.jpg"), color: "#eae8e2", roughness: 1.0, wrap: "REPEAT",
    }),

    whiteClean: material(ctx, "spt-white-clean", { color: "#ecebe4", roughness: 0.80 }),
    stageCeil: material(ctx, "spt-stage-ceil", { color: "#e4e3dc", emissive: "#e8e7e0", emissiveStrength: 0.18, roughness: 0.86 }),
    lightGrey: material(ctx, "spt-light-grey", { color: "#cfd1cc", roughness: 0.82 }),
    midGrey: material(ctx, "spt-mid-grey", { color: "#a5a8a3", roughness: 0.82 }),
    doorGrey: material(ctx, "spt-door-grey", { color: "#b6bcc0", roughness: 0.45, metalness: 0.25 }),
    doorBlue: material(ctx, "spt-door-blue", { color: "#5e869c", roughness: 0.45, metalness: 0.22 }),
    winGreen: material(ctx, "spt-win-green", { map: SPT("annex_win_green.png"), roughness: 0.38, metalness: 0.14 }),
    lineWhite: material(ctx, "spt-line-white", { color: "#f2f4f0", roughness: 0.65 }),
    steelSilver: material(ctx, "spt-steel-silver", { color: "#d4d8dc", roughness: 0.36, metalness: 0.55 }),
    poleWhite: material(ctx, "spt-pole-white", { color: "#e6e8ea", roughness: 0.42, metalness: 0.28 }),
    lampHead: material(ctx, "spt-lamp-head", { color: "#f6f8fa", emissive: "#fff8e8", emissiveStrength: 0.15, roughness: 0.3 }),
    railRedBrown: material(ctx, "spt-rail-redbrown", { color: "#98584c", roughness: 0.52, metalness: 0.30 }),
    hoopBlue: material(ctx, "spt-hoop-blue", { color: "#3d6da8", roughness: 0.42, metalness: 0.32 }),
    hoopOrange: material(ctx, "spt-hoop-orange", { color: "#df602e", roughness: 0.42, metalness: 0.22 }),
    backboardGlass: material(ctx, "spt-bb-glass", { color: "#d8ecee", opacity: 0.55, roughness: 0.18, metalness: 0.1, doubleSided: true }),
    pipeBrown: material(ctx, "spt-pipe-brown", { color: "#7c6252", roughness: 0.58, metalness: 0.30 }),
    sago: material(ctx,"spt-sago",{color:"#466333",doubleSided:true}),
    shrubDark: material(ctx, "spt-shrub-dark", { color: "#4e7c44", roughness: 0.86 }),
    pineBark: material(ctx, "spt-pine-bark", { color: "#725b49", roughness: 0.92 }),
    pineLeafA: material(ctx, "spt-pine-leaf-a", { color: "#487442", roughness: 0.84 }),
    pineLeafB: material(ctx, "spt-pine-leaf-b", { color: "#58864e", roughness: 0.84 }),
    bark: material(ctx, "spt-tree-bark", { color: "#7b6550", roughness: 0.90 }),
    leafA: material(ctx, "spt-leaf-a", { color: "#588b45", roughness: 0.84 }),
    leafB: material(ctx, "spt-leaf-b", { color: "#689a4e", roughness: 0.84 }),
    leafC: material(ctx, "spt-leaf-c", { color: "#4d7d3d", roughness: 0.86 }),
  };
}

/* ---------------- 1. 体育馆屋面、端墙及遮阳格栅 ---------------- */

function buildGymnasium(ctx, parent, M) {
  const x0 = -17.4, x1 = 26.8;
  const zN = -25.4, zS = -1.6;
  const W = x1 - x0; // 44.2m
  const D = zS - zN; // 23.8m
  const cx = (x0 + x1) * 0.5; // 4.7
  const cz = (zN + zS) * 0.5; // -13.5
  const eaveY = 10.35;
  const ridgeY = 11.70;
  buildHall(ctx,parent,M);

  // 缓人字双坡屋顶（脊沿东西向 z = cz，南北两坡各宽 D/2 = 11.9m，坡高 1.35m）
  const halfD = D * 0.5;
  const rise = ridgeY - eaveY;
  const slopeLen = Math.hypot(halfD + 0.35, rise);
  const slopeAng = Math.atan2(rise, halfD);
  const roofThick = 0.24;
  // 南坡 & 北坡屋面板
  addPart(ctx, parent, "gym-roof-south", worldBox(W + 0.2, roofThick, slopeLen, 4.8, 4.8, {
    x: cx, y: eaveY + rise * 0.5 + 0.08, z: cz + halfD * 0.5, rotX: slopeAng,
  }), M.gymRoof);
  addPart(ctx, parent, "gym-roof-north", worldBox(W + 0.2, roofThick, slopeLen, 4.8, 4.8, {
    x: cx, y: eaveY + rise * 0.5 + 0.08, z: cz - halfD * 0.5, rotX: -slopeAng,
  }), M.gymRoof);
  // 从室内仰视为浅色混凝土板底，外部是深色防水层。
  for (const sign of [-1,1]) {
    addPart(ctx,parent,"gym-soffit-"+sign,worldBox(W-0.72,0.038,Math.hypot(halfD,rise),4,4,{
      x:cx,y:eaveY+rise/2-0.075,z:cz+sign*halfD/2,rotX:sign*slopeAng,
    }),M.soffit);
  }
  // 屋脊压条
  addPart(ctx, parent, "gym-roof-ridge", worldBox(W + 0.25, 0.26, 0.55, 4, 1, {
    x: cx, y: ridgeY + 0.10, z: cz,
  }), M.lightGrey);

  // 东西两端人字三角山墙封口（填充 eaveY -> ridgeY 三角形，严丝合缝）
  const gableGeo = (gx) => {
    const s = new THREE.Shape();
    s.moveTo(-halfD, 0);
    s.lineTo(halfD, 0);
    s.lineTo(0, rise + 0.30);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(gx - 0.21, eaveY - 0.04, cz);
    return g;
  };
  addPart(ctx, parent, "gym-gable-west", gableGeo(x0 + 0.21), M.gymWall);
  addPart(ctx, parent, "gym-gable-east", gableGeo(x1 - 0.21), M.gymWall);

  // 南北檐口水平女儿墙压顶
  addPart(ctx, parent, "gym-parapet-s", worldBox(W + 0.36, 0.48, 0.42, 4, 1, { x: cx, y: eaveY + 0.16, z: zS + 0.06 }), M.lightGrey);
  addPart(ctx, parent, "gym-parapet-n", worldBox(W + 0.36, 0.48, 0.42, 4, 1, { x: cx, y: eaveY + 0.16, z: zN - 0.06 }), M.lightGrey);

  // 东西山墙标志性建筑立面：7 组大型水泥凸出竖向遮阳格栅翼板（EV0w4 / Eakw4 / EZ0w4 实拍！）
  const finGeos = [];
  const finCount = 7;
  const finSpan = 13.8; // 居中分布
  const finStep = finSpan / finCount;
  const finY = 5.65, finH = 3.15, finD = 0.88;

  for (const side of [-1, 1]) {
    const wx = side < 0 ? x0 : x1;
    const facing = side < 0 ? "x-" : "x+";
    // 顶部和底部横托梁
    finGeos.push(
      worldBox(finD, 0.20, finSpan + 0.36, 2, 1, { x: wx + side * (finD * 0.5), y: finY + finH * 0.5 + 0.06, z: cz }),
      worldBox(finD, 0.20, finSpan + 0.36, 2, 1, { x: wx + side * (finD * 0.5), y: finY - finH * 0.5 - 0.06, z: cz }),
    );
    // 8 块竖向水泥遮阳翼板（分出 7 个深凹百叶窗口）
    for (let k = 0; k <= finCount; k++) {
      const fz = cz - finSpan * 0.5 + k * finStep;
      finGeos.push(worldBox(finD, finH + 0.16, 0.20, 1.5, 2, { x: wx + side * (finD * 0.5), y: finY, z: fz }));
      if (k < finCount) {
        const wcz = fz + finStep * 0.5;
        // 每个格内 4 片水平混凝土百叶板
        for (let lv = 0; lv < 4; lv++) {
          const ly = finY - finH * 0.36 + lv * (finH * 0.24);
          finGeos.push(worldBox(finD * 0.68, 0.10, finStep - 0.22, 1, 1, { x: wx + side * (finD * 0.34), y: ly, z: wcz }));
        }
      }
    }
    // 山墙两侧竖向通高结构装饰肋柱（放在黑板报之外不遮挡宣传栏）
    for (const pz of [cz - finSpan * 0.5 - 1.55, cz + finSpan * 0.5 + 1.95]) {
      finGeos.push(worldBox(0.32, eaveY - 0.2, 0.42, 2, 2, { x: wx + side * 0.12, y: eaveY * 0.5, z: pz }));
    }
  }
  addPart(ctx, parent, "gym-gable-fins", mergeGeos(finGeos), M.gymWall);

  // 西山墙彩色校园黑板报/宣传栏（EVkw4 / EV0w4，靠南半段墙根，居中于两根肋柱之间）+ 东山墙 3 块蓝色公告牌（EZ0w4）
  addTextPlane(ctx, parent, "gym-west-boards", {
    x: x0 - 0.05, y: 1.95, z: cz + 1.8, w: 11.2, h: 2.45, facing: "x-", mat: M.gymBoardsW, offset: 0.02,
  });
  addTextPlane(ctx, parent, "gym-east-boards", {
    x: x1 + 0.05, y: 1.95, z: cz + 1.5, w: 5.2, h: 1.60, facing: "x+", mat: M.gymBoardsE, offset: 0.02,
  });
}

/* ---------------- 2. 露天舞台（真挖空东西敞开门洞与侧窗、无后门、4 盏挑臂灯+顶广播喇叭）+ 东西两翼实拍小房与贯通楼梯 + 升旗台与南洋杉 ---------------- */

function buildStageAndAnnexes(ctx, parent, M) {
  const cx = 4.7;
  const stX0 = -5.3, stX1 = 14.7; // 宽 20.0m
  const stZN = -37.2, stZS = -25.4; // 深 11.8m
  const stW = stX1 - stX0;
  const stD = stZS - stZN;
  const stCZ = (stZN + stZS) * 0.5;
  const stH = 12.12; // 0426 正面额墙略高于馆檐，假定正面宽 20 m
  const deckY = 1.05; // 实测 ETkpz/EUkpz: 基座高 100cm + 台唇厚约 10cm -> 台面约 1.05m
  const wallT = 0.44; // 实测 EUEpz: 侧壁前柱厚 44cm
  const pierFrontW = 2.45; // 正面台口左右方墩宽（含侧壁）
  const openH = 7.42; // 台口高宽比约 0.47

  // ---------- A) 露天舞台主体 ----------
  // 1) 底层灰色水刷石实心台基（实测高 1.00m）+ 略向外微弧/平齐的浅灰水泥台面（y=1.05）
  addPart(ctx, parent, "stage-deck-base", worldBox(stW, deckY - 0.08, stD, 3.0, 1.2, {
    x: cx, y: (deckY - 0.08) * 0.5, z: stCZ,
  }), M.gymPlinth);
  addPart(ctx, parent, "stage-floor", worldBox(stW - 0.12, 0.16, stD + 0.22, 3.0, 3.0, {
    x: cx, y: deckY - 0.08, z: stCZ - 0.10,
  }), M.lightGrey);

  // 2) 台口正面左右厚实门墩（宽 2.15m，沿 Z 仅占北前缘 2.10m，不堵侧面通道！EUkpz 实测 210cm！）
  const frontPierD = 2.10;
  addPart(ctx, parent, "stage-front-pier-w", worldBox(pierFrontW, openH, frontPierD, 3.0, 3.0, {
    x: stX0 + pierFrontW * 0.5, y: deckY + openH * 0.5, z: stZN + frontPierD * 0.5,
  }), M.gymWall);
  addPart(ctx, parent, "stage-front-pier-e", worldBox(pierFrontW, openH, frontPierD, 3.0, 3.0, {
    x: stX1 - pierFrontW * 0.5, y: deckY + openH * 0.5, z: stZN + frontPierD * 0.5,
  }), M.gymWall);

  // 3) 舞台西侧墙（x = stX0 + 0.22，真挖空：靠北 1.20m×2.10m 敞开通道门洞 + 往南 2 扇透光大格窗！绝不堵楼梯！）
  //    Z 分布（从北到南，总长 stZN+2.10=-35.10 到 stZS=-25.40 共 9.70m）：
  //      - [-35.10, -33.90] (宽 1.20m)：敞开通道门洞（y = deckY .. deckY+2.10 空洞！上方 y = deckY+2.10..deckY+openH 封墙）
  //      - [-33.90, -32.75] (宽 1.05m)：窗间实心墙柱（全高）
  //      - [-32.75, -31.15] (宽 1.60m)：北透光大窗（窗台 y=deckY..deckY+1.05 实墙；窗洞 y=deckY+1.05..deckY+3.65；窗上实墙）
  //      - [-31.15, -30.00] (宽 1.15m)：窗间实心墙柱（全高）
  //      - [-30.00, -28.45] (宽 1.55m)：南透光大窗（窗台+窗洞+窗上实墙）
  //      - [-28.45, -25.40] (宽 3.05m)：后段实心墙（接体育馆北墙）
  const wx = stX0 + wallT * 0.5;
  const wWallParts = [];
  const wFrameParts = [];
  const addWallStrip = (arr, x, y0, y1, z0, z1) => {
    if (y1 - y0 < 0.02 || z1 - z0 < 0.02) return;
    arr.push(worldBox(wallT, y1 - y0, z1 - z0, 3.0, 3.0, {
      x, y: (y0 + y1) * 0.5, z: (z0 + z1) * 0.5,
    }));
  };
  const topY = deckY + openH;
  // 门洞上方过梁墙
  addWallStrip(wWallParts, wx, deckY + 2.10, topY, -35.10, -33.90);
  // 窗间全高墙柱
  addWallStrip(wWallParts, wx, deckY, topY, -33.90, -32.75);
  addWallStrip(wWallParts, wx, deckY, topY, -31.15, -30.00);
  addWallStrip(wWallParts, wx, deckY, topY, -28.45, stZS);
  // 2 扇透光大窗上下墙 + 窗框细格条（真正镂空可透视外面篮球场和体育协会小房！）
  for (const [wz0, wz1] of [[-32.75, -31.15], [-30.00, -28.45]]) {
    addWallStrip(wWallParts, wx, deckY, deckY + 1.05, wz0, wz1);
    addWallStrip(wWallParts, wx, deckY + 3.65, topY, wz0, wz1);
    const wcz = (wz0 + wz1) * 0.5, ww = wz1 - wz0;
    // 细钢窗框（外框 + 2 竖棂 + 2 横棂，镂空透光）
    wFrameParts.push(
      G.box(0.08, 0.06, ww, { x: wx, y: deckY + 1.08, z: wcz }),
      G.box(0.08, 0.06, ww, { x: wx, y: deckY + 3.62, z: wcz }),
      G.box(0.08, 2.60, 0.06, { x: wx, y: deckY + 2.35, z: wz0 + 0.03 }),
      G.box(0.08, 2.60, 0.06, { x: wx, y: deckY + 2.35, z: wz1 - 0.03 }),
      G.box(0.06, 2.56, 0.04, { x: wx, y: deckY + 2.35, z: wcz }),
      G.box(0.06, 0.04, ww, { x: wx, y: deckY + 2.05, z: wcz }),
      G.box(0.06, 0.04, ww, { x: wx, y: deckY + 2.85, z: wcz }),
    );
  }
  addPart(ctx, parent, "stage-wall-w-open", mergeGeos(wWallParts), M.gymWall);
  addPart(ctx, parent, "stage-wall-w-winframes", mergeGeos(wFrameParts), M.midGrey);

  // 4) 舞台东侧墙（x = stX1 - 0.22，真挖空：靠北 [-35.10, -33.70] 宽 1.40m×高 2.15m 敞开通道门洞直通东楼梯！往南两扇方形防盗内窗）
  const ex = stX1 - wallT * 0.5;
  const eWallParts = [];
  addWallStrip(eWallParts, ex, deckY + 2.15, topY, -35.10, -33.70); // 东敞开门洞上方封墙
  addWallStrip(eWallParts, ex, deckY, topY, -33.70, stZS); // 东侧门洞往南整段实墙（贴纯白小屋）
  addPart(ctx, parent, "stage-wall-e-open", mergeGeos(eWallParts), M.gymWall);
  // 东内壁门洞往南 2 扇深色防盗格内窗（ET0w4 实拍！）
  addPart(ctx, parent, "stage-wall-e-innerwins", mergeGeos([
    wallPanel(1.30, 1.30, { x: ex - wallT * 0.5 - 0.02, y: deckY + 1.85, z: -31.8, facing: "x-" }),
    wallPanel(1.30, 1.30, { x: ex - wallT * 0.5 - 0.02, y: deckY + 1.85, z: -29.2, facing: "x-" }),
  ]), M.winGreen);

  // 5) 舞台后墙（整面白灰墙，按 DJI_0426_f1 / ET0w4 实拍——没有后门！）
  addPart(ctx, parent, "stage-back-wall", worldBox(stW - wallT * 2, openH, 0.55, 3.2, 3.2, {
    x: cx, y: deckY + openH * 0.5, z: stZS - 0.28,
  }), M.whiteClean);
  buildStageRig(ctx,parent,M,topY,deckY);

  // 额墙与平顶，横向灯架悬在顶板下方。
  addPart(ctx, parent, "stage-top-fascia", worldBox(stW + 0.12, stH - topY, stD + 0.12, 3.5, 2.5, {
    x: cx, y: topY + (stH - topY) * 0.5, z: stCZ,
  }), M.gymWall);
  const ceilBeams = [
    worldBox(stW - wallT * 2, 0.08, stD - 0.4, 3, 3, { x: cx, y: topY - 0.02, z: stCZ }),
  ];
  addPart(ctx, parent, "stage-ceiling-beams", mergeGeos(ceilBeams), M.stageCeil);
  addPart(ctx, parent, "stage-roof", worldBox(stW - 0.3, 0.22, stD - 0.3, 4.5, 4.5, {
    x: cx, y: stH + 0.08, z: stCZ,
  }), M.gymRoof);

  // 台口顶缘 4 组斜拉长挑臂照明灯杆 + 顶女儿墙 5 个校园广播大喇叭（DJI_0426_f1 / EUkpz 实拍！）
  const spotGeos = [];
  for (let i = 0; i < 4; i++) {
    const sx = cx - 6.0 + i * 4.0;
    spotGeos.push(
      G.box(0.10, 0.10, 1.55, { x: sx, y: topY + 0.16, z: stZN - 0.72, rotX: 0.16 }),
      G.box(0.34, 0.16, 0.24, { x: sx, y: topY + 0.04, z: stZN - 1.44, rotX: 0.45 }),
      G.tube([[sx, stH - 0.15, stZN - 0.06], [sx, topY + 0.14, stZN - 1.38]], 0.018, { tubularSegments: 3, radialSegments: 5 }),
    );
  }
  for (let h = 0; h < 5; h++) {
    const hx = cx - 8.2 + h * 4.1;
    spotGeos.push(
      G.cylinder(0.03, 0.03, 0.45, { x: hx, y: stH, z: stZN + 0.20, radialSegments: 6 }),
      G.cylinder(0.20, 0.06, 0.32, { x: hx, y: stH + 0.42, z: stZN + 0.06, rotX: -Math.PI * 0.42, radialSegments: 10 }),
    );
  }
  addPart(ctx, parent, "stage-spotlights-horns", mergeGeos(spotGeos), M.steelSilver);

  // 舞台东西外墙上部各 **2 扇** 凸出混凝土百叶通气窗（BTVB1 / EZUw4 / EUkpz 实拍精确数量：2 扇！）
  const sideLouverGeos = [];
  const sideLouverBacks = [];
  for (const side of [-1, 1]) {
    const sx = side < 0 ? stX0 : stX1;
    const facing = side < 0 ? "x-" : "x+";
    for (const lz of [-33.0, -30.0]) {
      sideLouverBacks.push(wallPanel(1.95, 1.45, { x: sx + side * 0.08, y: topY + 1.18, z: lz, facing }));
      for (let lv = 0; lv < 5; lv++) {
        sideLouverGeos.push(worldBox(0.32, 0.08, 1.98, 1, 1, {
          x: sx + side * 0.16, y: topY + 0.58 + lv * 0.30, z: lz,
        }));
      }
    }
  }
  addPart(ctx, parent, "stage-side-louvers", mergeGeos(sideLouverGeos), M.gymWall);
  addPart(ctx, parent, "stage-side-louver-backs", mergeGeos(sideLouverBacks), M.gymWinHigh);

  // ---------- B) 舞台西侧唯一实拍楼梯（贴舞台西外墙，由南往北上平台，直通西敞开门洞！EUkpz 红字尺寸 1:1！） ----------
  // 紧贴 x ∈ [-6.60, -5.30]（宽 1.30m）：
  //   - 南段 z ∈ [-33.10, -31.24]（长 1.86m）：6 级踏步由南向北步步升高（y: 0.14 -> 1.05m），西侧带斜三角形实心灰栏板
  //   - 北段平台 z ∈ [-35.10, -33.10]（长 2.00m）：顶面 y = 1.05m 齐平舞台台面，正对西壁敞开门洞 [-35.10, -33.90]！
  //   - 平台西侧与北侧加 0.90m 高灰白实心护栏半墙（EUEpz 透过门洞可见的矮挡墙！）
  const wStairGeos = [];
  const wStairW = 1.30, wStairCX = stX0 - wStairW * 0.5;
  for (let s = 0; s < 6; s++) {
    const sh = 0.14 + (s + 1) * ((deckY - 0.14) / 6);
    const sz = -31.38 - s * 0.305; // 从南 (-31.38) 向北 (-32.88) 升高
    wStairGeos.push(worldBox(wStairW, sh, 0.32, 1.5, 1.0, { x: wStairCX, y: sh * 0.5, z: sz }));
  }
  // 顶部平台（精确对接西壁敞开门洞 [-35.10, -33.90]！）
  wStairGeos.push(worldBox(wStairW, deckY, 2.05, 2.0, 1.0, { x: wStairCX, y: deckY * 0.5, z: -34.08 }));
  // 平台北侧封边半墙（齐平舞台前墩）+ 西侧护栏半墙 + 南段斜边栏板（用多段阶梯式近似干净斜坡，无穿模）
  wStairGeos.push(worldBox(wStairW, 0.92, 0.18, 1.5, 1.0, { x: wStairCX, y: deckY + 0.46, z: -35.02 }));
  wStairGeos.push(worldBox(0.18, 0.92, 2.05, 1.5, 1.0, { x: stX0 - wStairW + 0.09, y: deckY + 0.46, z: -34.08 }));
  // 西侧斜三角栏板（随踏步从南向北平滑升高，厚 0.18m）
  const wCheekShape = new THREE.Shape();
  wCheekShape.moveTo(0, 0);
  wCheekShape.lineTo(1.86, 0);
  wCheekShape.lineTo(1.86, deckY + 0.92);
  wCheekShape.lineTo(0, 0.55);
  wCheekShape.closePath();
  const wCheekG = new THREE.ExtrudeGeometry(wCheekShape, { depth: 0.18, bevelEnabled: false });
  wCheekG.rotateY(Math.PI / 2); // +X -> -Z（即从南向北升高！）
  wCheekG.translate(stX0 - wStairW, 0.08, -31.22);
  addPart(ctx, parent, "stage-west-stairs", mergeGeos(wStairGeos), M.gymPlinth);
  addPart(ctx, parent, "stage-west-stair-cheek", wCheekG, M.gymWall);

  // ---------- C) 舞台东侧真实结构：纯白小屋紧贴舞台东墙 + 唯一一条由东向西上舞台的楼梯（夹在纯白小屋北墙与操场斜三角白栏板之间）+ 东平顶小房 ----------
  // 1) 东侧纯白小屋（紧贴舞台东外墙 x=14.7，X∈[14.7, 19.6] 宽 4.9m，Z∈[-33.6, -25.4] 深 8.2m，H=4.25m；北墙纯白光洁无窗无多余楼梯！）
  const whX0 = stX1, whX1 = 19.6, whZN = -33.6, whZS = -25.4, whH = 4.25;
  addPart(ctx, parent, "annex-e-whitehouse", worldBox(whX1 - whX0, whH, whZS - whZN, 3, 3, {
    x: (whX0 + whX1) * 0.5, y: whH * 0.5, z: (whZN + whZS) * 0.5,
  }), M.whiteClean);
  addPart(ctx, parent, "annex-e-wh-roof", worldBox(whX1 - whX0 + 0.28, 0.20, whZS - whZN + 0.28, 3, 3, {
    x: (whX0 + whX1) * 0.5, y: whH + 0.08, z: (whZN + whZS) * 0.5,
  }), M.midGrey);
  // 纯白小屋东立面（x=19.6）：上部大白框防盗方窗 + 紧贴东平顶小房北墙外侧转角的低矮蓝色铁皮小门（BTVB1 / EZUw4 1:1 实拍！）
  addPart(ctx, parent, "annex-e-wh-east-win", wallPanel(1.55, 1.55, {
    x: whX1 + 0.04, y: 2.95, z: -31.8, facing: "x+",
  }), M.winGreen);
  addPart(ctx, parent, "annex-e-wh-blue-door", worldBox(0.10, 1.38, 0.86, 1, 1.5, {
    x: whX1 + 0.03, y: 0.72, z: -30.25,
  }), M.doorBlue);

  // 2) 舞台东侧唯一室外楼梯（由东向西攀升！夹在纯白小屋北墙 z=-33.6 与操场北侧斜三角白栏板 z=-35.15 之间，直通东壁敞开门洞 [-35.10, -33.70]！）
  //    实测 ETkpz 红字尺寸：下斜坡长 230cm + 顶平台长 136cm = 总长 3.66m（x ∈ [14.70, 18.36]），栏板顶高 1.95m（台面 1.05 + 护栏 0.90）
  const eStairGeos = [];
  const eStairZ0 = -35.15, eStairZ1 = whZN; // 宽 1.55m，严密卡在敞开门洞与纯白小屋北墙之间
  const eStairW = eStairZ1 - eStairZ0;
  const eStairCZ = (eStairZ0 + eStairZ1) * 0.5;
  // 东段 6 级水泥踏步（从东 x=18.25 向西 x=16.05 步步升高）
  for (let s = 0; s < 6; s++) {
    const sh = 0.14 + (s + 1) * ((deckY - 0.14) / 6);
    const sx = 18.36 - (s+0.5) * 2.30/6;
    eStairGeos.push(worldBox(2.30/6, sh, eStairW, 1.5, 1.0, { x: sx, y: sh * 0.5, z: eStairCZ }));
  }
  // 西段平台（x ∈ [14.70, 16.08]，长 1.38m，顶面 y=1.05 严丝合缝通向东壁敞开门洞！）
  eStairGeos.push(worldBox(1.36, deckY, eStairW, 1.5, 1.0, { x: 15.38, y: deckY * 0.5, z: eStairCZ }));
  addPart(ctx, parent, "stage-east-stairs", mergeGeos(eStairGeos), M.gymPlinth);

  // 操场北侧标志性纯白斜三角形实心栏板墙（ETkpz / BSVB1 / DJI_0426_f1 1:1 轮廓！）
  const eCheekShape = new THREE.Shape();
  eCheekShape.moveTo(0, 0);          // 西底角 x = 14.70
  eCheekShape.lineTo(3.66, 0);       // 东底角 x = 18.36
  eCheekShape.lineTo(3.66, 0.72);    // 东起坡矮墙端
  eCheekShape.lineTo(1.36, 1.92);    // 斜坡顶折点（实测水平平台长 136cm！）
  eCheekShape.lineTo(0, 1.92);       // 西接舞台东壁
  eCheekShape.closePath();
  const eCheekG = new THREE.ExtrudeGeometry(eCheekShape, { depth: 0.22, bevelEnabled: false });
  eCheekG.translate(stX1, 0.08, eStairZ0 - 0.11);
  addPart(ctx, parent, "stage-east-stair-cheek", eCheekG, M.whiteClean);

  // 3) 东侧暖灰白平顶小房（紧贴纯白小屋东墙与体育馆北墙，X∈[19.6, 23.6] 宽 4.0m，Z∈[-29.6, -25.4] 深 4.2m，H=3.35m；体育馆最东一整跨底层窗完全敞露！）
  const aeX0 = whX1, aeX1 = 23.6, aeZN = -29.6, aeZS = -25.4, aeH = 3.35;
  const aeCX = (aeX0 + aeX1) * 0.5, aeCZ = (aeZN + aeZS) * 0.5;
  addPart(ctx, parent, "annex-e-main", worldBox(aeX1 - aeX0, aeH, aeZS - aeZN, 3.0, 2.5, { x: aeCX, y: aeH * 0.5, z: aeCZ }), M.gymWall);
  addPart(ctx, parent, "annex-e-main-roof", worldBox(aeX1 - aeX0 + 0.36, 0.24, aeZS - aeZN + 0.36, 3, 3, { x: aeCX, y: aeH + 0.10, z: aeCZ }), M.lightGrey);
  // 东平顶小房北立面（BSVB1 1:1！靠西紧贴纯白小屋处是紧闭浅灰双开铁门，靠东是绿框防盗窗！）
  addPart(ctx, parent, "annex-e-door-n", worldBox(1.32, 2.18, 0.10, 1.5, 2, { x: aeX0 + 0.85, y: 1.12, z: aeZN - 0.03 }), M.doorGrey);
  addPart(ctx, parent, "annex-e-door-seam", worldBox(0.04, 2.18, 0.12, 1, 1, { x: aeX0 + 0.85, y: 1.12, z: aeZN - 0.04 }), M.midGrey);
  addPart(ctx, parent, "annex-e-win-n", wallPanel(1.55, 1.45, { x: aeX1 - 1.35, y: 1.65, z: aeZN - 0.04, facing: "z-" }), M.winGreen);

  // ---------- D) 西侧小房子（体育协会，X∈[-16.2, -5.3], Z∈[-30.0, -25.4], H=3.55m，避让西楼梯通道！） ----------
  const awX0 = -16.2, awX1 = stX0, awZN = -30.0, awZS = -25.4;
  const awW = awX1 - awX0, awD = awZS - awZN, awH = 3.55;
  const awCX = (awX0 + awX1) * 0.5, awCZ = (awZN + awZS) * 0.5;
  buildAnnexOffice(ctx,parent,M);
  addPart(ctx, parent, "annex-w-roof", worldBox(awW + 0.42, 0.24, awD + 0.42, 3, 3, { x: awCX, y: awH + 0.10, z: awCZ }), M.lightGrey);

  // 西小房北立面：「合浦师范学校 体育协会」金色牌匾 + 6 块俱乐部牌 + 紧闭灰色双开门（EcGFOC / DJI_0426_f1 1:1！）
  addTextPlane(ctx, parent, "annex-w-assoc-door", {
    x: -11.4, y: 1.54, z: awZN - 0.04, w: 3.25, h: 3.08, facing: "z-", mat: M.assocSign, offset: 0.02,
  });
  // 左右两扇绿框防盗格窗 + 西立面绿框窗（EV0w4 / Ea0w4）
  const awWins = [
    wallPanel(1.45, 1.50, { x: -14.35, y: 1.88, z: awZN - 0.04, facing: "z-" }),
    wallPanel(1.45, 1.50, { x: -8.15, y: 1.88, z: awZN - 0.04, facing: "z-" }),
    wallPanel(1.65, 1.50, { x: awX0 - 0.04, y: 1.88, z: awCZ + 0.2, facing: "x-" }),
  ];
  addPart(ctx, parent, "annex-w-wins", mergeGeos(awWins), M.winGreen);
  // 西北转角蓝底白字「防震减灾避难场所」牌 + 白色雨水管（EV0w4 实拍）
  addTextPlane(ctx, parent, "annex-w-refuge-n", {
    x: awX0 + 0.55, y: 2.72, z: awZN - 0.04, w: 0.72, h: 0.72, facing: "z-", mat: M.refugeSign, offset: 0.02,
  });
  addPart(ctx, parent, "annex-w-pipe", G.cylinder(0.055, 0.055, awH, {
    radialSegments: 8, x: awX0 - 0.08, y: 0.06, z: awZN + 0.18,
  }), M.whiteClean);
  // 西小房西窗前的标志性大圆球灌木（紧贴西小房西壁，不侵占主校道！）
  addPart(ctx, parent, "annex-w-bush", organicFoliageGeo(1.18, {
    x: awX0 - 0.75, y: 0.92, z: awCZ + 0.35, scaleX: 0.95, scaleY: 0.85, scaleZ: 1.25, amp: 0.22, seed: 6101, detail: 2,
  }), M.shrubDark);

  // ---------- E) 舞台东西两翼浅米白方砖平台 + 台前淡红方砖边带 + 东侧不锈钢垃圾桶 ----------
  addPart(ctx, parent, "stage-paver-west", worldBox(12.2, 0.14, 9.8, 2.4, 2.4, {
    x: -11.3, y: 0.07, z: -34.8,
  }), M.stagePaver);
  addPart(ctx, parent, "stage-paver-east", worldBox(12.2, 0.14, 10.2, 2.4, 2.4, {
    x: 20.8, y: 0.07, z: -34.6,
  }), M.stagePaver);
  // 舞台前沿与跑道之间淡砖红色铺砖镶边带（DJI_0426_f1 / ETkpz 实拍！）
  addPart(ctx, parent, "stage-front-redpave", worldBox(20.0, 0.142, 2.60, 2.0, 1.5, {
    x: 4.7, y: 0.071, z: -38.48,
  }), M.flagGranite);
  // 东侧方砖广场标志性不锈钢立式垃圾桶（BTVB1 / EZUw4 实拍！）
  addPart(ctx, parent, "stage-east-bin", mergeGeos([
    G.cylinder(0.024, 0.024, 1.32, { x: 20.8, y: 0.14, z: -37.0, radialSegments: 8 }),
    G.cylinder(0.024, 0.024, 1.32, { x: 20.8, y: 0.14, z: -36.4, radialSegments: 8 }),
    G.box(0.05, 0.05, 0.64, { x: 20.8, y: 1.46, z: -36.7 }),
    G.box(0.28, 0.54, 0.48, { x: 20.8, y: 0.58, z: -36.7 }),
  ]), M.steelSilver);

  // ---------- F) 三层暗红花岗岩方形升旗台 + 18m 银白旗杆 + 飘扬五星红旗 + 低护栏 + 标志性南洋杉 ----------
  const fx = -13.6, fz = -37.2;
  const fBaseY = 0.14;
  addPart(ctx, parent, "flag-tier-1", worldBox(4.70, 0.19, 4.70, 1.8, 0.6, { x: fx, y: fBaseY + 0.095, z: fz }), M.flagGranite);
  addPart(ctx, parent, "flag-tier-2", worldBox(3.86, 0.19, 3.86, 1.8, 0.6, { x: fx, y: fBaseY + 0.285, z: fz }), M.flagGranite);
  addPart(ctx, parent, "flag-tier-3", worldBox(3.04, 0.20, 3.04, 1.8, 0.6, { x: fx, y: fBaseY + 0.480, z: fz }), M.flagGranite);
  const poleH = 18.2;
  const poleTopY = fBaseY + 0.58 + poleH;
  addPart(ctx, parent, "flag-pole", G.cylinder(0.055, 0.115, poleH, {
    radialSegments: 12, x: fx, y: fBaseY + 0.58, z: fz,
  }), M.steelSilver);
  addPart(ctx, parent, "flag-finial", G.sphere(0.11, { x: fx, y: poleTopY + 0.06, z: fz }), M.hoopOrange);
  const flagG = new THREE.PlaneGeometry(2.4, 1.6, 10, 4);
  const fPos = flagG.getAttribute("position");
  const fUv = flagG.getAttribute("uv");
  for (let i = 0; i < fPos.count; i++) {
    const px = fPos.getX(i);
    const t = (px + 1.2) / 2.4;
    const wave = Math.sin(t * Math.PI * 2.2) * 0.14 * t;
    fPos.setZ(i, wave);
    fUv.setX(i, 1.0 - fUv.getX(i));
  }
  flagG.computeVertexNormals();
  addPart(ctx, parent, "china-flag", place(flagG, {
    x: fx - 1.22, y: poleTopY - 0.92, z: fz, rotY: 0.18,
  }), M.chinaFlag);

  // 升旗台西侧暗红棕色圆角低护栏（贴着主校道东缘 x=-17.35，留中间通道缺口）
  addPart(ctx, parent, "flag-rail-n", buildPipeFence([
    [-17.35, -39.5], [-17.35, -33.2],
  ], { baseY: 0.14, height: 0.86, midY: 0.46, step: 2.1, r: 0.022 }), M.railRedBrown);
  addPart(ctx, parent, "flag-rail-s", buildPipeFence([
    [-17.35, -31.2], [-17.35, -25.4],
  ], { baseY: 0.14, height: 0.86, midY: 0.46, step: 2.0, r: 0.022 }), M.railRedBrown);
  addPart(ctx, parent, "flag-stand", mergeGeos([
    G.cylinder(0.025, 0.025, 1.48, { x: -17.30, y: 0.14, z: -37.8, radialSegments: 8 }),
    G.cylinder(0.025, 0.025, 1.48, { x: -17.30, y: 0.14, z: -36.9, radialSegments: 8 }),
    G.box(0.06, 0.56, 0.90, { x: -17.30, y: 1.25, z: -37.35 }),
  ]), M.steelSilver);

  // 标志性极高大南洋杉（升旗台南偏东 (-11.2, -33.6)，高 19.5m）
  buildLandmarkAraucaria(ctx, parent, "stage-landmark-pine", -11.2, -33.6, 0.14, 19.5, M);
}

/** 构造标志性高大南洋杉/塔松（分层轮生向外舒展枝簇，绝非单调圆锥） */
function buildLandmarkAraucaria(ctx, parent, name, x, z, baseY, totalH, M) {
  const rng = makeRng(6201);
  // 挺直微收的深褐主干
  addPart(ctx, parent, `${name}-trunk`, G.cylinder(0.10, 0.34, totalH * 0.94, {
    radialSegments: 10, x, y: baseY, z,
  }), M.pineBark);

  const layerA = [], layerB = [];
  const branchesGeo = [];
  const tiers = 20;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1); // 0 bottom -> 1 top
    const ty = baseY + 3.1 + f * (totalH - 3.6);
    const tierR = ((1-f*0.89)*2.68+0.33) * (0.96+0.12*Math.sin(t*1.8));
    const branches = Math.max(5, Math.round(9 - f * 4));
    const phase = t * 0.72;
    for (let b = 0; b < branches; b++) {
      const a = phase + (b / branches) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const dist = tierR * (0.58 + rng() * 0.28);
      const bx = x + Math.cos(a) * dist;
      const bz = z + Math.sin(a) * dist;
      branchesGeo.push(G.tube([[x,ty-0.24,z],[bx,ty,bz]],0.049-f*0.026,{radialSegments:5,tubularSegments:1}));
      const blobR = (0.72 - f * 0.38) * (0.85 + rng() * 0.32);
      const g = organicFoliageGeo(blobR, {
        x: bx, y: ty + (rng() - 0.5) * 0.28, z: bz,
        scaleX: 1.25, scaleY: 0.70, scaleZ: 1.25, amp: 0.42, seed: 6300 + t * 31 + b * 7, detail: 1,
      });
      (t % 2 === 0 ? layerA : layerB).push(g);
    }
    // 中心过渡层
    layerA.push(organicFoliageGeo(tierR * 0.38, {
      x, y: ty + 0.15, z, scaleX: 1.0, scaleY: 0.48, scaleZ: 1.0, amp: 0.22, seed: 6800 + t, detail: 1,
    }));
  }
  // 树顶尖梢
  layerB.push(organicFoliageGeo(0.52, {
    x, y: baseY + totalH - 0.1, z, scaleX: 0.7, scaleY: 1.6, scaleZ: 0.7, amp: 0.20, seed: 6999, detail: 1,
  }));
  addPart(ctx,parent,`${name}-branches`,mergeGeos(branchesGeo),M.pineBark);
  addPart(ctx, parent, `${name}-leaf-a`, mergeGeos(layerA), M.pineLeafA);
  addPart(ctx, parent, `${name}-leaf-b`, mergeGeos(layerB), M.pineLeafB);
}

/* ---------------- 3. 运动场、投掷圈与沿线设施 ---------------- */

function buildSportsTrackAndField(ctx, parent, M) {
  // 精确对齐旧 GLB (X:[-85.0, 92.0], Z:[-127.5, -40.5]) & 标注总图 (177m × 87m) & east-corridor 东弧护栏
  const xL = -41.5, xR = 48.5; // 直道长 90.0m
  const cz = -84.0;
  const cx = (xL + xR) * 0.5; // 3.5
  const R_out = 43.5; // 总宽 87.0m (Z∈[-127.5, -40.5])
  const laneW = 1.24;
  const lanes = 6;
  const R_in = R_out - laneW * lanes; // 36.06m

  // 1) 整个田径场底层红色塑胶垫（外轮廓 177×87m，y_top = 0.125）——两头半圆自然露出大片红塑胶！
  const outerPts = stadiumPoints(xL, xR, cz, R_out, 38);
  addPart(ctx, parent, "track-rubber-base", flatPoly(outerPts, 0.0, 0.125, 6.0), M.trackRubber);

  // 0318/0972 可见褪色的分道线。未见球场中圈、禁区或贯通白线。
  const lines = [];
  for(let i=0;i<=lanes;i++) {
    lines.push(ribbonAlong(stadiumPoints(xL,xR,cz,R_in+i*laneW-0.07,64),0.044,0.136,true));
  }
  addPart(ctx,parent,"worn-lanes",mergeGeos(lines),M.faded);
  const halfGrass = R_in-0.16;
  addPart(ctx,parent,"soccer-turf",worldBox(xR-xL,0.052,halfGrass*2,10.3,9.7,{
    x:cx,y:0.139,z:cz,
  }),M.trackGrass);

  // 0437_f4、0318_f4、BVE50：西弧内侧是两块扇形草皮，中间留一条红色通道。
  for (const side of [-1,1]) {
    const patch = [[xL-7.2,cz+side*0.86]];
    for (let i=0;i<=24;i++) {
      const a=0.024+i*0.51/24;
      patch.push([xL-halfGrass*Math.cos(a),cz+side*halfGrass*Math.sin(a)]);
    }
    addPart(ctx,parent,"grass-sector-"+side,flatPoly(patch,0.11,0.159,8.9),M.trackGrass);
  }

  // BVU50 可见白色门框和斜撑，未挂网。横管以中点为基准，避免旋转后偏移半根。
  const frames=[];
  function tube(a,b,r=0.046) {
    frames.push(G.tube([a,b],r,{radialSegments:8,tubularSegments:1}));
  }
  for(const [x,d] of [[xL,-1],[xR,1]]) {
    const rear=x+d*1.72;
    for (const z of [cz-3.66,cz+3.66]) {
      tube([x,0.15,z],[x,2.6,z],0.058);
      tube([x,2.58,z],[rear,0.18,z],0.036);
      tube([x,0.18,z],[rear,0.18,z],0.038);
    }
    tube([x,2.6,cz-3.71],[x,2.6,cz+3.71],0.058);
    tube([rear,0.18,cz-3.66],[rear,0.18,cz+3.66],0.038);
  }
  addPart(ctx,parent,"soccer-frames",mergeGeos(frames),M.poleWhite);

  // 0437_f4 与 0967_f4：两处沙坑都在西半圆，长边南北向。
  // BU050 注记 6×3、离草边 1 m、端距 4 m。东半圆 0458_f3 只有散沙磨斑。
  const dust = [];
  const rng=makeRng(4583);
  function scuff(x,z,rx,rz) {
    const pts = Array.from({length:60},(_,i)=>{
      const a=i*2*Math.PI/60, f=0.78+rng()*0.32;
      return [x+rx*f*Math.cos(a),z+rz*f*Math.sin(a)];
    });
    dust.push(flatPoly(pts,0.119,0.133,3.6));
    for (let i=0;i<36;i++) {
      const a=i*Math.PI/18, k=1.13+rng()*0.33;
      const size=0.044+rng()*0.096;
      dust.push(G.cylinder(size,size,0.007,{x:x+Math.cos(a)*rx*k,y:0.122,z:z+Math.sin(a)*rz*k,radialSegments:5}));
    }
  }
  for (const d of [-1,1]) {
    const x=xL-2.5, z=cz+d*(halfGrass-7);
    addPart(ctx,parent,"pit-edge-"+d,worldBox(3.23,0.044,6.24,2,2,{x,y:0.129,z}),M.gymPlinth);
    addPart(ctx,parent,"pit-sand-"+d,worldBox(3,0.05,6,2,2,{x,y:0.135,z}),M.sandPit);
    scuff(x,z,2.38,4.67);
  }
  for (const [x,z,w,d] of [[52,-91,3.2,2.6],[52,-78,3.8,2.6],[56.5,-73,1.9,3.5],[61,-87,2.3,1.6],[64,-89,1.3,0.9]]) scuff(x,z,w,d);
  addPart(ctx,parent,"scattered-sand",mergeGeos(dust),M.dusty);
  const pad = {x:xL-6,z:cz,radialSegments:48};
  addPart(ctx,parent,"shotput-rim",G.cylinder(1.04,1.04,0.032,{...pad,y:0.125}),M.alloy);
  addPart(ctx,parent,"shotput-pad",G.cylinder(1,1,0.043,{...pad,y:0.124}),M.concrete);

  // 7) 跑道南直道水泥排水明沟盖板（BUU50 实拍）+ 操场北侧跑道边水泥平台带（DJI_0318_f2/f3/f4）
  addPart(ctx, parent, "track-south-drain", worldBox(148.0, 0.08, 0.72, 2.0, 0.72, {
    x: 5.5, y: 0.08, z: -40.12,
  }), M.drainGrate);
  addPart(ctx, parent, "track-north-apron", worldBox(122.0, 0.10, 4.2, 5.0, 2.5, {
    x: 4.5, y: 0.05, z: -129.8,
  }), M.concrete);

  // 8) 跑道外圈围栏：
  //    A) 西半圆弯道暗红棕色双层圆角钢管围栏（从西南器械场 z=-51 绕西半圆至西北角 z=-123，Bb01N / Bbk1N / DJI_0972_f4）
  const westRailPts = [];
  for (let i = 0; i <= 26; i++) {
    const a = 0.62 * Math.PI + (i / 26) * (0.86 * Math.PI); // 南偏西 -> 正西 -> 北偏西
    westRailPts.push([xL + Math.cos(a) * (R_out + 0.45), cz + Math.sin(a) * (R_out + 0.45)]);
  }
  addPart(ctx, parent, "track-west-rail", buildPipeFence(westRailPts, {
    baseY: 0.10, height: 0.94, midY: 0.52, step: 2.6, r: 0.025,
  }), M.railRedBrown);

  //    B) 北直道浅银灰色圆角钢管护栏（X∈[-41, 56], Z=-127.95，DJI_0318_f2/f3/f4，东端对接 east-corridor 东弧护栏）
  // 东弧起点来自 east-corridor 的 trackXAtZ(-122)。
  const northRailPts = [westRailPts.at(-1),[-41.5,-127.95],[48.5,-127.95]];
  const lastAngle=Math.asin(38/43.95);
  for (let i=1; i<8; i++) {
    const a=Math.PI/2+(lastAngle-Math.PI/2)*i/8;
    northRailPts.push([48.5+43.95*Math.cos(a),cz-43.95*Math.sin(a)]);
  }
  northRailPts.push([48.5+Math.sqrt(43.95**2-38**2),-122]);
  addPart(ctx, parent, "track-north-rail", buildPipeFence(northRailPts, {
    baseY: 0.10, height: 0.96, midY: 0.54, step: 2.5, r: 0.025,
  }), M.steelSilver);

  // 9) 西南器械场沿跑道弯道外侧水泥通道 + 4 张石条小凳子（BTk50 备注「注意围栏旁的小凳子」+ DJI_0967_f4 俯拍！）
  const swWalkPoly = [];
  // 弯道外 2m 通道，西南沙坑和器械由 grove-dongpo-lake 保留。
  for(const radius of [43.98,46.0]){
    for(let i=0;i<=30;i++){
      const a=2.04+(radius<45?i:30-i)*0.70/30;
      swWalkPoly.push([xL+radius*Math.cos(a),cz+radius*Math.sin(a)]);
    }
  }
  addPart(ctx,parent,"fitness-sw-walk",flatPoly(swWalkPoly,0,0.11,4),M.concrete);
  const benchGeos=[];
  const benchPts=[2.18,2.30,2.43,2.57].map(a=>[xL+44.55*Math.cos(a),cz+44.55*Math.sin(a),Math.PI/2-a]);
  for (const [bx, bz, rot] of benchPts) {
    benchGeos.push(
      worldBox(1.55, 0.10, 0.42, 1, 1, { x: bx, y: 0.46, z: bz, rotY: rot }),
      worldBox(0.14, 0.36, 0.34, 1, 1, { x: bx - Math.cos(rot) * 0.52, y: 0.24, z: bz + Math.sin(rot) * 0.52, rotY: rot }),
      worldBox(0.14, 0.36, 0.34, 1, 1, { x: bx + Math.cos(rot) * 0.52, y: 0.24, z: bz - Math.sin(rot) * 0.52, rotY: rot }),
    );
  }
  addPart(ctx, parent, "fitness-sw-benches", mergeGeos(benchGeos), M.lightGrey);

  // 10) 6 根高杆白色操场/球场照明灯柱（舞台左右两根为实拍三头灯，球场北缘 4 根双头灯，精准避开楼梯与主校道！）
  const lampPoles = [], lampHeads = [];
  const lightCoords = [
    [-5.8, -38.1, 3],   // 舞台西前角三头高灯（EUkpz / DJI_0426_f1 实拍！）
    [15.2, -38.1, 3],   // 舞台东前角三头高灯（ETkpz / DJI_0426_f1 实拍！）
    [-40.5, -39.4, 2],  // 西篮球场北中
    [-73.0, -39.4, 2],  // 西篮球场北西
    [46.8, -39.4, 2],   // 东篮球场北中
    [76.0, -39.4, 2],   // 东篮球场北东
  ];
  for (const [lx, lz, heads] of lightCoords) {
    lampPoles.push(
      G.cylinder(0.075, 0.13, 8.8, { x: lx, y: 0.12, z: lz, radialSegments: 10 }),
      G.box(heads === 3 ? 1.85 : 1.55, 0.09, 0.09, { x: lx, y: 8.88, z: lz }),
    );
    if (heads === 3) {
      for (const ox of [-0.62, 0.0, 0.62]) {
        lampHeads.push(G.box(0.38, 0.28, 0.20, { x: lx + ox, y: 9.08, z: lz - 0.08, rotX: 0.22 }));
      }
    } else {
      lampHeads.push(
        G.box(0.46, 0.24, 0.34, { x: lx - 0.54, y: 9.02, z: lz - 0.12, rotX: 0.28 }),
        G.box(0.46, 0.24, 0.34, { x: lx + 0.54, y: 9.02, z: lz - 0.12, rotX: 0.28 }),
      );
    }
  }
  addPart(ctx, parent, "sports-flood-poles", mergeGeos(lampPoles), M.poleWhite);
  addPart(ctx, parent, "sports-flood-heads", mergeGeos(lampHeads), M.lampHead);
}

/* ---------------- 4. 东西两侧共 7 座标准室外篮球场（青绿+粉红+14座蓝单臂透明玻璃篮球架）与衔接水泥地坪 ---------------- */

function buildBasketballCourtsAndPads(ctx, parent, M) {
  // 1) 体育馆四周及球场区平整水泥底座（严密覆盖 [-91, 86] × [-40.2, -1.6]，零坑洼、零缝隙）
  //    东侧避开 z > -10.15（归 east-dorms 三号楼北水泥路），南侧紧贴 z = -1.5 鹅卵石路北缘
  addPart(ctx, parent, "courts-west-pad", worldBox(75.5, 0.08, 38.4, 5.0, 5.0, {
    x: -54.0, y: 0.04, z: -20.8,
  }), M.concrete);
  addPart(ctx, parent, "courts-east-pad", worldBox(51.1, 0.08, 30.1, 5.0, 5.0, {
    x: 56.05, y: 0.04, z: -25.05,
  }), M.concrete);
  // 体育馆东西两侧通道紧贴衔接条
  addPart(ctx, parent, "gym-east-lane", worldBox(4.2, 0.08, 38.6, 3.0, 5.0, {
    x: 28.4, y: 0.04, z: -20.8,
  }), M.concrete);
  // 操场东缘南过渡通道（接 east-avenue 与东球场东侧）
  addPart(ctx, parent, "courts-east-transition", worldBox(9.2, 0.08, 32.0, 4.0, 5.0, {
    x: 86.2, y: 0.04, z: -26.0,
  }), M.concrete);

  // 2) 西侧 4 座南北向标准篮球场（严格让出中轴南北主校道 x ∈ [-24.2, -17.4]！4 座球场总跨 X ∈ [-89.4, -24.6]，零侵占主路！）
  //    东侧 3 座南北向标准篮球场（X ∈ [30.2, 81.0], Z ∈ [-37.4, -10.6]，南缘严丝合缝对齐 east-dorms 铁艺栏杆 z=-10.15！）
  const courts = [
    // 西 4 场（每场含外圈宽 15.6m × 长 26.2m，东边缘精准止于 x = -24.6，完完整整亮出 6.8m 宽主校道！）
    { id: "w1", cx: -81.0, cz: -24.4, w: 15.6, d: 26.2 },
    { id: "w2", cx: -64.8, cz: -24.4, w: 15.6, d: 26.2 },
    { id: "w3", cx: -48.6, cz: -24.4, w: 15.6, d: 26.2 },
    { id: "w4", cx: -32.4, cz: -24.4, w: 15.6, d: 26.2 },
    // 东 3 场
    { id: "e1", cx: 38.6, cz: -24.0, w: 16.4, d: 26.8 },
    { id: "e2", cx: 55.4, cz: -24.0, w: 16.4, d: 26.8 },
    { id: "e3", cx: 72.2, cz: -24.0, w: 16.4, d: 26.8 },
  ];

  const bluePosts = [], bbGlass = [], bbFrames = [], rims = [];

  for (const c of courts) {
    // 球场彩色硅PU面层（单张高清 1024×1536 完整标线贴图，无拉伸）
    const g = new THREE.PlaneGeometry(c.w, c.d);
    g.rotateX(-Math.PI / 2);
    addPart(ctx, parent, `court-surf-${c.id}`, place(g, { x: c.cx, y: 0.095, z: c.cz }), M.courtSurface);

    // 南北两座深蓝单臂弧形钢架透明玻璃篮球架（共 14 座，还原 EZU9P / CT01N / DJI_0966_f2）
    const endOff = c.d * 0.455;
    for (const dir of [-1, 1]) {
      // dir = -1 北架（篮筐朝 +Z 南），dir = +1 南架（篮筐朝 -Z 北）
      const pz = c.cz + dir * endOff;
      const inDir = -dir; // 伸向场地内侧的方向
      // 底座法兰 + 蓝钢主立柱（高 3.55m）+ 中心对齐水平伸臂与精准斜撑管（零偏移、零穿模！）
      bluePosts.push(
        G.box(0.46, 0.14, 0.46, { x: c.cx, y: 0.15, z: pz }),
        G.cylinder(0.088, 0.095, 3.52, { x: c.cx, y: 0.12, z: pz, radialSegments: 10 }),
        G.sphere(0.095, { x: c.cx, y: 3.64, z: pz, widthSegments: 8, heightSegments: 6 }),
        G.box(0.14, 0.14, 1.38, { x: c.cx, y: 3.64, z: pz + inDir * 0.69 }),
        G.tube([[c.cx, 3.02, pz], [c.cx, 3.62, pz + inDir * 0.72]], 0.036, { tubularSegments: 4, radialSegments: 6 }),
        G.box(0.14, 0.58, 0.10, { x: c.cx, y: 3.44, z: pz + inDir * 1.36 }),
      );
      const bbZ = pz + inDir * 1.44;
      // 透明有机玻璃篮板（宽 1.80m × 高 1.05m，下沿高 2.90m）
      bbGlass.push(G.box(1.76, 1.02, 0.03, { x: c.cx, y: 3.42, z: bbZ }));
      // 白色铝框 + 瞄准方框
      bbFrames.push(
        G.box(1.82, 0.055, 0.05, { x: c.cx, y: 3.94, z: bbZ }),
        G.box(1.82, 0.055, 0.05, { x: c.cx, y: 2.90, z: bbZ }),
        G.box(0.055, 1.06, 0.05, { x: c.cx - 0.89, y: 3.42, z: bbZ }),
        G.box(0.055, 1.06, 0.05, { x: c.cx + 0.89, y: 3.42, z: bbZ }),
        ...[-0.29,0.29].map(dx=>G.box(0.035,0.45,0.04,{x:c.cx+dx,y:3.27,z:bbZ+inDir*0.015})),
        G.box(0.58, 0.035, 0.04, { x: c.cx, y: 3.48, z: bbZ + inDir * 0.015 }),
        G.box(0.58, 0.035, 0.04, { x: c.cx, y: 3.06, z: bbZ + inDir * 0.015 }),
      );
      // 橙红篮筐（EZU9P 未挂网）
      const rimZ = bbZ + inDir * 0.34;
      rims.push(G.box(0.11,0.045,0.14,{x:c.cx,y:3.05,z:bbZ+inDir*0.065}));
      rims.push(G.torus(0.23, 0.020, { x: c.cx, y: 3.05, z: rimZ, rotX: Math.PI / 2, radialSegments: 6, tubularSegments: 14 }));
    }
  }

  addPart(ctx, parent, "courts-hoop-posts", mergeGeos(bluePosts), M.hoopBlue);
  addPart(ctx, parent, "courts-bb-glass", mergeGeos(bbGlass), M.backboardGlass);
  addPart(ctx, parent, "courts-bb-frames", mergeGeos(bbFrames), M.whiteClean);
  addPart(ctx, parent, "courts-hoop-rims", mergeGeos(rims), M.hoopOrange);
}

/* ---------------- 5. 独一无二的球场边与操场西/北/东缘乔木（严格对照 DJI_0967_f4 / DJI_0975_f5 / DJI_0972_f4） ---------------- */

function buildSportsFlora(ctx, parent, M) {
  const trees = [
    // 西 4 球场北缘沿跑道南沿的 5 棵实拍独一无二树木（同步西移，远离主校道、精准落于球场北侧通道边！）
    { x: -35.8, z: -38.8, h: 6.2, crownR: 2.5, seed: 7101 }, // 偏小圆冠树
    { x: -45.0, z: -38.8, h: 8.8, crownR: 3.4, seed: 7102 }, // 茂密高圆冠树
    { x: -52.2, z: -38.8, h: 5.8, crownR: 2.2, seed: 7103 }, // 中间小树
    { x: -60.2, z: -38.8, h: 9.2, crownR: 3.6, seed: 7104 }, // 茂密大圆冠树
    { x: -68.2, z: -38.6, h: 6.4, crownR: 2.5, seed: 7105 }, // 最西偏小圆冠树

    // EYkw4：东墙南端栏杆转角，树冠从篮板后探出。
    { x: 30.06, z: -9.8, h: 6.2, leanX: 0.52, crownR: 2.54, seed: 7159 },
    // 东 3 球场北缘与东缘的实拍树木（DJI_0975_f5 / DY0w4）
    { x: 34.5, z: -38.8, h: 5.5, crownR: 2.1, seed: 7111 },
    { x: 64.0, z: -39.0, h: 6.4, crownR: 2.4, seed: 7112 },
    { x: 84.5, z: -35.5, h: 9.8, crownR: 3.8, seed: 7113 },
    { x: 85.5, z: -24.0, h: 10.6, crownR: 4.0, seed: 7114 },
    { x: 85.0, z: -14.5, h: 9.6, crownR: 3.6, seed: 7115 },
    { x: 85.2, z: -48.0, h: 10.2, crownR: 3.8, seed: 7116 },

    // 正西弯道外侧浓荫大树（Bck1N / DJI_0972_f4）
    { x: -88.7, z: -70.5, h: 10.8, crownR: 4.1, seed: 7121 },
    { x: -94.2, z: -77.5, h: 11.4, crownR: 4.2, seed: 7122 },
    { x: -95.8, z: -87.0, h: 10.6, crownR: 4.0, seed: 7123 },
    { x: -93.5, z: -96.5, h: 11.2, crownR: 4.1, seed: 7124 },
    { x: -85.5, z: -107.0, h: 10.8, crownR: 3.9, seed: 7125 },
    { x: -76.5, z: -116.5, h: 11.5, crownR: 4.2, seed: 7126 },
    { x: -65.5, z: -124.0, h: 11.0, crownR: 4.0, seed: 7127 },

    // 操场北侧沿跑道外的大树（DJI_0318_f3/f4 / DJI_0972_f4）
    { x: -80.9, z: -57.2, h: 8.2, crownR: 3.1, seed: 7140 },
    { x: -84.6, z: -64.8, h: 9.5, crownR: 3.8, seed: 7141 },
    { x: -88.9, z: -83.2, h: 12.3, crownR: 5.0, seed: 7142 },
    { x: -88.3, z: -92.6, h: 10.9, crownR: 4.3, seed: 7143 },
    { x: -78.4, z: -110.8, h: 10.1, crownR: 3.6, seed: 7144 },
    { x: -57.6, z: -129.2, h: 11.5, crownR: 4.4, seed: 7145 },
    { x: -49.5, z: -131.5, h: 11.2, crownR: 4.1, seed: 7131 },
    { x: -35.0, z: -132.5, h: 10.8, crownR: 3.9, seed: 7132 },
    { x: -20.5, z: -132.5, h: 10.2, crownR: 3.7, seed: 7133 },
    // 681、687 和 857 均能从跑道直视艺术楼门廊。东端树列从蓝色小屋外侧开始。
  ];

  // EaUw4 近景，两侧各有一丛较矮的苏铁和修剪状态不同的灌木。
  // 原庭院保留六株大王椰和两株内侧苏铁。
  for (const [x,z,h,r,seed] of [[-15.4,4.8,1.88,1.43,7301],[19.88,5.12,2.1,1.64,7302]]) {
    const rand=makeRng(seed);
    const fronds=[];
    addPart(ctx,parent,"sago-"+seed,G.cylinder(0.21,0.29,h,{x,y:0.08,z,radialSegments:9}),M.bark);
    for(let i=0;i<38;i++){
      const angle=i*2.39996, length=r*(0.78+rand()*0.29);
      const blade=(t,side)=>[x+Math.cos(angle)*length*t+side*Math.sin(angle),
        0.06+h+Math.sin(t*Math.PI)*0.46+t*(i/38-0.86),z+Math.sin(angle)*length*t-side*Math.cos(angle)];
      const pos=[];
      for(let j=0;j<6;j++){
        const a=j/6,b=(j+1)/6,wa=0.012+0.13*Math.sin(a*Math.PI),wb=0.012+0.13*Math.sin(b*Math.PI);
        for(const pt of [blade(a,-wa),blade(b,-wb),blade(a,wa),blade(a,wa),blade(b,-wb),blade(b,wb)]) pos.push(...pt);
      }
      const leaf=new THREE.BufferGeometry();
      leaf.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
      leaf.computeVertexNormals();
      fronds.push(leaf);
    }
    addPart(ctx,parent,"sago-leaves-"+seed,mergeGeos(fronds),M.sago);
  }
  for(const [x,z,r,seed] of [[-3,3.81,1.09,7303],[12.65,3.65,1.26,7304]]){
    addPart(ctx,parent,"shrub-"+seed,organicFoliageGeo(r,{x,y:1.04,z,scaleY:0.87,seed,amp:0.36,detail:2}),M.leafC);
  }
  // 为 5 棵西球场北缘树添加简洁混凝土树池边框
  const pitGeos = [];
  for (let i = 0; i < 5; i++) {
    const t = trees[i];
    pitGeos.push(worldBox(1.5, 0.14, 1.5, 1, 1, { x: t.x, y: 0.08, z: t.z }));
  }
  addPart(ctx, parent, "courts-north-tree-pits", mergeGeos(pitGeos), M.lightGrey);

  buildBroadleafBatch(ctx, parent, "sports-broadleaf-trees", trees, {
    treeBarkDark: M.bark,
    canopyLight: M.leafB,
    canopyMid: M.leafA,
    canopyDark: M.leafC,
  });
}

/* ---------------- 区域总入口 ---------------- */

export function build(_doc, ctx, root) {
  const M = makeMaterials(ctx);
  buildGymnasium(ctx, group(ctx, "gym-1to1", root), M);
  buildStageAndAnnexes(ctx, group(ctx, "open-stage-and-annexes-1to1", root), M);
  buildSportsTrackAndField(ctx, group(ctx, "sports-track-1to1", root), M);
  buildBasketballCourtsAndPads(ctx, group(ctx, "north-courts-1to1", root), M);
  buildSportsFlora(ctx, group(ctx, "sports-flora-1to1", root), M);
}
