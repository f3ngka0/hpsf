// tools/scene/regions/training-building.mjs
// 实训大楼（含西侧「图书馆」入口、南侧门廊/台阶/坡道/石栏花坛/警务亭/消防栓、北侧地下车库、屋顶阶梯与大水塔）
// 第 03 轮按实训大楼、校门 P10、北侧停车近照和 0443、0458 复核。标注点用于辨向，尺寸也有估算。
// 主体坐标（保留既有外轮廓）：
//   主体 x ∈ [109.3, 136.3] (宽 27.0m = 7.5 + 12.0 + 7.5)
//   主体 z ∈ [-146.9, -97.9] (长 49.0m = 8 + 12 + 9 + 12 + 8)
//   南门廊 x ∈ [116.8, 128.8] (12.0m), z ∈ [-97.9, -91.9] (深 6.0m), 阶梯 z ∈ [-91.9, -88.8]

import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, material, addPart, group, THREE } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import { organicFoliageGeo, mergeGeos, getFloraCardMats, makeLeafCardCluster, makeRng } from "../lib/flora.mjs";

/** 生成自然起伏的有机灌木/花团几何（复用焊接平滑法线） */
function organicBushGeo(r, opts = {}) {
  return organicFoliageGeo(r, { scaleY: 0.85, amp: 0.14, flatBottom: 0.65, detail: 2, ...opts });
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);

export const REGION = {
  id: "training-building",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [],
  // 多层地面贯穿原车道位置，按挡墙内缘开洞。北侧停车区的旧绿化与泊位冲突。
  groundCuts: [{
    nodes: ["terrain","campus-edge-transition","north-road-conc","graded-planting-ground",
      "raised-curbs","north-access","ground-audit-details","natural-root-beds","landscape-details"],
    box:[106.95,127.55,-152.25,-147.0],
  }],
  siteClips: [
    {node:"planting",box:[105.4,142,-159.69,-148.45,-1,12]},
    ...["graded-planting-ground","landscape-details"].map(node=>({
      node,materials:["final-leaf","final-hedge"],box:[105,141.8,-162.74,-147,-1,1],
    })),
  ],
};

const X0 = 109.3, X1 = 136.3; // 27.0m 东西宽
const Z0 = -146.9, Z1 = -97.9; // 49.0m 南北长
const XC = (X0 + X1) / 2; // 122.8
const ZC = (Z0 + Z1) / 2; // -122.4
const H_BASE = 1.0; // 半地下室百叶层高 1m
const H_FLOOR = 4.0; // 标准层高 4m × 5 层 = 20m -> 主檐口 y = 21.0m
const H_MAIN = H_BASE + 5 * H_FLOOR; // 21.0m
const H_TOWER = 24.5; // 南北角楼 & 东半顶层高 24.5m

function makeMaterials(ctx) {
  // 晴天肉眼自然观感配色：通透浅暖瓷砖、柔和灰蓝天光玻璃、低饱和自然植物
  return {
    leaf:getFloraCardMats(ctx,"shrub").dark,
    purpleLeaf: material(ctx,"tb-purple-leaf",{
      map:COR("../flora/leaf_shrub.png"),color:"#b26a8a",alphaMode:"MASK",alphaCutoff:0.42,doubleSided:true,
    }),
    frontReflection: material(ctx,"tb-front-reflection",{map:COR("training-front.jpeg"),roughness:0.31,emissive:"#213f54"}),
    lightStone: material(ctx,"tb-step-edge",{color:"#e1ceb0"}),
    midGrey: material(ctx,"tb-mid-grey",{color:"#959795"}),
    yellow: material(ctx,"tb-worn-yellow",{color:"#deb351"}),
    asphalt: material(ctx,"tb-parking",{map:COR("concrete_slab.jpg"),color:"#989797",roughness:0.92}),
    carWhite: material(ctx,"tb-car-white",{color:"#d7d9db",roughness:0.4,metalness:0.18}),
    greyCar: material(ctx,"tb-car-grey",{color:"#707986",roughness:0.40,metalness:0.18}),
    blackCar: material(ctx,"tb-car-black",{color:"#42454c",roughness:0.42,metalness:0.21}),
    smoke: material(ctx,"tb-smoke",{color:"#23333e",roughness:0.18,metalness:0.15}),
    rubber: material(ctx,"tb-rubber",{color:"#282628"}),
    beigeTile: material(ctx, "tb-beige-tile", {
      map: COR("training_tile_beige.png"), color: "#f8f2ec", roughness: 0.62, emissive: "#342e28", wrap: "REPEAT",
    }),
    greyTile: material(ctx, "tb-grey-tile", {
      map: COR("training_tile_grey.png"), color: "#eceeed", roughness: 0.64, emissive: "#323432", wrap: "REPEAT",
    }),
    stepTile: material(ctx, "tb-step-tile", {
      map: COR("training_tile_beige.png"), color: "#e8dac6", roughness: 0.72, wrap: "REPEAT",
    }),
    curtainBlue: material(ctx, "tb-curtain-blue", {
      map: COR("training_curtain_blue.png"), color: "#9bc6e6", roughness: 0.25, metalness: 0.20, emissive: "#263a4a", wrap: "REPEAT",
    }),
    winBlue: material(ctx, "tb-win-blue", {
      color: "#6b95b0", roughness: 0.22, metalness: 0.18, emissive: "#223442",
    }),
    darkGlass: material(ctx, "tb-dark-glass", {
      color: "#56707e", roughness: 0.24, metalness: 0.15, emissive: "#1e2c34",
    }),
    aluFrame: material(ctx, "tb-alu-frame", { color: "#e8ebee", roughness: 0.38, metalness: 0.35 }),
    darkFrame: material(ctx, "tb-dark-frame", { color: "#6c7378", roughness: 0.48, metalness: 0.25 }),
    steel: material(ctx, "tb-steel", { color: "#c8cdd0", roughness: 0.30, metalness: 0.62 }),
    roofDark: material(ctx, "tb-roof-dark", { map: COR("../sports/gym_roof.png"), color: "#747375", roughness: 0.90, wrap: "REPEAT" }),
    concrete: material(ctx, "tb-concrete", {
      map: COR("concrete_slab.jpg"), normalMap: COR("concrete_slab_normal.jpg"), normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"), color: "#e6e4de", roughness: 1.0, wrap: "REPEAT",
    }),
    stoneRail: material(ctx, "tb-stone-rail", { color: "#c8cac6", roughness: 0.72 }),
    acWhite: material(ctx, "tb-ac-white", { color: "#f0f0ec", roughness: 0.50 }),
    pipeWhite: material(ctx, "tb-pipe-white", { color: "#f0f2f0", roughness: 0.48 }),
    hydrantRed: material(ctx, "tb-hydrant-red", { color: "#b85c54", roughness: 0.52, metalness: 0.12 }),
    signMain: material(ctx, "tb-sign-main", {
      map: COR("training_sign_main.png"), alphaMode: "BLEND", roughness: 0.36, metalness: 0.42, emissive: "#785e24", emissiveStrength: 0.32, doubleSided: true,
    }),
    signLib: material(ctx, "tb-sign-lib", {
      map: COR("training_sign_lib.png"), alphaMode: "BLEND", roughness: 0.36, metalness: 0.42, emissive: "#785e24", emissiveStrength: 0.32, doubleSided: true,
    }),
    // 警务岗亭材质（柔和户外褪色蓝）
    kioskBlue: material(ctx, "tb-kiosk-blue", { color: "#527da8", roughness: 0.52 }),
    kioskWhite: material(ctx, "tb-kiosk-white", { color: "#eef0f2", roughness: 0.55 }),
    kioskRoof: material(ctx, "tb-kiosk-roof", { color: "#8498aa", roughness: 0.60, metalness: 0.14 }),
    beaconRed: material(ctx, "tb-beacon-red", { color: "#c86258", roughness: 0.40, emissive: "#481c18" }),
    // 植物（低饱和、通透自然绿与温和梅紫红）
    shrubDark: material(ctx, "tb-hedge-dark", { color: "#587848", roughness: 0.88 }),
    shrubMid: material(ctx, "tb-hedge-mid", { color: "#6d8f56", roughness: 0.88 }),
    shrubPurple: material(ctx, "tb-hedge-purple", { color: "#785c62", roughness: 0.88 }),
    shrubBright: material(ctx, "tb-leaf-bright", { color: "#8ca864", roughness: 0.85 }),
    flowerRed: material(ctx, "tb-flower-red", { color: "#bc3536", roughness: 0.72 }),
    soil: material(ctx, "soil-tb-bed", { color: "#786858", roughness: 0.96 }),
    garageDark: material(ctx, "tb-garage-dark", { color: "#4e5256", roughness: 0.92 }),
    signBlue: material(ctx, "tb-sign-blue", { color: "#4e7ba8", roughness: 0.52 }),
  };
}

// 同材质的小构件合批，避免每个分格和栏杆单独创建网格。
function wedge(profile,depth,center,alongZ=false) {
  const shape=new THREE.Shape(profile.map(([u,h])=>new THREE.Vector2(u,h)));
  const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
  g.translate(0,0,-depth/2);
  if(alongZ) return g.rotateY(-Math.PI/2).translate(center,0,0);
  return g.translate(0,0,center);
}

function details(ctx,parent,M,prefix) {
  const bins=new Map();
  function put(key,g){
    if(!bins.has(key)) bins.set(key,[]);
    bins.get(key).push(g);
  }
  const box=(key,x,y,z,w,h,d)=>put(key,G.box(w,h,d,{x,y,z,uvScale:Math.max(w,d)/2.2,uvScaleV:h/2.2}));
  const bar=(key,a,b,r=0.023)=>put(key,G.tube([a,b],r,{tubularSegments:1,radialSegments:7}));
  const flush=()=>{for(const [key,geos] of bins) addPart(ctx,parent,prefix+"-"+key,mergeGeos(geos),M[key])};
  return {box,bar,put,flush};
}

export function build(doc, ctx, parent) {
  const M = makeMaterials(ctx);
  buildMainVolumeAndRoof(ctx, group(ctx, "tb-volume", parent), M);
  buildSouthFacadeAndPortico(ctx, group(ctx, "tb-south", parent), M);
  buildWestFacadeAndLibraryEntry(ctx, group(ctx, "tb-west", parent), M);
  buildEastFacade(ctx, group(ctx, "tb-east", parent), M);
  buildNorthFacadeAndGarage(ctx, group(ctx, "tb-north", parent), M);
  buildPoliceKioskAndProps(ctx, group(ctx, "tb-props", parent), M);
}

/* =========================== 1. 主体体块与屋顶阶梯+大水塔 =========================== */
function buildMainVolumeAndRoof(ctx, parent, M) {
  // P06 俯拍和校门 P10 侧视。西北底层内退形成入口，两侧短窗墙比中央楼梯墙后退。
  const {box,put,bar,flush}=details(ctx,parent,M,"envelope");
  const mass=(label,x0,x1,z0,z1,bottom,top)=>{
    addPart(ctx,parent,label,G.box(x1-x0,top-bottom,z1-z0,{
      x:(x0+x1)/2,y:(top+bottom)/2,z:(z0+z1)/2,uvScale:(z1-z0)/2.2,uvScaleV:(top-bottom)/2.2,
    }),M.beigeTile);
  };
  mass("tb-core",X0+0.05,X1-0.05,Z0+4.1,Z1-0.05,0,H_MAIN);
  mass("n-stair-tower",X0+4,X1-4,Z0,Z0+4.1,0,H_TOWER);
  mass("n-east-wing",X1-4,X1-0.05,Z0+1.42,Z0+4.08,0,H_TOWER-0.54);
  mass("n-west-wing",X0+0.05,X0+4,Z0+1.42,Z0+4.08,3.52,H_TOWER-0.54);
  mass("n-west-return",X0,X0+4,Z0+4.05,Z0+8,H_MAIN,H_TOWER-0.54);

  // DJI_0443：东西长屋面沿纵向错层，南端高墙只围合边缘，西侧凹入露台可见。
  mass("east-upper",XC,X1-0.05,Z0+4.08,Z1-0.19,H_MAIN,24.11);
  mass("south-face",X0,X1,Z1-0.26,Z1,H_MAIN,H_TOWER);
  mass("south-crest",XC-6.25,XC+6.25,Z1-0.47,Z1-0.06,H_TOWER,24.92);
  mass("sw-wing",X0,XC,Z1-8.02,Z1-0.26,H_MAIN,H_TOWER-0.45);
  mass("roof-parapet-w",X0+0.62,X0+0.93,Z0+7.91,Z1-8,H_MAIN,22.32);
  mass("roof-parapet-e",X1-0.29,X1,Z0+4.1,Z1-0.26,24.04,24.82);
  mass("roof-parapet-spine",XC,XC+0.19,Z0+4.1,Z1-0.26,24.04,24.76);
  const deck=(name,x0,x1,z0,z1,h)=>{
    addPart(ctx,parent,name,G.box(x1-x0,0.10,z1-z0,{
      x:(x0+x1)/2,y:h+0.026,z:(z0+z1)/2,uvScale:(x1-x0)/6.4,uvScaleV:(z1-z0)/6.4,
    }),M.roofDark);
  };
  deck("west-deck",X0+0.12,XC,Z0+4.12,Z1-8.02,H_MAIN);
  deck("east-deck",XC+0.19,X1-0.29,Z0+4.1,Z1-0.27,24.1);
  deck("attic-deck",X0+0.2,XC,Z1-7.94,Z1-0.27,24.05);
  deck("tank-deck",X0+4.02,X1-4.02,Z0+0.2,Z0+4.11,H_TOWER);
  deck("ne-deck",X1-3.98,X1-0.21,Z0+1.56,Z0+4.05,23.96);
  deck("nw-deck",X0+0.23,X0+3.96,Z0+1.56,Z0+7.9,23.96);
  for(let i=0;i<6;i++){
    const z=-139+i*5.61;
    box("darkGlass",XC-0.045,22.64,z,0.12,1.27,2.81);
    for(const dz of [-0.9,-0.3,0.3,0.9]) box("aluFrame",XC-0.12,22.64,z+dz,0.042,1.30,0.042);
  }
  for(let i=0;i<7;i++) box("midGrey",129.46,24.19,-139.68+6*i,12.86,0.036,0.069);
  for(const x of [109.6,113.49,132.2,136.07]) {
    bar("steel",[x,24.0,-144.05],[x,25.18,-144.05],0.024);
  }

  // 北侧卧式水箱。端面略鼓，短鞍座上架设，环箍和出水管可从公寓方向看到。
  const wtX=116.95,wtZ=-144.66,wtY=26.15;
  put("steel",G.cylinder(1.23,1.23,4.48,{base:false,radialSegments:36,rotX:Math.PI/2,x:wtX,y:wtY,z:wtZ}));
  for(const d of [-1,1]){
    const cap=new THREE.SphereGeometry(1.22,20,12);
    cap.scale(1,1,0.19).translate(wtX,wtY,wtZ+d*2.24);
    put("steel",cap);
    box("darkFrame",wtX,24.82,wtZ+d*1.25,1.69,0.56,0.21);
  }
  for(const dz of [-2.12,-1.27,-0.31,0.63,1.37,2.12]) {
    put("midGrey",G.torus(1.24,0.034,{x:wtX,y:wtY,z:wtZ+dz,tubularSegments:32,radialSegments:6}));
  }
  put("darkFrame",G.cylinder(0.24,0.24,0.15,{x:wtX,y:wtY+1.19,z:wtZ-0.85}));
  put("steel",G.tube([[wtX-1.12,25.82,wtZ],[115.32,25.79,wtZ],[115.16,24.68,wtZ],[114,24.68,wtZ]],
    0.052,{tubularSegments:12,radialSegments:7,tension:0.15}));
  flush();
}

/* =========================== 2. 南立面 + 门廊 + 金字 + 坡道与花坛 =========================== */
function buildSouthFacadeAndPortico(ctx, parent, M) {
  const y0 = 0.06;
  const zS = Z1; // -97.9

  const facade=details(ctx,parent,M,"south-frames");
  // 1) 南立面左右两侧各 7.5m 翼部：外缘竖蓝玻璃带 + 实体粉米色墙垛（顶层灰装饰方块）+ 内侧竖蓝玻璃带
  for (const [side, sx] of [["w", -1], ["e", 1]]) {
    const outerGlassX = XC + sx * 12.29; // 1.45m 宽竖蓝窗带
    const innerGlassX = XC + sx * 6.84; // 1.45m 宽竖蓝窗带
    const pierX = XC + sx * 9.80;

    // 外/内两条通高蓝玻璃幕墙带（y = 0.6..22.8m）
    for (const [gtag, gx] of [["out", outerGlassX], ["in", innerGlassX]]) {
      addPart(ctx, parent, `s-glass-${side}-${gtag}`, G.box(1.45, 22.0, 0.14, {
        x: gx, y: 11.6, z: zS + 0.02, uvScale: 0.6, uvScaleV: 5.5,
      }), M.curtainBlue);
      // 白色开启窗扇框（每层一格，实拍清晰可见）
      for (let f = 0; f < 5; f++) {
        const fy = 1.6 + f * 4.0;
        for (const offset of [-0.69,0,0.69]) facade.box("aluFrame",gx+offset,fy+0.55,zS+0.123,0.04,1.26,0.053);
        addPart(ctx, parent, `s-winf-${side}-${gtag}-${f}`, G.box(1.42, 0.08, 0.18, { x: gx, y: fy + 1.2, z: zS + 0.05 }), M.aluFrame);
        addPart(ctx, parent, `s-winb-${side}-${gtag}-${f}`, G.box(1.42, 0.08, 0.18, { x: gx, y: fy - 0.1, z: zS + 0.05 }), M.aluFrame);
      }
    }
    // 顶部灰方形凸出装饰板（实训大楼[17] 正对视角最标志性特征！）
    addPart(ctx, parent, `s-top-grey-panel-${side}`, G.box(2.82, 3.04, 0.24, {
      x: pierX, y: 21.4, z: zS + 0.14, uvScale: 1.8, uvScaleV: 1.6,
    }), M.greyTile);
    // 顶部蓝玻璃过梁连结左右窗带
    addPart(ctx, parent, `s-top-bridge-glass-${side}`, G.box(5.6, 1.4, 0.10, {
      x: pierX, y: 22.1, z: zS + 0.02, uvScale: 1.5, uvScaleV: 0.4,
    }), M.curtainBlue);
  }

  // 2) 南立面中央 12.0m 宏伟三段蓝玻璃幕墙（中宽 6.2m + 左右各 2.1m + 灰框架 + 6层四格高窗）
  addPart(ctx, parent, "s-center-grey-frame", G.box(12.2, 18.8, 0.22, {
    x: XC, y: 12.4, z: zS + 0.04, uvScale: 5.0, uvScaleV: 7.5,
  }), M.greyTile);
  // P15 中央玻璃的树影、天光与个别深色玻璃。仅使用题字上方的幕墙区域。
  const glass=new THREE.PlaneGeometry(6.22,13.91);
  [[418,154],[570,159],[407,392],[578,392]].forEach(([u,v],i)=>glass.attributes.uv.setXY(i,u/1010,v/673));
  glass.translate(XC,13.015,zS+0.205);
  addPart(ctx,parent,"s-curtain-mid",glass,M.frontReflection);
  // 左右窄幕墙
  for (const [t, dx] of [["l", -4.55], ["r", 4.55]]) {
    addPart(ctx, parent, `s-curtain-${t}`, G.box(2.05, 13.91, 0.12, {
      x: XC + dx, y: 13.015, z: zS + 0.14, uvScale: 0.75, uvScaleV: 4.5,
    }), M.curtainBlue);
  }
  for (const s of [-1,1]){
    for(const d of [-0.97,0,0.97]) facade.box("aluFrame",XC+4.55*s+d,13.16,zS+0.224,0.045,13.57,0.045);
    for(let i=0;i<12;i++) facade.box("aluFrame",XC+s*4.55,6.86+i*1.15,zS+0.229,2.03,0.041,0.051);
  }
  facade.flush();
  // 六层四格带框横向蓝高窗（y = 21.3..23.0m）
  for (let i = 0; i < 4; i++) {
    const cx = XC - 4.35 + i * 2.90;
    addPart(ctx, parent, `s-clere-g-${i}`, G.box(2.35, 1.55, 0.12, { x: cx, y: 22.0, z: zS + 0.14 }), M.curtainBlue);
    addPart(ctx, parent, `s-clere-f-${i}`, G.box(1.55, 0.92, 0.18, { x: cx, y: 22.0, z: zS + 0.18 }), M.darkFrame);
    addPart(ctx, parent, `s-clere-in-${i}`, G.box(1.30, 0.68, 0.20, { x: cx, y: 22.0, z: zS + 0.19 }), M.winBlue);
  }

  // 门前平台至檐底约 3.6 m，原檐梁压低了门洞。保留 6 m 进深。
  const pW=12, pD=6, pH=6.1, beamH=1.39, head=pH-beamH;
  const zPFront=zS+pD, platY=1.12;
  const {box,bar,put,flush}=details(ctx,parent,M,"porch");
  box("stepTile",XC,platY/2,zS+3,pW,platY,pD);
  for(const s of [-1,1]) {
    box("beigeTile",XC+s*5.48,(head+platY)/2,zPFront-0.52,1.04,head-platY,1.04);
    box("greyTile",XC+s*5.63,(head+platY)/2,zS+0.44,0.64,head-platY,0.63);
    box("darkFrame",XC+s*6.08,pH-0.48,zS+3.02,0.04,0.072,6.07);
  }
  box("beigeTile",XC,pH-beamH/2,zS+3.02,12.16,beamH,6.08);
  box("darkFrame",XC,pH-0.48,zPFront+0.071,12.18,0.069,0.044);
  box("roofDark",XC,pH+0.022,zS+3.06,11.78,0.09,5.58);
  for (const dx of [-5.95,-2.17,2.17,5.95]) box("beigeTile",XC+dx,pH+0.16,zS+3.05,0.21,0.36,5.78);
  for (const dz of [0.36,5.81]) box("beigeTile",XC,pH+0.14,zS+dz,12.05,0.28,0.23);
  for (const dx of [-2.5,0,2.5]) {
    box("midGrey",XC+dx,head-0.03,zS+3.6,0.88,0.085,0.45);
    box("acWhite",XC+dx,head-0.082,zS+3.6,0.69,0.027,0.35);
  }

  // 玻璃门厅和东侧公告栏，金属把手及门头。右边停放的自行车见 P15、P19。
  box("darkGlass",XC,2.89,zS+0.35,10.32,3.54,0.10);
  box("garageDark",XC,2.47,zS+0.418,3.18,2.7,0.07);
  for (const dx of [-4.85,-3.21,-1.59,0,1.59,3.21,4.85])
    box("darkFrame",XC+dx,2.91,zS+0.48,0.052,3.55,0.075);
  box("midGrey",XC,3.84,zS+0.5,10.32,0.17,0.086);
  for (const s of [-1,1]) bar("steel",[XC+s*0.14,1.94,zS+0.59],[XC+s*0.14,2.63,zS+0.59]);
  box("concrete",XC+3.43,2.49,zS+0.61,2.99,1.13,0.08);
  box("signBlue",XC+3.43,3.16,zS+0.62,3.02,0.22,0.10);
  for(let i=0;i<4;i++) box("midGrey",XC+3.43,2.79-0.18*i,zS+0.663,2.68,0.034,0.018);
  for(const s of [-1,1]){
    const x=XC+s*5.81, stop=s>0 ? 4.98 : 2.14;
    for (const h of [0.14,0.91,1.03]) bar("steel",[x,platY+h,zS+0.21],[x,platY+h,zS+stop]);
    for (let i=0;i<=Math.ceil((stop-0.21)/0.17);i++) {
      const z=zS+0.21+(stop-0.21)*i/Math.ceil((stop-0.21)/0.17);
      bar("steel",[x,platY,z],[x,platY+1.03,z],0.016);
    }
  }
  const wheel=(x,y)=>[x,y,zS+1.42];
  for(const x of [126.44,127.52]) {
    put("rubber",G.torus(0.327,0.032,{x,y:platY+0.36,z:zS+1.42,radialSegments:6,tubularSegments:24}));
    for(let i=0;i<8;i++) bar("steel",wheel(x,platY+0.36),
      wheel(x+0.319*Math.cos(i*Math.PI/4),platY+0.36+0.319*Math.sin(i*Math.PI/4)),0.006);
  }
  const bike=[[126.44,1.48],[126.80,2.03],[126.95,1.44],[127.31,2.10],[127.52,1.48],[127.31,2.31]];
  for(const [a,b] of [[0,1],[0,2],[1,2],[1,3],[2,3],[3,4],[3,5]])
    bar("steel",wheel(...bike[a]),wheel(...bike[b]),0.022);
  box("rubber",126.8,2.07,zS+1.42,0.25,0.081,0.15);
  box("steel",127.31,2.31,zS+1.42,0.054,0.045,0.52);
  addTextPlane(ctx,parent,"portico-gold-sign",{
    x:XC,y:pH+1.32,z:zPFront-0.61,w:9.56,h:2.13,facing:"z+",mat:M.signMain,offset:0.03,
  });
  for (const dx of [-3.57,-1.19,1.19,3.57]) {
    const x=XC+dx;
    bar("rubber",[x,pH+0.05,zPFront-0.73],[x,pH+1.96,zPFront-0.73],0.036);
    bar("rubber",[x,pH+0.05,zPFront-1.84],[x,pH+1.89,zPFront-0.73],0.033);
    box("darkFrame",x,pH+1.06,zPFront-0.73,1.17,0.054,0.054);
  }
  // P11 的约 4 米包括上端平台边段。踏步止于前庭黄线以北。
  const stepD=3.10/8, stepH=(platY-y0)/8;
  for(let i=0;i<8;i++){
    const h=(i+1)*stepH, z=zPFront+(7.5-i)*stepD;
    box("stepTile",XC,y0+h/2,z,11.34,h,stepD);
    box("lightStone",XC,y0+h-0.019,z+stepD/2,11.30,0.035,0.065);
    for(let j=-5;j<=5;j++) box("midGrey",XC+j*1.02,y0+h-0.074,z+stepD/2+0.003,0.011,0.088,0.011);
  }
  for(const side of [-1,1]) {
    const wx=XC+side*5.83;
    put("stepTile",wedge([[zPFront,0],[zPFront+3.1,0],[zPFront+3.1,0.32],[zPFront+1.22,1.48],[zPFront,1.48]],0.34,wx,true));
    for(let i=0;i<8;i++){
      const z=zPFront+(i+0.5)*stepD, y=platY-stepH*i;
      const x=wx-side*0.45;
      put("soil",G.cylinder(0.18,0.145,0.23,{x,y,z,radialSegments:9}));
      put("shrubDark",organicBushGeo(0.25,{x,y:y+0.23,z,scaleY:0.87,seed:120+i+side*11}));
      for (let j=0;j<3;j++) put("flowerRed",organicBushGeo(0.115,{
        x:x+0.12*Math.cos(j*2+i),y:y+0.41+0.035*Math.sin(j+i),z:z+0.13*Math.sin(j*2+i),
        seed:251+11*i+side+j,detail:1,
      }));
    }
  }

  // P07、P13：连续坡面向东直达平台，两侧栏杆平行于坡面。
  const rX0=X0+0.2,rX1=XC-pW/2;
  put("stepTile",wedge([[rX0,0],[rX1,0],[rX1,platY],[rX0,y0+0.01]],1.6,zS+3));
  for (const z of [zS+2.25,zS+3.75]) {
    for(const h of [0.17,0.78,0.96]) bar("steel",[rX0,y0+h,z],[rX1,platY+h,z],0.026);
    for(let j=0;j<=10;j++){
      const x=rX0+(rX1-rX0)*j/10,y=y0+(platY-y0)*j/10;
      bar("steel",[x,y,z],[x,y+0.96,z],j%2 ? 0.018:0.028);
    }
  }
  flush();

  // 西侧青灰石栏花坛（z ∈ [-93.5, -90.6]）
  buildStonePlanter(ctx, parent, "planter-sw", rX0 + 0.2, rX1 - 0.6, zS + 4.3, zS + 7.2, M, true);

  // 6) 门廊东侧：青灰石栏花坛 + 室外红色消防栓（实训大楼[19][21]）
  const eX0 = XC + pW / 2 + 0.4, eX1 = 131.78; // 东侧留出岗亭的位置
  buildStonePlanter(ctx, parent, "planter-se", eX0, eX1, zS + 4.3, zS + 7.2, M, false);

  // 红色消防栓（紧贴东侧花坛西南角 (129.6, -89.8)，实训大楼[21] 清晰可见）
  const hx = 129.6, hz = -89.8;
  addPart(ctx, parent, "hydrant-pipe", G.cylinder(0.06, 0.06, 0.68, { radialSegments: 10, x: hx, y: y0, z: hz }), M.stoneRail);
  addPart(ctx, parent, "hydrant-head", G.cylinder(0.11, 0.10, 0.32, { radialSegments: 10, x: hx, y: y0 + 0.69, z: hz }), M.hydrantRed);
  addPart(ctx, parent, "hydrant-arm", G.box(0.32, 0.09, 0.09, { x: hx, y: y0 + 0.84, z: hz }), M.hydrantRed);
}

/** 青灰石栏杆花坛（雕花石柱 + 挡板 + 紫红红花檵木 + 亮绿灌木） */
// 在修剪后的暗色体块上错开放置叶簇，沿花坛外廓保留细叶剪影。
function leaves(put,key,x,y,z,rx,ry,rz,seed) {
  const rng=makeRng(seed);
  for(let i=0;i<11;i++){
    const a=i*2.4+seed, h=(i+0.7)/11, d=Math.sqrt(1-h*h);
    put(key,makeLeafCardCluster(x+rx*d*Math.cos(a),y+ry*h,z+rz*d*Math.sin(a),
      rx*0.36,ry*0.48,rz*0.36,{cards:5,rng,crownCenter:[x,y,z],cardScale:1.48}));
  }
}

function buildStonePlanter(ctx, parent, name, x0, x1, z0, z1, M, isWest) {
  const y0 = 0.06;
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  addPart(ctx, parent, `${name}-soil`, G.box(w - 0.2, 0.46, d - 0.2, { x: cx, y: y0 + 0.23, z: cz }), M.soil);
  // 石栏板（南/东/西）
  addPart(ctx, parent, `${name}-rail-s`, G.box(w, 0.56, 0.14, { x: cx, y: y0 + 0.28, z: z1 }), M.stoneRail);
  addPart(ctx, parent, `${name}-rail-w`, G.box(0.14, 0.56, d, { x: x0, y: y0 + 0.28, z: cz }), M.stoneRail);
  addPart(ctx, parent, `${name}-rail-e`, G.box(0.14, 0.56, d, { x: x1, y: y0 + 0.28, z: cz }), M.stoneRail);
  for (let i = 0; i <= 3; i++) {
    const px = x0 + (w * i) / 3;
    addPart(ctx, parent, `${name}-post-${i}`, G.box(0.24, 0.76, 0.24, { x: px, y: y0 + 0.38, z: z1 }), M.stoneRail);
  }
  const radius=Math.min(0.73,w/6);
  // P13 西池为低矮绿篱，中心一组亮叶；P19 东池前排紫色，后排较高。
  const {box,put,flush}=details(ctx,parent,M,name);
  box("stoneRail",cx,0.39,z0,w,0.52,0.12);
  box("stoneRail",cx,0.62,z1,w+0.06,0.064,0.19);
  for (const [i,[t,lift]] of (isWest ?
      [[0.09,0.18],[0.28,0.23],[0.46,0.21],[0.65,0.28],[0.84,0.24],[0.93,0.19]]:
      [[0.10,0.28],[0.26,0.25],[0.45,0.24],[0.63,0.27],[0.79,0.23],[0.91,0.26]]).entries()){
    const x=x0+t*w,z=cz+0.49+0.06*Math.cos(i), seed=i*19+(isWest?41:79);
    const purple=!isWest || i===5;
    put(purple?"shrubPurple":"shrubDark",organicBushGeo(0.73,{
      x,y:0.53,z,scaleX:1.22*radius/0.73,scaleY:0.28+lift,scaleZ:1.16,seed,
    }));
    leaves(put,purple?"purpleLeaf":"leaf",x,0.57,z,radius*1.10,0.21+lift,0.85,seed);
  }
  for (const [i,[t,h]] of (isWest ?
      [[0.12,0.46],[0.33,0.53],[0.56,0.88],[0.68,0.81],[0.86,0.49]]:
      [[0.12,0.53],[0.28,0.79],[0.46,0.98],[0.65,1.21],[0.77,1.02],[0.91,0.93]]).entries()){
    const x=x0+t*w, z=cz-0.61, seed=373+i*23+(isWest?1:5);
    put(isWest?"shrubBright":"shrubMid",organicBushGeo(0.68,{
      x,y:0.53+h*0.21,z,scaleX:1.18*radius/0.73,scaleY:h,scaleZ:1.13,seed,
    }));
    leaves(put,"leaf",x,0.53+h*0.23,z,radius*1.1,h*0.72,0.72,seed);
  }
  flush();
}

/* =========================== 3. 西立面（「图书馆」入口 + 9 开间灰框架 + 7 圆球灌木） =========================== */
function buildWestFacadeAndLibraryEntry(ctx, parent, M) {
  const y0 = 0.06;
  const xW = X0; // 109.3

  const trim=details(ctx,parent,M,"west-detail");
  function fan(y,z,x=108.866){
    trim.put("darkFrame",G.cylinder(0.19,0.19,0.045,{x,y,z:z-0.09,rotZ:Math.PI/2,base:false,radialSegments:16}));
    for(let i=-2;i<=2;i++) trim.box("acWhite",x-0.031,y+i*0.057,z-0.09,0.021,0.012,0.38);
    for(const d of [-1,1]) trim.box("darkFrame",x+0.23,y-0.29,z+d*0.31,0.49,0.045,0.043);
  }
  // 1) 半地下室 1m 暗百叶带 + 1m 挑出米黄瓷砖腰线（实训大楼[12] 作者红字标注 1m×1m）
  addPart(ctx, parent, "w-basement-louver", G.box(0.18, 0.95, 33.2, { x: xW - 0.02, y: 0.48, z: ZC }), M.darkFrame);
  addPart(ctx, parent, "w-drip-ledge", G.box(0.92, 0.18, 33.4, {
    x: xW - 0.42, y: 1.08, z: ZC, uvScale: 16, uvScaleV: 0.3,
  }), M.beigeTile);

  // 2) 南角楼西面（z ∈ [-105.9, -97.9], 高 24.5m）：两列竖蓝玻璃窗 + 2 台空调 + 白色雨水管
  // 南侧楼梯间窄蓝窗带（z=-99.6）+ 北侧宽蓝幕墙列（z=-103.6）
  addPart(ctx, parent, "w-stower-glass1", G.box(0.14, 22.6, 1.55, {
    x: xW - 0.04, y: 12.1, z: Z1 - 1.65, uvScale: 0.6, uvScaleV: 5.5,
  }), M.curtainBlue);
  for (let f = 0; f < 5; f++) {
    addPart(ctx, parent, `w-stower-glass2-${f}`, G.box(0.14, 3.1, 2.35, {
      x: xW - 0.04, y: 2.8 + f * 4.1, z: Z1 - 5.2, uvScale: 0.9, uvScaleV: 1.1,
    }), M.curtainBlue);
  }
  // 白色落水管 + 2 台挂壁空调外机（实训大楼[5][7]）
  addPart(ctx, parent, "w-pipe-1", G.cylinder(0.065, 0.065, 22.8, { x: xW - 0.14, y: 0.2, z: Z1 - 3.3 }), M.pipeWhite);
  addPart(ctx, parent, "w-pipe-2", G.cylinder(0.065, 0.065, 20.8, { x: xW - 0.14, y: 0.2, z: Z1 - 7.7 }), M.pipeWhite);
  addPart(ctx, parent, "w-stower-ac1", G.box(0.38, 0.56, 0.85, { x: xW - 0.24, y: 15.2, z: Z1 - 3.6 }), M.acWhite);
  addPart(ctx, parent, "w-stower-ac2", G.box(0.38, 0.56, 0.85, { x: xW - 0.24, y: 11.4, z: Z1 - 4.0 }), M.acWhite);

  fan(15.2,Z1-3.6,108.858);
  fan(11.4,Z1-4.0,108.858);
  for (let f=0;f<5;f++) {
    const y=2.57+f*4.07;
    for (const dz of [-0.74,0,0.74]) trim.box("aluFrame",109.16,y,Z1-1.65+dz,0.05,1.44,0.046);
    for (const dy of [-0.71,0.71]) trim.box("aluFrame",109.155,y+dy,Z1-1.65,0.06,0.044,1.55);
  }

  // 西北角内收跨，侧门上方窄玻璃与楼道相接。
  addPart(ctx,parent,"w-ntower-slit",G.box(0.13,20.05,0.81,{
    x:X0-0.03,y:13.67,z:Z0+2.29,uvScale:0.34,uvScaleV:5.0,
  }),M.curtainBlue);
  addPart(ctx,parent,"w-return",G.box(0.16,H_MAIN,3.97,{x:X0+0.045,y:H_MAIN/2,z:Z0+6.08,uvScale:2,uvScaleV:10}),M.beigeTile);

  // 4) 中部 33.0m 灰色外凸混凝土梁柱网格（z ∈ [-139.0, -106.0]）：
  //    北 3 间 (4m×3 = 12m) + 中央「图书馆」9m 宽 + 南 3 间 (4m×3 = 12m) = 33.0m！
  // 水平灰梁（每层楼板 + 顶檐 0.9m 宽灰带）
  for (let f = 0; f <= 5; f++) {
    const by = H_BASE + f * H_FLOOR;
    const bh = f === 5 ? 1.15 : 0.48;
    addPart(ctx, parent, `w-beam-${f}`, G.box(0.52, bh, 33.4, {
      x: xW - 0.22, y: by, z: ZC, uvScale: 16, uvScaleV: 0.35,
    }), M.greyTile);
  }
  // 竖向灰柱位置：北3间边界 + 中间9m边界 + 南3间边界
  const colZs = [-139.0, -135.0, -131.0, -127.0, -118.0, -114.0, -110.0, -106.0];
  for (const [ci, cz] of colZs.entries()) {
    addPart(ctx, parent, `w-col-${ci}`, G.box(0.56, H_MAIN + 0.5, 0.52, {
      x: xW - 0.24, y: (H_MAIN + 0.5) / 2, z: cz, uvScale: 0.35, uvScaleV: 10,
    }), M.greyTile);
  }

  // 5) 教室窗（南北各 3 间 × 5 层 = 30 扇 3.0m×2.0m 蓝玻璃白框推拉窗 + 空调外机）
  const bayCenters = [-137.0, -133.0, -129.0, -116.0, -112.0, -108.0];
  for (const [bi, bz] of bayCenters.entries()) {
    for (let j=0;j<6;j++) trim.box("garageDark",109.153,0.28+0.078*j,bz,0.089,0.049,3.45);
    for (const d of [-1,0,1]) trim.box("midGrey",109.103,0.50,bz+d*1.08,0.058,0.54,0.041);
    if (bi===2 || bi===3 || bi===5) trim.bar("pipeWhite",[109.1,0.2,bz+1.62],[109.1,20.67,bz+1.62],0.052);
    for (let f = 0; f < 5; f++) {
      const wy = H_BASE + f * H_FLOOR + 2.05;
      trim.box("greyTile",109.058,wy-1.049,bz,0.53,0.145,3.44);
      for(const d of [-1,1]){
        trim.box("aluFrame",109.185,wy,bz+d*1.49,0.078,2.00,0.048);
        trim.box("aluFrame",109.172,wy-0.28,bz+d*0.74,0.053,1.39,0.055);
      }
      if(f===0 || (bi===3 && f===2)){
        const offset=bi===3?0.74:0;
        trim.box("smoke",109.205,wy-0.28,bz+offset,0.025,1.34,1.41);
        for(const d of [-0.54,-0.36,-0.18,0.18,0.36,0.54]) trim.box("steel",109.164,wy-0.28,bz+offset+d,0.018,1.35,0.013);
        for(const dy of [-0.53,-0.10]) trim.box("steel",109.157,wy+dy,bz+offset,0.018,0.014,1.43);
      }
      addPart(ctx, parent, `w-win-g-${bi}-${f}`, G.box(0.08, 1.95, 2.95, { x: xW - 0.04, y: wy, z: bz }), M.winBlue);
      addPart(ctx, parent, `w-win-f-${bi}-${f}`, G.box(0.12, 0.07, 3.0, { x: xW - 0.06, y: wy + 0.42, z: bz }), M.aluFrame);
      addPart(ctx, parent, `w-win-m-${bi}-${f}`, G.box(0.12, 1.95, 0.07, { x: xW - 0.06, y: wy, z: bz }), M.aluFrame);
      // 散落空调外机（2~4 层部分开间，匹配实训大楼[5][13]）
      if (["21","22","31","32","33","41","42","51"].includes(`${bi}${f}`)) {
        fan(H_BASE + f * H_FLOOR + 0.55,bz+1.1);
        addPart(ctx, parent, `w-ac-${bi}-${f}`, G.box(0.36, 0.54, 0.80, {
          x: xW - 0.24, y: H_BASE + f * H_FLOOR + 0.55, z: bz + 1.1,
        }), M.acWhite);
      }
    }
  }

  // 6) 中央 9.0m 宽「图书馆」西入口与通高蓝玻璃幕墙（z ∈ [-127.0, -118.0]）
  const libZ = -122.5;
  for (let f = 1; f < 5; f++) {
    const wy = H_BASE + f * H_FLOOR + 2.05;
    for(let i=-4;i<=4;i++) trim.box("aluFrame",109.157,wy,libZ+i*1.04,0.073,2.95,0.043);
    trim.box("aluFrame",109.145,wy+0.65,libZ,0.063,0.046,8.4);
    addPart(ctx, parent, `w-lib-curt-${f}`, G.box(0.12, 2.95, 8.4, {
      x: xW - 0.05, y: wy, z: libZ, uvScale: 3.0, uvScaleV: 1.0,
    }), M.curtainBlue);
  }
  // 一层深玻璃入口 + 银白门套 + 米黄雨棚 + 8 级台阶 + 立体金字「图书馆」（实训大楼[14]）
  addPart(ctx, parent, "w-lib-lobby", G.box(0.14, 3.6, 8.4, { x: xW - 0.04, y: 1.1 + 1.8, z: libZ }), M.darkGlass);
  addPart(ctx, parent, "w-lib-portal-t", G.box(0.24, 0.36, 4.2, { x: xW - 0.14, y: 3.7, z: libZ }), M.aluFrame);
  addPart(ctx, parent, "w-lib-portal-l", G.box(0.24, 2.7, 0.36, { x: xW - 0.14, y: 2.35, z: libZ - 1.92 }), M.aluFrame);
  addPart(ctx, parent, "w-lib-portal-r", G.box(0.24, 2.7, 0.36, { x: xW - 0.14, y: 2.35, z: libZ + 1.92 }), M.aluFrame);
  // 雨棚
  addPart(ctx, parent, "w-lib-canopy", G.box(2.4, 0.65, 9.2, {
    x: xW - 1.15, y: 4.85, z: libZ, uvScale: 4.5, uvScaleV: 0.4,
  }), M.beigeTile);
  // 雨棚上方「图书馆」金色立体字
  addTextPlane(ctx, parent, "w-lib-gold-sign", {
    x: xW - 2.32, y: 6.18, z: libZ, w: 6.4, h: 1.95, facing: "x-", mat: M.signLib, offset: 0.03,
  });
  // P12 的门缝、门把、两组金属短栏和立字斜撑。
  const {box,bar,put,flush}=details(ctx,parent,M,"library");
  for(const dz of [-3,-1,1,3])box("darkFrame",xW-0.132,2.83,libZ+dz,0.05,3.4,0.034);
  box("smoke",xW-0.14,2.32,libZ,0.056,2.44,3.48);
  for(const dz of [-0.84,0,0.84])box("darkFrame",xW-0.19,2.32,libZ+dz,0.035,2.44,0.028);
  for(const dz of [-0.95,-0.75,0.75,0.95]) {
    bar("steel",[xW-0.27,1.87,libZ+dz],[xW-0.27,2.63,libZ+dz],0.029);
    for(const y of [1.89,2.61]) bar("steel",[xW-0.27,y,libZ+dz],[xW-0.16,y,libZ+dz]);
  }
  for(const dz of [-2.1,0,2.1]){
    for(const d of [-0.36,0.36]) bar("rubber",[xW-2.22,6.57,libZ+dz+d],[xW-1.42,5.13,libZ+dz+d],0.035);
    box("rubber",xW-2.20,5.91,libZ+dz,0.052,1.6,0.056);
    box("darkFrame",xW-2.21,6.04,libZ+dz,0.047,0.045,1.01);
  }
  for(const s of [-1,1]){
    const z=libZ+s*4.02;
    for (let i=0;i<=5;i++)bar("steel",[xW-0.32-0.16*i,1.07,z],[xW-0.32-0.16*i,2.1,z],0.02);
    bar("steel",[xW-0.32,2.1,z],[xW-1.12,2.1,z],0.035);
  }
  // 8 级宽台阶 + 两侧斜墙
  for (let i = 0; i < 8; i++) {
    const sd=2.05/8, sh=1.04/8;
    const x=xW-1.05-(7.5-i)*sd,h=(i+1)*sh;
    box("stepTile",x,y0+h/2,libZ,sd,h,8.2);
    box("lightStone",x-sd/2,y0+h-0.017,libZ,0.045,0.038,8.18);
    for(let j=-4;j<=4;j++) box("midGrey",x-sd/2-0.004,y0+h-0.082,libZ+j*0.91,0.014,0.088,0.013);
  }
  box("stepTile",xW-0.5,0.55,libZ,1.1,1.1,8.24);
  for (const z of [libZ-4.26,libZ+4.26]) {
    put("beigeTile",wedge([[xW-3.1,0.02],[xW,0.02],[xW,1.38],[xW-1.05,1.38],[xW-3.1,0.25]],0.33,z));
  }
  box("garageDark",xW-3.21,0.061,libZ,0.16,0.02,8.72);
  for(let i=0;i<86;i++)box("midGrey",xW-3.21,0.083,libZ-4.25+i*0.10,0.159,0.016,0.034);
  flush();

  // 西侧绿化依照 P03、P07、P10 和 P20 分开定位。
  const westShrubs = [
    [-99.41,0.78],[-103.51,0.72],[-108.62,0.68],[-115.61,0.94],[-117.06,0.89],
    [-128.14,0.86],[-129.48,0.88],[-130.76,0.78],
  ];
  for (const [i, [sz, r]] of westShrubs.entries()) {
    addPart(ctx, parent, `w-shrub-${i}`, organicBushGeo(r, {
      x: xW - 1.55, y: y0 + r * 0.62, z: sz, flatBottom:0.96, scaleY: i<2?0.96:0.80, amp: 0.16, seed: 300 + i * 17,
    }), i % 2 === 0 ? M.shrubDark : M.shrubMid);
    leaves(trim.put,"leaf",xW-1.55,y0+r*0.62,sz,r,r*(i<2?0.96:0.80),r,300+i*17);
  }
  trim.flush();
}

/* =========================== 4. 东立面（校门[8]可见的 5 层灰框架教室立面） =========================== */
function buildEastFacade(ctx, parent, M) {
  const xE = X1;
  const trim=details(ctx,parent,M,"east-detail");
  for (let f = 0; f <= 5; f++) {
    addPart(ctx, parent, `e-beam-${f}`, G.box(0.42, f === 5 ? 0.9 : 0.44, 38.0, {
      x: xE + 0.16, y: H_BASE + f * H_FLOOR, z: ZC, uvScale: 16, uvScaleV: 0.3,
    }), M.greyTile);
  }
  for (let i = 0; i < 9; i++) {
    const cz = Z0 + 5.5 + i * 4.5;
    addPart(ctx, parent, `e-col-${i}`, G.box(0.46, H_MAIN, 0.45, {
      x: xE + 0.18, y: H_MAIN / 2, z: cz,
    }), M.greyTile);
    if (i < 8) {
      for (let f = 0; f < 5; f++) {
        const wy = H_BASE + f * H_FLOOR + 2.05;
        for(const dz of [-1.68,-0.84,0,0.84,1.68]) trim.box("aluFrame",xE+0.094,wy,cz+2.25+dz,0.068,1.92,0.045);
        trim.box("aluFrame",xE+0.102,wy+0.4,cz+2.25,0.075,0.047,3.4);
        trim.box("greyTile",xE+0.145,wy-1.0,cz+2.25,0.46,0.125,3.53);
        addPart(ctx, parent, `e-win-${i}-${f}`, G.box(0.08, 1.9, 3.4, {
          x: xE + 0.03, y: wy, z: cz + 2.25,
        }), M.winBlue);
      }
    }
  }
  trim.flush();
  // 东面南角竖蓝玻璃带（校门[8]清晰可见）
  addPart(ctx, parent, "e-south-curt", G.box(0.14, 22.0, 1.4, {
    x: xE + 0.04, y: 11.6, z: Z1 - 1.8, uvScale: 0.5, uvScaleV: 5.5,
  }), M.curtainBlue);
}

/* =========================== 5. 北立面 + 西北角地下车库坡道 =========================== */
// 校门 P10 朝东，画面从左到右为下坡车道、4 米凹廊、4 米实墙。
// P06/P08 俯拍确认车道沿楼北侧向东，西北角开口不能放在北立面。
function buildNorthFacadeAndGarage(ctx,parent,M) {
  const {box,bar,put,flush}=details(ctx,parent,M,"north");
  const floor=0.212;
  // 六排横窗藏在两侧退台，中央楼梯带和两侧实墙前出。
  for(const side of [-1,1]){
    const x=XC+side*11.5;
    for(let i=0;i<6;i++){
      if(side<0 && i===0) continue;
      const y=2.88+i*3.86;
      box("darkGlass",x,y,Z0+1.39,2.54,0.78,0.12);
      for(const dx of [-0.54,0.49]) box("aluFrame",x+dx,y,Z0+1.30,0.04,0.79,0.06);
      box("darkFrame",x,y-0.39,Z0+1.33,2.58,0.045,0.15);
    }
    const gx=XC+side*9.58;
    box("darkGlass",gx,13.9,Z0+0.65,0.1,19.97,1.45);
    for(let i=3;i<20;i++) box("darkFrame",gx+side*0.05,0.41+i*1.20,Z0+0.65,0.075,0.037,1.44);
    for(const y of [8.07,11.93]) box("acWhite",gx+side*0.44,y,Z0+1.17,0.75,0.55,0.37);
    bar("pipeWhite",[gx+side*0.16,3.56,Z0+1.02],[gx+side*0.16,23.95,Z0+1.02],0.054);
  }
  box("curtainBlue",XC,12.29,Z0-0.016,3.1,24.36,0.1);
  for(let i=-2;i<=2;i++) box("darkFrame",XC+i*0.765,12.29,Z0-0.087,0.037,24.36,0.05);
  for(let i=0;i<24;i++) box("darkFrame",XC,0.4+i,Z0-0.09,3.09,0.035,0.042);

  const doorZ=Z0+2;
  box("beigeTile",111.32,3.30,doorZ,4.12,0.52,4.01);
  box("beigeTile",111.35,1.62,Z0+0.165,3.97,3.24,0.29);
  box("beigeTile",111.33,3.1,Z0+4.085,3.97,6.2,0.064);
  box("beigeTile",111.34,13.65,Z0+4.085,3.93,14.91,0.068);
  box("beigeTile",111.9,0.23,doorZ,2.86,0.46,3.98);
  box("garageDark",113.27,1.76,doorZ,0.08,2.62,1.64);
  box("darkFrame",113.22,1.74,doorZ,0.04,2.54,0.035);
  for(const d of [-1,1]) box("acWhite",113.2,2.12,doorZ+d*1.38,0.14,0.33,0.31);
  for(let i=0;i<3;i++) box("stepTile",109.54+i*0.37,0.10+i*0.065,doorZ,0.37,0.20+i*0.13,3.92);
  for(const y of [4.06,8.02,12.02,16.02,20.02]){
    box("garageDark",111.65,y,Z0+4.07,1.48,0.65,0.1);
    for(const dy of [-0.22,-0.1,0.02,0.14,0.26]) box("darkFrame",111.65,y+dy,Z0+3.99,1.50,0.042,0.09);
  }
  bar("pipeWhite",[109.16,0.1,-138.98],[109.16,23.81,-138.98],0.067);
  bar("steel",[108.65,0.12,-141.41],[108.65,1.05,-141.41],0.045);
  bar("steel",[108.65,1.05,-141.41],[109.35,1.05,-141.41],0.045);

  // 把坡道嵌到各层地面以下。模型没有地下室平面图，收于门洞内的阴影段。
  const start=106.95,end=121.9,back=127.55,mid=-149.625;
  const rise=2.48, run=end-start;
  const low=0.08-rise;
  put("concrete",G.box(Math.hypot(run,rise)+0.08,0.14,5.28,{
    x:(start+end)/2,y:0.01-rise/2,z:mid,rotZ:-Math.atan2(rise,run),uvScale:4,uvScaleV:1.6,
  }));
  box("garageDark",(end+back)/2,low-0.083,mid,back-end+0.05,0.162,5.25);
  box("garageDark",back-0.03,low/2,mid,0.21,3.1,5.25);
  for(const d of [-1,1]){
    const z=mid+d*2.627;
    box("concrete",(start+back)/2,-1.16,z,back-start+0.07,2.76,0.25);
    const cap=d<0 ? 0.53:0.41;
    box("stoneRail",(start+end)/2,cap-0.08,z,run,0.17,0.29);
    box("concrete",(start+end)/2,(cap+0.17)/2,z,run,cap-0.22,0.215);
  }
  box("concrete",(end+back)/2,0.035,mid,back-end,0.324,5.39);
  box("concrete",end+0.21,0.358,mid,0.46,0.74,5.37);
  box("signBlue",end-0.05,0.37,mid+0.33,0.078,0.50,2.97);
  for(let i=0;i<2;i++) for(let j=0;j<17;j++) {
    if(j===7) continue;
    box("acWhite",end-0.097,0.462-i*0.19,mid-0.99+j*0.16,0.014,0.086,0.08);
  }
  put("acWhite",G.cylinder(0.289,0.289,0.06,{x:end-0.088,y:0.37,z:mid-1.61,base:false,rotZ:Math.PI/2}));
  put("hydrantRed",G.torus(0.245,0.022,{x:end-0.13,y:0.37,z:mid-1.61,rotY:Math.PI/2}));
  box("garageDark",start-0.18,0.077,mid,0.29,0.033,5.44);
  for(let i=0;i<51;i++) box("steel",start-0.18,0.096,mid-2.5+i*0.10,0.28,0.013,0.034);

  // P14 及未标记的北墙近照。黄色垂直泊位、白色外缘和沿东山墙向南的窄道。
  box("asphalt",123.35,floor/2-0.012,-157.55,36.42,floor+0.024,10.6);
  box("asphalt",134.55,0.1,-149.56,14.00,0.224,5.38);
  box("concrete",138.88,0.033,-126.38,5.36,0.205,41.05);
  for(let i=0;i<11;i++) box("yellow",108.78+i*2.69,floor+0.008,-155.03,0.084,0.016,5.24);
  box("yellow",122.23,floor+0.007,-157.65,26.98,0.014,0.091);
  box("yellow",122.23,floor+0.008,-152.42,26.98,0.016,0.077);
  box("acWhite",136.04,floor+0.01,-155.17,0.095,0.018,5.77);
  box("acWhite",140.77,floor+0.01,-154.63,0.1,0.016,14.2);
  box("acWhite",140.77,0.146,-126.68,0.10,0.018,40.42);
  // 围墙到旧瓦房北侧收头，边界之外的民房由周界轮次处理。
  box("stoneRail",141.5,1.47,-134.4,0.28,2.94,56.72);
  box("darkFrame",141.5,2.95,-134.4,0.38,0.12,56.84);
  for(let i=0;i<15;i++) box("greyTile",141.38,1.42,-161.8+i*3.89,0.41,2.84,0.31);

  // 停放位置仅表现 P14 拍摄时的空间尺度，避免复刻车牌。
  for(const [slot,key,height] of [[2,"carWhite",1.38],[4,"greyCar",1.43],[6,"carWhite",1.46],[7,"greyCar",1.54],[8,"blackCar",1.69]]){
    const x=110.125+slot*2.69,z=-154.98, y=floor;
    const upper=height-0.91;
    box(key,x,y+0.57,z,1.81,0.58,4.37);
    box(key,x,y+0.876,z,1.76,0.056,4.16);
    box("garageDark",x,y+0.36,z,1.764,0.32,3.23);
    box(key,x,y+height-0.044,z-0.16,1.56,0.092,2.07);
    box("steel",x,y+0.74,z-2.193,0.76,0.023,0.041);
    box("darkFrame",x,y+0.52,z-2.192,0.48,0.15,0.032);
    box("garageDark",x,y+0.34,z-2.18,1.72,0.115,0.075);
    box("smoke",x,y+0.89+upper/2,z-0.16,1.59,upper,2.03);
    for(const d of [-1,1]){
      const dz=d===1 ? 0.68:0.39;
      put("smoke",G.box(1.58,0.08,Math.hypot(dz,upper),{x,y:y+0.873+upper/2,z:z-0.16+d*(1.0+dz/2),rotX:d*Math.atan2(upper,dz)}));
      box(key,x+d*0.956,y+1.013,z+0.95,0.21,0.126,0.21);
      box("steel",x+d*0.903,y+0.70,z+0.11,0.021,0.039,0.20);
      box(key,x+d*0.80,y+0.88+upper/2,z-0.29,0.055,upper,0.085);
      box("hydrantRed",x+d*0.62,y+0.695,z-2.185,0.46,0.136,0.051);
      box("acWhite",x+d*0.61,y+0.691,z+2.183,0.47,0.146,0.064);
      for(const dz of [-1.44,1.44]){
        put("rubber",G.cylinder(0.335,0.335,0.21,{x:x+d*0.84,y:y+0.335,z:z+dz,rotZ:Math.PI/2,base:false,radialSegments:16}));
        put("steel",G.cylinder(0.198,0.198,0.03,{x:x+d*0.95,y:y+0.335,z:z+dz,rotZ:Math.PI/2,base:false,radialSegments:12}));
      }
    }
  }
  // 东侧花带与西北墙根野草。长轴错开，留出雨水管检修位置。
  for (const [x,z,r,h,seed] of [[137.27,-144.42,0.77,1.38,481],[137.44,-142.62,0.68,1.14,482],
     [137.24,-139.05,0.54,0.74,483],[137.49,-133.44,0.74,0.82,484],[137.37,-128.96,0.56,0.91,485],
     [137.44,-124,0.69,0.76,486],[137.27,-117.16,0.69,0.63,487],[137.51,-112.62,0.55,0.76,488],
     [137.24,-107.93,0.58,0.69,489],[108.87,-139.84,0.29,0.42,490],[108.9,-141.1,0.23,0.33,491]]) {
    put(seed%2?"shrubMid":"shrubDark",organicBushGeo(r,{x,z,y:h*0.58,scaleY:h/(r*1.7),flatBottom:1,scaleZ:1.25,seed}));
  }
  for (let i=0;i<42;i++) {
    const z=-146+i*0.96;
    if (i%2===0) leaves(put,"leaf",137.28,0.41,z,0.42,0.45,0.71,523+i);
    put(i%3?"shrubDark":"shrubMid",organicBushGeo(0.39,{x:137.28,z,y:0.42,scaleZ:1.58,scaleY:1.0+0.21*Math.cos(i*3.23),seed:523+i}));
  }
  flush();
}

/* ==================== 6. 实训大楼东南角蓝白警务岗亭（实训大楼[19][21]） ==================== */
function buildPoliceKioskAndProps(ctx, parent, M) {
  const y0 = 0.06;
  // 老灰楼和花坛之间的树干在 x=136.03，岗亭需在树西、花坛东。
  const kx=133.43,kz=-91.58,kw=2.32,kd=1.86;
  const {box,flush}=details(ctx,parent,M,"booth");
  for(const dx of [-1.08,-0.42,0.31,1.08]) box("kioskWhite",kx+dx,1.54,kz+0.902,0.056,1.08,0.071);
  for(const y of [1.01,2.045]){
    box("kioskWhite",kx,y,kz+0.935,kw,0.067,0.098);
    box("kioskWhite",kx-kw/2,y,kz,0.075,0.069,kd);
  }
  for(const dz of [-0.37,0.19]) box("kioskWhite",kx-kw/2,1.54,kz+dz,0.07,1.07,0.041);
  box("kioskWhite",kx-kw/2,0.55,kz-0.34,0.042,0.91,1.11);
  for(const dx of [-1,1]) box("kioskBlue",kx+dx*1.07,0.54,kz+0.949,0.13,0.92,0.041);
  box("kioskRoof",kx,0.123,kz,kw+0.12,0.113,kd+0.08);
  box("kioskRoof",kx,2.26,kz+1.156,kw+0.38,0.34,0.035);
  for(const y of [2.22,2.31]) box("kioskWhite",kx,y,kz+1.178,kw+0.16,0.032,0.021);
  flush();
  addPart(ctx, parent, "kiosk-lower-blue", G.box(kw, 0.95, kd, { x: kx, y: y0 + 0.48, z: kz }), M.kioskBlue);
  addPart(ctx, parent, "kiosk-lower-trim", G.box(kw + 0.04, 0.95, 0.65, { x: kx, y: y0 + 0.48, z: kz + kd / 2 - 0.32 }), M.kioskWhite);
  addPart(ctx, parent, "kiosk-glass", G.box(kw - 0.14, 1.08, kd - 0.14, { x: kx, y: y0 + 1.48, z: kz }), M.darkGlass);
  for (const [i, [dx, dz]] of [[-1, -1], [-1, 1], [1, -1], [1, 1]].entries()) {
    addPart(ctx, parent, `kiosk-col-${i}`, G.box(0.14, 1.15, 0.14, {
      x: kx + dx * (kw / 2 - 0.07), y: y0 + 1.48, z: kz + dz * (kd / 2 - 0.07),
    }), M.kioskWhite);
  }
  // P17、P19 蓝白门楣和红灯，字迹无法读清。
  addPart(ctx, parent, "kiosk-fascia", G.box(kw + 0.45, 0.42, kd + 0.45, { x: kx, y: y0 + 2.22, z: kz }), M.kioskBlue);
  addPart(ctx, parent, "kiosk-roof", G.box(kw + 0.56, 0.16, kd + 0.56, { x: kx, y: y0 + 2.50, z: kz }), M.kioskRoof);
  addPart(ctx, parent, "kiosk-beacon", G.cylinder(0.08, 0.09, 0.18, { x: kx - 0.95, y: y0 + 2.58, z: kz + kd / 2 + 0.1 }), M.beaconRed);
}
