// 跑道北路、架空住宅、艺术楼及东北角公寓。实训北坡道与车位归 training-building。
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { G, material, addPart, group, flipUV } from "../lib/glb.mjs";
import { mergeGeos, buildBroadleafBatch, buildRoyalPalmBatch } from "../lib/flora.mjs";
import { makeVehicleMaterials, buildScooterBatch } from "../lib/vehicles.mjs";
import { frontage } from "../lib/north-facade.mjs";
import { existsSync, readFileSync } from "node:fs";
import opentype from "three/addons/libs/opentype.module.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NC = (n) => path.resolve(HERE, "../assets/north_campus", n);
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const LAK = (n) => path.resolve(HERE, "../assets/lake", n);

export const REGION = {
  id: "northeast-art-apartments",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: ["art", "apartments-tower", "teacher-east", "north-access"],
  siteReplaces: ["art","apartments-tower","teacher-east","north-access"],
  siteClips: ["planting","tree-pits","natural-root-beds","ground-audit-details","raised-walkways","raised-curbs"].flatMap(node=>[
    {node,box:[-9,104,-167,-128,-.2,25]},
    {node,box:[87,139,-199,-163,-.2,25]},
  ]),
  legacyEdits: [],
  legacyClips: [
    // 精准裁剪操场北路、艺术楼、东教工宿舍、教师公寓与实训大楼北侧旧地面、旧假树与杂物（不碰实训大楼与操场本体）
    { node: "terrain", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 1.5] },
    { node: "planting", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 32.0] },
    { node: "landscape-details", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 8.0] },
    { node: "ground-audit-details", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 6.0] },
    { node: "tree-pits", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 6.0] },
    { node: "natural-root-beds", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 6.0] },
    { node: "raised-curbs", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 6.0] },
    { node: "raised-walkways", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 6.0] },
    { node: "graded-planting-ground", box: [60.0, 146.0, -206.0, -146.0, -1.5, 6.0] },
    { node: "campus-edge-transition", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 2.0] },
    { node: "campus-edge-greenery", box: [-82.0, 146.0, -206.0, -126.5, -1.5, 28.0] },
  ],
};

function worldBox(w, h, d, tileU = 1, tileV = 1) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute("uv");
  const norm = geo.getAttribute("normal");
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const u = uv.getX(i), v = uv.getY(i);
    if (nx > 0.5) uv.setXY(i, (u * d) / tileU, (v * h) / tileV);
    else if (ny > 0.5) uv.setXY(i, (u * w) / tileU, (v * d) / tileV);
    else uv.setXY(i, (u * w) / tileU, (v * h) / tileV);
  }
  return flipUV(geo);
}

function makeSignBox(w, h, d) {
  return flipUV(new THREE.BoxGeometry(w, h, d), { v: true });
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

function flatPoly(pts, yBot, yTop, uvScale = 6) {
  const shape = new THREE.Shape();
  pts.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: yTop - yBot, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBot, 0);
  const pos = geo.getAttribute("position");
  const norm = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    if (Math.abs(norm.getY(i)) > 0.5) uv.setXY(i, px / uvScale, pz / uvScale);
    else uv.setXY(i, (px + pz) / uvScale, py / 2.0);
  }
  return flipUV(geo);
}

function stripAlong(pts, width, yBot, yTop, uvScale = 6) {
  const geos = [];
  const h = yTop - yBot, cy = (yBot + yTop) * 0.5;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.1) continue;
    const ang = Math.atan2(-(z2 - z1), x2 - x1);
    geos.push(tx(worldBox(len + width * 0.45, h, width, uvScale, uvScale), (x1 + x2) * 0.5, cy, (z1 + z2) * 0.5, 0, ang, 0));
  }
  return geos;
}

function gablePrism(spanW, riseH, lengthL, alongX = false) {
  const shape = new THREE.Shape();
  shape.moveTo(-spanW * 0.5, 0);
  shape.lineTo(spanW * 0.5, 0);
  shape.lineTo(0, riseH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: lengthL, bevelEnabled: false });
  geo.translate(0, 0, -lengthL * 0.5);
  if (alongX) geo.rotateY(Math.PI / 2);
  return flipUV(geo);
}

// 轮廓直接挤出，字间和钢架间保留可见天空。缺少本机字体时使用已有牌面。
function lettering(file,labels,height) {
  const pathName=path.join(process.env.WINDIR||"C:/Windows","Fonts",file);
  if(!existsSync(pathName))return null;
  const font=opentype.parse(Uint8Array.from(readFileSync(pathName)).buffer);
  return labels.map(label=>{
    const path=new THREE.ShapePath();
    for(const p of font.getPath(label,0,0,100).commands){
      if(p.type==="M")path.moveTo(p.x,-p.y);
      if(p.type==="L")path.lineTo(p.x,-p.y);
      if(p.type==="Q")path.quadraticCurveTo(p.x1,-p.y1,p.x,-p.y);
      if(p.type==="C")path.bezierCurveTo(p.x1,-p.y1,p.x2,-p.y2,p.x,-p.y);
      if(p.type==="Z")path.currentPath.closePath();
    }
    const geo=new THREE.ExtrudeGeometry(path.toShapes(),{depth:.087,bevelEnabled:false,curveSegments:3});
    geo.computeBoundingBox();
    const scale=height/100;
    return geo.center().scale(scale,scale,1);
  });
}

export function build(doc, ctx, root) {
  const GY = 0.08;

  const M = {
    concrete: material(ctx, "ne-concrete", {
      map: COR("concrete_slab.jpg"),
      normalMap: COR("concrete_slab_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"),
      color: "#e6e4de",
      roughness: 1.0,
    }),
    curbStone: material(ctx, "ne-curb", {
      map: COR("road_curb_stone.jpg"),
      normalMap: COR("road_curb_stone_normal.jpg"),
      normalScale: 0.68,
      color: "#dcdad2",
      roughness: 0.88,
    }),
    grass: material(ctx, "ne-grass", { map: LAK("woodland_grass.png"), color: "#c2d8a6", roughness: 0.94 }),
    // 艺术楼专属材质
    artMint: material(ctx, "ne-art-mint", { map: NC("art_mint_wall.jpg"), color: "#ffffff", roughness: 0.78 }),
    artTitleWall: material(ctx, "ne-art-title", { map: NC("art_title_wall.jpg"), color: "#ffffff", roughness: 0.75 }),
    artSlogan: material(ctx, "ne-art-slogan", { map: NC("art_rooftop_slogan.jpg"), color: "#ffffff", roughness: 0.65 }),
    artRedRoof: material(ctx, "ne-art-red-roof", { map: NC("art_red_roof.jpg"), color: "#ffffff", roughness: 0.68 }),
    artShedBlue: material(ctx, "ne-art-shed-blue", { color: "#4e7ea6", roughness: 0.62 }),
    // 东教工宿舍 (9F) & 教师公寓 (12F)
    teCream: material(ctx, "ne-te-cream", { map: NC("te_cream_tile.jpg"), color: "#ffffff", roughness: 0.80 }),
    teCoral: material(ctx, "ne-te-coral", { map: NC("te_coral_tile.jpg"), color: "#ffffff", roughness: 0.78 }),
    aptApricot: material(ctx, "ne-apt-apricot", { map: NC("apt_apricot_tile.jpg"), color: "#ffffff", roughness: 0.78 }),
    aptWhite: material(ctx, "ne-apt-white", { map: NC("apt_white_tile.jpg"), color: "#ffffff", roughness: 0.76 }),
    // 通用细部材质
    whiteTrim: material(ctx, "ne-white-trim", { color: "#ecece6", roughness: 0.76 }),
    greyRoof: material(ctx, "ne-grey-roof", { color: "#a6a8a2", roughness: 0.92 }),
    win: material(ctx, "ne-win", { map: NC("res_window_grille.jpg"), color: "#ffffff", roughness: 0.28, metalness: 0.16 }),
    darkRecess: material(ctx,"ne-recess",{color:"#373b3c",roughness:.88}),
    iron: material(ctx,"ne-iron",{color:"#535557",roughness:.74}),
    gold: material(ctx,"ne-gold",{color:"#ddb254",roughness:.38,metalness:.31}),
    glass: material(ctx,"ne-glass",{color:"#324b4a",roughness:.34,metalness:.14}),
    clay: material(ctx,"ne-clay",{color:"#a34738",roughness:.74}),
    blush: material(ctx,"ne-blush",{color:"#edc5bc",roughness:.74}),
    sky: material(ctx,"ne-sky",{color:"#aacada",roughness:.79}),
    warm: material(ctx,"ne-warm",{color:"#ead9b6",roughness:.78}),
    galvIron: material(ctx, "ne-galv", { color: "#b4bcc2", roughness: 0.42, metalness: 0.62 }),
    towerRed: material(ctx, "ne-tower-red", { color: "#c85248", roughness: 0.56 }),
    bark: material(ctx, "ne-bark", { color: "#766452", roughness: 0.92 }),
    leafBright: material(ctx, "ne-leaf-l", { color: "#78b656", roughness: 0.78 }),
    leafLush: material(ctx, "ne-leaf-m", { color: "#5c9c48", roughness: 0.82 }),
    leafDeep: material(ctx, "ne-leaf-d", { color: "#467a3c", roughness: 0.86 }),
  };

  // =========================================================================
  // 1. 东北片区整体绿地、操场北校道、艺术楼前广场、实训大楼北侧停车场
  // =========================================================================
  const gGrp = group(ctx, "northeast-ground", root);

  // 跑道护栏在 z=-127.95。保留训练楼模块已经切开的地库入口和现有泊位。
  const neGrassPoly=[[-85,-123.8],[84.63,-166.85],[96,-204],[142,-203],[142,-163],[104.8,-163],[104.8,-147],[94,-128],[-64,-128]];
  addPart(ctx,gGrp,"ne-lawn-base",flatPoly(neGrassPoly,-.22,.064,8),M.grass);
  // 跑道面高 0.125，广场沿外道下缘收口，东边一直铺到实训楼前。
  const bend=Array.from({length:25},(_,i)=>{
    const angle=-Math.asin(16/43.42)-(Math.PI/2-Math.asin(16/43.42))*i/24;
    return [48.5+43.42*Math.cos(angle),-84+43.42*Math.sin(angle)];
  });
  const access=[[-76,-115],[-61,-134.3],[-1,-137.45],[31,-149],[84,-162.8],[104.9,-163],
    [104.9,-147],[109.48,-147],[109.48,-100],...bend,[-41.5,-127.42],[-54,-125.8],[-65,-121.1]];
  addPart(ctx,gGrp,"ne-art-plaza",flatPoly(access,-.08,.106),M.concrete);
  addPart(ctx,gGrp,"ne-tower-court",flatPoly([[90,-163],[92,-183],[132,-184],[141.4,-178],[141.4,-162.86]],-.04,.112),M.concrete);
  const wallPath=[[-76,-115.7],[-65,-129.48],[-58,-134.4],[-39,-137.1],[-12,-137.18],[.45,-138.17]];
  const wall=stripAlong(wallPath,.27,0,2.46,4);
  for(const [x,z] of wallPath)wall.push(tx(worldBox(.42,2.61,.42),x,1.305,z));
  addPart(ctx,gGrp,"ne-track-wall",mergeGeos(wall),M.warm);
  addPart(ctx,gGrp,"ne-track-wall-cap",mergeGeos(stripAlong(wallPath,.39,2.46,2.55)),M.greyRoof);
  const edge=frontage(ctx,gGrp,"ne-lane");
  edge.box(M.sky,-16.5,1.12,-136.74,.85,2.03,.5);
  edge.rod(M.greyRoof,[-17.1,.1,-136.73],[-17.1,7.54,-136.73],.104);
  edge.box(M.iron,-17.1,6.91,-136.73,1.49,.07,.1);
  // 接实训楼横沟并为整段加篦条。
  edge.box(M.iron,86.35,.113,-136.5,16.4,.015,.38);
  for(let j=0;j<229;j++)edge.box(M.galvIron,78.21+j*.135,.125,-136.5,.047,.012,.36);
  edge.flush();

  // 496、503、507。底层架空，向上七层，顶两层浅色。西山墙贴近跑道。
  const teGrp=group(ctx,"teacher-east",root);
  const teX=13.6,teZ=-141.46,teRot=.305,teL=32.8,teD=11.4,base=3.45,flH=3.04;
  const top=base+7*flH,D=teD/2;
  const te=frontage(ctx,teGrp,"te",{x:teX,y:.106,z:teZ,rot:teRot});
  const teBox=te.box;
  for(const [y,h,mat] of [[base,5*flH,M.blush],[base+5*flH,2*flH,M.teCream]]){
    te.put(mat,tx(worldBox(teL,h,teD,4,4),0,y+h/2,0));
  }
  teBox(M.whiteTrim,0,top+.35,0,teL+.23,.7,teD+.18);
  teBox(M.greyRoof,0,top+.73,0,teL+.31,.12,teD+.22);
  for(const u of [-15.98,-12.6,-9.51,-6.15,-3.4,0,3.4,6.15,9.51,12.6,15.98]){
    for(const d of [-5.14,.42,5.13])teBox(M.whiteTrim,u,base/2,d,.54,base,.54);
    teBox(M.whiteTrim,u,base-.21,0,.47,.42,teD);
  }
  for(const side of [-1,1]){
    const x=side*7.86;
    teBox(M.teCoral,x,(top+2.36+base)/2,D+.24,3.45,top+2.36-base,.56);
    teBox(M.teCream,x,top+1,-1.38,3.42,2.23,8.6);
    teBox(M.whiteTrim,x,top+2.18,-1.38,3.66,.18,8.78);
    for(const off of [-.81,.81])for(const y of [top+.97,top+1.78])
      teBox(M.iron,x+off,y,D+.55,.39,.31,.078);
    for(let k=0;k<7;k++){
      const y=base+k*flH+1.49;
      teBox(k>4?M.teCream:M.blush,x,y,D+.54,2.77,flH,.073);
      teBox(M.darkRecess,x+.34,y,D+.591,1.04,1.88,.045);
      teBox(M.galvIron,x-.67,y,D+.591,.96,1.88,.045);
    }
    teBox(M.whiteTrim,x,base-.19,D+.4,3.85,.36,1.71);
    for(const dx of [-1.32,1.32])teBox(M.warm,x+dx,base/2,1.18,.19,base,7.1);
    for(let k=0;k<12;k++)teBox(M.greyRoof,x,(k+1)*.087,4.66-k*.306,2.43,(k+1)*.174,.308);
    teBox(M.whiteTrim,side*16.4,(base+top)/2,1.34,.18,top-base,8.72);
    teBox(M.whiteTrim,side*16.4,base/2,1.34,.24,base,.56);
    for(let k=0;k<7;k++){
      teBox(M.blush,side*16.59,base+k*flH+.48,-4.14,.25,.92,3.14);
      teBox(M.whiteTrim,side*16.55,base+k*flH+flH,-4.14,.47,.13,3.14);
    }
  }
  for(let k=0;k<7;k++){
    const v=base+k*flH;
    for(const x of [-11.27,-4.86,4.86,11.27])
      teBox(k===2&&x>0?M.darkRecess:M.win,x,v+1.63,D+.05,2.13,1.84,.105);
    for(const x of [-13.91,-2.28,2.28,13.91]){
      const side=Math.sign(x)*(Math.abs(x)>7?1:-1);
      teBox(M.win,x+side*.84,v+1.79,D+.068,2.26,2.28,.13);
      teBox(M.iron,x+side*.84,v+.47,D+.12,2.26,.76,.145);
      teBox(M.teCoral,x,v+.11,D+.47,4.13,.22,1.05);
      teBox(M.teCoral,x+side*.84,v+2.93,D+.52,2.47,.16,1.14);
      te.screen(M.galvIron,x+side*.84,v+1.59,D+.94,2.31,2.63,.164,3);
      for(let j=0;j<7;j++)teBox(M.iron,x,v+.24+j*.10,D+1,4.08,.058,.058);
      if(k===0||k===4&&x>0)te.condenser(M.whiteTrim,M.iron,x-side*1.29,v+.56,D+.05);
    }
    for(let b=0;b<10;b++)teBox(M.win,-14.7+b*3.25,v+1.67,-D-.04,1.86,1.52,.09);
  }
  te.flush();
  const vm=makeVehicleMaterials(ctx,"ne-bike");
  const atTE=(u,d)=>({x:teX+u*Math.cos(teRot)+d*Math.sin(teRot),z:teZ-u*Math.sin(teRot)+d*Math.cos(teRot)});
  buildScooterBatch(ctx,teGrp,"te-parked",[-14.44,-13.39,-4.34,-1.83,-.95,1.56,4.47,10.65,11.53,14.92].map((u,i)=>({
    ...atTE(u,2.76+.56*Math.sin(i*3.3)),y:.106,rotY:teRot+.24*Math.sin(i),color:["grey","red","blue","white"][i%4]
  })),vm);

  // 艺术楼各段共享一条基线。677、678 的背面内廊与 686 的十四列窄窗逐跨对应。
  const artGrp=group(ctx,"art-building-complex",root);
  const artRot=.207, origin={x:31.55,y:.106,z:-141.28,rot:artRot};
  const art=frontage(ctx,artGrp,"art",origin);
  const {box,put,screen,rod}=art;
  const tile=(u,v,d,w,h,t,mat=M.artMint)=>put(mat,tx(worldBox(w,h,t,3.7,3.7),u,v,d));
  const H=16.32, len=35.84, storey=H/5;
  tile(len/2,H/2,-3.2,len,H,6.4);
  const darkWindow=(u,v,d,w,h,n,barred)=>{
    box(M.darkRecess,u,v,d,w,h,.084);
    const step=w/n;
    for(let i=0;i<n;i++){
      box(M.glass,u-w/2+step*(i+.5),v-.18,d+.047,step-.058,h-.49,.038);
      if(i>0)box(M.iron,u-w/2+step*i,v,d+.07,.047,h,.048);
    }
    box(M.iron,u,v+h/2-.398,d+.074,w,.058,.05);
    if(barred)screen(M.iron,u,v,d+.13,w,h,.155,3);
  };
  for(let k=0;k<5;k++){
    const v=k*storey;
    box(M.whiteTrim,len/2,v+storey-.096,.21,len+.22,.14,.56);
    box(M.iron,len/2,v+storey-.022,.49,len+.24,.044,.048);
    // 北廊从主墙后退至女儿墙，西头折向机房。
    tile(len/2,v+.09,-7.48,len,.18,2.23);
    tile(len/2,v+.63,-8.55,len,1.09,.145);
    box(M.whiteTrim,len/2,v+1.21,-8.55,len,.067,.19);
    for(let j=0;j<14;j++){
      const u=(j+.5)*len/14;
      darkWindow(u,v+1.96,.043,1.03,1.64,2,false);
      screen(M.galvIron,u,v+1.96,.134,1.02,1.62,.217,3);
      box(M.greyRoof,u,v+1.11,.09,1.16,.075,.23);
      box(j%2===0?M.iron:M.glass,u,v+1.46,-6.46,1.14,2.46,.14);
      if(j%2===0)tile(u-1.16,v+1.65,-8.45,.21,3.28,.22);
    }
    tile(2.67,v+storey/2,-10.24,5.32,storey,3.42);
    box(M.win,2.67,v+1.72,-11.99,2.12,1.42,.083);
  }
  for(const u of [.21,17.83,35.49])rod(M.greyRoof,[u,.16,.59],[u,H,.59],.064);
  for(const u of [17.63,34.97])box(M.whiteTrim,u,2.72,.35,.44,.1,.35);
  box(M.iron,len/2,H+.075,-4.24,len+.42,.168,8.95);
  box(M.greyRoof,len/2,H+.165,-4.4,len-.07,.045,8.43);
  box(M.iron,2.68,H+.084,-10.34,5.58,.23,3.64);
  for(const d of [0,-8.62])tile(len/2,H+.33,d,len,.49,.18);

  // 红字穿空，保留每个字的两根支脚和后撑。摄自跑道的 676、686 可辨第一组为「做 21」。
  const slogan=lettering("simhei.ttf",["做","21","世","纪","新","一","代","教","师"],2.2);
  if(slogan){
    for(const [i,glyph] of slogan.entries()){
      const u=3.04+i*3.69;
      put(M.towerRed,glyph.translate(u,H+2.84,.06));
      for(const dx of [-.42,.42]){
        rod(M.iron,[u+dx,H+.24,-.12],[u+dx,H+3.51,-.12],.033);
        rod(M.iron,[u+dx,H+.21,-1.63],[u+dx,H+2.64,-.12],.032);
      }
    }
    box(M.iron,17.8,H+1.88,-.12,31.36,.049,.064);
  }else put(M.artSlogan,tx(makeSignBox(31,2.68,.08),17.8,H+2.22,0));
  // 通信塔在西端回廊屋面。斜向杆件共用同一组端点。
  const corner=(j,k)=>{
    const a=Math.PI/4+k*Math.PI/2,r=1.76-j*.227;
    return [2.91+Math.cos(a)*r,H+.19+2.13*j,-8.89+Math.sin(a)*r];
  };
  for(let j=0;j<6;j++)for(let k=0;k<4;k++){
    const p=corner(j,k),q=corner(j+1,k),t=corner(j+1,k+1);
    rod(M.iron,p,q,.069);
    rod(M.galvIron,q,t,.047);
    rod(M.iron,p,t,.034);
    rod(M.iron,corner(j,k+1),q,.034);
  }
  for(const j of [4,6]){
    const v=corner(j,0)[1];
    box(M.iron,2.91,v,-8.89,2.46,.126,2.46);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const x=2.91+Math.cos(a),z=-8.89+Math.sin(a);
      rod(M.galvIron,[x,v,z],[x,v+2.49,z],.054);
      box(M.whiteTrim,x,v+1.34,z,.32,1.82,.23,a);
    }
  }
  rod(M.iron,[2.91,H+12.88,-8.89],[2.91,H+16.9,-8.89],.06);

  // 683、685、687。楼梯井四组绿玻璃，门上三列三排大窗。门凹入雨篷下方。
  const liftX=len+2.69, coreX=len+10.52,front=1.51,coreH=18.48;
  tile(liftX,coreH/2,-3.64,5.38,coreH,11.52);
  tile(coreX,(coreH+4.5)/2,-3.95,10.28,coreH-4.5,10.92);
  tile(coreX,2.25,-4.91,10.28,4.5,9);
  for(let k=0;k<4;k++){
    const v=2.7+k*4.25,h=k===3?3.64:2.77;
    box(M.glass,liftX,v,2.159,3.68,h,.101);
    for(let j=1;j<4;j++)box(M.galvIron,liftX-1.84+j*.92,v,2.23,.069,h,.07);
    for(let j=1;j<(k===3?4:3);j++)box(M.galvIron,liftX,v-h*.5+j*h/(k===3?4:3),2.23,3.68,.063,.07);
    if(k)for(const u of [42.92,46.31,49.76])darkWindow(u,2.58+k*4.25,front+.047,2.15,2.76,3,k===1);
  }
  const doors=44.89;
  const steps=[];
  for(let k=0;k<4;k++)steps.push(tx(worldBox(10.33,.115,3.81-k*.305),coreX,.0575+.115*k,1.49-k*.1525));
  addPart(ctx,artGrp,"art-entry-steps",tx(mergeGeos(steps),origin.x,origin.y,origin.z,0,artRot),M.greyRoof);
  box(M.greyRoof,coreX,4.49,1.66,10.49,.41,4.34);
  box(M.whiteTrim,coreX,4.29,1.69,10.16,.056,4.1);
  box(M.darkRecess,doors,2.37,-.36,7.08,3.83,.105);
  for(const u of [41.46,44.89,48.33])tile(u,2.38,.33,.27,3.84,1.47);
  for(const u of [43.19,46.59]){
    screen(M.galvIron,u,2.36,.51,3.14,3.76,.127,5);
    box(M.whiteTrim,u,2.33,.54,3.19,.092,.05);
    box(M.galvIron,u,2.36,.54,.085,3.76,.062);
  }
  box(M.artShedBlue,49.04,3.18,-.33,.68,.46,.13);
  box(M.artShedBlue,50.17,2.46,-.31,1.42,2.44,.17);
  darkWindow(50.17,2.46,-.19,1.19,2.18,2,true);
  box(M.iron,coreX,coreH+.04,-3.91,10.64,.14,11.33);
  box(M.iron,liftX,coreH+.04,-3.63,5.51,.14,11.87);
  for(const d of [1.47,-9.32])tile(coreX,coreH+.24,d,10.4,.45,.18);

  // 低东翼与后侧红瓦房。天蓝加层、金字山墙和白色排水管分开建。
  function roof(u,d,w,depth,v,rise){
    const span=w*.5+.23;
    put(M.sky,tx(gablePrism(w,rise,depth),u,v,d));
    for(const side of [-1,1])
      put(M.artRedRoof,tx(worldBox(Math.hypot(span,rise),.16,depth+.47,2.4,3),u+side*span/2,v+rise/2+.085,d,0,0,-side*Math.atan2(rise,span)));
    box(M.clay,u,v+rise+.16,d,.19,.18,depth+.55);
  }
  const eastX=56.02,eastZ=6.41;
  tile(eastX,5.15,-1.23,8.72,10.3,15.28);
  tile(eastX,11.72,-1.23,8.72,2.84,15.28,M.sky);
  roof(eastX,-1.23,8.72,15.28,13.14,.77);
  const title=lettering("simkai.ttf",["艺","术","楼"],1.65);
  if(title)title.forEach((g,i)=>put(M.gold,g.translate(eastX-1.73,8.46-i*1.82,eastZ+.075)));
  else put(M.artTitleWall,tx(makeSignBox(4.8,9.6,.09),eastX-1.64,6.55,eastZ+.06));
  for(const d of [-6.85,-3.18,.54,4.08]){
    for(const [k,v] of [1.98,5.77,9.03,11.83].entries()){
      box(M.darkRecess,60.43,v,d,.11,k===3?1.76:2.27,2.29);
      box(M.iron,60.51,v+.48,d,.074,.071,2.32);
      for(let t=-6;t<=6;t+=k===3?3:1)box(M.iron,60.53,v,d+t*.173,.04,k===3?1.76:2.27,.03);
    }
  }
  for(const v of [2.16,6.44,9.2,11.89])for(const d of [2.89,5.12])
    box(M.win,51.615,v,d,.112,v>11?1.66:2.17,1.72);
  for(const v of [3.89,7.41,10.31])box(M.greyRoof,60.64,v,-1.23,.68,.134,15.44);
  for(const d of [-8.68,6.18])rod(M.greyRoof,[60.64,.1,d],[60.64,13.17,d],.066);
  box(M.clay,eastX,.205,eastZ+.12,8.88,.34,.25);
  tile(49.14,5.15,-12.19,19.46,10.3,6.54);
  tile(49.14,11.67,-12.19,19.46,2.74,6.54,M.sky);
  roof(49.14,-12.19,19.46,6.54,13.04,1.21);
  for(let k=0;k<4;k++)for(let j=0;j<5;j++)
    box(M.win,41.25+j*3.87,[1.98,5.77,9,11.74][k],-15.504,2.28,k===3?1.77:2.14,.108);
  tile(35.04,6.31,-11.82,7.78,12.62,6.62);
  roof(35.04,-11.82,7.78,6.62,12.62,1.03);
  for(let j=0;j<3;j++)box(M.win,32.55+j*2.53,11.12,-15.18,1.96,1.92,.086);
  // 679 小蓝房、配电柜与屋檐下深色横窗
  box(M.artShedBlue,63.44,1.34,.56,4.53,2.68,3.14);
  box(M.iron,63.44,2.74,.56,4.94,.16,3.57);
  box(M.darkRecess,63.12,1.57,2.19,1.86,.83,.14);
  for(let j=-3;j<=3;j++)box(M.galvIron,63.12+j*.22,1.57,2.28,.028,.85,.027);
  box(M.whiteTrim,65.76,1.12,.64,.09,2.19,1.05);
  box(M.whiteTrim,61.13,1.06,3.27,1.13,2.12,1.21);
  box(M.sky,61.13,2.17,3.27,1.29,.12,1.29);
  art.flush();

  // 门前白车与东山墙黑车（679、681、683）。沿建筑方向停车，门口和排水沟留空。
  function parkedCar(u,d,angle,paint){
    const x=origin.x+u*Math.cos(artRot)+d*Math.sin(artRot);
    const z=origin.z-u*Math.sin(artRot)+d*Math.cos(artRot);
    const car=frontage(ctx,artGrp,"art-vehicle-"+u,{x,y:.106,z,rot:artRot+angle});
    function body(points,depth,mat){
      const shape=new THREE.Shape(points.map(([a,b])=>new THREE.Vector2(a,b)));
      car.put(mat,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.05,bevelThickness:.053,bevelSegments:2}).translate(0,0,-depth/2));
    }
    body([[-2.18,.33],[-2.18,.59],[-2.05,.74],[-1.35,.82],[1.88,.83],[2.14,.66],[2.15,.38],[1.91,.27],[-1.84,.27]],1.62,paint);
    body([[-1.25,.86],[-.54,1.36],[.53,1.4],[.98,1.28],[1.48,.86]],1.44,M.glass);
    car.box(paint,.14,1.435,0,1.48,.086,1.55);
    for(const side of [-1,1]){
      car.box(M.iron,.25,1.134,side*.779,.07,.56,.04);
      car.box(paint,-1.02,.91,side*.914,.23,.126,.23);
      car.box(M.whiteTrim,-2.16,.626,side*.59,.121,.154,.42);
      car.box(M.towerRed,2.141,.64,side*.6,.14,.194,.39);
      for(const a of [-1.39,1.39]){
        car.put(M.darkRecess,tx(new THREE.CylinderGeometry(.327,.327,.23,18),a,.329,side*.798,Math.PI/2));
        car.put(M.galvIron,tx(new THREE.CylinderGeometry(.208,.208,.05,14),a,.329,side*.921,Math.PI/2));
      }
    }
    car.flush();
  }
  parkedCar(48.91,5.08,-.037,M.whiteTrim);
  parkedCar(54.57,8.29,Math.PI-.04,M.darkRecess);

  // =========================================================================
  // 4. 东北角 12 层教师公寓现代高层 (apartments-tower，实拍 #17 & #26！)
  //    精准还原 L/T 形双塔体量 + 暖杏橙色外墙 + 洁白外框线条 + 屋顶白色现代造型廊架！
  // =========================================================================
  const aptGrp = group(ctx, "teacher-apartments-12f", root);
  // 493、494、506。南伸翼与后排等高，底部深色架空，上三层转白。
  const aptRot=.05;
  for(const [idx,blk] of [
    {x:111.48,z:-190.37,w:39.2,d:14.27},
    {x:108.23,z:-176.24,w:21.67,d:14.52}
  ].entries()){
    const f=frontage(ctx,aptGrp,"apt-"+idx,{x:blk.x,y:.112,z:blk.z,rot:aptRot});
    const L=blk.w/2,D=blk.d/2,fl=3.06,base=3.18,top=base+11*fl;
    const blocks=idx===0?[-9.86,9.86]:[0];
    f.box(M.darkRecess,0,base/2,0,blk.w-2.24,base,blk.d-2.58);
    for(const side of [-1,1])for(let k=0;k<=6;k++){
      f.box(M.iron,-L+.34+(blk.w-.68)*k/6,base/2,side*(D-.38),.58,base,.58);
    }
    for(const [y,h,mat] of [[base,8*fl,M.aptApricot],[base+8*fl,3*fl,M.aptWhite]])
      f.put(mat,tx(worldBox(blk.w,h,blk.d,4,4),0,y+h/2,0));
    f.box(M.greyRoof,0,top+.128,0,blk.w+.35,.26,blk.d+.44);
    for(const side of [-1,1]){
      for(const d of [-D+.22,D-.22]){
        f.box(M.aptWhite,side*(L-.23),top+1.39,d,.47,2.41,.41);
        f.box(M.whiteTrim,0,top+2.64,d,blk.w+.54,.34,.58);
      }
      f.box(M.whiteTrim,side*L,top+2.64,0,.41,.34,blk.d+.37);
      for(let k=-2;k<=2;k++)f.box(M.aptWhite,side*L,top+1.45,k*2.38,.29,2.42,.27);
      for(const d of [-3.93,2.57]){
        f.box(M.aptWhite,side*(L+.065),top/2+1.56,d-2,.29,top-2.66,.32);
        for(let k=0;k<11;k++){
          const y=base+k*fl;
          f.box(M.win,side*(L+.17),y+1.66,d,.38,2.09,3.71);
          f.box(M.clay,side*(L+.20),y+.34,d,.54,.26,3.86);
          f.box(M.whiteTrim,side*(L+.31),y+.54,d,.59,.14,3.89);
          for(let j=-2;j<=2;j++)f.box(M.whiteTrim,side*(L+.399),y+1.66,d+j*.61,.054,2.09,.051);
        }
      }
    }
    for(const u of blocks){
      // 通高白色凸窗框和顶层弧形收头。
      for(const side of [-1,1]){
        f.box(M.whiteTrim,u+side*2.34,top/2+1.49,D+.83,.43,top+2.88,1.86);
        f.box(M.aptWhite,u+side*2.36,top+2.96,D+.8,.61,.41,2.04);
      }
      f.box(M.whiteTrim,u,top+2.33,D+.79,5.08,1.51,1.88);
      for(let j=0;j<12;j++){
        const dx=(j-5.5)*.353;
        f.put(M.aptWhite,tx(worldBox(.39,.34,1.76),u+dx,top+1.61-.108*dx*dx,D+.91,0,0,-.21*dx));
      }
      for(let k=0;k<11;k++){
        const y=base+k*fl;
        f.box(M.darkRecess,u,y+1.46,D+.11,4.36,2.93,.27);
        f.box(M.win,u,y+1.57,D+.32,3.71,2.19,.18);
        f.box(M.whiteTrim,u,y+.12,D+.89,4.62,.26,1.83);
        f.screen(M.galvIron,u,y+1.59,D+1.71,4.31,2.86,.249,3);
        for(const side of [-1,1]){
          const sx=u+side*7.54;
          f.box(M.aptWhite,sx,y+1.53,D+.26,3.95,3.06,.74);
          f.box(M.clay,sx,y+.46,D+.76,4.04,.24,.45);
          f.box(M.whiteTrim,sx,y+.68,D+.71,4.12,.14,.74);
          f.box(M.win,sx,y+1.85,D+.72,3.68,2.14,.23);
          f.screen(M.galvIron,sx,y+1.84,D+.92,3.68,2.06,.28,2);
          f.box(M.win,sx,y+1.58,-D-.06,2.58,1.68,.12);
          f.box(M.win,u+side*2.5,y+1.62,-D-.06,1.65,1.56,.12);
          if((k+side+idx)%4!==0)f.condenser(M.whiteTrim,M.iron,u+side*4.99,y+.81,D+.06);
          if(k%3!==1)f.box(M.glass,u+side*3.24,y+2.04,D+.04,.58,.53,.1);
        }
      }
      f.box(M.whiteTrim,u,top+.12,D+.79,4.65,.32,1.76);
      f.screen(M.galvIron,u,top+.91,D+1.54,4.27,1.29,.22,2);
      f.box(M.greyRoof,u,base-.05,D+.97,6.6,.23,3.89);
      for(const side of [-1,1])f.box(M.iron,u+side*2.86,base/2,D+2.46,.26,base,.25);
    }
    f.flush();
  }

  // =========================================================================
  // 5. 东北片区行道大树与林荫绿化（实拍 #15, #16, #24, #28, #29！）
  // =========================================================================
  const vegGrp = group(ctx, "northeast-vegetation", root);
  const floraM = {
    treeBarkDark: M.bark,
    canopyLight: M.leafBright,
    canopyMid: M.leafLush,
    canopyDark: M.leafDeep,
  };
  // 948 和 1033 至 1037 可见柱廊前四株，以及墙边留出的空段。
  // 跑道弯道和最西侧树列已经由 sports-complex 生成。
  const trees=[
    [9.71,-130.52,14.15,3.71,-.43,.28],
    [17.68,-130.63,10.66,2.77,.36,.18],
    [24.49,-130.39,14.67,4.13,-.48,-.33],
    [31.65,-130.79,12.45,3.14,.64,-.47],
    [-32.54,-135.47,9.57,2.69,.38,.51],
    [94.12,-143.41,12.39,4.22,.74,-.99],
    [96.32,-152.42,11.48,3.78,.46,.65],
    [93.33,-160.72,10.12,3.38,-.56,.39],
    [84.73,-177.18,8.3,2.66,-.41,-.66],
    [87.15,-188.75,10.34,3.44,-.85,.47],
    [128.21,-169.75,10.15,3.53,.52,.88],
    [136.21,-177.14,11.76,4.13,-.59,-.58],
    [137.53,-190.25,10.26,3.94,.76,-.33]
  ].map(([x,z,h,crownR,leanX,leanZ],i)=>({x,z,h,crownR,leanX,leanZ,baseY:i<8?.106:.07,seed:1050+i*19}));
  buildBroadleafBatch(ctx,vegGrp,"ne-broadleaf",trees,floraM);
  const beds=[],rings=[];
  for(const [i,{x,z}] of trees.entries()){
    if(i>7)break;
    const r=[.91,.76,.97,.89,.68,.87,.82,.77][i];
    beds.push(G.cylinder(r,r,.072,{x,z,y:.056,radialSegments:20}));
    rings.push(tx(new THREE.TorusGeometry(r,.047,5,24),x,.131,z,Math.PI/2));
  }
  addPart(ctx,vegGrp,"ne-tree-beds",mergeGeos(beds),M.grass);
  addPart(ctx,vegGrp,"ne-pit-rims",mergeGeos(rings),M.curbStone);
  // 677、682 北侧墙外的几株棕榈分布于瓦房背后。
  const palms=[[69.87,-166.58,14.6,-.46],[74.12,-167.79,16.2,.31],[78.65,-168.53,15.18,.78],[82.19,-169.49,13.44,-.58]]
    .map(([x,z,h,leanX],i)=>({x,z,h,leanX,leanZ:-.27+i*.14,r:.235+i*.014,baseY:.068,seed:1231+i*7}));
  buildRoyalPalmBatch(ctx,vegGrp,"art-palms",palms,{palmBark:M.bark,palmCrownshaft:M.leafDeep,
    palmLeafLight:M.leafBright,palmLeafMid:M.leafLush,palmLeafDark:M.leafDeep});

  return { art: 1, teacherEast: 1, apartmentsTower: 1, trees: trees.length };
}
