// tools/scene/regions/grove-dongpo-lake.mjs
// 小树林 + 东坡湖（含荷花池、相连南湖、荷风拂柳亭/湖心亭、田汉亭、音乐亭、
// 东坡亭、扁舟亭、苏轼坐像、东坡石拱桥、柳堤、图书馆绿荫长堤、沙坑健身区、
// 荷花池文化长廊墙、南岸红雕塑）1:1 实拍重构模块
import path from "node:path";
import { libraryBank } from "../lib/library-shore.mjs";
import {terraceBank,terraceTrees,terraceY} from "../lib/lotus-terrace.mjs";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { G, material, addPart, group, flipUV } from "../lib/glb.mjs";
import {
  makeRng, mergeGeos, organicFoliageGeo,
  buildRoyalPalmBatch, buildBroadleafBatch,
  makeLeafCardCluster, getFloraCardMats,
} from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FLR = (n) => path.resolve(HERE, "../assets/flora", n);
const LAK = (n) => path.resolve(HERE, "../assets/lake", n);
const COR = (n) => path.resolve(HERE, "../assets/corridor", n);
const DRM = (n) => path.resolve(HERE, "../assets/dorms", n);

export const REGION = {
  id: "grove-dongpo-lake",
  anchor: [0, 0, 0],
  rotationDeg: 0,
  removeNodes: [
    "music-pavilion",
    "round-pavilion-entry",
    "tianhan-pavilion",
    "grove-fixtures",
    "lake-grove",
    "grove-link",
    "fitness-ground",
    "pond-pavilion",
    "hefeng-entry",
    "pond-link",
    "library-path",
    "pavilion-path",
    "dongpo",
    "bianzhou",
    "dongpo-fixtures",
    "sushi-statue",
    "dongpo-entry",
    "dongpo-forecourt",
    "dongpo-bridge",
    "dongpo-shore-correction",
    "dongpo-surroundings",
    "lake-east",
  ],
  legacyEdits: [],
  // 清除会盖住下沉路的旧地坪。南口只重铺主路西端的汇入区。
  groundCuts: [
    {nodes:["terrain"],box:[-128.55,-124.07,-54.6,-40]},
    {nodes:["terrain"],box:[-132,-123.9,-45.45,-39.5]},
    {nodes:["terrain"],box:[-109,-92.8,91.49,99.01]},
    {nodes:["sou-ew-road-conc","sou-ew-road-yline"],box:[-98.1,-92.8,91.48,99.02],removeEndCap:true},
  ],
  legacyClips: [
    // 裁剪旧湖水、旧岸石、旧林地与旧草坪（含 courtyard-natural-grass，保留中山图书馆本体及北侧/西侧建筑区）
    { node: "terrain", materials: ["water", "stone"], box: [-246.0, -98.0, -52.0, 175.0, -1.5, 2.0] },
    { node: "terrain", materials: ["ground-woodland", "ground-grass", "ground-aggregate", "courtyard-natural-grass"], box: [-198.0, -90.0, -68.0, 175.0, -1.5, 2.0] },
    { node: "terrain", materials: ["ground-woodland", "ground-grass", "ground-aggregate", "courtyard-natural-grass"], box: [-98.0, -44.0, 92.0, 145.0, -1.5, 2.0] },
    // 裁剪南湖、东坡湖水域、下沉环湖路（含荷花池南缘及红墙南侧浮空混凝土三角）及图书馆南沿旧混凝土底板
    { node: "terrain", materials: ["ground-concrete", "ground-grey-pavers"], box: [-202.0, -108.0, 106.0, 172.0, -1.5, 1.0] },
    { node: "terrain", materials: ["ground-concrete"], box: [-198.0, -90.0, -56.0, 165.0, -1.5, 0.05] },
    { node: "terrain", materials: ["ground-concrete"], box: [-92.0, -87.0, 52.0, 57.0, -0.20, -0.02] },
    { node: "terrain", materials: ["ground-concrete"], box: [-195.0, -133.5, -24.0, 96.0, -1.5, -0.02] },
    { node: "terrain", materials: ["ground-concrete", "ground-grey-pavers"], box: [-192.0, -165.0, -21.0, -2.0, -1.5, 0.08] },
    { node: "campus-edge-transition", box: [-205.0, -44.0, -68.0, 175.0, -1.5, 1.5] },
    { node: "entrance", box: [-185.0, -92.0, 84.0, 124.0, -0.5, 4.0] },
    { node: "cross", box: [-110.0, -92.0, 54.0, 64.0, -0.5, 4.0] },
    // 裁剪该区域的旧假树、旧绿篱、旧地被、旧零碎路面与树池
    { node: "planting", box: [-188.0, -91.5, -68.0, 165.0, -1.5, 32.0] },
    { node: "planting", box: [-92.0, -70.0, -66.0, -44.0, -1.5, 32.0] },
    { node: "landscape-details", box: [-190.0, -91.5, -68.0, 165.0, -1.5, 6.0] },
    { node: "plant-audit-groundcover", box: [-190.0, -91.5, -68.0, 165.0, -1.5, 4.0] },
    { node: "ground-audit-roadside", box: [-190.0, -91.5, -68.0, 165.0, -1.5, 4.0] },
    { node: "ground-audit-details", box: [-188.0, -90.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "tree-pits", box: [-188.0, -92.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "natural-root-beds", box: [-188.0, -92.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "raised-curbs", box: [-188.0, -90.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "raised-walkways", box: [-188.0, -90.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "graded-planting-ground", box: [-188.0, -90.0, -66.0, 130.0, -1.5, 4.0] },
    { node: "campus-edge-greenery", box: [-195.0, -44.0, 92.0, 175.0, -1.5, 25.0] },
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
  return geo;
}

function tx(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")),
    new THREE.Vector3(sx, sy, sz),
  );
  g.applyMatrix4(m);
  return g;
}

// 2D 多边形水平挤出成板（顺/逆时针均可，自动世界 UV）
function flatPoly(ptsXZ, yBot, yTop, uvScale = 4, holes = []) {
  const shape = new THREE.Shape();
  ptsXZ.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  for(const hole of holes)shape.holes.push(new THREE.Path(hole.map(([x,z])=>new THREE.Vector2(x,-z))));
  const h = yTop - yBot;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBot, 0);
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / uvScale, pos.getZ(i) / uvScale);
  }
  geo.computeVertexNormals();
  return geo;
}

// 环道用一个带内孔的连续铺装面，避免多个平铺圆盘在转角闪烁。
function pavedRing(x,z,r,width,bottom,top,scale){
  const circle=radius=>Array.from({length:72},(_,i)=>{
    const a=i*Math.PI/36;
    return [x+Math.cos(a)*radius,z+Math.sin(a)*radius];
  });
  return flatPoly(circle(r+width/2),bottom,top,scale,[circle(r-width/2).reverse()]);
}

// 302、305：低处可透过竹竿看见栏杆，叶子在上部沿分枝展开。
function bambooThicket(cx,base,cz){
  const random=makeRng(302305);
  function batch(){
    const pos=[],rgb=[],index=[];
    return {
      vertex(x,y,z,r,g,b){
        rgb.push(r,g,b);
        return pos.push(x,y,z)/3-1;
      },
      quad(a,b,c,d){index.push(a,b,c,b,d,c);},
      finish(){
        const geo=new THREE.BufferGeometry();
        geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
        geo.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
        geo.setIndex(index);
        geo.computeVertexNormals();
        return geo;
      }
    };
  }
  const stems=batch(),leaves=batch();
  function spray(x,y,z,angle,length,shade){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    let prev;
    for(let j=0;j<=9;j++){
      const t=j/9,r=length*t,h=y+.42*r-.32*r*t;
      const u=x+dx*r,v=z+dz*r,w=.013-.011*t;
      const k=leaves.vertex(u-dz*w,h,v+dx*w,.061,.089,.018);
      leaves.vertex(u+dz*w,h,v-dx*w,.12,.16,.031);
      if(j)leaves.quad(prev,prev+1,k,k+1);
      prev=k;
      if(j<2)continue;
      const a=angle+(j%2?1:-1)*(.43+.48*random()),l=.17+.21*random();
      const sx=Math.cos(a),sz=Math.sin(a),drop=.11+.27*random();
      const f=shade*(.71+.47*random()),dry=random()<.036;
      for(let i=0;i<=3;i++){
        const s=i/3,half=.002+.026*Math.sin(s*Math.PI);
        const gain=f*(.66+.55*s);
        for(const side of [-1,1]){
          const b=leaves.vertex(u+sx*s*l-side*sz*half,h+.14*s-drop*s*s+side*.25*half,
            v+sz*s*l+side*sx*half,(dry?.29:.073)*gain,(dry?.204:.202)*gain,.032*gain);
          if(i&&side===1)leaves.quad(b-3,b-2,b-1,b);
        }
      }
    }
  }
  for(let group=0;group<7;group++){
    const a=group*2.4,dist=group?1.43+.56*random():0;
    const gx=cx+Math.cos(a)*dist,gz=cz+Math.sin(a)*dist;
    for(let j=0;j<6;j++){
      const az=j*2.4+a,dx=Math.cos(az),dz=Math.sin(az),reach=.4+random()*1.35;
      const h=4.68+random()*3.64,r=.031+.025*random(),count=Math.ceil(h/.47);
      const tone=.61+random()*.62,old=random()<.18;
      let prev;
      function ring(t,scale,light){
        const width=r*scale*(1-.73*t),f=light*tone*(.61+.53*t);
        const d=.19+.05*j+reach*t*(.54+.46*t);
        const x=gx+dx*d,y=base+h*t,z=gz+dz*d;
        let first;
        for(let n=0;n<7;n++){
          const ang=n*2*Math.PI/7;
          const k=stems.vertex(x+width*Math.cos(ang),y,z+width*Math.sin(ang),
            f*(old?.24:.115),f*(old?.183:.176),f*.043);
          if(!n)first=k;
          if(prev!==undefined)stems.quad(prev+n,first+n,prev+(n+1)%7,first+(n+1)%7);
        }
        prev=first;
        if(t>.38&&scale===1&&random()<.78){
          const dir=az+t*13.9,len=.42+random()*.65;
          spray(x,y,z,dir,len,tone);
          spray(x,y,z,dir+1.08,len*.83,tone*.9);
        }
      }
      ring(0,1,1);
      for(let n=1;n<=count;n++){
        const t=n/count;
        ring(t-.032/h,1.04,.76);
        ring(t-.017/h,1.17,1.47);
        ring(t,1,1);
      }
    }
  }
  return {stems:stems.finish(),leaves:leaves.finish()};
}

// Catmull-Rom 样条平滑采样（把折线变成丝滑自然曲线）
function sampleSplineXZ(ctrlPts, segments = 36) {
  const v3 = ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(v3, false, "centripetal", 0.5);
  const out = [];
  for (let i = 0; i <= segments; i++) {
    const p = curve.getPoint(i / segments);
    out.push([p.x, p.z]);
  }
  return out;
}

// 沿平滑样条生成整块无缝、可调宽度的水密多边形板（彻底杜绝方块拼折线产生的锯齿、破损和重叠闪烁）
function smoothStripPoly(pts, halfWidthOrFn, yBot, yTop, uvScale = 4.0) {
  const left = [], right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len, nz = -dx / len;
    const t = n > 1 ? i / (n - 1) : 0;
    const hw = typeof halfWidthOrFn === "function" ? halfWidthOrFn(t, i) : halfWidthOrFn;
    left.push([pts[i][0] - nx * hw, pts[i][1] - nz * hw]);
    right.push([pts[i][0] + nx * hw, pts[i][1] + nz * hw]);
  }
  return flatPoly([...left, ...right.reverse()], yBot, yTop, uvScale);
}

// 沿平滑样条生成可随纵坡连续升降的水密道路/挡墙/护岸带（顶面世界 UV、侧面按弧长与高度真实贴砖石 UV、锐利硬边法线）
function slopedStripGeo(pts, halfWidthOrFn, yBotFn, yTopFn, uvScaleU = 4.0, uvScaleV = 1.2) {
  const n = pts.length;
  const L = [], R = [], yB = [], yT = [], dists = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    dists.push(acc);
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len, nz = -dx / len;
    const t = n > 1 ? i / (n - 1) : 0;
    const hw = typeof halfWidthOrFn === "function" ? halfWidthOrFn(t, i) : halfWidthOrFn;
    L.push([pts[i][0] - nx * hw, pts[i][1] - nz * hw]);
    R.push([pts[i][0] + nx * hw, pts[i][1] + nz * hw]);
    yB.push(typeof yBotFn === "function" ? yBotFn(pts[i], t, i) : yBotFn);
    yT.push(typeof yTopFn === "function" ? yTopFn(pts[i], t, i) : yTopFn);
  }
  const pos = [], uv = [], idx = [];
  function pushQuad(p0, p1, p2, p3, u0, u1, u2, u3) {
    const base = pos.length / 3;
    pos.push(...p0, ...p1, ...p2, ...p3);
    uv.push(...u0, ...u1, ...u2, ...u3);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  for (let i = 0; i < n - 1; i++) {
    const lt0 = [L[i][0], yT[i], L[i][1]], lt1 = [L[i + 1][0], yT[i + 1], L[i + 1][1]];
    const rt0 = [R[i][0], yT[i], R[i][1]], rt1 = [R[i + 1][0], yT[i + 1], R[i + 1][1]];
    const lb0 = [L[i][0], yB[i], L[i][1]], lb1 = [L[i + 1][0], yB[i + 1], L[i + 1][1]];
    const rb0 = [R[i][0], yB[i], R[i][1]], rb1 = [R[i + 1][0], yB[i + 1], R[i + 1][1]];
    // 顶面（+Y）
    pushQuad(lt0, lt1, rt1, rt0,
      [L[i][0] / uvScaleU, L[i][1] / uvScaleU], [L[i + 1][0] / uvScaleU, L[i + 1][1] / uvScaleU],
      [R[i + 1][0] / uvScaleU, R[i + 1][1] / uvScaleU], [R[i][0] / uvScaleU, R[i][1] / uvScaleU]);
    // 左侧面（-N 外法线，沿弧长与高度贴图）
    pushQuad(lt0, lb0, lb1, lt1,
      [dists[i] / uvScaleU, yT[i] / uvScaleV], [dists[i] / uvScaleU, yB[i] / uvScaleV],
      [dists[i + 1] / uvScaleU, yB[i + 1] / uvScaleV], [dists[i + 1] / uvScaleU, yT[i + 1] / uvScaleV]);
    // 右侧面（+N 外法线）
    pushQuad(rt0, rt1, rb1, rb0,
      [dists[i] / uvScaleU, yT[i] / uvScaleV], [dists[i + 1] / uvScaleU, yT[i + 1] / uvScaleV],
      [dists[i + 1] / uvScaleU, yB[i + 1] / uvScaleV], [dists[i] / uvScaleU, yB[i] / uvScaleV]);
  }
  // 首尾端面封口
  pushQuad([L[0][0], yT[0], L[0][1]], [R[0][0], yT[0], R[0][1]], [R[0][0], yB[0], R[0][1]], [L[0][0], yB[0], L[0][1]],
    [0, yT[0] / uvScaleV], [1, yT[0] / uvScaleV], [1, yB[0] / uvScaleV], [0, yB[0] / uvScaleV]);
  const e = n - 1;
  pushQuad([R[e][0], yT[e], R[e][1]], [L[e][0], yT[e], L[e][1]], [L[e][0], yB[e], L[e][1]], [R[e][0], yB[e], R[e][1]],
    [0, yT[e] / uvScaleV], [1, yT[e] / uvScaleV], [1, yB[e] / uvScaleV], [0, yB[e] / uvScaleV]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 沿折线两侧（side = +1 右 / -1 左）生成连续墙体/护岸/绿篱
function offsetPolyline(pts, offset) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    let nx = 0, nz = 0;
    if (i > 0) {
      const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
      const l = Math.hypot(dx, dz) || 1;
      nx += dz / l; nz += -dx / l;
    }
    if (i < pts.length - 1) {
      const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dz) || 1;
      nx += dz / l; nz += -dx / l;
    }
    const nl = Math.hypot(nx, nz) || 1;
    out.push([pts[i][0] + (nx / nl) * offset, pts[i][1] + (nz / nl) * offset]);
  }
  return out;
}

function wallAlong(pts, thick, yBot, yTop, tileU = 2.0, tileV = 1.2) {
  const geos = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ang = Math.atan2(dx, dz);
    const b = worldBox(thick, yTop - yBot, len + thick * 0.5, tileU, tileV);
    geos.push(tx(b, (x0 + x1) * 0.5, (yBot + yTop) * 0.5, (z0 + z1) * 0.5, 0, ang, 0));
  }
  return geos;
}

// 六角/八角攒尖起翘亭顶（带曲率檐翘）
function curvedConicalRoof(sides, rEave, yEave, yPeak, dropCurl = 0.22, rings = 8) {
  const pos = [], uv = [], idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0=顶 1=檐
    const rad = rEave * Math.pow(t, 0.96);
    // 内凹弧线，接近檐口微翘
    const yCurve = yPeak - (yPeak - yEave) * (1 - Math.pow(1 - t, 1.55));
    const curl = t > 0.78 ? dropCurl * Math.pow((t - 0.78) / 0.22, 2) : 0;
    const y = yCurve + curl;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      // 角部额外微微起翘
      const cornerLift = (sides===6 && t > 0.75) ? 0.14 * Math.pow((t - 0.75) / 0.25, 2) : 0;
      pos.push(Math.cos(a) * rad, y + cornerLift, Math.sin(a) * rad);
      uv.push((s / sides) * sides, t);
    }
  }
  const stride = sides + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if(r) idx.push(a,b,c);
      idx.push(b,d,c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 带真实半圆拱洞的墙体（用 Shape 挖出半圆拱券再挤出，世界 UV）
function archedWall(w, h, archW, archTopY, thick, uvScale = 2.5) {
  const sh = new THREE.Shape();
  const hw = w * 0.5;
  const ahw = archW * 0.5;
  const springY = Math.max(0.1, archTopY - ahw);
  sh.moveTo(-hw, 0);
  sh.lineTo(-ahw, 0);
  sh.lineTo(-ahw, springY);
  sh.absarc(0, springY, ahw, Math.PI, 0, true);
  sh.lineTo(ahw, 0);
  sh.lineTo(hw, 0);
  sh.lineTo(hw, h);
  sh.lineTo(-hw, h);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 14 });
  g.translate(0, 0, -thick * 0.5);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / uvScale, 1 - pos.getY(i) / uvScale);
  }
  g.computeVertexNormals();
  return g;
}

// 简单双面标牌盒子（自动翻转 V 轴使文字正向显示）
function makeSignBox(w, h, d) {
  return flipUV(new THREE.BoxGeometry(w, h, d), { v: true });
}

// 本地快捷包装：把 (rx, ry, rz, rng, x, y, z) 转成焊接平滑的 organicFoliageGeo
function blob(rx, ry, rz, rng, x, y, z) {
  const big = Math.max(rx, rz) >= 1.15;
  return organicFoliageGeo(1.0, {
    x, y, z, scaleX: rx, scaleY: ry, scaleZ: rz,
    amp: 0.22, seed: Math.floor(rng() * 1e6), detail: big ? 2 : 1,
  });
}

// 点在多边形内判定（用于荷花池和森林均匀布种）
function pointInPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    const inter = ((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi);
    if (inter) inside = !inside;
  }
  return inside;
}

export function build(doc, ctx, root) {
  const rng = makeRng(202607);

  // ---------------- 阳光校准材质库（全部使用 map: 正确绑定贴图） ----------------
  const M = {
    water: material(ctx, "lake-water", {
      map: LAK("dongpo_water.png"),
      color: "#9cb6a0",
      roughness: 0.24,
      metalness: 0.08,
      doubleSided: true,
    }),
    lakeBed: material(ctx, "lake-bed", { color: "#4e6452", roughness: 0.98 }),
    concrete: material(ctx, "lake-concrete", {
      map: COR("concrete_slab.jpg"),
      normalMap: COR("concrete_slab_normal.jpg"),
      normalScale: 0.72,
      roughnessMap: COR("concrete_slab_roughness.jpg"),
      color: "#bcbab3",
      roughness: 1.0,
    }),
    roadYellow: material(ctx, "lake-road-yellow", { color: "#dec05c", roughness: 0.86 }),
    roadCurb: material(ctx, "lake-road-curb", {
      map: COR("road_curb_stone.jpg"),
      normalMap: COR("road_curb_stone_normal.jpg"),
      normalScale: 0.75,
      color: "#e6e4de",
      roughness: 0.88,
    }),
    courtyardTile: material(ctx, "dp-courtyard-tile", {
      map: LAK("courtyard_stone_tile.jpg"),
      normalMap: LAK("courtyard_stone_tile_normal.jpg"),
      normalScale: 0.85,
      roughnessMap: LAK("courtyard_stone_tile_roughness.jpg"),
      color: "#eeeae2",
      roughness: 1.0,
    }),
    grassBlockStone: material(ctx, "dp-grass-block-stone", {
      map: DRM("grass_block_paver.jpg"),
      normalMap: DRM("grass_block_paver_normal.jpg"),
      normalScale: 0.85,
      color: "#e6e4dc",
      roughness: 0.90,
    }),
    groveEarth: material(ctx, "grove-earth", {
      map: LAK("sand_pit.png"),
      color: "#ac9c8e",
      roughness: 0.95,
    }),
    groveGrass: material(ctx, "grove-grass", {
      map: LAK("woodland_grass.png"),
      color: "#eef2e6",
      roughness: 0.93,
    }),
    retainingRedCap: material(ctx, "retaining-red-cap", {
      map: LAK("retaining_cap_red.png"),
      color: "#f4eae2",
      roughness: 0.88,
    }),
    pebble: material(ctx, "grove-pebble", {
      map: LAK("pebble_path.png"),
      color: "#f2efe8",
      roughness: 0.9,
    }),
    hexPaver: material(ctx, "grove-hex", {
      map: LAK("hex_pavers.png"),
      color: "#ecece6",
      roughness: 0.9,
    }),
    plazaTile: material(ctx, "grove-plaza-tile", {
      map: LAK("plaza_concentric_tile.png"),
      color: "#f2ead0",
      roughness: 0.88,
    }),
    terrazzo: material(ctx, "willow-terrazzo", {
      map: LAK("terrazzo_diamond.jpg"),
      normalMap: LAK("terrazzo_diamond_normal.jpg"),
      normalScale: 0.70,
      roughnessMap: LAK("terrazzo_diamond_roughness.jpg"),
      color: "#f2efe9",
      roughness: 1.0,
    }),
    rubble: material(ctx, "lake-rubble", {
      map: LAK("rubble_wall.png"),
      color: "#e6e2da",
      roughness: 0.94,
    }),
    brickRev: material(ctx, "lake-brick-rev", {
      map: LAK("brick_revetment.png"),
      color: "#e8e4dc",
      roughness: 0.92,
    }),
    mosaicPier: material(ctx, "lake-mosaic-pier", {
      map: LAK("mosaic_pier.png"),
      color: "#f2f4ee",
      roughness: 0.75,
    }),
    stoneLight: material(ctx, "lake-stone-light", { color: "#d6d4cc", roughness: 0.88 }),
    stoneMid: material(ctx, "lake-stone-mid", { color: "#b6b4ac", roughness: 0.9 }),
    stoneDark: material(ctx, "lake-stone-dark", { color: "#787a76", roughness: 0.92 }),
    sand: material(ctx, "grove-sand", {
      map: LAK("sand_pit.png"),
      color: "#f4ecdc",
      roughness: 0.96,
    }),
    whitePlaster: material(ctx, "lake-white-plaster", {
      color: "#e8e6e0",
      roughness: 0.86,
      emissive: "#2c2e2c",
    }),
    soffitWhite: material(ctx, "lake-soffit-white", {
      color: "#ecece6",
      roughness: 0.86,
      emissive: "#383a36",
      doubleSided: true,
    }),
    pavilionRed: material(ctx, "pavilion-red", { color: "#b45c54", roughness: 0.82 }),
    railRed: material(ctx, "lake-rail-red", { color: "#9c4840", roughness: 0.76 }),
    balusterOchre: material(ctx, "lake-baluster-ochre", { color: "#ca843c", roughness: 0.65 }),
    bambooGold: material(ctx, "tianhan-bamboo-gold", { color: "#d89c36", roughness: 0.58 }),
    musicPink: material(ctx, "music-pink", { map:COR("old_grey_plaster.png"),color: "#fca5a8", roughness: 0.85 }),
    musicCream: material(ctx, "music-cream", { color: "#e6d8cc", roughness: 0.86 }),
    musicRoof: material(ctx, "music-roof", {
      map: LAK("music_roof_tile.png"),
      color: "#dce8dc",
      roughness: 0.76,
      doubleSided: true,
    }),
    musicTable: material(ctx, "music-table", {
      map: LAK("music_mosaic_table.png"),
      color: "#f0f2ec",
      roughness: 0.72,
    }),
    tianhanRoof: material(ctx, "tianhan-roof", {
      map: LAK("tianhan_roof_tile.png"),
      color: "#f6d884",
      roughness: 0.52,
      doubleSided: true,
    }),
    hefengRoof: material(ctx, "hefeng-roof", {
      map: LAK("hefeng_roof_tile.png"),
      color: "#ebd29c",
      roughness: 0.65,
      doubleSided: true,
    }),
    glazeGreen: material(ctx, "glaze-green", { color: "#4e946c", roughness: 0.48 }),
    glazeGold: material(ctx, "glaze-gold", { color: "#dfb040", roughness: 0.44 }),
    glazeRed: material(ctx, "glaze-red", { color: "#aa4842", roughness: 0.54 }),
    darkGreenMetal: material(ctx, "dark-green-metal", { color: "#3e6250", roughness: 0.6 }),
    darkLamp: material(ctx, "lamp-iron", { color: "#4e5256", roughness: 0.52, metalness: 0.35 }),
    lampGlass: material(ctx, "lamp-glass", { color: "#f6f4e6", emissive: "#565442", roughness: 0.3 }),
    steel: material(ctx, "lake-steel", { color: "#c2c6c8", roughness: 0.38, metalness: 0.65 }),
    pipeBrown: material(ctx, "fitness-pipe", { color: "#765c4e", roughness: 0.62, metalness: 0.3 }),
    woodBrown: material(ctx, "lake-wood-brown", { color: "#7c5646", roughness: 0.84 }),
    // 东坡亭 & 扁舟亭 & 石拱桥 1:1 精细古建材质
    dongpoRoof: material(ctx, "dongpo-roof", {
      map: LAK("dongpo_roof_detailed.png"),
      color: "#f4f2ee",
      roughness: 0.76,
      doubleSided: true,
    }),
    dongpoRidge: material(ctx, "dongpo-ridge", {
      map: LAK("dongpo_ridge_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#f6f6f2",
      roughness: 0.78,
    }),
    dongpoGableRed: material(ctx, "dongpo-gable-red", { color: "#b4564c", roughness: 0.80 }),
    dongpoInnerRose: material(ctx, "dongpo-inner-rose", { color: "#e4c8be", roughness: 0.86, emissive: "#2c221e" }),
    dongpoDado: material(ctx, "dongpo-dado", { map:LAK("../corridor/old_grey_plaster.png"),color: "#605e5c", roughness: 0.88 }),
    dongpoFloorRed: material(ctx, "dongpo-floor-red", { color: "#b88a78", roughness: 0.84 }),
    dongpoTimber: material(ctx, "dongpo-timber", { color: "#684838", roughness: 0.86 }),
    dongpoMirror: material(ctx, "dongpo-mirror", { color: "#cfe0e2", roughness: 0.16, metalness: 0.55 }),
    dongpoLattice: material(ctx, "dongpo-lattice", {
      map: LAK("dongpo_lattice_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#f4ebe6",
      roughness: 0.82,
    }),
    dongpoStele: material(ctx, "dongpo-stele", {
      map: LAK("dongpo_stele_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#edf2f0",
      roughness: 0.84,
    }),
    dongpoPortrait: material(ctx, "dongpo-portrait", {
      map: LAK("dongpo_portrait_shrine.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#eef0ec",
      roughness: 0.82,
    }),
    dongpoPlaque: material(ctx, "dongpo-plaque", {
      map: LAK("dongpo_plaque_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#ffffff",
      emissive: "#282216",
      roughness: 0.56,
    }),
    dongpoEduStele: material(ctx, "dongpo-edu-stele", {
      map: LAK("dongpo_edu_stele.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#ffffff",
      roughness: 0.42,
      metalness: 0.12,
    }),
    bianzhouWall: material(ctx, "bianzhou-wall", {
      map: LAK("bianzhou_wall_detailed.png"),
      color: "#f8f0d4",
      roughness: 0.84,
    }),
    bianzhouTrim: material(ctx, "bianzhou-trim", { color: "#e8d29c", roughness: 0.78 }),
    bianzhouRoof: material(ctx, "bianzhou-roof", {
      map: LAK("bianzhou_roof_tile.png"),
      color: "#d8dce0",
      roughness: 0.78,
      doubleSided: true,
    }),
    bianzhouBase: material(ctx, "bianzhou-base", { color: "#b66854", roughness: 0.86 }),
    bianzhouDoor: material(ctx, "bianzhou-door", {
      map: LAK("bianzhou_door_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#edf8f4",
      roughness: 0.62,
    }),
    bianzhouPlaque: material(ctx, "bianzhou-plaque", {
      map: LAK("bianzhou_plaque_detailed.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#ffffff",
      roughness: 0.56,
    }),
    bianzhouTourist: material(ctx, "bianzhou-tourist", {
      map: LAK("bianzhou_tourist_sign.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#ffffff",
      roughness: 0.54,
    }),
    bianzhouNotice: material(ctx, "bianzhou-notice", {
      map: LAK("bianzhou_notice_sign.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#ffffff",
      roughness: 0.58,
    }),
    bridgeRubble: material(ctx, "bridge-rubble-det", {
      map: LAK("bridge_rubble_detailed.png"),
      color: "#dcdad2",
      roughness: 0.90,
    }),
    bridgePanel: material(ctx, "bridge-panel-carved", {
      map: LAK("bridge_panel_carved.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#eef0ec",
      roughness: 0.80,
    }),
    bridgeVoussoir: material(ctx, "bridge-voussoir", { color: "#c2c6c0", roughness: 0.82 }),
    grassBlockWhite: material(ctx, "grass-block-white", {
      map: LAK("grass_block_white.jpg"),
      normalMap: LAK("grass_block_white_normal.jpg"),
      normalScale: 0.85,
      color: "#f2f4ee",
      roughness: 0.88,
    }),
    duckweedGreen: material(ctx, "duckweed-green", { color: "#76b45a", roughness: 0.86 }),
    sushiWhite: material(ctx, "sushi-marble", { color: "#f0f2ee", roughness: 0.62, emissive: "#222422" }),
    // 牌匾与宣传牌材质（全部 CLAMP_TO_EDGE + map:）
    tianhanPlaque: material(ctx, "tianhan-plaque", { map: LAK("tianhan_plaque.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.62 }),
    tianhanStele: material(ctx, "tianhan-stele", { map: LAK("tianhan_stele.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.88 }),
    hefengPlaque: material(ctx, "hefeng-plaque", { map: LAK("hefeng_plaque.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.65 }),
    hefengSafety: material(ctx, "hefeng-safety", { map: LAK("hefeng_safety_sign.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.72 }),
    hefengSixNo: material(ctx, "hefeng-sixno", { map: LAK("hefeng_six_no.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.72 }),
    lakeWarn: material(ctx, "lake-warn", { map: LAK("lake_warn_sign.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.68 }),
    dongpoInfo: material(ctx, "dongpo-info", { map: LAK("dongpo_info_board.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.72 }),
    sushiInfo: material(ctx, "sushi-info", { map: LAK("sushi_info_board.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.72 }),
    heritageStele: material(ctx, "heritage-stele", { map: LAK("dongpo_heritage_stele.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.84 }),
    cultureScroll: material(ctx, "culture-scroll", { map: LAK("culture_wall_scroll.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.86 }),
    redSculp: material(ctx, "red-sculp", { color: "#d6423e", roughness: 0.45 }),
    redSculpGold: material(ctx, "red-sculp-gold", { color: "#f0ca56", roughness: 0.42 }),
    redSculpBase: material(ctx, "red-sculp-base", { map: LAK("red_sculpture_base.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.55 }),
    redSculpTop: material(ctx, "red-sculp-top", { map: LAK("red_sculpture_top.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.52 }),
    blueMap: material(ctx, "campus-blue-map", { map: LAK("campus_map_blue.png"), wrap: "CLAMP_TO_EDGE", roughness: 0.6 }),
    // 植物专用阳光绿材
    bark: material(ctx, "lake-bark", { color: "#786858", roughness: 0.94 }),
    willowBark: material(ctx, "willow-bark", { color: "#685c4e", roughness: 0.95 }),
    palmTrunk: material(ctx, "lake-palm-trunk", { map: COR("../photo-tex/palm_bark.jpg"), color: "#e0e1d8", roughness: .86, wrap: "REPEAT" }),
    leafLush: material(ctx, "lake-leaf-lush", { color: "#589448", roughness: 0.84 }),
    leafBright: material(ctx, "lake-leaf-bright", { color: "#6eae54", roughness: 0.82 }),
    leafGold: material(ctx, "lake-leaf-gold", { color: "#9cb646", roughness: 0.8 }),
    willowLeaf: material(ctx, "willow-leaf", { color: "#74aa56", roughness: 0.82, doubleSided: true }),
    willowLeafDeep: material(ctx, "willow-leaf-deep", { color: "#528a42", roughness: 0.86 }),
    willowCurb: material(ctx, "willow-curb", { map: LAK("willow_curb.png"), color: "#eceae2", roughness: 0.88 }),
    willowFrond: material(ctx, "willow-frond-alpha", {
      map: LAK("willow_frond_alpha.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#f4f8ec",
      roughness: 0.84,
      alphaMode: "MASK",
      doubleSided: true,
    }),
    shrubSpray: material(ctx, "shrub-spray-alpha", {
      map: LAK("shrub_spray_alpha.png"),
      wrap: "CLAMP_TO_EDGE",
      color: "#f0f6e8",
      roughness: 0.84,
      alphaMode: "MASK",
      doubleSided: true,
    }),
    bambooStem: material(ctx, "bamboo-stem", { color: "#96ae54", roughness: 0.68 }),
    hedge: material(ctx, "lake-hedge", { color: "#548a42", roughness: 0.88 }),
    araucaria: material(ctx, "araucaria-leaf", { color: "#4c8446", roughness: 0.84, doubleSided: true }),
    lotusLeaf: material(ctx, "lotus-leaf", {
      map: FLR("lotus_leaf.png"),
      normalMap: FLR("lotus_leaf_normal.png"),
      normalScale: 0.88,
      wrap: "CLAMP_TO_EDGE",
      alphaMode: "MASK",
      alphaCutoff: 0.45,
      color: "#edf5e6",
      roughness: 0.58,
      doubleSided: true,
    }),
    lotusLeafBright: material(ctx, "lotus-leaf-bright", {
      map: FLR("lotus_leaf.png"),
      normalMap: FLR("lotus_leaf_normal.png"),
      normalScale: 0.88,
      wrap: "CLAMP_TO_EDGE",
      alphaMode: "MASK",
      alphaCutoff: 0.45,
      color: "#ffffff",
      roughness: 0.54,
      doubleSided: true,
    }),
    lotusPetal: material(ctx, "lotus-petal", { color: "#f4b8c8", roughness: 0.62, doubleSided: true }),
    lotusBud: material(ctx, "lotus-bud", { color: "#ea8ea8", roughness: 0.58 }),
    lotusCenter: material(ctx, "lotus-center", { color: "#f0d45c", roughness: 0.6 }),
    sidewalkGreyTile: material(ctx, "lake-sidewalk-greytile", {
      map: DRM("grey_sidewalk_tile.jpg"),
      normalMap: DRM("grey_sidewalk_tile_normal.jpg"),
      normalScale: 0.85,
      roughnessMap: DRM("grey_sidewalk_tile_roughness.jpg"),
      color: "#ecebe4",
      roughness: 1.0,
      wrap: "REPEAT",
    }),
  };

  // =========================================================================
  // P050、060、091 与双推车道正视照。六级高差是视觉估计。
  const HIGH_Y = 0.10;
  const ROAD_LOW_Y = -1.22;
  const LAKE_Y = -1.85;
  const BED_Y = -2.10;
  function smoothstep01(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }
  const northMouth=-45.5, southMouth=91.5;
  // 临水段固定标高。两个路口外的接坡独立放样，不在岸线上插值。
  const northGrade=z=>ROAD_LOW_Y+(0.125-ROAD_LOW_Y)*smoothstep01((northMouth-z)/9);
  const southGrade=(x,z)=>{
    // 仅在平台转角一侧提早收坡，临湖路中轴及东半幅保留原接坡。
    const west=smoothstep01((-100.4-x)/3.55);
    const side=Math.max(0,(-102.5-x)/4.1,(x+98.1)/5.3);
    const along=Math.max(0,(z-southMouth)/(7.5-3.25*west));
    return ROAD_LOW_Y+(0.08-ROAD_LOW_Y)*Math.min(1,Math.hypot(side,along));
  };
  function willowY(z) {
    if (z <= 48) return -0.91;
    if (z < 73.0) return -0.91 + (0.08 - (-0.91)) * smoothstep01((z - 48) / 25);
    return 0.08;
  }

  // =========================================================================
  // 1. 东坡湖全域水面 + 湖底 + 相连南湖 + 北西岸护岸裙边 + 1300+ 密实荷花池
  // =========================================================================
  const lakeGrp = group(ctx, "dongpo-lake-water", root);

  // 主东坡湖轮廓（精准包裹原湖区北、西、东、南岸线，以及东坡桥下连通水道）
  const mainLakePoly = [
    ...[...libraryBank].reverse(), [-192.5, -20.8], [-240.0, -3.5],
    [-229.8, 22.8], [-224.8, 31.2], [-218.2, 35.8], [-209.0, 36.4],
    [-203.8, 42.4], [-194.0, 53.5], [-193.5, 74.5], [-193.8, 89.0],
    [-194.6, 115.5], [-182.0, 122.0], [-169.0, 116.5], [-167.0, 102.0],
    [-141.0, 97.5], [-115.0, 93.8], [-100.2, 92.0], [-100.8, 84.0], [-102.5, 74.0],
    [-106.2, 57.7], [-111.5, 45.7], [-117.6, 31.6], [-120.4, 23.6],
    [-122.0, 16.5], [-125.0, 4.3], [-131.2, -12.1], [-131.2, -25.7], [-128.8, -42.5],
  ];
  addPart(ctx, lakeGrp, "main-lake-bed", flatPoly(mainLakePoly, BED_Y - 0.06, BED_Y, 16), M.lakeBed);
  addPart(ctx, lakeGrp, "main-lake-surface", flatPoly(mainLakePoly, LAKE_Y - 0.05, LAKE_Y, 24), M.water);

  // 北岸与西岸（食堂/礼堂/宿舍侧）连续砖石驳岸裙边，严密封闭更低湖盆，杜绝旧岸悬空
  const nwBasinEdge = mainLakePoly.slice(0, libraryBank.length + 11);
  addPart(ctx, lakeGrp, "lake-nw-basin-revetment", mergeGeos(wallAlong(nwBasinEdge, 0.72, BED_Y - 0.04, 0.08, 2.4, 1.0)), M.brickRev);

  // 新增：东坡桥以南的相连南湖（北岸严丝合缝直抵红砖矮墙与文化板报墙驳岸，彻底消除墙后空白三角！）
  const southLakePoly = [
    [-196,114],[-196,139.8],[-177,136.5],[-155,133],[-132,132.1],[-112.5,131.2],
    [-112.5, 103.2], [-131.5, 105.4], [-138.0, 106.6], [-166.0, 114.6], [-173.6, 116.8], [-186.5, 120.5],
  ];
  addPart(ctx, lakeGrp, "south-lake-bed", flatPoly(southLakePoly, BED_Y - 0.06, BED_Y - 0.004, 16), M.lakeBed);
  addPart(ctx, lakeGrp, "south-lake-surface", flatPoly(southLakePoly, LAKE_Y - 0.055, LAKE_Y - 0.005, 24), M.water);

  // 南湖西/南/东/北完整砖石驳岸（西岸从 z=121.0 起步绝不横穿桥西路面，顶标高 0.075 与地面严丝合缝齐平！）
  const southShoreEdge = [
    [-195.8,121],[-195.8,139.6],[-177,136.3],[-155,132.8],[-132,131.9],[-112.5,131],[-112.5,103.4],
    [-131.5, 105.6], [-138.0, 106.8], [-166.0, 114.8], [-173.6, 117.0],
  ];
  addPart(ctx, lakeGrp, "south-lake-revetment", mergeGeos(wallAlong(southShoreEdge, 0.62, BED_Y - 0.04, 0.075, 2.2, 1.0)), M.brickRev);

  // 密实荷花池（柳堤以东至东岸与南岸低墙，z ∈ [28, 96]，密实重叠大荷叶 + 粉白荷花，彻底填满南角不留灰缝！）
  const lotusPoly = [
    [-134.4, 34.5], [-134.8, 47.0], [-140.2, 61.5], [-140.0, 96.4],
    [-125.0, 93.8], [-112.0, 92.0], [-101.2, 91.0], [-102.2, 75.5], [-107.2, 58.0],
    [-112.8, 45.5], [-118.8, 32.0], [-123.0, 29.0],
  ];
  const lLeafA = [], lLeafB = [], lStems = [], lPetals = [], lBuds = [], lCenters = [];
  // 写实碗形荷叶原件（12 边双环微凹荷叶碗，自然微卷波浪边，精准极坐标 UV 对应放射叶脉与脐心）
  function makeLotusLeafGeo(r, tiltX, tiltZ, yaw) {
    const seg = 8;
    const pos = [0, -r * 0.08, 0], uv = [0.5, 0.5], idx = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const lift = r * (0.09 + 0.042 * Math.sin(i * 3.0 + 0.7));
      pos.push(Math.cos(a) * r, lift, Math.sin(a) * r);
      uv.push(0.5 + 0.49 * Math.cos(a), 0.5 + 0.49 * Math.sin(a));
    }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return tx(g, 0, 0, 0, tiltX, yaw, tiltZ);
  }
  const stemBase = new THREE.CylinderGeometry(0.016, 0.020, 1.0, 3, 1, true);
  const budBase = new THREE.ConeGeometry(0.10, 0.26, 5);
  const centerBase = new THREE.CylinderGeometry(0.06, 0.04, 0.05, 5);
  const petalBase = new THREE.ConeGeometry(0.08, 0.25, 3);

  let leafCount = 0;
  for (let gx = -140.5; gx <= -101.0; gx += 1.12) {
    for (let gz = 28.5; gz <= 96.5; gz += 1.12) {
    let lx = gx + (rng() - 0.5) * 0.85;
      const lz = gz + (rng() - 0.5) * 0.85;
      if (!pointInPoly(lx, lz, lotusPoly)) continue;
      // 池角的花梗高于低路，给驳岸留足叶片展开的宽度。
      if(lz>66)lx=Math.min(lx,-104.5+Math.min(1,(lz-66)/18)*0.68);
      // 每网格 1~2 片错落立叶与浮叶，片片分明、透出湖水反光
      const sub = rng() < 0.64 ? 2 : 1;
      for (let k = 0; k < sub; k++) {
        const px = lx + (k ? (rng() - 0.5) * 0.68 : 0);
        const pz = lz + (k ? (rng() - 0.5) * 0.68 : 0);
        const r = 0.44 + rng() * 0.34;
        const h = 0.07 + rng() * 0.32;
        const yTop = LAKE_Y + h;
        const g = tx(
          makeLotusLeafGeo(r, (rng() - 0.5) * 0.26, (rng() - 0.5) * 0.26, rng() * Math.PI * 2),
          px, yTop, pz,
        );
        if (rng() < 0.52) lLeafA.push(g);
        else lLeafB.push(g);
        if (h > 0.24) {
          lStems.push(tx(stemBase, px, LAKE_Y + h * 0.5, pz, 0, 0, 0, 0.9, h, 0.9));
        }
        leafCount++;
      }
      // 约 10% 点位亭亭玉立冒出粉白荷花或花苞
      if (rng() < 0.10) {
        const fx = lx + (rng() - 0.5) * 0.45;
        const fz = lz + (rng() - 0.5) * 0.45;
        const fh = 0.46 + rng() * 0.32;
        const fy = LAKE_Y + fh;
        lStems.push(tx(stemBase, fx, LAKE_Y + fh * 0.5, fz, 0, 0, 0, 1, fh, 1));
        if (rng() < 0.45) {
          lBuds.push(tx(budBase, fx, fy + 0.08, fz));
        } else {
          lCenters.push(tx(centerBase, fx, fy + 0.03, fz));
          for (let p = 0; p < 7; p++) {
            const pa = (p / 7) * Math.PI * 2;
            lPetals.push(tx(
              petalBase,
              fx + Math.cos(pa) * 0.10, fy + 0.07, fz + Math.sin(pa) * 0.10,
              0.72, -pa + Math.PI / 2, 0,
            ));
          }
        }
      }
    }
  }
  if (lLeafA.length) addPart(ctx, lakeGrp, "lotus-leaves-a", mergeGeos(lLeafA), M.lotusLeaf);
  if (lLeafB.length) addPart(ctx, lakeGrp, "lotus-leaves-b", mergeGeos(lLeafB), M.lotusLeafBright);
  if (lStems.length) addPart(ctx, lakeGrp, "lotus-stems", mergeGeos(lStems), M.bambooStem);
  if (lPetals.length) addPart(ctx, lakeGrp, "lotus-petals", mergeGeos(lPetals), M.lotusPetal);
  if (lBuds.length) addPart(ctx, lakeGrp, "lotus-buds", mergeGeos(lBuds), M.lotusBud);
  if (lCenters.length) addPart(ctx, lakeGrp, "lotus-centers", mergeGeos(lCenters), M.lotusCenter);

  // =========================================================================
  // 2. 临湖路与北端接坡。路口保留水平截面，防止弯道的内外沿提前起坡。
  const shoreGrp = group(ctx, "lake-east-promenade", root);
  const lakeEastCtrl = [
    [-126.3,northMouth],[-126.8,-42.5],[-129.8,-25.7],[-129.8,-12.1],
    [-123.5,4.3],[-120.5,16.5],[-119.2,23.6],[-116.6,31.6],
    [-110.6,45.7],[-105.4,57.7],[-102.1,74],[-100.4,85.12],[-100.4,southMouth],
  ];
  const lakeEastSpline=sampleSplineXZ(lakeEastCtrl,144);
  lakeEastSpline[0]=lakeEastCtrl[0];
  lakeEastSpline[lakeEastSpline.length-1]=lakeEastCtrl.at(-1);
  for(const p of lakeEastSpline){
    if(p[1]<-42.5)p[0]=-126.3-0.5*smoothstep01((p[1]+45.5)/3);
  }
  lakeEastSpline.at(-2)[0]=-100.4;
  addPart(ctx,shoreGrp,"lake-east-road",slopedStripGeo(lakeEastSpline,2.22,BED_Y,ROAD_LOW_Y,4),M.concrete);
  const northExit=Array.from({length:19},(_,i)=>[-126.3,-54.5+i*0.5]);
  addPart(ctx,shoreGrp,"lake-north-exit",slopedStripGeo(northExit,2.22,BED_Y,p=>northGrade(p[1])),M.concrete);
  addPart(ctx,shoreGrp,"north-exit-wall",slopedStripGeo([[-128.67,-54.5],[-128.67,-45.51]],0.16,BED_Y,0.136),M.rubble);
  addPart(ctx,shoreGrp,"lake-stair-manhole",tx(new THREE.CylinderGeometry(0.42,0.44,0.02,24),-118.4,ROAD_LOW_Y+0.006,23.2),M.stoneDark);

  // 水平路口以外的进岛支路缓接原桥面，保留四桥和岛的独立基准。
  const pondNeckSpline=sampleSplineXZ([[-119.6,23.7],[-127.2,27.1],[-135.2,30.2]],24);
  const neckY=-0.93;
  const neckGrade=x=>ROAD_LOW_Y-0.003+(neckY-ROAD_LOW_Y+0.003)*smoothstep01((-x-122)/12.2);
  addPart(ctx,shoreGrp,"pond-neck-rev",slopedStripGeo(pondNeckSpline,1.32,BED_Y-0.04,p=>neckGrade(p[0])-0.01,2.5),M.brickRev);
  addPart(ctx,shoreGrp,"pond-neck-deck",slopedStripGeo(pondNeckSpline,1.22,p=>neckGrade(p[0])-0.08,p=>neckGrade(p[0])+0.01,3),M.concrete);
  const neckNorthRail = offsetPolyline(pondNeckSpline.slice(3), -1.16);
  const neckSouthRail = offsetPolyline(pondNeckSpline.slice(3), 1.16);

  // 按断面裁开桥口，栏杆末端与南岸矮墙相接。
  function section(points,start,end) {
    const at=z=>{
      if(z<=points[0][1])return points[0];
      if(z>=points.at(-1)[1])return points.at(-1);
      const i=points.findIndex(p=>p[1]>=z);
      const [x0,z0]=points[i-1], [x1,z1]=points[i];
      return [x0+(x1-x0)*(z-z0)/(z1-z0),z];
    };
    return [at(start),...points.filter(p=>p[1]>start+1e-5 && p[1]<end-1e-5),at(end)];
  }
  const waterEdgePts=offsetPolyline(lakeEastSpline,-2.14);
  const revEdgePts=offsetPolyline(lakeEastSpline,-2.26);
  addPart(ctx,shoreGrp,"east-shore-revetment",slopedStripGeo(revEdgePts,0.28,BED_Y-0.04,ROAD_LOW_Y+0.01,2.2),M.brickRev);

  const railBaseGeos = [], railTopGeos = [], balusterGeos = [], pierGeos = [], pierTopGeos = [];
  const shrubGeos = [], warnSignGeos = [], lampPoleGeos = [], lampGlassGeos = [];
  const balCyl = new THREE.CylinderGeometry(0.055, 0.068, 0.56, 5, 1, true);
  const balMid = new THREE.SphereGeometry(0.075, 5, 3);
  const pierBox = worldBox(0.54, 0.86, 0.54, 0.54, 0.86);
  const lampPost = new THREE.CylinderGeometry(0.055, 0.085, 3.0, 8);
  const lampBase = new THREE.CylinderGeometry(0.13, 0.20, 0.42, 8);
  const lampLantern = new THREE.CylinderGeometry(0.20, 0.14, 0.44, 6);
  const lampCap = new THREE.ConeGeometry(0.24, 0.22, 6);

  let segAccum=0,lampAccum=0;
  for(const span of [section(waterEdgePts,northMouth,22.62),section(waterEdgePts,25.4,terraceBank.at(-1)[1])])
  for(let i=0;i<span.length-1;i++){
    const [x0,z0]=span[i], [x1,z1]=span[i+1];
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.15) continue;
    const ang = Math.atan2(dx, dz);
    const midZ = (z0 + z1) * 0.5;
    const y0=ROAD_LOW_Y,y1=y0,yMid=y0;
    const pitch=0,sl=len;

    railBaseGeos.push(tx(worldBox(0.24, 0.16, sl + 0.08, 1.5, 0.3), (x0 + x1) * 0.5, yMid + 0.08, midZ, pitch, ang, 0));
    railTopGeos.push(tx(worldBox(0.26, 0.12, sl + 0.08, 1.5, 0.3), (x0 + x1) * 0.5, yMid + 0.72, midZ, pitch, ang, 0));

    const nBal = Math.max(1, Math.floor(len / 0.44));
    for (let k = 0; k < nBal; k++) {
      const f = (k + 0.5) / nBal;
      const bx = x0 + dx * f, bz = z0 + dz * f;
      const by = y0 + (y1 - y0) * f;
      balusterGeos.push(tx(balCyl, bx, by + 0.40, bz));
      balusterGeos.push(tx(balMid, bx, by + 0.38, bz, 0, 0, 0, 1, 1.4, 1));
    }

    segAccum += len;
    if (segAccum > 8.2 && pierTopGeos.length<15) {
      segAccum = 0;
      const px = x0 + dx * 0.5, pz = z0 + dz * 0.5;
      pierGeos.push(tx(pierBox, px, yMid + 0.38, pz, 0, ang, 0));
      pierTopGeos.push(tx(worldBox(0.58, 0.08, 0.58, 0.6, 0.2), px, yMid + 0.82, pz, 0, ang, 0));
      shrubGeos.push(makeLeafCardCluster(px,yMid+0.99,pz,0.34,0.36,0.33,{cards:16,rng}));
      const nx = dz / len, nz = -dx / len;
      warnSignGeos.push(tx(makeSignBox(0.42, 0.26, 0.03), px + nx * 0.28, yMid + 0.48, pz + nz * 0.28, 0, ang + Math.PI / 2, 0));
    }

    // 仿古庭院灯紧贴临水栏杆底座外沿，随环湖路高程自然起伏
    lampAccum += len;
    if (lampAccum > 16.0) {
      lampAccum = 0;
      const lx = x0 + dx * 0.5 + (dz / len) * 0.14;
      const lz = z0 + dz * 0.5 - (dx / len) * 0.14;
      lampPoleGeos.push(tx(lampBase, lx, yMid + 0.21, lz));
      lampPoleGeos.push(tx(lampPost, lx, yMid + 1.56, lz));
      lampPoleGeos.push(tx(lampCap, lx, yMid + 3.46, lz));
      lampGlassGeos.push(tx(lampLantern, lx, yMid + 3.16, lz));
    }
  }
  // 2.4m 窄连接道两侧陶红宝瓶柱围栏 + 桥口/弯角马赛克花池墩（坐落在 neckY = -0.93）
  for (const rPts of [neckNorthRail, neckSouthRail]) {
    for (let i = 0; i < rPts.length - 1; i++) {
      const [x0, z0] = rPts[i], [x1, z1] = rPts[i + 1];
      const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
      if (len < 0.15) continue;
      const ang = Math.atan2(dx, dz);
      const a=neckGrade(x0),b=neckGrade(x1),pitch=-Math.atan2(b-a,len);
      const span=Math.hypot(len,b-a);
      railBaseGeos.push(tx(worldBox(0.22,0.16,span+0.02,1.5,0.3),(x0+x1)/2,(a+b)/2+0.08,(z0+z1)/2,pitch,ang));
      railTopGeos.push(tx(worldBox(0.24,0.12,span+0.02,1.5,0.3),(x0+x1)/2,(a+b)/2+0.72,(z0+z1)/2,pitch,ang));
      const nBal = Math.max(1, Math.floor(len / 0.44));
      for (let k = 0; k < nBal; k++) {
        const f = (k + 0.5) / nBal;
        const bx = x0 + dx * f, bz = z0 + dz * f;
        const neckY=neckGrade(bx);
        balusterGeos.push(tx(balCyl, bx, neckY + 0.40, bz));
        balusterGeos.push(tx(balMid, bx, neckY + 0.38, bz, 0, 0, 0, 1, 1.4, 1));
      }
    }
  }
  for (const [px,pz] of [[-134.8,29],[-134.8,31.4],[-121.6,22.6],[-120.8,25.4]]) {
    const neckY=neckGrade(px);
    pierGeos.push(tx(pierBox, px, neckY + 0.38, pz));
    pierTopGeos.push(tx(worldBox(0.58, 0.08, 0.58, 0.6, 0.2), px, neckY + 0.82, pz));
    shrubGeos.push(makeLeafCardCluster(px,neckY+1.04,pz,0.32,0.39,0.35,{cards:14,rng}));
  }
  addPart(ctx, shoreGrp, "shore-rail-base", mergeGeos(railBaseGeos), M.stoneMid);
  addPart(ctx, shoreGrp, "shore-rail-top", mergeGeos(railTopGeos), M.railRed);
  addPart(ctx, shoreGrp, "shore-balusters", mergeGeos(balusterGeos), M.balusterOchre);
  addPart(ctx, shoreGrp, "shore-mosaic-piers", mergeGeos(pierGeos), M.mosaicPier);
  addPart(ctx, shoreGrp, "shore-pier-caps", mergeGeos(pierTopGeos), M.stoneLight);
  addPart(ctx, shoreGrp, "shore-pier-shrubs", mergeGeos(shrubGeos), getFloraCardMats(ctx,"shrub").mid);
  if (warnSignGeos.length) addPart(ctx, shoreGrp, "shore-warn-signs", mergeGeos(warnSignGeos), M.lakeWarn);
  if (lampPoleGeos.length) addPart(ctx, shoreGrp, "shore-lamps-iron", mergeGeos(lampPoleGeos), M.darkLamp);
  if (lampGlassGeos.length) addPart(ctx, shoreGrp, "shore-lamps-glass", mergeGeos(lampGlassGeos), M.lampGlass);

  // 沿湖路临水栏杆底座外侧紧贴的两根细水泥电杆（紧靠栏杆外缘，绝不穿进红栏杆内！）
  const cables=[];
  const poles=[[-127.35,1.2],[-123.05,16.5]];
  for(const dy of [0,0.19,0.31]){
    const y=ROAD_LOW_Y+7.91-dy;
    cables.push(G.tube([[-127.35,y,1.2],[-125.2,y-0.47,8.85],[-123.05,y,16.5]],
      0.012,{tubularSegments:10,radialSegments:4}));
  }
  addPart(ctx,shoreGrp,"shore-overhead-lines",mergeGeos(cables),M.darkLamp);
  const poleCyl=new THREE.CylinderGeometry(0.095,0.13,8.2,8);
  addPart(ctx,shoreGrp,"shore-util-poles",mergeGeos(poles.map(([x,z])=>tx(poleCyl,x,ROAD_LOW_Y+4.1,z))),M.stoneMid);

  // =========================================================================
  // 3. 用同一条边线开两处真正贯通高地的阶梯口。
  const groveGrp=group(ctx,"campus-grove",root);
  const edge=[[-124.08,-54.5],...offsetPolyline(lakeEastSpline,2.22)];
  edge[1]=[-124.08,northMouth];
  const steps=6, tread=0.37, run=steps*tread, rise=HIGH_Y-ROAD_LOW_Y;
  function flight(z,id){
    const gap=section(edge,z-2.66,z+2.66);
    const start=gap[0],end=gap.at(-1);
    const [ax,az]=start, dx=end[0]-ax,dz=end[1]-az;
    const len=Math.hypot(dx,dz),wx=dx/len,wz=dz/len;
    const at=(u,v)=>[ax+dx/2+u*wx+v*wz,az+dz/2+u*wz-v*wx];
    const stairs=group(ctx,id,groveGrp);
    const ramp=[],blocks=[],sides=[];
    const part=(u,v,y,w,d,h)=>{
      const [x,z]=at(u,v);
      return tx(worldBox(w,h,d,1.7,0.85),x,y,z,0,Math.atan2(-wz,wx));
    };
    // 两条斜带和踏步各占独立宽度。坡脚、坡顶分别与平路和平台等高。
    const half=len/2-0.22;
    for(const [left,right] of [[-half,-0.91],[-0.33,0.33],[0.91,half]]){
      for(let i=1;i<=steps;i++){
        const h=rise*i/steps;
        blocks.push(part((left+right)/2,(i-0.5)*tread-0.14,ROAD_LOW_Y+h/2-0.06,right-left,tread,h+0.12));
      }
    }
    for(const side of [-1,1]){
      ramp.push(slopedStripGeo([at(side*0.62,-0.51),at(side*0.62,run-0.14)],0.29,ROAD_LOW_Y-0.15,
        (_,t)=>ROAD_LOW_Y+t*rise,1.5));
      sides.push(part(side*(half+0.126),run/2-0.12,ROAD_LOW_Y+rise/2,0.26,run+0.47,rise+0.22));
    }
    const back=run-0.14;
    blocks.push(part(0,back+0.34,HIGH_Y-0.10,half*2,0.68,0.20));
    addPart(ctx,stairs,id+"-steps",mergeGeos(blocks),M.concrete);
    addPart(ctx,stairs,id+"-ramps",mergeGeos(ramp),M.stoneMid);
    addPart(ctx,stairs,id+"-cheeks",mergeGeos(sides),M.stoneMid);
    return {start,end,at,notch:[at(-half-0.1,back+0.68),at(half+0.1,back+0.68)]};
  }
  const grove=flight(22.83,"grove-sw-stairs");
  const school=flight(58.82,"school-west-stairs");
  const north=section(edge,-54.5,grove.start[1]);
  const middle=section(edge,grove.end[1],school.start[1]);
  const south=section(edge,school.end[1],southMouth);
  const lip=[...north,...grove.notch,...middle,...school.notch,...south];
  const plateau=[...lip,[-95.5,91.5],[-95.5,-54.5]];
  addPart(ctx,groveGrp,"grove-earth-terrace",flatPoly(plateau,BED_Y,HIGH_Y,5.5),M.groveEarth);
  // 草面沿墙内侧收边，不再用越过弯道或楼梯口的三角形。
  const lawn=(pts,x)=>[...offsetPolyline(pts,0.32),[x,pts.at(-1)[1]],[x,pts[0][1]]];
  const grassPatches=[

    lawn(section(edge,26.25,55.18),-97.2),lawn(section(edge,62.42,88.36),-96.39)
  ];
  addPart(ctx,groveGrp,"grove-grass-patches",mergeGeos(grassPatches.map(p=>flatPoly(p,0.09,0.114,5))),M.groveGrass);
  for(const [tag,pts] of [["n",north],["s",middle],["play",south]]){
    addPart(ctx,groveGrp,"grove-rubble-wall-"+tag,slopedStripGeo(pts,0.235,BED_Y,HIGH_Y+0.04,2.2,1.42),M.rubble);
    addPart(ctx,groveGrp,"grove-rubble-cap-"+tag,slopedStripGeo(pts,0.265,HIGH_Y+0.036,HIGH_Y+0.105,1.8,0.3),
      tag==="n"?M.stoneLight:M.retainingRedCap);
  }
  const bankHedge=offsetPolyline(section(edge,-31.65,grove.start[1]-0.23),0.58);
  addPart(ctx,groveGrp,"grove-west-hedge",slopedStripGeo(bankHedge,0.39,HIGH_Y,HIGH_Y+0.76,1.6,0.9),M.hedge);
  const walk=sampleSplineXZ([grove.at(0,run+0.12),[-109,20.6],[-102,18.8],[-94.8,17.1]],16);
  addPart(ctx,groveGrp,"grove-stair-walk",smoothStripPoly(walk,1.22,0.08,0.13,3.2),M.concrete);
  addPart(ctx,groveGrp,"school-stair-walk",flatPoly([school.at(-2.39,run+0.12),school.at(2.39,run+0.12),
    [-97.4,62.18],[-95.46,62.18],[-95.46,54.42],[-97.4,54.42]],0.06,0.124,3.2),M.concrete);

  // 北坡口与图书馆校道同高，向北穿过林地接入教师宿舍前的斜路。
  const nwTilePoly=[[-129.06,-57.74],[-128.5,-79.08],[-124.08,-80.53],[-124.08,-54.5],
    [-128.52,-54.5],[-128.52,-52.82],[-128.85,-52.82]];
  addPart(ctx,groveGrp,"grove-nw-plaza-tile",flatPoly(nwTilePoly,-.12,.125,5),M.concrete);

  // 小树林鹅卵石小径网 + 标志性圆形棕榈树池环路（全部平铺于 HIGH_Y = 0.10！）
  const ringCx=-111.1, ringCz=-38.45;
  const pebbleGeos=[pavedRing(ringCx,ringCz,1.67,.84,HIGH_Y-.01,HIGH_Y+.052,1.6)];
  const pebblePaths=[
    [[-112.7,-38.7],[-117,-40.1],[-122.9,-39.9]], // P100 岸边长椅
    [[-112,-37.1],[-112.4,-33.1],[-113.45,-29.4],[-113.1,-26.6]],
    [[-109.7,-37.7],[-107.6,-36.4],[-103.9,-35.4],[-96,-36]],
    [[-110.8,-40],[-109.7,-43.2],[-109.2,-47.4],[-104.4,-50.8],[-101,-53.9]],
    [[-120.6,-50],[-117.9,-48.6],[-117.2,-45.7],[-118.5,-40],[-118.4,-32.6],[-117.4,-29.5]],
    [[-117.4,-23.5],[-115,-19],[-112.5,-12],[-113.4,-9.5]],
    [[-114.35,-26.6],[-109,-26.58],[-102,-29],[-96,-27]],
    [[-119,-24],[-120.5,-16.5],[-119.5,-8.5],[-117.9,-3],[-111,-2.1],[-107,2.5],[-96,0.5]],
    [[-113.4,-3.9],[-114,9.5],[-114.4,22]],
    [[-113.7,-46.45],[-109.4,-47],[-103.3,-46.8],[-96,-49.8]],
  ];
  for(const [i,pp] of pebblePaths.entries()){
    pebbleGeos.push(smoothStripPoly(sampleSplineXZ(pp,24),0.44,HIGH_Y-0.01,HIGH_Y+0.019+i*0.003,1.6));
  }
  addPart(ctx,groveGrp,"grove-pebble-paths",mergeGeos(pebbleGeos),M.pebble);

  // 林中三处六角砖平台 + 石桌石凳 + 6 张带靠背灰石长椅 + 不锈钢垃圾桶（全部坐落于 HIGH_Y = 0.10）
  const hexPlatGeos = [], stoneTableGeos = [], stoneSeatGeos = [];
  stoneTableGeos.push(pavedRing(-107.2,-39.5,2.35,.092,HIGH_Y-.012,HIGH_Y+.078,1));
  // A) 圆形六角砖平台 (-107.2, -39.5)：1 方石桌 + 4 条长石凳
  hexPlatGeos.push(tx(new THREE.CylinderGeometry(2.35, 2.38, 0.08, 24), -107.2, HIGH_Y + 0.03, -39.5));
  stoneTableGeos.push(tx(worldBox(1.15, 0.10, 1.15, 1, 1), -107.2, HIGH_Y + 0.80, -39.5));
  stoneTableGeos.push(tx(new THREE.CylinderGeometry(0.16, 0.24, 0.72, 10), -107.2, HIGH_Y + 0.40, -39.5));
  for (const [ox, oz, rot] of [[0, 1.05, 0], [0, -1.05, 0], [1.05, 0, Math.PI / 2], [-1.05, 0, Math.PI / 2]]) {
    stoneSeatGeos.push(tx(worldBox(1.12, 0.09, 0.36, 1, 1), -107.2 + ox, HIGH_Y + 0.48, -39.5 + oz, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.14, 0.42, 0.30, 1, 1), -107.2 + ox + Math.cos(rot) * 0.36, HIGH_Y + 0.24, -39.5 + oz - Math.sin(rot) * 0.36, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.14, 0.42, 0.30, 1, 1), -107.2 + ox - Math.cos(rot) * 0.36, HIGH_Y + 0.24, -39.5 + oz + Math.sin(rot) * 0.36, 0, rot, 0));
  }
  // B) 六边形六角砖平台 (-115.2, -47.5)：1 圆石桌 + 4 圆鼓石凳
  hexPlatGeos.push(tx(new THREE.CylinderGeometry(2.2, 2.25, 0.08, 6), -115.2, HIGH_Y + 0.03, -47.5));
  stoneTableGeos.push(tx(new THREE.CylinderGeometry(0.56, 0.56, 0.09, 16), -115.2, HIGH_Y + 0.80, -47.5));
  stoneTableGeos.push(tx(new THREE.CylinderGeometry(0.15, 0.24, 0.72, 10), -115.2, HIGH_Y + 0.40, -47.5));
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.4;
    stoneSeatGeos.push(tx(new THREE.CylinderGeometry(0.20, 0.23, 0.44, 12), -115.2 + Math.cos(a) * 1.05, HIGH_Y + 0.25, -47.5 + Math.sin(a) * 1.05));
  }
  // P99 桌侧另一小片铺装，石凳位置不等距。
  hexPlatGeos.push(tx(new THREE.CylinderGeometry(1.78,1.8,0.074,6),-110.8,HIGH_Y+0.03,-50.8));
  stoneTableGeos.push(tx(new THREE.CylinderGeometry(0.54,0.54,0.09,24),-110.8,HIGH_Y+0.78,-50.8));
  stoneTableGeos.push(tx(new THREE.CylinderGeometry(0.14,0.22,0.72,10),-110.8,HIGH_Y+0.38,-50.8));
  for(const [a,d] of [[0.19,1.04],[1.84,0.98],[3.31,1.02],[4.94,1.09]]){
    stoneSeatGeos.push(tx(new THREE.CylinderGeometry(0.18,0.21,0.42,10),-110.8+Math.cos(a)*d,HIGH_Y+0.26,-50.8+Math.sin(a)*d));
  }
  // D) 6 张经典灰石带靠背长椅
  const benchSpecs = [
    [-123.2,-39.8,1.27],[-120.1,-41.8,-0.73],[-108.98,-42.1,-1.83],
    [-122.2, -22.5, 1.4], [-104.2, -16.0, -1.5], [-118.0, 6.5, 1.3],
  ];
  for (const [bx, bz, rot] of benchSpecs) {
    stoneSeatGeos.push(tx(new RoundedBoxGeometry(1.36,.09,.46,1,.014), bx, HIGH_Y + 0.46, bz, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.12, 0.44, 0.42, 1, 1), bx + Math.cos(rot) * 0.50, HIGH_Y + 0.22, bz - Math.sin(rot) * 0.50, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.12, 0.44, 0.42, 1, 1), bx - Math.cos(rot) * 0.50, HIGH_Y + 0.22, bz + Math.sin(rot) * 0.50, 0, rot, 0));
    const bkX = bx - Math.sin(rot) * 0.20, bkZ = bz - Math.cos(rot) * 0.20;
    stoneSeatGeos.push(tx(new RoundedBoxGeometry(1.36,.44,.09,1,.012), bkX, HIGH_Y + 0.84, bkZ, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.12, 0.24, 0.09, 1, 1), bkX + Math.cos(rot) * 0.45, HIGH_Y + 0.58, bkZ - Math.sin(rot) * 0.45, 0, rot, 0));
    stoneSeatGeos.push(tx(worldBox(0.12, 0.24, 0.09, 1, 1), bkX - Math.cos(rot) * 0.45, HIGH_Y + 0.58, bkZ + Math.sin(rot) * 0.45, 0, rot, 0));
  }
  addPart(ctx, groveGrp, "grove-hex-platforms", mergeGeos(hexPlatGeos), M.hexPaver);
  const granite=material(ctx,"grove-granite",{color:"#c2bfb5",roughness:.94});
  addPart(ctx, groveGrp, "grove-stone-tables", mergeGeos(stoneTableGeos), granite);
  addPart(ctx, groveGrp, "grove-stone-benches", mergeGeos(stoneSeatGeos), granite);

  // 靠湖弧形大竹林花坛 (-121.45, -35.5) + 成簇直立翠竹（贴合高地 HIGH_Y = 0.10）
  addPart(ctx, groveGrp, "grove-bamboo-bed", tx(new THREE.CylinderGeometry(3.2, 3.3, 0.52, 18), -121.45, HIGH_Y + 0.26, -35.5), M.stoneMid);
  addPart(ctx, groveGrp, "grove-bamboo-soil", tx(new THREE.CylinderGeometry(3.0, 3.0, 0.50, 18), -121.45, HIGH_Y + 0.28, -35.5), M.groveEarth);
  const bamboo=bambooThicket(-121.45,HIGH_Y+.51,-35.5);
  addPart(ctx,groveGrp,"grove-bamboo-stems",bamboo.stems,material(ctx,"grove-culm",{color:"#ffffff",roughness:.76}));
  addPart(ctx,groveGrp,"grove-bamboo-leaves",bamboo.leaves,material(ctx,"grove-bamboo-leaf",{color:"#ffffff",roughness:.88,doubleSided:true}));

  // 东北角沙坑双杠/单杠/爬梯云梯健身区 (x ∈ [-92.6, -72.1], z ∈ [-65.2, -46.2])
  const fitGrp = group(ctx, "grove-fitness-sandpit", root);
  const sandPoly = [[-92.6, -46.2], [-72.1, -47.5], [-81.9, -65.2], [-91.5, -65.2]];
  addPart(ctx, fitGrp, "fitness-sand", flatPoly(sandPoly, 0.02, 0.10, 4.0), M.sand);
  // 矮水泥围边 + 东侧 2m 水泥过道与石条凳
  addPart(ctx, fitGrp, "fitness-curb", mergeGeos(wallAlong([...sandPoly, sandPoly[0]], 0.22, 0.04, 0.16, 2, 0.3)), M.stoneLight);
  const fitPipes = [];
  const pipeV = (x, z, h, r = 0.032) => tx(new THREE.CylinderGeometry(r, r, h, 8), x, 0.08 + h * 0.5, z);
  const pipeH = (x, y, z, len, rotY = 0, r = 0.032) => tx(new THREE.CylinderGeometry(r, r, len, 8), x, y, z, 0, rotY, Math.PI / 2);
  // P85 侧视、P101 端视，两架分别沿沙坑纵向布置。
  for(const [cx,cz,rot,h] of [[-77.98,-50.7,0.064,1.35],[-81.96,-51.1,0.052,1.39]]){
    const point=(u,y,v)=>[cx+u*Math.cos(rot)+v*Math.sin(rot),y,cz+v*Math.cos(rot)-u*Math.sin(rot)];
    for(const s of [-1,1]){
      const u=0.285*s;
      fitPipes.push(G.tube([point(u,h,-1.8),point(u,h,1.8)],0.033,{tubularSegments:1,radialSegments:9}));
      for(const v of [-1.14,1.14]){
        fitPipes.push(G.tube([point(u*1.27,0.07,v*1.06),point(u,h,v)],0.029,{tubularSegments:1,radialSegments:8}));
      }
    }
  }
  // 1 架高低单杠
  fitPipes.push(pipeV(-87.5, -55.0, 2.35, 0.038), pipeV(-85.0, -55.0, 2.35, 0.038), pipeH(-86.25, 2.40, -55.0, 2.55, 0, 0.03));
  fitPipes.push(pipeV(-82.5, -55.0, 1.85, 0.038), pipeH(-83.75, 1.90, -55.0, 2.55, 0, 0.03));
  // 1 架棕色钢管攀爬云梯（两侧肋木梯 + 顶部水平梯）
  const lx = -87.9, lz = -63.82;
  for (const dx of [-1.8, 1.8]) {
    fitPipes.push(pipeV(lx + dx, lz - 0.42, 2.45, 0.035), pipeV(lx + dx, lz + 0.42, 2.45, 0.035));
    for (let r = 0; r < 6; r++) {
      fitPipes.push(pipeH(lx + dx, 0.48 + r * 0.36, lz, 0.86, Math.PI / 2, 0.022));
    }
  }
  fitPipes.push(pipeH(lx, 2.52, lz - 0.42, 3.65, 0, 0.035), pipeH(lx, 2.52, lz + 0.42, 3.65, 0, 0.035));
  for (let r = -4; r <= 4; r++) {
    fitPipes.push(pipeH(lx + r * 0.38, 2.52, lz, 0.86, Math.PI / 2, 0.022));
  }
  addPart(ctx, fitGrp, "fitness-bars", mergeGeos(fitPipes), M.pipeBrown);

  // =========================================================================
  // 4. 田汉亭 (-113.4, -6.7) + 红框「青年读书求学的好去处」石碑
  //    实测：六角台基边长 328cm，红圆柱高 260cm，花格额枋高 93cm，金黄竹节护栏
  // =========================================================================
  const thGrp = group(ctx, "tianhan-pavilion-1to1", root);
  const thX = -113.4, thZ = -6.7, thY = HIGH_Y;
  const thR = 3.28; // 外台基半径=边长 3.28m
  const thColR = 1.98; // 内六根红圆柱半径（实测距外栏 100cm + 栏宽 24cm）

  // 六角台基（高 0.56m，平边正朝正南/正北！）+ 南面 3 级石阶严丝合缝对准南入口
  // CylinderGeometry 的首顶点朝 +Z，转 30° 使台基六角与栏杆、台阶对齐。
  addPart(ctx,thGrp,"th-base",tx(new THREE.CylinderGeometry(thR,thR+0.08,0.56,6),thX,thY+0.28,thZ,0,Math.PI/6),M.stoneMid);
  addPart(ctx, thGrp, "th-floor", tx(new THREE.CylinderGeometry(thR - 0.06, thR - 0.06, 0.06, 6), thX, thY + 0.58, thZ, 0, Math.PI/6, 0), M.stoneLight);
  const thSteps = [];
  for (let s = 0; s < 3; s++) {
    thSteps.push(tx(worldBox(1.68, 0.18, 0.34 + (2 - s) * 0.30, 1, 1), thX, thY + 0.09 + s * 0.18, thZ + thR * 0.866 + 0.48 - s * 0.15));
  }
  addPart(ctx, thGrp, "th-steps", mergeGeos(thSteps), M.stoneLight);

  function addFret(bin,x0,z0,x1,z1,y,height,count){
    const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz);
    for(let i=0;i<count;i++){
      const at=(u,v)=>[x0+dx*(i+0.5+u)/count,y+v*height,z0+dz*(i+0.5+u)/count];
      for(const d of [-1,1]){
        for(const side of [-1,1])bin.push(G.tube([at(0,side*0.48),at(d*0.49,0)],0.028,{radialSegments:5,tubularSegments:1}));
      }
      bin.push(tx(new THREE.TorusGeometry(Math.min(len/count,height)*0.22,0.028,5,8),
        ...at(0,0),0,-Math.atan2(dz,dx)));
    }
  }
  // 6 根砖红圆柱 (高 2.60m，边 i=1 为正南边：a0=π/3 -> a1=2π/3，sin>0，平边正对 +z 南台阶！)
  const thCols = [], thRails = [], thBamboos = [], thFrieze = [], thInnerBench = [];
  const colCyl = new THREE.CylinderGeometry(0.15, 0.16, 2.65, 14);
  const bamCyl = G.lathe([[0.055,-0.255],[0.055,-0.20],[0.047,-0.19],[0.047,-0.04],
    [0.058,-0.032],[0.058,0],[0.048,0.012],[0.048,0.18],[0.054,0.19],[0.054,0.27]],{segments:8});
  for (let i = 0; i < 6; i++) {
    const a0 = i * Math.PI / 3;
    const a1 = (i + 1) * Math.PI / 3;
    const cx = thX + Math.cos(a0) * thColR, cz = thZ + Math.sin(a0) * thColR;
    thCols.push(tx(colCyl, cx, thY + 0.60 + 1.325, cz));

    // 上部柱间额枋 + 透空棕色雕花挂落（高 0.93m）
    const cx1 = thX + Math.cos(a1) * thColR, cz1 = thZ + Math.sin(a1) * thColR;
    const mx = (cx + cx1) * 0.5, mz = (cz + cz1) * 0.5;
    const segLen = Math.hypot(cx1 - cx, cz1 - cz);
    const segAng = Math.atan2(cx1 - cx, cz1 - cz);
    thFrieze.push(tx(worldBox(0.22, 0.16, segLen, 1, 1), mx, thY + 3.22, mz, 0, segAng, 0));
    thFrieze.push(tx(worldBox(0.20, 0.16, segLen, 1, 1), mx, thY + 3.92, mz, 0, segAng, 0));
    // P74 梁间连续菱形套花，正面中间为匾额。
    addFret(thBamboos,cx,cz,cx1,cz1,thY+3.57,0.54,4);

    // 外圈护栏（i === 1 为正南面，正对 3 级石阶留 1.65m 宽入口，左右各 3 根金黄竹节柱！）
    const ox0 = thX + Math.cos(a0) * (thR - 0.14), oz0 = thZ + Math.sin(a0) * (thR - 0.14);
    const ox1 = thX + Math.cos(a1) * (thR - 0.14), oz1 = thZ + Math.sin(a1) * (thR - 0.14);
    const oLen = Math.hypot(ox1 - ox0, oz1 - oz0);
    const oAng = Math.atan2(ox1 - ox0, oz1 - oz0);
    // 拐角枣红磁砖方柱
    thRails.push(tx(worldBox(0.32, 0.64, 0.32, 0.5, 0.6), ox0, thY + 0.92, oz0, 0, oAng, 0));
    if (i === 1) {
      // 正南入口左右各一段 0.78m 栏杆 + 3 根金黄竹节柱 + 入口两侧端柱
      for (const side of [0.13, 0.87]) {
        const sx = ox0 + (ox1 - ox0) * side, sz = oz0 + (oz1 - oz0) * side;
        thRails.push(tx(worldBox(0.24, 0.14, 0.78, 1, 0.2), sx, thY + 1.18, sz, 0, oAng, 0));
        const endF = side < 0.5 ? 0.26 : 0.74;
        thRails.push(tx(worldBox(0.28, 0.64, 0.28, 0.5, 0.6), ox0 + (ox1 - ox0) * endF, thY + 0.92, oz0 + (oz1 - oz0) * endF, 0, oAng, 0));
        for (let b = -1; b <= 1; b++) {
          const bf = side + b * 0.065;
          thBamboos.push(tx(bamCyl, ox0 + (ox1 - ox0) * bf, thY + 0.86, oz0 + (oz1 - oz0) * bf));
        }
      }
    } else {
      thRails.push(tx(worldBox(0.24, 0.14, oLen, 1, 0.2), (ox0 + ox1) * 0.5, thY + 1.18, (oz0 + oz1) * 0.5, 0, oAng, 0));
      for (let b = 0; b < 9; b++) {
        const bf = (b + 0.5) / 9;
        thBamboos.push(tx(bamCyl, ox0 + (ox1 - ox0) * bf, thY + 0.86, oz0 + (oz1 - oz0) * bf));
      }
      thInnerBench.push(tx(worldBox(0.38, 0.09, segLen - 0.2, 1, 1), mx, thY + 1.04, mz, 0, segAng, 0));
    }
  }
  addPart(ctx, thGrp, "th-columns", mergeGeos(thCols), M.pavilionRed);
  addPart(ctx, thGrp, "th-rails-red", mergeGeos(thRails), M.railRed);
  addPart(ctx, thGrp, "th-bamboo-posts", mergeGeos(thBamboos), M.bambooGold);
  addPart(ctx, thGrp, "th-frieze-stone", mergeGeos(thFrieze), M.stoneMid);
  addPart(ctx, thGrp, "th-inner-bench", mergeGeos(thInnerBench), M.stoneLight);

  // 「田汉亭 / Tianhan Pavilion」南面额枋匾额（严密贴合南正中额枋）
  addPart(ctx, thGrp, "th-plaque", tx(makeSignBox(1.16, 0.44, 0.08), thX, thY + 3.57, thZ + thColR * 0.866 + 0.10), M.tianhanPlaque);
  // 白平顶内天花 + 金黄琉璃瓦六角攒尖翘角顶 + 6 条金黄角脊 + 金黄宝顶
  addPart(ctx, thGrp, "th-soffit", tx(new THREE.CylinderGeometry(3.22, 3.22, 0.10, 6), thX, thY + 4.02, thZ, 0, Math.PI/6, 0), M.soffitWhite);
  addPart(ctx, thGrp, "th-roof", tx(curvedConicalRoof(6, 3.58, thY + 4.00, thY + 6.12, 0.30, 9), thX, 0, thZ, 0, 0, 0), M.tianhanRoof);
  const thRidges = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(thX, thY + 6.14, thZ),
      new THREE.Vector3(thX + Math.cos(a) * 1.75, thY + 4.68, thZ + Math.sin(a) * 1.75),
      new THREE.Vector3(thX + Math.cos(a) * 3.35, thY + 4.18, thZ + Math.sin(a) * 3.35),
      new THREE.Vector3(thX + Math.cos(a) * 3.68, thY + 4.46, thZ + Math.sin(a) * 3.68),
    ]);
    thRidges.push(new THREE.TubeGeometry(c, 12, 0.085, 6, false));
  }
  thRidges.push(tx(new THREE.CylinderGeometry(0.14, 0.24, 0.28, 12), thX, thY + 6.18, thZ));
  thRidges.push(tx(new THREE.SphereGeometry(0.20, 12, 10), thX, thY + 6.46, thZ));
  addPart(ctx, thGrp, "th-finial", mergeGeos(thRidges), M.glazeGold);

  // 田汉亭西南侧红框纪念碑「青年读书求学的好去处」
  const stX = thX - 3.21, stZ = thZ + 2.87;
  addPart(ctx, thGrp, "th-stele-frame", mergeGeos([
    tx(worldBox(1.42, 0.22, 0.72, 1, 1), stX, thY + 0.11, stZ),
    tx(worldBox(1.22, 0.22, 0.56, 1, 1), stX, thY + 0.33, stZ),
    tx(worldBox(1.00, 1.40, 0.42, 1, 1), stX, thY + 1.12, stZ),
    tx(worldBox(1.23, 0.18, 0.56, 1, 1), stX, thY + 1.91, stZ),
  ]), M.railRed);
  addPart(ctx, thGrp, "th-stele-face", tx(makeSignBox(0.70, 1.20, 0.04), stX, thY + 1.12, stZ + 0.21), M.tianhanStele);

  // =========================================================================
  // 5. 音乐亭 (-117.4, -26.6)
  //    实测：圆筒粉红拱墙（净宽 126cm 拱门、米色拱券盲龛和 48cm 门柱），
  //    青灰绿扇贝檐圆锥瓦顶 + 绿宝顶 + 内放马赛克方桌与水磨石长凳 + 棕竹丛
  // =========================================================================
  const muGrp = group(ctx, "music-pavilion-1to1", root);
  const muX = -117.4, muZ = -26.6, muY = HIGH_Y;
  const muR=2.22;
  // P70、P71、P78 从南面和东面都能透过拱门看到对面。门洞净宽 126 cm，
  // 两个门洞之间为浅色盲拱。将券墙及内壁按弧长卷到同一圆心。
  addPart(ctx,muGrp,"mu-base",tx(new THREE.CylinderGeometry(muR+0.12,muR+0.15,0.54,48),muX,muY+0.27,muZ),M.stoneMid);
  const muSteps=[],muPinkGeos=[],muCreamGeos=[];
  addPart(ctx,muGrp,"mu-ring-pebble",pavedRing(muX,muZ,3.87,.78,muY-.014,muY+.053,1.6),M.pebble);
  function curvedBay(geo,angle,radius){
    const p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const a=angle+p.getX(j)/muR, rad=radius+p.getZ(j);
      p.setXYZ(j,muX+rad*Math.sin(a),muY+0.54+p.getY(j),muZ+rad*Math.cos(a));
    }
    geo.computeVertexNormals();
    return geo;
  }
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    muPinkGeos.push(curvedBay(archedWall(muR*Math.PI/4,2.83,1.26,2.53,0.33),a,muR-0.165));
    if(i%2){
      const fill=new THREE.BoxGeometry(1.4,2.73,0.075,10,10,1).translate(0,1.363,0);
      muCreamGeos.push(curvedBay(fill,a,muR-0.19));
    } else {
      for(let k=0;k<3;k++){
        const rad=3.14-0.284*k;
        const arc=r=>Array.from({length:17},(_,j)=>{
          const t=a+.34*(j/8-1);
          return [muX+r*Math.sin(t),muZ+r*Math.cos(t)];
        });
        // 收到台基边缘，避开亭内地坪。最上级比地坪低 4 mm。
        muSteps.push(flatPoly([...arc(rad),...arc(2.32).reverse()],muY+k*.18,muY+(k+1)*.18-(k===2?.004:0)));
      }
    }
  }
  addPart(ctx,muGrp,"mu-steps",mergeGeos(muSteps),granite);
  addPart(ctx,muGrp,"mu-wall-pink",mergeGeos(muPinkGeos),M.musicPink);
  const niches=mergeGeos(muCreamGeos);
  const wear=[];
  for(let i=0;i<niches.attributes.position.count;i++){
    const pos=niches.attributes.position;
    const t=Math.min(1,Math.max(0,(pos.getY(i)-0.73)*1.42+0.19*Math.sin(pos.getX(i)*12+pos.getZ(i)*8)));
    wear.push(0.13+0.87*t,0.11+0.89*t,0.10+0.90*t);
  }
  niches.setAttribute("color",new THREE.Float32BufferAttribute(wear,3));
  addPart(ctx,muGrp,"mu-wall-niches",niches,M.musicCream);

  // 米粉色檐口环 + 白色天花 + 青灰绿圆锥瓦顶 + 绿琉璃宝顶 + 小LED灯
  addPart(ctx, muGrp, "mu-cornice", tx(new THREE.CylinderGeometry(muR + 0.14, muR + 0.06, 0.52, 24), muX, muY + 3.52, muZ), M.musicCream);
  addPart(ctx, muGrp, "mu-soffit", tx(new THREE.CylinderGeometry(muR + 0.25, muR + 0.25, 0.08, 24), muX, muY + 3.76, muZ), M.soffitWhite);
  addPart(ctx, muGrp, "mu-roof", tx(curvedConicalRoof(48, muR + 0.34, muY + 3.78, muY + 4.98, 0, 9), muX, 0, muZ), M.musicRoof);
  addPart(ctx, muGrp, "mu-finial", mergeGeos([
    tx(new THREE.CylinderGeometry(0.08, 0.15, 0.28, 10), muX, muY + 5.10, muZ),
    tx(new THREE.SphereGeometry(0.11, 10, 8), muX, muY + 5.30, muZ),
  ]), M.glazeGreen);
  addPart(ctx, muGrp, "mu-led", tx(worldBox(0.24, 0.20, 0.08, 1, 1), muX, muY + 3.55, muZ + muR + 0.14), M.lampGlass);

  // 音乐亭内部：方形马赛克石桌 + 3 条水磨石长凳（墨绿花瓶腿）
  addPart(ctx, muGrp, "mu-table-top", tx(worldBox(1.16, 0.08, 1.16, 1.16, 1.16), muX, muY + 1.32, muZ), M.musicTable);
  const muLegs = [];
  function baluster(x,z,h){
    return G.lathe([[0.074,0],[0.077,0.06],[0.05,h*0.31],[0.082,h*0.43],[0.05,h*0.62],
      [0.05,h-0.055],[0.09,h-0.045],[0.085,h]],{x:muX+x,y:muY+0.54,z:muZ+z,segments:10});
  }
  for (const dx of [-0.36, 0.36]) for (const dz of [-0.36, 0.36]) {
    muLegs.push(baluster(dx,dz,0.744));
  }
  const muBenches = [];
  for (const [ox, oz, rot] of [[-1.02, 0, Math.PI / 2], [1.02, 0, Math.PI / 2], [0, -1.02, 0]]) {
    muBenches.push(tx(worldBox(1.12, 0.07, 0.34, 1, 1), muX + ox, muY + 0.98, muZ + oz, 0, rot, 0));
    // P82 两侧凳面分别嵌有红、灰色水磨石。
    const inset=material(ctx,ox>0?"mu-bench-red":"mu-bench-grey",{
      map:LAK("pebble_path.png"),color:ox>0?"#984838":"#506160"
    });
    addPart(ctx,muGrp,"mu-inlay-"+ox,tx(worldBox(1.05,0.009,0.28,0.63,0.56),muX+ox,muY+1.016,muZ+oz,0,rot),inset);
    for(const s of [-1,1])muLegs.push(baluster(ox+s*Math.cos(rot)*0.38,oz-s*Math.sin(rot)*0.38,0.41));
  }
  // 缺坐板处只剩下两个残脚和一根横撑，见未标记近景。
  for(const x of [-0.41,0.41])muLegs.push(tx(new THREE.CylinderGeometry(0.073,0.08,0.061,10),muX+x,muY+0.57,muZ+1));
  muBenches.push(tx(worldBox(1.1,0.043,0.19),muX,muY+0.565,muZ+0.86,0,0.13));
  addPart(ctx, muGrp, "mu-benches", mergeGeos(muBenches), M.stoneLight);
  addPart(ctx, muGrp, "mu-legs-green", mergeGeos(muLegs), M.darkGreenMetal);

  // 在四个台阶间留出扇形种植带。老叶贴地披垂，较高的茎分层托起掌状叶。
  const palmRandom=makeRng(115369),fanCanes=[],fanVertices=[],fanColors=[],fanFaces=[];
  function strap(x,y,z,angle,length,width,lift,sag,tone){
    const dx=Math.cos(angle),dz=Math.sin(angle),bend=(palmRandom()-.5)*.24;
    const dry=palmRandom()<.055;
    for(let i=0;i<=6;i++){
      const t=i/6, span=length*t*(.7+.3*t), twist=bend*t*t;
      const h=y+length*t*(lift-sag*t);
      const half=width*(.04+.96*Math.sin(Math.PI*Math.pow(t,1.35)));
      const k=fanVertices.length/3;
      for(const side of [-1,0,1]){
        const off=side*half+twist;
        fanVertices.push(x+span*dx-off*dz,h+(side?0:half*.34),z+span*dz+off*dx);
        const f=tone*(.52+.73*t)*(side?1:1.18);
        if(dry)fanColors.push(.26*f,.19*f,.061*f);
        else fanColors.push((.024+.052*t)*f,(.109+.127*t)*f,.032*f);
      }
      if(i)for(const j of [k,k+1])fanFaces.push(j-3,j,j+1,j-3,j+1,j-2);
    }
  }
  for(let q=0;q<4;q++)for(let k=0;k<14;k++){
    const a=Math.PI*(.25+.5*q)+(k+palmRandom()-7)*.048;
    const tall=k%3===1, r=muR+(tall?.32:.55)+palmRandom()*.26;
    const x=muX+Math.cos(a)*r,z=muZ+Math.sin(a)*r;
    const h=tall?.92+palmRandom()*.86:.18+palmRandom()*.44;
    const lean=.15*(palmRandom()-.5),sway=.18*(palmRandom()-.5);
    fanCanes.push(G.tube([[x,muY-.025,z],[x+lean*.29,muY+h*.45,z+sway*.61],
      [x+lean,muY+h,z+sway]],.013,{tubularSegments:4,radialSegments:5}));
    const phase=palmRandom()*6.28;
    for(let tier=0;tier<(tall?6:14);tier++){
      const level=tall?1-tier*.107:1,dir=phase+2.4*tier;
      const lift=(tall?1.15-tier*.186:1.45-tier*.065)+.14*palmRandom();
      const size=.37+.28*palmRandom(),tone=.64+.58*palmRandom();
      const fan=tall?3:0;
      for(let j=-fan;j<=fan;j++){
        strap(x+lean*level,muY+h*level,z+sway*level,dir+j*.156,
          size*(1-.062*Math.abs(j)),tall?.034:.046,lift,
          tall?.76+palmRandom()*.17:Math.min(lift+h/size-.1,1.24),tone);
      }
    }
  }
  // 低丛从土面抽叶，沿盲拱两侧加密，阶前留空。
  for(let q=0;q<4;q++)for(let i=0;i<17;i++){
    const a=Math.PI*(.25+.5*q)+(i+palmRandom()-8.5)*.044;
    const r=2.51+.54*palmRandom();
    const x=muX+Math.cos(a)*r,z=muZ+Math.sin(a)*r;
    const size=.38+.26*palmRandom(),tone=.64+.45*palmRandom();
    for(let j=0;j<14;j++){
      const dir=j*2.4+a+palmRandom()*.57,outer=j/14;
      const len=size*(.56+.34*outer+.17*palmRandom());
      const lift=2.45-1.26*outer;
      strap(x,muY-.009,z,dir,len,.026+.018*palmRandom(),lift,
        lift-(1-outer)*.89-.16,tone);
    }
  }
  const fanFronds=new THREE.BufferGeometry();
  fanFronds.setAttribute("position",new THREE.Float32BufferAttribute(fanVertices,3));
  fanFronds.setAttribute("color",new THREE.Float32BufferAttribute(fanColors,3));
  fanFronds.setIndex(fanFaces);
  fanFronds.computeVertexNormals();
  addPart(ctx,muGrp,"mu-rhapis-stems",mergeGeos(fanCanes),material(ctx,"rhapis-canes",{color:"#59632d"}));
  addPart(ctx,muGrp,"mu-rhapis-leaves",fanFronds,material(ctx,"rhapis-fans",{color:"#ffffff",doubleSided:true,roughness:.85}));
  // 114 东侧小径旁的单桶架，折边薄板围出敞口，顶盖上方留提梁。
  const binX=muX+4.89,binZ=muZ+.84;
  const binParts=[
    G.tube([[-.23,0,0],[-.23,1.15,0],[-.21,1.36,0],[-.14,1.39,0],
      [.14,1.39,0],[.21,1.36,0],[.23,1.15,0],[.23,0,0]],.019,{tubularSegments:36,radialSegments:8}),
    tx(new RoundedBoxGeometry(.46,.035,.39,2,.015),0,.96,0),
    tx(worldBox(.41,.19,.025),0,1.22,0),
    tx(worldBox(.416,.022,.312),0,.24,0)
  ];
  for(const s of [-1,1]){
    binParts.push(tx(worldBox(.416,.47,.012),0,.477,s*.15),
      tx(worldBox(.013,.47,.30),s*.20,.477,0),
      tx(worldBox(.43,.021,.022),0,.707,s*.15),
      tx(worldBox(.022,.021,.30),s*.205,.707,0),
      tx(new THREE.CylinderGeometry(.052,.056,.04,12),s*.23,.02,0));
  }
  addPart(ctx,muGrp,"mu-trash-bin",mergeGeos(binParts).translate(binX,muY,binZ),
    material(ctx,"mu-brushed-steel",{color:"#d2cfc1",roughness:.54,metalness:.16}));

  // =========================================================================
  // 6. 湖心岛 + 荷风拂柳亭 (-144.5, 30.6) + 四座无缝衔接小拱桥 + 平滑柳堤
  //    + 宽阔浓荫图书馆绿堤岛 + 中山图书馆白栏杆绿花园（严格对照 DJI_0308/0310/0311 及 15 张实拍）
  // =========================================================================
  const islandGrp = group(ctx, "hefeng-island-and-bridges", root);
  const hfX = -144.5, hfZ = 30.6, hfY = -0.91;

  // 平滑 24 边圆润砖砌驳岸湖心岛（rx = 5.65m, rz = 4.95m，岛面标高 hfY=-0.91）
  const islandPoly = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rx = 5.65 + 0.18 * Math.cos(a * 2);
    const rz = 4.95 + 0.15 * Math.sin(a * 2);
    islandPoly.push([hfX + Math.cos(a) * rx, hfZ + Math.sin(a) * rz]);
  }
  addPart(ctx, islandGrp, "island-revetment", flatPoly(islandPoly, BED_Y - 0.04, hfY, 3.0), M.brickRev);
  addPart(ctx, islandGrp, "island-paving", flatPoly(islandPoly, hfY - 0.02, hfY + 0.025, 4.0), M.concrete);
  // 岛周低花岗岩护岸石沿（精准在东[-138.9,30.6]、东南[-140.0,34.4]、西[-150.1,31.3]三个桥口留出平整通道！）
  const bridgeOpenings = [[-138.9, 30.6], [-140.0, 34.4], [-150.1, 31.3]];
  const islandCurbGeos = [];
  for (let i = 0; i < islandPoly.length; i++) {
    const p0 = islandPoly[i], p1 = islandPoly[(i + 1) % islandPoly.length];
    const mx = (p0[0] + p1[0]) * 0.5, mz = (p0[1] + p1[1]) * 0.5;
    if (bridgeOpenings.some(([ox, oz]) => Math.hypot(mx - ox, mz - oz) < 1.65)) continue;
    islandCurbGeos.push(...wallAlong([p0, p1], 0.24, hfY, hfY + 0.28, 1.8, 0.45));
  }
  addPart(ctx, islandGrp, "island-curb", mergeGeos(islandCurbGeos), M.stoneLight);
  // 岛西北小草坪（衬托太湖石）
  addPart(ctx, islandGrp, "island-grass-nw", flatPoly([
    [-146.4, 26.8], [-149.4, 28.4], [-149.6, 30.4], [-146.8, 30.6], [-145.6, 28.2],
  ], hfY + 0.01, hfY + 0.06, 3.0), M.groveGrass);

  // 荷风拂柳亭（6 根砖红方柱 + 5 面石坐凳竖格栅 + 中心圆石桌 + 深绿镂空窗楣 + 绿牌 + 绿脊赭黄瓦撞色翘角顶）
  const hfR = 2.15;
  const hfCols = [], hfBench = [], hfGrille = [], hfLattice = [];
  for (let i = 0; i < 6; i++) {
    const a0 = i * Math.PI / 3-Math.PI/6;
    const a1 = a0+Math.PI/3;
    const cx = hfX + Math.cos(a0) * hfR, cz = hfZ + Math.sin(a0) * hfR;
    hfCols.push(tx(worldBox(0.32, 3.18, 0.32, 0.5, 1.5), cx, hfY + 1.59, cz, 0, -a0, 0));

    const cx1 = hfX + Math.cos(a1) * hfR, cz1 = hfZ + Math.sin(a1) * hfR;
    const mx = (cx + cx1) * 0.5, mz = (cz + cz1) * 0.5;
    const len = Math.hypot(cx1 - cx, cz1 - cz);
    const ang = Math.atan2(cx1 - cx, cz1 - cz);
    hfCols.push(tx(worldBox(0.24, 0.22, len, 1, 1), mx, hfY + 2.74, mz, 0, ang, 0));
    addFret(hfLattice,cx,cz,cx1,cz1,hfY+3.035,0.389,5);
    if (i !== 0 && i !== 3) {
      hfBench.push(tx(worldBox(0.42, 0.10, len - 0.22, 1, 1), mx, hfY + 0.56, mz, 0, ang, 0));
      for (let g = 0; g < 6; g++) {
        const gf = (g + 0.5) / 6;
        hfGrille.push(tx(worldBox(0.10, 0.44, 0.08, 1, 1), cx + (cx1 - cx) * gf, hfY + 0.28, cz + (cz1 - cz) * gf, 0, ang, 0));
      }
    }
  }
  addPart(ctx, islandGrp, "hf-columns", mergeGeos(hfCols), M.pavilionRed);
  addPart(ctx, islandGrp, "hf-benches", mergeGeos(hfBench), M.stoneLight);
  addPart(ctx, islandGrp, "hf-grilles", mergeGeos(hfGrille), M.stoneMid);
  addPart(ctx, islandGrp, "hf-lattice", mergeGeos(hfLattice), M.darkGreenMetal);
  addPart(ctx, islandGrp, "hf-center-table", mergeGeos([
    tx(new THREE.CylinderGeometry(0.48, 0.48, 0.12, 16), hfX, hfY + 0.78, hfZ),
    tx(new THREE.CylinderGeometry(0.16, 0.26, 0.66, 12), hfX, hfY + 0.40, hfZ),
  ]), M.stoneMid);
  addPart(ctx, islandGrp, "hf-plaque", tx(makeSignBox(1.12, 0.34, 0.06), hfX + hfR * 0.866+0.157, hfY + 2.74, hfZ, 0, Math.PI / 2, 0), M.hefengPlaque);
  addPart(ctx, islandGrp, "hf-soffit", tx(new THREE.CylinderGeometry(2.65, 2.65, 0.08, 6), hfX, hfY + 3.22, hfZ), M.soffitWhite);
  addPart(ctx, islandGrp, "hf-roof-orange", tx(curvedConicalRoof(6, 3.12, hfY + 3.24, hfY + 5.72, 0.36, 9), hfX, 0, hfZ), M.hefengRoof);
  const hfRidges = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3-Math.PI/6;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hfX, hfY + 5.74, hfZ),
      new THREE.Vector3(hfX + Math.cos(a) * 1.45, hfY + 4.02, hfZ + Math.sin(a) * 1.45),
      new THREE.Vector3(hfX + Math.cos(a) * 2.85, hfY + 3.36, hfZ + Math.sin(a) * 2.85),
      new THREE.Vector3(hfX + Math.cos(a) * 3.26, hfY + 3.68, hfZ + Math.sin(a) * 3.26),
    ]);
    hfRidges.push(new THREE.TubeGeometry(curve, 14, 0.095, 7, false));
  }
  hfRidges.push(tx(new THREE.CylinderGeometry(0.12, 0.22, 0.26, 10), hfX, hfY + 5.84, hfZ));
  hfRidges.push(tx(new THREE.SphereGeometry(0.18, 12, 10), hfX, hfY + 6.08, hfZ));
  addPart(ctx, islandGrp, "hf-green-ridges", mergeGeos(hfRidges), M.glazeGreen);

  // P66、P83 从东岸看牌在入口左侧。岛东南侧并排两块绿色「加强安全教育 / 六不准」立牌 + 西北黑色太湖奇石
  const sfPosts = [], sfFront = [], sfBack = [];
  for (const dz of [-0.55, 0.55]) {
    const sx = hfX + 2.75, sz = hfZ + 2.42 + dz;
    sfPosts.push(tx(new THREE.CylinderGeometry(0.025, 0.025, 1.85, 6), sx, hfY + 0.92, sz - 0.42));
    sfPosts.push(tx(new THREE.CylinderGeometry(0.025, 0.025, 1.85, 6), sx, hfY + 0.92, sz + 0.42));
    sfFront.push(tx(makeSignBox(0.04, 1.24, 0.98), sx + 0.02, hfY + 1.32, sz));
    sfBack.push(tx(makeSignBox(0.04, 1.24, 0.98), sx - 0.02, hfY + 1.32, sz));
  }
  addPart(ctx, islandGrp, "hf-safety-posts", mergeGeos(sfPosts), M.darkLamp);
  addPart(ctx, islandGrp, "hf-safety-front", mergeGeos(sfFront), M.hefengSafety);
  addPart(ctx, islandGrp, "hf-safety-back", mergeGeos(sfBack), M.hefengSixNo);
  // P61、76 石块中间能看到水面。孔洞和倾斜杆分开建模。
  const rock=new THREE.Shape();
  rock.moveTo(-0.8,0);
  for(const [x,y] of [[-0.62,0.24],[-0.71,0.44],[-0.56,0.72],[-0.82,0.91],[-0.54,1.17],
    [-0.17,1.28],[0.1,1.21],[0.38,1.32],[0.74,1.08],[0.81,0.74],[0.64,0.33],[0.92,0]]){
    rock.lineTo(x,y);
  }
  rock.closePath();
  for(const [x,y,a,b] of [[-0.18,0.61,0.37,0.30],[0.52,0.78,0.093,0.18],[0.38,0.29,0.10,0.07]]){
    const hole=new THREE.Path();
    hole.absellipse(x,y,a,b,0,Math.PI*2,false,0.21);
    rock.holes.push(hole);
  }
  const stoneGeo=new THREE.ExtrudeGeometry(rock,{depth:0.41,bevelEnabled:true,bevelThickness:0.09,bevelSize:0.048,bevelSegments:2,curveSegments:9});
  addPart(ctx,islandGrp,"hf-taihu-rock",mergeGeos([
    tx(stoneGeo,-147.6,hfY+0.05,28.52,-0.14,0.58),
    blob(0.26,0.28,0.39,rng,-147.97,hfY+0.19,29.18),
    blob(0.39,0.42,0.32,rng,-146.94,hfY+0.22,28.47),
  ]),M.stoneDark);
  addPart(ctx,islandGrp,"hf-wood-post",G.tube([[-147.27,hfY+0.04,29.17],[-147.53,1.87,29.22],[-147.93,5.92,29.27]],0.052),M.bark);
  const leads=[];
  for(const d of [0,0.16,0.35]){
    leads.push(G.tube([[-147.93,5.75-d,29.27],[-135.43,5.52-d,22.94],[-123.05,6.92-d,16.5]],0.012,
      {radialSegments:4,tubularSegments:12}));
  }
  addPart(ctx,islandGrp,"hf-wires",mergeGeos(leads),M.darkLamp);

  // --- 两端可不等高的微拱桥面、弧形桥孔和三段式石栏 ---
  function buildSmallArchBridge(name, p0, p1, style = "redwhite", bw = 2.25, yStart = -0.54, yEnd = -0.54) {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    const cx = (p0[0] + p1[0]) * 0.5, cz = (p0[1] + p1[1]) * 0.5;
    const ang = Math.atan2(dx, dz);
    const br = group(ctx, name, islandGrp);
    const deckGeos = [], wallGeos = [], panelGeos = [], brickGeos = [];
    const totalLen = len + 1.5; // 两端各多延 0.75m 稳稳咬合进岸台/湖心岛/堤道，彻底零缝隙！
    // P53、P58 灰石桥和图书馆方向的红白桥各有一个弧形孔。
    // 按同一组纵向采样构建桥面、腹壁和护栏，使不同标高的桥头都落地。
    const deckY=z=>yStart+(yEnd-yStart)*(0.5+z/totalLen)+0.20*Math.cos(Math.PI*z/totalLen);
    const curve=Array.from({length:25},(_,i)=>[0,(i/24-0.5)*totalLen]);
    deckGeos.push(slopedStripGeo(curve,bw/2,p=>deckY(p[1])-0.18,p=>deckY(p[1])+0.015,2,0.7));
    const radius=Math.min(len*0.29,1.60);
    const soffit=new THREE.Shape();
    soffit.moveTo(-totalLen/2,BED_Y);
    soffit.lineTo(-radius,BED_Y);
    for(let k=0;k<=22;k++){
      const a=Math.PI*k/22;
      soffit.lineTo(-radius*Math.cos(a),LAKE_Y-0.08+Math.sin(a)*0.79);
    }
    soffit.lineTo(radius,BED_Y);
    soffit.lineTo(totalLen/2,BED_Y);
    for(const [,z] of [...curve].reverse())soffit.lineTo(z,deckY(-z)-0.13);
    soffit.closePath();
    brickGeos.push(new THREE.ExtrudeGeometry(soffit,{depth:bw-0.04,bevelEnabled:false})
      .translate(0,0,-(bw-0.04)/2).rotateY(Math.PI/2));
    const railLen=len+0.27;
    for(const d of [-1,1]){
      const x=d*(bw/2-0.105);
      const rail=Array.from({length:21},(_,i)=>[x,(i/20-0.5)*railLen]);
      const rise=z=>0.865-Math.max(0,Math.abs(z/railLen)-0.2)*1.60;
      wallGeos.push(slopedStripGeo(rail,0.105,p=>deckY(p[1])-0.055,p=>deckY(p[1])+rise(p[1]),1.5,1));
      panelGeos.push(slopedStripGeo(rail.slice(1,-1),0.113,p=>deckY(p[1])+0.16,p=>deckY(p[1])+rise(p[1])-0.12,2,0.56));
      for(const f of [-0.49,-0.2,0.2,0.49]){
        const z=f*railLen,h=rise(z)+0.17;
        wallGeos.push(tx(worldBox(0.28,h+0.08,0.28),x,deckY(z)+h/2-0.08,z));
        wallGeos.push(tx(worldBox(0.32,0.09,0.32),x,deckY(z)+h-0.018,z));
      }
    }
    const wallMat = style === "redwhite" ? M.railRed : M.stoneMid;
    addPart(ctx, br, `${name}-deck`, tx(mergeGeos(deckGeos), cx, 0, cz, 0, ang, 0), M.concrete);
    addPart(ctx, br, `${name}-brick`, tx(mergeGeos(brickGeos), cx, 0, cz, 0, ang, 0), M.brickRev);
    addPart(ctx, br, `${name}-wall`, tx(mergeGeos(wallGeos), cx, 0, cz, 0, ang, 0), wallMat);
    addPart(ctx, br, `${name}-panel`, tx(mergeGeos(panelGeos), cx, 0, cz, 0, ang, 0), M.whitePlaster);
  }

  // 四座严丝合缝的小拱桥（每座两端精准咬合各自真实标高！）
  // 1) 东红白短拱桥（下沉进岛路 [-135.0, 30.2, y=-0.93] → 荷风岛 [-139.2, 30.6, y=-0.91]）
  buildSmallArchBridge("bridge-east-hefeng", [-135.0, 30.2], [-139.2, 30.6], "redwhite", 2.25, neckY, hfY);
  // 2) 南 2m 灰白石小拱桥（荷风岛 [-140.0, 34.4, y=-0.91] → 柳堤北端 [-136.4, 41.2, y=-0.91]）
  buildSmallArchBridge("bridge-south-willow", [-140.0, 34.4], [-136.4, 41.2], "grey", 2.42, hfY, hfY);
  // 3) 西红白小拱桥（荷风岛 [-149.8, 31.3, y=-0.91] → 图书馆宽绿堤岛 [-155.6, 30.2, y=-0.91]）
  buildSmallArchBridge("bridge-west-hefeng", [-149.8, 31.3], [-155.6, 30.2], "redwhite", 2.25, hfY, hfY);
  // 4) 图书馆红白小拱桥（图书馆宽绿堤岛 [-177.2, 2.0, y=-0.91] → 中山图书馆高白栏杆南花园 [-179.3, -6.2, y=+0.08]，完美还原实拍高差！）
  buildSmallArchBridge("bridge-library-entry", [-177.2, 2.0], [-179.3, -6.2], "redwhite", 2.35, hfY, 0.19);

  // --- 平滑整块缓坡柳堤 (pavilion-path)：北段低位接南灰石桥，南段在 z=73.4 无缝汇入东坡亭东侧水泥大步道，绝不与半岛/广场打架！ ---
  const willowCtrl = [
    [-136.4, 40.8], [-136.2, 47.2], [-140.8, 56.5],
    [-144.2, 65.5], [-145.2, 73.2],
  ];
  const willowSpline = sampleSplineXZ(willowCtrl, 36);
  addPart(ctx, islandGrp, "willow-causeway-base", slopedStripGeo(willowSpline, 2.02, () => BED_Y - 0.04, (p) => willowY(p[1]) - 0.01, 3.0, 1.0), M.brickRev);
  // 实拍 #48：柳堤菱形混凝土主道两侧是浅灰植草石砖肩带，而非泥地或草坪！
  addPart(ctx, islandGrp, "willow-causeway-shoulder", slopedStripGeo(willowSpline, 1.92, (p) => willowY(p[1]) - 0.03, (p) => willowY(p[1]) + 0.008, 2.4, 0.5), M.grassBlockStone);
  addPart(ctx, islandGrp, "willow-causeway-paving", slopedStripGeo(willowSpline, 1.00, (p) => willowY(p[1]) - 0.01, (p) => willowY(p[1]) + 0.022, 2.2, 0.5), M.terrazzo);
  // 两侧 0.40m 高椭圆凹槽花岗岩矮石护墙（干净收口于 z<=72.4 与东坡亭半岛北岸石缘相接！）
  const willowWallSpline = willowSpline.filter((p) => p[1] <= 72.4);
  const wLeft = offsetPolyline(willowWallSpline, -1.88);
  const wRight = offsetPolyline(willowWallSpline, 1.88);
  addPart(ctx, islandGrp, "willow-low-walls", mergeGeos([
    slopedStripGeo(wLeft, 0.14, (p) => willowY(p[1]) - 0.02, (p) => willowY(p[1]) + 0.40, 2.2, 0.45),
    slopedStripGeo(wRight, 0.14, (p) => willowY(p[1]) - 0.02, (p) => willowY(p[1]) + 0.40, 2.2, 0.45),
  ]), M.willowCurb);
  // 柳堤监控杆（实拍 #48 东坡亭北口白杆监控！）+ 木质「水深危险」牌
  const cctvY = willowY(67.2), warnY = willowY(59.0);
  addPart(ctx, islandGrp, "willow-cctv-pole", mergeGeos([
    tx(new THREE.CylinderGeometry(0.05, 0.065, 3.8, 8), -142.8, cctvY + 1.90, 67.2),
    tx(worldBox(0.65, 0.06, 0.06, 1, 1), -142.8, cctvY + 3.71, 67.2),
    tx(worldBox(0.24, 0.34, 0.18, 1, 1), -142.8, cctvY + 2.51, 67.2),
  ]), M.steel);
  addPart(ctx, islandGrp, "willow-warn-wood", tx(worldBox(0.10, 0.85, 0.55, 1, 1), -143.6, warnY + 0.42, 59.0), M.woodBrown);

  // --- 通往中山图书馆的宽阔浓荫绿堤岛 (library-path)：与湖心岛同高 y=-0.91 ---
  const libCtrl = [
    [-155.3, 30.3], [-162.2, 27.4], [-169.4, 19.8], [-174.8, 10.6], [-177.3, 1.7],
  ];
  const libSpline = sampleSplineXZ(libCtrl, 42);
  const libHalfW = (t) => 1.72 + 2.95 * Math.pow(Math.sin(t * Math.PI), 0.62) + 0.32 * Math.sin(t * Math.PI * 5);
  const libGrassW = (t) => libHalfW(t) - 0.12;
  const libY = hfY;
  addPart(ctx, islandGrp, "lib-causeway-base", smoothStripPoly(libSpline, libHalfW, BED_Y - 0.04, libY, 3.0), M.brickRev);
  addPart(ctx, islandGrp, "lib-causeway-grass", smoothStripPoly(libSpline, libGrassW, libY - 0.02, libY + 0.045, 4.5), M.groveGrass);
  addPart(ctx, islandGrp, "lib-causeway-road", smoothStripPoly(libSpline, 1.05, libY + 0.02, libY + 0.07, 3.0), M.concrete);

  // 图书馆南院、北侧铺地和南洋杉由 zhongshan-library 统一放样，保留两堤的接桥点。

  // =========================================================================
  // 6B. 全新升级：1:1 实拍形态垂柳（粗壮斜探水面的弯曲枝干 + 不规则多层次扁阔柳冠
  //     + 透明镂空细碎垂柳帘）+ 浓密水岸垂枝灌木林（彻底告别呆板“绿蘑菇”！）
  // =========================================================================
  const wTrunkGeos = [], wCrownBright = [], wCrownMid = [], wCrownDeep = [];
  const wFrondGeos = [], wShrubCardGeos = [], wShrubCoreGeos = [];
  const frondCardGeo = flipUV(new THREE.PlaneGeometry(1.55, 2.35), { v: true });
  const shrubCardGeo = flipUV(new THREE.PlaneGeometry(2.15, 1.95), { v: true });

  // 真实斜卧老垂柳：40°-60° 粗干斜探水面 + 4 根拱形分叉大枝 + 9 团扁阔不规则柳冠 + 22 片透明镂空垂柳叶帘
  function addWeepingWillow(x, z, leanAngle, leanDist, height, scale = 1.0, baseY = -0.52) {
    const dx = Math.cos(leanAngle) * leanDist * scale;
    const dz = Math.sin(leanAngle) * leanDist * scale;
    const h = height * scale;
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, baseY, z),
      new THREE.Vector3(x + dx * 0.38, baseY + h * 0.46, z + dz * 0.38),
      new THREE.Vector3(x + dx * 0.78, baseY + h * 0.80, z + dz * 0.78),
      new THREE.Vector3(x + dx, baseY + h * 0.94, z + dz),
    ]);
    wTrunkGeos.push(new THREE.TubeGeometry(c, 9, 0.21 * scale, 7, false));

    const branchTips = [[x + dx, baseY + h * 0.96, z + dz]];
    // 4 根向四周及路面上空伸展的拱形大枝（形成真实柳堤绿荫隧道）
    for (const [dAng, ext, hMul] of [[-0.68, 2.3, 1.02], [0.68, 2.3, 0.98], [0.08, 2.5, 0.88], [2.55, 2.0, 1.08]]) {
      const ba = leanAngle + dAng;
      const pStart = c.getPoint(0.58 + rng() * 0.22);
      const ex = pStart.x + Math.cos(ba) * ext * scale;
      const ez = pStart.z + Math.sin(ba) * ext * scale;
      const ey = baseY + h * hMul + (rng() - 0.5) * 0.45;
      const bCurve = new THREE.CatmullRomCurve3([
        pStart,
        new THREE.Vector3((pStart.x + ex) * 0.5, (pStart.y + ey) * 0.5 + 0.55 * scale, (pStart.z + ez) * 0.5),
        new THREE.Vector3(ex, ey, ez),
      ]);
      wTrunkGeos.push(new THREE.TubeGeometry(bCurve, 6, 0.085 * scale, 6, false));
      branchTips.push([ex, ey, ez]);
    }

    // 沿每根大枝错落分布多角度镂空真柳叶卡片簇（彻底取代实心绿团！）
    const wCenter = [x + dx * 0.75, baseY + h * 0.82, z + dz * 0.75];
    for (let bi = 0; bi < branchTips.length; bi++) {
      const [bx, by, bz] = branchTips[bi];
      const rx = (1.35 + rng() * 0.65) * scale;
      const ry = (0.78 + rng() * 0.35) * scale;
      const rz = (1.25 + rng() * 0.65) * scale;
      const target = bi % 3 === 0 ? wCrownBright : (bi % 3 === 1 ? wCrownMid : wCrownDeep);
      target.push(makeLeafCardCluster(bx, by + 0.18 * scale, bz, rx, ry, rz, {
        cards: 7, rng, crownCenter: wCenter, droop: false, cardScale: 1.28,
      }));
      const subTarget = bi % 2 === 0 ? wCrownMid : wCrownBright;
      subTarget.push(makeLeafCardCluster(bx + (rng() - 0.5) * 1.2, by - 0.22, bz + (rng() - 0.5) * 1.2, rx * 0.78, ry * 0.85, rz * 0.78, {
        cards: 5, rng, crownCenter: wCenter, droop: true, cardScale: 1.22,
      }));

      // 每根枝头挂 4-5 片交叉透明镂空垂柳丝帘，轻盈垂落向水面！
      const nCurtains = 4 + (bi === 0 ? 2 : 0);
      for (let k = 0; k < nCurtains; k++) {
        const ca = (k / nCurtains) * Math.PI * 2 + rng() * 0.6;
        const cr = (0.35 + rng() * 1.05) * scale;
        const fx = bx + Math.cos(ca) * cr;
        const fz = bz + Math.sin(ca) * cr;
        const fhScale = (0.78 + rng() * 0.52) * scale;
        const fwScale = (0.78 + rng() * 0.48) * scale;
        const fy = by - 0.85 * fhScale;
        const rotY = ca + (rng() - 0.5) * 0.7;
        wFrondGeos.push(tx(frondCardGeo, fx, fy, fz, (rng() - 0.5) * 0.18, rotY, (rng() - 0.5) * 0.14, fwScale, fhScale, 1));
      }
    }
  }

  // 水岸羽状垂枝灌木/红千层丛（真叶卡片芯 + 垂枝羽叶面，紧贴水面垂挂）
  function addFeatheryShrub(x, z, scale = 1.0, baseY = 0.10) {
    const h = 1.85 * scale;
    wShrubCoreGeos.push(makeLeafCardCluster(x, baseY + 0.65 * scale, z, 0.95 * scale, 0.75 * scale, 0.95 * scale, {
      cards: 7, rng, crownCenter: [x, baseY + 0.35 * scale, z], cardScale: 1.32,
    }));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI + rng() * 0.35;
      const ox = (rng() - 0.5) * 0.45 * scale, oz = (rng() - 0.5) * 0.45 * scale;
      wShrubCardGeos.push(tx(shrubCardGeo, x + ox, baseY + h * 0.48, z + oz, (rng() - 0.5) * 0.22, a, (rng() - 0.5) * 0.18, scale * (0.9 + rng() * 0.35), scale * (0.85 + rng() * 0.35), 1));
    }
  }

  // 1) 柳堤 10 棵经典斜卧老垂柳（严格分布于 z∈[43.8, 70.5] 柳堤本段，绝不窜进东坡亭屋檐或苏轼坐像！）
  // P52、P54–56 及堤上反向近照。以弯道里程和横向偏距定根，
  // 斜干分别伸出两岸。原绝对坐标在弯道上会把几株树种到水中。
  const willowSpecs = [
    [3,1.40,0.32,3.22,4.74,0.83],[6,-1.38,3.37,3.8,4.18,0.97],
    [10,1.36,-0.19,2.71,5.06,1.04],[13,-1.42,2.91,4.13,3.07,1.12],
    [17,1.48,0.42,3.9,4.55,0.95],[20,-1.45,3.20,2.6,5.08,0.83],
    [24,1.4,0.17,3.64,3.93,1.1],[27,-1.37,3.42,4.36,2.57,1.02],
    [30,1.42,-0.21,3.08,5.14,0.96],[33,-1.39,2.83,2.94,4.48,1.12],
  ];
  for (const [i,d,a,reach,h,s] of willowSpecs){
    const [x,z]=offsetPolyline(willowSpline,d)[i];
    addWeepingWillow(x,z,a,reach,h,s,willowY(z)-0.09);
  }
  // 南灰石拱桥西侧实拍标志性茂密羽状垂枝大灌木丛（NR8...p4TVBMQ2ch & liPrCch 画面右前方，扎根于 hfY 堤肩！）
  addFeatheryShrub(-137.96,42.15,0.49,hfY-0.04);
  addFeatheryShrub(-137.87,43.04,0.77,hfY-0.04);
  addFeatheryShrub(-137.78,43.9,0.75,hfY-0.04);
  addFeatheryShrub(-134.6,42.23,0.46,hfY-0.04);

  // 2) 宽阔浓荫图书馆绿堤岛（DJI_0308 / DJI_0311：密密实实高低错落的水岸垂柳 + 阔叶树 + 垂到水面的浓密灌木林！）
  const libTrees = [
    [-157.8, 28.0, -0.9, 2.4, 4.2, 1.05],  [-159.5, 31.4, 2.1, 2.6, 4.4, 1.10],
    [-162.8, 25.2, -0.7, 2.8, 4.6, 1.15],  [-164.8, 28.6, 2.3, 2.7, 4.3, 1.08],
    [-166.8, 20.6, -0.5, 2.9, 4.8, 1.18],  [-170.2, 22.8, 2.4, 2.8, 4.5, 1.12],
    [-170.8, 15.2, -0.3, 2.7, 4.6, 1.14],  [-174.5, 16.4, 2.6, 2.6, 4.4, 1.08],
    [-173.4, 9.4, -0.2, 2.6, 4.5, 1.10],   [-177.2, 10.2, 2.7, 2.5, 4.2, 1.04],
    [-175.4, 4.8, -0.1, 2.4, 4.0, 1.00],   [-179.0, 4.6, 2.8, 2.3, 3.9, 0.96],
  ];
  // 以堤中心线约束根部，保留各株向水面探出的方位、枝长和高度。
  for(const [x,z,...shape] of libTrees){
    const i=libSpline.reduce((k,[a,b],j)=>Math.hypot(a-x,b-z)<Math.hypot(libSpline[k][0]-x,libSpline[k][1]-z)?j:k,0);
    const side=x<libSpline[i][0]?1:-1;
    const d=Math.min(libHalfW(i/42)-0.45,Math.max(1.62,Math.hypot(x-libSpline[i][0],z-libSpline[i][1])));
    addWeepingWillow(...offsetPolyline(libSpline,d*side)[i],...shape,libY+0.02);
  }

  // 沿图书馆绿堤岛两侧水岸密铺 30 丛高低错落的水岸垂枝灌木（枝叶自然探出砖驳岸挂向水面！）
  for (let i = 3; i < libSpline.length - 3; i += 2) {
    const t = i / (libSpline.length - 1);
    const p = libSpline[i], prev = libSpline[i - 1], next = libSpline[i + 1];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const l = Math.hypot(dx, dz) || 1;
    const nx = dz / l, nz = -dx / l;
    const hw = libHalfW(t) - 0.55;
    for (const side of [-1, 1]) {
      const sx = p[0] + nx * hw * side + (rng() - 0.5) * 0.9;
      const sz = p[1] + nz * hw * side + (rng() - 0.5) * 0.9;
      addFeatheryShrub(sx, sz, 1.05 + rng() * 0.65, libY - 0.06);
    }
  }
  // 图书馆南花园靠水白栏杆外侧垂挂绿藤灌木 + 院内茂密树丛（DJI_0310 / DJI_0311）
  for (const [vx, vz, sc] of [
    [-172.93, -18.0, 0.85], [-174.5, -15.38, 0.95], [-176.2, -10.25, 0.90],
    [-177.6, -7.8, 0.85], [-183.32, -7.62, 1.05], [-186.8, -11.2, 1.15],
    [-184.2, -14.5, 1.55], [-184.51, -16.13, 1.14], [-175.8, -19.2, 1.30],
  ]) {
    addFeatheryShrub(vx, vz, sc, 0.08);
  }

  const willowCardMats = getFloraCardMats(ctx, "willow");
  const shrubCardMats = getFloraCardMats(ctx, "shrub");
  addPart(ctx, islandGrp, "willow-trunks", mergeGeos(wTrunkGeos), M.willowBark);
  addPart(ctx, islandGrp, "willow-crowns-bright", mergeGeos(wCrownBright), willowCardMats.light);
  addPart(ctx, islandGrp, "willow-crowns-mid", mergeGeos(wCrownMid), willowCardMats.mid);
  addPart(ctx, islandGrp, "willow-crowns-deep", mergeGeos(wCrownDeep), willowCardMats.dark);
  addPart(ctx, islandGrp, "willow-fronds-alpha", mergeGeos(wFrondGeos), M.willowFrond);
  addPart(ctx, islandGrp, "shore-shrub-cores", mergeGeos(wShrubCoreGeos), shrubCardMats.dark);
  addPart(ctx, islandGrp, "shore-shrub-sprays", mergeGeos(wShrubCardGeos), M.shrubSpray);

  // =========================================================================
  // 7. 东坡亭 (-155.0, 83.2) + 扁舟亭 (-168.4, 96.0) + 苏轼坐像 + 东坡石拱桥 (-181.0, 115.5)
  //    严格按实拍航拍 (DJI_0300_f1 / DJI_0308_f1 / DJI_0432_f3 / DJI_0435_f1) & 地面实拍 (#01-#06, #14) 彻底重整：
  //    - 东坡亭北院、西院（至扁舟亭间）全为浅灰方砖庭院，绝非绿草地！
  //    - 东坡亭东侧为笔直连续 2.8m 水泥步道，南直接大广场，北接柳堤；靠荷花池侧为植草石砖带！
  //    - 前坪广场与主路为一整块平滑连续水泥硬地，直接贴合扁舟亭正门台阶，零碎块零错缝！
  //    - 绿草地仅精准保留实拍里真正有草的 3 小块规整区域（亭前花坛绿地 + 扁舟亭西侧水岸小角 + 东口路牌旁小草角）！
  // =========================================================================
  const dpGrp = group(ctx, "dongpo-pavilion-complex", root);

  // 1) 东坡亭+扁舟亭半岛主体：完整砖石驳岸直插湖床 BED_Y + 顶面铺浅灰方砖庭院地 (y_top = 0.080)！
  const dpPeninsula = [
    [-175.5, 110.4], [-174.6, 104.2], [-176.8, 95.4], [-176.6, 86.2],
    [-171.2, 77.2], [-163.0, 72.2], [-153.5, 71.0], [-145.6, 72.0],
    [-142.6, 77.6], [-142.0, 88.0], [-141.2, 96.4], [-163.0, 100.8], [-171.2, 103.2],
  ];
  addPart(ctx, dpGrp, "dp-peninsula-rev", flatPoly(dpPeninsula, BED_Y - 0.04, 0.075, 4.0), M.brickRev);
  addPart(ctx, dpGrp, "dp-peninsula-courtyard", flatPoly(dpPeninsula, 0.04, 0.080, 2.8), M.courtyardTile);

  // 实拍 #01 / #05 / #06 / #14 / #02：半岛北岸、西岸与荷花池西岸连续 0.36m 高浅灰花岗岩临水低矮护坎（在柳堤北口精准留出通道！）
  const dpNorthWestCurb = [
    [-174.6, 104.2], [-176.8, 95.4], [-176.6, 86.2],
    [-171.2, 77.2], [-163.0, 72.2], [-153.5, 71.0], [-146.8, 71.8],
  ];
  const dpEastLotusCurb = [
    [-143.4, 74.6], [-142.6, 77.6], [-142.0, 88.0], [-141.2, 96.4],
  ];
  addPart(ctx, dpGrp, "dp-peninsula-lake-curb", mergeGeos([
    ...wallAlong(dpNorthWestCurb, 0.28, 0.06, 0.42, 2.0, 0.45),
    ...wallAlong(dpEastLotusCurb, 0.28, 0.06, 0.42, 2.0, 0.45),
  ]), M.willowCurb);

  // 2) 一整块统一平滑的「东坡亭前坪大广场 + 东西校道」连续水泥硬地（y_top = 0.082，彻底告别碎片拼凑！）
  //    西接东坡石拱桥东端 (-175.5, 110.4) ~ (-173.6, 117.0)，北沿直接贴平扁舟亭正门、东坡亭前花坛线与荷花池南岸，东无缝连入 x=-98.0 主校道！
  const forecourtPoly = [
    [-175.5, 110.4], [-170.6, 107.8], [-171.0, 103.1], [-162.4, 100.6],
    [-146.6, 97.6], [-141.2, 96.4], [-126.0, 94.4], [-112.0, 92.6], [-109,92.34],[-109,99],[-98,99],
    [-98.0, 102.5], [-115.5, 103.6], [-131.5, 105.6], [-138.0, 106.8], [-166.0, 114.8], [-173.6, 117.0],
  ];
  addPart(ctx, dpGrp, "dp-forecourt-road", flatPoly(forecourtPoly, -0.02, 0.082, 6.0), M.concrete);

  // 东坡亭东侧笔直连续 2.8m 水泥步道（实拍 #02 & DJI_0435_f1：从柳堤北口 z=72.4 直通南侧大广场 z=97.6，严丝合缝与广场同一标高零突兀边线！）
  const dpEastWalkPoly = [
    [-146.6, 72.4], [-143.8, 72.8], [-143.8, 97.3], [-146.6, 97.6],
  ];
  addPart(ctx, dpGrp, "dp-east-concrete-walk", flatPoly(dpEastWalkPoly, 0.05, 0.083, 6.0), M.concrete);
  // 东侧步道与荷花池石坎之间的浅灰植草石砖带（实拍 #02 左侧，z∈[74.2, 91.5]）
  const dpEastBlockPoly = [
    [-143.8, 74.2], [-142.6, 77.6], [-142.0, 88.0], [-141.7, 91.5], [-143.8, 91.5],
  ];
  addPart(ctx, dpGrp, "dp-east-grassblock", flatPoly(dpEastBlockPoly, 0.05, 0.084, 2.2), M.grassBlockStone);

  // 3) 严格按实拍仅保留 3 小块规整绿草地（顶面 y=0.088，边缘干净整齐，绝不铺满后院与步道！）
  //    (a) 东坡亭前厅正门花坛绿地（DJI_0432_f3 & DJI_0435_f1）
  const dpFrontLawnPoly = [
    [-162.8, 100.4], [-163.0, 91.8], [-159.6, 91.8], [-159.6, 94.7],
    [-150.4, 94.7], [-150.4, 91.8], [-146.8, 91.8], [-146.8, 97.6],
  ];
  //    (b) 扁舟亭西侧靠水湾窄三角绿坡（DJI_0300_f1 & #77，严格留在扁舟亭西侧，绝不挡扁舟亭正门！）
  const bzWestLawnPoly = [
    [-175.4, 110.2], [-174.6, 104.2], [-176.4, 96.0], [-173.4, 96.0], [-171.2, 103.2], [-170.6, 107.8],
  ];
  //    (c) 东坡亭东南角路牌旁小草角（DJI_0435_f1 荷花池转角）
  const dpSeSignLawnPoly = [
    [-143.8, 91.5], [-141.7, 91.5], [-141.2, 96.4], [-143.8, 96.8],
  ];
  addPart(ctx, dpGrp, "dp-front-garden-lawn", flatPoly(dpFrontLawnPoly, 0.06, 0.088, 3.6), M.groveGrass);
  addPart(ctx, dpGrp, "bz-west-shore-lawn", flatPoly(bzWestLawnPoly, 0.06, 0.088, 3.6), M.groveGrass);
  addPart(ctx, dpGrp, "dp-se-sign-lawn", flatPoly(dpSeSignLawnPoly, 0.06, 0.088, 3.0), M.groveGrass);
  // 扁舟亭西侧草坪与西北方砖庭院之间加一道整齐浅灰花岗岩边石（零生硬贴片感）
  addPart(ctx, dpGrp, "bz-west-lawn-edging", mergeGeos(wallAlong([[-176.4, 96.0], [-173.4, 96.0]], 0.16, 0.06, 0.12, 2.0, 0.3)), M.roadCurb);

  // 南端从主路的北边界开始接坡，向东、西和对面路缘逐渐回到主路高度。
  // 在同一网格上放样路面与黄线，避免原水平板悬在路口上方。
  function apron(marking){
    const positions=[],uv=[],idx=[];
    const cols=66,rows=marking?1:30;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const x=-109+16.2*i/cols;
      const z=marking?95.175+Math.max(0,-x-98)*0.11+0.15*j:91.5+7.5*j/rows;
      positions.push(x,southGrade(x,z)+(marking?0.012:0),z);
      uv.push(x/5,z/5);
      if(i&&j){
        const k=j*(cols+1)+i;
        idx.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();return g;
  }
  addPart(ctx,dpGrp,"lake-south-exit",apron(false),M.concrete);
  addPart(ctx,dpGrp,"lake-south-line",apron(true),M.roadYellow);
  // 两侧路肩沿汇入口收口。西侧接低护墙，东侧承托游乐园前的高地。
  const endShoulder=[[-98.18,91.47],[-92.8,91.47]];
  addPart(ctx,dpGrp,"lake-south-return",slopedStripGeo(endShoulder,0.05,BED_Y,0.092,2,1.4),M.rubble);
  const yellowLinePts=sampleSplineXZ([[-109,96.46],[-116,97.4],[-138,102.6],[-160,109.2],[-174.6,113.7]],28);
  addPart(ctx,dpGrp,"dp-road-yellow",smoothStripPoly(yellowLinePts,0.075,0.082,0.089,2),M.roadYellow);

  // 东西主路南侧方砖人行道（x∈[-131.5, -98.0] 紧贴文化长廊墙，带规整路缘石，在 x=-98.0 与附中人行道零落差衔接！）
  const southWalkPoly = [[-131.5, 103.2], [-115.5, 101.2], [-98.0, 99.0], [-98.0, 102.5], [-115.5, 103.6], [-131.5, 105.6]];
  addPart(ctx, dpGrp, "dp-south-sidewalk", flatPoly(southWalkPoly, 0.06, 0.16, 3.0), M.sidewalkGreyTile);
  addPart(ctx, dpGrp, "dp-south-sidewalk-curb", mergeGeos(wallAlong([[-131.5, 103.2], [-115.5, 101.2], [-98.0, 99.0]], 0.18, 0.07, 0.17, 2.0, 0.4)), M.roadCurb);

  // 442、445、0436：靠湖一排石凳，靠路一排树穴，转角处放宽并倒圆。
  const corner=Array.from({length:17},(_,i)=>{
    const a=i*Math.PI/32;
    return [-104.99+2.11*Math.cos(a),91.56+2.11*Math.sin(a)];
  });
  const curb=[...corner,[-109,94.16],[-116,95.06],[-136.5,97.6]];
  const pockets=terraceTrees.map(({x,z,r},i)=>i?
    [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]]:
    Array.from({length:36},(_,k)=>[x+r*Math.cos(k*Math.PI/18),z+r*Math.sin(k*Math.PI/18)]));
  // 445：车行道边为大方砖，过树穴后为细格砖。两片铺装共用分界线。
  const deck=group(ctx,"dp-north-sidewalk",dpGrp);
  const seam=[[-136.5,95.21],[-125,93.72],[-116,92.55],[-110,91.77],[-107.62,91.45]];
  addPart(ctx,deck,"terrace-paving-inner",
    flatPoly([...terraceBank.slice(1,-1),...seam.slice().reverse()],.018,terraceY,.94),M.sidewalkGreyTile);
  addPart(ctx,deck,"terrace-paving-road",
    flatPoly([terraceBank[0],terraceBank[1],...seam,terraceBank.at(-2),terraceBank.at(-1),...curb],.018,terraceY,2.56,pockets),M.sidewalkGreyTile);
  const edging=[slopedStripGeo(curb,.083,-1.27,terraceY+.012,1.8,.46)];
  for(const {x,z,r} of terraceTrees.slice(1)){
    for(const s of [-1,1]){
      edging.push(tx(worldBox(2*r,.125,.077),x,.107,z+s*r));
      edging.push(tx(worldBox(.077,.125,2*r-.078),x+s*r,.107,z));
    }
  }
  addPart(ctx,dpGrp,"dp-north-sidewalk-curb",mergeGeos(edging),M.roadCurb);
  const benchGeos = [];
  for (const [bx,bz] of [[-128.1,93.32],[-122.02,92.5],[-119.85,92.2],[-116.4,91.71],[-109.92,90.76],[-108.25,90.54]]) {
    benchGeos.push(tx(new RoundedBoxGeometry(1.28,.45,.46,1,.016),bx,terraceY+.22,bz,0,.135));
  }
  addPart(ctx, dpGrp, "dp-north-stone-benches", mergeGeos(benchGeos), M.stoneMid);
  addPart(ctx, dpGrp, "dp-north-sign-frame", mergeGeos([
    tx(worldBox(0.08, 1.55, 0.08, 1, 1), -112.06, .93, 90.83),
    tx(worldBox(0.08, 1.55, 0.08, 1, 1), -110.86, .93, 90.67),
    tx(worldBox(1.32, .85, .06, 1, 1), -111.46, 1.25, 90.75, 0, .133, 0),
  ]), M.woodBrown);

  // 保留原节点名以便局部更新。墙后改为居民巷道底坪，种植面独立于宅基地。
  const seSouthGround = [
    [-112.5,103.3],[-98,102.4],[-44,102.4],[-44,178.8],[-52,176.8],[-90,138.15],
    [-95,135.6],[-103,134.9],[-112.5,135.3],
  ];
  addPart(ctx, dpGrp, "se-south-campus-lawn", flatPoly(seSouthGround, -.13, .019, 5), M.concrete);

  // --- 东坡亭本体 1:1 博物馆级精细重构 (cx = -155.0, cz = 83.2 主殿 + z = 91.5 前厅抱厦) ---
  const dpx = -155.0, dpz = 83.2;
  const dpy = 0.08;

  // 1) 台基与暖红方砖内殿地面 + 实拍 #01/#04/#14 贴墙 0.9m 宽光滑水泥散水带（绝不悬浮、绝不撞扁舟亭！）
  addPart(ctx, dpGrp, "dp-main-plinth", tx(worldBox(15.6, 0.44, 10.8, 2, 1), dpx, dpy + 0.22, dpz), M.stoneMid);
  addPart(ctx, dpGrp, "dp-main-floor-red", tx(worldBox(11.0, 0.06, 6.4, 1.8, 1.8), dpx, dpy + 0.45, dpz), M.dongpoFloorRed);
  addPart(ctx, dpGrp, "dp-porch-plinth", tx(worldBox(9.2, 0.36, 6.4, 2, 1), dpx, dpy + 0.18, dpz + 8.3), M.stoneLight);
  addPart(ctx, dpGrp, "dp-porch-step", tx(worldBox(5.2, 0.18, 0.85, 1.5, 0.5), dpx, dpy + 0.09, dpz + 11.75), M.stoneMid);
  // 贴紧主殿北、西、东三面台基的 0.9m 光滑水泥散水（实拍 #01 标注 0.8m & #14 标注 1m！）
  addPart(ctx, dpGrp, "dp-apron-concrete", mergeGeos([
    tx(worldBox(17.4, 0.02, 0.95, 4.0, 0.6), dpx, dpy + 0.01, dpz - 5.88),
    tx(worldBox(0.95, 0.02, 11.4, 0.6, 3.0), dpx - 8.28, dpy + 0.01, dpz),
    tx(worldBox(0.95, 0.02, 11.4, 0.6, 3.0), dpx + 8.28, dpy + 0.01, dpz),
  ]), M.concrete);
  // 东坡亭北面方砖后院石凳（实拍 #01 / #03！）+ 西北水岸「六不准」安全提示牌（实拍 #01 / #06 / #14！）
  addPart(ctx, dpGrp, "dp-north-bench", mergeGeos([
    tx(worldBox(1.55, 0.10, 0.46, 1, 1), -153.2, dpy + 0.44, 74.2),
    tx(worldBox(0.14, 0.40, 0.40, 1, 1), -153.8, dpy + 0.20, 74.2),
    tx(worldBox(0.14, 0.40, 0.40, 1, 1), -152.6, dpy + 0.20, 74.2),
    tx(worldBox(1.55, 0.42, 0.08, 1, 1), -153.2, dpy + 0.68, 74.0, -0.18, 0, 0),
  ]), M.stoneMid);
  addPart(ctx, dpGrp, "dp-nw-sixno-posts", mergeGeos([
    tx(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), -163.8, dpy + 0.78, 74.6),
    tx(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 6), -162.8, dpy + 0.78, 74.0),
  ]), M.darkLamp);
  addPart(ctx, dpGrp, "dp-nw-sixno-board", tx(makeSignBox(1.18, 0.82, 0.05), -163.3, dpy + 1.28, 74.3, 0, 0.54, 0), M.hefengSixNo);

  // 2) 真正通透可望见内殿的「正殿暖粉红墙体 + 半圆大拱券门 + 东坡先生石刻供壁 + 镂空花窗 + 清代碑刻」
  //    (严格按实拍 EbjQ4ZGprVlh6 测得 334cm 门跨 & EcjQ4ZGp0eExn 测得 78x176 镜框 + 44cm 壁柱 + 100x40 双石碑！)
  function moonGateWall(w, h, rHole, thick) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, h * 0.47, rHole, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    g.translate(0, 0, -thick / 2);
    g.computeVertexNormals();
    return g;
  }

  const hallH=3.72;
  const openScreens=[];
  function screenWall(w,d,ox){
    // P30、P31 与内堂反拍。花窗在墙上穿透，内外共用同一副菱形砖格。
    const shape=new THREE.Shape();
    shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(w/2,hallH);shape.lineTo(-w/2,hallH);shape.closePath();
    for(const dx of [-3.65,3.65]){
      const mx=dx-ox;
      if(Math.abs(mx)>w/2) continue;
      const hole=new THREE.Path();
      hole.moveTo(mx-0.91,0.87);hole.lineTo(mx-0.91,2.89);hole.lineTo(mx+0.91,2.89);hole.lineTo(mx+0.91,0.87);hole.closePath();
      shape.holes.push(hole);
    }
    return new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}).translate(0,0,-d/2);
  }
  for(const dx of [-3.65,3.65])for(const dz of [-3.2,3.2]){
    const x=dpx+dx,z=dpz+dz,y=dpy+0.44+1.88;
    for(const s of [-1,1]){
      openScreens.push(tx(worldBox(0.09,2.10,0.405),x+s*0.905,y,z),
        tx(worldBox(1.78,0.08,0.407),x,y+s*1.01,z));
      for(let i=-8;i<=8;i++){
        const b=i*0.21, l=Math.max(-0.875,-0.98-b), u=Math.min(0.875,0.98-b);
        if(u<=l) continue;
        const mid=(l+u)/2;
        openScreens.push(tx(worldBox((u-l)*Math.SQRT2,0.044,0.07),x+mid,y+s*(mid+b),z+s*0.015,0,0,s*Math.PI/4));
      }
    }
  }
  addPart(ctx,dpGrp,"dp-open-screens",mergeGeos(openScreens),M.bianzhouBase);
  const hallFloorY = dpy + 0.44;
  // 正殿南壁（中央 3.34m 宽真半圆拱门洞！左右两段各宽 4.0m 嵌红花窗与青石碑）
  const southArchGeos = [
    tx(archedWall(3.8, hallH, 3.34, 3.21, 0.42, 2.0), dpx, hallFloorY, dpz + 3.20),
    tx(screenWall(3.8,0.38,-3.80), dpx - 3.80, hallFloorY, dpz + 3.20),
    tx(screenWall(3.8,0.38,3.80), dpx + 3.80, hallFloorY, dpz + 3.20),
  ];
  // 正殿拱券立体门框石柱 + 拱环线脚
  const hallTrimGeos = [];
  for (const sx of [-1.83, 1.83]) {
    hallTrimGeos.push(tx(worldBox(0.32, 1.62, 0.50, 0.5, 1), dpx + sx, hallFloorY + 0.81, dpz + 3.20));
    hallTrimGeos.push(tx(worldBox(0.42, 0.14, 0.56, 0.5, 0.3), dpx + sx, hallFloorY + 1.64, dpz + 3.20));
  }
  for (let k = 0; k < 14; k++) {
    const a = ((k + 0.5) / 14) * Math.PI;
    hallTrimGeos.push(tx(
      worldBox(0.40, 0.18, 0.50, 0.5, 0.3),
      dpx + Math.cos(a) * 1.755, hallFloorY + 1.54 + Math.sin(a) * 1.755, dpz + 3.20,
      0, 0, a - Math.PI / 2,
    ));
  }
  // 正殿北壁（实拍 EcjQ4ZGp0eExn：暖粉红供壁 + 0.60m 灰石墙裙 + 两根 44cm 内壁柱！）
  const innerRoseGeos = [
    ...southArchGeos,
    tx(screenWall(11.4,0.36,0), dpx, hallFloorY, dpz - 3.20),
    // 内壁双立柱（居中夹住 3.94m 供壁）
    tx(worldBox(0.44, hallH, 0.24, 0.6, 2), dpx - 2.18, hallFloorY + hallH * 0.5, dpz - 2.96),
    tx(worldBox(0.44, hallH, 0.24, 0.6, 2), dpx + 2.18, hallFloorY + hallH * 0.5, dpz - 2.96),
    // 正殿东西侧壁（中央留大圆窗洞，实拍 sheet_00 [09][10]！）
    tx(moonGateWall(6.4, hallH, 0.96, 0.36), dpx - 5.62, hallFloorY, dpz, 0, Math.PI / 2, 0),
    tx(moonGateWall(6.4, hallH, 0.96, 0.36), dpx + 5.62, hallFloorY, dpz, 0, Math.PI / 2, 0),
  ];
  addPart(ctx, dpGrp, "dp-hall-walls-rose", mergeGeos(innerRoseGeos), M.dongpoInnerRose);
  // 灰石内墙裙 (0.62m 高)
  addPart(ctx, dpGrp, "dp-hall-dado", mergeGeos([
    tx(worldBox(11.1, 0.62, 0.08, 4, 0.6), dpx, hallFloorY + 0.31, dpz - 2.98),
    tx(worldBox(0.50, 0.64, 0.30, 0.6, 0.6), dpx - 2.18, hallFloorY + 0.32, dpz - 2.94),
    tx(worldBox(0.50, 0.64, 0.30, 0.6, 0.6), dpx + 2.18, hallFloorY + 0.32, dpz - 2.94),
  ]), M.dongpoDado);
  addPart(ctx, dpGrp, "dp-hall-arch-trim", mergeGeos(hallTrimGeos), M.stoneMid);

  // 正殿内供壁细部（实拍 EcjQ4ZGp0eExn 1:1：上部苏东坡石刻立像 + 下部 78x176 玻璃镜框 + 左右 100x40 双横诗碑 + 两侧红花窗！）
  addPart(ctx, dpGrp, "dp-shrine-portrait", tx(makeSignBox(0.76, 1.32, 0.06), dpx, hallFloorY + 2.92, dpz - 2.98), M.dongpoPortrait);
  addPart(ctx, dpGrp, "dp-shrine-mirror", tx(worldBox(0.82, 1.72, 0.06, 1, 1), dpx, hallFloorY + 1.24, dpz - 2.98), M.dongpoMirror);
  addPart(ctx, dpGrp, "dp-shrine-mirror-frame", mergeGeos([
    tx(worldBox(0.92, 0.07, 0.10, 1, 1), dpx, hallFloorY + 2.12, dpz - 2.96),
    tx(worldBox(0.92, 0.07, 0.10, 1, 1), dpx, hallFloorY + 0.36, dpz - 2.96),
    tx(worldBox(0.07, 1.82, 0.10, 1, 1), dpx - 0.43, hallFloorY + 1.24, dpz - 2.96),
    tx(worldBox(0.07, 1.82, 0.10, 1, 1), dpx + 0.43, hallFloorY + 1.24, dpz - 2.96),
  ]), M.stoneMid);

  // 砖红龟背镂空花窗 + 清代青石竖碑/横碑（正殿内外全部 1:1 配齐！）
  const steleGeos = [];
  for (const dx of [-5.05,5.05]) {
    steleGeos.push(tx(makeSignBox(0.65,1.98,0.07),dpx+dx,hallFloorY+1.84,dpz+3.41));
  }
  // 供壁镜框左右两块 100x40cm 横碑
  steleGeos.push(
    tx(makeSignBox(1.02, 0.44, 0.06), dpx - 1.28, hallFloorY + 1.58, dpz - 2.98),
    tx(makeSignBox(1.02, 0.44, 0.06), dpx + 1.28, hallFloorY + 1.58, dpz - 2.98),
    // 东西外廊石墙嵌小横碑（实拍 sheet_00 [10][11]）
    tx(makeSignBox(0.07, 0.56, 0.98), dpx - 5.82, hallFloorY + 1.88, dpz - 1.85),
    tx(makeSignBox(0.07, 0.56, 0.98), dpx + 5.82, hallFloorY + 1.88, dpz - 1.85),
    tx(makeSignBox(0.07, 1.85, 0.85), dpx + 5.82, hallFloorY + 1.85, dpz + 1.85),
    tx(makeSignBox(0.07, 1.85, 0.85), dpx - 5.82, hallFloorY + 1.85, dpz + 1.85),
  );
  const dado=[tx(worldBox(11.12,0.72,0.038),dpx,hallFloorY+0.36,dpz-3.39)];
  // P17、P18 墙脚深色条带沿转角延伸；侧面圆窗下缘高约 85 cm。
  for(const side of [-1,1]){
    for(const off of [-0.19,0.19])dado.push(tx(worldBox(0.031,0.74,6.02),dpx+side*5.62+off,hallFloorY+0.37,dpz));
    dado.push(tx(worldBox(3.74,0.70,0.047),dpx+side*3.71,hallFloorY+0.35,dpz+3.407));
  }
  addPart(ctx,dpGrp,"dp-dado-return",mergeGeos(dado),M.dongpoDado);
  addPart(ctx, dpGrp, "dp-wall-steles", mergeGeos(steleGeos), M.dongpoStele);

  // 3) 裸露深棕木梁檩条屋顶内构（实拍 EbjQ4ZGprVlh6 & EcjQ4ZGp0eExn 抬头可见深木椽条！）+ 走廊小木椅
  const timberGeos = [];
  // 主殿东西向主梁与南北椽条
  for (const lz of [-2.4, -0.8, 0.8, 2.4]) {
    timberGeos.push(tx(worldBox(15.2, 0.22, 0.18, 2, 1), dpx, hallFloorY + hallH - 0.10, dpz + lz));
  }
  for (let rx = -7.0; rx <= 7.0; rx += 0.33) {
    timberGeos.push(tx(worldBox(0.08, 0.10, 10.4, 0.5, 3), dpx + rx, hallFloorY + hallH - 0.083, dpz));
  }
  // 前厅抱厦横向木梁 + 纵向密排橡子
  for (const lz of [5.8, 7.6, 9.4, 11.0]) {
    timberGeos.push(tx(worldBox(8.8, 0.20, 0.18, 2, 1), dpx, dpy + 3.92, dpz + lz));
  }
  for (let rx = -4.0; rx <= 4.0; rx += 0.30) {
    timberGeos.push(tx(worldBox(0.07, 0.09, 6.2, 0.5, 2), dpx + rx, dpy + 3.95, dpz + 8.3));
  }
  // 东侧敞廊内标志性小木椅（实拍 sheet_00 [08] & sheet_02 [07]）
  const chX = dpx + 6.45, chZ = dpz - 0.6;
  timberGeos.push(
    tx(worldBox(0.42, 0.05, 0.42, 1, 1), chX, hallFloorY + 0.44, chZ),
    tx(worldBox(0.05, 0.86, 0.05, 1, 1), chX - 0.18, hallFloorY + 0.43, chZ - 0.18),
    tx(worldBox(0.05, 0.86, 0.05, 1, 1), chX - 0.18, hallFloorY + 0.43, chZ + 0.18),
    tx(worldBox(0.05, 0.44, 0.05, 1, 1), chX + 0.18, hallFloorY + 0.22, chZ - 0.18),
    tx(worldBox(0.05, 0.44, 0.05, 1, 1), chX + 0.18, hallFloorY + 0.22, chZ + 0.18),
    tx(worldBox(0.04, 0.32, 0.40, 1, 1), chX - 0.18, hallFloorY + 0.72, chZ),
  );
  addPart(ctx, dpGrp, "dp-timber-beams", mergeGeos(timberGeos), M.dongpoTimber);

  // 4) 前厅抱厦东西两侧标志性「大圆形月洞门」隔墙（476cm 进深、暖粉红内面、带灰石门环框！）+ 高悬「東坡亭」古匾
  const mgGeo = moonGateWall(4.76, 3.68, 1.42, 0.30);
  addPart(ctx, dpGrp, "dp-moongate-w", tx(mgGeo, dpx - 2.48, dpy + 0.36, dpz + 8.3, 0, Math.PI / 2, 0), M.dongpoInnerRose);
  addPart(ctx, dpGrp, "dp-moongate-e", tx(mgGeo, dpx + 2.48, dpy + 0.36, dpz + 8.3, 0, Math.PI / 2, 0), M.dongpoInnerRose);
  // 东、西月洞门立体圆环石框
  const mgRings = [];
  for (const side of [-1, 1]) {
    mgRings.push(tx(new THREE.TorusGeometry(1.44, 0.071, 8, 36), dpx + side * 2.336, dpy + 0.36 + 3.68 * 0.47, dpz + 8.3, 0, Math.PI / 2, 0));
  }
  addPart(ctx, dpGrp, "dp-moongate-rings", mergeGeos(mgRings), M.stoneMid);
  // 前厅南梁正中悬挂黑金古匾「東坡亭」（实拍可见！）
  addPart(ctx, dpGrp, "dp-main-plaque", tx(makeSignBox(2.25, 0.88, 0.12), dpx, dpy + 3.45, dpz + 11.18), M.dongpoPlaque);

  // 5) 敞廊四周方柱 + 前厅双排 8 根高柱（带实测 67cm 两级雕石柱础！）+ 带装饰花格矮廊墙
  const dpColGeos = [], dpBaseGeos = [];
  const colPositions = [
    [-7.3, -4.9], [-3.65, -4.9], [0, -4.9], [3.65, -4.9], [7.3, -4.9],
    [-7.3, 4.9], [-3.65, 4.9], [3.65, 4.9], [7.3, 4.9],
    [-7.3, 0], [7.3, 0],
    // 前厅抱厦左右双排各 4 根白灰方柱（实测柱距 90cm，内跨 470cm！）
    [-4.15, 11.1], [-2.55, 11.1], [2.55, 11.1], [4.15, 11.1],
    [-4.15, 7.6], [-2.55, 7.6], [2.55, 7.6], [4.15, 7.6],
  ];
  for (const [cx, cz] of colPositions) {
    dpColGeos.push(tx(worldBox(0.38, 3.68, 0.38, 0.5, 1.8), dpx + cx, dpy + 0.44 + 1.84, dpz + cz));
    // 两级精雕石柱础（底 plinth 0.58m + 上收颈 0.48m，实测高 67cm！）
    dpBaseGeos.push(
      tx(worldBox(0.58, 0.24, 0.58, 0.6, 0.3), dpx + cx, dpy + 0.44 + 0.12, dpz + cz),
      tx(worldBox(0.48, 0.42, 0.48, 0.5, 0.4), dpx + cx, dpy + 0.44 + 0.45, dpz + cz),
      tx(worldBox(0.54, 0.10, 0.54, 0.6, 0.2), dpx + cx, dpy + 0.44 + 0.66, dpz + cz),
    );
  }
  // P17 实墙有水渍、剥灰。按高度与沿墙位置给近地表面独立着色。
  const skirts=[];
  for(const [x,z,len,rot] of [[dpx,dpz-4.9,14.8,0],[dpx-7.3,dpz,9.8,Math.PI/2],[dpx+7.3,dpz,9.8,Math.PI/2]]){
    skirts.push(tx(new THREE.BoxGeometry(len,0.78,0.28,Math.round(len*11),9,1),x,dpy+0.83,z,0,rot));
  }
  const skirt=mergeGeos(skirts);
  const weather=makeRng(1781);
  const p=skirt.attributes.position;
  const colors=[];
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+p.getZ(i);
    const rise=p.getY(i)-dpy-0.44;
    const stain=0.22+0.15*Math.sin(3*u)+0.083*Math.sin(u*9)+0.21*(weather()-0.5);
    const v=(rise<stain?0.11:rise<stain+0.08?0.49:0.96)*(0.55+weather()*0.45);
    colors.push(v,v*0.98,v*0.93);
  }
  skirt.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  addPart(ctx,dpGrp,"dp-weathered-wall",skirt,M.whitePlaster);
  dpBaseGeos.push(
    tx(worldBox(15.0, 0.12, 0.38, 3, 0.3), dpx, dpy + 1.24, dpz - 4.9),
    tx(worldBox(0.38, 0.12, 10.0, 2, 0.3), dpx - 7.3, dpy + 1.24, dpz),
    tx(worldBox(0.38, 0.12, 10.0, 2, 0.3), dpx + 7.3, dpy + 1.24, dpz),
  );
  addPart(ctx, dpGrp, "dp-columns", mergeGeos(dpColGeos), M.whitePlaster);
  addPart(ctx, dpGrp, "dp-column-bases", mergeGeos(dpBaseGeos), M.stoneMid);

  // 6) 岭南重檐歇山飞檐屋顶生成器（修复东西披檐欧拉角扭转穿模 bug + 抱厦北坡收进主殿檐下零穿模！）
  function addLingnanRoof(name, cx, cz, yEave, w, d, hRidge, addUpper = false, isPorch = false) {
    const roofGeos = [];
    const eaveOut = 0.65;
    const halfDFront = d * 0.5 + eaveOut;
    const halfDBack = isPorch ? d * 0.38 : (d * 0.5 + eaveOut);
    const slopeFront = Math.hypot(halfDFront, hRidge);
    const tiltFront = Math.atan2(hRidge, halfDFront);
    const slopeBack = Math.hypot(halfDBack, hRidge);
    const tiltBack = Math.atan2(hRidge, halfDBack);

    const pFront = new THREE.PlaneGeometry(w + 1.15, slopeFront);
    const pBack = new THREE.PlaneGeometry(w + 1.15, slopeBack);
    for (const p of [pFront, pBack]) {
      const u = p.getAttribute("uv");
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * (w / 2.6), 1 - u.getY(i));
    }
    roofGeos.push(tx(pFront, cx, yEave + hRidge * 0.5, cz + halfDFront * 0.5, -Math.PI / 2 + tiltFront, 0, 0));
    roofGeos.push(tx(pBack, cx, yEave + hRidge * 0.5, cz - halfDBack * 0.5, -Math.PI / 2 + tiltBack, Math.PI, 0));

    // 主殿东西歇山小披檐（用正确的几何先铺平 XZ 再绕 Z 轴外倾，彻底杜绝歪斜瓦片捅穿屋顶！）
    if (!isPorch) {
      const sideW = 1.45;
      const sideTilt = 0.34;
      for (const side of [-1, 1]) {
        const sp = new THREE.PlaneGeometry(sideW, d + 1.05);
        sp.rotateX(-Math.PI / 2); // 平躺于 XZ 平面
        sp.rotateZ(-side * sideTilt); // 向外自然下倾
        const u = sp.getAttribute("uv");
        for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * (d / 2.6), 1 - u.getX(i));
        roofGeos.push(tx(sp, cx + side * (w * 0.5 + sideW * 0.36), yEave + 0.24, cz));
      }
    }
    // 航拍可数到连续筒瓦和绿色瓦当，背坡和前坡在同一正脊相接。
    const rows=[],caps=[];
    const count=Math.round((w+1.08)/0.202);
    for(let i=0;i<=count;i++){
      const x=cx+(w+1.08)*(i/count-0.5);
      for(const [sign,run] of [[1,halfDFront],[-1,halfDBack]]){
        rows.push(G.tube([[x,yEave+hRidge+0.025,cz],[x,yEave+0.018,cz+run*sign]],0.052,{tubularSegments:1,radialSegments:7}));
        caps.push(tx(new THREE.CylinderGeometry(0.066,0.066,0.053,9),x,yEave,cz+(run+0.017)*sign,Math.PI/2));
      }
    }
    addPart(ctx,dpGrp,name+"-tile-rows",mergeGeos(rows),M.stoneMid);
    addPart(ctx,dpGrp,name+"-tile-ends",mergeGeos(caps),M.glazeGreen);
    addPart(ctx, dpGrp,name+"-tiles", mergeGeos(roofGeos), M.dongpoRoof);

    // 东西红底白边山花三角（与实际前后坡严格闭合！）
    const gableSh = new THREE.Shape();
    gableSh.moveTo(-halfDFront * 0.88, 0);
    gableSh.lineTo(halfDBack * 0.88, 0);
    gableSh.lineTo(0, hRidge);
    gableSh.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gableSh, { depth: 0.22, bevelEnabled: false });
    addPart(ctx, dpGrp, `${name}-gables`, mergeGeos([
      tx(gGeo, cx + w * 0.5 - 0.16, yEave, cz, 0, Math.PI / 2, 0),
      tx(gGeo, cx - w * 0.5 - 0.06, yEave, cz, 0, Math.PI / 2, 0),
    ]), M.dongpoGableRed);

    // 白色岭南灰塑双龙戏珠正脊 + 中央宝珠 + 立体双龙拱身 + 紧贴瓦檐的四角翘角！
    const ridgeH = addUpper ? 0.88 : 0.62;
    const ridgeY = yEave + hRidge;
    addPart(ctx, dpGrp, `${name}-ridge`, tx(makeSignBox(w + 0.30, ridgeH, 0.22), cx, ridgeY + ridgeH * 0.45, cz), M.dongpoRidge);
    const ornGeos = [
      tx(worldBox(w + 0.45, 0.14, 0.28, 2, 0.3), cx, ridgeY + ridgeH + 0.04, cz),
      tx(new THREE.SphereGeometry(addUpper ? 0.22 : 0.16, 10, 8), cx, ridgeY + ridgeH + (addUpper ? 0.26 : 0.18), cz),
    ];
    const nScroll = addUpper ? 3 : 1;
    for (const side of [-1, 1]) {
      for (let s = 0; s < nScroll; s++) {
        const sx = cx + side * (1.25 + s * 1.45);
        ornGeos.push(tx(new THREE.TorusGeometry(0.26, 0.075, 6, 12, Math.PI), sx, ridgeY + ridgeH + 0.08, cz));
      }
      // 正脊两端吻兽
      ornGeos.push(
        tx(worldBox(0.30, ridgeH + 0.38, 0.32, 1, 1), cx + side * (w * 0.5 + 0.10), ridgeY + (ridgeH + 0.38) * 0.5, cz),
        tx(worldBox(0.24, 0.44, 0.24, 1, 1), cx + side * (w * 0.5 + 0.24), ridgeY + ridgeH + 0.34, cz, 0, 0, -side * 0.42),
      );
      // 东西垂脊白灰斜条（南坡与北坡各自对齐真实坡长，绝不伸出屋檐！）
      ornGeos.push(tx(
        worldBox(0.16, 0.16, slopeFront, 0.4, 2),
        cx + side * (w * 0.5 + 0.04), yEave + hRidge * 0.5 + 0.06, cz + halfDFront * 0.5,
        tiltFront, 0, 0,
      ));
      ornGeos.push(tx(
        worldBox(0.16, 0.16, slopeBack, 0.4, 2),
        cx + side * (w * 0.5 + 0.04), yEave + hRidge * 0.5 + 0.06, cz - halfDBack * 0.5,
        -tiltBack, 0, 0,
      ));
      // 紧贴檐角的卷草翘角（抱厦仅做南前两角，北侧收进主殿檐下零穿模！）
      const zCorners = isPorch ? [1] : [-1, 1];
      for (const zSide of zCorners) {
        const cornerX = cx + side * (w * 0.5 + 0.42);
        const cornerZ = cz + zSide * (zSide > 0 ? halfDFront - 0.12 : halfDBack - 0.12);
        ornGeos.push(
          tx(new THREE.SphereGeometry(0.12, 8, 6), cornerX, yEave + 0.12, cornerZ),
          tx(new THREE.ConeGeometry(0.10, 0.34, 6), cornerX + side * 0.10, yEave + 0.26, cornerZ + zSide * 0.10, zSide * 0.45, 0, -side * 0.45),
        );
      }
    }
    addPart(ctx, dpGrp, `${name}-ornaments`, mergeGeos(ornGeos), M.whitePlaster);
  }
  // 橡子上方加暗木望板封顶（杜绝抬头看进檐下漏天光，同时完整保留深木椽条立体层次！）
  addPart(ctx, dpGrp, "dp-timber-decking", mergeGeos([
    tx(worldBox(15.2, 0.08, 10.6, 4, 4), dpx, dpy + 4.16, dpz),
    tx(worldBox(8.6, 0.08, 5.8, 3, 3), dpx, dpy + 4.02, dpz + 8.4),
  ]), M.dongpoTimber);
  // 主亭下檐 + 上檐（重檐歇山顶）+ 前厅抱厦单檐歇山顶（isPorch=true，与主殿下檐严丝合缝零穿模！）
  addLingnanRoof("dp-lower", dpx, dpz, dpy + 4.12, 15.8, 11.0, 1.38, false, false);
  addPart(ctx, dpGrp, "dp-upper-collar", tx(worldBox(11.6, 0.88, 6.2, 2, 1), dpx, dpy + 5.26, dpz), M.dongpoGableRed);
  addLingnanRoof("dp-upper", dpx, dpz, dpy + 5.64, 12.2, 6.8, 2.02, true, false);
  addLingnanRoof("dp-porch", dpx, dpz + 8.5, dpy + 3.96, 8.9, 5.8, 1.32, false, true);

  // 7) 东坡亭前坪精景（严格对照 DJI_0432_f3 & DJI_0435_f1：鹅卵石甬道 + 门前石墩小盆栽 + 对称六角花坛 + 长在右花坛正中的南洋杉 + 苏轼坐像 + 背后唯一廉政碑！）
  addPart(ctx, dpGrp, "dp-entry-pebble", tx(worldBox(3.8, 0.022, 3.6, 1.4, 1.4), dpx, 0.092, 96.8), M.pebble);
  addPart(ctx, dpGrp, "dp-entry-curbs", mergeGeos([
    tx(worldBox(0.14, 0.05, 3.6, 0.4, 2), dpx - 1.97, 0.105, 96.8),
    tx(worldBox(0.14, 0.05, 3.6, 0.4, 2), dpx + 1.97, 0.105, 96.8),
  ]), M.stoneLight);
  // 门廊台阶左右两尊石墩小盆栽（DJI_0432_f3 实拍！）
  const potStoneGeos = [], potClayGeos = [], potLeafGeos = [];
  for (const px of [-2.4, 2.4, 3.5]) {
    potStoneGeos.push(tx(new THREE.CylinderGeometry(0.26, 0.28, 0.16, 12), dpx + px, dpy + 0.08, dpz + 12.0));
    potClayGeos.push(tx(new THREE.CylinderGeometry(0.20, 0.15, 0.26, 10), dpx + px, dpy + 0.28, dpz + 12.0));
    potLeafGeos.push(makeLeafCardCluster(dpx+px,dpy+0.58,dpz+12,0.31,0.26,0.31,{cards:16,rng}));
  }
  addPart(ctx, dpGrp, "dp-entry-pot-stones", mergeGeos(potStoneGeos), M.stoneMid);
  addPart(ctx, dpGrp, "dp-entry-pots", mergeGeos(potClayGeos), M.bianzhouBase);
  addPart(ctx, dpGrp, "dp-entry-pot-leaves", mergeGeos(potLeafGeos), shrubCardMats.mid);

  // 左右对称六角砖砌红顶花坛（精准位于亭前草坪内，距抱厦方柱留足空间绝不穿柱！）
  const bedBaseGeos = [], bedTrimGeos = [], goldBushGeos = [];
  const hexPositions = [[-158.6, 97.4], [-151.3, 96.8]];
  for (const [hx, hz] of hexPositions) {
    bedBaseGeos.push(tx(new THREE.CylinderGeometry(1.52, 1.58, 0.42, 6), hx, dpy + 0.21, hz));
    bedTrimGeos.push(tx(new THREE.CylinderGeometry(1.62, 1.62, 0.09, 6), hx, dpy + 0.44, hz));
    goldBushGeos.push(blob(0.94,0.55,0.93,rng,hx,dpy+0.86,hz));
    const tips=[];
    for(let k=0;k<26;k++){
      const a=k*2.4,r=0.92*Math.sqrt(k/26);
      tips.push(makeLeafCardCluster(hx+r*Math.cos(a),dpy+1.31-r*0.44+rng()*0.18,hz+r*Math.sin(a),
        0.51,0.45,0.48,{cards:10,rng}));
    }
    addPart(ctx,dpGrp,hx<dpx?"dp-west-leaves":"dp-east-leaves",mergeGeos(tips),
      material(ctx,"dp-gold-tips",{map:LAK("../flora/leaf_shrub.png"),color:"#fff26b",doubleSided:true,alphaMode:"MASK"}));
  }
  const dpHedge=[];
  for(const [x,z,h,n] of [[-161.14,93.6,1.13,6],[-149.25,92.97,0.96,5]]){
    for(let k=0;k<n;k++)dpHedge.push(makeLeafCardCluster(x+0.21*rng(),h*0.57,z-0.49*k,
      0.74,0.6*h,0.78,{cards:16,rng}));
  }
  addPart(ctx,dpGrp,"dp-side-hedge",mergeGeos(dpHedge),shrubCardMats.mid);
  addPart(ctx, dpGrp, "dp-hex-beds", mergeGeos(bedBaseGeos), M.stoneMid);
  addPart(ctx, dpGrp, "dp-hex-bed-trim", mergeGeos(bedTrimGeos), M.railRed);
  addPart(ctx, dpGrp, "dp-gold-bushes", mergeGeos(goldBushGeos), M.leafGold);

  // 实拍 DJI_0435_f1 & DJI_0432_f3：标志性宝塔形南洋杉就长在【右侧六角花坛正中央】(-151.3, 96.8)！
  // 距抱厦东南柱 (-150.85, 94.3) 净距 2.6m，修剪优雅枝径，100% 零穿柱零捅屋檐！
  const araX = -151.3, araZ = 96.8;
  addPart(ctx, dpGrp, "dp-araucaria-trunk", tx(new THREE.CylinderGeometry(0.13, 0.24, 10.6, 10), araX, dpy + 5.3, araZ), M.bark);
  const araTierGeos=[], araLeaves=[];
  const araRng=makeRng(701);
  for(let j=0;j<14;j++){
    const y=1.7+j*0.696;
    for(let b=0;b<7;b++){
      const a=j*0.37+b*2*Math.PI/7,rad=(1.84-0.102*j)*(0.82+araRng()*0.25);
      const dx=rad*Math.cos(a),dz=rad*Math.sin(a);
      araTierGeos.push(G.tube([[araX,y,araZ],[araX+dx*0.62,y+0.04,araZ+dz*0.62],
        [araX+dx,y+0.32,araZ+dz]],0.032,{tubularSegments:3,radialSegments:5}));
      for(const t of [0.28,0.62,0.92]){
        const size=0.16+rad*(0.30-0.10*t);
        araLeaves.push(makeLeafCardCluster(araX+t*dx,y+0.11+t*t*0.25,araZ+t*dz,size,0.29,size,{cards:5,rng:araRng}));
      }
    }
  }
  addPart(ctx,dpGrp,"dp-araucaria-whorls",mergeGeos(araTierGeos),M.bark);
  addPart(ctx,dpGrp,"dp-araucaria-foliage",mergeGeos(araLeaves),getFloraCardMats(ctx,"shrub").dark);

  // 精雕汉白玉苏轼坐像（(-148.8, 96.4)：紧靠右花坛东侧，完全位于亭前草坪内，让开东侧水泥步道！）
  const ssX = -148.8, ssZ = 96.4, ssRot = 0.22;
  addPart(ctx, dpGrp, "sushi-statue-1to1", tx(mergeGeos([
    // 分层雕石座与仿山石座
    tx(worldBox(1.75, 0.24, 1.38, 1, 1), 0, 0.12, 0),
    tx(worldBox(1.52, 0.38, 1.18, 1, 1), 0, 0.42, 0),
    tx(new THREE.DodecahedronGeometry(0.62, 1), -0.35, 0.62, -0.05, 0, 0, 0, 1.1, 0.72, 0.92),
    // 盘膝双腿与宽垂袍摆
    tx(new THREE.CylinderGeometry(0.48, 0.66, 0.68, 14), 0.05, 0.92, 0.08),
    tx(new THREE.SphereGeometry(0.44, 12, 8), 0.14, 0.88, 0.36, 0, 0, 0, 1.2, 0.60, 0.95),
    tx(new THREE.SphereGeometry(0.34, 10, 8), -0.32, 0.84, 0.26, 0, 0, 0, 1.0, 0.58, 0.92),
    // 上身斜襟宽袖宋袍 + 双臂 + 手中书卷
    tx(new THREE.CylinderGeometry(0.29, 0.46, 0.82, 14), -0.02, 1.56, -0.04),
    tx(new THREE.SphereGeometry(0.34, 12, 8), -0.02, 1.88, -0.04, 0, 0, 0, 1.28, 0.62, 0.80),
    tx(new THREE.CylinderGeometry(0.12, 0.14, 0.56, 8), -0.32, 1.46, 0.14, 0.6, 0, 0.4),
    tx(new THREE.CylinderGeometry(0.12, 0.14, 0.56, 8), 0.30, 1.42, 0.18, 0.7, 0, -0.35),
    tx(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), 0.16, 1.22, 0.38, 0, 0, Math.PI / 2), // 手持书卷
    // 颈、头、长须与标志性高筒东坡巾
    tx(new THREE.CylinderGeometry(0.11, 0.13, 0.14, 10), -0.02, 2.04, 0.0),
    tx(new THREE.SphereGeometry(0.19, 14, 10), -0.02, 2.24, 0.02),
    tx(new THREE.ConeGeometry(0.08, 0.22, 8), -0.02, 2.06, 0.16, Math.PI, 0, 0), // 长须
    tx(new THREE.CylinderGeometry(0.15, 0.17, 0.36, 12), -0.02, 2.48, 0.0),
    tx(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 12), -0.02, 2.34, 0.0),
  ]), ssX, dpy, ssZ, 0, ssRot, 0), M.sushiWhite);

  // 实拍 DJI_0435_f1 & DJI_0432_f3：西侧木架「东坡亭」、苏轼东侧木架「苏轼」、苏轼正后方唯一一块黑花岗岩「廉政文化教育基地」斜碑（彻底移走挡在东侧步道中的多余石碑！）
  function addWoodSignFrame(name, x, z, rotY, mat) {
    addPart(ctx, dpGrp, `${name}-frame`, tx(mergeGeos([
      tx(worldBox(0.10, 1.42, 0.10, 1, 1), -0.64, 0.71, 0),
      tx(worldBox(0.10, 1.42, 0.10, 1, 1), 0.64, 0.71, 0),
      tx(worldBox(1.52, 0.10, 0.10, 1, 1), 0, 1.28, 0),
      tx(worldBox(1.52, 0.10, 0.10, 1, 1), 0, 0.40, 0),
    ]), x, dpy, z, 0, rotY, 0), M.woodBrown);
    addPart(ctx, dpGrp, `${name}-face`, tx(makeSignBox(1.16, 0.80, 0.05), x, dpy + 0.84, z, 0, rotY, 0), mat);
  }
  addWoodSignFrame("dp-info-sign", -161.2, 98.8, 0.22, M.dongpoInfo);
  addWoodSignFrame("sushi-info-sign", ssX + 1.38, ssZ - 0.25, 0.22, M.sushiInfo);
  // 苏轼坐像正后方双层石座 + 「广西北海市廉政文化教育基地」斜碑（DJI_0435_f1 1:1 实拍位置，绝不占用东步道！）
  const eduX = ssX - 0.15, eduZ = ssZ - 2.05, eduRot = 0.20;
  addPart(ctx, dpGrp, "dp-edu-base", tx(mergeGeos([
    tx(worldBox(1.72, 0.18, 0.78, 1, 1), 0, 0.09, 0),
    tx(worldBox(1.48, 0.40, 0.60, 1, 1), 0, 0.38, 0),
  ]), eduX, dpy, eduZ, 0, eduRot, 0), M.stoneLight);
  addPart(ctx, dpGrp, "dp-edu-stele", tx(makeSignBox(1.38, 0.96, 0.14), eduX, dpy + 0.98, eduZ, -0.22, eduRot, 0), M.dongpoEduStele);

  // 东坡亭东南角棕色木质多向指示牌 + 旁边一丛规整灌木（实拍 DJI_0435_f1 荷花池转角草地 (-142.3, 95.3)，100% 避开东侧水泥步道！）
  addPart(ctx, dpGrp, "dp-dir-sign", tx(mergeGeos([
    tx(worldBox(0.12, 2.35, 0.12, 1, 1), 0, 1.18, 0),
    tx(worldBox(1.25, 0.18, 0.05, 1, 1), 0, 2.08, 0.06),
    tx(worldBox(1.15, 0.18, 0.05, 1, 1), 0.05, 1.80, 0.06),
    tx(worldBox(0.95, 0.18, 0.05, 1, 1), -0.08, 1.52, 0.06),
  ]), -142.3, dpy, 95.3, 0, 0.35, 0), M.woodBrown);
  addPart(ctx, dpGrp, "dp-se-corner-bush", blob(0.92, 0.85, 0.92, rng, -142.8, dpy + 0.56, 93.4), M.leafLush);

  // --- 扁舟亭 1:1 精细重构 (-168.4, 96.0, rotY = 0.28)：正门直对大广场水泥硬地，北东两面与东坡亭留足 3m+ 浅灰方砖庭院，绝不穿模！ ---
  const bzGrp = group(ctx, "bianzhou-pavilion-1to1", root);
  const bzx = -168.4, bzz = 96.0, bzy = -0.35, bzRot = 0.28;
  const bzW = 9.0, bzD = 12.2, bzH = 4.25;
  const bzWallGeos = [], bzTrimGeos = [], bzBaseGeos = [], bzRoofGeos = [], bzBalusGeos = [];
  // 陶红石座台基 + 外廊地面 + 南正门 1.5m 水泥缓坡踏步（实拍 DTU50cGp4OFlj 测得 1.5m！）
  bzBaseGeos.push(tx(worldBox(bzW + 0.28, 0.56, bzD + 0.28, 2, 1), 0, 0.28, 0));
  bzTrimGeos.push(tx(worldBox(bzW + 0.34, 0.08, bzD + 0.34, 2, 1), 0, 0.58, 0));
  // P26 坡脚在门外，坡顶与拱廊齐平。原坡板藏在 56 cm 厚的底座中。
  const ramp=new THREE.Shape();
  ramp.moveTo(-0.77,0.40);ramp.lineTo(0.77,0.40);ramp.lineTo(0.77,0.629);ramp.lineTo(-0.77,0.446);ramp.closePath();
  const rampGeo=new THREE.ExtrudeGeometry(ramp,{depth:1.59,bevelEnabled:false});
  rampGeo.translate(0,0,-0.795).rotateY(Math.PI/2).translate(0,0,bzD/2+0.86);
  addPart(ctx,bzGrp,"bz-entry-ramp",rampGeo,M.concrete);

  // 内部主房间实体墙（东西两侧各留 1.50m 敞廊，南侧留 1.50m 深拱廊门厅）
  bzWallGeos.push(tx(worldBox(bzW - 3.64, bzH, bzD - 3.74, 3, 3), 0, 0.56 + bzH * 0.5, -0.01));

  // 南立面阶梯式民国女儿墙山花 + 立体装饰线框与檐口（实拍 DJI_0432_f2 & DJI_0301_f3！）
  // 航拍 0298、0432，平顶女儿墙后是窄三角山墙，左右留肩。
  const bzGableSh = new THREE.Shape();
  bzGableSh.moveTo(-4.5,0);
  for(const [x,y] of [[4.5,0],[4.5,0.92],[2.95,0.92],[0,2.05],[-2.95,0.92],[-4.5,0.92]]){
    bzGableSh.lineTo(x,y);
  }
  bzGableSh.closePath();
  bzWallGeos.push(tx(new THREE.ExtrudeGeometry(bzGableSh,{depth:0.36,bevelEnabled:false}),0,0.56+bzH,bzD/2-0.36));
  for(const h of [0.02,0.9])bzTrimGeos.push(tx(worldBox(9.14,0.094,0.47),0,0.56+bzH+h,bzD/2-0.18));
  for(const sign of [-1,1]){
    bzTrimGeos.push(tx(worldBox(0.11,0.83,0.415),sign*2.4,0.56+bzH+0.47,bzD/2-0.17),
      tx(worldBox(3.21,0.13,0.44),sign*1.48,0.56+bzH+1.49,bzD/2-0.18,0,0,-sign*0.364));
    bzBaseGeos.push(tx(worldBox(1.93,0.21,0.50),sign*3.05,0.718,5.83));
  }

  // 辅助：给拱门加立体双层拱券套环（Archivolt）
  function pushArchRing(cx, cy, cz, r, rotY, thick = 0.64) {
    for(const d of [-1,1])for(const [offset,t] of [[0.032,0.036],[0.096,0.022],[0.15,0.018]]){
      const rim=new THREE.TorusGeometry(r+offset,t,6,28,Math.PI);
      bzTrimGeos.push(tx(rim,cx+Math.sin(rotY)*d*(thick/2-0.041),cy,
        cz+Math.cos(rotY)*d*(thick/2-0.041),0,rotY));
    }
  }

  // 南立面 3 连半圆拱券门廊（中拱宽 2.4m，左右各 2.0m，匹配 9.0m 精准面宽！）
  bzWallGeos.push(tx(archedWall(2.9, bzH, 1.95, 2.95, 0.54, 2.5), -3.05, 0.56, bzD * 0.5 - 0.27));
  bzWallGeos.push(tx(archedWall(3.2, bzH, 2.35, 3.15, 0.54, 2.5), 0.0, 0.56, bzD * 0.5 - 0.27));
  bzWallGeos.push(tx(archedWall(2.9, bzH, 1.95, 2.95, 0.54, 2.5), 3.05, 0.56, bzD * 0.5 - 0.27));
  pushArchRing(-3.05, 0.56 + 1.95, bzD * 0.5 - 0.27, 0.98, 0);
  pushArchRing(0.0,   0.56 + 1.98, bzD * 0.5 - 0.27, 1.18, 0);
  pushArchRing(3.05,  0.56 + 1.95, bzD * 0.5 - 0.27, 0.98, 0);
  for (const px of [-4.25, -1.55, 1.55, 4.25]) {
    bzTrimGeos.push(
      tx(worldBox(0.86, 0.14, 0.70, 1, 0.3), px, 0.56 + 2.00, bzD * 0.5 - 0.27),
      tx(worldBox(0.78, 0.18, 0.64, 1, 0.3), px, 0.56 + 1.84, bzD * 0.5 - 0.27),
    );
    bzBaseGeos.push(tx(worldBox(0.82, 0.32, 0.66, 1, 0.4), px, 0.56 + 0.16, bzD * 0.5 - 0.27));
  }

  // 东西两侧 4 连拱券回廊（总长严格对齐 bzD = 12.2m，绝不超边！）
  for (const side of [-1, 1]) {
    const sx = side * (bzW * 0.5 - 0.27);
    bzWallGeos.push(tx(archedWall(2.4, bzH, 1.15, 2.72, 0.52, 2.5), sx, 0.56, 4.9, 0, Math.PI / 2, 0));
    bzWallGeos.push(tx(archedWall(4.2, bzH, 2.50, 3.20, 0.52, 2.5), sx, 0.56, 1.6, 0, Math.PI / 2, 0));
    bzWallGeos.push(tx(archedWall(2.9, bzH, 1.65, 2.82, 0.52, 2.5), sx, 0.56, -1.95, 0, Math.PI / 2, 0));
    bzWallGeos.push(tx(archedWall(2.7, bzH, 1.55, 2.80, 0.52, 2.5), sx, 0.56, -4.75, 0, Math.PI / 2, 0));
    pushArchRing(sx, 0.56 + 2.12, 4.9, 0.58, Math.PI / 2, 0.58);
    pushArchRing(sx, 0.56 + 1.95, 1.6, 1.25, Math.PI / 2, 0.58);
    pushArchRing(sx, 0.56 + 1.98, -1.95, 0.82, Math.PI / 2, 0.58);
    pushArchRing(sx, 0.56 + 2.00, -4.75, 0.78, Math.PI / 2, 0.58);
    bzTrimGeos.push(tx(worldBox(0.66, 0.16, bzD + 0.16, 1, 3), sx, 0.56 + bzH, 0));
    for (const pz of [3.7, -0.5, -3.4, -5.85]) {
      bzTrimGeos.push(tx(worldBox(0.66, 0.16, 0.78, 1, 0.4), sx, 0.56 + 1.96, pz));
    }
    bzBalusGeos.push(
      tx(worldBox(0.24, 0.12, bzD - 1.3, 0.5, 4), sx, 0.56 + 0.72, -0.35),
      tx(worldBox(0.26, 0.14, bzD - 1.3, 0.5, 4), sx, 0.56 + 0.08, -0.35),
    );
    for (let bz = -5.6; bz <= 5.0; bz += 0.34) {
      bzBalusGeos.push(tx(new THREE.CylinderGeometry(0.055, 0.072, 0.54, 7), sx, 0.56 + 0.40, bz));
    }
  }
  // 北立面 3 拱廊（实拍 #14！）
  bzWallGeos.push(tx(archedWall(2.9, bzH, 1.90, 2.90, 0.52, 2.5), -3.05, 0.56, -bzD * 0.5 + 0.27));
  bzWallGeos.push(tx(archedWall(3.2, bzH, 2.25, 3.05, 0.52, 2.5), 0.0, 0.56, -bzD * 0.5 + 0.27));
  bzWallGeos.push(tx(archedWall(2.9, bzH, 1.90, 2.90, 0.52, 2.5), 3.05, 0.56, -bzD * 0.5 + 0.27));

  // 实拍 DJI_0301_f1 屋顶结构：南侧贴女儿墙山花，北侧干净收山封顶 + 凸起灰白瓦脊！
  const bzSlopeW = Math.hypot(bzW * 0.5 + 0.32, 1.96);
  const bzTilt = Math.atan2(1.96, bzW * 0.5 + 0.32);
  bzRoofGeos.push(
    tx(worldBox(bzSlopeW, 0.14, bzD - 0.35, 2.2, 2.4), bzW * 0.25 + 0.08, 0.56 + bzH + 1.02, -0.05, 0, 0, -bzTilt),
    tx(worldBox(bzSlopeW, 0.14, bzD - 0.35, 2.2, 2.4), -bzW * 0.25 - 0.08, 0.56 + bzH + 1.02, -0.05, 0, 0, bzTilt),
  );
  // 北山墙三角封口（齐平屋面不露边角！）
  const bzNorthGable = new THREE.Shape();
  bzNorthGable.moveTo(-bzW / 2, 0); bzNorthGable.lineTo(bzW / 2, 0); bzNorthGable.lineTo(0, 1.98); bzNorthGable.closePath();
  bzWallGeos.push(tx(new THREE.ExtrudeGeometry(bzNorthGable, { depth: 0.32, bevelEnabled: false }), 0, 0.56 + bzH, -bzD * 0.5));
  bzTrimGeos.push(tx(worldBox(0.26, 0.22, bzD - 0.4, 0.4, 3), 0, 0.56 + bzH + 2.02, -0.05)); // 屋顶正脊

  addPart(ctx, bzGrp, "bz-base", tx(mergeGeos(bzBaseGeos), bzx, bzy, bzz, 0, bzRot, 0), M.bianzhouBase);
  addPart(ctx, bzGrp, "bz-walls", tx(mergeGeos(bzWallGeos), bzx, bzy, bzz, 0, bzRot, 0), M.bianzhouWall);
  addPart(ctx, bzGrp, "bz-trims", tx(mergeGeos(bzTrimGeos), bzx, bzy, bzz, 0, bzRot, 0), M.bianzhouTrim);
  addPart(ctx, bzGrp, "bz-balustrade", tx(mergeGeos(bzBalusGeos), bzx, bzy, bzz, 0, bzRot, 0), M.bianzhouTrim);
  addPart(ctx, bzGrp, "bz-roof", tx(mergeGeos(bzRoofGeos), bzx, bzy, bzz, 0, bzRot, 0), M.bianzhouRoof);

  // 南正中翠绿木双开门 + 两侧格窗 + 东/西内墙绿木格窗 + 「扁舟亭」匾额 + 「游客中心」红竖牌 + 「军人优先」公告牌 + 门口两只棕色木花箱！
  addPart(ctx, bzGrp, "bz-doors-wins", tx(mergeGeos([
    tx(makeSignBox(1.62,2.28,0.09),0,1.76,4.26),
  ]),bzx,bzy,bzz,0,bzRot),M.bianzhouDoor);
  const panes=[],bars=[];
  function grille(x,z,w,angle){
    const at=(s,h,d,width,height,depth)=>tx(worldBox(width,height,depth),
      x+Math.cos(angle)*s+Math.sin(angle)*d,h,z-Math.sin(angle)*s+Math.cos(angle)*d,0,angle);
    panes.push(at(0,2.08,0,w,1.48,0.075));
    for(let i=0;i<=4;i++)bars.push(at(w*(i/4-0.5),2.08,0.046,0.04,1.53,0.045));
    for(let i=0;i<=6;i++)bars.push(at(0,1.34+i*1.48/6,0.053,w,0.041,0.042));
  }
  for(const side of [-1,1]){
    grille(side*1.91,4.27,0.78,0);
    for(const z of [-2.76,0.05,2.84])grille(side*2.69,z,1.15,side*Math.PI/2);
  }
  addPart(ctx,bzGrp,"bz-glass",tx(mergeGeos(panes),bzx,bzy,bzz,0,bzRot),M.darkLamp);
  addPart(ctx,bzGrp,"bz-window-bars",tx(mergeGeos(bars),bzx,bzy,bzz,0,bzRot),M.darkGreenMetal);

  // 门口两只中空棕色木花箱 + 箱内翠绿盆栽（DTU50cGp4OFlj 左右前景！）
  const bzBoxGeos = [], bzBoxLeaves = [];
  for (const bx of [-1.58, 1.58]) {
    const fz = bzD * 0.5 + 0.48;
    bzBoxGeos.push(
      tx(worldBox(0.56, 0.10, 1.18, 1, 1), bx, 0.05, fz),
      tx(worldBox(0.06, 0.48, 1.18, 1, 1), bx - 0.25, 0.26, fz),
      tx(worldBox(0.06, 0.48, 1.18, 1, 1), bx + 0.25, 0.26, fz),
      tx(worldBox(0.56, 0.48, 0.06, 1, 1), bx, 0.26, fz - 0.56),
      tx(worldBox(0.56, 0.48, 0.06, 1, 1), bx, 0.26, fz + 0.56),
    );
    for(const dz of [-0.32,0,0.29]){
      bzBoxLeaves.push(makeLeafCardCluster(bx,0.64+rng()*0.13,fz+dz,0.33,0.28,0.39,{cards:14,rng}));
    }
  }
  addPart(ctx, bzGrp, "bz-planters", tx(mergeGeos(bzBoxGeos), bzx, 0.08, bzz, 0, bzRot, 0), M.woodBrown);
  addPart(ctx, bzGrp, "bz-planter-leaves", tx(mergeGeos(bzBoxLeaves), bzx, 0.08, bzz, 0, bzRot, 0), shrubCardMats.mid);

  // 匾额与标牌（整体随扁舟亭平移旋转）
  addPart(ctx, bzGrp, "bz-plaque", tx(makeSignBox(1.52, 0.62, 0.08), 0, 0.56 + 3.88, bzD * 0.5 + 0.04), M.bianzhouPlaque);
  addPart(ctx, bzGrp, "bz-tourist-sign", tx(makeSignBox(0.42, 1.88, 0.06), 1.11, 0.56 + 1.68, 4.31), M.bianzhouTourist);
  addPart(ctx, bzGrp, "bz-notice-sign", tx(makeSignBox(0.54, 0.92, 0.06), -1.20, 0.56 + 1.62, 4.31), M.bianzhouNotice);
  for (const nm of ["bz-plaque", "bz-tourist-sign", "bz-notice-sign", "bz-entry-ramp"]) {
    const nd = bzGrp.listChildren().find((n) => n.getName() === nm);
    if (nd) {
      nd.setTranslation([bzx, bzy, bzz]);
      nd.setRotation([0, Math.sin(bzRot / 2), 0, Math.cos(bzRot / 2)]);
    }
  }

  // --- 东坡石拱桥 1:1 博物馆级精细重构 (-181.0, 115.5, rotY = 0.28, brL = 13.4)：
  //     精确落位在实拍 #125 (-181.2) 航拍桥孔坐标，东端 (-174.6, 113.7) 严丝合缝衔接前坪广场与水边红顶栏杆，彻底零穿模！ ---
  const brGrp = group(ctx, "dongpo-stone-bridge", root);
  const brX = -181.0, brZ = 115.5, brRot = 0.28;
  const brL = 13.4, brW = 6.8;
  const archR = 2.62;             // 5.24m 真实半圆拱跨度（实拍 DJI_0430_f2！）
  const archSpringY = LAKE_Y;     // -1.85 拱脚直接从水面升起！
  const archPeakY = archSpringY + archR * 0.72; // 拱顶约 y = +0.08，完美贴合微拱桥面下方！

  const brDeckGeos = [], brRubbleGeos = [], brVoussoirGeos = [], brVaultGeos = [];
  const brStoneGeos = [], brPanelGeos = [], brYellowGeos = [];

  // 1) 微拱混凝土桥面 (16 段顺滑拱起，跨中拱高 +0.76m) + 中央黄线 + 两侧路缘石 + 毛石桥台与拱腹侧壁
  const brSteps = 16;
  for (let i = 0; i < brSteps; i++) {
    const f0 = i / brSteps - 0.5, f1 = (i + 1) / brSteps - 0.5;
    const fm = (f0 + f1) * 0.5;
    const x0 = f0 * brL, x1 = f1 * brL, xm = fm * brL;
    const h0 = 0.08 + 0.74 * Math.cos(f0 * Math.PI);
    const h1 = 0.08 + 0.74 * Math.cos(f1 * Math.PI);
    const hm = (h0 + h1) * 0.5;
    const segL = Math.hypot(x1 - x0, h1 - h0);
    const pitch = Math.atan2(h1 - h0, x1 - x0);
    brDeckGeos.push(tx(worldBox(segL + 0.06, 0.26, brW, 2.4, 2.4), xm, hm - 0.13, 0, 0, 0, pitch));
    brYellowGeos.push(tx(worldBox(segL + 0.05, 0.016, 0.14, 2, 1), xm, hm + 0.008, 0, 0, 0, pitch));
    // 两侧微高石缘带（地袱底缘）
    for (const side of [-1, 1]) {
      brStoneGeos.push(tx(worldBox(segL + 0.06, 0.16, 0.34, 1.5, 0.4), xm, hm + 0.08, side * (brW * 0.5 - 0.16), 0, 0, pitch));
    }

    // 毛石垒砌桥身：拱洞外部直插湖床 BED_Y，拱洞内部只在拱券曲线以上实砌，下面 100% 透空见水面！
    const rubbleTop = Math.min(h0, h1) - 0.22;
    if (Math.abs(xm) >= archR) {
      const hRub = Math.max(0.25, rubbleTop - (BED_Y - 0.06));
      brRubbleGeos.push(tx(worldBox(segL + 0.08, hRub, brW + 0.16, 2.2, 1.6), xm, (BED_Y - 0.06) + hRub * 0.5, 0));
    } else {
      const aY = archSpringY + Math.sqrt(Math.max(0, archR * archR - xm * xm)) * 0.72;
      const fillH = Math.max(0.14, rubbleTop - aY);
      brRubbleGeos.push(tx(worldBox(segL + 0.08, fillH, brW + 0.16, 2.2, 1.2), xm, aY + fillH * 0.5, 0));
    }
  }

  // 2) 立体楔形青石拱券环（南北两侧各 17 块精雕拱券石，突出毛石桥身 12cm！）+ 拱洞内侧石拱腹壁 + 贴水砖台墩（DJI_0430_f2！）
  for (let k = 0; k < 17; k++) {
    const a = ((k + 0.5) / 17) * Math.PI;
    const ax = Math.cos(a) * (archR + 0.06);
    const ay = archSpringY + Math.sin(a) * (archR * 0.72 + 0.06);
    const tangent = Math.atan2(Math.cos(a) * 0.72, -Math.sin(a));
    // 拱腹内壁连续石拱筒
    brVaultGeos.push(tx(worldBox(0.52, 0.18, brW + 0.12, 1, 2), Math.cos(a) * archR, archSpringY + Math.sin(a) * archR * 0.72, 0, 0, 0, tangent));
    // 南北两面突出青石拱券环
    for (const side of [-1, 1]) {
      brVoussoirGeos.push(tx(worldBox(0.46, 0.36, 0.26, 0.8, 0.8), ax, ay, side * (brW * 0.5 + 0.10), 0, 0, tangent));
    }
  }
  // 拱脚贴水砖石台墩（DJI_0430_f2 拱洞下可见左右砖墩！）
  for (const ex of [-archR + 0.28, archR - 0.28]) {
    brRubbleGeos.push(tx(worldBox(0.65, 0.55, brW - 0.4, 1, 1), ex, LAKE_Y + 0.08, 0));
  }

  // 3) 两侧花岗岩中式雕花镂空石栏杆（9 根莲花头望柱 + 雕花浮雕下栏板 + 镂空寻杖上栏 + 4 尊大抱鼓石！）
  const postN = 8;
  for (const side of [-1, 1]) {
    const sz = side * (brW * 0.5 - 0.18);
    for (let i = 0; i <= postN; i++) {
      const f = i / postN - 0.5;
      const px = f * (brL - 1.2);
      const py = 0.08 + 0.74 * Math.cos(f * Math.PI);
      // 望柱底座 + 方柱身 + 柱颈线脚 + 多层雕莲花瓣柱头（DJI_0430_f2 1:1！）
      brStoneGeos.push(
        tx(worldBox(0.32, 0.14, 0.32, 0.5, 0.3), px, py + 0.18, sz),
        tx(worldBox(0.24, 0.94, 0.24, 0.5, 1.0), px, py + 0.68, sz),
        tx(worldBox(0.30, 0.08, 0.30, 0.5, 0.2), px, py + 1.14, sz),
        tx(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 8), px, py + 1.24, sz),
        tx(new THREE.SphereGeometry(0.13, 10, 8), px, py + 1.38, sz, 0, 0, 0, 1, 1.25, 1),
        tx(new THREE.ConeGeometry(0.08, 0.14, 8), px, py + 1.54, sz),
      );
      if (i < postN) {
        const fNext = (i + 1) / postN - 0.5;
        const nx = fNext * (brL - 1.2);
        const ny = 0.08 + 0.74 * Math.cos(fNext * Math.PI);
        const mx = (px + nx) * 0.5, my = (py + ny) * 0.5;
        const sl = Math.hypot(nx - px, ny - py) - 0.22;
        const sp = Math.atan2(ny - py, nx - px);
        // 下地袱 + 中腰横枋 + 顶寻杖扶手
        brStoneGeos.push(
          tx(worldBox(sl, 0.10, 0.20, 1, 0.2), mx, my + 0.20, sz, 0, 0, sp),
          tx(worldBox(sl, 0.10, 0.20, 1, 0.2), mx, my + 0.68, sz, 0, 0, sp),
          tx(worldBox(sl, 0.14, 0.24, 1, 0.3), mx, my + 1.02, sz, 0, 0, sp),
        );
        // 下半雕花实心浮雕花板（贴 bridge_panel_carved.png！）
        brPanelGeos.push(tx(makeSignBox(sl - 0.04, 0.42, 0.10), mx, my + 0.44, sz, 0, 0, sp));
        // 上半镂空雕花寻杖（3 根短雕花立柱 + 镂空小圆环）
        for (const tSub of [-0.30, 0.0, 0.30]) {
          const bx = mx + tSub * sl * Math.cos(sp);
          const by = my + tSub * sl * Math.sin(sp) + 0.84;
          brStoneGeos.push(tx(worldBox(0.14, 0.26, 0.12, 0.3, 0.4), bx, by, sz, 0, 0, sp));
        }
      }
    }
    // 桥两端大抱鼓石（圆鼓+卷云斜座+底墩，DJI_0430_f2 & sheet_06 [11]！）
    for (const end of [-1, 1]) {
      const gx = end * (brL * 0.5 - 0.28);
      brStoneGeos.push(
        tx(worldBox(1.15, 0.22, 0.30, 1, 0.3), gx + end * 0.22, 0.24, sz),
        tx(worldBox(0.75, 0.52, 0.24, 1, 0.6), gx, 0.56, sz),
        tx(new THREE.CylinderGeometry(0.30, 0.30, 0.26, 14), gx + end * 0.22, 0.66, sz, Math.PI / 2, 0, 0),
        tx(new THREE.CylinderGeometry(0.18, 0.18, 0.28, 12), gx + end * 0.22, 0.66, sz, Math.PI / 2, 0, 0),
      );
    }
  }
  addPart(ctx, brGrp, "dp-bridge-deck", tx(mergeGeos(brDeckGeos), brX, 0, brZ, 0, brRot, 0), M.concrete);
  addPart(ctx, brGrp, "dp-bridge-yellow", tx(mergeGeos(brYellowGeos), brX, 0, brZ, 0, brRot, 0), M.roadYellow);
  addPart(ctx, brGrp, "dp-bridge-rubble", tx(mergeGeos(brRubbleGeos), brX, 0, brZ, 0, brRot, 0), M.bridgeRubble);
  addPart(ctx, brGrp, "dp-bridge-voussoirs", tx(mergeGeos(brVoussoirGeos), brX, 0, brZ, 0, brRot, 0), M.bridgeVoussoir);
  addPart(ctx, brGrp, "dp-bridge-vault", tx(mergeGeos(brVaultGeos), brX, 0, brZ, 0, brRot, 0), M.stoneDark);
  addPart(ctx, brGrp, "dp-bridge-balustrade", tx(mergeGeos(brStoneGeos), brX, 0, brZ, 0, brRot, 0), M.stoneLight);
  addPart(ctx, brGrp, "dp-bridge-panels", tx(mergeGeos(brPanelGeos), brX, 0, brZ, 0, brRot, 0), M.bridgePanel);

  // 4) 桥四角标志性 4 盏「五球白玉兰复古路灯」（严格用桥体局部坐标换算，100% 对齐桥头四角端墩，绝不插栏杆或灌木！）
  const magIron = [], magGlass = [], magBase = [];
  const brCos = Math.cos(brRot), brSin = Math.sin(brRot);
  for (const [ulx, ulz] of [[brL * 0.5 + 0.55, -brW * 0.5 + 0.18], [brL * 0.5 + 0.55, brW * 0.5 - 0.18], [-brL * 0.5 - 0.55, -brW * 0.5 + 0.18], [-brL * 0.5 - 0.55, brW * 0.5 - 0.18]]) {
    const lx = brX + ulx * brCos + ulz * brSin;
    const lz = brZ - ulx * brSin + ulz * brCos;
    magBase.push(tx(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 10), lx, 0.29, lz));
    magIron.push(tx(new THREE.CylinderGeometry(0.075, 0.125, 4.45, 10), lx, 2.52, lz));
    magGlass.push(tx(new THREE.SphereGeometry(0.24, 12, 8), lx, 4.92, lz));
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + 0.4;
      magIron.push(tx(new THREE.CylinderGeometry(0.024, 0.028, 0.58, 6), lx + Math.cos(a) * 0.24, 4.50, lz + Math.sin(a) * 0.24, 0, -a, -0.75));
      magGlass.push(tx(new THREE.SphereGeometry(0.20, 10, 8), lx + Math.cos(a) * 0.46, 4.68, lz + Math.sin(a) * 0.46));
    }
  }
  addPart(ctx, brGrp, "dp-bridge-lamps-base", mergeGeos(magBase), M.stoneLight);
  addPart(ctx, brGrp, "dp-bridge-lamps-iron", mergeGeos(magIron), M.darkGreenMetal);
  addPart(ctx, brGrp, "dp-bridge-lamps-glass", mergeGeos(magGlass), M.lampGlass);

  // 5) 桥东侧北岸临水红顶石栏杆（从石拱桥东北端 (-175.4, 110.3) 顺水湾边向外延至 (-170.6, 107.8)，100% 紧贴浮萍水湾，与白石桥栏零重叠！）
  const brNEPts = [[-175.4, 110.3], [-170.6, 107.8]];
  addPart(ctx, brGrp, "dp-ne-shore-rev", mergeGeos(wallAlong(brNEPts, 0.50, BED_Y - 0.04, 0.10, 2.2, 1.0)), M.bridgeRubble);
  addPart(ctx, brGrp, "dp-ne-rail-base", mergeGeos(wallAlong(brNEPts, 0.26, 0.08, 0.34, 2.0, 0.4)), M.stoneLight);
  addPart(ctx, brGrp, "dp-ne-rail-top", mergeGeos(wallAlong(brNEPts, 0.28, 0.88, 0.98, 2.0, 0.2)), M.railRed);
  const neBal = [];
  for (let i = 0; i <= 10; i++) {
    const f = i / 10;
    const bx = -175.4 + 4.8 * f, bz = 110.3 - 2.5 * f;
    neBal.push(tx(worldBox(0.08, 0.56, 0.08, 0.3, 0.6), bx, 0.61, bz));
  }
  addPart(ctx, brGrp, "dp-ne-rail-posts", mergeGeos([
    ...neBal,
    tx(worldBox(0.38, 0.94, 0.38, 0.5, 1.0), -170.6, 0.55, 107.8),
  ]), M.stoneMid);

  // 6) 桥东南侧白漆田字格植草砖人行带（精准紧贴南岸红砖矮墙 [-173.8, 116.9] → [-138.2, 106.7]，西端严密贴合桥东南角，配 7 只整齐盆栽与路缘石！）
  const grassStripPoly = [
    [-173.8, 116.9], [-166.0, 114.6], [-138.2, 106.7], [-137.7, 104.7], [-165.4, 112.6], [-173.2, 114.9],
  ];
  addPart(ctx, brGrp, "dp-south-grassblock", flatPoly(grassStripPoly, 0.06, 0.125, 1.4), M.grassBlockWhite);
  addPart(ctx, brGrp, "dp-south-grassblock-curb", mergeGeos(wallAlong([[-173.2, 114.9], [-165.4, 112.6], [-137.7, 104.7]], 0.16, 0.07, 0.135, 2.0, 0.3)), M.roadCurb);
  const shPots = [], shPotPlants = [];
  for (let i = 0; i < 7; i++) {
    const f = (i + 0.55) / 7;
    const px = -171.2 + (-140.2 - (-171.2)) * f;
    const pz = 115.6 + (106.7 - 115.6) * f;
    shPots.push(tx(new THREE.CylinderGeometry(0.30, 0.23, 0.42, 10), px, 0.33, pz));
    shPotPlants.push(makeLeafCardCluster(px,0.79+rng()*0.22,pz,0.47,0.39+rng()*0.31,0.52,{cards:13,rng}));
  }
  addPart(ctx, brGrp, "dp-south-shore-pots", mergeGeos(shPots), M.stoneMid);
  addPart(ctx, brGrp, "dp-south-shore-potplants", mergeGeos(shPotPlants), shrubCardMats.mid);

  // 7) 桥西端南侧配电房与西岸绿化已整体移交 regions/west-canteen.mjs 1:1 精细重建

  // 浅湾浮萍沿岸聚散，水面穿过团簇间的空隙。使用单独的随机序列。
  const weed=[],weedRng=makeRng(42351);
  for(const [cx,cz,rx,rz] of [[-176.6,104.4,1.2,1.85],[-177.6,106.3,1.9,.8],[-176.1,108,.8,1.22]]){
    for(let i=0;i<110;i++){
      const a=weedRng()*Math.PI*2,r=weedRng()**.65,size=.035+weedRng()*.115;
      weed.push(tx(new THREE.CircleGeometry(size,7),cx+Math.cos(a)*rx*r,
        LAKE_Y+.009+weedRng()*.012,cz+Math.sin(a)*rz*r,-Math.PI/2,0,a,1,.7,1));
    }
  }
  addPart(ctx,brGrp,"bridge-north-duckweed",mergeGeos(weed),M.duckweedGreen);
  addPart(ctx, brGrp, "bridge-abutment-bushes", mergeGeos([
    blob(1.15, 0.95, 1.15, rng, -173.8, 0.52, 105.6),
    blob(1.25, 1.05, 1.20, rng, -175.0, 0.56, 99.2),
  ]), M.leafLush);

  // =========================================================================
  // 8. 荷花池南岸白墙红顶低护墙（精准收口于 -141.2, 96.4 转角墩）+ 大路南侧红瓦水墨诗词文化长廊墙
  //    + 南岸红色「不忘初心 牢记使命」党徽雕塑与蓝色导览牌（前移 0.9m 彻底离开墙体零穿模！）
  // =========================================================================
  const scGrp = group(ctx, "dongpo-south-cultural", root);

  // 1) 荷花池南岸真实 0.85m 高白墙红顶低矮护岸墙 + 马赛克柱墩（精准对接东坡亭东岸转角墩 [-141.2, 96.4]！）
  const lotusSouthWallPts=[...terraceBank,[-102.88,91.56]];
  const shoreY=([x])=>x< -140?.08:terraceY;
  addPart(ctx,scGrp,"lotus-south-rev",slopedStripGeo(lotusSouthWallPts,0.275,BED_Y-0.04,p=>shoreY(p)+0.02,2.2),M.brickRev);
  addPart(ctx,scGrp,"lotus-south-parapet",slopedStripGeo(lotusSouthWallPts,0.14,shoreY,p=>shoreY(p)+0.78,3),M.whitePlaster);
  addPart(ctx,scGrp,"lotus-south-cap",slopedStripGeo(lotusSouthWallPts,0.17,p=>shoreY(p)+0.76,p=>shoreY(p)+0.86,2),M.railRed);
  const lsPiers=[];
  for(const [x,z] of lotusSouthWallPts){
    lsPiers.push(tx(worldBox(0.52,0.90,0.52,0.52,0.9),x,shoreY([x])+0.42,z));
  }
  addPart(ctx, scGrp, "lotus-south-piers", mergeGeos(lsPiers), M.mosaicPier);

  // P47、49 岸边修剪树木的花盆与低墙，树形有明显高差。
  const potTwigs=[],potTips=[];
  for(const [x,z,h,lean,spread] of [[-139.8,106.1,1.93,-0.39,0.48],[-133.7,104.94,1.72,0.19,0.56]]){
    const spot=G.lathe([[0.26,0],[0.21,0.08],[0.32,0.26],[0.35,0.44],[0.39,0.45],[0.39,0.52],[0,0.52]],
      {x,y:0.11,z,segments:12});
    addPart(ctx,scGrp,x<-136?"sc-west-pot":"sc-east-pot",spot,M.stoneDark);
    potTwigs.push(G.tube([[x,0.5,z],[x+lean,0.93,z],[x-lean*0.31,1.29,z+0.14],[x+lean*0.36,h,z]],
      0.058,{radialSegments:6,tubularSegments:8}));
    for(const d of [-1,0,1]){
      const xx=x+d*spread,yy=h-0.37*Math.abs(d);
      potTwigs.push(G.tube([[x,1.24,z+0.11],[xx,yy,z]],0.023));
      potTips.push(makeLeafCardCluster(xx,yy,z,0.42,0.29,0.43,{cards:12,rng}));
    }
  }
  addPart(ctx,scGrp,"sc-pot-twigs",mergeGeos(potTwigs),M.bark);
  addPart(ctx,scGrp,"sc-pot-tips",mergeGeos(potTips),shrubCardMats.dark);

  // 2) 红瓦白墙水墨诗词文化长廊墙/板报墙（沿大路南侧由 x=-131.5 一路顺延至附中教学楼西山墙 x=-55.5！）
  const cwPts = [[-131.5, 105.6], [-115.5, 103.6], [-98.0, 102.5], [-55.5, 102.5]];
  addPart(ctx, scGrp, "culture-wall-body", mergeGeos(wallAlong(cwPts, 0.36, 0.08, 2.85, 4, 2)), M.whitePlaster);
  addPart(ctx, scGrp, "culture-wall-roof", mergeGeos(wallAlong(cwPts, 0.96, 2.82, 3.22, 2, 0.5)), M.glazeRed);
  const scrollPanels = [];
  for (let i = 0; i < 4; i++) {
    const f = (i + 0.5) / 4;
    const sx = -131.5 + (-98.0 - (-131.5)) * f;
    const sz = 105.6 + (102.5 - 105.6) * f - 0.21;
    const sAng = Math.atan2(-(102.5 - 105.6), -98.0 - (-131.5));
    scrollPanels.push(tx(makeSignBox(7.2, 1.85, 0.06), sx, 1.54, sz, 0, sAng, 0));
  }
  for (let i = 0; i < 6; i++) {
    const sx = -94.5 + i * 6.8;
    scrollPanels.push(tx(makeSignBox(6.1, 1.85, 0.06), sx, 1.54, 102.29));
  }
  addPart(ctx, scGrp, "culture-wall-scrolls", mergeGeos(scrollPanels), M.cultureScroll);

  // 3) 南岸广场西段红砖矮护墙（从东坡石拱桥东南端 [-173.6, 117.0] 连续延伸至文化长廊墙西端 [-131.5, 105.6]！）
  const southWallPts = [[-173.6, 117.0], [-166.0, 114.8], [-138.0, 106.8], [-131.5, 105.6]];
  addPart(ctx, scGrp, "south-shore-low-wall", mergeGeos(wallAlong(southWallPts, 0.34, 0.08, 0.95, 2, 1)), M.bianzhouBase);
  addPart(ctx, scGrp, "south-shore-wall-cap", mergeGeos(wallAlong(southWallPts, 0.42, 0.95, 1.05, 2, 0.2)), M.railRed);

  // 红色「不忘初心 牢记使命」党徽主题雕塑 + 蓝色校园导览图牌（稳稳立在南岸矮墙北前方 0.9m 处，彻底零穿墙！）
  const rsX = -136.6, rsZ = 105.3, rsRot = 0.20;
  addPart(ctx, scGrp, "red-sculp-base", tx(worldBox(4.6, 1.06, 0.60, 1, 1), rsX, 0.61, rsZ, 0, rsRot, 0), M.redSculp);
  addPart(ctx, scGrp, "red-sculp-text", tx(makeSignBox(4.45, 0.98, 0.04), rsX - Math.sin(rsRot) * 0.326, 0.61, rsZ - Math.cos(rsRot) * 0.326, 0, rsRot, 0), M.redSculpBase);
  const rsArchGeos = [], rsGoldGeos = [];
  // P47 分层弯折的书页和上部红色弧线。
  for(let k=0;k<3;k++){
    const y=1.03+k*0.15;
    for(const s of [-1,1]){
      rsArchGeos.push(G.tube([[0,y,0],[0.37*s,y+0.19,0],[1.4*s,y+0.2,0],
        [1.76*s,y+0.16,0],[1.94*s,y,0]],0.045,{tubularSegments:12}));
    }
  }
  rsArchGeos.push(G.tube([[-0.96,1.49,0],[-1.02,2.04,0],[-0.65,2.55,0],
    [0.04,2.72,0],[0.74,2.45,0],[0.82,2.16,0]],0.077,{tubularSegments:18}));
  rsGoldGeos.push(tx(new THREE.TorusGeometry(0.19,0.045,6,20),-0.28,2.41,-0.054));
  addPart(ctx, scGrp, "red-sculp-ribbons", tx(mergeGeos(rsArchGeos), rsX, 0.08, rsZ, 0, rsRot, 0), M.redSculp);
  addPart(ctx, scGrp, "red-sculp-top-banner", tx(makeSignBox(4.25, 0.56, 0.12), rsX, 2.00, rsZ, 0, rsRot, 0), M.redSculpTop);
  addPart(ctx, scGrp, "red-sculp-emblem", tx(mergeGeos(rsGoldGeos), rsX, 0.08, rsZ, 0, rsRot, 0), M.redSculpGold);
  // 蓝色校园导览图牌（清晰立于文化墙西端前方，不插墙！）
  addPart(ctx, scGrp, "campus-blue-map", tx(makeSignBox(1.22, 2.30, 0.14), -132.2, 1.24, 104.5, 0, 0.16, 0), M.blueMap);

  // =========================================================================
  // 9. 小树林 & 东坡湖周边郁郁葱葱的大树、大王椰棕榈、气生根古榕树（合批渲染）
  // =========================================================================
  const vegGrp = group(ctx, "grove-lake-vegetation", root);

  // 1) 大王椰棕榈树（小树林环形树池正中 1 棵 + 西北排）
  const floraM = {
    palmBark: M.palmTrunk,
    palmCrownshaft: material(ctx, "lake-palm-shaft", { color: "#6a9852", roughness: 0.78 }),
    palmLeafLight: material(ctx, "lake-palm-leaf-l", { color: "#76b458", roughness: 0.78, doubleSided: true }),
    palmLeafMid: material(ctx, "lake-palm-leaf-m", { color: "#5e9e4a", roughness: 0.82, doubleSided: true }),
    palmLeafDark: material(ctx, "lake-palm-leaf-d", { color: "#4e8640", roughness: 0.86, doubleSided: true }),
    treeBarkDark: M.bark,
    canopyLight: M.leafBright,
    canopyMid: M.leafLush,
    canopyDark: material(ctx, "lake-leaf-deep", { color: "#4a803e", roughness: 0.88 }),
  };

  const palms = [
    { x: ringCx, z: ringCz, baseY: HIGH_Y, h: 12.2, r: 0.34, seed: 101 }, // 环形鹅卵石路正中标志性大王椰！
    { x: -112.0, z: -53.0, baseY: HIGH_Y, h: 11.5, r: 0.30, seed: 102 },
    { x: -116.5, z: -52.5, baseY: HIGH_Y, h: 12.0, r: 0.32, seed: 103 },
    { x: -120.5, z: -51.0, baseY: HIGH_Y, h: 11.2, r: 0.30, seed: 104 },
    { x: -106.5, z: -52.0, baseY: HIGH_Y, h: 10.8, r: 0.28, seed: 105 },
    { x: -101.4, z: -48.52, baseY: HIGH_Y, h: 11.6, r: 0.30, seed: 106 },
    { x: -104.0, z: -21.0, baseY: HIGH_Y, h: 12.4, r: 0.32, seed: 107 },
    { x: -103.5, z: -12.5, baseY: HIGH_Y, h: 11.8, r: 0.30, seed: 108 },
    { x: -184.2, z: -12.2, baseY: 0.14, h: 12.6, r: 0.32, seed: 109, hangingFronds:true }, // L04/05 南院王椰的下垂长叶
  ];
  buildRoyalPalmBatch(ctx, vegGrp, "grove-palms", palms.map(p=>({...p,photoBark:true})), floraM);

  // 2) 3 棵标志性巨型气生根古榕树：小树林中心东侧 1 棵 + 东坡亭北后院 2 棵（多层次起伏树冠 + 垂落气生根）
  const banyanTrunks = [], banyanCrownsMid = [], banyanCrownsBright = [], banyanCrownsDeep = [];
  function addAncientBanyan(x, y, z, scale = 1.0, groveTree=false) {
    // 粗壮多股抱团气生根主干 + 外展拱形大枝
    if(!groveTree)banyanTrunks.push(tx(new THREE.CylinderGeometry(0.62 * scale, 1.12 * scale, 4.6 * scale, 10), x, y + 2.3 * scale, z));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const r = (0.72 + rng() * 1.15) * scale;
      const tiltX=(rng()-.5)*.18,tiltZ=(rng()-.5)*.18;
      if(!groveTree){
        banyanTrunks.push(tx(new THREE.CylinderGeometry(0.048 * scale, 0.095 * scale, 4.9 * scale, 6), x + Math.cos(a) * r, y + 2.4 * scale, z + Math.sin(a) * r, tiltX, 0, tiltZ));
        continue;
      }
      // 308：主干由合生的根柱组成，根颈外翻，少量细气根垂到土面。
      const point=(d,h,s=0)=>[x+Math.cos(a)*d-Math.sin(a)*s,y+h,z+Math.sin(a)*d+Math.cos(a)*s];
      function root(path,start,end){
        const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
        const tube=new THREE.TubeGeometry(curve,14,1,8,false);
        const p=tube.attributes.position,v=new THREE.Vector3();
        for(let row=0;row<=14;row++){
          const t=row/14,c=curve.getPointAt(t);
          for(let j=0;j<=8;j++){
            const i=row*9+j;
            v.fromBufferAttribute(p,i).sub(c).multiplyScalar(start+(end-start)*t).add(c);
            p.setXYZ(i,v.x,v.y,v.z);
          }
        }
        tube.computeVertexNormals();
        banyanTrunks.push(tube);
      }
      if(k%2===0){
        root([point(.43,-.12),point(.34,1.32,tiltX*3),point(.52,2.72,.24),
          point(1.38,3.64+tiltZ*4),point(2.7,4.95,tiltX*6)],.43,.103);
        root([point(1.36,3.62+tiltZ*4),point(1.29,2.15,tiltX),point(1.36+tiltX,.0)],.042,.063);
      }
      root([point(.37,2.65+tiltX*6),point(.59,1.14,tiltZ),point(.94,.26,.12),
        point(1.38,.067,tiltZ*3),point(1.62+r*.43,-.07)],.219,.025);
    }
    // 多层透光真叶卡片古榕冠（彻底告别大块实心绿球）
    const bCenter = [x, y + 6.0 * scale, z];
    banyanCrownsMid.push(makeLeafCardCluster(x, y + 6.8 * scale, z, 3.6 * scale, 2.0 * scale, 3.5 * scale, { cards: 12, rng, crownCenter: bCenter, cardScale: 1.25 }));
    banyanCrownsBright.push(makeLeafCardCluster(x + 1.1 * scale, y + 7.6 * scale, z + 0.7 * scale, 2.8 * scale, 1.6 * scale, 2.7 * scale, { cards: 10, rng, crownCenter: bCenter, cardScale: 1.25 }));
    for (let c = 0; c < 8; c++) {
      const a = (c / 8) * Math.PI * 2 + rng() * 0.3;
      const dist = (2.8 + rng() * 1.5) * scale;
      const rr = (2.0 + rng() * 0.8) * scale;
      const ry = (1.35 + rng() * 0.55) * scale;
      const target = c % 3 === 0 ? banyanCrownsBright : (c % 3 === 1 ? banyanCrownsMid : banyanCrownsDeep);
      target.push(makeLeafCardCluster(x + Math.cos(a) * dist, y + (5.2 + rng() * 1.4) * scale, z + Math.sin(a) * dist, rr, ry, rr, { cards: 8, rng, crownCenter: bCenter, cardScale: 1.25 }));
    }
    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + 0.5;
      banyanCrownsBright.push(makeLeafCardCluster(x + Math.cos(a) * 2.1 * scale, y + 7.2 * scale, z + Math.sin(a) * 2.1 * scale, 2.0 * scale, 1.3 * scale, 2.0 * scale, { cards: 7, rng, crownCenter: bCenter, cardScale: 1.25 }));
    }
  }
  addAncientBanyan(-103.5, HIGH_Y, -33.0, 0.92,true);  // 小树林气生根古榕
  // 东坡亭北面两棵巨型古榕（实拍 #01 / #03 / DJI_0308_f1：稳站北岸石坎内侧配圆形石树池，枝干高挺绝不捅穿东坡亭屋顶！）
  addAncientBanyan(-149.4, 0.08, 72.1, 0.88);
  addAncientBanyan(-159.8, 0.08, 72.1, 0.86);
  addPart(ctx, vegGrp, "dp-north-banyan-pits", mergeGeos([
    tx(new THREE.CylinderGeometry(1.45, 1.52, 0.24, 14), -149.4, 0.20, 72.1),
    tx(new THREE.CylinderGeometry(1.40, 1.48, 0.24, 14), -159.8, 0.20, 72.1),
  ]), M.stoneMid);
  const banyanCardMats = getFloraCardMats(ctx, "broadleaf");
  addPart(ctx, vegGrp, "ancient-banyan-trunks", mergeGeos(banyanTrunks), M.bark);
  addPart(ctx, vegGrp, "ancient-banyan-crowns-mid", mergeGeos(banyanCrownsMid), banyanCardMats.mid);
  addPart(ctx, vegGrp, "ancient-banyan-crowns-bright", mergeGeos(banyanCrownsBright), banyanCardMats.light);
  addPart(ctx, vegGrp, "ancient-banyan-crowns-deep", mergeGeos(banyanCrownsDeep), banyanCardMats.dark);

  // 3) 小树林 + 荷花池岸边 + 东坡亭周边 46 棵浓荫阔叶乔木（全部稳稳扎根于 HIGH_Y = 0.10，绝不挡楼梯步道！）
  const broadleafTrees = [
    // 小树林北区与沙坑周边
    { x: -120.5, z: -45.5, baseY: HIGH_Y, h: 9.2, crownR: 3.4 }, { x: -112.5, z: -44.8, baseY: HIGH_Y, h: 8.6, crownR: 3.1 },
    { x: -102.5, z: -43.0, baseY: HIGH_Y, h: 9.6, crownR: 3.5 }, { x: -97.8, z: -47.5, baseY: HIGH_Y, h: 9.0, crownR: 3.3 },
    { x: -97.5, z: -38.0, baseY: HIGH_Y, h: 8.8, crownR: 3.2 },  { x: -115.0, z: -34.5, baseY: HIGH_Y, h: 9.4, crownR: 3.4 },
    { x: -122.0, z: -28.5, baseY: HIGH_Y, h: 8.5, crownR: 3.2 }, { x: -102.0, z: -26.5, baseY: HIGH_Y, h: 9.0, crownR: 3.3 },
    // 小树林中区（音乐亭与田汉亭之间与两侧）
    { x: -121.5, z: -18.5, baseY: HIGH_Y, h: 9.2, crownR: 3.5 }, { x: -113.45, z: -18.7, baseY: HIGH_Y, h: 8.8, crownR: 3.2 },
    { x: -106.5, z: -18.5, baseY: HIGH_Y, h: 9.5, crownR: 3.4 }, { x: -98.8, z: -19.5, baseY: HIGH_Y, h: 8.9, crownR: 3.2 },
    { x: -122.0, z: -10.0, baseY: HIGH_Y, h: 9.1, crownR: 3.3 }, { x: -104.5, z: -7.5, baseY: HIGH_Y, h: 9.4, crownR: 3.4 },
    { x: -98.5, z: -8.0, baseY: HIGH_Y, h: 8.7, crownR: 3.2 },   { x: -120.5, z: -1.5, baseY: HIGH_Y, h: 9.0, crownR: 3.4 },
    // 小树林南区（田汉亭南至楼梯步道北侧）
    { x: -116.5, z: 5.5, baseY: HIGH_Y, h: 9.6, crownR: 3.6 },   { x: -108.5, z: 6.0, baseY: HIGH_Y, h: 9.2, crownR: 3.4 },
    { x: -100.5, z: 6.5, baseY: HIGH_Y, h: 9.0, crownR: 3.3 },   { x: -116.8, z: 14.5, baseY: HIGH_Y, h: 9.4, crownR: 3.5 },
    { x: -107.0, z: 13.5, baseY: HIGH_Y, h: 8.8, crownR: 3.2 },  { x: -99.5, z: 12.2, baseY: HIGH_Y, h: 9.1, crownR: 3.3 },
    // 沙坑西/北侧大树
    { x: -91.5, z: -43.5, baseY: 0.08, h: 9.5, crownR: 3.6 },  { x: -84.5, z: -44.2, baseY: 0.08, h: 8.8, crownR: 3.2 },
    { x: -75.5, z: -45.2, baseY: 0.08, h: 9.2, crownR: 3.4 },  { x: -93.8, z: -54.5, baseY: 0.08, h: 9.0, crownR: 3.4 },
    { x: -93.5, z: -63.0, baseY: 0.08, h: 8.6, crownR: 3.2 },
    // 下框南侧林地（与上框小树林同高 HIGH_Y=0.10，含实拍楼梯右侧大树 (-113.4, 25.4)！）
    { x: -113.4, z: 25.4, baseY: HIGH_Y, h: 9.8, crownR: 3.8 },  { x: -104.2, z: 24.8, baseY: HIGH_Y, h: 9.4, crownR: 3.5 },
    { x: -109.5, z: 36.5, baseY: HIGH_Y, h: 9.5, crownR: 3.6 },  { x: -101.2, z: 41.5, baseY: HIGH_Y, h: 9.8, crownR: 3.8 },
    { x: -105.0, z: 52.0, baseY: HIGH_Y, h: 9.4, crownR: 3.5 },  { x: -100.45, z: 63.4, baseY: HIGH_Y, h: 10.2, crownR: 3.9 },
    { x: -98.82, z: 74.5, baseY: HIGH_Y, h: 9.6, crownR: 3.6 },   { x: -97.42, z: 83.5, baseY: HIGH_Y, h: 9.2, crownR: 3.5 },
    // 文化长廊墙（大路南侧）规整单排行道树（与东侧南人行道树列连贯成一条整齐林荫道！）
    { x: -127.0, z: 103.8, baseY: 0.16, h: 10.2, crownR: 3.3 }, { x: -116.0, z: 102.2, baseY: 0.16, h: 10.6, crownR: 3.4 },
    { x: -104.5, z: 100.8, baseY: 0.16, h: 10.4, crownR: 3.4 },
    // 文化墙南侧远景绿林点缀
    { x: -102.5, z: 112.0, baseY: 0.08, h: 9.0, crownR: 3.4 }, { x: -88.0, z: 114.5, baseY: 0.08, h: 8.8, crownR: 3.4 },
    { x: -72.0, z: 115.0, baseY: 0.08, h: 9.2, crownR: 3.5 },
    // 扁舟亭西北岸树 + 东坡亭东侧荷花池植草砖带 2 棵细干遮荫树（实拍 #02 & #14，彻底清空占在东步道上的杂树！）
    { x: -175.4, z: 86.2, baseY: 0.08, h: 8.6, crownR: 3.1 },  { x: -171.0, z: 78.2, baseY: 0.08, h: 9.0, crownR: 3.3 },
    { x: -142.8, z: 80.5, baseY: 0.08, h: 7.4, crownR: 2.2 },  { x: -142.4, z: 87.8, baseY: 0.08, h: 7.2, crownR: 2.1 },
  ].map((t, idx) => ({ ...t, seed: 500 + idx * 13 }));
  // P90、93–100 由石桌、圆环和横向小路锚定周围倾斜树干。树冠遮住的落点为估计。
  const understory=[
    [-90.1,-65.9,9.61,4.15,0.52,-1.2],[-86.14,-66.3,11.2,4.63,-0.88,1.37],
    [-82.5,-65.73,9.2,3.81,0.79,0.36],[-92.65,-59.2,9.8,4.9,-0.27,-1.54],
    [-99.52,-52.58,7.98,3.31,-1.15,-0.06],[-103.08,-53.3,8.71,3.74,0.21,0.91],
    [-119.1,-46.2,8.8,3.5,-1.4,-0.7],[-116.34,-45.26,7.4,2.6,-0.48,0.61],
    [-112.8,-48.1,10.8,4.2,0.36,-0.98],[-107.3,-45.3,8.3,3.6,-1.25,0.75],
    [-104.9,-48.25,9.8,4.1,0.57,0.89],[-100.9,-45.1,7.7,3,-0.43,-0.46],
    [-117.28,-38.6,8.9,3.65,-1.79,0.35],[-115.6,-42.1,7.8,2.94,0.69,-1.2],
    [-113.8,-36.74,9.7,4.4,-0.62,-0.13],[-110.1,-35.4,8.42,3.1,1.17,0.45],
    [-104.42,-41.83,10.5,4.36,-0.61,-1.08],[-99.87,-38.45,9.27,3.94,1.38,-0.32],
    [-107.5,-32.1,7.5,3.1,-0.6,-0.52],[-99.1,-31.8,9.6,3.6,-1.6,0.37],
    [-110.4,-28.2,10.6,4,0.7,0.83],[-111.1,-22.7,8.7,3.6,-1.21,0.08],
    [-105.6,-24,8.22,3.8,1.28,-1.4],[-101.7,-16,9,3.52,0.92,-0.26],
    [-117.4,-17.62,10.1,4.3,-0.7,-1.35],[-116.9,-11.9,8.28,3.51,0.54,-0.38],
    [-108.3,-9.3,9.45,3.86,1.66,-1.12],[-101.2,-3.2,9.85,4.38,-0.6,1.4],
    [-111.1,1.5,9.4,4.32,1.2,-0.6],[-103.8,8.3,8.96,3.7,-0.89,1.22],
    [-111.15,10.16,10.2,4.6,0.43,-0.26],[-104,15.2,8.08,3.15,1.3,-0.78],
  ];
  const roots=[];
  for(const [i,[x,z,h,crownR,leanX,leanZ]] of understory.entries()){
    broadleafTrees.push({x,z,h,crownR,leanX,leanZ,baseY:HIGH_Y,seed:2641+i*37});
    for(let j=0;j<5;j++){
      const a=i*1.19+j*1.24, dx=Math.cos(a)*h*0.104,dz=Math.sin(a)*h*0.104;
      roots.push(G.tube([[x,0.41,z],[x+dx*0.32,0.17,z+dz*0.32],[x+dx,0.046,z+dz]],0.067,{tubularSegments:4,radialSegments:5}));
    }
  }
  addPart(ctx,vegGrp,"grove-exposed-roots",mergeGeos(roots),M.bark);
  buildBroadleafBatch(ctx,vegGrp,"grove-lake-trees",broadleafTrees,floraM);
  const hedge=[];
  for(const [x,start,end,height] of [[-96.45,-53,-51,0.64],[-96.3,-48.7,-37.1,0.78],[-96.4,-34.9,-28,0.71],
    [-96.46,-26,-10,0.66],[-96.26,-8,-0.5,0.59],[-96.49,1.9,15.6,0.65],[-93.25,-63.7,-56,0.72],[-93.4,-53.6,-47.7,0.77]]){
    for(let z=start;z<end;z+=0.49){
      hedge.push(makeLeafCardCluster(x+rng()*0.19,0.12+height/2,z,0.46,height*0.57,0.48,{cards:7,rng,cardScale:1.24}));
    }
  }
  addPart(ctx,vegGrp,"grove-east-hedge",mergeGeos(hedge),shrubCardMats.mid);

  return {
    lotusLeaves: leafCount,
    palms: palms.length,
    broadleaf: broadleafTrees.length,
    willows: willowSpecs.length + libTrees.length,
  };
}
