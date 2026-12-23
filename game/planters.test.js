import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {time,uniform} from 'three/tsl'
import {planters} from './planters.js'

test('split GLB walls receive three tile courses and the rim anchors the foliage',()=>{
  const world=new T.Scene(),bed=new T.Group(),wall=new T.Group()
  bed.name='planter-north-2'
  world.add(bed)
  bed.add(wall)
  const garden=planters(world,new T.DataTexture(),uniform(.7),uniform(1),time,()=>.42)
  function sample(parent,name,points){
    const mesh=new T.Mesh()
    parent.add(mesh)
    mesh.material.name=name
    const old=mesh.material
    garden.sample(mesh,points,[0,1,2])
    return mesh.material!==old
  }
  const top=[2,.58,2,2,.58,3,3,.58,2]
  assert.equal(sample(world,'canopy-leaf-mid',top),false)
  for(let i=0;i<3;i++)assert.ok(sample(wall,'ec-planter-maroon',top))
  assert.ok(sample(bed,'canopy-leaf-mid',top))
  assert.ok(sample(bed,'leaf-croton-bronze',top))
  assert.ok(sample(bed,'ec-planter-rim',[1,.33,1,3,.405,3]))
  garden.finish()
  const parts=world.children.filter(o=>o.isInstancedMesh)
  assert.deepEqual(parts.slice(0,4).map(o=>o.count),[36,36,36,40])
  assert.ok(parts[0].position.distanceTo(new T.Vector3(2,.06,2))<.0001)
  assert.equal(parts.length,6)
  for(const mesh of parts){
    assert.ok(mesh.count>0)
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    for(const attr of Object.values(mesh.geometry.attributes)){
      assert.equal(attr.count,mesh.geometry.attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
  }
})

