// Run on the decoded candidate, including all previously integrated site layers.
// node qa/check-lake.mjs out/lake.glb
import {CatmullRomCurve3, Vector3} from "three";
import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.decoder": MeshoptDecoder});
const doc = await io.read(process.argv[2] || "out/lake.glb");

// Test the topmost surface below head height, including any stale grass or pavement.
const probes = [];
function sample(x,z,y,group) {
  probes.push({x,z,y,group,top:-Infinity});
}
// Check along and across each span. Keep probes inside the railing posts.
for (const [name,x0,z0,x1,z1,y0,y1] of [
  ["east",-135,30.2,-139.2,30.6,-0.93,-0.91],
  ["south",-140,34.4,-136.4,41.2,-0.91,-0.91],
  ["west",-149.8,31.3,-155.6,30.2,-0.91,-0.91],
  ["library",-177.2,2,-179.3,-6.2,-0.91,0.19],
]){
  const dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz);
  for(let i=0;i<=16;i++){
    const t=i/16,u=(0.75+t*len)/(len+1.5);
    for(const d of [-0.76,0,0.76])sample(x0+dx*t+d*dz/len,z0+dz*t-d*dx/len,
      y0+(y1-y0)*u+0.20*Math.sin(Math.PI*u)+0.015,name);
  }
}
for(const [name,ctrl,count] of [
  ["willow",[[-136.4,40.8],[-136.2,47.2],[-140.8,56.5],[-144.2,65.5],[-145.2,73.2]],36],
  ["library path",[[-155.3,30.3],[-162.2,27.4],[-169.4,19.8],[-174.8,10.6],[-177.3,1.7]],42],
]){
  const curve=new CatmullRomCurve3(ctrl.map(([x,z])=>new Vector3(x,0,z)));
  for(let i=2;i<count-1;i++){
    const {x,z}=curve.getPoint(i/count);
    const tangent=curve.getTangent(i/count);
    for(const d of [-0.56,0,0.56]){
      const sz=z-d*tangent.x;
      const t=Math.max(0,(sz-48)/25);
      sample(x+d*tangent.z,sz,name==="willow"?-0.888+0.99*t*t*(3-2*t):-0.84,name);
    }
  }
}
for(const side of [-1,1])for(let i=-3;i<=4;i++){
  const dx=side*3.33;
  sample(-168.4+dx*Math.cos(0.28)+i*Math.sin(0.28),96-dx*Math.sin(0.28)+i*Math.cos(0.28),0.27,"arcade");
}
for(const x of [-26.15,-25.6,-25.05])sample(x,91.18,0.183,"well entrance");
sample(-25.6,89.72,0.43,"grate");
sample(-25.555,89.765,0.19,"grate opening");

const lakeCount=probes.length;
if(process.argv.includes("--library")){
  const rotate=(cx,cz,a)=>(x,z,y,group)=>sample(
    cx+x*Math.cos(a)+z*Math.sin(a),cz-x*Math.sin(a)+z*Math.cos(a),y,group);
  const hall=rotate(-181.95,-27.83,0.057);
  for(const x of [-0.37,0,0.37]){
    for(let i=0;i<7;i++)hall(x-1.013,2.41-i*0.293,0.36+0.182*(i+1),"stair "+(i+1));
    for(let i=0;i<11;i++)hall(1+x,3.9-i*0.54,0.36,"passage");
    for(let i=0;i<9;i++)hall(x,5+i*0.38,0.36,"portico");
    hall(x,-4.19,0.36,"north recess");
    hall(x,-4.99,0.271,"threshold");
    for(let i=0;i<12;i++)hall(x,-5.6-i*0.78,0.164,"plaza");
  }
  for(const x of [-171,-168,-153,-140])for(const z of [-34,-30,-24,-19])
    sample(x,z,-1.85,"open water");
  for(const [x,z] of [[-180,-9.7],[-180.47,-13.31],[-180.83,-15.1],[-181.3,-17.7]])
    for(const d of [-0.21,0,0.21])sample(x+d,z,0.162,"garden trail");
  for(let i=0;i<16;i++)sample(-170+2.58*i,-42.1-0.35*i,0.136,"north walk");
  for(let i=0;i<10;i++)sample(-243.7+0.16*i,-11-2.1*i,0.103,"west lane");
  const court=rotate(-255.19,-24.29,0.302);
  for(const x of [-2,-1,1,2])for(const z of [-5.4,-4,-2.3,-1,1,2.3,4,5.4])court(x,z,0.14,"court");
}
const shoreStart=probes.length;
if(process.argv.includes("--shore")){
  const road=[[-126.3,-45.5],[-126.8,-42.5],[-129.8,-25.7],[-129.8,-12.1],[-123.5,4.3],[-120.5,16.5],[-119.2,23.6],[-116.6,31.6],[-110.6,45.7],[-105.4,57.7],[-102.1,74],[-100.4,85.12],[-100.4,91.5]];
  const curve=new CatmullRomCurve3(road.map(([x,z])=>new Vector3(x,0,z)));
  for(let i=1;i<144;i++){
    const {x,z}=curve.getPoint(i/144),t=curve.getTangent(i/144);
    for(const d of [-1.35,0,1.35])sample(x+d*t.z,z-d*t.x,-1.22,"shore");
  }
  for(let i=0;i<=18;i++){
    const t=i/18;
    for(const x of [-127.7,-126.3,-124.9])sample(x,-45.5-9*t,-1.22+1.305*t*t*(3-2*t),"north");
  }
  for(let i=0;i<=30;i++)for(const x of [-102,-100.4,-98.6]){
    const curb=i===30&&x===-98.6;
    sample(x,91.5+i/4,curb?0.17:-1.22+1.30*i/30,curb?"south curb":"south");
  }
  const stairRoutes=[[-117.487,22.946,0.9737,-0.228],[-103.335,58.955,0.9645,-0.2642]];
  for(const [x,z,dx,dz] of stairRoutes){
    const step=(d,u,y,id)=>sample(x+dx*d-dz*u,z+dz*d+dx*u,y,id);
    for(const u of [-1.52,0,1.52]){
      for(let i=1;i<=6;i++)step((i+0.5)*0.37,u,-1.22+i*0.22,"tread "+i);
      step(2.83,u,0.10,"landing");
      step(0.15,u,-1.22,"toe");
    }
    for(const u of [-0.62,0.62])for(let i=1;i<20;i++)step(2.59*i/20,u,-1.22+1.32*i/20,"ramp");
  }
  for(let i=0;i<=35;i++){
    const x=-119.6-i*0.41,z=23.7+i*0.17,t=Math.max(0,Math.min(1,(-x-122)/12.2));
    sample(x,z,-1.213+0.293*t*t*(3-2*t),"neck");
  }
}
const lowX=Math.min(...probes.map(p=>p.x)),highX=Math.max(...probes.map(p=>p.x));
const lowZ=Math.min(...probes.map(p=>p.z)),highZ=Math.max(...probes.map(p=>p.z));
const highY=Math.max(...probes.map(p=>p.y))+1.78;
for (const root of doc.getRoot().listScenes()[0].listChildren()) root.traverse(node=>{
  const m=node.getWorldMatrix();
  for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const pos=p.getAttribute("POSITION");
    const idx=p.getIndices()?.getArray() ?? Array.from({length:pos.getCount()},(_,i)=>i);
    const xyz=Array.from({length:pos.getCount()},(_,i)=>{
      const [a,b,c]=pos.getElement(i,[]);
      return [m[0]*a+m[4]*b+m[8]*c+m[12],m[1]*a+m[5]*b+m[9]*c+m[13],m[2]*a+m[6]*b+m[10]*c+m[14]];
    });
    for(let j=0;j+2<idx.length;j+=3){
      const [x,y,z]=xyz[idx[j]], [a,b,c]=xyz[idx[j+1]], [d,e,f]=xyz[idx[j+2]];
      if(Math.max(x,a,d)<lowX || Math.min(x,a,d)>highX || Math.min(z,c,f)>highZ ||
         Math.max(z,c,f)<lowZ || Math.min(y,b,e)>highY) continue;
      const minX=Math.min(x,a,d),maxX=Math.max(x,a,d),minZ=Math.min(z,c,f),maxZ=Math.max(z,c,f);
      const det=(a-x)*(f-z)-(d-x)*(c-z);
      if(Math.abs(det)<1e-7) continue;
      for(const probe of probes){
        if(probe.x<minX || probe.x>maxX || probe.z<minZ || probe.z>maxZ) continue;
        const u=((probe.x-x)*(f-z)-(probe.z-z)*(d-x))/det;
        const v=((a-x)*(probe.z-z)-(c-z)*(probe.x-x))/det;
        if (u<0 || v<0 || u+v>1) continue;
        const hit=y+u*(b-y)+v*(e-y);
        if (hit>probe.top && hit<probe.y+1.78) {
          probe.top=hit;
          probe.node=node.getName();
        }
      }
    }
  }
});
const errors=probes.filter(q=>Math.abs(q.y-q.top)>0.015);
assert.deepEqual(errors,[],"Unexpected obstruction or missing pavement");
console.log("Verified",lakeCount,"surface heights across four bridges, both causeways, side arcades and the well.");
if(shoreStart>lakeCount)console.log("Verified",shoreStart-lakeCount,"additional library, shoreline and court heights.");
if(probes.length>shoreStart)console.log("Verified",probes.length-shoreStart,"shore, junction, stair and ramp heights.");
