// 北校道沿线七栋教工住宅。机位编号采用标注对照表从零开始的数据行。
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { material, addPart, group, flipUV } from "../lib/glb.mjs";
import { mergeGeos, buildBroadleafBatch, buildShrubBatch } from "../lib/flora.mjs";
import { frontage } from "../lib/north-facade.mjs";
import { makeVehicleMaterials, buildScooterBatch, buildBicycleBatch } from "../lib/vehicles.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NC = (n) => path.resolve(HERE, "../assets/north_campus", n);
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const LAK = (n) => path.resolve(HERE, "../assets/lake", n);

export const REGION = {
  id: "north-teacher-dorms",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  siteReplaces: [
    "teacher-1", "teacher-2", "teacher-3", "teacher-4",
    "teacher-5", "teacher-6", "teacher-7", "north",
  ],
  removeNodes: ["teacher-1","teacher-2","teacher-3","teacher-4","teacher-5","teacher-6","teacher-7","north"],
  // 沿斜路分段清理旧行道树，不切图书馆北院、湖岸或操场。
  siteClips: Array.from({length:18},(_,i)=>{
    const x=-264+i*10, road=-32.2-(x+262)*.36;
    return {node:"planting",box:[x-5,x+5,road-11,road+6,-.1,19]};
  }),
  legacyEdits: [],
  legacyClips: [
    // 裁剪北侧教工宿舍 1~7 号楼下方及斜向北路一带的旧地面、旧假树与碎块
    { node: "terrain", box: [-271.0, -78.0, -120.0, -34.0, -1.5, 1.5] },
    { node: "planting", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 30.0] },
    { node: "landscape-details", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 8.0] },
    { node: "ground-audit-details", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 6.0] },
    { node: "tree-pits", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 6.0] },
    { node: "natural-root-beds", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 6.0] },
    { node: "raised-curbs", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 6.0] },
    { node: "raised-walkways", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 6.0] },
    { node: "campus-edge-transition", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 2.0] },
    { node: "campus-edge-greenery", box: [-271.0, -82.0, -120.0, -34.0, -1.5, 28.0] },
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

export function build(doc, ctx, root) {
  const GY = 0.08;

  const M = {
    concrete: material(ctx, "ntd-concrete", {
      map: COR("concrete_slab.jpg"),
      normalMap: COR("concrete_slab_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"),
      color: "#e6e4de",
      roughness: 1.0,
    }),
    curbStone: material(ctx, "ntd-curb", {
      map: COR("road_curb_stone.jpg"),
      normalMap: COR("road_curb_stone_normal.jpg"),
      normalScale: 0.68,
      color: "#dcdad2",
      roughness: 0.88,
    }),
    grass: material(ctx, "ntd-grass", { map: LAK("woodland_grass.png"), color: "#c2d8a6", roughness: 0.94 }),
    wallCream: material(ctx, "ntd-wall-cream", { map: NC("dorm_tile_cream.jpg"), color: "#ffffff", roughness: 0.82 }),
    wallGrey: material(ctx, "ntd-wall-grey", { map: NC("dorm_grey_wall.jpg"), color: "#ffffff", roughness: 0.85 }),
    coralStripe: material(ctx, "ntd-coral-stripe", { color: "#c47466", roughness: 0.78 }),
    whiteTrim: material(ctx, "ntd-white-trim", { color: "#eaeae2", roughness: 0.78 }),
    roofGrey: material(ctx, "ntd-roof-grey", { color: "#a4a6a0", roughness: 0.92 }),
    balconyDark: material(ctx, "ntd-balcony-in", { color: "#696358", roughness: 0.88 }),
    bronze: material(ctx,"ntd-ochre-rail",{color:"#ad8659",roughness:.68}),
    shadow: material(ctx,"ntd-deep-recess",{color:"#333738",roughness:.76}),
    ac: material(ctx,"ntd-ac",{color:"#d8d6c9",roughness:.63}),
    paint: material(ctx,"ntd-fire-marking",{color:"#ceae65",roughness:.85}),
    canvas: material(ctx,"ntd-cycle-shelter",{color:"#d5c9b6",roughness:.89,doubleSided:true}),
    win: material(ctx, "ntd-win", { map: NC("res_window_grille.jpg"), color: "#ffffff", roughness: 0.30, metalness: 0.15 }),
    doorBlue: material(ctx, "ntd-door-blue", { color: "#4e7b9a", roughness: 0.58 }),
    railMetal: material(ctx, "ntd-rail-metal", { color: "#aeb6bc", roughness: 0.45, metalness: 0.55 }),
    stainless: material(ctx, "ntd-stainless", { color: "#d0d6da", roughness: 0.28, metalness: 0.70 }),
    bark: material(ctx, "ntd-bark", { color: "#766452", roughness: 0.92 }),
    leafBright: material(ctx, "ntd-leaf-l", { color: "#78b656", roughness: 0.78 }),
    leafLush: material(ctx, "ntd-leaf-m", { color: "#5c9c48", roughness: 0.82 }),
    leafDeep: material(ctx, "ntd-leaf-d", { color: "#467a3c", roughness: 0.86 }),
  };

  // =========================================================================
  // 1. 北侧斜向大基地地坪 + 斜向北校道（PBR 混凝土路面 + 路缘石）+ 操场西北衔接草坪
  // =========================================================================
  const groundGrp = group(ctx, "north-dorms-ground", root);

  // 教工宿舍 1~7 号楼及斜向北路下方整块平整水泥底坪（严丝合缝北靠校界、南接湖西/图书馆/小树林！）
  const dormApronPoly = [
    [-271.5, -52.0], [-244.0, -61.5], [-200.0, -76.5], [-136.0, -100.0],
    [-86.0, -118.0], [-80.0, -96.0], [-128.5, -79.0], [-192.5, -55.5], [-265.0, -30.5],
  ];
  addPart(ctx, groundGrp, "ntd-concrete-apron", flatPoly(dormApronPoly, -0.22, GY, 6.0), M.concrete);

  // 北侧教工宿舍主校道（衔接湖西路、图书馆北路、小树林北侧、操场西北通道！）
  const northRoadPts = [
    [-262.0, -32.2], [-192.2, -57.9], [-129.3, -81.8], [-82.0, -96.9],
  ];
  addPart(ctx, groundGrp, "ntd-north-road", mergeGeos(stripAlong(northRoadPts, 5.2, GY - 0.02, GY + 0.03, 6.0)), M.concrete);

  // 教工宿舍 6/7 号楼南侧与小树林/操场西端之间的绿地补缝带
  const northGreenGap = [
    [-128.5, -79.5], [-89.0, -93.0], [-90.0, -89.0], [-128.5, -75.5],
  ];
  addPart(ctx, groundGrp, "ntd-east-green-buffer", flatPoly(northGreenGap, -0.22, GY - 0.01, 8.0), M.grass);

  // =========================================================================
  // 2. 7 栋北侧教工宿舍 1:1 精细合批重建（精准贴合每栋原始 CAD 位置与斜向转角！）
  // =========================================================================
  const dormsGrp = group(ctx, "north-teacher-dorm-buildings", root);

  // 从 CAD 轮廓精准求出的 7 栋参数：cx, cz, len(沿楼长), dep(进深), rotY, floors, style
  const specs = [
    { id: "teacher-1", cx: -255.72, cz: -46.57, len: 24.0, dep: 10.8, rot: 0.302, floors: 7, style: "grey" },
    { id: "teacher-2", cx: -231.85, cz: -54.11, len: 22.1, dep: 11.1, rot: 0.302, floors: 7, style: "cream" },
    { id: "teacher-3", cx: -209.29, cz: -61.53, len: 19.9, dep: 10.1, rot: 0.319, floors: 7, style: "cream" },
    { id: "teacher-4", cx: -179.50, cz: -72.85, len: 37.5, dep: 9.6, rot: 0.332, floors: 4, style: "cream" },
    { id: "teacher-5", cx: -147.04, cz: -84.32, len: 23.2, dep: 11.2, rot: 0.318, floors: 6, style: "cream" },
    { id: "teacher-6", cx: -120.70, cz: -94.86, len: 25.0, dep: 9.4, rot: 0.361, floors: 4, style: "grey" },
    { id: "teacher-7", cx: -96.40, cz: -104.35, len: 20.6, dep: 12.6, rot: 0.375, floors: 6, style: "cream" },
  ];

  // W 窗，B 敞开阳台，C 转角封阳台，E 单元口，T 前后贯通门洞。
  // 504、505 隔塘望向前三栋。499、500、502 对应二三栋之间的侧墙和首层。
  const fronts=[
    "CBWWEWWBC","BWEWWEB","WCWEEWCW","BTWBWWBTWB","WCBEEBCW","BWTBWTB","CBWEWBC"
  ];
  const flH=3.05;
  const shrubs=[],bikes=[],scooters=[];
  function onSite(s,u,d){
    return {x:s.cx+u*Math.cos(s.rot)+d*Math.sin(s.rot),z:s.cz-u*Math.sin(s.rot)+d*Math.cos(s.rot)};
  }
  for (const [i,s] of specs.entries()) {
    const H=s.floors*flH,L=s.len/2,D=s.dep/2,pattern=fronts[i];
    const wall=s.style==="cream"?M.wallCream:M.wallGrey;
    const f=frontage(ctx,dormsGrp,s.id,{x:s.cx,y:GY,z:s.cz,rot:s.rot});
    const {box,screen,put,rod,condenser}=f;
    const bay=(s.len-.36)/pattern.length;
    const deep=1.22;
    // 底层逐开间砌墙，让门廊向内退，连通巷保留到后墙。
    put(wall,tx(worldBox(s.len,H-flH,s.dep-deep,4,4),0,(H+flH)/2,-deep/2));
    for(let b=0;b<pattern.length;b++){
      const u=-L+.18+(b+.5)*bay, kind=pattern[b];
      if(kind!=="T")put(wall,tx(worldBox(bay,flH,s.dep-deep,4,4),u,flH/2,-deep/2));
      for(let k=0;k<s.floors;k++){
        const v=k*flH, pick=(i*19+b*7+k*11)%17;
        const entry=k===0&&("ET".includes(kind));
        const balcony="BC".includes(kind)||(k>0&&kind==="T");
        if(k||kind!=="T")
          put(M.win,tx(makeSignBox(Math.min(1.53,bay*.68),1.39,.065),u,v+1.61,-D-.025));
        if(entry||balcony){
          const reach=kind==="C"?.62:0, d=D+reach;
          box(wall,u-bay/2+.085,v+flH/2,D-deep/2+reach/2,.17,flH,deep+reach);
          box(wall,u+bay/2-.075,v+flH/2,D-deep/2+reach/2,.15,flH,deep+reach);
          box(wall,u,v+flH-.09,D-deep/2+reach/2,bay,.18,deep+reach+.12);
          box(M.curbStone,u,v+.055,D-deep/2+reach/2,bay,.11,deep+reach);
          if(entry){
            if(kind==="E"){
              box(M.doorBlue,u,1.25,D-deep+.07,1.51,2.42,.13);
              screen(M.shadow,u,1.28,D-deep+.16,1.52,2.39,.155,3);
              box(M.curbStone,u,.11,D+.16,1.86,.22,.36);
            } else box(M.roofGrey,u,.034,0,bay,.068,s.dep);
            continue;
          }
          box(M.balconyDark,u,v+1.43,D-deep+.016,bay-.25,2.73,.04);
          box(M.doorBlue,u+bay*.22,v+1.26,D-deep+.05,bay*.29,2.34,.08);
          put(M.win,tx(makeSignBox(bay*.405,1.53,.073),u-bay*.17,v+1.69,D-deep+.07));
          const closed=kind==="C"?pick!==3:pick<5;
          const rail= i===3||i===1?M.bronze:M.railMetal;
          box(wall,u,v+.31,d-.04,bay-.25,.59,.17);
          box(rail,u,v+1.11,d,bay-.2,.074,.11);
          if(closed) {
            screen(M.railMetal,u,v+1.73,d+.038,bay-.22,2.29,.147,4);
            if(pick%3!==1)put(M.win,tx(makeSignBox(bay-.29,1.76,.06),u,v+1.96,d-.058));
          } else {
            screen(rail,u,v+.84,d,bay-.23,.5,.185,1);
            if(pick===6||pick===13||pick===8){
              rod(M.railMetal,[u-bay*.44,v+2.44,d-.23],[u+bay*.44,v+2.44,d-.23]);
              for(let t=-1;t<=1;t++)box([M.doorBlue,M.whiteTrim,M.balconyDark][t+1],u+t*.48,v+2.02,d-.23,.39,.87-.12*t,.04);
            }
          }
        }else{
          put(wall,tx(worldBox(bay,flH,deep,4,4),u,v+flH/2,D-deep/2));
          const w=kind==="E"?1.08:Math.min(1.86,bay*.61), h=kind==="E"?1.21:1.54;
          const y=v+1.63;
          put(M.win,tx(makeSignBox(w,h,.085),u,y,D+.023));
          const cage=(pick%4===1||pick===6)&&k>0;
          box(wall,u,y-h/2-.05,D+.09,w+.19,.1,.24);
          if(cage||k===0){
            const reach=cage?.37:.112;
            screen(M.railMetal,u,y,D+reach,w+.08,h+.12,.147,3);
            if(cage)for(const sign of [-1,1])box(M.railMetal,u,y+sign*(h/2+.07),D+reach/2,w+.13,.055,reach);
          }
          if(k>0&&kind!=="E"&&(pick%3!==0||i===2))
            condenser(M.ac,M.shadow,u+bay*.29,v+.5,D+.055);
        }
      }
      if(b===1||b===pattern.length-2)rod(M.roofGrey,[u-bay/2,.18,D+.13],[u-bay/2,H,D+.13],.049);
    }
    for(const side of [-1,1]){
      const x=side*(L-.09);
      box(wall,x,H/2,0,.18,H,s.dep);
      for(let k=0;k<s.floors;k++){
        if(k&&s.style==="cream")box(M.coralStripe,side*L,k*flH,0,.068,.165,s.dep+.05);
        for(const d of (i===3?[]:[-2.43,1.65]))
          put(M.win,tx(makeSignBox(d<0?1.31:.69,d<0?1.46:.95,.075),side*(L+.025),k*flH+1.71,d,0,Math.PI/2));
      }
      box(wall,0,H+.42,side*D,s.len,.72,.2);
      box(wall,side*L,H+.42,0,.2,.72,s.dep);
    }
    put(M.roofGrey,tx(worldBox(s.len+.44,.21,s.dep+.45,5,5),0,H+.08,0));
    const stairs=i===3?[-10.8,9.7]:[i===1?-2.6:1.04];
    for(const u of stairs){
      box(wall,u,H+1.17,-.9,3.84,2.33,4.38);
      box(M.roofGrey,u,H+2.39,-.9,4.16,.18,4.68);
    }
    if(i===3||i===2){
      for(const y of [3.12,3.29,6.12]){
        for(let k=0;k<4;k++){
          const u=-L+s.len*k/4;
          rod(M.shadow,[u,y,D+.24],[u+s.len/8,y-.19,D+.28],.022);
          rod(M.shadow,[u+s.len/8,y-.19,D+.28],[u+s.len/4,y,D+.24],.022);
        }
      }
    }
    f.flush();
    if([1,2,3,5].includes(i)){
      const pos=onSite(s,-L+bay*.49,D+1.04);
      scooters.push({...pos,y:.153,rotY:s.rot+1.18,color:["grey","red","white","blue","grey","grey"][i]});
      bikes.push({...onSite(s,L-1.75,D+.94),y:.153,rotY:s.rot-1.37,spoked:true});
      for(const [k,u] of [-L+bay*2.56,L-bay*1.29].entries()){
        shrubs.push({...onSite(s,u,D+.54),r:.34+k*.095,y:.095,hScale:.89+.14*i,seed:1110+3*i+k});
      }
    }
  }
  // 495、497、498。门前黄线禁停区与楼后单边拱形车棚。
  const court=specs[3];
  const yard=frontage(ctx,groundGrp,"ntd-yard",{x:court.cx,y:GY,z:court.cz,rot:court.rot});
  const pad=onSite(court,-7.15,-8);
  addPart(ctx,groundGrp,"ntd-shed-pad",tx(worldBox(16.15,.122,5.58,5,5),pad.x,.021,pad.z,0,court.rot),M.concrete);
  for(const d of [7.48,9.86])yard.box(M.paint,-17.05,.041,d,7.1,.012,.081);
  for(let k=0;k<7;k++)yard.box(M.paint,-19.54+k*.84,.041,8.67,.082,.012,3.0,-.66);
  for(let k=0;k<3;k++){
    const u=-12.35+k*5.21;
    for(let t=0;t<8;t++){
      const a=-.48+t*.12,b=a+.12;
      const v=2.08+6.04*(Math.cos(a)-Math.cos(.48));
      const h=2.08+6.04*(Math.cos(b)-Math.cos(.48));
      yard.put(M.canvas,tx(worldBox(5.2,.055,Math.hypot(.326,h-v)),u,(h+v)/2,-9.12+(t-3.5)*.326,Math.atan2(v-h,.326)));
    }
    for(const d of [-10.36,-7.88])for(const off of [-2.54,2.54])yard.box(M.whiteTrim,u+off,1.08,d,.083,2.16,.083);
    for(const off of [-1.72,-.42,1.2])scooters.push({...onSite(court,u+off,-9.05),y:GY,rotY:court.rot+.12*off,color:k===1?"red":"grey"});
  }
  yard.flush();
  const vm=makeVehicleMaterials(ctx,"ntd-cycles");
  buildScooterBatch(ctx,dormsGrp,"ntd-scooters",scooters,vm);
  buildBicycleBatch(ctx,dormsGrp,"ntd-bikes",bikes,vm);
  buildShrubBatch(ctx,dormsGrp,"ntd-door-plants",shrubs,M);

  // =========================================================================
  // 住宅一侧的疏冠小树与路对面的浓荫错开。
  // =========================================================================
  const vegGrp = group(ctx, "north-dorms-vegetation", root);
  const floraM = {
    treeBarkDark: M.bark,
    canopyLight: M.leafBright,
    canopyMid: M.leafLush,
    canopyDark: M.leafDeep,
  };
  const trees=[
    [-251.2,-32.38,9.6,3.46,.43,-.6],[-238.86,-37.08,11.57,4.2,-.54,-.65],
    [-225.61,-41.89,10.84,3.93,.74,-.88],[-214.7,-45.65,11.27,4.46,-.37,-.63],
    [-204.16,-49.66,12.24,4.36,.35,-1.03],[-192.55,-54.19,11.62,4.11,.82,-.44],
    [-178.47,-59.06,10.73,3.72,-.67,-.8],[-165.13,-64.33,10.45,3.85,.22,-.65],
    [-151.2,-69.38,11.25,4.25,.77,-.49],[-137.45,-74.35,9.7,3.5,-.52,-.97],
    [-124.86,-79.17,11.12,4.06,.47,-.66],[-111.57,-83.46,10.13,3.43,.59,-.52],
    [-98.75,-87.29,10.76,3.95,-.71,-.86],
    [-192.74,-60.13,8.13,2.43,.39,.84,true],[-187.04,-62.2,6.36,1.69,-.54,.38,true],
    [-176.26,-66.15,5.87,1.72,.35,.66,true]
  ].map(([x,z,h,crownR,leanX,leanZ,airy],i)=>({x,z,h,crownR,leanX,leanZ,airy,baseY:GY,seed:960+i*17}));
  const beds=[],edges=[];
  for(const {x,z,airy} of trees){
    const w=airy?1.04:1.49;
    beds.push(tx(worldBox(w,.14,w),x,.064,z,0,.34));
    for(const side of [-1,1]){
      edges.push(tx(tx(worldBox(.081,.17,w+.16),side*(w+.08)/2,.075,0),x,0,z,0,.34));
      edges.push(tx(tx(worldBox(w,.17,.081),0,.075,side*(w+.08)/2),x,0,z,0,.34));
    }
  }
  addPart(ctx,vegGrp,"ntd-tree-beds",mergeGeos(beds),M.grass);
  addPart(ctx,vegGrp,"ntd-bed-edges",mergeGeos(edges),M.curbStone);
  buildBroadleafBatch(ctx, vegGrp, "ntd-broadleaf", trees, floraM);

  return { dorms: specs.length, trees: trees.length };
}
