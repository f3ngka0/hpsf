// tools/scene/regions/east-dorms.mjs
// 东区学生宿舍、西侧车棚、两院及球场沿路设施。+z 朝南，楼号由北向南为 3、2、1。
import path from "node:path";
import { fileURLToPath } from "node:url";
import { THREE, G, material, addPart, group } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import {
  mergeGeos, organicFoliageGeo, makeRng,
  buildShrubBatch, buildBroadleafBatch, buildSculptedTree,
} from "../lib/flora.mjs";
import { makeVehicleMaterials, buildScooterBatch } from "../lib/vehicles.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);

export const REGION = {
  id: "east-dorms",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  // 移除旧版宿舍 1/2/3 号楼与错位车棚，按实拍 1:1 精确重建
  removeNodes: ["dorm-3", "dorm-2", "dorm-1", "office-carports"],
  legacyEdits: [],
  legacyClips: [
    // 清除宿舍区及三号楼北路、西侧石径范围内的旧路面/路缘/树池/假树
    { node: "gym-road", box: [22.0, 35.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "cross", box: [22.0, 92.5, 54.0, 64.0, -0.5, 4.0] },
    { node: "entrance", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "raised-curbs", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "raised-walkways", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "ground-audit-details", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "tree-pits", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "natural-root-beds", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    { node: "landscape-details", box: [22.0, 91.0, -12.0, 64.0, -0.5, 4.0] },
    // 体育馆南侧鹅卵石石径区域裁剪旧地面细节
    { node: "raised-curbs", box: [-18.0, 29.0, -2.6, 2.2, -0.5, 4.0] },
    { node: "raised-walkways", box: [-18.0, 29.0, -2.6, 2.2, -0.5, 4.0] },
    { node: "ground-audit-details", box: [-18.0, 29.0, -2.6, 2.2, -0.5, 4.0] },
    // 清除宿舍区旧烘焙植物（保留体育馆西侧与办公楼西侧）
    { node: "planting", box: [21.0, 91.0, -11.5, 64.5, -1.0, 30.0] },
  ],
};

function makeMaterials(ctx) {
  return {
    groundConcrete: material(ctx, "ground-drm-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    groundPebble: material(ctx, "ground-drm-pebble", {
      map: DRM("pebble_path.png"), color: "#e6e2da", roughness: 0.90, wrap: "REPEAT",
    }),
    groundYellowTile: material(ctx, "ground-drm-yellowtile", {
      map: DRM("courtyard_yellow_tile.png"), color: "#ece6d8", roughness: 0.86, wrap: "REPEAT",
    }),
    groundPinkPath: material(ctx, "ground-drm-pinkpath", {
      color: "#cca0a0", roughness: 0.88,
    }),
    groundBrickTrim: material(ctx, "ground-drm-bricktrim", {
      map: COR("red_brick_paver.jpg"), normalMap: COR("red_brick_paver_normal.jpg"), normalScale: 0.80,
      roughnessMap: COR("red_brick_paver_roughness.jpg"), color: "#f0dfd6", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrass: material(ctx,"ground-drm-grass",{
      map:DRM("../lake/woodland_grass.png"),color:"#c0c394",roughness:.97,wrap:"REPEAT",
    }),
    groundCurb: material(ctx, "ground-drm-curb", {
      map: COR("road_curb_stone.jpg"), normalMap: COR("road_curb_stone_normal.jpg"), normalScale: 0.75,
      color: "#e2e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    lineWhite: material(ctx, "ground-drm-wline", {
      color: "#ecece6", roughness: 0.70,
    }),
    recess: material(ctx,"drm-recess",{color:"#343835",roughness:.95}),
    whiteTile: material(ctx, "drm-white-tile", {
      map: DRM("dorm_white_tile.png"), color: "#f6f7f4", roughness: 0.54, emissive: "#282926", wrap: "REPEAT",
    }),
    tilePlinth: material(ctx, "drm-tile-plinth", { color: "#8e9296", roughness: 0.72 }),
    eyebrowGrey: material(ctx, "drm-eyebrow-grey", { color: "#d4d6d2", roughness: 0.68 }),
    porticoStone: material(ctx, "drm-portico-stone", {
      map: DRM("dorm_portico_stone.png"), color: "#f0e4de", roughness: 0.64, wrap: "REPEAT",
    }),
    marbleVCol: material(ctx, "drm-marble-vcol", { color: "#dfddd6", roughness: 0.44 }),
    stepBeige: material(ctx, "drm-step-beige", { color: "#dcd4c4", roughness: 0.60 }),
    dormWin: material(ctx, "drm-window", {
      map: DRM("dorm_window.png"), color: "#91c2ad", roughness: 0.34, metalness: 0.12, wrap: "CLAMP_TO_EDGE",
    }),
    acFront: material(ctx, "drm-ac-front", {
      map: DRM("ac_front.png"), color: "#ffffff", roughness: 0.52, wrap: "CLAMP_TO_EDGE",
    }),
    acBody: material(ctx, "drm-ac-body", { color: "#e6e6e0", roughness: 0.58 }),
    corridorFloor: material(ctx, "drm-corr-floor", { color: "#dfd8ca", roughness: 0.66 }),
    corridorWall: material(ctx, "drm-corr-wall", { color: "#e2e3de", roughness: 0.74 }),
    doorWood: material(ctx, "drm-door-wood", { color: "#593831", roughness: 0.72 }),
    roofFlat: material(ctx, "drm-roof-flat", {
      map: COR("roof_concrete_dark.png"), color: "#c2c2bc", roughness: 0.92, wrap: "REPEAT",
    }),
    roofTileBrown: material(ctx, "drm-roof-brown", { color: "#9c7868", roughness: 0.84 }),
    // 铁艺栏杆 / 不锈钢水塔 / 车棚彩钢瓦
    steelSilver: material(ctx, "drm-steel-silver", { color: "#c8cdd2", roughness: 0.30, metalness: 0.58 }),
    fenceBrick: material(ctx, "drm-fence-brick", { color: "#c49e88", roughness: 0.82 }),
    shedRoofBlue: material(ctx, "drm-shed-blue", { color: "#c8d0d4", roughness: 0.48, metalness: 0.28 }),
    shedRoofCyan: material(ctx, "drm-shed-cyan", { color: "#9ac2d2", roughness: 0.46, metalness: 0.24 }),
    shedRoofWhite: material(ctx, "drm-shed-white", { color: "#dce2e4", roughness: 0.46, metalness: 0.24 }),
    shedWall: material(ctx, "drm-shed-wall", { color: "#e6e6e0", roughness: 0.80 }),
    staffShedSign: material(ctx, "drm-staff-shed-sign", { map: DRM("staff_shed_sign.png"), roughness: 0.50, wrap: "CLAMP_TO_EDGE" }),
    fireRed: material(ctx, "drm-fire-red", { color: "#cc443e", roughness: 0.42 }),
    ironDark: material(ctx, "drm-iron-dark", { color: "#545a5e", roughness: 0.44, metalness: 0.52 }),
    wallCapBrown: material(ctx, "drm-cap-brown", { color: "#805a52", roughness: 0.64 }),
    wallTrimBlue: material(ctx, "drm-trim-blue", { color: "#6898be", roughness: 0.54 }),
    plasterWall: material(ctx, "drm-plaster-wall", { color: "#e4e4de", roughness: 0.86 }),
    // 标识与宣传栏贴图
    signDorm3: material(ctx, "drm-sign-3", { map: DRM("sign_dorm_3.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    signDorm2: material(ctx, "drm-sign-2", { map: DRM("sign_dorm_2.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    signDorm1: material(ctx, "drm-sign-1", { map: DRM("sign_dorm_1.png"), roughness: 0.44, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    board1: material(ctx, "drm-board-1", { map: DRM("dorm2_board_1.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    board2: material(ctx, "drm-board-2", { map: DRM("dorm2_board_2.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    board3: material(ctx, "drm-board-3", { map: DRM("dorm2_board_3.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    d2GatePosters: material(ctx, "drm-d2-gate-posters", { map: DRM("dorm2_gate_posters.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    d2GablePosters: material(ctx, "drm-d2-gable-posters", { map: DRM("dorm2_gable_posters.png"), roughness: 0.54, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    d1GateSigns: material(ctx, "drm-d1-gate-signs", { map: DRM("dorm1_gate_signs.png"), roughness: 0.52, alphaMode: "BLEND", wrap: "CLAMP_TO_EDGE" }),
    southBanner: material(ctx, "drm-south-banner", { map: DRM("dorm1_south_banner.png"), roughness: 0.54, wrap: "CLAMP_TO_EDGE" }),
    // 晴天自然植物材质
    palmBark: material(ctx, "palm-drm-bark", {
      map: COR("royal_palm_bark.png"), color: "#e0e1d8", roughness: 0.86, wrap: "REPEAT",
    }),
    palmCrownshaft: material(ctx, "palm-drm-sheath", { color: "#72945c", roughness: 0.62 }),
    palmLeafLight: material(ctx, "palm-drm-frond-l", { color: "#86a668", roughness: 0.80, doubleSided: true }),
    palmLeafMid: material(ctx, "palm-drm-frond-m", { color: "#688c52", roughness: 0.82, doubleSided: true }),
    palmLeafDark: material(ctx, "palm-drm-frond-d", { color: "#537442", roughness: 0.84, doubleSided: true }),
    treeBarkDark: material(ctx, "tree-drm-bark-d", { color: "#746a5e", roughness: 0.92 }),
    canopyLight: material(ctx, "canopy-drm-leaf-l", { color: "#8aa86c", roughness: 0.85 }),
    canopyMid: material(ctx, "canopy-drm-leaf-m", { color: "#6f8f56", roughness: 0.86 }),
    canopyDark: material(ctx, "canopy-drm-leaf-d", { color: "#587646", roughness: 0.88 }),
    leaf: material(ctx,"drm-leaf",{map:COR("../photo-tex/hedge_leaf.jpg"),color:"#97b49b",roughness:.94}),
    flowerRed: material(ctx, "flower-drm-hibiscus", { color: "#cc6c64", roughness: 0.68 }),
    soil: material(ctx, "soil-drm", { color: "#7d6d5b", roughness: 0.96 }),
  };
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildRoadsStonePathAndFences(ctx, group(ctx, "dorms-roads-stonepath", parent), M);
  buildDorm3(ctx, group(ctx, "dorm-3-1to1", parent), M);
  buildDorm2AndBulletinWall(ctx, group(ctx, "dorm-2-1to1", parent), M);
  buildDormCourtyard(ctx, group(ctx, "dorm-2-1-courtyard", parent), M);
  buildDorm1(ctx, group(ctx, "dorm-1-1to1", parent), M);
  buildDormFlora(ctx, group(ctx, "dorm-flora", parent), M);
}

/* ==================== 1. 三号楼北水泥路、篮球场铁艺栏杆(留2.9m缺口)、体育馆南鹅卵石石径（统一路面 top=0.08） ==================== */
function buildRoadsStonePathAndFences(ctx, parent, M) {
  const yRoadTop = 0.08;

  // A) 三号楼北侧宽阔水泥路（从 x=30.5 向东严丝合缝接东校道 x=93.2，零重叠体育馆东通道 gym-east-lane x∈[26.3,30.5]！）
  addPart(ctx, parent, "dorm3-north-conc", G.box(62.7, 0.08, 8.7, {
    x: 61.85, y: 0.04, z: -5.85, uvScale: 10.5, uvScaleV: 1.5,
  }), M.groundConcrete);
  // 体育馆东南角-鹅卵石路-充电棚北端干净衔接水泥地坪（x ∈ [24.4, 29.4], z ∈ [-1.5, +0.9]，零缝隙、零重叠！）
  addPart(ctx, parent, "gym-se-junction-conc", G.box(5.0, 0.08, 2.4, {
    x: 26.9, y: 0.04, z: -0.3, uvScale: 1.0, uvScaleV: 0.5,
  }), M.groundConcrete);

  // B) 宿舍西侧宽敞笔直南北通道水泥路（x ∈ [24.4, 31.8], z ∈ [18.4, 47.5] + 一号楼西停车场 z ∈ [47.5, 62.8]，严丝合缝贴齐围墙 x=31.8！）
  addPart(ctx, parent, "dorm-west-lane-conc", G.box(7.4, 0.08, 29.1, {
    x: 28.1, y: 0.04, z: 32.95, uvScale: 1.4, uvScaleV: 5.2,
  }), M.groundConcrete);
  // 一号楼西侧停车场（x ∈ [24.4, 31.8], z ∈ [47.5, 62.8]，南接南球场北围栏 z=62.8，东接宣传栏围墙与一号楼铁门 x=31.8！）
  addPart(ctx, parent, "dorm1-west-park-conc", G.box(7.4, 0.08, 15.3, {
    x: 28.1, y: 0.04, z: 55.15, uvScale: 1.5, uvScaleV: 2.8,
  }), M.groundConcrete);
  const parkLines = [];
  for (let i = 0; i < 4; i++) {
    parkLines.push(G.box(4.6, 0.008, 0.10, { x: 27.0, y: yRoadTop + 0.006, z: 48.8 + i * 2.6 }));
  }
  parkLines.push(G.box(0.10, 0.008, 11.2, { x: 30.2, y: yRoadTop + 0.006, z: 53.4 }));
  addPart(ctx, parent, "dorm1-park-wlines", mergeGeos(parkLines), M.lineWhite);

  // 一号楼南侧院内宽敞水泥通道（从一号楼铁门 x=31.8 一直向东通往东校道 x=93.2，z ∈ [57.0, 62.8]，顶面统一 y=0.08！）
  addPart(ctx, parent, "dorm1-south-lane", G.box(61.4, 0.08, 5.8, {
    x: 62.5, y: 0.04, z: 59.9, uvScale: 10.5, uvScaleV: 1.0,
  }), M.groundConcrete);
  // 宣传栏围墙东侧与一号楼西山墙之间的平整内院过渡带（x ∈ [31.8, 34.6], z ∈ [45.8, 57.0]）
  addPart(ctx, parent, "d1-west-inner-apron", G.box(2.8, 0.08, 11.2, {
    x: 33.2, y: 0.04, z: 51.4, uvScale: 0.6, uvScaleV: 2.0,
  }), M.groundConcrete);

  // C) 标志性鹅卵石石径（沿体育馆南墙整齐收口于 x=24.4 接东侧粉红步道：x ∈ [-17.4, 24.4], z ∈ [-1.4, +0.9]，顶面 y=0.12）
  addPart(ctx, parent, "gym-south-pebble-path", G.box(41.8, 0.12, 2.3, {
    x: 3.5, y: 0.06, z: -0.25, uvScale: 17.0, uvScaleV: 1.0,
  }), M.groundPebble);
  // 石径两侧白瓷砖矮路缘石（宿舍 31.76,-8.38 & 操场 56.32,-5.48 实拍！）
  addPart(ctx, parent, "pebble-curb-n", G.box(41.8, 0.18, 0.20, { x: 3.5, y: 0.09, z: -1.45 }), M.whiteTile);
  addPart(ctx, parent, "pebble-curb-s", G.box(41.8, 0.18, 0.20, { x: 3.5, y: 0.09, z: 0.95 }), M.whiteTile);

  // D) 充电棚西侧粉红水泥步道（x ∈ [24.4, 26.7], z ∈ [0.9, 18.4]）+ 东向连通道（z ∈ [16.4, 18.4]），自然连接草坪环道与宿舍通道！
  addPart(ctx, parent, "shed-west-pink-path", G.box(2.3, 0.095, 17.5, {
    x: 25.55, y: 0.0475, z: 9.65,
  }), M.groundPinkPath);
  addPart(ctx, parent, "shed-south-pink-link", G.box(5.2, 0.095, 2.0, {
    x: 29.2, y: 0.0475, z: 17.4,
  }), M.groundPinkPath);
  // 充电棚南侧至二号楼西北角之间的水泥过渡带（x ∈ [26.7, 32.0], z ∈ [15.8, 16.4]）
  addPart(ctx, parent, "d3-d2-west-apron", G.box(5.3, 0.08, 0.8, {
    x: 29.35, y: 0.04, z: 16.1, uvScale: 1.0, uvScaleV: 0.3,
  }), M.groundConcrete);

  // E) 北篮球场南缘银灰铁艺栏杆 + 红砖底座（x ∈ [29.9, 80.6], z = -10.15，西端精准留 2.9m 缺口！）
  const fx0 = 29.9, fx1 = 80.6, fLen = fx1 - fx0, fcx = (fx0 + fx1) / 2, fz = -10.15;
  addPart(ctx, parent, "ncourt-fence-base", G.box(fLen, 0.48, 0.30, {
    x: fcx, y: 0.24, z: fz,
  }), M.fenceBrick);
  const barGeos = [];
  barGeos.push(G.box(fLen, 0.06, 0.06, { x: fcx, y: 0.62, z: fz }));
  barGeos.push(G.box(fLen, 0.06, 0.06, { x: fcx, y: 2.38, z: fz }));
  barGeos.push(G.box(fLen, 0.05, 0.05, { x: fcx, y: 2.52, z: fz }));
  for (let x = fx0; x <= fx1 + 0.01; x += 2.8) {
    barGeos.push(G.box(0.08, 2.12, 0.08, { x: Math.min(x, fx1), y: 1.52, z: fz }));
  }
  for (let x = fx0 + 0.25; x < fx1 - 0.1; x += 0.34) {
    barGeos.push(G.box(0.028, 1.88, 0.028, { x, y: 1.50, z: fz }));
  }
  addPart(ctx, parent, "ncourt-fence-steel", mergeGeos(barGeos), M.steelSilver);

  // 283 中的树池背沿贴栏杆，半圆只向水泥路一侧展开。
  for(const [i,x] of [36.5,51,68.5].entries()){
    const front=(r,y,h)=>G.prism(shapeXZ(Array.from({length:19},(_,j)=>
      [x+r*Math.cos(j*Math.PI/18),-9.98+r*Math.sin(j*Math.PI/18)])),h,{y});
    addPart(ctx,parent,"ncourt-planter-"+i,front(1.14,.08,.18),M.groundCurb);
    addPart(ctx,parent,"ncourt-planter-soil-"+i,front(.99,.26,.012),M.soil);
  }
}

// 南北两组院面以走廊边线为界。三号楼最南的突出部分只在两端楼梯处。
const D3 = {x0:33.5,x1:89.5,north:-1.6,south:12,stairsEnd:15.8};
const D2 = {x0:31.8,x1:89.5,north:20.5,south:30.7};
const D1 = {x0:34.4,x1:90.5,north:45.8,south:57};
const FLOOR=3.25;
const shapeXZ = points=>new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
const tube=(a,b,r)=>G.tube([a,b],r,{radialSegments:6,tubularSegments:1});

// 素材右上角为绿篱，避开栏杆和土面。
function leafSurface(geo){
  const {uv}=geo.attributes;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.61+.36*uv.getX(i),.16+.151*uv.getY(i));
  return geo;
}
function clippedHedge(x,y,z,w,h,d,alongZ=false){
  const pieces=[];
  const count=Math.ceil((alongZ?d:w)/.83);
  for(let i=0;i<count;i++){
    const offset=(i+.5)/count-.5;
    const dh=.047*Math.sin(3.4*i+x);
    pieces.push(leafSurface(G.box(alongZ?w:w/count,h+dh,alongZ?d/count:d,{
      x:x+(alongZ?0:w*offset),y:y+dh/2,z:z+(alongZ?d*offset:0),
    })));
  }
  return mergeGeos(pieces);
}

// 一侧贴墙的弧形挑板，进深独立于开间。栏板只占弧边。
function bow(x,z,w,projection,y,h,rail=0){
  const curve=Array.from({length:25},(_,i)=>{
    const t=i/12-1;
    return [x+t*w/2,z+projection*(1-t*t)];
  });
  if(rail)curve.push(...curve.map(([px,pz])=>[px,pz-Math.sign(projection)*rail]).reverse());
  const g=G.prism(shapeXZ(curve),h,{y});
  const {position:p,uv}=g.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)-x)/3,p.getY(i)/1.55);
  return g;
}

// 面向北方的铝窗与外机正面使用独立 UV，机壳、托臂不再重复风扇图案。
function northRooms(ctx,parent,M,id,{x0,x1,north:z},floors,count){
  const glass=[],cabinets=[],fans=[],sills=[],pipes=[],bars=[],cables=[];
  const width=(x1-x0)/count, third=id==="d3";
  for(let i=0;i<count;i++){
    const x=x0+(i+.5)*width;
    const sign=third && i%2 ? -1 : 1;
    if(i%2===0) pipes.push(G.cylinder(.047,.052,floors*FLOOR,{x:x-width/2+.11,y:.16,z:z-.26,radialSegments:8}));
    for(let f=0;f<floors;f++){
      if(third && !f && (i===6||i===7))continue;
      const y=1.79+f*FLOOR, ax=x+sign*1.17, ay=y-.4;
      const wx=x-sign*.58, ww=third?2.04:1.68;
      glass.push(G.plane(ww,1.66,{x:wx,y,z:z-.03,rotY:Math.PI,uvFlipV:true}));
      glass.push(G.plane(.56,.89,{x:ax,y:y+.39,z:z-.03,rotY:Math.PI,uvFlipV:true}));
      sills.push(G.box(ww+.12,.063,.14,{x:wx,y:y-.84,z:z-.067}));
      if(!f && !third)for(let j=-5;j<=5;j++)bars.push(G.box(.016,1.64,.024,{x:wx+j*.15,y,z:z-.082}));
      cabinets.push(G.box(.8,.55,.35,{x:ax,y:ay,z:z-.225}));
      fans.push(G.plane(.8,.55,{x:ax,y:ay,z:z-.407,rotY:Math.PI,uvFlipV:true}));
      for(const dx of [-.27,.27])bars.push(G.box(.035,.048,.42,{x:ax+dx,y:ay-.3,z:z-.22}));
      cables.push(G.tube([[ax+sign*.38,ay,z-.17],[ax+sign*.52,ay+.05,z-.15],
        [ax+sign*.55,ay+.44,z-.018]],.023,{tubularSegments:5,radialSegments:5}));
    }
  }
  for(const [part,geos,mat] of [["wins",glass,M.dormWin],["ac-body",cabinets,M.acBody],
    ["ac-front",fans,M.acFront],["sills",sills,M.eyebrowGrey],["drains",pipes,M.tilePlinth],
    ["brackets",bars,M.ironDark],["hoses",cables,M.acBody]]){
    addPart(ctx,parent,id+"-n-"+part,mergeGeos(geos),mat);
  }
}

// 264、278，晾衣杆下错开分布的衣物。沿宽度分段，并在下摆放松褶皱。
function dryingRack(ctx,parent,M,x0,width,z,floors){
  const rng=makeRng(264),hangers=[];
  const fabrics=["#ece5d8","#364151","#9b625e","#584754","#bf9141"].map(color=>({color,items:[]}));
  for(let f=0;f<floors;f++){
    for(const bay of [[1,4,7,10],[0,3,5,9],[2,6,8],[3,8,10],[1,4,9]][f]){
      const y=3.12+f*FLOOR;
      for(let j=0;j<4;j++){
        const x=x0+width*(bay+.18)+j*.48,angle=(rng()-.5)*1.45;
        const h=.53+rng()*.39,w=.36+rng()*.16;
        const hanger=G.tube([[0,0,0],[0,-.105,0],[-w/2,-.195,0],[w/2,-.195,0],[0,-.105,0]],
          .011,{tubularSegments:12,radialSegments:4,curveType:"centripetal"});
        hangers.push(hanger.rotateY(angle).translate(x,y,z));
        const cloth=G.plane(w,h,{segmentsX:8,segmentsY:5});
        const {position:p,uv}=cloth.attributes;
        const phase=rng()*6;
        for(let k=0;k<p.count;k++){
          const u=uv.getX(k),v=1-uv.getY(k),s=u-.5;
          const sleeve=j%3!==0 && v>.1 && v<.45 ? .45 : 0;
          p.setXYZ(k,s*w*(1+sleeve+.08*v),-.124-v*h-Math.abs(s)*.16*(1-v),
            (.015+.026*v)*Math.sin(u*15+phase)+.033*v*v);
        }
        cloth.computeVertexNormals();
        fabrics[Math.floor(rng()*fabrics.length)].items.push(cloth.rotateY(angle).translate(x,y,z));
      }
    }
  }
  addPart(ctx,parent,"d3-gallery-hangers",mergeGeos(hangers),M.steelSilver);
  fabrics.forEach(({color,items},i)=>{
    if(items.length)addPart(ctx,parent,"d3-drying-"+i,mergeGeos(items),
      material(ctx,"drm-cotton-"+i,{color,doubleSided:true,roughness:.94}));
  });
}

// 264、278 的廊内门窗、亮窗、晾衣杆和成对灭火器。
function galleryRooms(ctx,parent,M,id,x0,x1,z,floors,count){
  const doors=[],opening=[],frames=[],rail=[],fire=[],glass=[],knobs=[];
  const w=(x1-x0)/count;
  for(let i=0;i<count;i++){
    const x=x0+w*(i+.5);
    for(let f=0;f<floors;f++){
      const y=.37+f*FLOOR,dx=x-w*.28;
      doors.push(G.box(.94,2.14,.07,{x:dx,y:y+1.07,z:z+.04}));
      knobs.push(G.box(.11,.033,.07,{x:dx+.33,y:y+.97,z:z+.11}));
      opening.push(G.box(.97,.4,.07,{x:dx,y:y+2.36,z:z+.04}));
      for(let j=-3;j<=3;j++)rail.push(G.box(.022,.41,.026,{x:dx+j*.114,y:y+2.36,z:z+.09}));
      for(const side of [-1,1])frames.push(G.box(.056,2.6,.1,{x:dx+side*.5,y:y+1.30,z:z+.04}));
      glass.push(G.plane(1.37,1.72,{x:x+.66,y:y+1.53,z:z+.04,uvFlipV:true}));
      frames.push(G.box(1.45,.055,.14,{x:x+.66,y:y+.66,z:z+.07}));
      if((i+1)%4===0)for(const off of [-.103,.103]){
        const fx=x+w*.48+off;
        fire.push(G.cylinder(.082,.082,.46,{x:fx,y:y+1.12,z:z+.135,radialSegments:8}));
        knobs.push(G.box(.136,.077,.09,{x:fx,y:y+1.61,z:z+.14}));
      }
    }
  }
  for(let f=0;f<floors;f++){
    const y=3.12+f*FLOOR;
    rail.push(G.box(x1-x0,.034,.034,{x:(x0+x1)/2,y,z:z+1.7}));
    for(let x=x0+.2;x<x1;x+=w)rail.push(G.box(.025,.43,.025,{x,y:y+.215,z:z+1.7}));
  }
  if(id==="d3")dryingRack(ctx,parent,M,x0,w,z+1.7,floors);
  for(const [key,geos,mat] of [["doors",doors,M.doorWood],["transoms",opening,M.recess],
    ["frames",frames,M.eyebrowGrey],["metal",rail,M.steelSilver],["extinguishers",fire,M.fireRed],
    ["glass",glass,M.dormWin],["handles",knobs,M.ironDark]]){
    addPart(ctx,parent,id+"-gallery-"+key,mergeGeos(geos),mat);
  }
}

function buildSouthGallery(ctx,parent,M,id,block,floors,back,count){
  const {x0,x1,south:z}=block,w=x1-x0,depth=z-back,cx=(x0+x1)/2;
  const slabs=[],walls=[],rails=[],posts=[],trim=[];
  const third=id==="d3", second=id==="d2";
  const arcs=third?[44.5,55.5,67.5,78.5]:[];
  const left=third?x0+3.55:x0,right=third?x1-3.55:x1;
  for(let floor=0;floor<=floors;floor++){
    const y=.37+floor*FLOOR;
    if(!floor){
      addPart(ctx,parent,id+"-s-ground",G.box(w,y,depth,{x:cx,y:y/2,z:z-depth/2,uvScale:w/3,uvScaleV:1}),M.corridorFloor);
      continue;
    }
    slabs.push(G.box(w,.21,depth,{x:cx,y:y-.105,z:z-depth/2,uvScale:w/3,uvScaleV:1}));
    if(floor===floors){
      const rise=third ? .24 : .48;
      walls.push(G.box(w,rise,depth,{x:cx,y:y+rise/2,z:z-depth/2,uvScale:w/2.2,uvScaleV:.22}));
      continue;
    }
    let start=left;
    for(const end of [...arcs.map(x=>x-1.6),right]){
      const len=end-start,x=(start+end)/2;
      walls.push(G.box(len,.92,.15,{x,y:y+.46,z:z-.076,uvScale:len/2.2,uvScaleV:.45}));
      rails.push(G.box(len,.045,.045,{x,y:y+1.09,z:z-.075}));
      for(let px=start+.14;px<end;px+=1.32)rails.push(G.box(.034,.21,.034,{x:px,y:y+1,z:z-.075}));
      if(!third)trim.push(G.box(len,.081,.038,{x,y:y-.026,z:z+.018}));
      start=end+3.2;
    }
    for(const x of arcs){
      slabs.push(bow(x,z-.03,3.2,.84,y-.21,.21));
      walls.push(bow(x,z,3.2,.84,y,.92,.14));
      rails.push(bow(x,z-.05,3.2,.84,y+1.07,.042,.038));
      for(const t of [-.8,0,.8])rails.push(G.box(.035,.2,.035,{x:x+1.6*t,y:y+1,z:z+.84*(1-t*t)-.07}));
    }
  }
  const step=second?1:2;
  for(let b=0;b<=count;b+=step){
    const x=x0+.175+b*(w-.35)/count;
    posts.push(G.box(.35,floors*FLOOR+.2,.37,{x,y:floors*FLOOR/2+.14,z:z-.22,uvScale:.17,uvScaleV:floors*1.5}));
  }
  addPart(ctx,parent,id+"-s-slabs",mergeGeos(slabs),M.corridorFloor);
  addPart(ctx,parent,id+"-s-walls",mergeGeos(walls),M.whiteTile);
  addPart(ctx,parent,id+"-s-rails",mergeGeos(rails),M.steelSilver);
  addPart(ctx,parent,id+"-s-posts",mergeGeos(posts),M.whiteTile);
  if(trim.length)addPart(ctx,parent,id+"-s-trim",mergeGeos(trim),M.wallTrimBlue);
  const limits=third?[left,right]:[x0+.4,x1-.4];
  addPart(ctx,parent,id+"-s-step",G.box(limits[1]-limits[0],.226,.32,{
    x:(limits[0]+limits[1])/2,y:.113,z:z+.16,
  }),M.stepBeige);
  galleryRooms(ctx,parent,M,id,...limits,back,floors,third?count-2:count);
}

// 248、261、279、281。东西两端各两跑，休息平台朝院内伸出，侧面逐层开大方洞。
function buildOpenStairs(ctx,parent,M){
  const {x0,x1,south:z,stairsEnd:end}=D3;
  const walls=[],steps=[],rails=[],roof=[];
  for(const side of [-1,1]){
    const x=side<0?x0+1.8:x1-1.8;
    for(const dx of [-1.64,1.64]){
      for(const pz of [z+.12,end-.14])walls.push(G.box(.30,16.76,.28,{x:x+dx,y:8.38,z:pz,uvScale:.15,uvScaleV:8}));
    }
    for(let f=0;f<4;f++){
      const y=.37+f*FLOOR,half=y+FLOOR/2;
      steps.push(G.box(3.23,.18,1.1,{x,y:half-.09,z:end-.55}));
      walls.push(G.box(3.56,1.11,.16,{x,y:half+.37,z:end-.08,uvScale:1.6,uvScaleV:.55}));
      rails.push(G.box(3.42,.04,.04,{x,y:half+1.06,z:end-.08}));
      for(const dx of [-1.64,0,1.64])rails.push(G.box(.04,.18,.04,{x:x+dx,y:half+.98,z:end-.08}));
      for(const dir of [1,-1]){
        const sx=x+dir*side*.79;
        for(let j=0;j<9;j++){
          const k=dir>0?j:17-j;
          steps.push(G.box(1.54,.195,.304,{x:sx,y:y+(k+1)*FLOOR/18-.0975,z:z+.15+j*.30}));
        }
        const y0=dir===1?y:y+FLOOR;
        const dx=side*dir*1.63;
        walls.push(G.box(.14,1.15,3.16,{x:x+dx,y:(y0+half)/2+.38,z:z+1.35,rotX:-dir*.542}));
        walls.push(G.box(.16,1.11,1.10,{x:x+dx,y:half+.37,z:end-.55}));
        for(const edge of [dx,side*dir*.045]){
          const rx=x+edge;
          rails.push(tube([rx,y0+1.04,z],[rx,half+1.04,z+2.7],.033));
          for(let j=0;j<=6;j++){
            const py=y0+(half-y0)*j/6;
            rails.push(G.cylinder(.018,.018,1.05,{x:rx,y:py,z:z+.45*j,radialSegments:6}));
          }
        }
      }
    }
    roof.push(G.box(3.62,.19,3.86,{x,y:16.6,z:z+1.9}));
    walls.push(G.box(3.58,.54,.2,{x,y:16.48,z:end-.1}));
  }
  addPart(ctx,parent,"d3-stair-flights",mergeGeos(steps),M.stepBeige);
  addPart(ctx,parent,"d3-stair-walls",mergeGeos(walls),M.whiteTile);
  addPart(ctx,parent,"d3-stair-handrails",mergeGeos(rails),M.steelSilver);
  addPart(ctx,parent,"d3-stair-cover",mergeGeos(roof),M.roofFlat);
}

function buildDorm3(ctx,parent,M){
  const {x0,x1,north:zN,south:zS}=D3;
  const w=x1-x0,cx=(x0+x1)/2,H=5*FLOOR+.6;
  const bays=14,bayW=w/bays,back=zS-2.36;
  // 正面照 291 能分辨从西山墙到门廊中线的七跨。首层门后留出门厅。
  const body=[G.box(w,H-FLOOR,back-zN,{
    x:cx,y:(H+FLOOR)/2,z:(zN+back)/2,uvScale:w/2.2,uvScaleV:(H-FLOOR)/2.2,
  })];
  const wing=w/2-bayW;
  for(const side of [-1,1])body.push(G.box(wing,FLOOR,back-zN,{
    x:cx+side*(bayW+wing/2),y:FLOOR/2,z:(zN+back)/2,uvScale:wing/2.2,uvScaleV:FLOOR/2.2,
  }));
  body.push(G.box(2*bayW,FLOOR,back-zN-2.8,{x:cx,y:FLOOR/2,z:(zN+2.8+back)/2,uvScale:3.6,uvScaleV:1.5}));
  addPart(ctx,parent,"d3-main-body",mergeGeos(body),M.whiteTile);
  addPart(ctx,parent,"d3-vestibule",G.box(7.95,2.84,.05,{x:cx,y:1.78,z:zN+2.77}),M.recess);
  const depth=zS-zN;
  addPart(ctx,parent,"d3-roof-slab",G.box(w-.48,.16,depth-.42,{
    x:cx,y:H+.04,z:(zN+zS)/2,uvScale:8,uvScaleV:2,
  }),M.roofFlat);
  addPart(ctx,parent,"d3-roof-rooms",mergeGeos([x0+6.2,x1-6.4].map(x=>
    G.box(5.3,2.52,4.4,{x,y:H+1.26,z:6.6,uvScale:2.5,uvScaleV:1.2}))),M.whiteTile);

  northRooms(ctx,parent,M,"d3",D3,5,bays);
  const piers=[],brows=[],caps=[],hedge=[],grates=[],strips=[];
  for(let b=0;b<=bays;b++){
    const x=x0+b*bayW,base=b===7?FLOOR:0;
    piers.push(G.box(.30,H-base,.26,{x,y:(base+H)/2,z:zN-.10,uvScale:.16,uvScaleV:7.5}));
    if(b===bays)break;
    const bx=x+bayW/2;
    caps.push(bow(bx,zN,bayW-.06,-1.24,H-.98,.98));
    const entrance=b===6||b===7;
    for(let floor=entrance?1:0;floor<4;floor++){
      brows.push(bow(bx,zN,bayW-.27,-.62,2.8+floor*FLOOR,.21));
    }
    if(!entrance){
      const h=.71+.07*Math.cos(1.4*b);
      hedge.push(clippedHedge(bx,.23+h/2,zN-.54,bayW-.38,h,.77));
    }
  }
  for(const side of [-1,1]){
    const x=cx+side*(4+wing/2);
    strips.push(G.box(wing,.22,1.37,{x,y:.11,z:zN-.685,uvScale:8,uvScaleV:.6}));
    grates.push(G.box(wing,.042,.18,{x,y:.064,z:zN-1.49}));
    for(let i=0;i<4;i++){
      const sx=x-wing/2+2+i*6;
      for(let j=-4;j<=4;j++)piers.push(G.box(.032,.024,.19,{x:sx+j*.055,y:.094,z:zN-1.49}));
    }
  }
  addPart(ctx,parent,"d3-n-piers",mergeGeos(piers),M.whiteTile);
  addPart(ctx,parent,"d3-n-eyebrows",mergeGeos(brows),M.eyebrowGrey);
  addPart(ctx,parent,"d3-n-top-canopies",mergeGeos(caps),M.whiteTile);
  addPart(ctx,parent,"d3-n-hedges",mergeGeos(hedge),M.leaf);
  addPart(ctx,parent,"d3-n-drain",mergeGeos(grates),M.ironDark);
  addPart(ctx,parent,"d3-apron-n",mergeGeos(strips),M.groundCurb);

  // 282、283 的平直门槛与弧形石材包边。斜方柱共用台阶前端的柱脚。
  addPart(ctx,parent,"d3-port-steps",mergeGeos([
    G.box(8.16,.23,3.12,{x:cx,y:.115,z:zN-1.56}),
    G.box(8,.14,5.60,{x:cx,y:.30,z:zN}),
  ]),M.stepBeige);
  addPart(ctx,parent,"d3-port-canopy",bow(cx,zN,9.9,-3.52,3.27,1.31),M.porticoStone);
  addPart(ctx,parent,"d3-port-soffit",bow(cx,zN,9.84,-3.49,3.215,.06),M.stepBeige);
  const supports=[],gate=[];
  for(const side of [-1,1]){
    const tilt=Math.atan2(1.24,2.92);
    supports.push(G.box(.41,3.19,.46,{x:cx+side*.80,y:1.79,z:zN-2.51,rotZ:-side*tilt}));
    supports.push(G.box(.38,2.94,.4,{x:cx+side*3.82,y:1.8,z:zN-.24}));
    supports.push(G.cylinder(.22,.22,.045,{x:cx+side*2.6,y:3.17,z:zN-1.41}));
  }
  addPart(ctx,parent,"d3-v-columns",mergeGeos(supports),M.marbleVCol);
  for(let i=0;i<=48;i++){
    const x=cx-3.6+i*.15;
    gate.push(G.box(i%12 ? .024 : .059,2.85,.053,{x,y:1.79,z:zN+.048}));
    if(i<48 && i%2===0)for(const y of [1.13,2.24])for(const s of [-1,1]){
      gate.push(G.box(.017,.96,.024,{x:x+.15,y,z:zN+.013,rotZ:s*.31}));
    }
  }
  for(const y of [.4,1.66,3.17])gate.push(G.box(7.36,.045,.068,{x:cx,y,z:zN+.05}));
  addPart(ctx,parent,"d3-port-grille",mergeGeos(gate),M.steelSilver);

  buildSouthGallery(ctx,parent,M,"d3",D3,5,back,bays);
  buildOpenStairs(ctx,parent,M);

  // 西山墙「学生宿舍 3 号 楼」立体标识牌（宿舍 20.14, 2.19 & 24.68, 7.82 实拍！）
  addTextPlane(ctx, parent, "d3-west-sign", {
    x: x0 - 0.06, y: 6.2, z: zN + 4.8, w: 4.8, h: 2.4, facing: "x-", mat: M.signDorm3, offset: 0.02,
  });

  // 288 东北角铁栏下的白砖墙沿 U 形落低，保留墙柱外的 15 限速牌。
  const wallProfile=[[89.5,0],[92.58,0],[92.58,2.36],[91.97,2.36],[91.97,1.21],
    [91.91,.95],[91.74,.73],[91.46,.61],[90.22,.61],[89.91,.72],[89.68,.96],[89.5,1.28]];
  addPart(ctx,parent,"d3-east-wall",G.extrude(shapeXZ(wallProfile),{depth:.34,z:-1.38}),M.whiteTile);
  const eastRailBars=[];
  for(let x=89.64;x<91.98;x+=.143){
    eastRailBars.push(G.box(.023,1.76,.023,{x,y:1.45,z:-1.24}));
  }
  for(const y of [1.07,2.16])eastRailBars.push(G.box(2.44,.04,.04,{x:90.76,y,z:-1.24}));
  addPart(ctx,parent,"d3-east-wall-rail",mergeGeos(eastRailBars),M.ironDark);
  buildShrubBatch(ctx,parent,"d3-return-shrubs",[
    {x:90.31,z:-.37,r:.84,y:.28,hScale:1.54,seed:636},
    {x:91.05,z:-.32,r:.81,y:.31,hScale:1.82,seed:638},
  ],M);

  // 西侧整洁设备小院 + 校园电动车集中充电棚 + 院内 3 座不锈钢圆柱水塔与通透铁艺围笼（#08, #17, #24, #33 实拍！）
  // 1) 西北门洞白瓷砖围墙（z = -1.6, x ∈ [29.4, 33.5]）+ 真实镂空竖条铁艺安全门（绝不做实心铁板！）
  const yardEntrance=[
    G.box(1.95,2.68,.3,{x:30.375,y:1.34,z:-1.6}),
    G.box(2.15,.54,.3,{x:32.425,y:2.41,z:-1.6}),
    G.box(.38,2.14,.3,{x:33.31,y:1.07,z:-1.6}),
  ];
  addPart(ctx,parent,"d3-nw-wall",mergeGeos(yardEntrance),M.whiteTile);
  const taps=[];
  for(const [x,w] of [[30.2,.82],[33.28,.3]]){
    for(const side of [-1,1])taps.push(G.cylinder(.067,.067,.63,{x:x+side*w/2,y:.08,z:-1.91}));
    taps.push(G.box(w+.1,.14,.14,{x,y:.68,z:-1.91}),G.box(.074,.12,.074,{x,y:.78,z:-1.91}));
  }
  addPart(ctx,parent,"d3-nw-water-pipes",mergeGeos(taps),M.acBody);
  addPart(ctx, parent, "d3-yard-floor", G.box(4.1, 0.12, 17.4, { x: 31.45, y: 0.06, z: 7.1 }), M.groundConcrete);
  // 院子南口封闭短墙（z = 15.8）与通透铁栏门
  addPart(ctx, parent, "d3-sw-wall", G.box(1.7, 2.55, 0.28, { x: 30.25, y: 1.28, z: 15.8 }), M.whiteTile);
  const nwGateBars = [
    G.box(2.15, 0.05, 0.05, { x: 32.38, y: 0.22, z: -1.6 }),
    G.box(2.15, 0.05, 0.05, { x: 32.38, y: 1.15, z: -1.6 }),
    G.box(2.15, 0.05, 0.05, { x: 32.38, y: 2.10, z: -1.6 }),
    G.box(2.25, 0.05, 0.05, { x: 32.25, y: 0.22, z: 15.8 }),
    G.box(2.25, 0.05, 0.05, { x: 32.25, y: 2.15, z: 15.8 }),
  ];
  for (let gx = 31.42; gx <= 33.36; gx += 0.18) {
    nwGateBars.push(G.box(0.025, 1.92, 0.025, { x: gx, y: 1.16, z: -1.6 }));
    nwGateBars.push(G.box(0.025, 1.96, 0.025, { x: gx, y: 1.18, z: 15.8 }));
  }
  addPart(ctx, parent, "d3-nw-gate", mergeGeos(nwGateBars), M.ironDark);

  // 2) 西侧南北向充电棚（后墙 x = 29.4, 棚顶 x ∈ [26.7, 29.5], z ∈ [-1.2, 16.2]，精准收口在三号楼南缘，留出三/二号楼通道！#17 & #33 实拍！）
  addPart(ctx, parent, "d3-shed-pad", G.box(2.75, 0.16, 17.4, { x: 28.05, y: 0.08, z: 7.5 }), M.groundConcrete);
  addPart(ctx, parent, "d3-shed-wall", G.box(0.28, 2.55, 17.4, { x: 29.4, y: 1.28, z: 7.5 }), M.shedWall);
  addPart(ctx, parent, "d3-shed-roof", G.box(3.0, 0.08, 17.8, {
    x: 28.0, y: 2.52, z: 7.5, rotZ: 0.11,
  }), M.shedRoofBlue);
  const shedPosts=[];
  for(let z=-1.29;z<16.37;z+=.26)shedPosts.push(G.box(3.02,.036,.032,{x:28,y:2.565,z,rotZ:.11}));
  for(const x of [26.72,28.05,29.28]){
    shedPosts.push(G.box(.056,.085,17.64,{x,y:2.45+.11*(x-28),z:7.5}));
  }
  const chargers=[];
  for(let i=0;i<8;i++){
    const z=.55+i*1.86;
    chargers.push(G.box(.13,.19,.27,{x:29.21,y:1.17,z}));
    chargers.push(G.tube([[29.12,1.14,z],[29.03,.83,z-.09],[29.06,.64,z+.06],[29.12,1.1,z+.08]],.012,
      {tubularSegments:8,radialSegments:5}));
  }
  addPart(ctx,parent,"d3-shed-chargers",mergeGeos(chargers),M.ironDark);
  for (let pz = -1.0; pz <= 16.05; pz += 2.83) {
    shedPosts.push(G.cylinder(0.042, 0.042, 2.28, { x: 26.78, y: 0.14, z: pz, radialSegments: 8 }));
  }
  addPart(ctx, parent, "d3-shed-posts", mergeGeos(shedPosts), M.steelSilver);
  // 充电棚南端内墙红色灭火器（#17 / #33 清晰可见！）
  addPart(ctx, parent, "d3-shed-ext", G.cylinder(0.075, 0.075, 0.52, { x: 29.16, y: 1.35, z: 15.2, radialSegments: 10 }), M.fireRed);

  // 275 西侧水箱的水平压筋、上水管和前后护网。
  const tanks=[],ribs=[];
  for(const z of [4.2,8.2,12.2]){
    const x=30.95;
    tanks.push(G.cylinder(1.12,1.12,2.86,{x,y:.14,z,radialSegments:28}));
    for(let i=0;i<24;i++){
      ribs.push(G.cylinder(1.138,1.138,.029,{x,y:.22+.118*i,z,radialSegments:28,openEnded:true}));
    }
    tanks.push(G.cylinder(.04,.04,3.01,{x:x+1.19,y:.12,z,radialSegments:8}));
    tanks.push(G.box(1.26,.08,.08,{x:x+.59,y:3.12,z}));
    tanks.push(G.cylinder(.20,.20,.13,{x,y:3,z,radialSegments:16}));
  }
  addPart(ctx,parent,"d3-watertanks",mergeGeos(tanks),M.steelSilver);
  addPart(ctx,parent,"d3-tank-ribs",mergeGeos(ribs),M.acBody);
  const cageBars = [
    G.box(0.05, 0.05, 12.2, { x: 32.25, y: 0.30, z: 8.2 }),
    G.box(0.05, 0.05, 12.2, { x: 32.25, y: 1.25, z: 8.2 }),
    G.box(0.05, 0.05, 12.2, { x: 32.25, y: 2.18, z: 8.2 }),
  ];
  for (let cz = 2.2; cz <= 14.25; cz += 0.30) {
    cageBars.push(G.box(0.025, 2.02, 0.025, { x: 32.25, y: 1.18, z: cz }));
  }
  for(const z of [2.11,14.29]){
    for(let x=29.56;x<32.27;x+=.147)cageBars.push(G.box(.022,2.05,.022,{x,y:1.18,z}));
    for(const y of [.3,1.25,2.18])cageBars.push(G.box(2.72,.045,.045,{x:30.9,y,z}));
  }
  addPart(ctx, parent, "d3-tank-cage", mergeGeos(cageBars), M.ironDark);

  const VM = makeVehicleMaterials(ctx, "d3veh");
  const d3Colors = ["pink", "white", "grey", "red", "blue", "grey", "white","grey"];
  const d3Scooters = d3Colors.map((color, i) => ({
    x: 28.1+.16*Math.sin(i*2.1), z: .55+i*1.86, y: .16, rotY: Math.PI/2+.24*Math.cos(i*1.8), color, box: i%2===0,
  }));
  buildScooterBatch(ctx, parent, "d3-shed-scooters", d3Scooters, VM);
}

/* ==================== 3. 学生宿舍 2 号楼（严格对齐平面图与航拍 z∈[20.5,30.7]）+ 9.6m蓝白教职工车棚 + 整条齐平围墙与两座宿舍大门 ==================== */
function buildDorm2AndBulletinWall(ctx, parent, M) {
  // 按校园平面图 + DJI_0963_f2 + #28/#29/#31/#32/#33 实拍 1:1 定位：
  // 二号楼 3 层，x∈[31.8, 89.5], z∈[20.5, 30.7]：西山墙正对教职工车棚南半段与办公楼东北翼，西南入口铁门斜对教职工车棚！
  const {x0,x1,north:zN,south:zS}=D2;
  const w=x1-x0,cx=(x0+x1)/2,d=zS-zN,cz=(zN+zS)/2;
  const floors=3,H=floors*FLOOR+.85;
  const bays = 14;

  // 主体房间区（z ∈ [20.5, 27.9]）+ 南侧开放外走廊（z ∈ [27.9, 30.7]）
  const bodyD = 7.4;
  addPart(ctx, parent, "d2-body", G.box(w, H, bodyD, {
    x: cx, y: H / 2, z: zN + bodyD / 2, uvScale: w / 2.2, uvScaleV: H / 2.2,
  }), M.whiteTile);
  addPart(ctx, parent, "d2-roof", G.box(w - 0.5, 0.18, d - 0.5, {
    x: cx, y: H + 0.04, z: cz,
  }), M.roofFlat);
  // 西端实心白砖山墙（覆盖外走廊侧面，挂「学生宿舍 2 号 楼」字牌 + 底部水泥台、白色排水管与防疫/平面图展板 #36 实拍！）
  addPart(ctx, parent, "d2-west-gable", G.box(0.45, H, d, {
    x: x0 + 0.22, y: H / 2, z: cz, uvScale: d / 2.2, uvScaleV: H / 2.2,
  }), M.whiteTile);
  addPart(ctx, parent, "d2-west-plinth", G.box(0.42, 0.42, d + 0.1, {
    x: x0 - 0.18, y: 0.21, z: cz,
  }), M.groundCurb);
  addPart(ctx, parent, "d2-west-pipe", G.cylinder(0.055, 0.055, d, {
    x: x0 - 0.08, y: 0.48, z: zN, rotX: Math.PI / 2, radialSegments: 8,
  }), M.shedWall);
  addTextPlane(ctx, parent, "d2-west-sign", {
    x: x0 - 0.05, y: 6.1, z: cz - 0.6, w: 4.2, h: 2.1, facing: "x-", mat: M.signDorm2, offset: 0.02,
  });
  addTextPlane(ctx, parent, "d2-west-posters", {
    x: x0 - 0.05, y: 1.55, z: zS - 3.2, w: 4.8, h: 1.55, facing: "x-", mat: M.d2GablePosters, offset: 0.02,
  });

  northRooms(ctx,parent,M,"d2",D2,floors,bays);
  buildSouthGallery(ctx,parent,M,"d2",D2,floors,zN+bodyD,bays);
  addPart(ctx,parent,"d2-parapet",mergeGeos([zN+.11,zS-.11].map(z=>
    G.box(w,.69,.22,{x:cx,y:H+.34,z,uvScale:w/2.2,uvScaleV:.36}))),M.tilePlinth);
  addPart(ctx,parent,"d2-roof-stair",G.box(6.2,1.82,3.2,{
    x:cx+1.2,y:H+.92,z:zN+2.1,uvScale:3,uvScaleV:1,
  }),M.plasterWall);

  // ==================== 办公楼东北角「教职工车棚」1:1 重建（DJI_0963_f2 + #32 + #33 实拍！） ====================
  // 紧贴办公楼东北翼北墙 z=24.1 向北延展至 z=14.5（总长 9.6m），南半浅蓝彩钢瓦 + 北半银白彩钢瓦，西高东低斜顶+轻型桁架钢梁，东檐挑出过路沿至 x=25.05！
  addPart(ctx, parent, "office-staff-shed-pad", G.box(4.35, 0.28, 9.6, {
    x: 22.48, y: 0.14, z: 19.3,
  }), M.groundConcrete);
  addPart(ctx, parent, "office-staff-shed-curb", G.box(0.28, 0.32, 9.6, {
    x: 24.66, y: 0.16, z: 19.3,
  }), M.groundCurb);
  // 蓝白双段斜顶（西缘 x=20.15 高 y=3.14 → 东檐 x=25.05 低 y=2.40，rotZ = -0.15）
  addPart(ctx, parent, "office-staff-shed-roof-s", G.box(4.95, 0.07, 4.95, {
    x: 22.60, y: 2.76, z: 21.65, rotZ: -0.15,
  }), M.shedRoofCyan);
  addPart(ctx, parent, "office-staff-shed-roof-n", G.box(4.95, 0.07, 4.95, {
    x: 22.60, y: 2.76, z: 16.75, rotZ: -0.15,
  }), M.shedRoofWhite);
  // 4 榀通透钢管柱 + 菱形/三角形钢桁架梁 + 5 根纵檩条（#33 实拍！）
  const oShedFrame = [];
  for (const pz of [14.8, 17.8, 20.8, 23.8]) {
    oShedFrame.push(
      G.cylinder(0.046, 0.046, 2.26, { x: 24.12, y: 0.28, z: pz, radialSegments: 8 }),
      G.cylinder(0.046, 0.046, 2.76, { x: 20.65, y: 0.28, z: pz, radialSegments: 8 }),
      // 顶部斜弦 + 水平底弦 + 腹杆
      G.box(4.80, 0.05, 0.05, { x: 22.58, y: 2.70, z: pz, rotZ: -0.15 }),
      G.box(3.55, 0.045, 0.045, { x: 22.38, y: 2.40, z: pz }),
      G.box(0.04, 0.42, 0.04, { x: 21.6, y: 2.62, z: pz }),
      G.box(0.04, 0.28, 0.04, { x: 22.8, y: 2.54, z: pz }),
    );
  }
  for (let pi = 0; pi < 5; pi++) {
    const px = 20.4 + pi * 1.10;
    const py = 3.04 - pi * 0.165;
    oShedFrame.push(G.box(0.04, 0.04, 9.7, { x: px, y: py, z: 19.25 }));
  }
  addPart(ctx, parent, "office-staff-shed-posts", mergeGeos(oShedFrame), M.ironDark);
  // 办公楼东北翼北墙蓝牌「通告 / 教职工车棚」（避开东侧立柱完整清晰展示！#32 右侧实拍！）
  addTextPlane(ctx, parent, "office-staff-shed-sign", {
    x: 23.05, y: 2.08, z: 24.06, w: 1.65, h: 0.66, facing: "z-", mat: M.staffShedSign, offset: 0.02,
  });
  // 教职工车棚内整齐停放的 5 辆电动车（#33 实拍！）
  const VM2 = makeVehicleMaterials(ctx, "offveh");
  buildScooterBatch(ctx, parent, "office-shed-scooters", [
    { x: 22.4, z: 16.0, y: 0.28, rotY: -Math.PI / 2 + 0.08, color: "blue", box: true },
    { x: 22.5, z: 17.6, y: 0.28, rotY: -Math.PI / 2 - 0.06, color: "grey", box: false },
    { x: 22.3, z: 19.3, y: 0.28, rotY: -Math.PI / 2 + 0.05, color: "grey", box: true },
    { x: 22.5, z: 21.0, y: 0.28, rotY: -Math.PI / 2 - 0.07, color: "white", box: true },
    { x: 22.3, z: 22.6, y: 0.28, rotY: -Math.PI / 2 + 0.06, color: "blue", box: true },
  ], VM2);

  // ==================== 宿舍西侧整条齐平围墙线（x = 31.8，严格齐平二号楼西山墙，含二号楼铁门 + 4跨宣传栏与拱形花窗 + 一号楼大门 + 南门柱直连球场栏杆！） ====================
  const wx = 31.8;

  // A) 二号楼西南侧短翼墙（z ∈ [30.7, 32.8]，无缝连接二号楼西山墙，贴「七步洗手法 / 溺水警钟」#28/#29 实拍！）
  addPart(ctx, parent, "d2-gate-wing-plinth", G.box(0.46, 0.50, 2.1, { x: wx, y: 0.25, z: 31.75 }), M.tilePlinth);
  addPart(ctx, parent, "d2-gate-wing-body", G.box(0.44, 1.98, 2.1, {
    x: wx, y: 0.50 + 0.99, z: 31.75, uvScale: 1.2, uvScaleV: 1.2,
  }), M.whiteTile);
  addTextPlane(ctx, parent, "d2-gate-wing-posters", {
    x: wx - 0.24, y: 1.48, z: 31.75, w: 1.85, h: 1.38, facing: "x-", mat: M.d2GatePosters, offset: 0.01,
  });

  // B) 二号楼双开尖头铁艺大门（z ∈ [32.8, 35.8]，宽 3.0m，斜对办公楼教职工车棚，直通二号楼南走廊与中庭！#28/#29 实拍！）
  addPart(ctx, parent, "d2-gate-sill", G.box(0.50, 0.14, 3.0, { x: wx, y: 0.07, z: 34.3 }), M.groundCurb);
  const g2Bars = [
    G.box(0.06, 0.06, 2.94, { x: wx, y: 0.22, z: 34.3 }),
    G.box(0.06, 0.06, 2.94, { x: wx, y: 1.28, z: 34.3 }),
    G.box(0.06, 0.06, 2.94, { x: wx, y: 2.32, z: 34.3 }),
    G.box(0.07, 2.55, 0.07, { x: wx, y: 1.42, z: 34.26 }),
    G.box(0.07, 2.55, 0.07, { x: wx, y: 1.42, z: 34.34 }),
  ];
  for (let gz = 32.94; gz <= 35.68; gz += 0.17) {
    g2Bars.push(G.box(0.028, 2.66, 0.028, { x: wx, y: 1.48, z: gz }));
  }
  addPart(ctx, parent, "d2-gate-steel", mergeGeos(g2Bars), M.ironDark);

  // C) 连续 20.6m 四跨白瓷砖宣传栏围墙（z ∈ [35.8, 56.4]，含中段真实贯通拱形扇面镂空窗 z∈[46.7, 48.3]！#31/#34/#38/#40 实拍！）
  const bwZ0 = 35.8, bwWin0 = 46.7, bwWin1 = 48.3, bwZ1 = 56.4;
  const bwLen = bwZ1 - bwZ0, bwCZ = (bwZ0 + bwZ1) / 2;
  // 连续灰色瓷砖勒脚 + 顶部棕红挑檐与面向西侧的浅蓝顶饰板（东面齐平墙体，不再出现从后面看像“怪墙”的悬空蓝脊！）
  addPart(ctx, parent, "d2-bwall-plinth", G.box(0.48, 0.50, bwLen, { x: wx, y: 0.25, z: bwCZ }), M.tilePlinth);
  // 墙身北段（z ∈ [35.8, 46.7]）+ 墙身南段（z ∈ [48.3, 56.4]）+ 拱窗下矮墙与上过梁
  const lenN = bwWin0 - bwZ0, lenS = bwZ1 - bwWin1, winW = bwWin1 - bwWin0, winCZ = (bwWin0 + bwWin1) / 2;
  addPart(ctx, parent, "d2-bwall-body-n", G.box(0.44, 1.98, lenN, {
    x: wx, y: 0.50 + 0.99, z: bwZ0 + lenN / 2, uvScale: lenN / 1.8, uvScaleV: 1.2,
  }), M.whiteTile);
  addPart(ctx, parent, "d2-bwall-body-s", G.box(0.44, 1.98, lenS, {
    x: wx, y: 0.50 + 0.99, z: bwWin1 + lenS / 2, uvScale: lenS / 1.8, uvScaleV: 1.2,
  }), M.whiteTile);
  addPart(ctx, parent, "d2-bwall-win-sill", G.box(0.44, 0.54, winW, { x: wx, y: 0.50 + 0.27, z: winCZ }), M.whiteTile);
  addPart(ctx, parent, "d2-bwall-win-lintel", G.box(0.44, 0.44, winW, { x: wx, y: 2.26, z: winCZ }), M.whiteTile);
  // 252 中上下两道弧边和向外张开的竖格。
  const fanBars=[],sides=[];
  for(const y of [1.08,1.70]){
    const points=Array.from({length:17},(_,i)=>{
      const t=i/8-1;
      return [wx,y+.27*(1-t*t),winCZ+t*(y<1.4 ? .49 : .77)];
    });
    fanBars.push(G.tube(points,.045,{tubularSegments:16,radialSegments:6}));
  }
  for(let i=-4;i<=4;i++){
    const t=i/4,y=1.08+.27*(1-t*t);
    fanBars.push(tube([wx,y,winCZ+t*.49],[wx,y+.62,winCZ+t*.77],.033));
  }
  for(const s of [-1,1])sides.push(G.box(.44,.97,.15,{x:wx,y:1.53,z:winCZ+s*.73}));
  addPart(ctx,parent,"d2-bwall-reveals",mergeGeos(sides),M.whiteTile);
  addPart(ctx,parent,"d2-bwall-fan-lattice",mergeGeos(fanBars),M.wallCapBrown);
  // 顶部棕红压顶挑檐（东缘齐平墙体 x=32.02，西缘挑出遮雨至 x=31.36！）+ 浅蓝彩钢前沿饰板
  addPart(ctx, parent, "d2-bwall-cap", G.box(0.66, 0.14, bwLen + 0.16, { x: wx - 0.11, y: 2.55, z: bwCZ }), M.wallCapBrown);
  addPart(ctx, parent, "d2-bwall-blue", G.box(0.10, 0.28, bwLen, { x: wx - 0.36, y: 2.75, z: bwCZ }), M.wallTrimBlue);
  // 4 块实拍玻璃宣传橱窗贴图（朝西面向通道与停车场！）
  addTextPlane(ctx, parent, "d2-bwall-art-1", {
    x: wx - 0.23, y: 1.48, z: 38.8, w: 4.4, h: 1.46, facing: "x-", mat: M.board1, offset: 0.01,
  });
  addTextPlane(ctx, parent, "d2-bwall-art-2", {
    x: wx - 0.23, y: 1.48, z: 43.9, w: 4.3, h: 1.46, facing: "x-", mat: M.board2, offset: 0.01,
  });
  addTextPlane(ctx, parent, "d2-bwall-art-3", {
    x: wx - 0.23, y: 1.48, z: 50.6, w: 3.4, h: 1.46, facing: "x-", mat: M.board2, offset: 0.01,
  });
  addTextPlane(ctx, parent, "d2-bwall-art-4", {
    x: wx - 0.23, y: 1.48, z: 54.4, w: 2.9, h: 1.46, facing: "x-", mat: M.board3, offset: 0.01,
  });

  // D) 一号楼双开尖头铁艺大门（z ∈ [56.4, 59.6]，宽 3.2m，正对一号楼南走廊入口通道，紧靠南球场北围栏！#38/#40 实拍！）
  addPart(ctx, parent, "d1-gate-sill", G.box(0.50, 0.14, 3.2, { x: wx, y: 0.07, z: 58.0 }), M.groundCurb);
  const g1Bars = [
    G.box(0.06, 0.06, 3.14, { x: wx, y: 0.22, z: 58.0 }),
    G.box(0.06, 0.06, 3.14, { x: wx, y: 1.28, z: 58.0 }),
    G.box(0.06, 0.06, 3.14, { x: wx, y: 2.32, z: 58.0 }),
    G.box(0.07, 2.55, 0.07, { x: wx, y: 1.42, z: 57.96 }),
    G.box(0.07, 2.55, 0.07, { x: wx, y: 1.42, z: 58.04 }),
  ];
  for (let gz = 56.55; gz <= 59.48; gz += 0.18) {
    g1Bars.push(G.box(0.028, 2.66, 0.028, { x: wx, y: 1.48, z: gz }));
  }
  addPart(ctx, parent, "d1-gate-steel", mergeGeos(g1Bars), M.ironDark);

  // E) 一号楼大门南侧白瓷砖门柱墙（z ∈ [59.6, 62.8]，严丝合缝交汇南球场北围栏 z=62.8 与一号楼南标语墙！#38/#40 实拍！）
  addPart(ctx, parent, "d1-gate-pier-plinth", G.box(0.48, 0.50, 3.2, { x: wx, y: 0.25, z: 61.2 }), M.tilePlinth);
  addPart(ctx, parent, "d1-gate-pier-body", G.box(0.44, 2.02, 3.2, {
    x: wx, y: 0.50 + 1.01, z: 61.2, uvScale: 1.8, uvScaleV: 1.2,
  }), M.whiteTile);
  addTextPlane(ctx, parent, "d1-gate-pier-signs", {
    x: wx - 0.24, y: 1.68, z: 60.8, w: 1.35, h: 1.65, facing: "x-", mat: M.d1GateSigns, offset: 0.01,
  });
}

// 266、274、279、281 和 1042 共同定位。沿三号楼走廊留灰色通道，
// 两端绕开楼梯。二号楼朝南的院子由西铁门接入，铺水泥。
function buildDormCourtyard(ctx,parent,M){
  const west=32,east=90.22;
  const rect=(a,b,c,d,top,repeat)=>G.box(c-a,top,d-b,{
    x:(a+c)/2,y:top/2,z:(b+d)/2,uvScale:(c-a)/repeat,uvScaleV:(d-b)/repeat,
  });
  const deck=[
    rect(west,15.8,33.5,20.5,.11,4.8),
    rect(33.5,12,89.5,20.5,.11,4.8),
    rect(89.5,-1,90.22,20.5,.11,4.8),
    rect(89.5,20.5,east,30.7,.11,4.8),
    rect(west,30.7,east,45.8,.1,4.8),
  ];
  addPart(ctx,parent,"dorm-yard-paving",mergeGeos(deck),M.groundConcrete);
  const outline=[[34.3,16.36],[37.65,16.36],[37.65,14.06],[85.31,14.06],
    [85.31,16.36],[88.62,16.36],[88.62,20.04],[34.3,20.04]];
  function inlay(points,y,tile){
    const geo=G.prism(shapeXZ(points),.016,{y});
    const {position,uv}=geo.attributes;
    for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/tile,position.getZ(i)/tile);
    return geo;
  }
  addPart(ctx,parent,"d3-yard-border",inlay(outline,.11,1.8),M.groundBrickTrim);
  addPart(ctx,parent,"d3-yard-yellow",inlay([[34.56,16.62],[37.91,16.62],[37.91,14.32],
    [85.05,14.32],[85.05,16.62],[88.36,16.62],[88.36,19.78],[34.56,19.78]],.126,2.24),M.groundYellowTile);
  addPart(ctx,parent,"d3-yard-grass",rect(34.3,20.04,88.62,20.50,.132,2),M.groundGrass);
  const rims=[],soil=[],bushes=[],twigs=[],buds=[],foliage=[];
  for(const [i,[x,z,r,height]] of [
    [42.3,17.78,1.46,1.4],[56.1,17.51,1.68,1.15],[69.84,17.72,1.55,1.56],[83.37,17.54,1.43,1.68],
  ].entries()){
    rims.push(G.lathe([[r-.19,.17],[r,.17],[r,.46],[r-.19,.46],[r-.19,.17]],
      {x,z,segments:36,uvScale:r*3,uvScaleV:.6}));
    soil.push(G.cylinder(r-.18,r-.18,.26,{x,y:.14,z,radialSegments:36}));
    const top=[x-.09,.4+height,z+.08];
    twigs.push(tube([x,.39,z],top,.052));
    for(let j=0;j<10;j++){
      const a=j*2.4+i,spread=j<5?.35:r*.52;
      const px=x+spread*Math.cos(a),pz=z+spread*Math.sin(a);
      const py=j<5?top[1]+.21*Math.sin(a):.69+.08*Math.sin(a);
      if(j<5)twigs.push(tube([x,.4+height*.51,z],[px,py,pz],.024));
      bushes.push({x:px,z:pz,y:py-.23,r:j<5?.46:.39,hScale:1.12,seed:791+i*15+j});
      if(j>=5)twigs.push(tube([px,.38,pz],[px,py,pz],.023));
      foliage.push(leafSurface(organicFoliageGeo(j<5 ? .37 : .32,{
        x:px,y:py,z:pz,scaleY:j<5 ? 1.08 : 1.32,amp:.25,seed:j+20*i,
      })));
      if(i!==3&&j%2===0)for(let k=0;k<4;k++){
        buds.push(G.sphere(.05,{x:px+.22*Math.cos(k*2),y:py+.24,z:pz+.22*Math.sin(k*2),widthSegments:6,heightSegments:4}));
      }
    }
  }
  addPart(ctx,parent,"court-bed-rims",mergeGeos(rims),M.whiteTile);
  addPart(ctx,parent,"court-bed-soil",mergeGeos(soil),M.soil);
  addPart(ctx,parent,"court-bush-twigs",mergeGeos(twigs),M.treeBarkDark);
  addPart(ctx,parent,"court-bush-buds",mergeGeos(buds),M.flowerRed);
  addPart(ctx,parent,"court-bush-foliage",mergeGeos(foliage),M.leaf);
  buildShrubBatch(ctx,parent,"court-bed-leaves",bushes,M);
  const poles=[];
  for(const x of [39.4,52.6,66.8,79.2,86.1]){
    const z=19.12;
    poles.push(G.cylinder(.025,.038,1.93,{x,y:.14,z,radialSegments:8}));
    for(const side of [-1,1])poles.push(tube([x,1.86,z],[x,2.19,z+side*.45],.018));
  }
  for(const z of [18.67,19.57])poles.push(G.box(46.7,.018,.018,{x:62.75,y:2.19,z}));
  addPart(ctx,parent,"d3-yard-lines",mergeGeos(poles),M.wallCapBrown);

  // 从二号楼院门望入，右侧有带小窗、门和蓝牌的低矮附房（260）。
  addPart(ctx,parent,"d2-outbuilding",G.box(9.3,3.08,4.65,{
    x:41.5,y:1.54,z:42.25,uvScale:4,uvScaleV:2,
  }),M.plasterWall);
  addPart(ctx,parent,"d2-outbuilding-cap",G.box(9.8,.16,5.05,{x:41.5,y:3.13,z:42.25}),M.roofFlat);
  const sideOpenings=[G.box(.07,2.28,1.12,{x:36.84,y:1.24,z:41.25})];
  for(const x of [38.77,41.23,44.53])sideOpenings.push(G.box(1.45,1.32,.06,{x,y:1.68,z:39.91}));
  addPart(ctx,parent,"d2-outbuilding-openings",mergeGeos(sideOpenings),M.dormWin);
  addPart(ctx,parent,"d2-outbuilding-plate",G.box(.045,.46,1.12,{x:36.79,y:2.67,z:41.25}),M.wallTrimBlue);
  addPart(ctx,parent,"court-east-wall-low",G.box(.34,1.05,46.8,{x:90.4,y:.52,z:22.4}),M.whiteTile);
  const edge=group(ctx,"court-east-hedge",parent);
  addPart(ctx,edge,"court-east-clipped",clippedHedge(90.75,1.03,23.9,.75,1.83,42.8,true),M.leaf);
  buildDormScreens(ctx,edge,M);
}

// 椰树大道西侧两处封口。实体花池参与行走碰撞，枝叶只用于遮挡视线。
function buildDormScreens(ctx,parent,M){
  const boxes=[],soil=[],rim=[],green=[],tips=[];
  const rnd=makeRng(19547);
  function bed(x0,z0,x1,z1){
    const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;
    boxes.push(G.box(w,.36,d,{x,y:.22,z}));
    rim.push(G.box(w,.055,d,{x,y:.4275,z}));
    soil.push(G.box(w-.14,.024,d-.14,{x,y:.462,z}));
  }
  // 北边接二号楼的实墙，南边贴到一号楼北墙，保留原绿篱外侧的树穴。
  bed(89.5,27.75,90.22,30.7);
  bed(88.72,30.7,90.22,45.8);
  // 一号楼敞廊东端一直封至器械室，L 形回折避开 (86.2,63.7) 行道树。
  bed(90.5,54.18,91.59,62.87);
  bed(88.84,57.62,90.5,61.8);
  bed(83.12,61.8,90.5,62.87);
  bed(83.12,62.87,84.32,63.6);
  // 器械室北墙与旧标语墙之间也要收口。
  bed(75.22,62.96,83.12,63.6);
  addPart(ctx,parent,"dorm-screen-planter-base",mergeGeos(boxes),M.tilePlinth);
  addPart(ctx,parent,"dorm-screen-planter-rim",mergeGeos(rim),M.groundCurb);
  addPart(ctx,parent,"dorm-screen-planter-soil",mergeGeos(soil),M.soil);

  function mass(list,x,z,y,rx,ry,rz){
    list.push(organicFoliageGeo(1,{x,y,z,scaleX:rx,scaleY:ry,scaleZ:rz,
      seed:Math.floor(rnd()*1e5),amp:.105,flatBottom:.89,detail:2}));
  }
  function row(x,z,dx,dz,depth,height){
    const n=Math.ceil(Math.hypot(dx,dz)/.69);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,px=x+t*dx,pz=z+t*dz;
      const h=height*(.88+.18*rnd()+.09*Math.sin(i*1.34));
      const rx=dx ? .62 : depth,rz=dz ? .62 : depth;
      mass(green,px,pz,.41+h*.46,rx,h*.56,rz);
      mass(green,px+(rnd()-.5)*.31,pz+(rnd()-.5)*.28,.45+h*.85,rx*.77,h*.29,rz*.76);
      const side=i%3===0?-.64:.7;
      mass(tips,px+(dz?side*depth:0),pz+(dx?side*depth:0),.68+rnd()*.17,.37,.32+rnd()*.23,.4);
    }
  }
  row(89.9,27.9,0,2.85,.39,1.81);
  row(89.48,30.75,0,14.86,.78,2.09);
  row(91.06,54.45,0,8.18,.61,1.79);
  row(89.65,57.72,0,4.05,.91,2.26);
  row(83.41,62.31,7.04,0,.63,1.58);
  row(75.62,63.27,8.59,0,.36,1.28);
  addPart(ctx,parent,"dorm-screen-shrubs",mergeGeos(green),M.leaf);
  addPart(ctx,parent,"dorm-screen-bushes",mergeGeos(tips),material(ctx,"drm-leaf-light",{color:"#76924c",roughness:.92}));
  buildBroadleafBatch(ctx,parent,"dorm-screen-broadleaf",[
    [89.33,33.26,4.86,1.64,-.39],[89.64,37.87,5.75,2.04,-.28],
    [89.13,42.42,4.43,1.58,-.5],[90.88,59.36,4.98,1.62,-.43],
    [88.56,62.27,4.1,1.48,-.27]
  ].map(([x,z,h,crownR,leanX],i)=>({x,z,h,crownR,leanX,seed:7591+i,baseY:.46})),M);
}

/* ==================== 5. 学生宿舍 1 号楼（严格对齐平面图 x∈[34.4,90.5], z∈[45.8,57.0] + 南侧标语围墙） ==================== */
function buildDorm1(ctx, parent, M) {
  const {x0,x1,north:zN,south:zS}=D1;
  const w=x1-x0,cx=(x0+x1)/2,d=zS-zN,cz=(zN+zS)/2;
  const floors=4,H=floors*FLOOR+.85;
  const bays = 14;

  // 主体 4 层白条瓷砖楼体
  const bodyD = 8.6;
  addPart(ctx, parent, "d1-body", G.box(w, H, bodyD, {
    x: cx, y: H / 2, z: zN + bodyD / 2, uvScale: w / 2.2, uvScaleV: H / 2.2,
  }), M.whiteTile);
  // 坡屋顶（暖褐旧瓦坡顶，DJI_0445_f2 左上实拍！）+ 屋顶楼梯间
  const halfD = d * 0.52;
  addPart(ctx, parent, "d1-roof-n", G.box(w + 0.4, 0.18, halfD, {
    x: cx, y: H + 0.62, z: cz - halfD * 0.46, rotX: -0.22,
  }), M.roofTileBrown);
  addPart(ctx, parent, "d1-roof-s", G.box(w + 0.4, 0.18, halfD, {
    x: cx, y: H + 0.62, z: cz + halfD * 0.46, rotX: 0.22,
  }), M.roofTileBrown);
  // 280 与航拍 1042 可见两处凸出旧瓦面的楼梯间。
  addPart(ctx,parent,"d1-roof-stairs",mergeGeos([x0+8.2,x1-9.7].map(x=>
    G.box(5.68,2.92,4.5,{x,y:H+1.46,z:cz-1.54,uvScale:2.7,uvScaleV:1.4}))),M.plasterWall);
  addPart(ctx,parent,"d1-ridge",G.box(w+.46,.16,.25,{x:cx,y:H+1.3,z:cz}),M.wallCapBrown);
  const gable=shapeXZ([[zN,H],[cz,H+1.22],[zS,H]]);
  addPart(ctx,parent,"d1-gables",mergeGeos([x0,x1-.2].map(x=>
    G.extrude(gable,{depth:.2,rotY:-Math.PI/2,x:x+.2}))),M.whiteTile);
  northRooms(ctx,parent,M,"d1",D1,floors,bays);
  buildSouthGallery(ctx,parent,M,"d1",D1,floors,zN+bodyD,bays);

  // 西山墙「学生宿舍 1 号 楼」标识（一号楼铁门已与西侧围墙线 x=31.8 严丝合缝建成！）
  addTextPlane(ctx, parent, "d1-west-sign", {
    x: x0 - 0.05, y: 7.4, z: cz, w: 4.5, h: 2.25, facing: "x-", mat: M.signDorm1, offset: 0.02,
  });

  // 一号楼南侧与南篮球场之间的粉刷矮墙 + 彩色校园标语（起于 x=31.8 严丝合缝接一号楼南门柱！）
  addPart(ctx, parent, "d1-south-wall", G.box(44.2, 2.15, 0.30, {
    x: 53.9, y: 1.08, z: 62.8,
  }), M.plasterWall);
  addTextPlane(ctx, parent, "d1-south-banner", {
    x: 56.5, y: 1.32, z: 62.98, w: 12.5, h: 1.28, facing: "z+", mat: M.southBanner, offset: 0.01,
  });
}

// 体育馆东南、充电棚和南球场边的树木。
function buildDormFlora(ctx, parent, M) {
  // 1) 三号楼北水泥路旁半圆树池的 3 株造型罗汉松/庭院扭干树（宿舍 34.4, -6.35 实拍！）
  buildSculptedTree(ctx, parent, "d3-sculpted-0", { x: 36.5, z: -9.59, baseY:.268, h: 4.3, seed: 8101 }, M);
  buildSculptedTree(ctx, parent, "d3-sculpted-1", { x: 51.0, z: -9.59, baseY:.268, h: 3.9, seed: 8102 }, M);
  buildSculptedTree(ctx, parent, "d3-sculpted-2", { x: 68.5, z: -9.59, baseY:.268, h: 4.5, seed: 8103 }, M);

  // 3) 宿舍区全部独一无二阔叶遮阴大乔木（精准对应 #17/#33/#38/#40，不挡车棚、不挡大门、不挤占夹道！）
  const dormTrees = [
    // 三号楼西草坪充电棚前单株标志性遮阴乔木（#17 / #33 实拍！）
    { x: 22.8, z: 9.2, h: 8.6, crownR: 2.7, seed: 8302 },
    // 西墙里侧的大树与车棚边缘错开。
    { x: 35.45, z: 37.6, h: 9.1, crownR: 3.3, leanX:-.71, seed: 8303 },
    // 一号楼西侧停车场内 2 株整齐错落大树 + 球场北路沿 2 株整齐行道树（#40 / #38 精准还原！）
    { x: 24.0, z: 52.8, h: 10.6, crownR: 2.7, leanX: -0.20, seed: 8304 },
    { x: 27.6, z: 54.4, h: 10.8, crownR: 2.7, leanX: 0.12, seed: 8305 },
    { x: 20.8, z: 60.8, h: 10.4, crownR: 2.7, seed: 8307 },
    { x: 28.0, z: 61.3, h: 10.6, crownR: 2.7, seed: 8308 },
    // 一号楼南标语墙后高大遮阴树（补充图片 70.53, 62.77 实拍！）
    { x: 42.0, z: 61.4, h: 11.2, crownR: 3.6, seed: 8309 },
    { x: 54.0, z: 61.4, h: 12.0, crownR: 3.8, seed: 8310 },
    { x: 66.0, z: 61.4, h: 11.6, crownR: 3.7, seed: 8311 },
  ];
  buildBroadleafBatch(ctx, parent, "dorm-broadleaf", dormTrees, M);
  // 409、410、457，停车线中间的圆形裸土和栏杆脚下的树根。
  const pits=[],roots=[];
  for(const {x,z,h} of dormTrees.filter(tree=>tree.z>47)){
    const r=x===27.6?1.19:.6;
    pits.push(G.cylinder(r,r,.029,{x,y:.069,z,radialSegments:20}));
    roots.push(G.cylinder(.225*h/10.5,.375,.47,{x,y:.093,z,radialSegments:10}));
    for(let k=0;k<5;k++){
      const a=k*1.257+x;
      roots.push(tube([x,.33,z],[x+r*.84*Math.cos(a),.073,z+r*.84*Math.sin(a)],.072));
    }
  }
  addPart(ctx,parent,"dorm-tree-soil",mergeGeos(pits),M.soil);
  addPart(ctx,parent,"dorm-tree-roots",mergeGeos(roots),M.treeBarkDark);

  // 4) 办公楼北草坪东缘教职工车棚正北侧的圆柏丛（z=12.4，与加长后的 9.6m 教职工车棚北端 z=14.5 精准衔接！#33 & DJI_0963_f2 实拍！）
  addPart(ctx, parent, "d3-west-cypress", organicFoliageGeo(1.18, {
    x: 21.8, y: 1.38, z: 12.4, scaleX: 0.95, scaleY: 1.36, scaleZ: 0.95, amp: 0.22, seed: 8401, detail: 2,
  }), M.canopyDark);
}
