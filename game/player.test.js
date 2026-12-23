import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import zlib from 'node:zlib'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {player} from './player.js'
import {furniture,intercepted} from './life.js'
import {characters,character} from './character.js'
import {rainGear,openStretch} from './crowd.js'

const B91_ALPHA="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~'"
const B91_TBL=new Int16Array(128).fill(-1)
for(let i=0;i<B91_ALPHA.length;i++)B91_TBL[B91_ALPHA.charCodeAt(i)]=i
function decodeB91(str){
  const out=new Uint8Array(Math.ceil(str.length*.82)+4)
  let p=0,v=-1,b=0,n=0
  for(let i=0;i<str.length;i++){
    const c=B91_TBL[str.charCodeAt(i)]
    if(c<0)continue
    if(v<0)v=c
    else{
      v+=c*91;b|=v<<n;n+=(v&8191)>88?13:14
      do{out[p++]=b&255;b>>>=8;n-=8}while(n>7)
      v=-1
    }
  }
  if(v>=0)out[p++]=(b|v<<n)&255
  return out.subarray(0,p)
}

// Node has no image decoder. Remove material bindings from a copy while
// keeping the exact shipped mesh, inverse bind matrices and animation data.
async function loadRig(profile){
  const wrapper=await readFile(new URL('../models/'+profile.id+'.glb.js',import.meta.url),'utf8')
  const start=wrapper.indexOf(']="')
  const payload=start>=0?wrapper.slice(start+3,wrapper.lastIndexOf('"')):JSON.parse(wrapper.slice(wrapper.indexOf('=')+1,wrapper.lastIndexOf(';')))
  const file=payload.startsWith('gz:')?zlib.gunzipSync(Buffer.from(decodeB91(payload.slice(3)))):Buffer.from(payload,'base64')
  assert.equal(file.readUInt32LE(8),file.length)
  const end=20+file.readUInt32LE(12)
  const json=JSON.parse(file.toString('utf8',20,end))
  assert.equal(json.nodes.find(n=>n.name==='Armature').extras.license,'CC0-1.0')
  assert.equal(json.images.length,3)
  json.materials=[{}]
  if(json.extensionsUsed)json.extensionsUsed=json.extensionsUsed.filter(e=>e!=='EXT_texture_webp')
  file.fill(32,20,end)
  file.write(JSON.stringify(json),20)
  await MeshoptDecoder.ready
  const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'')
  return {...model,profile}
}
const rigs=await Promise.all(characters.map(loadRig))

test('character culling encloses the animated rig and tests each camera independently',()=>{
  for(const rig of rigs){
    const scene=new T.Scene(),body=character(rig,scene)
    body.root.position.set(42,.3,-13)
    body.root.rotation.y=1.2
    for(const [speed,air,vault] of [[0,false,0],[4,false,0],[4,true,1]]){
      for(let i=0;i<12;i++)body.update(1/30,speed,air,vault,0,.45)
      scene.updateMatrixWorld(true)
      let samples=0
      body.model.traverse(o=>{
        if(!o.isSkinnedMesh)return
        const bounds=new T.Sphere(),v=new T.Vector3()
        assert.ok(o.intersectsFrustum({intersectsSphere:s=>{bounds.copy(s);return true}}))
        for(let i=0;i<o.geometry.attributes.position.count;i+=137){
          o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld)
          assert.ok(bounds.containsPoint(v))
          samples++
        }
        const other=new T.Frustum()
        other.planes[0].set(new T.Vector3(-1,0,0),10)
        assert.equal(o.intersectsFrustum(other),false)
      })
      assert.ok(samples>100)
    }
  }
})

// Exercise the shipped rig and the entrance bench without a GPU or browser.
async function setup(){
  const world=new T.Group(),ray=new T.Raycaster()
  furniture(world)
  const ground=new T.Mesh(new T.BoxGeometry(100,.2,100),new T.MeshBasicMaterial())
  ground.position.set(130,-.04,-75)
  world.add(ground)
  world.traverse(o=>{if(o.material)o.material.side=T.DoubleSide})
  world.updateMatrixWorld(true)
  const cast=(p,d,range)=>{
    ray.set(p,d)
    ray.near=.001
    ray.far=range
    const hit=ray.intersectObject(world)[0]
    if(hit)hit.surface=hit.object.name
    return hit
  }
  const floor=(x,z,y,max)=>cast(new T.Vector3(x,y,z),new T.Vector3(0,-1,0),max)
  const camera=new T.PerspectiveCamera()
  const actor=player(new T.Scene(),camera,rigs,{cast,floor},{step(){}})
  const advance=n=>{for(let i=0;i<n;i++)actor.update(1/60)}
  function obstacle(x,y,z,w,h,d,name='wall'){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({side:T.DoubleSide}))
    mesh.name=name
    mesh.position.set(x,y,z)
    world.add(mesh)
    mesh.updateMatrixWorld()
    return mesh
  }
  return {actor,advance,space:{cast,floor},camera,obstacle}
}

test('all outfits cycle in place without changing collision position',async()=>{
  const {actor,advance}=await setup()
  const pos=actor.pos.clone()
  for(const profile of characters){
    assert.equal(actor.outfit,profile.name)
    advance(3)
    actor.changeOutfit()
  }
  assert.equal(actor.outfit,characters[0].name)
  assert.ok(actor.pos.distanceTo(pos)<.001)
})

test('a walkway crossing the bench is split before the obstacle',async()=>{
  const {space}=await setup()
  const path=openStretch(space,[129,-88],[129,-70])
  assert.ok(path&&path.length>9)
  assert.ok(path.start.z+path.length<-73.7)
})

for(const rig of rigs)test(rig.profile.id+' grounded idle and independent umbrella grip',()=>{
  const scene=new T.Scene()
  const a=character(rig,scene),b=character(rig,scene)
  assert.notEqual(a.model.getObjectByName('Hips'),b.model.getObjectByName('Hips'))
  const gear=rainGear(a.model,a.root,0x224455)
  const umbrella=a.root.children.at(-1)
  for(let i=0;i<60;i++){
    a.update(1/60,0)
    gear(1/60,true)
  }
  scene.updateMatrixWorld(true)
  a.model.traverse(o=>o.skeleton?.update())
  const box=new T.Box3().setFromObject(a.model,true)
  assert.ok(Math.abs(box.min.y)<.025)
  assert.ok(umbrella.visible&&umbrella.position.y+.72>box.max.y)
  assert.ok(umbrella.position.distanceTo(a.model.getObjectByName('RightHand').getWorldPosition(new T.Vector3()))<.11)
  const mesh=gear(1/60,true)
  mesh.updateWorldMatrix(true,false)
  const tip=new T.Vector3(0,.94,0).applyMatrix4(mesh.matrixWorld)
  const shelters=[{tip,mesh}]
  assert.ok(intercepted(tip.x+.1,tip.y-.7,tip.z,.08,1,shelters))
  assert.equal(intercepted(tip.x+.78,tip.y-.7,tip.z,0,1,shelters),false)
  assert.equal(intercepted(tip.x,tip.y+.1,tip.z,0,.5,shelters),false)
  assert.equal(gear(1,false),undefined)
  assert.equal(umbrella.visible,false)
})

for(const rig of rigs)test(rig.profile.id+' raises knee in flight and restores standing pose',()=>{
  const body=character(rig,new T.Scene())
  const knee=body.model.getObjectByName('LeftLeg')
  const height=()=>knee.getWorldPosition(new T.Vector3()).y
  const base=height()
  for(let frame=0;frame<=22;frame++)body.update(1/60,2,true,0,0,frame/44)
  assert.ok(height()>base+.18)
  for(let frame=0;frame<60;frame++)body.update(1/60,0)
  assert.ok(Math.abs(height()-base)<.02)
})

for(const rig of rigs)test(rig.profile.id+' synchronizes footfalls and keeps the support shoe planted',()=>{
  const scene=new T.Scene(),body=character(rig,scene),v=new T.Vector3()
  const mesh=body.model.getObjectByName('char1'),pos=mesh.geometry.attributes.position
  const left=body.model.getObjectByName('LeftFoot'),sole=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)<.05&&pos.getX(i)>0)sole.push(i)
  for(const speed of [1.93,5.85]){
    let last=-1,contacts=0,checks=0,ankle
    const sprint=speed>3
    const interval=rig.profile.stride[+sprint]*60/speed
    for(let i=0;i<240;i++){
      body.root.position.z+=speed/120
      if(body.update(1/120,speed)){
        if(last>=0)assert.ok(Math.abs(i-last-interval)<1)
        last=i
        contacts++
      }
      if(i<100||last<0)continue
      // During left mid-stance, test the deformed sole against the floor.
      const age=i-last
      if(age!==(sprint?2:5)&&age!==(sprint?5:13))continue
      scene.updateMatrixWorld(true)
      let low=Infinity
      for(const j of sole)low=Math.min(low,mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld).y)
      if(age===(sprint?2:5)){
        ankle=low<.012?left.getWorldPosition(v).z:undefined
      }else if(ankle!==undefined){
        assert.ok(Math.abs(low)<.012)
        assert.ok(Math.abs(left.getWorldPosition(v).z-ankle)<.022)
        checks++
      }
    }
    assert.ok(contacts>=5&&checks>=1)
  }
})

test('orbiting the camera turns the head without accumulating rotation',()=>{
  const neutral=character(rigs[0],new T.Scene()),turn=character(rigs[0],new T.Scene())
  const head=body=>body.model.getObjectByName('Head').getWorldQuaternion(new T.Quaternion())
  for(const view of [Math.PI/2,0]){
    for(let i=0;i<240;i++){
      neutral.update(1/60,0)
      turn.update(1/60,0,false,0,0,1,view)
    }
    assert.ok(Math.abs(head(neutral).angleTo(head(turn))-(view?.61:0))<.005)
  }
})

for(const rig of rigs)test(rig.profile.id+' shields the brow and releases the wrist even on static tracks',()=>{
  const scene=new T.Scene(),body=character(rig,scene),base=character(rig,scene)
  const position=(actor,name)=>actor.model.getObjectByName(name).getWorldPosition(new T.Vector3())
  for(const rain of [1,0]){
    for(let i=0;i<136;i++){
      body.update(1/60,0,false,0,0,1,0,rain)
      base.update(1/60,0)
    }
    const hand=position(body,'RightHand')
    if(rain){
      const eye=position(body,'headfront')
      assert.ok(hand.y>eye.y+.115&&hand.z>eye.z+.04&&Math.abs(hand.x-eye.x)<.14)
    }else{
      assert.ok(hand.distanceTo(position(base,'RightHand'))<.001)
    }
  }
})

test('switching modes at rest does not displace the character',async()=>{
  const {actor,advance}=await setup()
  advance(5)
  const origin=actor.pos.clone()
  actor.mode()
  advance(10)
  assert.equal(actor.fly,true)
  actor.mode()
  advance(10)
  assert.ok(actor.pos.distanceTo(origin)<.001)
})

test('sprinting, jumping, landing and spectator altitude controls',async()=>{
  const {actor,advance}=await setup()
  const start=actor.pos.clone()
  actor.press('KeyW')
  actor.press('ShiftLeft')
  advance(28)
  assert.equal(actor.state,'疾跑')
  assert.ok(actor.pos.distanceTo(start)>2)
  actor.keys.clear()
  actor.press('Space')
  advance(22)
  assert.ok(actor.pos.y>start.y+.72)
  advance(48)
  assert.ok(Math.abs(actor.pos.y-start.y)<.001)
  actor.keys.clear()
  actor.mode()
  const y=actor.pos.y
  actor.press('Space')
  advance(40)
  assert.ok(actor.pos.y>y+3)
  actor.keys.clear()
  actor.press('ShiftLeft')
  advance(70)
  assert.ok(actor.pos.y<y)
})

test('entrance bench blocks walking but has a clear vault landing',async()=>{
  const {actor,advance}=await setup()
  assert.ok(actor.spawn(129,-74.25,129,-72))
  actor.press('KeyW')
  advance(25)
  assert.ok(actor.pos.z<-73.8)
  actor.press('Space')
  advance(10)
  assert.equal(actor.state,'翻越')
  actor.keys.clear()
  advance(54)
  assert.ok(actor.pos.z>-73.15)
  assert.ok(Math.abs(actor.pos.y-.06)<.001)
})

test('a failed landing over water leaves the spectator at the same position',async()=>{
  const {actor,advance,obstacle,camera}=await setup()
  obstacle(111,.12,-59,12,.06,12,'lake-water')
  actor.mode()
  camera.position.set(111,12,-59)
  const here=actor.pos.clone()
  actor.look(37,-100)
  advance(2)
  const heading=camera.quaternion.clone()
  assert.equal(actor.mode(),false)
  advance(2)
  assert.ok(actor.fly&&actor.pos.equals(here))
  camera.position.set(116.95,4,-59)
  assert.equal(actor.mode(),true)
  advance(2)
  assert.ok(!actor.fly&&actor.pos.x>117.28)
  assert.ok(heading.angleTo(camera.quaternion)<1e-6)
})

test('a flat canopy above a bench blocks the vault even with safe endpoints',async()=>{
  const {actor,advance,obstacle}=await setup()
  obstacle(129,2.17,-73.53,2,.08,.45)
  assert.ok(actor.spawn(129,-74.25,129,-72))
  actor.press('Space')
  advance(10)
  assert.notEqual(actor.state,'翻越')
  assert.ok(actor.pos.z<-74)
})

test('vaulting back over the bench clears its upright backrest',async()=>{
  const {actor,advance,obstacle}=await setup()
  obstacle(129,.07,-72.075,10,.14,3.35,'ground-corridor-redbrick')
  obstacle(129,.08,-73.84,10,.16,.18,'ground-corridor-curb')
  assert.ok(actor.spawn(129,-72.12,129,-76))
  actor.press('KeyW')
  advance(50)
  actor.press('Space')
  advance(4)
  assert.equal(actor.state,'翻越')
  actor.keys.clear()
  advance(52)
  assert.ok(actor.pos.z<-73.94)
})

test('the camera near plane retracts when only its edge meets a post',async()=>{
  const {actor,advance,camera,obstacle}=await setup()
  camera.aspect=2
  assert.ok(actor.spawn(135,-77,135,-81))
  obstacle(135.09,1.3,-75.5,.06,3,.1)
  advance(2)
  assert.ok(camera.position.z<-75.6)
})
