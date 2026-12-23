import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {uniform} from 'three/tsl'
import {canopy} from './canopy.js'
import {random} from './world.js'

const vertices=[-205,6,99, -201,6,99, -201,6,103],idx=[0,2,1]
function sample(name,atlas,points=vertices,material={}){
  const world=new T.Group(),source=new T.Mesh(new T.BufferGeometry(),material)
  source.name=name
  world.add(source)
  canopy(world,atlas,uniform(1),uniform(1),random(1729))(source,points,idx)
  return world.children
}

test('only plain west-bank crowns with valid replacement leaves are hidden',()=>{
  const name='wc-hero-leaf-d',atlas={map:new T.Texture(),normalMap:new T.Texture()}
  for(const [o,mesh] of [
    sample(name,null),
    sample(name,atlas,vertices,atlas),
    sample(name,atlas,Array(9).fill(0)),
    sample('wc-hero-trunks',atlas)
  ]){
    assert.equal(o.visible,true)
    assert.equal(mesh,undefined)
  }
  for(const tree of [name,'wc-broadleaf-trees-leaf-l']){
    const [source,leaves]=sample(tree,atlas)
    assert.equal(source.visible,false)
    assert.ok(leaves.isInstancedMesh&&leaves.castShadow&&leaves.receiveShadow)
    assert.equal(leaves.material.map,atlas.map)
    assert.ok(leaves.count>5&&leaves.instanceColor.count===leaves.count)
    leaves.computeBoundingBox()
    assert.ok(leaves.boundingBox.min.x>-208&&leaves.boundingBox.max.x<-198)
    assert.deepEqual(leaves.instanceMatrix.array,sample(tree,atlas)[1].instanceMatrix.array)
  }
})
