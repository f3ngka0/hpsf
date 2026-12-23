// tools/scene/regions/east-avenue.mjs
// 东侧大王椰子校道（无缝衔接第一轮 z=-52 至南侧东西校道 z=102）+ 东侧红琉璃瓦黑板报长廊与校外老楼群
// + 三号楼北草坪、球场器械室、垃圾池、小卖部门前林荫道。店面归 south-complex。
import * as THREE from "three";
import { buildCycad } from "./east-corridor.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, material, addPart, group } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import {
  makeRng, mergeGeos, organicFoliageGeo,
  buildRoyalPalmBatch, buildBroadleafBatch, buildShrubBatch, buildTravelerPalm,
} from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);

export const REGION = {
  id: "east-avenue",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  // 仅用于从早期底图装配。现有五号楼底商随 south-complex 保留。
  removeNodes: [
    "bulletin-gallery",
    "equipment",
    "garbage-shelter",
    "garbage-shop-connector",
    "shop",
  ],
  legacyEdits: [],
  legacyClips: [
    // 裁剪东侧校道及南端东西路范围内的旧路面、旧路缘、旧树池、旧假树
    { node: "entrance", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "entrance", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "raised-curbs", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "raised-curbs", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "raised-walkways", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "raised-walkways", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "ground-audit-details", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "ground-audit-details", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "tree-pits", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "tree-pits", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "natural-root-beds", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "natural-root-beds", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "graded-planting-ground", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    { node: "landscape-details", box: [80.0, 125.0, -64.5, 105.5, -0.5, 4.0] },
    { node: "landscape-details", box: [18.0, 108.0, 86.0, 105.5, -0.5, 4.0] },
    // 清除东校道与南路旧烘焙细杆假棕榈与旧树（保留第一轮 z<-60.5）
    { node: "planting", box: [73.0, 126.0, -60.5, 105.5, -1.0, 30.0] },
    { node: "planting", box: [18.0, 108.0, 86.0, 105.5, -1.0, 30.0] },
  ],
};

function makeMaterials(ctx) {
  return {
    groundConcrete: material(ctx, "ground-ave-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrassBlock: material(ctx, "ground-ave-grassblock", {
      map: DRM("grass_block_paver.jpg"), normalMap: DRM("grass_block_paver_normal.jpg"), normalScale: 0.85,
      color: "#e6e4dc", roughness: 0.90, wrap: "REPEAT",
    }),
    groundBrick: material(ctx, "ground-ave-redbrick", {
      map: COR("red_brick_paver.jpg"), normalMap: COR("red_brick_paver_normal.jpg"), normalScale: 0.80,
      roughnessMap: COR("red_brick_paver_roughness.jpg"), color: "#f2e2da", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGreyTile: material(ctx, "ground-ave-greytile", {
      map: DRM("grey_sidewalk_tile.jpg"), normalMap: DRM("grey_sidewalk_tile_normal.jpg"), normalScale: 0.85,
      roughnessMap: DRM("grey_sidewalk_tile_roughness.jpg"), color: "#ecebe4", roughness: 1.0, wrap: "REPEAT",
    }),
    groundGrass: material(ctx, "ground-ave-grass", {
      map: DRM("../lake/woodland_grass.png"), color: "#e6dfc2", roughness: 0.96, wrap: "REPEAT",
    }),
    groundCurb: material(ctx, "ground-ave-curb", {
      map: COR("road_curb_stone.jpg"), normalMap: COR("road_curb_stone_normal.jpg"), normalScale: 0.75,
      color: "#e2e2dc", roughness: 0.88, wrap: "REPEAT",
    }),
    lineYellow: material(ctx, "ground-ave-yline", {
      color: "#d1b262", roughness: 0.86,
    }),
    // 黑板报长廊与校外老楼
    whiteTile: material(ctx, "ave-white-tile", {
      map: DRM("dorm_white_tile.png"), color: "#f6f7f4", roughness: 0.56, emissive: "#282926", wrap: "REPEAT",
    }),
    redRoof: material(ctx, "ave-red-glazed-tile", {
      map: COR("red_glazed_tile.png"), color: "#ecd6d2", roughness: 0.46, metalness: 0.05, wrap: "REPEAT",
    }),
    soil: material(ctx,"ave-soil",{map:COR("old_grey_plaster.png"),color:"#907257",wrap:"REPEAT"}),
    white: material(ctx,"ave-road-paint",{color:"#e8e5d8"}),
    blueTile: material(ctx,"ave-paver-blue",{map:DRM("grey_sidewalk_tile.jpg"),color:"#8191a1",wrap:"REPEAT"}),
    joint: material(ctx,"ave-joint",{color:"#686358"}),
    iron: material(ctx,"ave-iron",{color:"#414543",metalness:0.35}),
    ridge: material(ctx,"ave-ridge",{color:"#90403b",roughness:0.55}),
    woodFrame: material(ctx,"ave-wood-frame",{color:"#433633",roughness:0.72}),
    chalkA: material(ctx, "ave-chalk-a", { map: DRM("avenue_chalk_a.png"), roughness: 0.72, wrap: "CLAMP_TO_EDGE" }),
    chalkB: material(ctx, "ave-chalk-b", { map: DRM("avenue_chalk_b.png"), roughness: 0.72, wrap: "CLAMP_TO_EDGE" }),
    poster1: material(ctx, "ave-poster-1", { map: COR("bulletin_poster_1.png"), roughness: 0.60, wrap: "CLAMP_TO_EDGE" }),
    ecoPoster: material(ctx, "ave-eco-poster", { map: DRM("avenue_eco_poster.png"), roughness: 0.60, wrap: "CLAMP_TO_EDGE" }),
    oldPlaster: material(ctx, "ave-old-plaster", {
      map: COR("../north_campus/lib_white_plaster.jpg"), color: "#b9b9b3", roughness: 0.88, wrap: "REPEAT",
    }),
    oldWarm: material(ctx, "ave-old-warm", {
      map: COR("../north_campus/lib_white_plaster.jpg"), color: "#cdb3a0", roughness: 0.88, wrap: "REPEAT",
    }),
    roofDark: material(ctx, "ave-roof-dark", {
      map: COR("roof_concrete_dark.png"), color: "#c2c2bc", roughness: 0.92, wrap: "REPEAT",
    }),
    winGlass: material(ctx, "ave-win-glass", { color: "#5e7276", roughness: 0.34, metalness: 0.14 }),
    // 球场器械室
    equipBrick: material(ctx, "ave-equip-brick", {
      map: DRM("equip_cream_brick.png"), color: "#f2ece0", roughness: 0.78, wrap: "REPEAT",
    }),
    equipPlinth: material(ctx, "ave-equip-plinth", { color: "#aeb2b4", roughness: 0.76 }),
    equipRoof: material(ctx, "ave-equip-roof", { color: "#d6d8d2", roughness: 0.82 }),
    equipRidge: material(ctx, "ave-equip-ridge", { color: "#c47d58", roughness: 0.62 }),
    equipVent: material(ctx, "ave-equip-vent", { color: "#5a6062", roughness: 0.78 }),
    stoneUrn: material(ctx, "ave-stone-urn", { color: "#cbc9c0", roughness: 0.82 }),
    // 垃圾池
    garbStone: material(ctx, "ave-garb-stone", {
      map: DRM("garbage_stone_tile.png"), color: "#f4eae2", roughness: 0.82, wrap: "REPEAT",
    }),
    garbMarble: material(ctx, "ave-garb-marble", { color: "#766458", roughness: 0.50 }),
    garbWallIn: material(ctx, "ave-garb-in", { color: "#c8c4bc", roughness: 0.88 }),
    garbBaffle: material(ctx, "ave-garb-baffle", { color: "#4e7ea8", roughness: 0.48, metalness: 0.25 }),
    garbSign: material(ctx, "ave-garb-sign", { map: DRM("garbage_sign.png"), roughness: 0.56, wrap: "CLAMP_TO_EDGE" }),
    steel: material(ctx, "ave-steel", { color: "#c8cdd2", roughness: 0.36, metalness: 0.48 }),
    sign15: material(ctx, "ave-sign-15", { map: DRM("sign_speed_15.png"), roughness: 0.46, alphaMode: "MASK", wrap: "CLAMP_TO_EDGE" }),
    // 晴天植物材质（与第一轮保持完全一致的明朗自然绿）
    palmBark: material(ctx, "palm-ave-bark", {
      map: COR("../photo-tex/palm_bark.jpg"), color: "#e0e1d8", roughness: 0.86, wrap: "REPEAT",
    }),
    palmCrownshaft: material(ctx, "palm-ave-sheath", { color: "#72945c", roughness: 0.62 }),
    palmLeafLight: material(ctx, "palm-ave-frond-l", { color: "#69894c", roughness: 0.80, doubleSided: true }),
    palmLeafMid: material(ctx, "palm-ave-frond-m", { color: "#446738", roughness: 0.82, doubleSided: true }),
    palmLeafDark: material(ctx, "palm-ave-frond-d", { color: "#30492d", roughness: 0.84, doubleSided: true }),
    treeBarkDark: material(ctx, "tree-ave-bark-d", { color: "#746a5e", roughness: 0.92 }),
    treeBarkGrey: material(ctx, "tree-ave-bark-g", { color: "#888278", roughness: 0.90 }),
    canopyLight: material(ctx, "canopy-ave-leaf-l", { color: "#8aa86c", roughness: 0.85 }),
    canopyMid: material(ctx, "canopy-ave-leaf-m", { color: "#6f8f56", roughness: 0.86 }),
    canopyDark: material(ctx, "canopy-ave-leaf-d", { color: "#587646", roughness: 0.88 }),
    hedgeBright: material(ctx, "hedge-ave-green", { color: "#7f9d60", roughness: 0.86 }),
  };
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildAvenueAndSouthRoad(ctx, group(ctx, "avenue-roads", parent), M);
  buildBulletinGalleryAndNeighbors(ctx, group(ctx, "avenue-gallery-neighbors", parent), M);
  buildEquipmentRoom(ctx, group(ctx, "equipment-room-1to1", parent), M);
  buildGarbageShelterAndConnector(ctx, group(ctx, "garbage-shelter-1to1", parent), M);
  buildAvenueFloraAndFurniture(ctx, group(ctx, "avenue-flora-furniture", parent), M);
}

// 0441/0442 的行道树、三号楼俯拍和小卖部门前的近景共用树位。
// 遮挡段按相邻树距内插。每行依次为 x、z、高、冠半径、树干横偏、纵偏。
const southTrees = [
  [19.4,90.48,10.2,4.3,-0.3,0.6], [27.2,90.60,11.3,4.5,0.45,0.96],
  [34.6,90.57,10.5,4.2,-0.66,0.53], [42.8,90.5,11.7,4.9,0.38,1.26],
  [51.6,90.6,10.6,4.5,0.92,0.9], [60.3,90.42,11.2,4.3,-0.3,0.54],
  [68.2,90.55,10.5,4.6,0.62,1.12], [76.5,90.44,12,4.9,-0.38,1.3],
  [85.1,90.51,10.4,4.1,0.4,0.7],
  [24.7,99.97,11.8,4.8,0.26,-0.98], [32.1,99.95,10.9,4.1,0.2,-0.82],
  [39.4,100.03,11.4,4.7,-0.67,-0.58], [47.8,99.93,10.1,4.5,0.44,-0.92],
  [56.2,100,11.5,4.7,0.78,-0.85], [64.9,99.92,10.8,4.3,-0.2,-0.73],
  [72.7,99.97,11.6,4.9,0.2,-1.17], [80.4,99.93,10.7,4.7,-0.62,-0.82],
  [88.9,100.1,10.3,4.2,0.31,-0.59], [96.1,100.03,10.8,4.1,-0.71,-0.48],
];
const westWalk = [[-52,-10.2],[-1.5,57],[62.8,87.5]];
const palms = [], shrubs = [];
function palmRow(x, stations, seed) {
  const random = makeRng(seed);
  stations.forEach(([z,h,r],i)=>{
    const px=x+(random()-0.5)*0.19;
    palms.push({x:px,z,h,r,baseY:0.13,seed:seed+i,photoBark:true,hangingFronds:true,
      leanX:(x>97?-0.14:0.14)+random()*0.33-0.17,leanZ:random()*0.52-0.26});
    const next=stations[i+1]?.[0];
    if(next-z<8.4) shrubs.push({x,z:(z+next)/2+random()*0.36-0.18,
      r:0.64+random()*0.22,hScale:0.73+random()*0.21,y:0.13,seed:seed+100+i});
  });
}
palmRow(102.14,[
  [-48.6,15.4,.34],[-42,14.8,.32],[-35.3,16.4,.37],[-29.1,15.6,.35],[-22.5,14.1,.31],
  [-15.8,15.9,.34],[-9.3,16.2,.38],[-2.7,14.7,.32],[3.8,15.2,.34],[10.2,14.8,.31],
  [17.2,16,.36],[23.7,15.4,.34],[30.6,14.7,.32],[37.1,15.8,.37],[43.5,14.9,.33],
  [50.3,15.6,.34],[57.1,14.6,.32],[63.8,15.3,.34],[70.6,15.9,.35],[77.4,14.8,.33]
],3100);
palmRow(92.27,[
  [-49.9,14.8,.35],[-43.2,16.1,.38],[-36.7,15.1,.31],[-30.2,15.8,.34],[-23.9,14.6,.33],
  [-17.7,15.4,.36],[-12.4,16.3,.38],[0.3,15.6,.35],[6.9,14.2,.33],[13.7,15.1,.34],
  [20.4,16.2,.35],[27.2,15.7,.34],[33.8,14.8,.33],[40.4,15.6,.34],[47.1,16.1,.37],
  [54,15.2,.32],[64.9,15.4,.34],[71.6,14.8,.31],[78.2,15.8,.36],[84.9,15.2,.33]
],3400);
// Leave the gap opposite the garden walk open, including its soil cutout.
shrubs.find(s=>s.seed===3500).z=-48.48;

const polygon = points=>new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
const rect = (x0,z0,x1,z1)=>polygon([[x0,z0],[x1,z0],[x1,z1],[x0,z1]]);
// 同一铺装按世界坐标排砖。树穴留空，露出低于砖面的种植土。
function pave(shape,top,repeat) {
  const geo=G.prism(shape,top);
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++) uv.setXY(i,(p.getX(i)-18)/repeat,(p.getZ(i)-85.8)/repeat);
  return geo;
}

function buildAvenueAndSouthRoad(ctx,parent,M) {
  const put=(name,geos,mat)=>addPart(ctx,parent,name,mergeGeos(geos),mat);
  // 接入口段 0.06，前两米升到宿舍横路的 0.08。
  const join=G.box(8.2,0.08,2,{x:97.3,y:0.04,z:-51});
  const pos=join.attributes.position;
  for(let i=0;i<pos.count;i++) if(pos.getZ(i)<-51 && pos.getY(i)>0.04)pos.setY(i,0.06);
  join.computeVertexNormals();
  put("ave-road-conc",[join,G.box(8.2,0.08,149,{x:97.3,y:0.04,z:24.5,uvScale:1.4,uvScaleV:25})],M.groundConcrete);
  addPart(ctx,parent,"south-road-conc",G.box(75.2,0.08,7.5,{
    x:55.6,y:0.04,z:95.25,uvScale:12.5,uvScaleV:1.3,
  }),M.groundConcrete);
  // 垃圾池前只保留褪色弯线。林荫路正面近照中仅能辨认水泥板缝。
  const bends = Array.from({length:13},(_,i)=>{
    const a=i*Math.PI/24;
    return [92.3+5*Math.cos(a),90.25+5*Math.sin(a)];
  });
  const paint=[G.box(.14,.006,140.25,{x:97.3,y:.085,z:20.125})];
  for(let i=1;i<bends.length;i++){
    const [a,b]=bends[i-1],[c,d]=bends[i];
    paint.push(G.box(.14,.006,Math.hypot(c-a,d-b)+.009,{x:(a+c)/2,y:.085,z:(b+d)/2,rotY:Math.atan2(c-a,d-b)}));
  }
  put("ave-center-yline",paint,M.lineYellow);
  const white=[];
  for(const side of [-1,1]){
    const x=97.3+side*2.05;
    for(const z of [-48,-44,-40,-36]) white.push(G.box(.15,.006,1.05,{x,y:.085,z}));
    const z=-30.8;
    white.push(G.prism(polygon([[-.11,-1.38],[.11,-1.38],[.11,.28],[.42,.23],[0,1.45],[-.42,.23],[-.11,.28]]
      .map(([u,v])=>[x+u,z+v*side])),.006,{y:.082}));
    for(const z of [-10.8,-8.1,77.6,80.4])white.push(G.box(3.85,.006,.13,{x,y:.085,z}));
  }
  put("ave-road-white",white,M.white);
  const soil=[],curbs=[],blocks=[];
  const east=rect(101.44,-50,103.4,82.8);
  for(const [x0,x1,z0,z1] of [[101.44,103.4,-52,82.8],...westWalk.map(([a,b])=>[90.2,93.05,a,b])]){
    const isEast=x0>97,shape=isEast?east:rect(x0,z0,x1,z1);
    for(const {x,z,h} of [...palms,...shrubs]){
      if(x<x0||x>x1||z<=z0||z>=z1)continue;
      const r=h ? .57 : .50;
      shape.holes.push(rect(x-r,z-r,x+r,z+r));
      soil.push(G.box(r*2,.135,r*2,{x,y:.0675,z}));
    }
    if(!isEast) blocks.push(pave(shape,.16,1.92));
    const curb=G.box(isEast ? .18 : .20,.17,z1-z0,{x:isEast?101.35:93.15,y:.085,z:(z0+z1)/2});
    if(isEast){
      const edge=curb.attributes.position;
      for(let i=0;i<edge.count;i++)if(edge.getZ(i)<-51&&edge.getY(i)>.1)edge.setY(i,.16);
      curb.computeVertexNormals();
    }
    curbs.push(curb);
  }
  const brick=mergeGeos([pave(rect(101.44,-52,103.4,-50),.16,1.8),pave(east,.16,1.8)]);
  const p=brick.attributes.position;
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)<-51 && p.getY(i)>.1)p.setY(i,.14);
    brick.attributes.uv.setXY(i,(p.getX(i)-101)/1.8,(p.getZ(i)+74)/1.8);
  }
  brick.computeVertexNormals();
  addPart(ctx,parent,"ave-sidewalk-e",brick,M.groundBrick);
  blocks.push(pave(rect(84.4,62.8,90.2,87.5),.16,1.92));
  blocks.push(pave(rect(75,83.8,84.4,85.8),.16,1.92));
  blocks.push(pave(rect(92.16,-1.92,93.05,-1.5),.16,1.92));
  put("ave-sidewalk-w",blocks,M.groundGrassBlock);
  addPart(ctx,parent,"north-dorm3-lawn",G.box(9.6,.14,33.8,{
    x:85.4,y:.07,z:-27.1,uvScale:1.5,uvScaleV:5.3,
  }),M.groundGrass);
  curbs.push(G.box(9.6,.18,.16,{x:85.4,y:.09,z:-10.2}));

  // 南球场至器械室外，北侧通铺到栏杆。转角路缘与砖面共用 1.9 米圆弧。
  const arc=Array.from({length:13},(_,i)=>[91.3+1.9*Math.cos(i*Math.PI/24),89.6+1.9*Math.sin(i*Math.PI/24)]);
  const north=polygon([[18,85.8],[84.4,85.8],[84.4,87.5],[93.2,87.5],...arc,[18,91.5]]);
  addPart(ctx,parent,"ave-turn-conc",pave(polygon([...arc,[93.2,91.5]]),.08,6),M.groundConcrete);
  const south=rect(18,99,99.2,103);
  const bands=[],cross=[],drains=[],slots=[],joints=[];
  for(const [x,z] of southTrees){
    (z<95?north:south).holes.push(rect(x-.7,z-.59,x+.7,z+.59));
    soil.push(G.box(1.4,.13,1.18,{x,y:.065,z}));
  }
  put("ave-root-soil",soil,M.soil);
  put("south-walk",[pave(north,.16,2.4),pave(south,.16,2.4)],M.groundGreyTile);
  curbs.push(G.box(.2,.17,2.1,{x:93.15,y:.085,z:88.55}));
  for(let i=1;i<arc.length;i++){
    const [a,b]=arc[i-1],[c,d]=arc[i];
    curbs.push(G.box(.2,.17,Math.hypot(c-a,d-b)+.014,{x:(a+c)/2,y:.085,z:(b+d)/2,rotY:Math.atan2(c-a,d-b)}));
  }
  for(const s of [-1,1]){
    const end=s<0?91.3:99.2,edge=s<0?91.5:99;
    const strip=(width,z)=>G.box(end-18,.006,width,{x:(18+end)/2,y:.164,z});
    curbs.push(G.box(end-18,.17,.2,{x:(18+end)/2,y:.085,z:edge+s*.02}));
    bands.push(strip(.21,edge+s*.21));
    if(s>0)bands.push(strip(.19,102.75));
    for(let x=21;x<end-.6;x+=4.8){
      if(southTrees.some(([tx,tz])=>s*(tz-95)>0&&Math.abs(x-tx)<.89))continue;
      const len=s>0?3.35:x<84?5.38:3.66;
      cross.push(G.box(.24,.006,len,{x,y:.164,z:edge+s*(.32+len/2)}));
    }
    for(const x of [28.6,44.8,61.2,77.1,89.5]){
      const z=edge-s*.32;
      drains.push(G.box(.66,.012,.46,{x,y:.084,z}));
      for(let k=-5;k<=5;k++)slots.push(G.box(.024,.01,.42,{x:x+k*.055,y:.092,z}));
    }
  }
  joints.push(G.box(74,.004,.017,{x:55,y:.082,z:95.25}));
  for(let x=21;x<92;x+=5.4)joints.push(G.box(.014,.004,7.5,{x,y:.082,z:95.25}));
  put("south-paver-edges",bands,M.groundBrick);
  put("south-paver-bands",cross,M.blueTile);
  put("ave-curbs",curbs,M.groundCurb);
  put("south-gutters",drains,M.iron);
  put("south-grates",slots,M.steel);
  put("south-slab-joints",joints,M.joint);
}

/* ==================== 2. 东侧红琉璃瓦黑板报长廊（无缝接第一轮）+ 校外老楼群 ==================== */
function buildBulletinGalleryAndNeighbors(ctx, parent, M) {
  const y0 = 0.06;
  const gx0 = 103.4;
  const z0 = -52.0, z1 = 82.8, len = z1 - z0, cz = (z0 + z1) / 2;

  // 白条瓷砖底座与墙体
  addPart(ctx, parent, "ave-gal-plinth", G.box(0.55, 0.45, len, {
    x: gx0 + 0.25, y: y0 + 0.22, z: cz,
  }), M.groundCurb);
  addPart(ctx, parent, "ave-gal-wall", G.box(0.48, 2.75, len, {
    x: gx0 + 0.24, y: y0 + 0.45 + 1.375, z: cz, uvScale: len / 1.6, uvScaleV: 1.7,
  }), M.whiteTile);

  // 24 格黑板报/宣传画橱窗（南端最后一格为实拍"温馨提示：伸出您的双手，捡起每一片纸屑"）
  const nBays = 24;
  const baySpan = (len - 2.0) / nBays;
  const frameGeos = [],rails=[];
  for (let i = 0; i < nBays; i++) {
    const bz = z0 + 1.0 + (i + 0.5) * baySpan;
    const bw = baySpan - 0.58;
    frameGeos.push(G.box(0.12, 1.68, bw + 0.16, { x: gx0 - 0.02, y: y0 + 1.72, z: bz }));
    // 0441 沿墙多为暗底手绘板，仅部分窗格是浅底宣传栏。
    const mat=i===nBays-1 ? M.ecoPoster : [1,7,13,20].includes(i) ? M.poster1 : i%2 ? M.chalkA : M.chalkB;
    for(const dy of [-.82,.82]) rails.push(G.box(.18,.065,bw+.2,{x:gx0-.07,y:y0+1.72+dy,z:bz}));
    for(const dz of [-bw/2,0,bw/2]) rails.push(G.box(.09,1.60,.043,{x:gx0-.092,y:y0+1.72,z:bz+dz}));
    addTextPlane(ctx, parent, `ave-gal-art-${i}`, {
      x: gx0 - 0.09, y: y0 + 1.72, z: bz, w: bw, h: 1.52, facing: "x-", mat, offset: 0.01,
    });
  }
  addPart(ctx, parent, "ave-gal-frames", mergeGeos(frameGeos), M.woodFrame);
  addPart(ctx,parent,"ave-window-rails",mergeGeos(rails),M.iron);

  // 入口挑檐、屋面分别越过界线 0.50、0.60 米。筒瓦继续沿同一坡面排布。
  addPart(ctx,parent,"ave-gal-eave-w",G.box(1.45,.14,len-.5,{
    x:gx0-.35,y:y0+3.12,z:cz+.25,
  }),M.whiteTile);
  addPart(ctx,parent,"ave-gal-roof",G.box(1.85,.16,len-.6,{
    x:gx0-.15,y:y0+3.55,z:cz+.3,rotZ:.42,uvScale:1.3,uvScaleV:len/1.4,
  }),M.redRoof);
  const tiles=[];
  for(let z=z0+.12;z<z1;z+=.205){
    tiles.push(G.cylinder(.072,.081,1.75,{x:gx0-.24,y:y0+3.59,z,base:false,
      radialSegments:7,rotZ:.42-Math.PI/2}));
  }
  addPart(ctx,parent,"ave-gal-roll-tiles",mergeGeos(tiles),M.ridge);

  // 紧贴黑板报长廊东侧的校外老居民楼群（DJI_0441_f2 / DJI_0442_f2 / 垃圾池实拍背景）
  const neighbors = [
    { z0: -59.0, z1: -36.0, w: 12.5, h: 13.8, mat: M.oldPlaster, floors: 4 },
    { z0: -35.5, z1: -12.0, w: 11.8, h: 12.4, mat: M.oldWarm, floors: 4 },
    { z0: -11.5, z1: 14.0,  w: 13.0, h: 14.6, mat: M.oldPlaster, floors: 4 },
    { z0: 14.8,  z1: 38.0,  w: 12.0, h: 11.2, mat: M.oldWarm, floors: 3 },
    { z0: 38.8,  z1: 62.0,  w: 13.2, h: 13.4, mat: M.oldPlaster, floors: 4 },
    { z0: 62.8,  z1: 82.6,  w: 12.2, h: 12.0, mat: M.oldWarm, floors: 4 },
  ];
  const winGeos = [], guards=[], pipes=[];
  for (const [bi, nb] of neighbors.entries()) {
    const bd = nb.z1 - nb.z0;
    const bcz = (nb.z0 + nb.z1) / 2;
    const bcx = gx0 + 0.55 + nb.w / 2;
    for(const z of [nb.z0+.55,nb.z1-.64]){
      pipes.push(G.cylinder(.06,.06,nb.h-3.2,{x:gx0+.39,y:3.2,z,radialSegments:8}));
    }
    addPart(ctx, parent, `east-neighbor-${bi}`, G.box(nb.w, nb.h, bd, {
      x: bcx, y: nb.h / 2, z: bcz, uvScale: bd / 4.2, uvScaleV: nb.h / 3.6,
    }), nb.mat);
    addPart(ctx, parent, `east-neighbor-roof-${bi}`, G.box(nb.w - 0.6, 0.18, bd - 0.6, {
      x: bcx, y: nb.h + 0.08, z: bcz,
    }), M.roofDark);
    // 朝西面向校道的窗户
    const cols = Math.max(3, Math.floor(bd / 3.8));
    for (let fl = 1; fl < nb.floors; fl++) {
      const fy = 2.4 + fl * 3.1;
      if (fy + 1.0 > nb.h) break;
      for (let c = 0; c < cols; c++) {
        const wz = nb.z0 + 2.2 + (c + 0.5) * ((bd - 4.4) / cols);
        winGeos.push(G.box(0.10, 1.55, 1.25, { x: gx0 + 0.52, y: fy, z: wz }));
        if(bi<3 || (fl+c)%3===0){
          for(let k=-4;k<=4;k++)guards.push(G.box(.04,.025+1.55,.021,{x:gx0+.33,y:fy,z:wz+k*.15}));
          for(const dy of [-.78,.24,.78])guards.push(G.box(.18,.044,1.35,{x:gx0+.39,y:fy+dy,z:wz}));
        }
      }
    }
  }
  if (winGeos.length) addPart(ctx, parent, "east-neighbor-wins", mergeGeos(winGeos), M.winGlass);
  addPart(ctx,parent,"east-window-guards",mergeGeos(guards),M.iron);
  addPart(ctx,parent,"east-downpipes",mergeGeos(pipes),M.equipPlinth);
}

/* ==================== 3. 球场器械室（平面规划 97.33, 78.19 实拍 1:1 还原） ==================== */
function buildEquipmentRoom(ctx, parent, M) {
  const x0 = 75.0, x1 = 84.4, z0 = 63.6, z1 = 83.8;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const h = 3.55;

  // 灰色瓷砖勒脚底座
  addPart(ctx, parent, "equip-plinth", G.box(w + 0.14, 0.48, d + 0.14, {
    x: cx, y: 0.24, z: cz,
  }), M.equipPlinth);
  // 米黄水平条砖主体墙身
  addPart(ctx, parent, "equip-body", G.box(w, h - 0.48, d, {
    x: cx, y: 0.48 + (h - 0.48) / 2, z: cz, uvScale: d / 2.2, uvScaleV: (h - 0.48) / 2.2,
  }), M.equipBrick);
  // 檐口下连续长条深灰通风高窗带
  addPart(ctx, parent, "equip-vent-e", G.box(0.10, 0.42, d - 1.2, {
    x: x1 + 0.02, y: h - 0.34, z: cz,
  }), M.equipVent);
  addPart(ctx, parent, "equip-vent-w", G.box(0.10, 0.42, d - 1.2, {
    x: x0 - 0.02, y: h - 0.34, z: cz,
  }), M.equipVent);

  // 立柱上端才向外挑，屋檐下分隔成一列窄高窗。
  const piers=[],bars=[], seams=[];
  for (let i=0;i<6;i++){
    const z=z0+.62+i*(d-1.24)/5;
    piers.push(G.box(.15,h-.52,.36,{x:x1+.06,y:(h+.44)/2,z}));
    for(let j=0;j<3;j++) piers.push(G.box(.21+j*.09,.19,.39,{x:x1+.1+j*.045,y:h-.48+j*.19,z}));
  }
  for(let z=z0+.66;z<z1-.6;z+=.66)bars.push(G.box(.03,.42,.044,{x:x1+.082,y:h-.34,z}));
  for(let z=z0-.27;z<z1+.3;z+=.46){
    seams.push(G.box(5.13,.028,.036,{x:cx+2.47,y:h+.618,z,rotZ:-.22}));
  }
  addPart(ctx,parent,"equip-pilasters",mergeGeos(piers),M.equipBrick);
  addPart(ctx,parent,"equip-sash",mergeGeos(bars),M.iron);
  addPart(ctx,parent,"equip-roof-seams",mergeGeos(seams),M.equipPlinth);

  // 浅灰低坡双坡顶 + 暖橙红屋脊压顶线
  const halfW = w / 2 + 0.45;
  addPart(ctx, parent, "equip-roof-e", G.box(halfW, 0.16, d + 0.7, {
    x: cx + halfW * 0.48, y: h + 0.52, z: cz, rotZ: -0.22,
  }), M.equipRoof);
  addPart(ctx, parent, "equip-roof-w", G.box(halfW, 0.16, d + 0.7, {
    x: cx - halfW * 0.48, y: h + 0.52, z: cz, rotZ: 0.22,
  }), M.equipRoof);
  addPart(ctx, parent, "equip-ridge", G.box(0.36, 0.24, d + 0.74, {
    x: cx, y: h + 1.04, z: cz,
  }), M.equipRidge);
  // 封山墙跟随屋坡，不能用长方体穿过两侧屋面。
  const gable=polygon([[x0,h],[cx,h+1.04],[x1,h]]);
  const ends=[z0,z1-.22].map(z=>G.prism(gable,.22).rotateX(-Math.PI/2).translate(0,0,z+.22));
  addPart(ctx,parent,"equip-gables",mergeGeos(ends),M.equipBrick);
  const basin=[[0,0],[.29,0],[.28,.07],[.18,.13],[.108,.39],[.155,.49],[.33,.55],
    [.5,.77],[.54,.86],[.53,.91],[.48,.91],[.39,.74],[.22,.62],[0,.6]];
  addPart(ctx,parent,"equip-basins",mergeGeos([69.5,78.2].map(z=>
    G.lathe(basin,{x:88.6,y:.16,z,segments:24}))),M.stoneUrn);
}

/* 垃圾池和东南转角附房，开口朝西。 */
function buildGarbageShelterAndConnector(ctx, parent, M) {
  const x0 = 98.8, x1 = 105.0, z0 = 82.8, z1 = 92.2;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const h=5.05;
  // 中间下沉，蓝挡板两边各留一条上坡，接到校道标高。
  const ramps=[];
  for(const z of [z0+1.21,z1-1.21]){
    const ramp=G.box(1.82,.28,1.74,{x:x0-.91,y:.14,z});
    const p=ramp.attributes.position;
    for(let i=0;i<p.count;i++)if(p.getX(i)<x0-1&&p.getY(i)>.1)p.setY(i,.08);
    ramp.computeVertexNormals();
    ramps.push(ramp,G.box(w,.28,1.74,{x:cx,y:.14,z}));
  }
  addPart(ctx,parent,"garb-ramps",mergeGeos(ramps),M.groundConcrete);
  addPart(ctx,parent,"garb-floor",G.box(w,.104,d-4.16,{x:cx,y:.052,z:cz,uvScale:1.4}),M.groundConcrete);
  // 北、南、东三面墙（外立面暖桃色文化石砖，内壁浅灰水泥抹面）
  addPart(ctx, parent, "garb-wall-n", G.box(w, h, 0.38, {
    x: cx, y: h / 2, z: z0 + 0.19, uvScale: w / 1.4, uvScaleV: h / 1.4,
  }), M.garbStone);
  addPart(ctx, parent, "garb-wall-s", G.box(w, h, 0.38, {
    x: cx, y: h / 2, z: z1 - 0.19, uvScale: w / 1.4, uvScaleV: h / 1.4,
  }), M.garbStone);
  addPart(ctx, parent, "garb-wall-e", G.box(0.38, h, d - 0.4, {
    x: x1 - 0.19, y: h / 2, z: cz,
  }), M.garbWallIn);

  // 朝西敞开立面：深棕理石包角立柱 + 挑出横梁 + 屋顶挑檐
  addPart(ctx, parent, "garb-col-nw", G.box(0.48, h, 0.56, { x: x0 + 0.22, y: h / 2, z: z0 + 0.28 }), M.garbMarble);
  addPart(ctx, parent, "garb-col-sw", G.box(0.48, h, 0.56, { x: x0 + 0.22, y: h / 2, z: z1 - 0.28 }), M.garbMarble);
  addPart(ctx, parent, "garb-fascia", G.box(0.54, 0.72, d + 0.3, { x: x0 + 0.18, y: h - 0.36, z: cz }), M.iron);
  // 正面横梁上从左至右为褪色的倒序红数字。
  const numerals=[];
  const digits=["abcdef","bc","abdeg","abcdg","bcfg","acdfg","acdefg","abc","abcdefg","abcdfg"];
  for(let n=10;n>0;n--){
    for(const [j,c] of [...String(n)].entries()){
      const z=cz+(5.5-n)*.84+j*.17;
      for(const segment of digits[Number(c)]){
        const [dz,dy,horizontal]={
          a:[0,.14,true],b:[.069,.07],c:[.069,-.07],d:[0,-.14,true],
          e:[-.069,-.07],f:[-.069,.07],g:[0,0,true],
        }[segment];
        numerals.push(G.box(.014,horizontal ? .024 : .14,horizontal ? .14 : .024,
          {x:x0-.10,y:h-.46+dy,z:z+dz}));
      }
    }
  }
  addPart(ctx,parent,"garb-fascia-numbers",mergeGeos(numerals),M.ridge);
  addPart(ctx, parent, "garb-roof", G.box(w + 0.9, 0.24, d + 0.7, { x: cx - 0.25, y: h + 0.12, z: cz }), M.roofDark);

  // 垃圾池正面照可辨认的深色墙裙、后墙提示牌及吸顶灯。
  const lining=[G.box(.05,2.16,d-.76,{x:x1-.4,y:1.08,z:cz})], plaster=[];
  for(const z of [z0+.399,z1-.399]){
    lining.push(G.box(w-.81,2.16,.05,{x:cx+.03,y:1.08,z}));
    plaster.push(G.box(w-.81,h-2.16,.05,{x:cx+.03,y:(h+2.16)/2,z}));
  }
  addPart(ctx,parent,"garb-dado",mergeGeos(lining),M.garbMarble);
  addPart(ctx,parent,"garb-plaster",mergeGeos(plaster),M.garbWallIn);
  addPart(ctx,parent,"garb-lamp",G.box(.36,.08,.28,{x:cx,y:h-.04,z:cz}),M.iron);
  addPart(ctx,parent,"garb-light",G.box(.26,.02,.18,{x:cx,y:h-.09,z:cz}),M.white);
  addTextPlane(ctx,parent,"garb-sign",{
    x:x1-.43,y:1.5,z:cz,w:3.4,h:1.1,facing:"x-",mat:M.garbSign,offset:.02,
  });
  addPart(ctx,parent,"garb-boards",mergeGeos([cz-1.36,z1+1.19].map(z=>
    G.box(.084,.76,2.24,{x:x0-.12,y:.53,z,rotZ:-.12}))),M.garbBaffle);
  const bags=[];
  for(const [x,z,r] of [[99.6,87.9,.32],[99.7,88.6,.38],[100.1,89.15,.33],[100.4,88.1,.39],[100.2,88.7,.31]]){
    bags.push(organicFoliageGeo(r,{x,y:.1+r*.74,z,scaleY:1,seed:Math.floor(x*30)}));
    bags.push(G.cylinder(.063,.034,.11,{x,y:.1+r*1.56,z,radialSegments:6}));
  }
  addPart(ctx,parent,"garb-sacks",mergeGeos(bags),M.iron);
  addPart(ctx,parent,"garb-carton",G.box(.56,.36,.41,{x:99.33,y:.36,z:89.16,rotZ:.19}),M.white);

  // 垃圾池南端与小卖部（南侧宿舍 5 号楼东端 x=93.5, z=103.0）之间的实体封口过渡墙与杂物附房（其他 95.83,89.52 右侧 & 79.18,97.11 左侧实拍！）
  // 1) 紧贴垃圾池南侧的封口转角老灰墙房（x ∈ [99.2, 106.0], z ∈ [92.2, 105.5], h = 4.2m）
  addPart(ctx, parent, "garb-conn-east-room", G.box(6.8, 4.2, 13.3, {
    x: 102.6, y: 2.1, z: 98.85, uvScale: 3.2, uvScaleV: 1.5,
  }), M.oldPlaster);
  addPart(ctx, parent, "garb-conn-east-roof", G.box(7.1, 0.22, 13.6, {
    x: 102.6, y: 4.25, z: 98.85,
  }), M.roofDark);
  // 西立面小方铁栅窗（垃圾池实拍右侧可见！）
  addPart(ctx, parent, "garb-conn-win", G.box(0.10, 0.85, 0.85, { x: 99.18, y: 2.45, z: 94.8 }), M.winGlass);
  // 2) 南侧封口过渡墙与底层檐廊（从东封口墙 x=99.2 向西严密接上 5 号楼小卖部东端 x=93.4，z ∈ [102.8, 115.0]，h = 3.8m）
  addPart(ctx, parent, "garb-conn-south-wall", G.box(6.2, 3.85, 12.2, {
    x: 96.4, y: 1.925, z: 108.9, uvScale: 2.4, uvScaleV: 1.4,
  }), M.oldWarm);
  addPart(ctx, parent, "garb-conn-south-roof", G.box(6.5, 0.20, 12.5, {
    x: 96.4, y: 3.92, z: 108.9,
  }), M.roofDark);
  addPart(ctx, parent, "garb-conn-south-cornice", G.box(6.3, 0.28, 0.25, {
    x: 96.4, y: 3.45, z: 102.75,
  }), M.garbMarble);
  // 旁边的灰墙上有小铁窗，前方铺装并入南路，避免两块人行道重叠。
  const grille=[];
  for(let i=-2;i<=2;i++)grille.push(G.box(.05,.89,.027,{x:99.09,y:2.45,z:94.8+i*.16}));
  addPart(ctx,parent,"garb-conn-bars",mergeGeos(grille),M.iron);
}

// 平面规划 13.76,89.71 向东，球场铁栏后退到整条人行道北缘。
function buildCourtEdge(ctx,parent,M){
  const bars=[],posts=[],lamps=[],globes=[];
  const z=85.7;
  addPart(ctx,parent,"south-court-base",G.box(55.8,.49,.22,{x:46.9,y:.245,z}),M.garbStone);
  for(let i=0;i<=22;i++){
    const x=19+55.8*i/22;
    posts.push(G.box(.078,2.34,.078,{x,y:1.34,z}));
    if(i===22)continue;
    for(let j=1;j<15;j++)bars.push(G.box(.029,1.91,.029,{x:x+j*55.8/330,y:1.405,z}));
  }
  for(const y of [.55,2.21,2.33])bars.push(G.box(55.8,.05,.05,{x:46.9,y,z}));
  addPart(ctx,parent,"south-court-rails",mergeGeos([...bars,...posts]),M.steel);
  const x=18.37,lz=90.78;
  lamps.push(G.cylinder(.065,.098,3.62,{x,y:.16,z:lz}),G.cylinder(.11,.2,.34,{x,y:.16,z:lz}));
  for(let i=0;i<5;i++){
    const a=i*Math.PI/2, r=i===4?0:.44, y=i===4?4.1:3.85;
    const lx=x+r*Math.cos(a),tz=lz+r*Math.sin(a);
    lamps.push(G.tube([[x,3.37,lz],[(x+lx)/2,3.41,(lz+tz)/2],[lx,y-.15,tz]],.035,{tubularSegments:6}));
    globes.push(G.sphere(.176,{x:lx,y,z:tz,widthSegments:12,heightSegments:8}));
  }
  addPart(ctx,parent,"south-lamp-post",mergeGeos(lamps),M.iron);
  addPart(ctx,parent,"south-lamp-globes",mergeGeos(globes),M.white);
  // 铁栏外侧散植小棕榈，入口低花丛，留出通道。
  const border=[20.1,21.35,25.8,31.4,38.6,48.3,56.8,65.3,72.2].map((x,i)=>({
    x,z:86.34+.16*Math.sin(i),r:.15+.024*(i%3),h:7.2+2.2*Math.cos(i*2.4),
    seed:7201+i,baseY:.16,leanX:.45*Math.sin(i*2),hangingFronds:true,photoBark:true,
  }));
  buildRoyalPalmBatch(ctx,parent,"court-border",border,M);
  const beds=[],red=[],green=[];
  for(const {x,z} of border)beds.push(G.cylinder(.37,.39,.017,{x,y:.15,z,radialSegments:14}));
  for(let i=0;i<24;i++){
    const a=i*2.4,r=Math.sqrt(i/24);
    const options={x:19.55+.96*r*Math.cos(a),y:.39,z:86.96+.75*r*Math.sin(a),seed:370+i};
    (r<.73?red:green).push(organicFoliageGeo(.33,{...options,scaleY:r<.73?1.72:.8}));
  }
  addPart(ctx,parent,"court-soil",mergeGeos(beds),M.soil);
  addPart(ctx,parent,"court-red",mergeGeos(red),material(ctx,"ave-cordyline",{color:"#703341"}));
  addPart(ctx,parent,"court-green",mergeGeos(green),M.hedgeBright);
}

function buildAvenueFloraAndFurniture(ctx,parent,M) {
  buildCourtEdge(ctx,parent,M);
  buildRoyalPalmBatch(ctx,parent,"ave-palms",palms,M);
  // 实拍灌木有明显修剪弧面，叶簇只勾勒外缘。
  const cores=shrubs.map(({x,z,r,hScale,seed})=>{
    const core=organicFoliageGeo(r*.94,{x,y:.13+r*hScale*.72,z,scaleY:hScale,amp:.075,seed,detail:3});
    // 只采样素材右上角的叶丛，避开铁栏和泥土。
    const {uv}=core.attributes;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,.78+.19*Math.cos(uv.getX(i)*Math.PI*6+seed),.24+.079*Math.cos(uv.getY(i)*Math.PI*3));
    }
    return core;
  });
  addPart(ctx,parent,"ave-topiary",mergeGeos(cores),material(ctx,"ave-topiary-core",{
    map:COR("../photo-tex/hedge_leaf.jpg"),color:"#a4cc96",roughness:.96,
  }));
  buildShrubBatch(ctx,parent,"ave-shrubs",shrubs,M);

  // 旅人蕉扇面顺墙展开，靠最南一棵另有幼株。
  const travelers=[[85.48,66.2,5.4,1.3],[85.36,69.9,5.1,1.67],[85.64,73.6,4.74,1.49],
    [85.52,78.4,5.78,1.78],[85.73,81.8,5.48,1.39],[86.06,81.18,1.53,1.07]];
  const stems=[];
  for(const [i,[x,z,h,rotY]] of travelers.entries()){
    buildTravelerPalm(ctx,parent,"equip-traveler-"+i,{x,z,h,rotY,seed:5101+i},M);
    for(let j=-4;j<=4;j++){
      const reach=Math.sin(j*.28)*.59;
      stems.push(G.tube([[x,.16+h*.39,z],[x+reach*Math.cos(rotY),.16+h*.42+.56*Math.cos(j*.28),z+reach*Math.sin(rotY)]],
        .035,{radialSegments:5,tubularSegments:1}));
    }
  }
  addPart(ctx,parent,"equip-leaf-stems",mergeGeos(stems),M.treeBarkDark);
  buildCycad(ctx,group(ctx,"ave-lawn-cycad",parent),87.55,-34.1,.14,{cycadBark:M.treeBarkDark,cycadLeaf:M.palmLeafMid});

  // C) 三号楼北侧草坪乔木带 + 矮绿篱（平面规划 85.05, 6.5 & DJI_0451 / DJI_0317_f3）
  addPart(ctx, parent, "north-court-hedge", G.box(0.55, 0.7, 31.0, {
    x: 81.32, y: 0.46, z: -27.2,
  }), M.hedgeBright);
  const lawnAndSouthTrees = [
    {x:83.2,z:-41.5,h:11.4,crownR:3.9,seed:6101},
    {x:82.25,z:-34.8,h:12.2,crownR:4.2,seed:6102,airy:true},
    {x:86.3,z:-28.5,h:7.4,crownR:3.1,seed:6103},
    {x:82.4,z:-22.7,h:11.5,crownR:4.5,seed:6104,airy:true,leanX:.86},
    {x:82.15,z:-14.5,h:10.9,crownR:3.7,seed:6105,leanZ:-.44},
    {x:86.2,z:63.7,h:10.8,crownR:3.8,seed:6107},
    {x:87,z:85.8,h:11.4,crownR:4.1,seed:6108},
    ...southTrees.map(([x,z,h,crownR,leanX,leanZ],i)=>({x,z,h,crownR,leanX,leanZ,seed:6201+i,baseY:.12})),
  ];
  buildBroadleafBatch(ctx, parent, "ave-broadleaf", lawnAndSouthTrees, M);
  const roots=[];
  for(const [x,z,h] of southTrees){
    roots.push(G.cylinder(.21*h/10.5,.37,.42,{x,y:.115,z,radialSegments:9}));
    for(let k=0;k<5;k++){
      const a=k*1.257+x,dx=.53*Math.cos(a),dz=.51*Math.sin(a);
      roots.push(G.tube([[x,.46,z],[x+dx*.55,.223,z+dz*.55],[x+dx,.081,z+dz]],.084,
        {tubularSegments:4,radialSegments:5}));
    }
  }
  addPart(ctx,parent,"south-root-flare",mergeGeos(roots),M.treeBarkDark);

  // 草坪上两丛自然低矮灌木 + 1 截枯椰桩（平面规划 85.05, 6.5 细节！）
  addPart(ctx, parent, "lawn-bush-0", organicFoliageGeo(0.95, { x: 87.2, y: 0.62, z: -26.5, scaleY: 0.78, seed: 6301 }), M.canopyMid);
  addPart(ctx, parent, "lawn-bush-1", organicFoliageGeo(0.84, { x: 87.8, y: 0.56, z: -18.5, scaleY: 0.76, seed: 6302 }), M.canopyLight);
  addPart(ctx,parent,"lawn-palm-stump",G.cylinder(.18,.24,.86,{x:86.5,y:.14,z:-15.9,radialSegments:10}),M.treeBarkDark);

  // 限速牌在三号楼转角白墙外的第一株椰树前面，双柱桶在横路对面。
  addPart(ctx,parent,"speed15-pole",G.cylinder(.033,.036,1.44,{x:92.76,y:.15,z:-1.71,radialSegments:8}),M.steel);
  addPart(ctx,parent,"speed15-back",G.cylinder(.305,.305,.045,{x:92.76,y:1.56,z:-1.71,base:false,rotX:Math.PI/2}),M.steel);
  addTextPlane(ctx,parent,"speed15-disc-n",{
    x:92.76,y:1.56,z:-1.74,w:.65,h:.65,facing:"z-",mat:M.sign15,offset:.006,
  });
  // 2) 不锈钢双柱垃圾桶（x = 92.5, z = -10.8）
  const tx = 92.5, tz = -10.8;
  addPart(ctx, parent, "ave-bin-post-l", G.cylinder(0.024, 0.024, 1.28, { x: tx, y: 0.14, z: tz - 0.30, radialSegments: 8 }), M.steel);
  addPart(ctx, parent, "ave-bin-post-r", G.cylinder(0.024, 0.024, 1.28, { x: tx, y: 0.14, z: tz + 0.30, radialSegments: 8 }), M.steel);
  addPart(ctx, parent, "ave-bin-body", G.box(0.36, 0.62, 0.52, { x: tx, y: 0.56, z: tz }), M.steel);
  addPart(ctx,parent,"ave-bin-hood",G.box(.42,.06,.62,{x:tx,y:1.03,z:tz}),M.steel);
  addPart(ctx,parent,"ave-bin-top",G.box(.09,.22,.62,{x:tx,y:1.32,z:tz}),M.steel);
}
