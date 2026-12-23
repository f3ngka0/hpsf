// EaUw4、EY0w4、DJI_0965：南侧十四开间，中央两跨共用一个门洞。
// CMU8u、Cck8u、Cd08u：钢屋架、场地、北墙标志和端部球架。
import * as THREE from "three";
import { G, place, addPart, material } from "../lib/glb.mjs";
import { mergeGeos } from "../lib/flora.mjs";

const cx = 4.7, cz = -13.5, width = 44.2, bay = width / 14;
const south = -1.6, north = -25.4;
const floor = 0.16;

function parts(ctx, parent, M, prefix) {
  const buckets = new Map();
  const put = (key, geometry) => {
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(geometry);
  };
  const box = (key, x, y, z, w, h, d) => put(key, G.box(w, h, d, {x,y,z}));
  const bar = (key, a, b, r=0.035) => put(key, G.tube([a,b], r, {tubularSegments:1, radialSegments:6}));
  const flush = () => {
    for (const [key, list] of buckets) addPart(ctx, parent, prefix + "-" + key, mergeGeos(list), M[key]);
  };
  return { put, box, bar, flush };
}

export function buildHall(ctx, parent, M) {
  const {put, box, bar, flush} = parts(ctx,parent,M,"hall");
  const opening = 2.14;
  // 分段砌墙，窗格前后都能看见内外景。北侧小房与舞台后方不重复铺设低窗。
  for (const sign of [-1,1]) {
    const southFace = sign === 1;
    const z = (southFace ? south : north) - sign * 0.17;
    for (let i=0; i<14; i++) {
      const x = cx + (i-6.5)*bay;
      const entry = southFace && (i===6 || i===7);
      const patch = (lo,hi,w=bay,dx=0,key="gymWall") =>
        box(key,x+dx,(lo+hi)/2,z,w,hi-lo,0.34);
      function window(lo,hi,vent=false) {
        const w = vent ? 2.54 : opening;
        const h = hi-lo;
        for(const side of [-1,1]) patch(lo,hi,(bay-w)/2,side*(bay+w)/4);
        put("window",place(new THREE.PlaneGeometry(w,h),{x,y:(lo+hi)/2,z}));
        if (vent) {
          for (const dx of [-0.24,0,0.24])
            put("lightGrey",G.box(0.052,h,0.38,{x:x+dx,y:(lo+hi)/2,z,rotY:0.31}));
        } else {
          for (const dx of [-0.52,0,0.52]) box("alloy",x+dx,(lo+hi)/2,z,0.042,h,0.11);
          for (const f of [0.19,0.39,0.6,0.66,0.83]) box("alloy",x,lo+f*h,z,w,0.042,0.09);
          box("lightGrey",x,lo-0.045,z+sign*0.13,w+0.12,0.09,0.25);
        }
      }
      if (!entry) {
        patch(0,0.94,bay,0,"gymPlinth");
        if (southFace || i===0 || i===13) window(0.94,3.72);
        else patch(0.94,3.72);
      }
      patch(3.72,4.68);
      window(4.68,7.44);
      patch(7.44,9.13);
      window(9.13,10.07,true);
      patch(10.07,10.35);
    }
    for (let i=0; i<=14; i++) {
      const x = cx + (i-7)*bay;
      const bottom = southFace && i===7 ? 4.0 : 0.88;
      box("gymWall",x,(bottom+10.35)/2,z+sign*0.28,0.33,10.35-bottom,0.35);
      if (bottom<1) box("gymPlinth",x,0.44,z+sign*0.27,0.38,0.88,0.39);
      if (i%2===1) box("gymWall",x,8.78,z-sign*0.26,0.48,0.5,0.39);
    }
  }
  // 七个端窗与外侧水泥百叶对位。
  for(const side of [-1,1]) {
    const x = cx+side*(width/2-0.19);
    box("gymPlinth",x,0.44,cz,0.38,0.88,23.12);
    box("gymWall",x,2.49,cz,0.38,3.22,23.12);
    box("gymWall",x,8.775,cz,0.38,3.15,23.12);
    for(const d of [-1,1]) box("gymWall",x,5.65,cz+d*9.23,0.38,3.1,4.66);
    for(let i=-3;i<=3;i++){
      const z = cz+i*13.8/7;
      put("window",place(new THREE.PlaneGeometry(13.8/7,3.1),{x,z,y:5.65,rotY:Math.PI/2}));
      for(const dz of [-0.92,0.92]) box("alloy",x,5.65,z+dz,0.15,3.1,0.13);
      for(const dy of [-0.95,-0.25,0.43,1.07]) box("alloy",x,5.65+dy,z,0.12,0.05,1.8);
    }
  }

  // 正门上沿透光带、门扇折缝、门闩、绿色门槛和短雨篷。
  const doorW=4.56;
  for(const s of [-1,1]) {
    box("gymWall",cx+s*(2*bay+doorW)/4,1.86,south-0.17,(2*bay-doorW)/2,3.72,0.34);
    box("alloy",cx+s*doorW/2,1.86,south-0.16,0.08,3.72,0.24);
  }
  for (let i=0;i<6;i++) {
    const x=cx+(i-2.5)*doorW/6;
    box("whiteClean",x,1.18,south-0.16,doorW/6,2.36,0.098);
    box("doorGrey",x,3.32,south-0.16,doorW/6,0.80,0.098);
    box("window",x,2.64,south-0.16,doorW/6,0.56,0.025);
    if (i>0) box("alloy",x-doorW/12,1.86,south-0.16,0.033,3.72,0.13);
  }
  box("iron",cx,1.36,south-0.08,0.7,0.052,0.09);
  box("iron",cx+0.05,1.26,south-0.04,0.11,0.15,0.05);
  box("lightGrey",cx,3.89,south+0.82,6.7,0.36,1.98);
  box("gymRoof",cx,4.08,south+0.83,6.76,0.06,2.02);
  box("courtGreen",cx,0.13,south+0.34,4.7,0.06,0.93);
  for (let i=0;i<3;i++) {
    const panel=new THREE.PlaneGeometry(1.12,1.10);
    const uv=panel.attributes.uv;
    for(let j=0;j<uv.count;j++) uv.setXY(j,(i+0.35+uv.getX(j)*0.3)/3,1-uv.getY(j));
    put("gymSignTyk",place(panel,{x:cx+(i-1.5)*bay,y:8.29,z:south+0.02}));
  }
  for (const y of [4.21,4.39]) {
    for(let i=0;i<7;i++) {
      const x=cx+(i*2-7)*bay;
      put("iron",G.tube([[x,y,-1.22],[x+bay,y-0.1,-1.20],[x+2*bay,y,-1.22]],0.012,{tubularSegments:6,radialSegments:4}));
    }
  }

  // 桁架下弦与腹杆，沿屋面两坡设檩条和交叉拉结。
  const roofY = z => 11.58 - Math.abs(z-cz)*1.35/11.9;
  for (let i=-3;i<=3;i++) {
    const x=cx+i*bay*2;
    bar("iron",[x,8.92,north+0.36],[x,8.92,south-0.36],0.068);
    for (let j=-6;j<6;j++) {
      const z=cz+j*1.9;
      bar("iron",[x,roofY(z),z],[x,roofY(z+1.9),z+1.9],0.071);
      bar("iron",[x,j%2 ? 8.92:roofY(z),z],[x,j%2 ? roofY(z+1.9):8.92,z+1.9],0.047);
      if(j%2===0) bar("iron",[x,8.92,z],[x,roofY(z),z]);
    }
    for(const dz of [-6,0,6]) {
      box("iron",x,8.82,cz+dz,0.48,0.18,0.34);
      box("lampHead",x,8.71,cz+dz,0.38,0.05,0.26);
    }
    if(i<3) for(const d of [-1,1]){
      bar("iron",[x,8.92,cz+d*11.4],[x+2*bay,8.92,cz+d*6.3],0.025);
      bar("iron",[x,8.92,cz+d*6.3],[x+2*bay,8.92,cz+d*11.4],0.025);
    }
  }
  for(let j=-6;j<=6;j++) {
    const z=cz+j*1.9;
    box("midGrey",cx,roofY(z)-0.015,z,width-0.7,0.11,0.095);
  }

  // 两端山墙低位灰色墙裙及靠墙收放的绿色台面。
  for (const d of [-1,1]){
    box("lightGrey",cx+21.69*d,1.25,cz,0.08,2.18,23.06);
    for(const off of [-6.9,6.9]) box("table",cx+21.59*d,0.8,cz+off,0.1,1.28,3.9);
  }
  for(const z of [-19.15,-8.26]) chair(25.7,z,0.16,box);
  for(const z of [-21.25,-5.15]) chair(24.9,z,0.16,box);
  // 场地东西向，两侧篮板挂墙，东侧端线外摆乒乓球台。
  box("courtRed",cx,0.08,cz,width-0.76,0.16,23.12);
  box("courtGreen",cx,floor,cz,41.5,0.024,19.3);
  const circle = (x,z,r) => {
    put("courtRed",G.cylinder(r,r,0.016,{x,y:0.169,z,radialSegments:48}));
    put("lineWhite",G.torus(r,0.022,{x,y:0.19,z,rotX:Math.PI/2,radialSegments:5,tubularSegments:48}));
  };
  for (const d of [-1,1]) {
    box("lineWhite",cx,0.183,cz+d*7.5,28,0.012,0.055);
    box("lineWhite",cx+d*14,0.183,cz,0.055,0.012,15);
    box("courtRed",cx+d*11.1,0.177,cz,5.76,0.017,4.9);
    for(const side of [-1,1]) box("lineWhite",cx+d*11.1,0.19,cz+side*2.45,5.8,0.012,0.05);
    circle(cx+d*8.2,cz,1.8);
    box("lineWhite",cx+d*8.2,0.203,cz,0.05,0.012,4.9);
    const points=Array.from({length:49},(_,i)=>{
      const a=(i/48-0.5)*Math.PI;
      return [cx+d*(12.5-6.75*Math.cos(a)),0.186,cz+6.75*Math.sin(a)];
    });
    put("lineWhite",G.tube(points,0.024,{tubularSegments:48,radialSegments:5}));
    const x=cx+d*12.8;
    box("hoopBlue",x+d*1.95,2.01,cz,0.17,3.68,0.17);
    box("hoopBlue",x+d*1.0,3.84,cz,2,0.14,0.15);
    bar("hoopBlue",[x+d*1.95,2.85,cz],[x+d,3.84,cz],0.06);
    basket(x,cz,-d,0);
    for (const offset of [-9.4,9.4,...(d===1?[0]:[])]) {
      const bz=cz+d*10.8, bx=cx+offset;
      for(const dx of [-0.55,0.55]) bar("iron",[bx+dx,3.3,bz+d*0.8],[bx,3.75,bz]);
      basket(bx,bz,0,-d);
    }
  }
  circle(cx,cz,1.8);
  box("lineWhite",cx,0.201,cz,0.054,0.01,15);
  function basket(x,z,dx,dz) {
    box("backboardGlass",x,3.65,z,dx?0.04:1.8,1.05,dx?1.8:0.04);
    for (const side of [-1,1]){
      box("table",x+side*dz*0.89,3.65,z+side*dx*0.89,0.045,1.05,0.045);
      box("table",x,3.65+side*0.51,z,dx?0.045:1.8,0.045,dx?1.8:0.045);
    }
    box("hoopOrange",x+dx*0.08,3.22,z+dz*0.08,dx?0.2:0.10,0.04,dx?0.10:0.2);
    put("hoopOrange",G.torus(0.23,0.021,{x:x+dx*0.35,y:3.22,z:z+dz*0.35,rotX:Math.PI/2,radialSegments:5,tubularSegments:20}));
  }
  for (const z of [cz-5.8,cz-2.8,cz+5.55]) {
    box("table",23,0.91,z,2.74,0.065,1.53);
    box("alloy",23,1.01,z,0.018,0.16,1.63);
    for (const dx of [-1,1]) for(const dz of [-0.61,0.61]) box("iron",23+dx,0.52,z+dz,0.052,0.72,0.052);
  }
  for (const dx of [-9.4,9.4]) {
    box("doorGrey",cx+dx,1.36,north+0.37,1.44,2.4,0.08);
    box("alloy",cx+dx,2.12,north+0.43,1.37,0.37,0.033);
  }
  for(const x of [-15,-14.1,-13.2,0.2,1.1,18.6,19.5,20.4]) chair(x,-24.48,0.16,box);

  // 直接映射实拍北墙校徽与南墙题字，四角坐标基于 810×540 预览。
  function mural(key,x,y,z,w,h,corners,rotY) {
    const g=new THREE.PlaneGeometry(w,h);
    corners.forEach(([u,v],i)=>g.attributes.uv.setXY(i,u/810,v/540));
    put(key,place(g,{x,y,z,rotY}));
  }
  mural("crest",cx,3.97,-25.02,8.65,1.83,[[105,267],[436,262],[105,340],[436,335]],0);
  mural("motto",cx-5.42,4.15,-2.01,5.04,1.22,[[207,270],[395,286],[204,317],[393,330]],Math.PI);
  mural("slogan",cx+5.42,4.15,-2.01,4.83,1.02,[[429,298],[531,298],[429,320],[531,320]],Math.PI);
  mural("crest",cx+11.4,4.12,-25.02,3.47,0.86,[[626,275],[740,272],[626,300],[740,297]],0);
  flush();
}

function chair(x,z,base,box) {
  box("timber",x,base+0.44,z,0.42,0.06,0.41);
  for(const dx of [-0.18,0.18]) for(const dz of [-0.17,0.17]) {
    const h = dz<0 ? 0.92:0.42;
    box("timber",x+dx,base+h/2,z+dz,0.035,h,0.035);
  }
  box("timber",x,base+0.86,z-0.17,0.38,0.11,0.035);
}

// CME8u / 未标记 256。房间隔断的深度以现状外轮廓为限。
export function buildAnnexOffice(ctx,parent,M) {
  const {box,put,bar,flush}=parts(ctx,parent,M,"association");
  box("lightGrey",-10.75,0.08,-27.7,10.9,0.16,4.6);
  for (const [x,z,w,d] of [[-10.75,-29.88,10.90,0.24],[-16.08,-27.58,0.24,4.36],[-5.42,-27.58,0.24,4.36]]) {
    box("gymWall",x,1.84,z,w,3.42,d);
    box("gymPlinth",x,0.3,z,w+0.04,0.6,d+0.04);
  }
  box("table",-12.2,1.38,-25.48,1.04,2.44,0.10);
  box("timber",-12.2,2.81,-25.48,1.04,0.42,0.10);
  box("iron",-10.12,2.08,-25.49,0.98,1.59,0.08);
  for(let i=-2;i<=2;i++) box("alloy",-10.12+0.17*i,2.08,-25.55,0.024,1.59,0.04);
  box("lightGrey",-8.13,1.86,-26.28,0.12,3.4,1.76);
  box("lightGrey",-8.13,1.86,-29.08,0.12,3.4,1.36);
  box("table",-15.9,1.82,-27.35,0.04,2.25,1.59);
  for(const [x,z] of [[-15.12,-27.22],[-9.51,-26.0],[-9.10,-28.9],[-10.49,-29.0]]){
    box("timber",x,0.95,z,1.28,0.09,0.68);
    for(const dx of [-0.56,0.56]) for(const dz of [-0.26,0.26]) box("timber",x+dx,0.54,z+dz,0.06,0.77,0.06);
    chair(x,z+(z<-28 ? 0.68:-0.67),0.16,box);
  }
  chair(-12.66,-27.55,0.16,box);
  bar("midGrey",[-11.6,3.65,-27.5],[-11.6,3.04,-27.5]);
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3;
    put("midGrey",G.box(0.61,0.038,0.12,{x:-11.6+Math.cos(a)*0.30,y:3.04,z:-27.5-Math.sin(a)*0.30,rotY:a}));
  }
  flush();
}

// EaE9P 与 EZ09P 仰视图：吊杆、灯轨、垂线及边墙的黑色托架。
export function buildStageRig(ctx,parent,M,topY,deckY) {
  const {box,bar,put,flush}=parts(ctx,parent,M,"stage-rig");
  for(const z of [-35.45,-32.8,-30.2,-27.6]){
    const y=topY-0.66;
    bar("iron",[-3.55,y,z],[12.95,y,z],0.028);
    for(let i=0;i<7;i++) {
      const x=-3.1+i*2.6;
      if (i%2===0) bar("iron",[x,y,z],[x,topY,z],0.016);
      if(i%2===1){
        put("iron",G.box(0.38,0.13,0.25,{x,y:y-0.09,z,rotX:0.46}));
        put("lampHead",G.box(0.31,0.02,0.20,{x,y:y-0.15,z:z-0.033,rotX:0.46}));
      } else box("iron",x,y-0.095,z,0.06,0.20,0.08);
    }
  }
  for(const x of [-3.1,12.5]) {
    for(const z of [-35.45,-32.8,-30.2]) {
      put("iron",G.tube([[x,topY-0.66,z],[x,topY-0.94,z+1.3],[x,topY-0.66,z+2.6]],0.013,{tubularSegments:7,radialSegments:5}));
    }
  }
  for(const x of [-4.79,14.19]) for(const z of [-33,-30.8,-28.6]){
    box("iron",x,deckY+4.46,z,0.11,0.095,1.62);
    for(const d of [-0.78,0.78]) box("iron",x,deckY+4.57,z+d,0.11,0.19,0.06);
  }
  for(const x of [-4.75,14.14]) {
    box("iron",x,deckY+2.45,-26.88,0.22,0.34,0.42);
    bar("iron",[x,deckY+2.45,-26.88],[x,topY,-26.88],0.018);
  }
  // 舞台正面窗楣分缝、台缘和两侧落水管。
  for(let i=-3;i<=3;i++) box("midGrey",4.7+i*2.76,topY+1.80,-37.27,0.029,3.59,0.034);
  for(const y of [topY+0.27,topY+3.20]) box("midGrey",4.7,y,-37.28,20,0.038,0.04);
  for (const side of [-1,1]) {
    const x=4.7+side*8.77;
    for (const y of [2.02,2.29,4.81,5.09,7.57]) box("midGrey",x,y,-37.21,2.43,0.029,0.04);
    bar("poleWhite",[4.7+side*9.93,0.14,-37.36],[4.7+side*9.93,topY+3.34,-37.36],0.056);
  }
  box("gymPlinth",4.7,deckY-0.022,-37.46,15.16,0.05,0.12);
  // BSVB1、EZUw4 东小屋东端的钢架和窄梯。
  for (const z of [-29.25,-26.15]) for(const x of [23.84,25.56]){
    bar("alloy",[x,0.1,z],[x,3.64,z]);
  }
  for (const x of [23.84,25.56]) bar("alloy",[x,3.62,-29.25],[x,3.62,-26.15]);
  for (const z of [-29.25,-26.15]) bar("alloy",[23.84,3.62,z],[25.56,3.62,z]);
  for(const x of [24.64,25.23]) bar("alloy",[x,0.14,-31.06],[x,2.02,-27.15]);
  box("timber",24.94,2,-26.6,0.75,0.08,1.24);
  for(const x of [24.64,25.23]) bar("alloy",[x,0.12,-26.11],[x,2,-26.11]);
  for(let i=0;i<=7;i++) box("timber",24.94,0.15+i*0.265,-31.06+i*0.55,0.64,0.067,0.26);
  box("alloy",4.7,deckY+0.14,-26.0,19.1,0.22,0.13);
  for (const z of [-31.8,-29.2]) {
    for(let i=-3;i<=3;i++) box("alloy",14.21,deckY+1.85,z+i*0.19,0.045,1.30,0.028);
    for(let i=-2;i<=2;i++) box("alloy",14.19,deckY+1.85+i*0.24,z,0.036,0.035,1.3);
  }
  flush();
}
