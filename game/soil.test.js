import {uniform} from 'three/tsl'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {siteSample,soilMesh,fieldSeed,managedLawn,groveAtlas,meltwater} from './soil.js'
import {herbage} from './understory.js'

function bed(){
  return {min:{x:80.6,z:-44},max:{x:90.2,z:-10.2,y:.14},roots:[{lo:{x:86.4,z:-28.4},radius:.2}]}
}

test('root flare, kerb, drainage and soil compaction share one height field',()=>{
  const s=bed()
  const root=siteSample(s,86.4,-28.4),open=siteSample(s,82,-28.4),edge=siteSample(s,90.2,-28.4)
  assert.ok(root.height>open.height&&root.depth<open.depth&&root.growth<open.growth)
  assert.equal(edge.height,.14)
  assert.equal(edge.depth,0)
  const hollow=siteSample(s,89.5,-25.27)
  assert.ok(hollow.pool>.85&&hollow.height<.1&&hollow.growth<.12)
  assert.ok(siteSample(s,89.73,-25.27).compact>hollow.compact+.35)
  assert.ok(!managedLawn.test('spt-track-grass')&&!managedLawn.test('ground-ave-grassblock'))
})

test('grass and debris supports interpolate the exact triangles under both diagonals',()=>{
  const s=bed(),g=soilMesh(s,.13),mesh=new T.Mesh(g,new T.MeshBasicMaterial())
  const ray=new T.Raycaster(),rng=fieldSeed(311)
  for(let i=0;i<25;i++){
    const x=81+9*rng(),z=-43+32*rng()
    ray.set(new T.Vector3(x,1,z),new T.Vector3(0,-1,0))
    const [hit]=ray.intersectObject(mesh)
    assert.ok(Math.abs(hit.point.y-s.at(x,z).height)<.00001)
  }
})

test('blade bases stay embedded and snow leaves an irregular silhouette',()=>{
  const s=bed()
  soilMesh(s)
  const g=herbage(s,-29,-28,fieldSeed(312),19)
  const {position,blade}=g.attributes
  assert.ok(position.count>1000)
  let visible=0
  for(let i=0;i<position.count;i+=5){
    const x=(position.getX(i)+position.getX(i+1))/2,z=(position.getZ(i)+position.getZ(i+1))/2
    assert.ok(Math.abs(position.getY(i)+.004-s.at(x,z).height)<.00001)
    const h=blade.getZ(i+4),d=blade.getY(i)
    if(h*.64>d+.004)visible++
  }
  assert.ok(visible>0&&visible<position.count/5)
})

test('shallow water stays in the drain and above the buried concrete',()=>{
  const s=bed()
  s.geometry=soilMesh(s)
  const {position}=s.geometry.attributes
  for(let i=0;i<position.count;i++)assert.ok(position.getY(i)>.08)
  const lake=meltwater(s,new T.DataTexture(),uniform(0),uniform(0))
  const p=lake.geometry.attributes.position
  assert.ok(p.count>0)
  for(let i=0;i<p.count;i++){
    assert.ok(p.getX(i)>s.max.x-1.52)
    assert.ok(Math.abs(p.getY(i)-p.getY(0))<1e-6)
  }
})

test('root and shade maps keep the strongest overlapping canopy and empty gaps',()=>{
  const {map,fill}=groveAtlas(512)
  const t={lo:{x:.5,z:.5},radius:.29}
  fill({mature:[t],rows:[]},[[1.5,0,.5]])
  const k=(248*512+308)*2
  const d=map.image.data
  assert.equal(d[k],255)
  assert.equal(d[k+1],255)
  assert.ok(d[k+7]>d[k+6])
  assert.equal(d[k+23],0)
})
