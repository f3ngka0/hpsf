// Perimeter infill. The road edges are sampled from the published site.
// Lot sizes and obscured facades are illustrative, not survey measurements.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { G, addPart, material, THREE, linearRGB } from "../lib/glb.mjs";
import { makeRng, makeLeafCardCluster } from "../lib/flora.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEX = (n) => path.resolve(HERE, "../assets/backdrop", n);
const FLORA_TEX = (n) => path.resolve(HERE, "../assets/flora", n);

export const REGION = {
  id:"surrounding-backdrop", anchor:[0,0,0], rotationDeg:0,
  siteAlongside:"east-street",
  // Only the old placeholder planting. Keep the separate surveyed trees,
  // west campus, water and the gate approach intact.
  siteClips:[
    [-279,87,-201,-48], [87,89,-184,-149],
    [111,169,-54,84], [91,147,84,144], [34,134,144,203],
  ].map(box=>({node:"campus-edge-greenery",box:[...box,-1,18]})),
};

// Clockwise, outside edge of the asphalt. The east gate block between
// indices 6 and 8 already contains its own paving, homes and back courts.
const EDGE=[
  [-274,-91],[-99.5,-148.56],[10.29,-180.51],[75,-210.6],[136.75,-222.35],
  [160.02,-216.2],[170.66,-200.33],[181.16,-78.12],[176.95,-55],
  [168.18,-10.93],[143.7,96.96],[127.71,187.29],[120.92,199.33],
  [104.27,210.12],[17.01,205.7],[-54,190.6],[-99.77,147.44],
  [-155.51,149.78],[-223.53,159.76],[-261.75,158.54],[-278.24,143.28],
  [-276.8,30.87],[-288.14,-62.2],[-285.07,-80.48],
];
const next=(i)=>(i+1)%EDGE.length;
const shift=([x,z],[dx,dz],t)=>[x+t*dx,z+t*dz];
function direction([x,z],[a,b]){
  const len=Math.hypot(a-x,b-z);
  return [(a-x)/len,(b-z)/len];
}
const normal=([dx,dz])=>[dz,-dx];
const normals=EDGE.map((p,i)=>normal(direction(p,EDGE[next(i)])));
function offset(i,d) {
  const [a,b]=normals[(i+EDGE.length-1)%EDGE.length],[c,e]=normals[i];
  return shift(EDGE[i],[a+c,b+e],d/(1+a*c+b*e));
}

// Separating-axis test for parcel corners, street bends and the built east block.
function lot(x,z,w,d,rot=0){
  const c=Math.cos(rot),s=Math.sin(rot);
  return {x,z,w,d,rot,axes:[[c,-s],[s,c]]};
}
function overlap(a,b,margin=.45){
  const dx=a.x-b.x,dz=a.z-b.z;
  if(Math.abs(dx)+Math.abs(dz)>a.w+a.d+b.w+b.d+2*margin)return false;
  const span=(p,u,v)=>p.w*Math.abs(u*p.axes[0][0]+v*p.axes[0][1])+
                        p.d*Math.abs(u*p.axes[1][0]+v*p.axes[1][1]);
  return [...a.axes,...b.axes].every(([u,v])=>
    2*Math.abs(u*dx+v*dz)<span(a,u,v)+span(b,u,v)+2*margin);
}

/** 轻量级带顶点色几何累加器（支持可选 UV，全部最终合并为单个 BufferGeometry） */
function createBatch(hasUV = false) {
  return { pos: [], norm: [], uv: hasUV ? [] : null, col: [], idx: [], hasUV };
}

function pushQuad(b, p0, p1, p2, p3, n, rgb, uv0, uv1, uv2, uv3) {
  const base = b.pos.length / 3;
  b.pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], p3[0], p3[1], p3[2]);
  b.norm.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
  if (b.hasUV) {
    b.uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1], uv3[0], uv3[1]);
  }
  for (let i = 0; i < 4; i++) b.col.push(rgb[0], rgb[1], rgb[2]);
  b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** 往指定立面批次追加一栋带真实比例 UV（按层高/开间自动平铺）的四面墙体 */
function pushTexturedWalls(b, cx, y0, cz, w, h, d, rotY, rgb, { tileW = 13.6, tileH = 12.8, singleFloorV = false } = {}) {
  const ca = Math.cos(rotY), sa = Math.sin(rotY);
  const pt = (lx, ly, lz) => [cx + lx * ca + lz * sa, y0 + ly, cz - lx * sa + lz * ca];
  const nm = (nx, ny, nz) => [nx * ca + nz * sa, ny, -nx * sa + nz * ca];
  const hw = w * 0.5, hd = d * 0.5;
  const uW = Math.max(0.5, Math.round((w / tileW) * 4) / 4);
  const uD = Math.max(0.5, Math.round((d / tileW) * 4) / 4);
  const vH = singleFloorV ? 1.0 : Math.max(0.125, h / tileH);

  // +Z front
  pushQuad(b, pt(-hw, 0, hd), pt(hw, 0, hd), pt(hw, h, hd), pt(-hw, h, hd), nm(0, 0, 1), rgb,
    [0, vH], [uW, vH], [uW, 0], [0, 0]);
  // -Z back
  pushQuad(b, pt(hw, 0, -hd), pt(-hw, 0, -hd), pt(-hw, h, -hd), pt(hw, h, -hd), nm(0, 0, -1), rgb,
    [0, vH], [uW, vH], [uW, 0], [0, 0]);
  // +X right
  pushQuad(b, pt(hw, 0, hd), pt(hw, 0, -hd), pt(hw, h, -hd), pt(hw, h, hd), nm(1, 0, 0), rgb,
    [0, vH], [uD, vH], [uD, 0], [0, 0]);
  // -X left
  pushQuad(b, pt(-hw, 0, -hd), pt(-hw, 0, hd), pt(-hw, h, hd), pt(-hw, h, -hd), nm(-1, 0, 0), rgb,
    [0, vH], [uD, vH], [uD, 0], [0, 0]);
}

/** 往纯色批次追加一个旋转长方体（用于屋顶、女儿墙、楼顶楼梯间、道路条带等） */
function pushSolidBox(b, cx, y0, cz, w, h, d, rotY, rgb, { skipBottom = true } = {}) {
  const ca = Math.cos(rotY), sa = Math.sin(rotY);
  const pt = (lx, ly, lz) => [cx + lx * ca + lz * sa, y0 + ly, cz - lx * sa + lz * ca];
  const nm = (nx, ny, nz) => [nx * ca + nz * sa, ny, -nx * sa + nz * ca];
  const hw = w * 0.5, hd = d * 0.5;
  // Top
  pushQuad(b, pt(-hw, h, hd), pt(hw, h, hd), pt(hw, h, -hd), pt(-hw, h, -hd), nm(0, 1, 0), rgb);
  if (!skipBottom) {
    pushQuad(b, pt(-hw, 0, -hd), pt(hw, 0, -hd), pt(hw, 0, hd), pt(-hw, 0, hd), nm(0, -1, 0), rgb);
  }
  // 4 sides
  pushQuad(b, pt(-hw, 0, hd), pt(hw, 0, hd), pt(hw, h, hd), pt(-hw, h, hd), nm(0, 0, 1), rgb);
  pushQuad(b, pt(hw, 0, -hd), pt(-hw, 0, -hd), pt(-hw, h, -hd), pt(hw, h, -hd), nm(0, 0, -1), rgb);
  pushQuad(b, pt(hw, 0, hd), pt(hw, 0, -hd), pt(hw, h, -hd), pt(hw, h, hd), nm(1, 0, 0), rgb);
  pushQuad(b, pt(-hw, 0, -hd), pt(-hw, 0, hd), pt(-hw, h, hd), pt(-hw, h, -hd), nm(-1, 0, 0), rgb);
}

/** 往屋顶批次追加一个低矮四坡顶（广西传统/县城坡屋顶民房点缀） */
function pushHipRoof(b, cx, y0, cz, w, h, d, rotY, rgb) {
  const ca = Math.cos(rotY), sa = Math.sin(rotY);
  const pt = (lx, ly, lz) => [cx + lx * ca + lz * sa, y0 + ly, cz - lx * sa + lz * ca];
  const hw = w * 0.5 + 0.35, hd = d * 0.5 + 0.35;
  const ridge = Math.max(0.4, (w - d) * 0.42);
  const c0 = pt(-hw, 0, hd), c1 = pt(hw, 0, hd), c2 = pt(hw, 0, -hd), c3 = pt(-hw, 0, -hd);
  const r0 = pt(-Math.max(0, ridge), h, 0), r1 = pt(Math.max(0, ridge), h, 0);
  const pushTri = (a, p, c) => {
    const ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = b.pos.length / 3;
    b.pos.push(a[0], a[1], a[2], p[0], p[1], p[2], c[0], c[1], c[2]);
    b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    for (let i = 0; i < 3; i++) b.col.push(rgb[0], rgb[1], rgb[2]);
    b.idx.push(base, base + 1, base + 2);
  };
  // Front & back trapezoids
  pushTri(c0, c1, r1); pushTri(c0, r1, r0);
  pushTri(c2, c3, r0); pushTri(c2, r0, r1);
  // Left & right hip triangles
  pushTri(c1, c2, r1);
  pushTri(c3, c0, r0);
}

/** 往树冠/树干批次追加一个外部低模平滑 BufferGeometry（自动拷贝 UV） */
function pushGeoToBatch(b, geo, rgb) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const idx = geo.index;
  const base = b.pos.length / 3;
  for (let i = 0; i < pos.count; i++) {
    b.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    b.norm.push(norm ? norm.getX(i) : 0, norm ? norm.getY(i) : 1, norm ? norm.getZ(i) : 0);
    if (b.hasUV) b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
    b.col.push(rgb[0], rgb[1], rgb[2]);
  }
  if (idx) {
    for (let i = 0; i < idx.count; i++) b.idx.push(idx.getX(i) + base);
  } else {
    for (let i = 0; i < pos.count; i++) b.idx.push(i + base);
  }
}

function finalizeBatch(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
  if (b.hasUV && b.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
  const idxArr = b.pos.length / 3 <= 65535 ? new Uint16Array(b.idx) : new Uint32Array(b.idx);
  g.setIndex(new THREE.BufferAttribute(idxArr, 1));
  return g;
}

export function build(doc,ctx,regionNode) {
  const matRes = material(ctx, "campus-edge-facade-res", {
    map: TEX("county_facade_res.png"),
    wrap: "REPEAT",
    color: "#ffffff",
    roughness: 0.86,
  });
  const matShop = material(ctx, "campus-edge-facade-shop", {
    map: TEX("county_facade_shop.png"),
    wrap: "REPEAT",
    color: "#ffffff",
    roughness: 0.84,
  });
  const matTower = material(ctx, "campus-edge-facade-tower", {
    map: TEX("county_facade_tower.png"),
    wrap: "REPEAT",
    color: "#ffffff",
    roughness: 0.82,
  });
  const matRoof = material(ctx, "campus-edge-roof", { color: "#ffffff", roughness: 0.90 });
  const matRoad = material(ctx, "campus-edge-road", { color: "#ffffff", roughness: 0.92 });
  const matApron = material(ctx, "campus-edge-apron", { color: "#ffffff", roughness: 0.96 });
  const matLeaf = material(ctx, "campus-edge-leaf-card", {
    map: FLORA_TEX("leaf_broadleaf.png"),
    wrap: "CLAMP_TO_EDGE",
    alphaMode: "MASK",
    alphaCutoff: 0.42,
    doubleSided: true,
    emissive: "#415524",
    color: "#ffffff",
    roughness: 0.78,
  });
  const matBark = material(ctx, "campus-edge-bark-bg", { color: "#ffffff", roughness: 0.94 });

  const bRes = createBatch(true);
  const bShop = createBatch(true);
  const bTower = createBatch(true);
  const bRoof = createBatch(false);
  const bRoad = createBatch(false);
  const bApron = createBatch(false);
  const bLeaf = createBatch(true);
  const bBark = createBatch(false);

  const bSlab=createBatch(true), bShutter=createBatch(true), bTile=createBatch(true);
  function surface(key,file) {
    return material(ctx,"campus-edge-"+key,{map:TEX("../"+file),wrap:"REPEAT",roughness:.91});
  }
  const slab=surface("walk","corridor/concrete_slab.jpg");
  const shutter=surface("shutters","dorms/shop_shutter.png");
  const clay=surface("tile","canteen/old_clay_tile_roof.jpg");
  const colors=(...hex)=>hex.map(linearRGB);
  const walls=colors("#e4e0d6","#b4afa6","#e7d9c1","#ddc0aa","#bebfb5","#dddad1","#cbcccb","#d9c6b0");
  const metal=colors("#628a9d","#a5b8bd","#8e5144","#b8b7ac","#668599");
  const signs=colors("#923c33","#49746f","#426581","#937052","#716d63");
  const [trim,glass,iron,cap,tar,shade,soil,bark]=colors(
    "#e3e1d7","#435355","#4c4f4a","#bdbab1","#827e77","#747a76","#837459","#635446");
  const pick=(rng,list)=>list[Math.floor(rng()*list.length)];
  const reserved=[lot(210.5,-127.5,77,145),lot(161,-77.5,35,44)];
  const buildings=[],trees=[];
  const free=(p,pad)=>!reserved.some(b=>overlap(p,b,pad))&&!buildings.some(b=>overlap(p,b,pad));
  const leafTints=colors("#e0ebb9","#fff2ca","#d4e8c3","#f7ecb7","#f2f8db");

  function pavement(a,b,c,d,y,color){
    const pts=[a,b,c,d].map(([x,z])=>[x,y,z]);
    if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))pts.reverse();
    pushQuad(bSlab,...pts,[0,1,0],color,...pts.map(([x,,z])=>[x/5,z/5]));
  }
  // Outside ground wraps the road, leaving the entire campus as a hole.
  // Keep the two parallel back lanes below the original Dongxu paving.
  for(let i=0;i<EDGE.length;i++){
    const j=next(i);
    for(const [lo,hi,y,hex] of [[-.5,28,-.058,"#bebbb2"],[28,51,-.058,"#b1b3a5"],
        [51,91,-.058,"#a7aa96"],[19,25,-.021,"#898a85"],
        [49,56,-.021,"#90928c"]]){
      pushQuad(lo===19||lo===49?bRoad:bApron,
        ...[offset(i,lo),offset(j,lo),offset(j,hi),offset(i,hi)].map(([x,z])=>[x,y,z]),
        [0,1,0],linearRGB(hex));
    }
    // Extend radially outside the last lane. Parallel offsets alone fold
    // back on themselves at the concave south bend.
    const rim=(k,t)=>{
      const [x,z]=offset(k,91);
      return [-55+(x+55)*t,-.058-4.2*Math.max(0,t-1.25),z*t];
    };
    pushQuad(bApron,rim(i,1),rim(j,1),rim(j,1.25),rim(i,1.25),[0,1,0],linearRGB("#a7aa96"));
    pushQuad(bApron,rim(i,1.25),rim(j,1.25),rim(j,1.95),rim(i,1.95),[0,1,0],linearRGB("#a7aa96"));
    bApron.col.splice(-6,6,...linearRGB("#d5d1c5"),...linearRGB("#d5d1c5"));
    if(i!==6&&i!==7)pavement(offset(i,1.24),offset(j,1.24),offset(j,18.7),offset(i,18.7),.023,cap);
  }

  function tree(x,z,h,r,seed) {
    const p=lot(x,z,1.55*r,1.55*r);
    if(!free(p,.24)||trees.some(b=>overlap(p,b,0)))return;
    trees.push(p);
    const rng=makeRng(seed),lean=(rng()-.5)*.95;
    pushGeoToBatch(bBark,G.cylinder(.12,.24,h*.6,{x,z,y:-.12,radialSegments:6}),bark);
    const tint=pick(rng,leafTints);
    for(let k=0;k<4;k++){
      const a=k*2.4+seed,dx=Math.cos(a)*r*.38+lean,dz=Math.sin(a)*r*.39;
      const cy=h*(k===3?.84:.57+rng()*.12),size=r*(.87+rng()*.27);
      pushGeoToBatch(bBark,G.tube([[x,h*.38,z],[x+dx,cy,z+dz]],.092,
        {radialSegments:4,tubularSegments:1}),bark);
      const crown=makeLeafCardCluster(x+dx,cy,z+dz,size,size*.88,size,{
        cards:7,rng,crownCenter:[x+lean,h*.66,z],cardScale:1.75,
      });
      pushGeoToBatch(bLeaf,crown,tint);
    }
  }

  // The same local frame serves both sides. +z points towards the street.
  function house(p,floors,style,rng){
    const {x,z,w,d,rot,axes:[u,v]}=p;
    const near=style==="shop"||style==="home", shop=style==="shop", high=floors>8;
    const wall=pick(rng,walls),roof=pick(rng,[tar,shade,cap]),awning=pick(rng,metal);
    const base=-.11,H=floors*3.12+.37,F=d/2;
    function at(a,b){return shift(shift([x,z],u,a),v,b);}
    function box(col,a,y,b,width,height,depth,closed=false){
      const [cx,cz]=at(a,b);
      pushSolidBox(bRoof,cx,y,cz,width,height,depth,rot,col,{skipBottom:!closed});
    }
    function plate(batch,col,a,y,b,width,depth,slope=0){
      const [cx,cz]=at(a,b);
      pushGeoToBatch(batch,G.box(width,.109,depth,{x:cx,y,z:cz,rotX:slope,rotY:rot,
        uvScale:width/2.8,uvScaleV:depth/2.4}),col);
    }
    if(near){
      // Narrow street plots. Window reveals, grille lines, AC boxes and open
      // balconies also face the campus on the reverse side of the inner rows.
      box(wall,0,base,0,w,H-base,d);
      const bays=Math.max(2,Math.round(w/3.83)),pitch=w/bays;
      const balcony=rng()<.39?1:-1;
      for(const side of [1,-1]){
        const face=F*side;
        const store=shop&&side===1;
        if(store){
          box(cap,0,3.39,face+.38,w+.12,.16,1.02,true);
          box(pick(rng,signs),0,2.79,face+.09,w-.22,.57,.2);
          box(cap,0,.035,face+.28,w-.18,.126,.65);
          if(rng()<.45)plate(bRoof,awning,0,3.26,face+.94,w-.26,1.93,.136);
        }
        for(let k=0;k<bays;k++){
          const a=(k+.5)*pitch-w/2;
          if(store){
            const [cx,cz]=at(a,face+.042);
            pushGeoToBatch(bShutter,G.plane(pitch-.31,2.65,
              {x:cx,y:1.445,z:cz,rotY:rot,uvFlipV:true}),pick(rng,[cap,trim,shade]));
            box(cap,a-pitch/2+.068,.02,face+.077,.132,3.37,.17);
          }else if(k===0){
            box(iron,a,.07,face+side*.032,1.4,2.58,.1);
            box(cap,a,2.65,face+side*.25,1.8,.105,.63,true);
          }
          const width=Math.min(2.48,pitch*.63),hasRail=side===balcony && k===bays-1;
          for(let j=store||k===0?1:0;j<floors;j++){
            const y=j*3.12+1.35;
            box(glass,a,y,face+side*.032,width,1.62,.081);
            box(trim,a,y,face+side*.091,.062,1.62,.045);
            box(cap,a,y+1.18,face+side*.091,width,.053,.053);
            box(cap,a,y-.094,face+side*.113,width+.23,.095,.29);
            if(hasRail){
              box(trim,a,y-1,face+side*.51,pitch-.16,.135,1.08,true);
              box(wall,a,y-.9,face+side*1.02,pitch-.16,.61,.099);
              box(iron,a,y-.15,face+side*1.02,pitch-.16,.055,.067);
              for(const s of [-1,1])box(cap,a+s*(pitch/2-.14),y-.9,face+side*.53,.11,.79,1.02);
            }else if(j&&rng()<.28){
              box(trim,a+.34,y-.8,face+side*.205,.8,.55,.43,true);
              box(shade,a+.24,y-.73,face+side*.433,.43,.41,.04);
            }
          }
        }
        box(cap,side*(w*.5-.14),.07,face+side*.093,.09,H-.12,.096);
      }
      // A narrow strip of stairwell windows on exposed gables.
      const side=rng()<.5?1:-1;
      for(let j=0;j<floors;j++)box(iron,side*w/2,j*3.12+1.58,-d*.18,.084,.89,1.14);
    }else{
      // Distant rows use tiled windows with full floor and bay repeats.
      const ground=style==="arcade"?3.53:base;
      if(ground>0)pushTexturedWalls(bShop,x,base,z,w,ground-base,d,rot,trim,{singleFloorV:true});
      pushTexturedWalls(high?bTower:bRes,x,ground,z,w,H-ground,d,rot,wall,{
        tileW:high?15:13.6,tileH:(H-ground)*(high?6:4)/(floors-(ground>0?1:0))});
      if(high){
        for(const s of [-1,1]){
          box(wall,s*w*.38,0,0,w*.105,H,d+.88);
          for(let j=1;j<floors;j++)box(trim,0,j*3.12,F+.27,w*.62,.14,.74);
        }
      }
    }
    const pitched=floors<=3&&rng()<(style==="home"?.46:.22);
    if(pitched&&near){
      const rise=Math.min(1.9,d*.19),angle=Math.atan2(rise,F);
      for(const s of [-1,1]){
        plate(bTile,pick(rng,[cap,wall]),0,H+rise*.49,s*F/2,w+.39,Math.hypot(F,rise)+.35,s*angle);
        const gable=new THREE.Shape([new THREE.Vector2(-F,0),new THREE.Vector2(0,rise),new THREE.Vector2(F,0)]);
        const [gx,gz]=at(s*(w/2-.09),0);
        pushGeoToBatch(bRoof,G.extrude(gable,{x:gx,y:H,z:gz,depth:.095,rotY:rot+Math.PI/2}),wall);
      }
      box(tar,0,H+rise-.07,0,w+.42,.18,.22);
    }else if(pitched)pushHipRoof(bRoof,x,H,z,w,1.72,d,rot,pick(rng,[tar,awning,soil]));
    else{
      box(roof,0,H,0,w+.18,.16,d+.18);
      if(near)for(const s of [-1,1]){
        box(wall,0,H+.12,s*(F-.084),w,.49,.17);
        box(wall,s*(w/2-.084),H+.12,0,.17,.49,d-.34);
      }
      const shed=rng();
      if((near&&shed<.38)||(!near&&!high&&shed<.21)){
        for(const a of [-.4,.4])for(const b of [-.32,.32])
          box(iron,a*w,H+.15,b*d,.078,1.99-b*d*.061,.078);
        plate(bRoof,awning,0,H+2.14,0,w*.89,d*.75,.061);
      }else if(shed<.86||high){
        const sw=Math.min(5.2,w*.43),sd=d*.4;
        box(wall,-w*.18,H+.13,-.17*d,sw,2.32,sd);
        box(cap,-w*.18,H+2.45,-.17*d,sw+.26,.135,sd+.28);
        if(near||shed<.58){
          box(iron,-w*.18,H+.16,.03*d,1.08,1.97,.092);
          const [cx,cz]=at(.267*w,.2*d);
          for(const [y,r,h] of [[.16,.69,1.51],[.29,.723,.07],[1.4,.723,.07]])
            pushGeoToBatch(bRoof,G.cylinder(r,r,h,{x:cx,y:H+y,z:cz,radialSegments:10}),y===.16?cap:shade);
        }
      }
    }
    buildings.push(p);
  }

  // Each line runs along the front thresholds. Vary bay widths and leave
  // wider breaks between groups of neighbours for alley access.
  const planting=[];
  function row(a,b,seed,depth,heights,kind,inside=false){
    const rng=makeRng(seed),u=direction(a,b),out=normal(u);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),rot=-Math.atan2(u[1],u[0]);
    const near=kind==="shop"||kind==="home";
    if(inside){
      const lo=-2.28,hi=depth+1.06;
      pavement(shift(a,out,lo),shift(b,out,lo),shift(b,out,hi),shift(a,out,hi),.037,cap);
    }
    let start=.42;
    for(let k=0;start<len-5.52;k++){
      const remaining=len-start-.35;
      const far=kind==="far";
      let w=near?6.73+rng()*5.25:far?10.5+rng()*18.8:11.12+rng()*11.86;
      if(remaining-w<(near?6.55:11.8))w=remaining;
      const gap=near?(k%4===2?3.95:.74):far?4.1+rng()*9.3:2.3+rng()*4.8;
      const d=depth*(.76+.24*rng()),setback=(near?1:far?10:3)*rng();
      const mid=shift(a,u,start+w/2),[x,z]=shift(mid,out,d/2+setback);
      const p=lot(x,z,w,d,rot+(far?(rng()-.5)*.32:0));
      const h=heights[k%heights.length];
      if(free(p,.55)){
        const style=kind==="shop"&&k%5===3?"home":kind;
        house(p,h,style,rng);
        if(gap>3||rng()<.15){
          const pt=shift(shift(mid,u,gap>3?w*.5+gap*.5:-.27*w),out,gap>3?1.2:-2.14);
          planting.push([...pt,6.05+rng()*4.26,2.15+rng()*1.64,seed*71+k]);
        }
      }
      start+=w+gap;
    }
  }

  // North: low houses between the teacher blocks and Beihe Road, below
  // the sight line of the upper corridors (0437, 0455 and frames 948–953).
  row([-100,-134.15],[-262,-80.8],1301,11.7,[2,3,4,3,2,3,3],"home",true);
  row([-66.2,-144.3],[-96,-135.49],1302,9.28,[3,2,2],"shop",true);
  row([-28,-155.15],[-65.6,-144.5],1303,7.68,[2,2,3,2],"home",true);
  row([12,-166.65],[-27.65,-155.3],1304,10.14,[3,4,2,3],"home",true);
  row([76.2,-196.24],[13.72,-167.56],1305,10.8,[4,2,3,3,2,4],"shop",true);

  // 677/678 and 948: strips of cultivated ground behind the art wing.
  for(let i=0;i<10;i++){
    const x=39+i*4.32,z=-163.2-i*1.95;
    const depth=4.65+i*.46;
    pushSolidBox(bApron,x,.012,z,4.1,.15,depth,.06,soil);
    for(let j=-2;j<=2;j++){
      const greens=[0x798957,0xa3ad67,0x667851,0x95885c,0x798250];
      pushSolidBox(bRoof,x+j*.74,.155,z,.56,.127+(i%3)*.049,depth-.43,.06,linearRGB(greens[(i+j+5)%5]));
    }
  }

  // Both sides of the eastern continuation. The shop backs stop outside
  // the bulletin board houses x=117 and the dormitory yard x=106.
  row([154,-11.4],[162.05,-53.8],1311,12.92,[4,3,2,4,3],"shop",true);
  row([133.17,78.8],[153.71,-10.95],1312,11.43,[3,4,4,2,3,5,3],"shop",true);
  row([128.7,96.4],[132.99,79.7],1313,9.57,[2,4],"home",true);
  row([113.46,182.05],[128.48,96.97],1314,12.14,[3,2,4,3,2,3,3],"shop",true);
  row([118.89,-52.1],[119.62,23.93],1315,11.78,[3,4,2,3,4,3],"home",true);
  row([119.89,24.5],[120,54.51],1316,7.52,[2,3,2],"home",true);
  // Continue the faded Dongxu centre stripe along the southern bend.
  for(const [a,b] of [[[172.04,-55],[163.49,-11.96]],[[163.49,-11.96],[139.01,95.96]],[[139.01,95.96],[122.99,186.39]]]){
    pushSolidBox(bRoad,(a[0]+b[0])/2,.053,(a[1]+b[1])/2,
      Math.hypot(a[0]-b[0],a[1]-b[1]),.009,.093,-Math.atan2(b[1]-a[1],b[0]-a[0]),trim);
  }
  // Secondary lane and infill east of the south dormitories.
  row([36,192.14],[104,195.69],1321,13.08,[3,4,2,3,3,4,3],"shop",true);
  row([38,150.92],[94.2,150.43],1322,13.63,[3,2,2,4,3],"home",true);
  row([90.55,119.3],[90.55,147.1],1323,13.31,[2,4,3],"home",true);
  pavement([36,147],[98,147],[98,181],[36,181],.016,cap);
  // Two short residential lanes behind the red wall. Leave a passage
  // between rows, and step the last plots back from the diagonal street.
  row([-59,109.8],[-106,109.8],1331,9.1,[3,2,4,3,2],"home",true);
  row([-103,132],[-55,132],1332,8.3,[2,3,3,4,2],"home",true);
  row([-55,138],[-77,138],1333,8.7,[2,3,2],"home",true);
  row([-55,152],[-63,152],1334,8.4,[3],"home",true);
  // The service buildings behind the west wall face the outside street.
  row([-244,145.6],[-213,145.6],1335,7.2,[2,1,2,3],"home",true);
  pavement([117.86,-52.34],[153,-52.34],[129,78],[117.86,78],.015,cap);

  // The two visible plain walls inherited from the previous blocks face
  // these new lanes. Keep the original building bodies and west windows.
  const backs=[
    [116.5,-59,-36,4],[115.8,-35.5,-12,4],[117,-11.5,14,4],
    [116,14.8,38,3],[117.2,38.8,62,4],[116.2,62.8,82.6,4],
  ];
  for(const [x,a,b,n] of backs){
    for(let y=.83;y<n*3;y+=3.05)for(let z=a+2;z<b-1;z+=3.84){
      pushSolidBox(bRoof,x,y,z,.15,1.43,1.78,0,glass);
      pushSolidBox(bRoof,x+.1,y-.1,z,.28,.105,2,0,cap);
      pushSolidBox(bRoof,x+.1,y,z,.062,1.45,.057,0,trim);
    }
    pushSolidBox(bRoof,x+.08,.03,b-.56,.105,n*2.96,.105,0,cap);
  }
  for(const face of [-1,1]){
    const z=136.5+face*6;
    for(let j=0;j<6;j++)for(let k=0;k<11;k++){
      const x=41.54+4*k,y=1.11+2.91*j;
      pushSolidBox(bRoof,x,y,z,2.32,1.43,.12,0,glass);
      pushSolidBox(bRoof,x,y,z+.067*face,.06,1.44,.058,0,trim);
      pushSolidBox(bRoof,x,y-.11,z+.11*face,2.52,.11,.31,0,cap);
    }
    pushSolidBox(bRoof,61.5,18,z,44,.46,.21,0,cap);
  }

  // Outside: a close shopfront, a residential back lane, then separated
  // groups of taller buildings. Keep the surveyed eastern block unobstructed.
  for(const [band,off,depth] of [[0,4.48,12.43],[1,28.8,15.72],[2,59.48,18.65],[3,89,16.34]]){
    for(let i=0;i<EDGE.length;i++){
      const north=i<=5,east=i>=6&&i<=12,west=i>=20;
      if((i===6||i===7)&&band<3)continue;
      const seed=13600+band*100+i;
      const a=offset(i,off),b=offset(next(i),off);
      if(band===0){
        const heights=north?[4,3,3,5,2,4,3]:east?[3,4,3,5,3,2]:west?[2,3,2,4,3]:[3,4,5,2,3,3,2];
        row(a,b,seed,depth,heights,west&&i===21?"home":"shop");
      }else if(band===1){
        row(a,b,seed,depth,west?[4,2,3,4,3]:[5,4,6,3,4,5],i%3===0?"arcade":"res");
      }else{
        const levels=west?[3,4,2,5,3]:north?[3,4,2,3,5]:east?[6,7,5,5,4]:[4,3,4,6,5];
        const skyline=band===3&&[2,6,8,10,13,14,17,21].includes(i);
        row(a,b,seed,depth,skyline?[11,12,9,6,5,5,8]:levels,"far");
      }
    }
  }
  // Plant the breaks in the shop fronts and interleave small groves between
  // rear courts. Leave both side lanes and the east gate approach clear.
  for(let i=0;i<EDGE.length;i++){
    const rng=makeRng(13950+i);
    const a=EDGE[i],b=EDGE[next(i)],u=direction(a,b);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    for(let t=5;t<len;t+=8+rng()*13){
      const foot=shift(a,u,t);
      if(i!==6&&i!==7){
        planting.push([...shift(foot,normals[i],2.03),7.3+rng()*3.87,2.48,13950+i+t]);
      }
      for(const dist of [45.4,83.5,116.6]){
        if(rng()<.41)continue;
        const p=shift(foot,normals[i],dist+2.6*rng());
        for(let j=0;j<3;j++){
          planting.push([...shift(p,u,j*6.15),8.13+rng()*5.68,3.29+rng()*1.71,14950+dist+i+t+j]);
        }
      }
    }
  }
  // Courtyard trees get their own crowns only where there is clearance.
  for(const args of planting)tree(...args);
  for(const args of [[125,-17,7.62,2.71,1340],[138,-31,9.1,3.04,1341],
    [65,171,8.47,3.06,1342],[91,172,9.07,3.45,1343],[-103,-117.64,9.34,3.78,1344],
    [80,-181,8.76,2.59,1345],[34,-162.1,7.82,2.42,1346]])tree(...args);

  for(const [name,b,m] of [
    ["apron",bApron,matApron],["lanes",bRoad,matRoad],["walk",bSlab,slab],
    ["res",bRes,matRes],["shop",bShop,matShop],["tower",bTower,matTower],
    ["facades",bRoof,matRoof],["shutters",bShutter,shutter],["tile",bTile,clay],
    ["leaves",bLeaf,matLeaf],["trunks",bBark,matBark],
  ])if(b.idx.length)addPart(ctx,regionNode,"bg-county-"+name,finalizeBatch(b),m);
  console.log(`[surrounding-backdrop] ${buildings.length} houses, ${trees.length} trees`);
}
