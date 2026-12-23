// Run after assembling the candidate or after later work on the adjoining dormitory.
import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.decoder":MeshoptDecoder});
const doc = await io.read(process.argv[2] ?? "out/sports.glb");
const bounds = new Map();
let foliage = 0;
doc.getRoot().listScenes()[0].traverse(node => {
  const name = node.getName();
  const m = node.getWorldMatrix();
  for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const plants = /leaf|canopy|frond|tree|palm/i.test(name + " " + p.getMaterial()?.getName());
    if (!plants && !/^(pit-sand|shotput-pad|soccer-frames|stage-floor|hall-|grass-sector)/.test(name)) continue;
    const pos = p.getAttribute("POSITION");
    const used = p.getIndices() ? new Set(p.getIndices().getArray()) : null;
    const b = bounds.get(name) ?? [Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity];
    for (let i=0;i<pos.getCount();i++) {
      // Site clipping retains unused vertices in shared attributes.
      if (used && !used.has(i)) continue;
      const [u,v,w] = pos.getElement(i,[]);
      const x=m[0]*u+m[4]*v+m[8]*w+m[12];
      const y=m[1]*u+m[5]*v+m[9]*w+m[13];
      const z=m[2]*u+m[6]*v+m[10]*w+m[14];
      if (plants && x>-17.02 && x<26.42 && z>-25.06 && z<-1.94 && y>0.18 && y<10.35) foliage++;
      b[0]=Math.min(b[0],x); b[1]=Math.max(b[1],x);
      b[2]=Math.min(b[2],y); b[3]=Math.max(b[3],y);
      b[4]=Math.min(b[4],z); b[5]=Math.max(b[5],z);
    }
    bounds.set(name,b);
  }
});
assert.equal(foliage,0,"Plant vertices inside the gym");
function near(value,expected) {
  assert.ok(Math.abs(value-expected)<0.015, `${value} differs from ${expected} m`);
}
for (const side of [-1,1]) {
  const pit = bounds.get("pit-sand-"+side);
  near(pit[1]-pit[0],3);
  near(pit[5]-pit[4],6);
  near(pit[1],-42.5);
  assert.ok(bounds.has("grass-sector-"+side));
}
const pad=bounds.get("shotput-pad");
near(pad[1]-pad[0],2);
near(-41.5-(pad[0]+pad[1])/2,6);
const goals=bounds.get("soccer-frames");
near((goals[4]+goals[5])/2,-84);
near(bounds.get("stage-floor")[3],1.05);
for (const part of ["window","iron","courtGreen","hoopBlue","crest"]) assert.ok(bounds.has("hall-"+part),part);
console.log("Sports dimensions, hall components and foliage clearance passed.");
