// Run on the decoded candidate, including all previously integrated site layers.
// node qa/check-training.mjs out/training.glb
import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.decoder": MeshoptDecoder});
const doc = await io.read(process.argv[2] || "out/training.glb");

// Test the topmost surface below head height, including any stale grass or pavement.
const probes = [];
function sample(x,z,y,group) {
  probes.push({x,z,y,group,top:-Infinity});
}
for (const x of [107.1,108,110,112,114,116,118,120,121.48]) {
  for (const z of [-151.84,-150.7,-149.67,-148.5,-147.4]) {
    sample(x,z,0.08-(x-106.95)*2.48/14.95,"garage");
  }
}
for (const x of [109.61,110,112,114,116,116.71]) {
  for (const z of [-95.48,-94.9,-94.31]) {
    sample(x,z,0.07+(x-109.5)*1.05/7.3,"porch ramp");
  }
}
for (const x of [110.1,112.81,118.2,123.58,134.33]) sample(x,-155.3,0.212,"empty parking bay");
for (const z of [-144,-135,-113]) sample(139,z,0.1355,"east lane");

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
      if(Math.max(x,a,d)<107 || Math.min(x,a,d)>140 || Math.min(z,c,f)>-94 ||
         Math.max(z,c,f)<-156 || Math.min(y,b,e)>2.1) continue;
      const det=(a-x)*(f-z)-(d-x)*(c-z);
      if(Math.abs(det)<1e-7) continue;
      for(const probe of probes){
        const u=((probe.x-x)*(f-z)-(probe.z-z)*(d-x))/det;
        const v=((a-x)*(probe.z-z)-(c-z)*(probe.x-x))/det;
        if (u<0 || v<0 || u+v>1) continue;
        const hit=y+u*(b-y)+v*(e-y);
        if (hit>probe.top && hit<2.1) {
          probe.top=hit;
          probe.node=node.getName();
        }
      }
    }
  }
});
const errors=probes.filter(q=>Math.abs(q.y-q.top)>0.015);
assert.deepEqual(errors,[],"Unexpected obstruction or missing pavement");
console.log("Verified",probes.length,"surface heights across garage, porch ramp, parking and lane.");
