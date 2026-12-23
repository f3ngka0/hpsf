import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import * as T from 'three/webgpu'
import {MeshoptDecoder} from './node_modules/three/examples/jsm/libs/meshopt_decoder.module.js'
import {ROOF_MATERIALS,ROOF_EXCLUSIONS,SNOW_PROFILES,roofStyle,roofCollector,roofCaps,dormBrows} from './roof-snow.js'

const TRI=[0,1,2,2,1,3]
const ALT=[0,1,3,0,3,2]
const FLIP=[0,2,1,2,3,1]

// A sloped, optionally rotated rectangular roof.  The first diagonal is the
// right-angle pair consumed by the legacy-compatible collector.
function quad({x=0,y=8,z=0,w=4,d=3,riseX=0,riseZ=0,yaw=0,flip=false,alternate=false}={}){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const p=[[0,0,0],[0,riseZ,d],[w,riseX,0],[w,riseX+riseZ,d]]
    .flatMap(([px,py,pz])=>[x+px*c+pz*s,y+py,z-px*s+pz*c])
  return {p:new Float32Array(p),idx:flip?FLIP:alternate?ALT:TRI}
}

// A non-rectangular fan roof (ten triangular faces around one apex).  None of
// its faces is a right triangle, so it must take the generic-surface path.
function fan({radius=5,height=2.2,sides=10,x=0,y=4,z=0}={}){
  const p=[]
  for(let i=0;i<sides;i++){
    const a=-i*2*Math.PI/sides
    p.push(x+radius*Math.cos(a),y,z+radius*Math.sin(a))
  }
  p.push(x,y+height,z)
  const idx=[]
  for(let i=0;i<sides;i++)idx.push(i,(i+1)%sides,sides)
  return {p:new Float32Array(p),idx}
}

function assertUpward(g,label='cap'){
  const {base,points,idx}=g
  assert.ok(base.every(Number.isFinite)&&points.every(Number.isFinite),`${label}: non-finite vertex`)
  assert.ok(idx.every(i=>Number.isInteger(i)&&i>=0&&i<base.length),`${label}: index out of range`)
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
    const ny=(points[b+2]-points[a+2])*(points[c]-points[a])-(points[b]-points[a])*(points[c+2]-points[a+2])
    assert.ok(ny>1e-9,`${label}: triangle ${i/3} faces down or is degenerate`)
  }
}

function thickness(g){
  const h=[]
  for(let i=0;i<g.base.length;i++)h.push(g.points[i*3+1]-g.base[i])
  return h
}

function nearest(g,x,z){
  let best=0,bd=Infinity
  for(let i=0;i<g.base.length;i++){
    const u=g.points[i*3]-x,v=g.points[i*3+2]-z,d=u*u+v*v
    if(d<bd){bd=d;best=i}
  }
  return {h:g.points[best*3+1]-g.base[best],y:g.points[best*3+1],x:g.points[best*3],z:g.points[best*3+2]}
}

function emptyAtlas(){return {image:{data:new Uint8Array(512*512*4),width:512,height:512}}}
function setHeight(atlas,x,z,h){
  const {data,width}=atlas.image
  const i=Math.floor((x+308)*width/512),j=Math.floor((z+248)*width/512)
  if(i<0||i>=width||j<0||j>=512)return
  const q=Math.round((h+8)*512),k=(i+width*j)*4
  data[k]=Math.floor(q/256);data[k+1]=q%256;data[k+2]=0;data[k+3]=255
}
function wallAtlas(){
  const a=emptyAtlas()
  for(let i=0;i<512;i++)for(let j=0;j<512;j++){
    const x=i-308,z=j-248
    // Parapet immediately outside the +X edge, deliberately not over the roof.
    if(x>=4&&x<=5&&z>=-1&&z<=4)setHeight(a,x,z,14)
  }
  return a
}
function occludedAtlas(){
  const a=emptyAtlas()
  for(let i=0;i<512;i++)for(let j=0;j<512;j++){
    const x=i-308,z=j-248
    if(x>=-1&&x<=5&&z>=-1&&z<=4)setHeight(a,x,z,14)
  }
  return a
}

function assertCleanGenericSurface(g,label){
  const n=g.xs.length,edges=new Map()
  assert.equal(g.xs.length,g.ys.length);assert.equal(g.xs.length,g.zs.length)
  assert.equal(g.dist.length,n)
  for(let i=0;i<g.inds.length;i+=3){
    const [a,b,c]=[g.inds[i],g.inds[i+1],g.inds[i+2]]
    assert.ok(a!==b&&b!==c&&a!==c,`${label}: collapsed generic triangle`)
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const k=u<v?u*n+v:v*n+u
      edges.set(k,(edges.get(k)||0)+1)
    }
  }
  const boundary=new Set()
  for(const [k,count] of edges){
    assert.ok(count===1||count===2,`${label}: non-manifold edge shared ${count} times`)
    if(count===1){const a=Math.floor(k/n),b=k%n;boundary.add(a);boundary.add(b)}
  }
  assert.ok(boundary.size>=3,`${label}: no open eave boundary`)
  for(let i=0;i<n;i++){
    if(boundary.has(i))assert.equal(g.dist[i],0,`${label}: open rim was not seeded`)
    else assert.ok(g.dist[i]>0&&Number.isFinite(g.dist[i]),`${label}: interior seam acted as an eave`)
  }
}

test('roof policy is explicit: whitelist styles, blacklist traps, differentiated snow profiles',()=>{
  const styles=new Set(['flat','clay','glazed','pavilion','metal','awning'])
  assert.equal(Object.keys(ROOF_MATERIALS).length,42)
  for(const [name,style] of Object.entries(ROOF_MATERIALS)){
    assert.ok(styles.has(style),`${name}: unknown style ${style}`)
    assert.ok(SNOW_PROFILES[style],`${name}: missing snow profile`)
    assert.equal(roofStyle(name),style)
  }
  for(const name of ROOF_EXCLUSIONS)assert.equal(roofStyle(name),null,`${name} must stay excluded`)
  for(const name of ['campus-edge-roof','campus-edge-tile','cen-office-redgranite','spt-stage-ceil',
    'zl-clay','zl-red-tile','zl-lib-white','zl-mint','zl-pane','glaze-red','glaze-gold','glaze-green',
    'avenue-ridge','ave-ridge','ec-red-ridge','wc-paifang-ridge','drm-plaster-wall','drm-cap-brown',
    'drm-shed-wall','ne-clay','sou-comp-step','lake-soffit-white'])assert.equal(roofStyle(name),null,name)
  assert.equal(roofStyle('some-new-roof'),null,'unknown names must not fall through a regex')
  for(const name of ['tianhan-roof','music-roof','hefeng-roof','bianzhou-roof','dongpo-roof','wc-paifang-roof',
    'zl-lib-roof','t1-aged-tile','ntd-roof-grey','eg-nbr-awning','spt-gym-roof'])assert.ok(roofStyle(name),name)

  const p=SNOW_PROFILES
  assert.ok(p.flat.depth>p.clay.depth&&p.clay.depth>p.pavilion.depth&&p.pavilion.depth>p.glazed.depth)
  assert.ok(p.glazed.depth>p.metal.depth&&p.metal.depth>p.awning.depth)
  assert.ok(p.flat.bank&&p.flat.slide===0&&p.flat.roll===0)
  for(const style of ['clay','glazed','pavilion'])assert.ok(p[style].slide>0&&p[style].roll>0,style)
  assert.ok(p.clay.roll>p.glazed.roll&&p.glazed.roll>p.metal.roll&&p.metal.roll>p.awning.roll)
  assert.ok(p.clay.slide>p.metal.slide&&p.metal.slide>p.awning.slide&&p.awning.roll===0)
  assert.ok(p.metal.depth<p.glazed.depth&&p.awning.depth<p.glazed.depth,'glass/metal canopies stay thin')
})

test('collector pairs upward triangles once, rejects walls/undersides/non-solid and survives alternate diagonals',()=>{
  const name='ne-art-red-roof',r=roofCollector()
  const low=quad({y:.4,w:4,d:3})
  r.sample(low.p,low.idx,name,true)
  const wall=new Float32Array([0,5,0,0,8,0,4,5,0,4,8,0]) // X-Y plane, horizontal normal
  r.sample(wall,TRI,name,true)
  const under=quad({riseX:1,w:4,d:3,flip:true})
  r.sample(under.p,under.idx,name,true)
  const opaque=quad({y:8});r.sample(opaque.p,opaque.idx,name,false)
  const excluded=quad({y:8});r.sample(excluded.p,excluded.idx,'campus-edge-roof',true)
  const window=quad({y:8});r.sample(window.p,window.idx,'tb-window',true)
  assert.equal(r.panels.length,0)

  const q=quad({riseX:1.2,yaw:.38,w:4,d:3})
  for(let i=0;i<2;i++)r.sample(q.p,q.idx,name,true)
  r.sample(q.p,quad({riseX:1.2,yaw:.38,flip:true}).idx,name,true)
  assert.equal(r.panels.length,1,'same triangles or their backside must not duplicate')

  // Same quad, opposite diagonal: different source triangles, same snow panel.
  const alt=quad({riseX:1.2,yaw:.38,w:4,d:3,alternate:true})
  r.sample(alt.p,alt.idx,name,true)
  assert.equal(r.panels.length,1,'coplanar re-triangulation must not duplicate the cap')
  const panel=r.panels[0]
  assert.equal(panel.type,'roof');assert.equal(panel.style,'clay')
  assert.ok(panel.ny>.9&&panel.ny<1)
  assert.ok(Math.abs(panel.u.length()+panel.v.length()-(3+Math.hypot(4,1.2)))<1e-4,'pitch length must be preserved')
})

test('sloped roofs of every style carry raised, upward, non-white-texture snow',()=>{
  const reps=[['wc-flat-roof','flat'],['wc-clay-roof','clay'],['ec-red-glazed-tile','glazed'],
    ['bianzhou-roof','pavilion'],['spt-gym-roof','metal'],['eg-nbr-awning','awning']]
  const metrics={}
  for(const [name,style] of reps){
    const r=roofCollector(),q=quad({riseX:1.2,yaw:.24,alternate:true})
    r.sample(q.p,q.idx,name,true)
    assert.equal(r.panels.length,1);assert.equal(r.panels[0].style,style)
    const out={base:[],points:[],idx:[]}
    const counts=roofCaps(r.panels,emptyAtlas(),out)
    assert.equal(counts[r.panels[0].type],1)
    assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),1)
    assertUpward(out,name)
    const h=thickness(out),maxH=Math.max(...h),minH=Math.min(...h),centre=nearest(out,2,1.5)
    assert.ok(minH<-.004,`${name}: eave should curve down below its own base`)
    assert.ok(maxH>.04&&centre.h>.035,`${name}: cap lacks real thickness`)
    metrics[style]={max:maxH,centre:centre.h}
  }
  assert.ok(metrics.flat.centre>metrics.clay.centre*1.08,'deep flat-roof snow')
  assert.ok(metrics.clay.centre>metrics.metal.centre*1.2,'clay holds much more than metal')
  assert.ok(metrics.pavilion.centre>metrics.metal.centre*1.15,'pavilion snow exceeds flush metal')
  assert.ok(metrics.flat.centre>metrics.awning.centre*1.5,'awning is a thin, clinging layer')
  assert.ok(metrics.metal.max>metrics.metal.centre,'texture/banking still perturbs the metal cap')
})

test('pitch sheds clay/glazed/pavilion/metal/awning snow, flat roofs bank at a parapet, atlas still occludes',()=>{
  for(const name of ['wc-clay-roof','ec-red-glazed-tile','bianzhou-roof','spt-gym-roof','eg-nbr-awning']){
    const take=riseX=>{
      const r=roofCollector(),q=quad({riseX});r.sample(q.p,q.idx,name,true)
      const out={base:[],points:[],idx:[]};roofCaps(r.panels,emptyAtlas(),out);return out
    }
    const flat=take(0),steep=take(2)
    const a=nearest(flat,2,1.5),b=nearest(steep,2,1.5)
    assert.ok(b.h<a.h,`${name}: steep slope must shed snow (${b.h} vs ${a.h})`)
    assert.ok(b.h>a.h*.9,`${name}: slope response should be graduated, not vanish`)
  }

  const flatCollector=()=>{
    const r=roofCollector(),q=quad({y:10});r.sample(q.p,q.idx,'wc-flat-roof',true);return r
  }
  const plain={base:[],points:[],idx:[]}
  assert.equal(roofCaps(flatCollector().panels,emptyAtlas(),plain).roof,1)
  const plainH=thickness(plain),range=Math.max(...plainH)-Math.min(...plainH)
  assert.ok(range>.018,'roof texture noise must vary cap height')

  const banked={base:[],points:[],idx:[]}
  assert.equal(roofCaps(flatCollector().panels,wallAtlas(),banked).roof,1)
  const bankH=thickness(banked),plainMax=Math.max(...plainH),bankMax=Math.max(...bankH)
  assert.ok(bankMax>plainMax*1.2,'parapet wall must build a thicker lee snow bank')
  const top=bankH.indexOf(bankMax)
  assert.ok(banked.points[top*3]>3.3,'the deepest bank should sit beside the +X parapet')

  const hidden={base:[],points:[],idx:[]}
  const counts=roofCaps(flatCollector().panels,occludedAtlas(),hidden)
  assert.equal(counts.roof,0,'a completely snow-covered roof is already represented by the atlas')
  assert.equal(hidden.base.length,0)
})

test('non-rectangular pavilion and round-sector roofs use conforming generic caps',()=>{
  const cases=[['wc-paifang-roof','pavilion'],['dongpo-roof','pavilion'],['tianhan-roof','pavilion'],
    ['music-roof','pavilion'],['hefeng-roof','pavilion'],['sou-roof-flat','flat']]
  for(const [name,style] of cases){
    const r=roofCollector(),f=fan({height:style==='flat'?0:2.2})
    r.sample(f.p,f.idx,name,true)
    assert.equal(r.panels.length,1,`${name}: fan component was not retained`)
    const p=r.panels[0]
    assert.equal(p.type,'roof');assert.equal(p.style,style);assert.ok(p.generic,`${name}: expected generic surface`)
    assertCleanGenericSurface(p.generic,name)
    const out={base:[],points:[],idx:[]}
    assert.equal(roofCaps(r.panels,emptyAtlas(),out).roof,1)
    assert.equal(out.base.length,p.generic.xs.length)
    assertUpward(out,name)
    const h=thickness(out),maxH=Math.max(...h),minH=Math.min(...h)
    assert.ok(minH<-.004&&maxH>.04,`${name}: generic cap has no rolled solid thickness`)
  }
})

test('every remaining whitelist material yields a cap in its campus family',()=>{
  const genericOnly=new Set(['wc-paifang-roof','tianhan-roof','music-roof','hefeng-roof'])
  const families={}
  for(const [name,style] of Object.entries(ROOF_MATERIALS)){
    if(genericOnly.has(name))continue
    const r=roofCollector(),q=quad({y:9,riseX:.6})
    r.sample(q.p,q.idx,name,true)
    assert.equal(r.panels.length,1,`${name}: synthetic rectangle not collected`)
    const p=r.panels[0]
    assert.equal(p.material,name);assert.equal(p.style,style)
    const out={base:[],points:[],idx:[]}
    const counts=roofCaps(r.panels,emptyAtlas(),out)
    assert.equal(counts[p.type],1,`${name}: no ${p.type} cap generated`)
    assert.ok(out.base.length>0&&Math.max(...thickness(out))>.03,`${name}: synthetic cap has no thickness`)
    families[name.split('-')[0]]=(families[name.split('-')[0]]||0)+1
  }
  for(const family of ['wc','ec','eg','spt','tb','zl','ave','drm','sou','ntd','ne','dx','cen','t1','off','bianzhou','dongpo'])
    assert.ok(families[family]>0,`${family}: no synthesizable sample`)
  assert.equal(Object.keys(families).length,17)
})

// The full campus fixture is produced by the workspace's model tooling.  No
// renderer is needed: decode meshopt accessors, transform vertices and collect.
function readCampus(){
  const gltf=JSON.parse(fs.readFileSync(fileURLToPath(new URL('../.tmp/gltf.json',import.meta.url)),'utf8'))
  const glb=fs.readFileSync(fileURLToPath(new URL('../.tmp/campus.glb',import.meta.url)))
  let p=12,bin=null
  while(p<glb.length){
    const n=glb.readUInt32LE(p),type=glb.readUInt32LE(p+4)
    if(type===0x004E4942){bin=glb.subarray(p+8,p+8+n);break}
    p+=8+n
  }
  assert.ok(bin,'campus GLB has no binary chunk')
  const views=new Map(),cache=new Map()
  function view(index){
    let out=views.get(index);if(out)return out
    const bv=gltf.bufferViews[index],ext=bv.extensions?.EXT_meshopt_compression
    if(ext){
      const bytes=new Uint8Array(ext.count*ext.byteStride)
      MeshoptDecoder.decodeGltfBuffer(bytes,ext.count,ext.byteStride,bin.subarray(ext.byteOffset,ext.byteOffset+ext.byteLength),ext.mode,ext.filter||'NONE')
      out={bytes,stride:ext.byteStride}
    }else out={bytes:bin.subarray(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength),stride:bv.byteStride||0}
    views.set(index,out);return out
  }
  function accessor(index){
    if(cache.has(index))return cache.get(index)
    const a=gltf.accessors[index],comps={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],size={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType]
    assert.ok(comps&&size,'unexpected campus accessor layout')
    const {bytes,stride:st}=view(a.bufferView),stride=st||comps*size,base=a.byteOffset||0
    const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
    const out=comps===1?new Float64Array(a.count):Array.from({length:a.count},()=>new Array(comps))
    const norm=a.normalized
    const read=off=>{
      if(a.componentType===5126)return dv.getFloat32(off,true)
      if(a.componentType===5125)return dv.getUint32(off,true)
      if(a.componentType===5123)return dv.getUint16(off,true)/(norm?65535:1)
      if(a.componentType===5122)return dv.getInt16(off,true)/(norm?32767:1)
      if(a.componentType===5121)return dv.getUint8(off)/(norm?255:1)
      return dv.getInt8(off)/(norm?127:1)
    }
    for(let i=0;i<a.count;i++)for(let c=0;c<comps;c++){
      const v=read(base+i*stride+c*size);if(comps===1)out[i]=v;else out[i][c]=v
    }
    cache.set(index,out);return out
  }
  const parent=new Array(gltf.nodes.length).fill(-1),world=new Array(gltf.nodes.length)
  gltf.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parent[c]=i))
  function matrix(i){
    if(world[i])return world[i]
    const n=gltf.nodes[i],m=new T.Matrix4()
    if(n.matrix)m.fromArray(n.matrix)
    else m.compose(new T.Vector3().fromArray(n.translation||[0,0,0]),new T.Quaternion().fromArray(n.rotation||[0,0,0,1]),new T.Vector3().fromArray(n.scale||[1,1,1]))
    if(parent[i]>=0)m.premultiply(matrix(parent[i]))
    return world[i]=m
  }
  return {gltf,accessor,matrix,ready:MeshoptDecoder.ready}
}

const campusFiles=['../.tmp/gltf.json','../.tmp/campus.glb'].map(f=>fileURLToPath(new URL(f,import.meta.url)))
const hasCampus=campusFiles.every(f=>fs.existsSync(f))

test('full campus GLB: all 42 materials, conforming generics, finite upward snow within mesh budget',
  {skip:hasCampus?false:'campus fixture .tmp/campus.glb + .tmp/gltf.json not present',timeout:120000},async t=>{
    const C=readCampus(),gltf=C.gltf
    await C.ready
    const started=Date.now(),r=roofCollector()
    const v=new T.Vector3()
    let nodes=0,primitives=0
    for(let ni=0;ni<gltf.nodes.length;ni++){
      const n=gltf.nodes[ni];if(n.mesh==null)continue
      nodes++;const m=C.matrix(ni)
      for(const prim of gltf.meshes[n.mesh].primitives){
        primitives++
        const pos=C.accessor(prim.attributes.POSITION),indices=prim.indices!=null?C.accessor(prim.indices):pos.map((_,i)=>i)
        const p=new Float32Array(pos.length*3)
        for(let i=0;i<pos.length;i++){v.fromArray(pos[i]).applyMatrix4(m);p[3*i]=v.x;p[3*i+1]=v.y;p[3*i+2]=v.z}
        r.sample(p,indices,gltf.materials[prim.material]?.name||'?',true)
      }
    }
    const panels=r.panels,panelsMs=Date.now()-started
    const panelCounts={},styles={},materials=new Set(),generic={},rectByMaterial={}
    for(const p of panels){
      panelCounts[p.type]=(panelCounts[p.type]||0)+1
      materials.add(p.material);styles[p.style]=(styles[p.style]||0)+1
      if(p.generic){generic[p.material]=(generic[p.material]||0)+1;assertCleanGenericSurface(p.generic,p.material)}
      else rectByMaterial[p.material]=(rectByMaterial[p.material]||0)+1
    }
    assert.ok(nodes>3000&&primitives>10000,'fixture is not the full campus')
    assert.deepEqual(panelCounts,{roof:236,rim:89,unit:244,sill:537,awning:2})
    for(const name of Object.keys(ROOF_MATERIALS))assert.ok(materials.has(name),`whitelist building missing: ${name}`)
    assert.equal(materials.has(undefined),false)
    assert.equal(materials.size,53,'42 whitelist materials plus the 11 legacy AC/sill/trim materials')
    assert.deepEqual(generic,{'wc-paifang-roof':6,'dongpo-roof':1,'hefeng-roof':1,'music-roof':1,'tianhan-roof':1,'sou-roof-flat':1})
    assert.equal(rectByMaterial['off-clay-tiles'],3,'office roof contributes only its real pitched rectangles')
    for(const style of ['flat','clay','glazed','pavilion','metal','awning'])assert.ok(styles[style]>0,style)

    const atlas=emptyAtlas(),out={base:[],points:[],idx:[]}
    const capsStarted=Date.now(),counts=roofCaps(panels,atlas,out),capsMs=Date.now()-capsStarted
    assert.deepEqual(counts,panelCounts)
    assert.equal(out.base.length,513658)
    assert.equal(out.idx.length/3,929740)
    assert.ok(out.base.length<550000&&out.idx.length/3<1000000,'campus snow mesh regressed in size')
    assertUpward(out,'campus')
    // Inbound indices are checked in assertUpward; verify all are safe integer,
    // in-range Uint32 inputs for shared BufferGeometry.
    for(let i=0;i<out.idx.length;i+=97)assert.ok(out.idx[i]>=0&&out.idx[i]<out.base.length&&Number.isInteger(out.idx[i]))
    t.diagnostic(`full campus: ${nodes} mesh nodes / ${primitives} primitives; ${panels.length} panels -> ${out.base.length} cap vertices / ${out.idx.length/3} triangles; collect ${panelsMs} ms, caps ${capsMs} ms`)
  })

test('buffer targets are append-only and dormBrows remains compatible alongside expanded caps',()=>{
  const g={base:[1],points:[2,3,4],idx:[0,0,0]},r=roofCollector(),q=quad({y:9})
  r.sample(q.p,q.idx,'zl-lib-roof',true)
  assert.equal(roofCaps(r.panels,emptyAtlas(),g).roof,1)
  assert.deepEqual(g.base[0],1);assert.deepEqual(g.points.slice(0,3),[2,3,4]);assert.deepEqual(g.idx.slice(0,3),[0,0,0])
  const n=g.base.length,t=g.idx.length
  dormBrows(g)
  assert.ok(g.base.length>n&&g.idx.length>t)
  assert.ok(g.base.every(Number.isFinite)&&g.points.every(Number.isFinite))
})
