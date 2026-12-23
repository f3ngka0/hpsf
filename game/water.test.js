import test from 'node:test'
import assert from 'node:assert/strict'
import {lakeLevel,stampRipple} from './water.js'

const size=64,c=32
function stamp(t,y=lakeLevel){
  const a=new Uint8Array(4*size*size)
  for(let k=0;k<a.length;k+=4)a[k]=a[k+1]=128
  stampRipple(a,size,c,c,y,t)
  return (x,z)=>a.slice(4*((c+z)*size+c+x),4*((c+z)*size+c+x+1))
}

test('rain impacts have outward slopes, a height tag and a finite lifetime',()=>{
  const wave=stamp(.18)
  assert.ok(wave(9,0)[0]>128)
  assert.equal(wave(9,0)[0]+wave(-9,0)[0],256)
  assert.equal(wave(9,0)[0],wave(0,9)[1])
  assert.ok(wave(9,0)[2]>0)
  assert.notEqual(wave(9,0)[3],stamp(.18,.06)(9,0)[3])
  assert.deepEqual([...stamp(.53)(9,0)],[128,128,0,0])
})

test('the ripple crest travels outward and decays',()=>{
  function peak(t){
    const row=stamp(t)
    const values=Array.from({length:c},(_,i)=>row(i,0)[2])
    const high=Math.max(...values)
    return {high,radius:values.indexOf(high)}
  }
  const first=peak(.13),last=peak(.37)
  assert.ok(last.radius>first.radius+5)
  assert.ok(last.high>0&&last.high<first.high)
})
import * as T from 'three/webgpu'
import {restoreBank,shore} from './south-bank.js'

test('southern waterway continues past the old street and narrows beyond the bend',()=>{
  const world=new T.Group()
  for(const [name,mat] of [['south-lake-surface','lake-water'],['south-lake-bed','lake-bed'],
    ['south-lake-revetment','lake-brick-rev'],['garden-lawn-waterfront','garden-grass'],['south-street_1','concrete']]){
    const o=new T.Mesh(new T.PlaneGeometry(150,300).rotateX(-Math.PI/2),new T.MeshStandardMaterial({name:mat}))
    o.name=name
    o.position.set(-155,0,275)
    world.add(o)
  }
  restoreBank(world)
  world.updateMatrixWorld(true)
  assert.ok(shore(164,2)-shore(164,1)>55)
  assert.ok(shore(310,2)-shore(310,1)<40)
  for(const z of [141,150,164,205,232,267,313,367,402]){
    for(let x=shore(z,1)+1;x<shore(z,2)-1;x+=3){
      const hits=new T.Raycaster(new T.Vector3(x,.5,z),new T.Vector3(0,-1,0)).intersectObject(world)
      assert.equal(hits[0]?.object.material.name,'lake-water',x+','+z)
    }
  }
})
