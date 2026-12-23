// tools/scene/regions/zhongshan-library.mjs
// 中山图书馆、南院和东坡湖北岸。机位编号见 qa/library-views.mjs。
// + 湖西绿坡、湖西羽毛球健身场、西北岸小白房与沿湖水泥步道北段
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { G, material, addPart, group, flipUV } from "../lib/glb.mjs";
import { makeRng, mergeGeos, buildBroadleafBatch, makeLeafCardCluster, getFloraCardMats } from "../lib/flora.mjs";

import { libraryBank } from "../lib/library-shore.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NC = (n) => path.resolve(HERE, "../assets/north_campus", n);
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);
const LAK = (n) => path.resolve(HERE, "../assets/lake", n);

export const REGION = {
  id: "zhongshan-library",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: ["library", "west-fitness", "west-pond"],
  siteReplaces: ["library", "west-fitness", "west-pond"],
  groundCuts: [{nodes:["terrain"],box:[-173.08,-129,-46,-20.52]}],
  siteClips: [
    // 旧球场树池、北岸树模和伸入白房的种植，保留宿舍路以北。
    {node:"tree-pits",box:[-252,-247,-31,-20,-0.3,0.4]},
    {node:"planting",box:[-242,-191,-27,-4,-1,16]},
    {node:"landscape-details",box:[-242,-191,-27,-4,-1,1]},
    {node:"natural-root-beds",box:[-242,-191,-27,-4,-1,1]},
  ],
  legacyClips: [
    // 裁剪湖西与图书馆北岸旧地形（保留北侧教工宿舍与小树林边界外区域）
    { node: "terrain", box: [-267.0, -192.0, -40.0, 35.6, -1.5, 1.5] },
    { node: "terrain", materials: ["ground-grass", "ground-woodland", "ground-concrete", "ground-grey-pavers"], box: [-194.0, -128.0, -56.0, -20.0, -1.5, 1.5] },
    { node: "planting", box: [-267.0, -188.0, -40.0, 35.6, -1.5, 30.0] },
    { node: "planting", box: [-192.0, -128.0, -56.0, -20.0, -1.5, 30.0] },
    { node: "landscape-details", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 8.0] },
    { node: "plant-audit-groundcover", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "ground-audit-details", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "tree-pits", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "natural-root-beds", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "raised-curbs", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "raised-walkways", box: [-267.0, -128.0, -56.0, 35.6, -1.5, 6.0] },
    { node: "campus-edge-transition", box: [-267.0, -193.0, -40.0, 35.6, -1.5, 2.0] },
    { node: "campus-edge-greenery", box: [-267.0, -193.0, -40.0, 35.6, -1.5, 26.0] },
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
  // 两侧边线在弯头相交，整条路用同一铺装面。
  const normals=pts.slice(1).map(([x,z],i)=>new THREE.Vector2(z-pts[i][1],pts[i][0]-x).normalize());
  const side=s=>pts.map(([x,z],i)=>{
    const a=normals[Math.max(0,i-1)],b=normals[i]??a;
    const offset=a.clone().add(b).multiplyScalar(s*width/(2*(1+a.dot(b))));
    return [x+offset.x,z+offset.y];
  });
  return flatPoly([...side(1),...side(-1).reverse()],yBot,yTop,uvScale);
}

export function build(doc, ctx, root) {
  const rng = makeRng(20261215);


  const M = {
    concrete: material(ctx, "zl-concrete", {
      map: COR("concrete_slab.jpg"),
      normalMap: COR("concrete_slab_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"),
      color: "#e6e4de",
      roughness: 1.0,
    }),
    sidewalkTile: material(ctx, "zl-sidewalk", {
      map: DRM("grey_sidewalk_tile.jpg"),
      normalMap: DRM("grey_sidewalk_tile_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: DRM("grey_sidewalk_tile_roughness.jpg"),
      color: "#e6e4de",
      roughness: 1.0,
    }),
    curbStone: material(ctx, "zl-curb", {
      map: COR("road_curb_stone.jpg"),
      normalMap: COR("road_curb_stone_normal.jpg"),
      normalScale: 0.68,
      color: "#dcdad2",
      roughness: 0.88,
    }),
    grass: material(ctx, "zl-grass", { map: LAK("woodland_grass.png"), color: "#c2d8a6", roughness: 0.94 }),
    brickRev: material(ctx, "zl-brick-rev", { map: LAK("brick_revetment.png"), color: "#c8c2b4", roughness: 0.90 }),
    libWhite: material(ctx, "zl-lib-white", { map: NC("lib_white_plaster.jpg"), color: "#ffffff", roughness: 0.84 }),
    libTrim: material(ctx, "zl-lib-trim", { color: "#e6e6de", roughness: 0.80, emissive:"#44364a" }),
    libRoof: material(ctx, "zl-lib-roof", { color: "#b6b8b2", roughness: 0.90 }),
    libDoorGreen: material(ctx, "zl-lib-door", { color: "#366858", roughness: 0.68 }),
    libIronGreen: material(ctx, "zl-lib-iron", { color: "#3b6e5e", roughness: 0.48, metalness: 0.45 }),
    libPlaque: material(ctx, "zl-lib-plaque", { map: NC("lib_heritage_plaque.jpg"), color: "#ffffff", roughness: 0.68 }),
    redNotice: material(ctx, "zl-red-notice", { color: "#c44842", roughness: 0.62 }),
    courtGreen: material(ctx, "zl-court-green", { color: "#689878", roughness: 0.86 }),
    roadWhite: material(ctx, "zl-white-line", { color: "#eeede8", roughness: 0.72 }),
    galvIron: material(ctx, "zl-galv", { color: "#b2babf", roughness: 0.42, metalness: 0.60 }),
    bark: material(ctx, "zl-bark", { color: "#766452", roughness: 0.92 }),
  };

  // 图书馆轮廓的长轴顺 CAD 北边，南门向湖心，北门向宿舍前坪。
  const hall=group(ctx,"zhongshan-library-building",root);
  const angle=0.057, base=0.36, floor=3.88, H=7.67, X=8.92, Z=4.76;
  hall.setTranslation([-181.95,base,-27.83]).setRotation([0,Math.sin(angle/2),0,Math.cos(angle/2)]);
  const paint=(key,color,map,extra={})=>material(ctx,"zl-"+key,{color,roughness:0.86,...(map?{map}:{}),...extra});
  const pink=paint("lobby","#d1bdb6",NC("lib_white_plaster.jpg"));
  const shade=paint("recess","#aca7a1",NC("lib_white_plaster.jpg"),{emissive:"#302636"});
  const steel=paint("gate","#393534"), pane=paint("pane","#344446",null,{roughness:0.28});
  const mint=paint("mint","#679884"), wood=paint("wood","#704539");
  const tile=paint("clay","#a4715b",COR("concrete_slab.jpg"));
  const stone=paint("weathered","#878681",COR("concrete_slab.jpg"));
  const box=(x,y,z,w,h,d,rot=0)=>tx(worldBox(w,h,d,2,2),x,y,z,0,rot);
  const tube=(points,r,n=1)=>G.tube(points,r,{tubularSegments:n,radialSegments:6});
  const add=(parent,name,g,mat)=>addPart(ctx,parent,name,Array.isArray(g)?mergeGeos(g):g,mat);
  const part=(name,g,mat)=>add(hall,"lib-"+name,g,mat);
  const trim=[],walls=[],caps=[],frames=[],panes=[],iron=[],bars=[],doors=[],woodwork=[],lattice=[],fixtures=[];
  // 以各立面的正视方向建立局部坐标，开洞同时形成窗洞内壁。
  function face(x,z,yaw){
    const put=(bin,g)=>bin.push(tx(g,x,0,z,0,yaw));
    return (bin,u,y,v,w,h,d,turn=0)=>put(bin,box(u,y,v,w,h,d,turn));
  }
  function facade(cx,cz,yaw,half,centres,opening){
    const b=face(cx,cz,yaw);
    for(const [level,ht] of [[0,floor],[floor,H-floor]]){
      const sill=level+0.91;
      const openings=centres.map(u=>[u,0.5]);
      if(opening) openings.push([0,opening]);
      let prev=-half;
      for(const [u,hw] of openings.sort((a,b)=>a[0]-b[0])){
        b(walls,(prev+u-hw)/2,level+ht/2,-0.146,u-hw-prev,ht,0.292);
        prev=u+hw;
        if(!u && opening) continue;
        b(walls,u,level+0.455,-0.146,1,0.91,0.292);
        b(walls,u,(sill+1.5+level+ht)/2,-0.146,1,ht-2.41,0.292);
        // U325 标注窗净宽 100、高 150 厘米。上亮三格，下两扇。
        for(const du of [-0.48,0,0.48]) b(frames,u+du,sill+0.57,-0.076,0.043,1.14,0.075);
        for(const du of [-0.48,-0.16,0.16,0.48]) b(frames,u+du,sill+1.31,-0.076,0.035,0.38,0.069);
        for(const dy of [0.023,1.118,1.48]) b(frames,u,sill+dy,-0.077,1,0.044,0.076);
        for(let k=-3;k<=3;k++) b(bars,u+k*0.128,sill+0.74,-0.17,0.014,1.49,0.022);
        for(const dy of [0.34,0.71]) b(frames,u,sill+dy,-0.091,0.97,0.024,0.036);
        if(yaw===0 && !level){
          // U325 南面一楼窗扇外开。室内家具能从窗外看到。
          for(const s of [-1,1]){
            const a=-s*1.10;
            for(const dy of [0.03,0.39,0.74,1.07])b(frames,u+s*0.58,sill+dy,0.181,0.46,0.025,0.031,a);
            b(frames,u+s*0.68,sill+0.55,0.383,0.04,1.1,0.04);
          }
        } else if(level) b(panes,u,sill+0.756,-0.211,0.986,1.49,0.026);
        b(trim,u,sill-0.037,0.028,1.13,0.072,0.15);
        b(caps,u,sill+1.584,0.087,1.49,0.108,0.31);
        b(caps,u,sill+1.678,0.061,1.29,0.075,0.18);
        if(!level)b(trim,u,sill+2.15,0.04,1.47,0.123,0.17);
      }
      b(walls,(prev+half)/2,level+ht/2,-0.146,half-prev,ht,0.292);
    }
    for(const y of [floor,H]){
      const gap=opening||0;
      for(const s of [-1,1]){
        const d=half-gap;
        b(caps,s*(gap+d/2),y-0.08,0.025,d,0.14,0.14);
        b(trim,s*(gap+d/2),y-0.182,0.018,d,0.049,0.085);
      }
    }
    if(opening){
      const pilasters=yaw===0?[-8.6,-5.26,5.26,8.6]:[-8.6,-5.26,-1.91,1.91,5.26,8.6];
      for(const u of pilasters)b(trim,u,H/2,0.033,0.37,H,0.082);
    }
  }
  facade(0,Z,0,X,[-6.98,-3.64,3.64,6.98],0.795);
  facade(0,-Z,Math.PI,X,[-6.98,-3.64,3.64,6.98],1.52);
  for(const s of [-1,1]) facade(s*X,0,s*Math.PI/2,Z-0.292,[-3.14,0,3.14],0);

  part("foundation",box(0,(-2.54-0.08)/2,0,2*X+0.24,2.46,2*Z+0.24),M.brickRev);
  // L04、05、27 的东侧水线可见连续拱纹，底部封实，未确认有通水孔。
  const surrounds=[], infill=[];
  for(let i=-4;i<=4;i++){
    const z=i*1.064;
    surrounds.push(tx(new THREE.TorusGeometry(0.444,0.061,6,16,Math.PI),X+0.176,-0.86,z,0,Math.PI/2));
    for(const s of [-1,1])surrounds.push(box(X+0.176,-1.36,z+s*0.444,0.115,1,0.121));
    infill.push(tx(new THREE.CircleGeometry(0.442,16,0,Math.PI),X+0.142,-0.86,z,0,Math.PI/2),
      box(X+0.133,-1.368,z,0.018,1.016,0.885));
  }
  part("waterline-arches",surrounds,stone);
  part("waterline-infill",infill,paint("wet-stone","#706e64",COR("concrete_slab.jpg")));
  part("floor",box(0,-0.045,0,2*X,0.09,2*Z),tile);
  part("ceiling-slab",[
    box(-5.15,floor-0.09,0,7.0,0.18,8.96),box(4.46,floor-0.09,0,8.38,0.18,8.96),
    box(-0.69,floor-0.09,2.6,1.92,0.18,3.76),box(-0.69,floor-0.09,-3.07,1.92,0.18,2.82),
  ],shade);

  // 北口是凹入式两层拱廊。拱券内的圆阳台只占开间的中部。
  const arch=new THREE.Shape();
  arch.moveTo(-1.52,H);arch.lineTo(-1.52,5.54);
  arch.absarc(0,5.54,1.52,Math.PI,0,true);
  arch.lineTo(1.52,H);arch.closePath();
  walls.push(tx(new THREE.ExtrudeGeometry(arch,{depth:0.38,bevelEnabled:false}),0,0,-Z-0.038));
  for(const [r,w] of [[1.54,0.04],[1.615,0.023]]) trim.push(tx(new THREE.TorusGeometry(r,w,7,40,Math.PI),0,5.54,-Z-0.06));
  for(const s of [-1,1]){
    walls.push(box(s*1.625,3.7,-3.94,0.21,7.4,1.15));
    trim.push(box(s*1.46,2.75,-Z-0.12,0.31,5.5,0.32),
      box(s*1.46,5.33,-Z-0.12,0.465,0.46,0.44),box(s*1.46,0.21,-Z-0.12,0.49,0.42,0.45));
    for(const y of [0.43,5.07,5.56])caps.push(box(s*1.46,y,-Z-0.13,0.55,0.08,0.49));
  }
  walls.push(box(0,H/2,-3.34,3.25,H,0.22));
  for(const y of [0,floor]){
    doors.push(box(0,y+1.025,-3.475,1,2.05,0.079));
    panes.push(box(0,y+2.26,-3.5,0.96,0.39,0.052));
    for(const dx of [-0.515,0.515])frames.push(box(dx,y+1.24,-3.516,0.049,2.48,0.078));
    for(const h of [2.05,2.48])frames.push(box(0,y+h,-3.524,1.06,0.056,0.067));
    if(y)for(const d of [-1,1])panes.push(box(d*1.01,y+1.46,-3.482,0.62,0.98,0.07));
  }
  caps.push(box(0,2.78,-3.58,0.105,0.44,0.17));
  trim.push(box(0,floor-0.115,-3.85,2.13,0.22,0.96),
    tx(new THREE.CylinderGeometry(1.064,1.064,0.22,28,1,false,Math.PI/2,Math.PI),0,floor-0.115,-4.32));
  for(const y of [floor+0.03,floor+0.875]){
    trim.push(tx(new THREE.TorusGeometry(1.016,0.043,7,30,Math.PI),0,y,-4.32,-Math.PI/2));
  }
  for(let k=0;k<=14;k++){
    const a=k*Math.PI/14;
    trim.push(tube([0,0.22,0.51,0.83].map((dy,i)=>{
      const r=[1.02,1.09,1.02,1.01][i];
      return [Math.cos(a)*r,floor+dy,-4.32-Math.sin(a)*r];
    }),0.029,6));
  }
  // 南门一楼铁栅与花砖侧墙、二楼折线挑台和卷草栏杆。
  const front=7.92;
  part("porch-tile",box(0,-0.117,6.46,5.94,0.234,3.4),tile);
  trim.push(box(0,-0.185,8.29,5.93,0.128,0.26));
  for(const s of [-1,1]){
    const x=s*2.63;
    walls.push(box(x,H/2,front-0.25,0.5,H,0.5),box(x,1.88,6.06,0.38,3.76,0.335));
    caps.push(box(x,0.095,front-0.25,0.62,0.19,0.62));
    for(const z of [5.32,6.8]){
      for(let j=0;j<10;j++) for(const dz of [-0.245,0.245]){
        const y=0.195+j*0.365,cz=z+dz;
        lattice.push(box(x,y-0.181,cz,0.123,0.029,0.49),
          box(x,y,cz-0.235,0.122,0.36,0.029),
          tx(new THREE.TorusGeometry(0.119,0.027,5,12),x,y,cz,0,Math.PI/2));
        for(const a of [-1,1]) for(const b of [-1,1]){
          lattice.push(tube([[x,y+a*0.07,cz+b*0.09],[x,y+a*0.183,cz+b*0.235]],0.021));
        }
      }
    }
    trim.push(box(x,floor+0.858,6.16,0.17,0.106,2.68));
    for(let j=0;j<10;j++) trim.push(G.lathe([[0.051,0],[0.04,0.15],[0.06,0.31],[0.03,0.59],[0.049,0.81]],{x,y:floor,z:4.92+j*0.267,segments:7}));
  }
  const frontLine=[[-2.5,7.7],[-1.84,7.7],[-1.48,7.99],[1.48,7.99],[1.84,7.7],[2.5,7.7]];
  trim.push(flatPoly([[-2.88,4.76],[-2.88,7.79],...frontLine.map(([x,z])=>[x,z+0.09]),[2.88,7.79],[2.88,4.76]],floor-0.209,floor,2));
  for(let i=1;i<frontLine.length;i++){
    const [x,z]=frontLine[i-1],[xx,zz]=frontLine[i], len=Math.hypot(xx-x,zz-z);
    const pt=(u,h)=>[x+(xx-x)*u,floor+h,z+(zz-z)*u];
    const count=Math.ceil(len/0.39);
    for(const y of [0.045,0.21,0.82,0.97])iron.push(tube([pt(0,y),pt(1,y)],0.014));
    for(let j=0;j<count;j++){
      iron.push(tube([pt(j/count,0),pt(j/count,0.98)],0.016));
      for(const d of [-1,1])iron.push(tube([[0.5,0.1],[0.5+0.43*d,0.33],[0.5,0.64],
        [0.5-0.39*d,0.75],[0.5-0.22*d,0.88],[0.5,0.8]].map(([u,h])=>pt((j+u)/count,h)),0.012,10));
    }
  }
  trim.push(box(0,H-0.05,6.41,6.24,0.213,3.64),box(0,H-0.25,7.68,5.74,0.22,0.24));
  caps.push(box(0,H+0.08,6.41,6.39,0.065,3.73));
  walls.push(box(0,3.37,4.62,1.59,1.32,0.28),box(0,7.1,4.62,1.59,1.14,0.28));
  for(const s of [-1,1]) {
    frames.push(box(s*0.793,1.36,4.69,0.084,2.72,0.18));
    doors.push(box(s*0.378,5.18,4.594,0.755,2.64,0.098));
    for(const x of [1.01,1.32])panes.push(box(s*x,5.73,4.8,0.3,1.62,0.088));
    bars.push(box(0.074*s,1.25,4.781,0.132,0.22,0.052));
  }
  for(let j=-7;j<=7;j++)bars.push(box(j*0.103,1.34,4.748,0.017,2.68,0.028));
  for(const y of [0.06,0.98,1.22,2.62,2.7])bars.push(box(0,y,4.724,1.54,0.026,0.057));
  for(let j=-3;j<=3;j++)bars.push(tx(new THREE.TorusGeometry(0.091,0.011,5,12),j*0.2,1.103,4.76));
  part("heritage",tx(makeSignBox(0.68,0.423,0.045),-1.84,1.39,Z+0.034),M.libPlaque);
  for(const x of [-2.17,-1.51])for(const y of [1.19,1.59])bars.push(box(x,y,Z+0.06,0.059,0.033,0.021));
  part("notice",box(-1.24,1.39,Z+0.023,0.34,0.49,0.04),M.redNotice);
  trim.push(box(-1.24,1.37,Z+0.052,0.295,0.39,0.02));
  for(let i=0;i<6;i++)caps.push(box(-1.24,1.25+i*0.046,Z+0.066,0.257,0.007,0.008));
  // L12–15、L17 在同一门厅拍摄，左侧七级踏步上有铁栅，
  // 右侧是过道，上部两排回纹通气砖。楼梯深处被门遮住。
  const inside=[], stairs=[];
  for(const s of [-1,1]){
    const x=2.06*s;
    // 通两侧阅览室的高门洞和亮窗
    inside.push(box(x,1.84,-1.1,0.18,3.68,6.75),box(x,1.84,4.223,0.18,3.68,0.504),
      box(x,3.38,3.12,0.18,0.60,1.704));
    for(const z of [2.31,3.91])doors.push(box(x,1.54,z,0.24,3.08,0.08));
    for(const y of [2.34,3.08])doors.push(box(x,y,3.11,0.23,0.075,1.68));
    for(let j=1;j<6;j++) bars.push(box(x,2.72,2.31+j*0.26,0.04,0.65,0.027));
    for(const z of [-2.1,0.7])inside.push(box(s*4.85,1.85,z,0.395,3.7,0.395));
    for(const y of [1.14,1.56,1.98,2.4])trim.push(box(x-s*0.12,y,4.19,0.012,0.11,0.083));
  }
  inside.push(box(-1.825,1.85,0.375,0.27,3.7,0.25),box(-0.204,1.85,0.375,0.29,3.7,0.25),
    box(0.14,1.85,0.375,0.48,3.7,0.25),box(1.78,1.85,0.375,0.38,3.7,0.25),
    box(0.986,2.57,0.375,1.219,0.6,0.25),box(1,3.635,0.375,1.24,0.122,0.25),
    box(-0.97,3.452,0.375,1.38,0.52,0.25),box(-0.17,1.85,-1.48,0.16,3.7,3.5));
  for(const x of [0.415,1.56])doors.push(box(x,1.12,0.415,0.08,2.24,0.197));
  doors.push(box(0.985,2.235,0.431,1.218,0.09,0.221));
  for(let i=0;i<7;i++){
    stairs.push(box(-1.013,(i+1)*0.091,2.41-i*0.293,1.335,(i+1)*0.182,0.293));
  }
  stairs.push(box(-1.013,0.637,-0.134,1.34,1.274,1.313));
  for(const x of [-1.697,-0.334]){
    const side=new THREE.Shape();
    side.moveTo(0,0);side.lineTo(2.17,0);side.lineTo(2.17,1.46);side.lineTo(0,0.149);side.closePath();
    stairs.push(tx(new THREE.ExtrudeGeometry(side,{depth:0.125,bevelEnabled:false}),x-0.063,0,2.57,0,Math.PI/2));
  }
  for(let k=0;k<9;k++)bars.push(box(-1.652+k*0.159,2.24,0.53,0.02,1.93,0.026));
  for(const y of [1.304,1.99,2.23,3.167])bars.push(box(-1.01,y,0.53,1.32,0.037,0.038));
  // L13 透过门栅能看见斜向扶手及平台侧墙。
  inside.push(box(-1.772,2.56,-0.664,0.18,2.58,1.85),box(-1.022,3.44,-0.34,1.36,0.158,1.32));
  part("landing-shadow",box(-1.013,2.49,-0.817,1.36,2.49,0.055),paint("dark-hall","#584943"));
  woodwork.push(tube([[-0.34,2.03,-0.37],[-1.65,2.93,-0.37]],0.041));
  for(let k=0;k<6;k++)bars.push(box(-0.4-0.217*k,1.667+k*0.075,-0.37,0.033,0.78+k*0.15,0.033));
  for(const x of [-1.697,-0.334])woodwork.push(tube([[x,0.18,2.56],[x,1.49,0.41]],0.032));
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){
    const x=0.566+i*0.341,y=3.049+j*0.349;
    for(const s of [-1,1]){
      lattice.push(box(x,y+0.153*s,0.37,0.342,0.036,0.16),
        box(x+0.155*s,y,0.37,0.031,0.3,0.16),
        box(x+s*0.06,y,0.37,0.039,0.19,0.139),
        box(x+s*0.043,y+s*0.09,0.37,0.132,0.038,0.139));
    }
  }
  part("inner-partitions",inside,pink);
  part("stair",stairs,shade);
  function chair(x,z,a=0){
    const put=(dx,dy,dz,w,h,d)=>woodwork.push(tx(box(dx,dy,dz,w,h,d),x,0,z,0,a));
    put(0,0.427,0,0.416,0.042,0.409);
    put(0,0.792,-0.186,0.41,0.117,0.033);
    for(const s of [-1,1]){
      put(s*0.186,0.214,0.17,0.034,0.428,0.036);
      put(s*0.186,0.443,-0.187,0.034,0.886,0.037);
    }
  }
  chair(-2.08,7.15,1.27);chair(0.044,0.931,-0.14);
  part("cabinet",box(-0.012,0.292,1.55,0.459,0.584,0.77),pane);
  bars.push(box(-0.012,0.292,1.943,0.403,0.52,0.022),
    tube([[0.193,0.033,1.62],[0.373,0.009,1.8],[0.41,0.01,1.52],[0.21,0.01,1.15]],0.007,12));
  for(let k=0;k<4;k++)trim.push(box(0.086+k*0.071,0.118,0.539,0.067,0.236,0.053));
  // 门口仍可辨认的深浅红色旧方砖。
  const clay=[];
  for(let i=-4;i<=4;i++)for(let j=0;j<9;j++){
    if(Math.sin(i*19+j*8.13)<0.35)continue;
    clay.push(box(i*0.403,0.002,1.291+j*0.399,0.392,0.005,0.389));
  }
  part("lobby-tiles",clay,paint("red-tile","#855546",COR("concrete_slab.jpg")));
  // 未标记 327 通过窗格能看到柱子、旧桌椅及墙边的长沙发。
  for(const [x,z] of [[-6.58,-0.91],[-4,1.86],[6.02,1.84],[5.89,-1.004]]){
    woodwork.push(box(x,0.774,z,1.87,0.063,0.954));
    for(const dx of [-0.84,0.84])for(const dz of [-0.382,0.382])woodwork.push(box(x+dx,0.38,z+dz,0.058,0.76,0.066));
    chair(x-0.326,z+0.78,Math.PI+0.12);chair(x+0.452,z-0.825,-0.177);
  }
  for(const x of [-6.48,6.2])woodwork.push(box(x,0.248,-3.81,2.6,0.496,0.744),box(x,0.69,-4.099,2.52,0.45,0.176));
  part("furniture",woodwork,wood);

  // DJI_0310_f3 及 U16：主屋顶和条形采光间各有一层透空栏杆。
  const balusters=[];
  function rail(x1,z1,x2,z2,y,h,n){
    const dx=x2-x1,dz=z2-z1, len=Math.hypot(dx,dz),a=Math.atan2(-dz,dx);
    const post=(t,yy,w,b,d)=>box(x1+dx*t,y+yy,z1+dz*t,w,b,d,a);
    caps.push(post(0.5,h-0.045,len,0.092,0.22));
    trim.push(post(0.5,0.051,len,0.102,0.194));
    for(let i=0;i<n;i++){
      trim.push(post(i/n,h/2,0.248,h+0.05,0.249));
      const count=Math.floor(len/n/0.191);
      for(let j=1;j<count;j++){
        const t=(i+j/count)/n;
        balusters.push(G.lathe([[0.04,0],[0.03,h*0.22],[0.046,h*0.38],[0.025,h*0.67],[0.04,h-0.18]],
          {x:x1+dx*t,y:y+0.09,z:z1+dz*t,segments:6}));
      }
    }
  }
  for(const [hw,hd,y,h,n,m] of [[X,Z,H+0.103,0.84,5,3],[5.57,1.464,H+1.964,0.754,3,1]]){
    rail(-hw,-hd,hw,-hd,y,h,n);rail(hw,-hd,hw,hd,y,h,m);
    rail(hw,hd,-hw,hd,y,h,n);rail(-hw,hd,-hw,-hd,y,h,m);
  }
  part("balusters",balusters,shade);
  part("roof-slabs",[box(0,H,0,17.99,0.206,9.66),box(0,H+1.884,0,11.34,0.16,3.16)],M.libRoof);
  walls.push(box(0,H+0.95,0,11.14,1.702,2.926));
  for(const s of [-1,1]){
    for(const [u,a] of [...[-4.56,-2.72,-0.92,0.92,2.72,4.56].map(u=>[u,0]),[-0.743,1],[0.743,1]]){
      const b=a?face(s*5.57,0,s*Math.PI/2):face(0,s*1.463,s>0?0:Math.PI);
      b(panes,u,H+1.174,0.024,0.997,0.601,0.057);
      for(const dy of [0.863,1.174,1.48])b(trim,u,H+dy,0.061,1.03,0.026,0.031);
      for(const dx of [-0.49,-0.167,0.167,0.49])b(trim,u+dx,H+1.174,0.061,0.03,0.603,0.031);
    }
  }
  fixtures.push(tx(new THREE.CylinderGeometry(0.235,0.235,0.091,20),5.69,H+1.073,0,0,0,Math.PI/2));
  for(const x of [-4.66,-4.13,3.81,5.14])fixtures.push(tx(new THREE.CylinderGeometry(0.19,0.15,0.35,10),x,H+0.265,1.82));
  for(const x of [-8.46,8.41])fixtures.push(tube([[x,0.048,4.893],[x,H-0.3,4.893]],0.048));
  part("details",fixtures,stone);
  part("shell",walls,M.libWhite);part("cornice",trim,M.libTrim);part("stone-caps",caps,shade);
  part("mint-frames",frames,mint);part("shutters",doors,M.libDoorGreen);part("glass",panes,pane);
  part("ironwork",iron,M.libIronGreen);part("grilles",bars,steel);part("openwork",lattice,M.libTrim);
  // 两处修补灰斑和窗楣下的雨痕，位置参考 L01、07、27，细部随机仅用于表面起伏。
  const drip=[],weather=makeRng(725);
  function patina(cx,y,z,w,h,rotation=0){
    const narrow=w<0.2;
    const g=new THREE.PlaneGeometry(w,h,narrow?1:5,narrow?3:7);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=p.getY(i)/h+0.5;
      p.setXYZ(i,p.getX(i)*(narrow?0.19+0.81*t:0.86+0.12*Math.sin(t*Math.PI))+
        (weather()-0.5)*w*0.16,p.getY(i)+(weather()-0.5)*h*0.11,0);
    }
    drip.push(tx(g,cx,y,z,0,rotation));
  }
  patina(-4.66,4.81,-Z-0.012,0.72,1.754,Math.PI);
  patina(6.1,4.61,-Z-0.012,0.53,1.39,Math.PI);
  patina(-2.638,3.23,front+0.012,0.492,0.68);
  for(const s of [-1,1])for(const x of [-6.98,-3.64,3.64,6.98]){
    for(const y of [floor,H])for(let j=0;j<8;j++){
      const len=0.09+weather()**3*(j%2?0.72:1.39);
      patina(x+(j<4?-1:1)*(0.57+0.54*weather()),y-0.203-len/2,s*(Z+0.011),0.014+weather()**2*0.103,len,s===1?0:Math.PI);
    }
  }
  for(const z of [-4.25,-2.32,-1.97,-1.42,1.57,1.82,2.19,4.07]){
    for(let k=0;k<5;k++){
      const len=0.16+3.44*weather()**2;
      patina(0,len/2,0,0.028+weather()*0.077,len);
      tx(drip.at(-1),X+0.011,floor-0.2-len,z+0.26*weather(),0,Math.PI/2);
    }
  }
  part("plaster-repairs",drip,paint("patches","#aba69e",NC("lib_white_plaster.jpg")));
  const grounds=group(ctx,"library-grounds",root);
  const land=(name,g,m)=>add(grounds,name,g,m);
  const yardTile=paint("square-tile","#b7aa8e",DRM("courtyard_yellow_tile.png"));
  const earth=paint("track","#a79e88",LAK("sand_pit.png"));
  const lawn=paint("weedy","#94a177",LAK("grove_earth.png"));
  const masonry=paint("bank-rock","#998f84",LAK("rubble_wall.png"));
  // L04、05、27、U410：东山墙贴水，北侧前坪向后收进。道路不能占入湖面。
  const bankPoly=[[-192.5,-55.46],[-128.5,-79.15],...libraryBank.slice().reverse(),[-192.5,-20.8]];
  land("north-bank",flatPoly(bankPoly,-0.231,0.083,5.5),lawn);
  const bankWalk=libraryBank.slice(1);
  // 对齐斜向校道的南边线，原等宽铺装与校道之间漏出三角形底土。
  land("north-shore-walk",flatPoly([...bankWalk,[-128.5,-52.84],[-128.85,-52.84],
    [-172.34,-46.74]],0.04,0.136,3),M.sidewalkTile);
  land("north-forecourt",flatPoly([[-194.2,-43.2],[-172.27,-44.44],[-172.36,-39.6],[-172.88,-32.25],[-193.7,-31.1]],0.036,0.164,3.3),yardTile);
  land("north-threshold",box(-182.24,0.212,-32.811,2.69,0.118,0.69,angle),shade);
  land("north-lane",flatPoly([[-193.91,-49.1],[-129.05,-57.74],[-128.85,-52.82],[-193.95,-43.68]],0.036,0.125,6),M.concrete);
  land("north-lane-link",flatPoly([[-194.15,-43.1],[-172.34,-44.42],[-172.36,-46.93],[-194.1,-45.4]],0.037,0.126,4),M.concrete);
  // U16、19、DJI_0313_f1：南院东侧二次折入，白栏沿桥口收头，中央为踩出的窄土路。
  const east=[[-172.64,-23.17],[-172.38,-15.12],[-175.15,-14.98],[-174.87,-9.98],[-177.33,-9.79],[-177.12,-6.38],[-178.08,-6.23]];
  const west=[[-180.54,-5.98],[-183.29,-5.91],[-183.65,-8.39],[-187.7,-9.66],[-190.68,-12.15],[-191.14,-22.02]];
  const garden=[[ -191.14,-23.36],[-172.69,-24.02],...east,...west];
  land("garden-revetment",flatPoly(garden,-2.14,0.119,2.38),masonry);
  land("garden-ground",flatPoly(garden,0.09,0.135,3.8),lawn);
  land("garden-trail",flatPoly([[-180.59,-6.13],[-180.5,-7.19],[-180.27,-9.6],[-180.94,-13.32],[-181.76,-17.94],
    [-180.96,-18.32],[-180.08,-13.43],[-179.47,-9.49],[-178.93,-7.13],[-178.11,-6.12]],0.104,0.162,1.8),earth);
  land("garden-landing",flatPoly([[-180.51,-7.42],[-178.54,-7.92],[-178.08,-6.22],[-180.55,-5.92]],0.119,0.166,2.2),M.concrete);
  land("garden-apron",box(-181.46,0.15,-18.82,1.74,0.038,1.91,angle),M.concrete);
  // 绕楼西侧的路，沿楼脚接到北边宿舍校道。
  const walk=[[-183.1,-18.9],[-192.16,-19.31],[-193.18,-32.46],[-192.2,-56.46]];
  land("west-bank-fill",flatPoly([[-194.88,-27],[-188.6,-26],[-188.93,-16.7],[-193.76,-17.98]],-2.125,0.103,2),masonry);
  land("west-bank-walk",stripAlong(walk,2.04,0.066,0.152,3),M.concrete);
  const railing=[], coping=[], pillars=[];
  function stoneFence(pts,y,spacing,pattern){
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1], [ex,ez]=pts[i];
      const dx=ex-x,dz=ez-z,len=Math.hypot(dx,dz);
      const yaw=Math.atan2(-dz,dx);
      const at=(t,h,w,b,d)=>box(x+t*dx,y+h,z+t*dz,w,b,d,yaw);
      const n=Math.ceil(len/spacing);
      for(let j=0;j<n;j++){
        const count=Math.max(2,Math.round(len/n/0.22));
        pillars.push(at(j/n,0.481,0.261,0.962,0.291));
        coping.push(at(j/n,0.988,0.305,0.076,0.335));
        for(let k=1;k<count;k++){
          const t=(j+k/count)/n;
          if(pattern==="north"){
            railing.push(at(t,0.484,0.048,0.696,0.108));
            if(k%2)railing.push(tx(new THREE.TorusGeometry(0.088,0.019,5,9),x+t*dx,y+0.516,z+t*dz,0,yaw));
          } else railing.push(G.lathe([[0.063,0],[0.051,0.116],[0.063,0.33],[0.035,0.528],[0.057,0.704]],
            {x:x+dx*t,y:y+0.125,z:z+dz*t,segments:7}));
        }
      }
      if(i===pts.length-1)pillars.push(at(1,0.488,0.27,0.976,0.3));
      railing.push(at(0.5,0.079,len,0.158,0.195),at(0.5,0.862,len,0.115,0.22));
      coping.push(at(0.5,0.936,len,0.053,0.25));
    }
  }
  stoneFence(libraryBank,0.14,2.92,"north");
  stoneFence(east,0.136,2.7);stoneFence(west,0.136,2.77);
  land("shore-rails",railing,M.libTrim);land("shore-coping",coping,stone);land("shore-piers",pillars,shade);
  land("bank-culvert",[box(-151.48,-0.57,-41.78,1.61,1.48,1.274,0.14),
    tx(new THREE.CylinderGeometry(0.52,0.52,0.28,12),-151.36,-1.09,-40.99,Math.PI/2,0.14)],masonry);
  land("culvert-shadow",tx(new THREE.CylinderGeometry(0.398,0.398,0.031,18),-151.34,-1.09,-40.843,Math.PI/2,0.14),steel);
  // L01、07 门口的两辆踏板车和靠东栏散放的红砖。
  const wheels=[],alloy=[],painted=[],bricks=[];
  for(const [cx,cz,rot] of [[-181.12,-34.04,0.37],[-178.52,-33.93,-1.04]]){
    const put=(bin,g)=>bin.push(tx(g,cx,0.164,cz,0,rot));
    for(const z of [-0.591,0.581]){
      put(wheels,tx(new THREE.TorusGeometry(0.189,0.056,7,18),0,0.25,z,0,Math.PI/2));
      put(alloy,tx(new THREE.CylinderGeometry(0.129,0.129,0.094,12),0,0.25,z,0,0,Math.PI/2));
    }
    put(painted,box(0,0.469,-0.392,0.431,0.348,0.71));
    put(wheels,box(0,0.692,-0.312,0.426,0.131,0.821));
    put(wheels,box(0,0.265,0.176,0.364,0.065,0.68));
    put(painted,tx(worldBox(0.407,0.629,0.148),0,0.579,0.46,-0.23));
    put(alloy,tube([[0,0.213,0.582],[0,1.064,0.376]],0.034));
    put(wheels,box(0,1.062,0.369,0.772,0.051,0.088));
    for(const s of [-1,1]){
      put(alloy,tube([[s*0.273,1.05,0.38],[s*0.39,1.249,0.353]],0.009));
      put(wheels,box(s*0.39,1.258,0.349,0.121,0.094,0.045));
    }
  }
  for(let i=0;i<28;i++)bricks.push(box(-173.51-(i%3)*0.255,0.223+0.12*Math.floor(i/18),
    -37.91+Math.floor(i%18/3)*0.248,0.222,0.117,0.215,0.067+rng()*0.21));
  land("bricks",bricks,tile);land("scooter-body",painted,M.libTrim);land("scooter-tires",wheels,steel);land("scooter-hubs",alloy,M.galvIron);
  // 草地、西侧小屋及球场。场地以规划图 6.67 × 11.88 米的界线为准，
  // 暂不把未见于照片的横杆和另一排器械当作现存设施。
  const westLand=[[-266,-30.32],[-192.5,-55.46],[-192.5,-20.8],[-240,-3.5],
    [-229.8,22.8],[-224.8,31.2],[-218.2,35.8],[-266,35.8]];
  land("west-land",flatPoly(westLand,-0.215,0.054,6),M.grass);
  const route=[[-241.38,-39.83],[-243.8,-9.2],[-234.6,15.5],[-225.9,31.1],[-218.2,35.8]];
  land("west-lane",stripAlong(route,3.46,0.036,0.103,5.23),M.concrete);
  const court=group(ctx,"west-court-and-net",grounds);
  court.setTranslation([-255.19,0.114,-24.29]).setRotation([0,Math.sin(0.151),0,Math.cos(0.151)]);
  add(court,"court-edge",box(0,-0.042,0,7.54,0.084,12.65),M.concrete);
  add(court,"court-paint",box(0,0.013,0,6.67,0.026,11.88),M.courtGreen);
  const lines=[],net=[];
  for(const s of [-1,1]){
    for(const x of [2.51,3.026])lines.push(box(x*s,0.032,0,0.046,0.012,11.48));
    for(const z of [1.96,5.012,5.74])lines.push(box(0,0.035,z*s,6.095,0.012,0.045));
    lines.push(box(0,0.033,3.85*s,0.047,0.012,3.76));
    net.push(tx(new THREE.CylinderGeometry(0.035,0.04,1.57,8),s*3.146,0.803,0));
  }
  net.push(box(0,1.55,0,6.312,0.041,0.035));
  add(court,"court-lines",lines,M.roadWhite);
  add(court,"net-posts",net,M.galvIron);
  const hut=group(ctx,"west-white-hut",grounds);
  hut.setTranslation([-231.5,0.078,-23]).setRotation([0,Math.sin(0.14),0,Math.cos(0.14)]);
  add(hut,"hut-wall",box(0,1.41,0,6.4,2.82,4.4),M.libWhite);
  add(hut,"hut-footing",[box(0,0.04,0,6.54,0.18,4.53),box(0,0.033,2.73,6.42,0.162,1.12)],shade);
  const roof=[],shutters=[],ribs=[];
  for(const s of [-1,1]){
    roof.push(tx(worldBox(7,0.143,2.64,1.44,1.2),0,3.093,s*1.24,s*0.235));
    shutters.push(box(1.44*s,1.19,2.218,1.57,2.21,0.063));
    for(let i=0;i<21;i++)ribs.push(box(1.44*s,0.16+i*0.104,2.256,1.57,0.014,0.024));
    for(let k=0;k<2;k++)shutters.push(box(s*3.225,1.792,-0.85+k*1.71,0.066,0.77,1.21));
  }
  add(hut,"hut-roof",roof,stone);add(hut,"hut-doors",shutters,pane);add(hut,"hut-ribs",ribs,M.galvIron);
  const fringe=[[-229.33,-6.49],[-213.02,-12.64],[-198.32,-17.78],[-194,-17.26],[-199.38,-14.18],
    [-205,-11.92],[-206.29,-9.42],[-214.99,-8.11],[-217.69,-6.23],[-227.33,-4.82]];
  land("west-duckweed",flatPoly(fringe,-1.872,-1.833,3.88),paint("duckweed","#7b9842",LAK("woodland_grass.png")));
  const trees=group(ctx,"library-trees",root);
  const leaf=getFloraCardMats(ctx,"broadleaf"), bush=getFloraCardMats(ctx,"shrub");
  const trunks=[],crowns=[],vine=[],dark=[];
  const branch=(points,r,n=3)=>trunks.push(tube(points,r,n));
  const tuft=(bin,x,y,z,w,h,d,cards=11)=>bin.push(makeLeafCardCluster(x,y,z,w,h,d,{cards,rng,droop:bin===vine}));
  // L04/05/23、U392：东侧树梢向西南偏，西面王椰由湖区保留，椰树旁另有落叶树。
  const pine=y=>[-175.06-0.049*y-0.0081*y*y,y,-16.55+0.124*y];
  for(let i=0;i<15;i++)branch([pine(i+0.083),pine(i+1.1)],0.245-i*0.013,1);
  for(let i=0;i<16;i++){
    const [x,y,z]=pine(3.36+i*0.752);
    const reach=1.69-0.083*i;
    for(let j=0;j<7;j++){
      const a=j*0.898+i*0.54,d=reach*(0.61+0.47*rng());
      const dx=Math.cos(a)*d,dz=Math.sin(a)*d;
      branch([[x,y,z],[x+dx*0.63,y-0.09,z+dz*0.63],[x+dx,y+0.29,z+dz]],0.033-i*0.0013);
      for(const t of [0.35,0.74,1]){
        tuft(crowns,x+dx*t,y+0.36*t*t,z+dz*t,0.152+reach*0.174,0.24+0.11*rng(),0.16+reach*0.184,5);
      }
    }
  }
  tuft(crowns,...pine(15.07),0.29,0.57,0.29,9);
  branch([[-185.39,0.057,-14.56],[-185.91,1.55,-14.72],[-185.26,4.5,-14.47],[-185.46,9.72,-14.98]],0.151,8);
  for(let i=0;i<9;i++){
    const a=i*2.41,dx=Math.cos(a),dz=Math.sin(a),h=i*0.69+3.42;
    const start=[-185.4,h,-14.62],end=[-185.4+dx*2.14,h+1.39,-14.62+dz*2.14];
    branch([start,[-185.37+dx,h+0.36,-14.66+dz],end],0.056);
    for(let k=-2;k<=2;k++)branch([end,[end[0]+dx*0.63+dz*k*0.353,end[1]+0.85+rng(),end[2]+dz*0.77-dx*k*0.341]],0.017);
  }
  land("palm-stump",tx(new THREE.CylinderGeometry(0.138,0.226,8.67,10),-178.832,4.446,-12.41,0.024,0,0.052),M.bark);
  for(let k=0;k<16;k++)branch([[-183.41,1.19,-17.65],[-184.19+0.21*rng(),0.64,-16.83],[-185.11+rng(),0.129,-15.91+rng()]],0.024);
  // U410/412 北岸的两株大树冠在行道上方相接，间有较矮的阔叶树。
  const specimens=[
    [-167.42,-44.35,12.6,6.64,-0.82,0.56],[-161.79,-44.61,11.7,5.37,0.97,-0.41],
    [-155.4,-45.06,9.4,3.83,-0.65,0.85],[-148.92,-46.67,12.54,5.84,1.55,-0.59],
    [-142.73,-47.33,11.1,5.64,0.15,0.8],[-134.45,-48.72,9.76,4.12,-1.28,-0.58],
    [-190.92,-35.68,9.47,4.77,-0.67,0.79],[-188.98,-46.73,8.87,3.76,1.15,-0.04],
    [-168.43,-55.15,7.7,3.43,0.73,0.57],[-158.67,-53.89,8.17,3.62,-0.18,0.13],
    [-146.24,-58.66,9.94,4.89,0.57,0.64],[-137.62,-60.04,7.75,3.08,-0.14,-0.59],
    [-186.92,-12.06,8.64,3.77,0.36,0.86],[-190.24,-18.08,6.83,3.22,-0.42,0.42],
    [-202.81,-24.62,7.85,4.07,-0.8,0.91],[-212.72,-19.29,6.68,3.48,0.87,-0.73],
    [-223.51,-15.72,4.78,1.71,0.33,0.12],[-234.9,-18.93,9.43,4.9,-0.77,0.72],
    [-239.12,-12.2,7.91,3.3,0.12,-1.22],[-237.73,-26.97,11.7,5.16,1.25,-0.11],
    [-248.05,-8.6,8.27,3.68,0.32,0.57],[-241.31,9.56,9.16,4.45,-0.64,0.15],
    [-235.67,23.78,10.51,4.73,0.57,-0.33],[-227.84,33.73,10.59,5.17,-0.17,-0.61],
  ];
  buildBroadleafBatch(ctx,trees,"library-broadleaf",specimens.map(([x,z,h,crownR,leanX,leanZ],i)=>
    ({x,z,h,crownR,leanX,leanZ,baseY:0.034,seed:13031+47*i})),{treeBarkDark:M.bark});
  for(const [x,z,h,w] of [[-184.88,-17.04,0.75,1.62],[-178.24,-19.4,0.76,1.11],[-177,-16.5,1.21,1.89],
    [-178.18,-12.93,1.39,1.26],[-183.25,-11.83,1.14,1.65],[-185.87,-10.58,2.17,1.77],
    [-190.21,-16.3,1.29,1.17],[-189.68,-21.4,1.21,1.37],[-173.91,-22.93,2.4,1.17],
    [-177.82,-33.63,0.61,0.64],[-180.38,-33.63,0.42,0.42],[-188.34,-33.62,0.66,1.1]]){
    for(let i=0;i<6;i++){
      const ox=x+Math.cos(i*2.4)*w*0.48,oz=z+Math.sin(i*2.4)*w*0.44;
      const y=h*(0.58+rng()*0.54);
      branch([[x,0.117,z],[ox,y,oz]],0.036);
      tuft(dark,ox,y,oz,w*0.69,h*0.763,w*0.69,13);
    }
  }
  for(const pts of [east,west,libraryBank,[[-238,-4.2],[-221,-10.69],[-202,-17.43],[-194,-20.23]]]){
    for(let i=1;i<pts.length;i++){
      const [x,z]=pts[i-1],[a,b]=pts[i];
      const n=Math.ceil(Math.hypot(a-x,b-z)/0.64);
      for(let k=0;k<n;k++){
        const t=(k+0.48)/n;
        if(rng()<(pts===libraryBank?0.7:0.18)) continue;
        const y=0.25+rng()*0.54;
        tuft(vine,x+(a-x)*t+(pts===east?0.21:0),-0.22,z+(b-z)*t+0.26,0.59,y,0.61,13);
      }
    }
  }
  for(let i=0;i<66;i++){
    const x=-236+rng()*39,z=-4.92-(x+236)*0.359-rng()*4.7;
    tuft(dark,x,0.23+rng()*0.53,z,0.59+rng(),0.37+rng()*0.72,0.64+rng(),11);
  }
  for(const x of [-172.58,-172.24])for(let i=0;i<7;i++)tuft(vine,x,-0.34,-29.52+0.17*i,0.76,0.93,0.69,12);
  add(trees,"library-stems",trunks,M.bark);add(trees,"library-pine",crowns,leaf.dark);
  add(trees,"library-shrubs",dark,bush.dark);add(trees,"library-trailing-plants",vine,bush.mid);
  return {library:1,broadleaf:specimens.length};
}
