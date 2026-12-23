import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {uniform} from 'three/tsl'
import {edition,editions} from './murals.js'
import {facades,facing} from './facade.js'

test('only complete openings have facades, never separate GLB sides or the sash',()=>{
  assert.equal(facing('west-win-n-0-1-g'),'west')
  assert.equal(facing('west-win-n-0-1-b'),undefined)
  assert.equal(facing('og-win-s-0-1-mesh_1'),undefined)
  assert.equal(facing('return-win--1-g'),'south')
  assert.equal(facing('return-win-1-g'),'north')
  assert.equal(facing('ns-win-1-0-g'),'east')
})

test('multi-primitive windows have a single pane outside the correct face',()=>{
  const scene=new T.Scene()
  const group=new T.Group()
  group.name='west-win-n-0-1-g'
  group.position.set(145,7,-81)
  for(let i=0;i<2;i++){
    const side=new T.Mesh(new T.PlaneGeometry(1.35,1.55))
    side.name='west-win-n-0-1-g-mesh_'+i
    side.rotation.y=Math.PI/2
    side.position.x=i?.015:-.015
    group.add(side)
  }
  const wood=new T.Mesh(new T.BoxGeometry(.85,1.05,.1))
  wood.name='og-win-s-1-1'
  wood.position.set(140,4,-87)
  scene.add(group,wood)
  scene.updateMatrixWorld()
  facades(scene,new T.DataTexture(),uniform(.8),()=>.25)
  const panes=scene.children.filter(o=>o.geometry?.attributes.room)
  assert.equal(panes.length,1)
  const {position,normal,room}=panes[0].geometry.attributes
  assert.equal(position.count,8)
  for(let i=0;i<4;i++){
    assert.ok(Math.abs(position.getX(i)-144.982)<.0001)
    assert.ok(Math.abs(room.getX(i)-1.35)<.0001)
    assert.ok(normal.getX(i)<-.99)
    assert.ok(Math.abs(position.getZ(i+4)+86.947)<.0001)
    assert.ok(Math.abs(room.getY(i+4)-.9)<.0001)
    assert.ok(normal.getZ(i+4)>.99)
  }
  for(const o of scene.children.filter(o=>o.isInstancedMesh))assert.ok(o.instanceMatrix.array.every(Number.isFinite))
})

test('after-class details stay sparse, finite and use the existing bicycle',async()=>{
  const {campusStories,storyViews}=await import('./stories.js')
  const scene=new T.Scene(),noise=new T.DataTexture()
  const previous=globalThis.document
  const winter={snow:uniform(0),night:uniform(0),coat(){}}
  const floor=(x,z)=>({point:new T.Vector3(x,.06,z),face:{normal:new T.Vector3(0,1,0)}})
  // The artwork itself is inspected in WebGPU. Only layout matters here.
  try{
    globalThis.document={createElement:()=>({getContext:()=>({
      lineTo(){},fillText(){},fillRect(){},beginPath(){},arc(){},fill(){},strokeRect(){},setLineDash(){}
    })})}
    const tick=campusStories(scene,{floor,noise},winter)
    tick()
    const rooms=scene.children.filter(o=>o.name==='二教 · 样板教室')
    assert.equal(rooms.length,2)
    assert.ok(rooms.every(r=>r.position.x<0&&r.position.z>0))
    assert.equal(rooms.filter(o=>o.children.some(m=>m.isPointLight)).length,1)
    const source=rooms[0].children.find(m=>m.isPointLight),day=source.intensity
    winter.night.value=1
    tick()
    assert.ok(source.intensity>day)
    assert.equal(scene.children.filter(o=>o.name.includes('单车')).length,1)
    assert.equal(scene.getObjectByName('路沿 · 扫拢的落叶').count,108)
    assert.equal(scene.getObjectByName('篮球').children.filter(o=>o.geometry.isBufferGeometry&&o.geometry.type==='SphereGeometry').length,1)
    assert.ok(storyViews.every(([,a,b])=>a.length===3&&b.length===3&&[...a,...b].every(Number.isFinite)))
    scene.traverse(o=>{
      if(!o.isMesh)return
      const a=o.geometry.attributes.position.array
      assert.ok(a.every(Number.isFinite),'invalid vertex in '+o.parent.name)
    })
    const handles=scene.getObjectByName('雨棚 · 值日角').children.filter(o=>o.geometry?.parameters?.height>1.4)
    assert.equal(handles.length,2)
  }finally{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  }
})

test('the avenue and both returns have unique artwork, retaining the original eco poster',()=>{
  const indices=[]
  for(const [wall,count] of [['ave-gal',23],['gal-n',7],['gal-w',4]]){
    for(let i=0;i<count;i++)indices.push(edition(wall+'-art-'+i))
    assert.equal(edition(wall+'-art-'+count),undefined)
  }
  assert.equal(edition('d2-bwall-art-1'),undefined)
  assert.deepEqual(indices,Array.from({length:34},(_,i)=>i))
  for(let field=0;field<4;field++){
    const entries=indices.map(i=>editions[i][field])
    assert.ok(entries.every(Boolean))
    assert.equal(new Set(entries).size,34)
  }
})

import {subtractPane,surveyNight,roomKey,usage} from './afterhours.js'

test('window cuts keep the exterior apron and interpolate original tile UVs',()=>{
  for(const axis of [0,2]){
    const vertex=(u,y)=>[axis===0?u:0,y,axis===2?u:0,u/4,y/3]
    const a=vertex(0,0),b=vertex(4,0),c=vertex(4,3),d=vertex(0,3)
    const panels=[[a,b,c],[a,c,d]].flatMap(t=>subtractPane(t,axis,1,3,1,2))
    let area=0
    for(const poly of panels)for(const [i,p] of poly.entries()){
      const next=poly[(i+1)%poly.length]
      area+=(p[axis]*next[1]-next[axis]*p[1])/2
      assert.ok(Math.abs(p[axis]-4*p[3])<1e-6&&Math.abs(p[1]-3*p[4])<1e-6)
    }
    assert.ok(Math.abs(area-10)<1e-6)
  }
})

test('training glass stays sealed and only teaching blocks receive rooms',()=>{
  const plan={bays:new Map()}
  for(const x of [109.22,109.30])for(const z of [-116,-112,-108]){
    surveyNight(plan,{material:{name:'tb-win-blue'}},
      [x,6.08,z-1.47,x,6.08,z+1.47,x,8.02,z+1.47,x,8.02,z-1.47],[0,1,2,0,2,3])
  }
  assert.equal(plan.bays.size,0)
  for(const x of [-53.75,-50.56,-47.37]){
    surveyNight(plan,{material:{name:'cen-t2-win'}},
      [x-.56,4.5,7.66,x+.56,4.5,7.66,x+.56,6.8,7.66,x-.56,6.8,7.66],[0,1,2,0,2,3])
  }
  assert.equal(plan.bays.size,3)
  for(const b of plan.bays.values()){
    assert.deepEqual(roomKey(b),[2,1,2])
    assert.equal(usage(b),2)
    assert.equal(usage({...b,u:-38.42,level:2}),0)
  }
})

test('a multi-globe street lamp casts one local pool, retaining the next post',()=>{
  const plan={lamps:[]}
  surveyNight(plan,{name:'shore-lamps-glass',material:{name:'lamp-glass'}},[1,4,0,1.4,4,0,15,4,0],[])
  assert.equal(plan.lamps.length,2)
  assert.equal(plan.lamps[0].bounds.getCenter(new T.Vector3()).x,1.2)
})

import {nightPlan,illuminate} from './night-lights.js'

test('street beams follow lamp positions, occlusion and snow height without changing ambient alpha',()=>{
  const plan=nightPlan(),scene=new T.Scene()
  const state={light:{size:1,data:[57]},windows:uniform(1),flakes:uniform(2)}
  const center=new T.Vector3(0,4,0)
  plan.lamps.push({bounds:new T.Box3(center,center)})
  const tick=illuminate(scene,{
    floor(){return null},
    cast(origin){return origin.x<0?{point:new T.Vector3(-1,1,0)}:null}
  },state,plan)
  tick()
  const {data,width}=plan.map.image
  const at=(x,z)=>4*(width*Math.floor((z+248)*4)+Math.floor((x+308)*4))
  assert.ok(data[at(1,0)]>data[at(-1,0)]*4)
  assert.equal(data[at(1,0)+3],57)
  assert.ok(state.light.beam(0,3,0)>state.light.beam(0,.1,0))
  assert.equal(state.light.beam(0,5,0),0)
  assert.equal(state.light.beam(15,1,0),0)
  state.windows.value=0
  tick()
  scene.traverse(o=>{if(o.isSpotLight)assert.equal(o.intensity,0)})
})
