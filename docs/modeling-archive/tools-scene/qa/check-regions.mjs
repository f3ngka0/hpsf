// node qa/check-regions.mjs out/entrance.glb east-corridor,east-gate
// Compare decoded geometry before replacing the site's packaged model.
import fs from "node:fs";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { cutGround } from "../lib/cut-ground.mjs";
import { b91decode } from "../data/campus-codec.mjs";

const [candidate, names] = process.argv.slice(2);
if (!candidate || !names) throw new Error("Expected candidate.glb and comma-separated region names");
const targets = new Set(names.split(","));
const clips = [], cuts = [], nested = new Map(), migrations = new Map();
for (const name of targets) {
  const { REGION } = await import(`../regions/${name}.mjs`);
  if(REGION.siteReplaces) migrations.set(name,REGION.siteReplaces);
  if(REGION.siteParent) nested.set(name,REGION.siteParent);
  clips.push(...(REGION.siteClips ?? []));
  cuts.push(...(REGION.groundCuts ?? []));
}
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({"meshopt.decoder": MeshoptDecoder});
const source = fs.readFileSync(new URL("../../../models/campus.glb.gz.js", import.meta.url),"utf8");
const before = await io.readBinary(zlib.gunzipSync(b91decode(source.match(/__HEPU_GLB__campus="([^"]*)"/)[1])));
for (const cut of cuts) cutGround(before,cut);
const after = await io.read(candidate);
const roots = doc => doc.getRoot().listScenes()[0].listChildren();
const rootNames = doc => roots(doc).map(n => n.getName()).sort();
const expected = rootNames(before), replaced = new Set();
for(const [name,old] of migrations){
  for(const id of old) assert.ok(!rootNames(after).includes(id),"Legacy mesh remains: "+id);
  if(expected.includes(name)) continue;
  for(const id of old){
    const i=expected.indexOf(id);
    assert.notEqual(i,-1,"Missing legacy mesh: "+id);
    expected.splice(i,1);
    replaced.add(id);
  }
  expected.push(name);
}
assert.deepEqual(rootNames(after),expected.sort(),"Site root list changed");
for (const name of targets) {
  const owner=nested.get(name);
  for(const doc of [before,after]) {
    if(doc===before && !owner && !rootNames(before).includes(name) && migrations.has(name)) continue;
    const container=owner?roots(doc).find(n=>n.getName()===owner):doc.getRoot().listScenes()[0];
    const matches=container.listChildren().filter(n=>n.getName()===name);
    assert.equal(matches.length,1,name);
    // Exclude only the named child from its parent's signature.
    if(owner) container.removeChild(matches[0]);
  }
}

// Meshopt may cyclically rotate a triangle. Preserve winding and face order.
function canonicalIndices(p, node, original) {
  const input = p.getIndices().getArray();
  const out = new Uint32Array(input.length);
  const boxes = clips.filter(c => c.node === node.getName() &&
    (!c.materials || c.materials.includes(p.getMaterial()?.getName()))).map(c=>c.box);
  const m = node.getWorldMatrix();
  const pos = p.getAttribute("POSITION");
  let count = 0;
  for (let j=0; j<input.length; j+=3) {
    if (boxes.length) {
      let x=0,y=0,z=0;
      for (let i=j; i<j+3; i++) {
        const [a,b,c] = pos.getElement(input[i],[]);
        x += (m[0]*a+m[4]*b+m[8]*c+m[12])/3;
        y += (m[1]*a+m[5]*b+m[9]*c+m[13])/3;
        z += (m[2]*a+m[6]*b+m[10]*c+m[14])/3;
      }
      if (boxes.some(([l,r,n,s,b,t])=>x>=l&&x<=r&&z>=n&&z<=s&&y>=b&&y<=t)) {
        assert.ok(original, "Clipped triangle remains in "+node.getName());
        continue;
      }
    }
    const a = input[j], b = input[j+1], c = input[j+2];
    const k = a<=b && a<=c ? 0 : b<=c ? 1 : 2;
    for (let i=0; i<3; i++) out[count++] = input[j+(k+i)%3];
  }
  return out.subarray(0,count);
}

function signature(root, original) {
  const hash = createHash("sha256");
  root.traverse(node => {
    hash.update(JSON.stringify([node.getName(),node.getMatrix()]));
    for (const p of node.getMesh()?.listPrimitives() ?? []) {
      const mat = p.getMaterial();
      hash.update(JSON.stringify([p.getMode(),mat?.getName(),mat?.getBaseColorFactor(),mat?.getAlphaMode()]));
      for (const semantic of p.listSemantics().sort()) {
        hash.update(semantic);
        hash.update(p.getAttribute(semantic).getArray());
      }
      if (p.getIndices()) hash.update(canonicalIndices(p,node,original));
    }
  });
  return hash.digest("hex");
}
// The library and lake share a shoreline. Check the remainder of the lake even
// though the packer has to rebuild its entire root to move the bank.
if(targets.has("zhongshan-library") && targets.has("grove-dongpo-lake")){
  function lakeMeshes(doc){
    const result=[];
    roots(doc).find(n=>n.getName()==="grove-dongpo-lake").traverse(n=>{
      if(!n.getMesh())return;
      const name=n.getName();
      if(/^(lib-yard-|lib-north-walk$|main-lake-(bed|surface)$|lake-nw-basin-revetment$|shore-shrub-(cores|sprays)$|grove-palms-fronds-)/.test(name))return;
      result.push([name,n.getWorldMatrix(),signature(n,doc===before)]);
    });
    return result;
  }
  const protectedMeshes=lakeMeshes(before);
  assert.deepEqual(lakeMeshes(after),protectedMeshes,"Unexpected changes outside the library shore");
  console.log("Verified",protectedMeshes.length,"other lake meshes.");
}
for (const root of roots(before)) {
  if (targets.has(root.getName()) || replaced.has(root.getName())) continue;
  const updated = roots(after).find(n=>n.getName()===root.getName());
  assert.equal(signature(root,true),signature(updated,false),"Unexpected change in "+root.getName());
}
console.log("Verified",roots(after).length-targets.size+nested.size,"other roots with",clips.length,"declared local clips and",cuts.length,"ground openings.");
