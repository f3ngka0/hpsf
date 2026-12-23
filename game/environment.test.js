import {hepuSun} from './solstice.js'
import {snowAtlas as daylightAtlas} from './snowfield.js'
import {blockers,enableVisibility} from './sight.js'
import test from 'node:test'
import {splitSprays} from './crown.js'
import {woodSurvey,woodMesh} from './woodland.js'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {uniform} from 'three/tsl'
import {botany,twig} from './botany.js'
import {frond} from './cycad.js'
import {depression,settle,faultMap,rainPools} from './weathering.js'
import {random} from './world.js'
import {compileCampus} from './static.js'
import {rainfall,streak} from './life.js'
import {MeshBVH} from 'three-mesh-bvh'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {raincast} from './raincast.js'
import {cameraCut,fogDensity,winterDaylight,snapSun} from './light.js'

test('campus sightlines remain open while rain still increases extinction',()=>{
  const visibility=(cloud,m)=>Math.exp(-((fogDensity(cloud)*m)**2))
  assert.ok(visibility(0,200)>.93)
  assert.ok(visibility(.73,200)>.8)
  assert.ok(visibility(1,200)>.5&&visibility(1,200)<.65)
  assert.ok(visibility(1,30)>.98)
  assert.ok(visibility(1,650)<.01)
  for(let i=1;i<=100;i++)assert.ok(fogDensity(i/100)>=fogDensity((i-1)/100))
})

test('temporal history survives continuous flight and resets for cuts or teleports',()=>{
  const eye=new T.Vector3(5,4,3),forward=new T.Vector3(0,0,-1)
  assert.ok(!cameraCut(eye,forward,new T.Vector3(8,5,3),new T.Vector3(.6,0,-.8)))
  assert.ok(cameraCut(eye,forward,eye,new T.Vector3(1,0,0)))
  assert.ok(cameraCut(eye,forward,new T.Vector3(-154,1,53),forward))
})

test('vertical rain hit matches double-sided BVH on slopes, roofs, edges and misses',()=>{
  const parts=[
    new T.PlaneGeometry(20,20,40,40).rotateX(Math.PI/2).translate(0,-1.85,0),
    new T.PlaneGeometry(14,14,23,23).rotateX(-Math.PI/2).rotateZ(.12),
    new T.BoxGeometry(8,1,6).translate(-1,4,2),
    new T.BoxGeometry(1,1,1).translate(0,67,0),
    new T.BoxGeometry(30,1,30).translate(0,-18,0)
  ]
  const g=mergeGeometries(parts),tree=new MeshBVH(g,{indirect:true})
  const surface=parts.flatMap((part,i)=>Array(part.index.count/3).fill(i))
  const names=['lake','slope','roof','above','below']
  const cast=raincast(tree,surface,names),hit={}
  assert.ok(cast)
  const r=random(6321),ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0))
  const points=[[0,0],[1,1],[-5,-1],[-5,5],[10,10],[-10,4],[12,12]]
  for(let i=0;i<3000;i++)points.push([r()*24-12,r()*24-12])
  for(const [x,z] of points){
    ray.origin.set(x,65,z)
    const expected=tree.raycastFirst(ray,T.DoubleSide,.001,80)
    cast(x,z,hit)
    assert.equal(hit.y,expected?.point.y??-2)
    assert.equal(hit.surface,expected?names[surface[expected.faceIndex]]:undefined)
  }
})

test('campus batches retain transforms, UVs, indices, normals and independent camera bounds',()=>{
  const world=new T.Group(),mat=new T.MeshStandardMaterial()
  const boxes=[],vertices=[]
  for(const x of [4,4,9]){
    const g=new T.PlaneGeometry(2,1)
    g.setAttribute('uv',new T.Uint16BufferAttribute(g.attributes.uv.array.map(x=>x*65535),2,true))
    const mesh=new T.Mesh(g,mat)
    mesh.position.set(x,1,2)
    mesh.scale.set(2,1,3)
    mesh.rotation.y=.38
    world.add(mesh)
    mesh.updateMatrixWorld()
    boxes.push({o:mesh,box:new T.Box3().setFromObject(mesh)})
    vertices.push(...g.clone().applyMatrix4(mesh.matrixWorld).attributes.position.array)
  }
  compileCampus(world,boxes)
  assert.equal(world.children.length,1)
  const batch=world.children[0],g=batch.geometry
  assert.deepEqual([...g.attributes.position.array],vertices)
  assert.equal(g.index.count,18)
  for(let i=0;i<12;i++){
    assert.equal(g.attributes.uv.getX(i),i%2)
    assert.ok(Math.abs(g.attributes.normal.getX(i)-Math.sin(.38))<1e-6)
  }
  const f=new T.Frustum()
  f.planes[0].set(new T.Vector3(1,0,0),-10)
  assert.ok(batch.intersectsFrustum(f))
  f.planes[0].constant=-12
  assert.ok(!batch.intersectsFrustum(f))
})

test('glass, hidden parts, material order and shadow flags survive static compilation',()=>{
  const world=new T.Group(),hidden=new T.Group()
  hidden.visible=false
  world.add(hidden)
  const mat=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial({transparent:true})
  const meshes=[glass,glass,mat,mat,mat,mat].map((m,i)=>{
    const o=new T.Mesh(new T.BoxGeometry(),m)
    o.castShadow=i===2
    if(i===3)o.renderOrder=2
    const parent=i===5?hidden:world
    parent.add(o)
    return {o,box:new T.Box3().setFromObject(o)}
  })
  compileCampus(world,meshes)
  const visible=[]
  world.traverseVisible(o=>{if(o.isMesh)visible.push(o)})
  assert.deepEqual(visible,meshes.slice(0,5).map(entry=>entry.o))
})

test('rain streak matrices match the original Euler rotations in all wind conditions',()=>{
  const object=new T.Object3D(),matrix=new T.Matrix4()
  for(const i of [0,41,6999])for(const drift of [.528,2.4,3.1]){
    const v=10+i%7
    object.position.set(1-drift*.009,4+v*.009,-3)
    object.rotation.set(0,i,Math.atan(drift/v))
    object.scale.setScalar(v/13)
    object.updateMatrix()
    streak(matrix,1,4,-3,{v,sin:Math.sin(i),cos:Math.cos(i)},drift)
    assert.ok(matrix.elements.every((a,i)=>Math.abs(a-object.matrix.elements[i])<1e-12))
  }
})

test('only living drops are submitted, with no stale instances after clearing',()=>{
  const scene=new T.Scene(),eye=new T.Vector3()
  const tick=rainfall(scene,{floor:()=>({point:{y:0},surface:'ground-concrete'})})
  const mesh=scene.children[0]
  tick(.03,eye,1)
  assert.ok(mesh.count>0&&mesh.count<7000)
  assert.equal(mesh.instanceMatrix.updateRanges[0].count,mesh.count*16)
  tick(.03,eye,0)
  assert.equal(mesh.count,0)
  assert.ok(!mesh.visible)
  tick(.03,eye,.1)
  assert.ok(mesh.visible&&mesh.count<=700)
})

test('avenue relief is baked into world positions and does not alter a second face',()=>{
  const parent=new T.Group(),g=new T.PlaneGeometry(6,4)
  parent.name='plaza-main-conc'
  const o=new T.Mesh(g,new T.MeshStandardMaterial({name:'ground-corridor-concrete'}))
  parent.add(o)
  o.position.set(132,.06,-77)
  o.rotation.x=-Math.PI/2
  parent.updateMatrixWorld(true)
  assert.ok(settle(o))
  assert.equal(depression(120,-88),0)
  const hit=new T.Raycaster(new T.Vector3(131.72,1,-76.64),new T.Vector3(0,-1,0)).intersectObject(o)[0]
  assert.ok(Math.abs(hit.point.y-.039)<.002)
  assert.ok(hit.face.normal.z>.95)
  o.position.y=-.02
  parent.updateMatrixWorld(true)
  assert.equal(settle(o),undefined)
  const world=new T.Group()
  rainPools(world,uniform(.8),{grain:new T.DataTexture()})
  assert.equal(world.children.length,7)
  for(const pool of world.children){
    assert.ok(depression(pool.position.x,pool.position.z)>.012)
    assert.equal(pool.receiveShadow,false)
  }
})

test('pavement faults are seeded and leave intact areas between cracks',()=>{
  const a=faultMap(random(271),512),b=faultMap(random(271),512)
  assert.deepEqual(a.image.data,b.image.data)
  const mask=a.image.data.filter((_,i)=>i%4===0)
  assert.ok(mask.some(v=>v>160))
  assert.ok(mask.filter(v=>v===0).length>mask.length*.8)
})

test('compound foliage has distinct bent blades, midribs and tapered tips',()=>{
  for(const g of [twig(),twig(true),frond(.7,random(173))]){
    const p=g.attributes.position
    assert.equal(p.count,g.attributes.normal.count)
    assert.ok(p.array.every(Number.isFinite))
    assert.ok(g.index.array.every(i=>i<p.count))
    g.computeBoundingBox()
    assert.ok(g.boundingBox.max.y-g.boundingBox.min.y>.12)
  }
  const young=frond(0,random(1)),old=frond(1,random(1))
  young.computeBoundingBox()
  old.computeBoundingBox()
  assert.ok(young.boundingBox.max.y>old.boundingBox.max.y+.5)
  assert.ok(old.boundingBox.min.y<-.5)
})

test('detail is resident before the first frame, without a distance fade',()=>{
  const world=new T.Group()
  const plants=botany(world,new T.DataTexture(),uniform(.5),uniform(.4),random)
  const source=new T.Mesh()
  source.material.name='tb-hedge-dark'
  world.add(source)
  plants.sample(source,[0,.6,0,0,.6,2,2,.6,0],[0,1,2])
  plants.finish()
  const mesh=world.children[1]
  assert.ok(mesh.count>100&&mesh.visible)
  assert.equal(mesh.count,mesh.instanceMatrix.count)
  assert.equal(mesh.material.alphaTestNode,null)
  assert.equal(mesh.material.opacityNode,null)
  assert.ok(mesh.layers.test(new T.PerspectiveCamera().layers))
  assert.ok(mesh.frustumCulled)
})

test('clear winter sunlight fades continuously into the existing snow and night lighting',()=>{
  let previous=winterDaylight(0,0)
  assert.ok(Math.exp(-((previous.density*160)**2))>.975)
  for(let i=1;i<=100;i++){
    const day=winterDaylight(i/100,0)
    assert.ok(day.key<=previous.key&&day.density>=previous.density)
    assert.ok(day.exposure>=previous.exposure&&day.exposure-previous.exposure<.002)
    previous=day
  }
  assert.equal(previous.clear,0)
  assert.equal(previous.exposure,1.09)
  assert.equal(winterDaylight(1,1).key,.095)
  assert.equal(winterDaylight(1,1).fill,1.49-.87)
})

test('shadow origin remains stable within a light-space texel',()=>{
  const dir=new T.Vector3(-.74,.57,.52).normalize()
  const right=new T.Vector3(dir.z,0,-dir.x).normalize()
  const snap=x=>snapSun(right.clone().multiplyScalar(x),dir,160/4096)
  assert.ok(snap(.008).distanceTo(snap(-.008))<1e-7)
  assert.ok(Math.abs(snap(.039).dot(right)-160/4096)<1e-7)
})

test('dry turf patches stay anchored within the field through camera tile crossings',async()=>{
  const {grassPatch,grassTiles}=await import('./pitch-snow.js')
  const tile=grassPatch()
  tile.computeBoundingBox()
  assert.ok(tile.boundingBox.min.x>=0&&tile.boundingBox.min.z>=0)
  assert.ok(tile.boundingBox.max.x<2&&tile.boundingBox.max.z<2)
  assert.ok(tile.boundingBox.max.y<=.052)
  const before=grassTiles(.49,-84),after=grassTiles(.51,-84)
  assert.equal(before.length,121)
  assert.deepEqual(before.slice(11),after.slice(0,-11))
  assert.equal(grassTiles(-170,37).length,0)
  for(const [x,z] of grassTiles(48,-48)){
    assert.ok(x+2<=48.5&&z+2<=-47.9)
  }
})

test('shared crown sockets follow the upper rim, not the trunk foot',async()=>{
  const {sockets}=await import('./foliage.js')
  const tips=sockets([0,11,0,-.1,12,0,.3,12,0,5,10,3,5,11,3])
  assert.equal(tips.length,2)
  assert.ok(Math.abs(tips[0][0]-.1)<1e-6)
  assert.equal(tips[0][1],12-.085)
  assert.deepEqual(tips[1],[5,11-.085,3])
})

test('lawn and pitch share a continuous layer of bent blades',async()=>{
  const {carpet}=await import('./meadow.js')
  for(const [s,n] of [[.5,21],[2,100]]){
    const g=carpet(s,n),p=g.attributes.position
    assert.equal(g.index.count,9*n*n)
    const occupied=new Set()
    for(let i=0;i<p.count;i+=5){
      assert.equal(p.getY(i),0)
      assert.ok(p.getY(i+2)>0&&p.getY(i+2)<p.getY(i+4))
      const x=(p.getX(i)+p.getX(i+1))/2,z=(p.getZ(i)+p.getZ(i+1))/2
      occupied.add(Math.floor(x/s*n)+n*Math.floor(z/s*n))
    }
    assert.ok(occupied.size>=.99*n*n)
  }
})

test('fallen and airborne leaves use one full-size curled blade',async()=>{
  const {leafLength,litterLeaf}=await import('./life.js')
  const {geo,mat}=litterLeaf(new T.Texture())
  geo.computeBoundingBox()
  assert.equal(geo.boundingBox.max.z-geo.boundingBox.min.z,1)
  assert.ok(leafLength(0)>.17&&leafLength(1)<=.26)
  assert.ok(mat.normalNode?.isNode)
})


test('replace a connected row only when every branch has an anchor',()=>{
  for(const offset of [.1,8]){
    const survey=woodSurvey()
    const row={visible:true,userData:{},name:'ave-broadleaf-bark'}
    survey.sample(row,[-.2,0,0,.2,0,0,0,3,0,offset,2.95,0,offset+.1,2.95,0,1,4,0],[0,1,2,3,4,5])
    assert.equal(survey.finish().rows.length,offset===8?0:1)
    assert.equal(row.visible,offset===8)
  }
})

test('a tube closes across the UV seam, with snow restricted to upper faces',()=>{
  const mesh=woodMesh()
  mesh.tube([new T.Vector3(),new T.Vector3(0,0,1)],.12,.05,12,6,1)
  const g=mesh.finish()
  const {normal,snowDepth}=g.attributes
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  for(let i=0;i<normal.count;i++){
    if(normal.getY(i)<=.26)assert.equal(snowDepth.getX(i),0)
    if(i%13===0)for(const a of [normal,g.attributes.position]){
      assert.ok(new T.Vector3().fromBufferAttribute(a,i).distanceTo(new T.Vector3().fromBufferAttribute(a,i+12))<1e-6)
    }
  }
  assert.ok(snowDepth.array.some(x=>x>.01))
})

test('large leaf fans break into smaller sprays with intact UVs and safe fallback',()=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,1,0,-1,-1,0,0,0,.2,1,1,0,1,-1,0],3))
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,0,1,.5,.5,1,0,1,1],2))
  g.setIndex([0,1,2,0,2,3,3,2,4,4,2,1])
  const tree=new T.Mesh(g)
  assert.ok(splitSprays(tree,random(11)))
  assert.equal(tree.geometry.index.count,36)
  assert.deepEqual([...tree.geometry.attributes.uv.array],Array(3).fill([...g.attributes.uv.array]).flat())
  assert.ok(tree.geometry.attributes.normal.array.every(Number.isFinite))
  const invalid=new T.Mesh(new T.PlaneGeometry())
  const before=invalid.geometry
  assert.equal(splitSprays(invalid,random(11)),false)
  assert.equal(invalid.geometry,before)
})

test('track crown fans retire only if branch reconstruction succeeds',()=>{
  for(const complete of [true,false]){
    const survey=woodSurvey(),parent={name:'broadleaf-track-0'}
    const sample=(name,material)=>{
      const o={parent,visible:true,name,userData:{},material:{name:material}}
      survey.sample(o,[-.2,0,0,.2,0,0,0,3,0],[0,1,2])
      return o
    }
    const spray=sample('canopy-light','flora-card-broadleaf-l')
    sample('trunk','tree-bark-grey')
    if(complete)sample('branch-0','tree-bark-grey')
    const {mature}=survey.finish()
    assert.equal(spray.visible,!complete)
    if(complete)assert.equal(mature[0].crown.length,1)
  }
})

test('opaque depth excludes windows, cutouts, hidden objects and foliage',()=>{
  const source=blockers(),mesh=new T.Mesh()
  function sample(name,rigid=true){
    mesh.material.name=name
    source.sample(mesh,[0,0,0,1,0,0,0,1,0],[0,1,2],rigid)
  }
  sample('window-glass')
  sample('flora-card-broadleaf-l',false)
  mesh.material.alphaTest=.2
  sample('cutout')
  mesh.material.alphaTest=0
  mesh.visible=false
  sample('wall')
  mesh.visible=true
  sample('lake-water',false)
  assert.equal(source.solid.length,0)
  assert.equal(source.lake.length,18)
  mesh.scale.x=-1
  mesh.updateMatrixWorld()
  sample('wall')
  assert.deepEqual(source.solid,[0,0,0,0,1,0,1,0,0])
})

test('fallback renderers keep full-detail resident batches',()=>{
  const scene=new T.Scene(),mesh=new T.InstancedMesh(twig(),new T.MeshStandardMaterial(),3)
  mesh.userData.fineShoots=true
  scene.add(mesh)
  for(const backend of [{},{isWebGPUBackend:true,device:{limits:{maxStorageBuffersPerShaderStage:4}}}]){
    enableVisibility(scene,new T.PerspectiveCamera(),{backend},blockers())
    assert.equal(scene.children[0],mesh)
    assert.equal(mesh.count,3)
    assert.equal(mesh.layers.mask,1)
  }
})

test('Hepu Christmas Eve sun crosses south near 12:42 CST and lights from SW in the afternoon',()=>{
  const noon=hepuSun(12.7),sun=hepuSun()
  assert.ok(Math.abs(noon.x)<.012&&noon.z>0)
  assert.ok(Math.abs(sun.length()-1)<1e-8)
  const altitude=Math.asin(sun.y)*180/Math.PI
  assert.ok(altitude>32&&altitude<33)
  assert.ok(sun.x<0&&sun.z>0&&sun.y<noon.y)
  assert.ok(hepuSun(10).x>0)
})

test('bounce footprint follows the highest solid surface and retains canopy cover separately',()=>{
  const atlas=daylightAtlas(512)
  const patch=(x,h,name,solid=true)=>atlas.sample([x,h,0,x+3,h,0,x,h,3],[0,1,2],name,solid)
  patch(0,.1,'spt-track-grass')
  patch(4,.1,'spt-track-rubber')
  patch(4,6,'palm-frond-light',false)
  patch(8,.1,'spt-track-grass')
  patch(8,9,'tb-roof-dark')
  const {data}=atlas.finish().bounce.image
  const sample=x=>Array.from(data.slice(4*(308+x+248*512),4*(309+x+248*512)))
  assert.deepEqual(sample(0),[0,255,0,0])
  assert.deepEqual(sample(4),[255,0,0,255])
  assert.deepEqual(sample(8),[0,0,255,0])
})

test('a gust arrives downstream after distance divided by front speed',async()=>{
  const {gustAt,frontSpeed,dx,dz}=await import('./breeze.js')
  assert.ok(Math.abs(Math.hypot(dx,dz)-1)<1e-8)
  let min=1,max=0
  for(let i=0;i<480;i++){
    const t=i/24,up=gustAt(93,-86,t)
    const downstream=gustAt(93+24*dx,-86+24*dz,t+24/frontSpeed)
    assert.ok(Math.abs(downstream-up)<1e-10)
    min=Math.min(min,up);max=Math.max(max,up)
  }
  assert.ok(max>.8&&min<.21&&min>=0&&max<=1)
})

test('the flag hoist stays pinned, the fly moves and each weft retains its length',async()=>{
  const {flagShape}=await import('./airborne.js')
  const g=new T.PlaneGeometry(2.4,1.6,64,24)
  const point=k=>new T.Vector3().fromBufferAttribute(g.attributes.position,k)
  flagShape(g,0)
  const pinned=point(0),tip=point(64)
  flagShape(g,1.4)
  assert.ok(pinned.distanceTo(point(0))<1e-6&&tip.distanceTo(point(64))>.05)
  for(let j=0;j<25;j++){
    const start=65*j
    let length=0
    for(let k=start;k<start+64;k++)length+=point(k).distanceTo(point(k+1))
    assert.ok(Math.abs(length-2.4)<1e-5)
  }
})

test('a loaded crown releases powder in a gust, and switching to clear removes it',async()=>{
  const {airborne}=await import('./airborne.js')
  const {airTime}=await import('./breeze.js')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const site=new T.Vector3(0,4,0)
  const space={releaseSites:[site],floor:()=>null,loose:[]}
  const weather={snow:{value:1},flakes:{value:1}}
  const litter={geo:new T.PlaneGeometry(),mat:new T.MeshBasicMaterial()}
  const frame=airborne(scene,space,weather,camera,litter,()=>.1)
  const powder=scene.getObjectByName('树冠 · 风落粉雪')
  const start=airTime.value
  try{
    frame(0)
    assert.equal(powder.count,0)
    for(let i=0;i<80&&!powder.count;i++){airTime.value+=1/24;frame(1/24)}
    assert.ok(powder.count>0)
    weather.snow.value=0
    frame(1/24)
    assert.equal(powder.count,0)
  }finally{airTime.value=start}
})
