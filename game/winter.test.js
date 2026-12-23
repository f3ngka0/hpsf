import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {snowAtlas,surfaceKind} from './snowfield.js'
import {winterTime} from './winter.js'
import {player} from './player.js'

test('snow begins in sunlight, accumulates, then reveals the unlit tree',()=>{
  const sun=winterTime(0),first=winterTime(5),day=winterTime(33),night=winterTime(63)
  assert.ok(Object.values(sun).every(v=>v===0))
  assert.equal(first.flakes,1)
  assert.equal(first.snow,0)
  assert.equal(day.reveal,1)
  assert.equal(day.night,0)
  assert.equal(day.treeLight,0)
  assert.equal(night.flakes,3)
  assert.equal(night.treeLight,1)
  let previous=sun
  for(let i=1;i<=640;i++){
    const a=winterTime(i/10)
    for(const key of Object.keys(a))assert.ok(a[key]>=previous[key]&&a[key]<=(key==='flakes'?3:1))
    assert.ok(a.windows>=a.garlands&&a.garlands>=a.eaves&&a.eaves>=a.treeLight)
    assert.ok(a.snow>=a.reveal)
    previous=a
  }
})

test('top-down raster respects real triangle boundaries and porous foliage',()=>{
  const field=snowAtlas(512)
  const square=(y,name)=>field.sample([0,y,0,10,y,0,0,y,10,10,y,10],[0,1,2,2,1,3],name,true)
  square(.06,'ground-corridor-concrete')
  field.sample([0,6,0,4,6,0,0,6,4],[0,1,2],'tb-roof-dark',true)
  field.sample([0,12,0,10,12,0,0,12,10],[0,1,2],'palm-frond-light',false)
  square(-2,'lake-bed')
  const data=field.finish().image.data
  const at=(x,z)=>4*((308+x)+512*(248+z))
  const h=k=>(data[k]*256+data[k+1])/512-8
  assert.equal(h(at(0,0)),6)
  assert.ok(Math.abs(h(at(3,3))-.06)<.002)
  assert.equal(data[at(3,3)+3],96)
  assert.ok(data[at(5,5)+2]>data[at(9,5)+2])
})

test('shore ice, bridge, field and planter have distinct responses',()=>{
  assert.deepEqual(['lake-water','lake-concrete','spt-track-grass','hedge-dwarf-green','tb-roof-dark','palm-frond-mid'].map(surfaceKind),
    ['lake','path','field','bush','ledge','leaf'])
})

test('winter walk and observer presets leave the scene free of avatars',()=>{
  const scene=new T.Scene(),cam=new T.PerspectiveCamera()
  const space={cast:()=>null,floor:(x,z)=>({point:new T.Vector3(x,.06,z),surface:'concrete',face:{normal:new T.Vector3(0,1,0)}})}
  const a=player(scene,cam,[],space,{step(){}})
  a.update(.02)
  assert.ok(Math.abs(cam.position.y-1.68)<.001)
  a.frame([5,10,3],[5,1,3])
  a.update(.02)
  assert.equal(a.fly,true)
  assert.equal(cam.position.y,10)
  assert.equal(scene.children.length,0)
})

test('tree sits on the top of the turf midway between both goal lines',async()=>{
  const {treeSite}=await import('./fir.js')
  assert.deepEqual(treeSite,[(-41.5+48.5)/2,.139+.052/2,(-127.5-40.5)/2])
})

test('training-building room boundaries fall outside every glass pane',async()=>{
  const {bays}=await import('./training-glass.js')
  function panes({start,pitch},centers,halfWidth){
    for(const [i,c] of centers.entries())for(const edge of [c-halfWidth,c+halfWidth]){
      assert.equal(Math.floor((edge-start)/pitch),i)
    }
  }
  panes(bays.east,Array.from({length:8},(_,i)=>-139.15+i*4.5),1.7)
  panes(bays.westNorth,[-137,-133,-129],1.475)
  panes(bays.westSouth,[-116,-112,-108],1.475)
  panes(bays.clerestory,[118.45,121.35,124.25,127.15],.65)
})

test('giant spruce grows from midfield with the star and gifts in the opening frame',async()=>{
  const {christmasTree,treeHeight,treeSite,baseRadius}=await import('./fir.js')
  const {uniform}=await import('three/tsl')
  const scene=new T.Scene()
  const state={treeLight:uniform(0),reveal:uniform(0),night:uniform(0)}
  const {treeRadiance}=await import('./tree-light.js')
  state.radiance=treeRadiance(state.treeLight)
  const tick=christmasTree(scene,new T.Texture(),state)
  // Verify the real emitter layout, including propagation to the outer
  // track. Ground irradiance must peak beyond the low hanging boughs.
  const {probe}=state.radiance
  const ground=(x,phase=1)=>probe(x,0,0,phase,1)+.135*probe(x,0,0,phase)
  assert.equal(ground(12,0),0)
  assert.ok(ground(12)>ground(0))
  assert.ok(ground(15)>ground(30)&&ground(30)>ground(42)&&ground(42)>.1)
  assert.ok(ground(36,.28)>0&&ground(36,.28)<ground(36,.74))
  assert.ok(probe(47,9,0,1,0)<0&&probe(-47,9,0,1,0)>0)
  assert.equal(ground(99),0)
  const tree=scene.children[0],spark=scene.getObjectByName('星尘')
  tick(.016)
  assert.equal(tree.visible,false)
  state.reveal.value=.5
  tick(.016)
  assert.equal(tree.visible,true)
  assert.ok(spark.count>0)
  state.reveal.value=1
  tick(.016)
  assert.equal(spark.count,0)
  const star=scene.getObjectByName('八芒星')
  star.computeBoundingBox()
  assert.ok(Math.abs(star.boundingBox.max.y-treeHeight)<.001)
  assert.equal(treeHeight,36)
  const groundRing=tree.children.find(o=>o.geometry.parameters?.radius>baseRadius)
  groundRing.computeBoundingBox()
  assert.ok(groundRing.boundingBox.min.y>=0&&groundRing.boundingBox.min.y<.02)
  const count=name=>tree.children.filter(o=>o.name===name).reduce((sum,o)=>sum+o.count,0)
  assert.ok(count('云杉 · 承雪枝')>850&&count('微光灯珠')>7000)
  assert.ok(count('金红挂球')>300&&count('松果')>50)
  const camera=new T.PerspectiveCamera(55,16/9,.12,1100)
  camera.position.set(-32.3,5.3,-61.6)
  camera.lookAt(treeSite[0],15.9,treeSite[2])
  camera.updateMatrixWorld()
  for(const obj of [star,groundRing]){
    const bounds=obj.boundingBox.clone().translate(tree.position)
    for(const pt of [bounds.min,bounds.max]){
      pt.project(camera)
      assert.ok(Math.abs(pt.x)<1&&Math.abs(pt.y)<1)
    }
  }
  state.treeLight.value=1
  tick(.016)
  assert.ok(spark.count>0&&scene.children[1].intensity>0)
})

test('laden boughs sag more than lightly dusted boughs of the same length',async()=>{
  const {bough}=await import('./spruce.js')
  const {random}=await import('./world.js')
  const light=bough(7.2,.19,random(23)),heavy=bough(7.2,.84,random(23))
  assert.equal(light.spine(0),heavy.spine(0))
  assert.ok(heavy.spine(.84)<light.spine(.84)-.3)
  const attrs=heavy.geometry.attributes
  assert.equal(attrs.position.count,attrs.uv.count)
  assert.ok(attrs.position.array.every(Number.isFinite))
})

test('snow respects the six-lane oval, grass sectors and goal braces',async()=>{
  const {pitchSample:sample}=await import('./pitch-snow.js')
  assert.equal(sample(3.5,-84).support,.165)
  assert.equal(sample(-55,-88).support,.159)
  assert.equal(sample(-55,-84).support,.125)
  const mean=z=>Array.from({length:81},(_,i)=>sample(i-37,z).depth).reduce((a,b)=>a+b)/81
  assert.ok(mean(-47.3)<mean(-44))
  assert.ok(mean(-44)<mean(-58))
  assert.ok(mean(-41.1)>mean(-44)+.06)
  assert.ok(mean(-48.1)>mean(-58))
  assert.ok(mean(-40.5)<0)
  for(const sign of [-1,1]){
    const goal=3.5+45*sign
    assert.ok(sample(goal+sign*36.71,-84).packing>.4)
    for(const z of [-87.66,-80.34]){
      assert.ok(sample(goal,z).depth>.23)
      assert.ok(sample(goal+1.72*sign,z).depth>.19)
    }
  }
})

test('snow mesh stays hidden before accumulation and faces upwards on both curves',async()=>{
  const {uniform}=await import('three/tsl')
  const {pitchSnow}=await import('./pitch-snow.js')
  const scene=new T.Scene(),snow=uniform(0),reveal=uniform(0)
  let ground=false
  const update=pitchSnow(scene,new T.Texture(),{snow,reveal,radiance:{attach(m,value){ground=value}}})
  update()
  const mesh=scene.children[0]
  assert.equal(mesh.visible,false)
  snow.value=1
  update()
  assert.ok(mesh.visible&&mesh.receiveShadow&&ground)
  const {position,normal,snowBed}=mesh.geometry.attributes
  assert.equal(position.count,snowBed.count)
  assert.ok(position.array.every(Number.isFinite))
  assert.ok(mesh.geometry.index.array.every(i=>normal.getY(i)>0&&snowBed.getX(i)>.12))
})

test('alternating footprints retain depressed soles and raised snow lips',async()=>{
  const {soleMap}=await import('./pitch-snow.js')
  const {width,height,data}=soleMap().image
  const centres=[]
  for(let j=0;j<22;j++){
    let weight=0,centre=0,rim=0
    for(let y=0;y<height;y++)for(let x=Math.floor(j*width/22);x<(j+1)*width/22;x++){
      const p=(x+y*width)*4
      weight+=data[p+2]
      centre+=data[p+2]*y
      rim+=data[p+3]
    }
    assert.ok(weight>0&&rim>0)
    centres.push(centre/weight)
  }
  for(let i=1;i<centres.length;i++)assert.ok((centres[i]-centres[i-1])*(i%2?1:-1)>0)
})

test('snowflakes clip transparent corners and leave no depth when stopped',async()=>{
  const {snowfall}=await import('./drifts.js')
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const state={flakes:{value:3},treeLight:{value:0},windows:{value:0}}
  const frame=snowfall(scene,camera,state,new T.DataTexture(new Uint8Array(64*64*4),64,64))
  frame(.016)
  assert.equal(scene.children.length,3)
  for(const mesh of scene.children){
    assert.ok(mesh.count>0&&mesh.visible)
    assert.equal(mesh.material.depthWrite,false)
    assert.ok(mesh.material.alphaTest>0&&!mesh.material.mrtNode)
  }
  state.flakes.value=0
  frame(.016)
  assert.ok(scene.children.every(o=>!o.visible&&o.count===0))
})

test('rail snow follows original chords and east loops meet north rail',async()=>{
  const {railPaths}=await import('./perimeter.js')
  const {west,north,east}=railPaths()
  assert.deepEqual([west.length,north.length,east.length],[27,11,32])
  assert.deepEqual(west.at(-1),north[0])
  assert.deepEqual(north.at(-1),east[0])
  for(const [x,z] of east)assert.ok(Math.abs(Math.hypot(x-48.5,z+84)-43.95)<1e-6)
})

test('snow caps sit on the actual treads, three flag tiers and four seats',async()=>{
  const {perimeter}=await import('./perimeter.js')
  const base=[],points=[],idx=[]
  perimeter({bank(){},line(){},ring(){},base,points,idx})
  assert.equal(points.length,base.length*3)
  assert.ok(points.every(Number.isFinite)&&idx.every(k=>k>=0&&k<base.length))
  for(const y of [.33,.52,.72,.51])assert.ok(base.includes(y))
  for(let i=0;i<6;i++){
    const y=.14+.91*(i+1)/6
    for(const sign of [-1,1])assert.ok(base.some((h,j)=>h===y&&sign*points[j*3]>0&&points[j*3+1]>h+.02))
  }
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
    assert.ok((points[b+2]-points[a+2])*(points[c]-points[a])>(points[b]-points[a])*(points[c+2]-points[a+2]))
  }
})

test('verge snow fills thin overhead shadows but respects broad roofs',async()=>{
  const {vergeMap}=await import('./snowfield.js')
  const data=new Uint8Array(512*512*4)
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
    if(i===0)data[4*(308+i+512*(120+j))]=22
    data[4*(318+i+512*(120+j))]=22
  }
  const field=vergeMap(new T.DataTexture(data,512,512)).image
  assert.equal(field.data[128+20*field.width],255)
  assert.equal(field.data[138+20*field.width],0)
})

test('rail and gutter snow face the sky when using grain normals',async()=>{
  const {drifts}=await import('./drifts.js')
  const {uniform}=await import('three/tsl')
  const snow=uniform(0),scene=new T.Scene()
  const update=drifts(scene,new T.Texture(),{snow,radiance:{attach(){}}})
  update()
  const layer=scene.children[0]
  assert.equal(layer.visible,false)
  snow.value=1
  update()
  assert.ok(layer.visible)
  const {position,normal,support}=layer.geometry.attributes
  let checked=0
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i)
    if(Math.abs(z+127.95)>.025&&Math.abs(z+40.446)>.077)continue
    if(position.getY(i)-support.getX(i)<.02)continue
    assert.ok(normal.getY(i)>0)
    checked++
  }
  assert.ok(checked>1000)
})

test('paired roof triangles preserve pitch, reject walls, underside and duplicate surfaces',async()=>{
  const {roofCollector,roofCaps}=await import('./roof-snow.js')
  const r=roofCollector()
  const p=[0,12,0,0,12,4,8,13,0,8,13,4]
  const triangles=[0,1,2,2,1,3]
  r.sample(p,[0,1,2],'ne-art-red-roof',true)
  r.sample(p,[0,2,1,2,3,1],'ne-art-red-roof',true)
  r.sample(p,triangles,'tb-window',true)
  assert.equal(r.panels.length,0)
  for(let i=0;i<2;i++)r.sample(p,triangles,'ne-art-red-roof',true)
  assert.equal(r.panels.length,1)
  const g={base:[],points:[],idx:[]}
  const atlas=new T.DataTexture(new Uint8Array(4),1,1)
  assert.equal(roofCaps(r.panels,atlas,g).roof,1)
  assert.ok(g.base.every((y,i)=>Math.abs(12+g.points[i*3]/8-y)<1e-6))
  assert.ok(g.base.some((y,i)=>g.points[i*3+1]>y+.1))
  atlas.image.data[0]=60
  assert.equal(roofCaps(r.panels,atlas,g).roof,0)
})

test('AC cabinet snow omits the narrow ceiling fixtures sharing its material',async()=>{
  const {roofCollector}=await import('./roof-snow.js')
  const r=roofCollector()
  for(const width of [.69,.8])r.sample([0,4,0,0,4,.35,width,4,0,width,4,.35],[0,1,2,2,1,3],'tb-ac-white',true)
  assert.deepEqual(r.panels.map(p=>p.type),['unit'])
})

test('dormitory brows and roof drifts have upward normals',async()=>{
  const {dormBrows,roofCollector,roofCaps}=await import('./roof-snow.js')
  const g={base:[],points:[],idx:[]},r=roofCollector()
  r.sample([0,5,0,0,5,1,2,5,0,2,5,1],[0,1,2,2,1,3],'tb-roof-dark',true)
  roofCaps(r.panels,new T.DataTexture(new Uint8Array(4),1,1),g)
  dormBrows(g)
  for(let i=0;i<g.idx.length;i+=3){
    const a=g.idx[i]*3,b=g.idx[i+1]*3,c=g.idx[i+2]*3,p=g.points
    assert.ok((p[b+2]-p[a+2])*(p[c]-p[a])>(p[b]-p[a])*(p[c+2]-p[a+2]))
  }
})

test('icicle growth is anchored to three canopy edges',async()=>{
  const {icicleGeometry}=await import('./icicles.js')
  const {random}=await import('./world.js')
  const {position,anchor}=icicleGeometry(random(5408)).attributes
  assert.equal(new Set(anchor.array).size,3)
  assert.ok(anchor.array.every((y,i)=>y>=position.getY(i)&&y-position.getY(i)<.59))
})
 
test('royal palm leaflets have fixed roots, flexible tips and loaded ridges',async()=>{
  const {palmCrown}=await import('./branch-snow.js')
  const anchors=[],g=palmCrown(6,anchors)
  const {frond,position}=g.attributes
  assert.equal(position.count,34*(24*7+44*15))
  assert.equal(frond.count,position.count)
  assert.equal(frond.getX(0),0)
  assert.ok(frond.getX(23*7)>.25)
  assert.ok(frond.getZ(1)>0)
  assert.equal(frond.getZ(4),0)
  assert.ok(anchors.length>=4)
  g.computeBoundingBox()
  assert.ok(g.boundingBox.containsPoint(new T.Vector3(110.45,15.2,-82.52)))
})

test('the stage pine has twenty whorls, with bare twigs in clear weather',async()=>{
  const {whorls}=await import('./branch-snow.js')
  const {bough}=await import('./spruce.js')
  const branches=whorls()
  assert.equal(new Set(branches.map(b=>b.y)).size,20)
  assert.equal(branches.length,140)
  const {position,mantle,color}=bough(2.1,.8,()=>.45,true).geometry.attributes
  assert.equal(mantle.count,position.count)
  let expanded=0
  for(let i=0;i<position.count;i++){
    assert.ok(color.getZ(i)<.5)
    if(mantle.getW(i)>.5)expanded++
  }
  assert.ok(expanded>50)
})

test('branch powder stops when flakes are disabled and resets in sunshine',async()=>{
  const {branchSnow}=await import('./branch-snow.js')
  const {uniform}=await import('three/tsl')
  const scene=new T.Scene(),snow=uniform(1),flakes=uniform(2)
  const tick=branchSnow(scene,{snow,flakes},()=>{})
  const burst=scene.getObjectByName('王棕 · 抖落的雪粒')
  tick(.18)
  assert.ok(burst.visible&&burst.count>0)
  flakes.value=0
  tick(.016)
  assert.equal(burst.count,0)
  flakes.value=3
  snow.value=0
  tick(.016)
  assert.equal(burst.visible,false)
  assert.equal(scene.children.filter(o=>o.name.startsWith('舞台 · 南洋杉')).reduce((n,m)=>n+m.count,0),140)
})

test('water distance ignores an overhead bridge without removing its snow shadow',()=>{
  const atlas=snowAtlas(512)
  const rect=(name,x,w,y)=>atlas.sample([x,y,0,x+w,y,0,x,y,20,x+w,y,20],[0,1,2,2,1,3],name,true)
  rect('lake-water',0,20,-1.85)
  rect('bridge-deck',9,2,1)
  const map=atlas.finish(),{map:shore,w}=map.shore
  assert.equal(shore.image.data[11*w+11],50)
  assert.equal(shore.image.data[11*w+1],5)
  assert.equal(shore.image.data[11*w],0)
  assert.equal(map.image.data[4*(318+258*512)],18)
})

test('drive clearance follows bends and excludes pedestrian paths and bridges',async()=>{
  const {roadDistances}=await import('./winter-routes.js')
  const route={points:[[0,0],[0,10],[10,10]],width:6,kind:'road'}
  const at=(data,x,z)=>data[((248+z)*512+308+x)*2+1]
  const data=roadDistances([route],512).image.data
  assert.equal(at(data,0,4),80)
  assert.equal(at(data,4,10),80)
  assert.ok(at(data,-1,10)>at(data,-2,10))
  assert.equal(at(data,3,4),0)
  for(const kind of ['path','masonry-bridge'])
    assert.equal(at(roadDistances([{...route,kind}],512).image.data,0,4),0)
})

test('a vertical revetment inside an overlapping water mesh anchors the ice',()=>{
  for(const first of [true,false]){
    const atlas=snowAtlas(512)
    const wall=()=>atlas.sample([8,-2,0,8,0,0,8,-2,20,8,0,20],[0,1,2,2,1,3],'lake-brick-rev',true)
    if(first)wall()
    atlas.sample([0,-1.85,0,20,-1.85,0,0,-1.85,20,20,-1.85,20],[0,1,2,2,1,3],'lake-water',true)
    if(!first)wall()
    const {map,w}=atlas.finish().shore
    assert.equal(map.image.data[11*w+9],0)
    assert.equal(map.image.data[11*w+10],5)
  }
})

test('road wear and shoreline build complete winter material graphs',async()=>{
  const {roadSnow,iceFinish,roadDistances}=await import('./winter-routes.js')
  const {positionWorld,uniform,vec3}=await import('three/tsl')
  const noise=new T.Texture(),v=uniform(.5),rgb=vec3(v)
  const road=roadSnow(roadDistances([],8),positionWorld,noise,v,v,v,v,rgb,v,v)
  assert.ok(road.weight.isNode&&road.slush.isNode&&road.wet.isNode)
  const mat={normalNode:rgb}
  const ice=iceFinish(mat,{map:noise,scale:1,x:0,z:0,w:8,h:8},positionWorld,noise,v,v,v,rgb,v,rgb)
  assert.ok(ice.reflection.isNode&&ice.tint.isNode&&mat.normalNode.isNode)
})

test('branches do not punch solid roof silhouettes into pavement snow',()=>{
  const atlas=snowAtlas(256)
  for(const [y,name] of [[0,'ground-concrete'],[5,'tree-cen-bark-d']]){
    atlas.sample([-10,y,-10,10,y,-10,0,y,10],[0,1,2],name,true)
  }
  const {data}=atlas.finish().image
  const i=4*(154+124*256)
  assert.equal(data[i]*256+data[i+1],8*512)
  assert.equal(data[i+3],40)
})
