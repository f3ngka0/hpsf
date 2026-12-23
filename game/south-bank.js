import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lakeLevel} from './water.js'

// Map trace relative to the bridge. 25 m ≈ 83 pixels on the detail
// view. Campus axes are turned ~13 degrees from the map. Keep surveyed
// abutments, joining the schematic outline to the actual red parapet.
export const banks=[
  // z, west, east
  [131,-195.8,-112.5],[139,-195.8,-118],[149,-190,-123],
  [164,-183,-124],[185,-178,-127],[204,-174,-134],
  [221,-171,-139],[234,-172,-142],[260,-177,-141],
  [310,-176,-141],[363,-172,-141.5],[387,-169,-142],
  [402,-163,-143],[410,-157,-149],[411,-154,-152]
]
export function shore(z,side){
  const i=Math.min(banks.length-2,Math.max(0,banks.findLastIndex(b=>b[0]<=z)))
  const a=banks[i],b=banks[i+1]
  return T.MathUtils.lerp(a[side],b[side],(z-a[0])/(b[0]-a[0]))
}
const west=banks.map(([z,x])=>[x,z])
const east=banks.map(([z,,x])=>[x,z]).reverse()
const bankLine=[[-195.8,121],...west,...east,[-112.5,103.4],
  [-131.5,105.6],[-138,106.8],[-166,114.8],[-173.6,117]]
export const footprint=[[-195.8,114],...bankLine,[-186.5,120.5]]

// Excise the rectangular rebuild area from the long street and terrain
// triangles, preserving UVs, normals and winding outside the new banks.
function cutGround(o){
  const g=o.geometry,attrs=Object.entries(g.attributes)
  const v=new T.Vector3(),out=attrs.map(()=>[])
  const vertex=i=>{
    const data=attrs.map(([,a])=>Array.from({length:a.itemSize},(_,k)=>a.getComponent(i,k)))
    const {x,z}=v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld)
    return {x,z,data}
  }
  function emit(poly){
    for(let j=2;j<poly.length;j++)
      for(const p of [poly[0],poly[j-1],poly[j]])p.data.forEach((a,k)=>out[k].push(...a))
  }
  const bounds=[['z',131,1],['z',418,-1],['x',-195.8,1],['x',-112.5,-1]]
  for(let i=0;i<(g.index?.count??g.attributes.position.count);i+=3){
    let poly=[0,1,2].map(j=>vertex(g.index?g.index.getX(i+j):i+j))
    for(const [axis,limit,sign] of bounds){
      if(!poly.length)break
      const kept=[],inside=[]
      const positive=p=>(p[axis]-limit)*sign>=0
      poly.forEach((a,j)=>{
        const b=poly[(j+1)%poly.length]
        ;(positive(a)?inside:kept).push(a)
        if(positive(a)===positive(b))return
        const u=(limit-a[axis])/(b[axis]-a[axis]),mix=(x,y)=>T.MathUtils.lerp(x,y,u)
        const hit={x:mix(a.x,b.x),z:mix(a.z,b.z),data:a.data.map((r,k)=>r.map((q,l)=>mix(q,b.data[k][l])))}
        inside.push(hit);kept.push(hit)
      })
      emit(kept)
      poly=inside
    }
  }
  o.geometry=new T.BufferGeometry()
  attrs.forEach(([name,a],k)=>o.geometry.setAttribute(name,new T.Float32BufferAttribute(out[k],a.itemSize)))
}

// Keep connected leaf cards and masonry components intact at the cut.
// Compact positions too, otherwise plant generation samples deleted trees.
function clearLots(o,garden,extra){
  const g=o.geometry,p=g.attributes.position,v=new T.Vector3()
  const parent=Uint32Array.from({length:p.count},(_,i)=>i)
  const idx=g.index?.array??parent.slice()
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(let i=0;i<idx.length;i+=3){
    const r=root(idx[i])
    parent[root(idx[i+1])]=r;parent[root(idx[i+2])]=r
  }
  const remove=new Set()
  for(let i=0;i<p.count;i++){
    const {x,z}=v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
    if(garden?x>-196&&x<-112&&z>129&&z<147:x>-195.7&&x<-112.6&&z>139&&z<418)
      remove.add(root(i))
  }
  if(!remove.size)return
  if(garden){
    // Bend complete strips of the original detailed trees and shrubs
    // along the banks, splitting each band into its own mesh so frustum
    // culling operates per bank section instead of one 265 m monolithic AABB.
    const local=o.matrixWorld.clone().invert(),trees=o.name.startsWith('garden-broadleaf')
    const kept=[],map=new Uint32Array(p.count)
    for(let i=0;i<p.count;i++)if(remove.has(root(i))){map[i]=kept.length;kept.push(i)}
    const bands=trees?
      [[155,1,1,1,2.65],[244,1,1.15,1.24,1.95],[337,1,.85,.94,2.3],
       [201,2,.82,.56,1.35],[278,2,.92,.8,1.61],[363,2,.55,1.2,1.6]]:
      [[155,1,1,1,1],[236,1,1,1.3,1],[319,1,1.06,.96,1],
       [145,2,.97,1,1],[225,2,1.1,1.2,1],[316,2,1.06,1,1]]
    const segment=Array.from(idx).filter(i=>remove.has(root(i))).map(i=>map[i])
    const fillBand=(buf,name,a,[start,side,spacing,height,setback],dst)=>{
      kept.forEach((src,q)=>{
        const i=dst?q:src
        if(name==='position'){
          v.fromBufferAttribute(a,src).applyMatrix4(o.matrixWorld)
          const z=start+(v.x+196)*spacing
          const offset=v.z-(v.x<-155?135.5+(-155-v.x)*.145:135.5-(v.x+155)*.052)
          const lift=.85+.15*Math.sin(z*.39)
          v.set(shore(z,side)+(side===1?-setback:setback)-offset*.69,.09+(v.y-.09)*height*lift,z)
          v.applyMatrix4(local)
          buf.setXYZ(i,v.x,v.y,v.z)
        }else if(name==='normal')buf.setXYZ(i,-a.getZ(src),a.getY(src),a.getX(src))
        else for(let k=0;k<a.itemSize;k++)buf.setComponent(i,k,a.getComponent(src,k))
      })
    }
    const base=new T.BufferGeometry()
    base.setIndex(Array.from(idx))
    for(const [name,a] of Object.entries(g.attributes)){
      const buf=new T.Float32BufferAttribute(new Float32Array(p.count*a.itemSize),a.itemSize)
      for(let i=0;i<p.count;i++)for(let k=0;k<a.itemSize;k++)buf.setComponent(i,k,a.getComponent(i,k))
      fillBand(buf,name,a,bands[0],false)
      base.setAttribute(name,buf)
    }
    o.geometry=base
    for(let j=1;j<bands.length;j++){
      const part=new T.BufferGeometry()
      part.setIndex(segment.slice())
      for(const [name,a] of Object.entries(g.attributes)){
        const buf=new T.Float32BufferAttribute(new Float32Array(kept.length*a.itemSize),a.itemSize)
        fillBand(buf,name,a,bands[j],true)
        part.setAttribute(name,buf)
      }
      const mesh=new T.Mesh(part,o.material)
      mesh.name=o.name+'-band-'+j
      mesh.position.copy(o.position)
      mesh.quaternion.copy(o.quaternion)
      mesh.scale.copy(o.scale)
      extra.push([o.parent,mesh])
    }
    return
  }
  const kept=[],map=new Uint32Array(p.count),result=new T.BufferGeometry()
  for(let i=0;i<p.count;i++)if(!remove.has(root(i))){map[i]=kept.length;kept.push(i)}
  for(const [name,a] of Object.entries(g.attributes)){
    const data=new a.array.constructor(kept.length*a.itemSize)
    const buffer=new T.BufferAttribute(data,a.itemSize,a.normalized)
    kept.forEach((src,i)=>{
      for(let j=0;j<a.itemSize;j++)buffer.setComponent(i,j,a.getComponent(src,j))
    })
    result.setAttribute(name,buffer)
  }
  result.setIndex(Array.from(idx).filter(i=>!remove.has(root(i))).map(i=>map[i]))
  o.geometry=result
}
function slab(points,y){
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
  const g=new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,y,0)
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/5,uv.getY(i)/5)
  return g
}
export function restoreBank(world){
  world.updateMatrixWorld(true)
  const old=[],extra=[],mats={}
  world.traverse(o=>{
    if(!o.isMesh)return
    const name=o.name
    if(/^south-lake-(bed|surface|revetment)|^garden-lawn-waterfront/.test(name)){
      mats[o.material.name]=o.material
      old.push(o)
    }else if(/^(south-street_|campus-edge-transition|bg-county-(apron|lanes|walk))/.test(name))cutGround(o)
    else if(name.startsWith('bg-county-'))clearLots(o,false)
    else if(/^garden-(broadleaf|shrub)-/.test(name))clearLots(o,true,extra)
  })
  old.forEach(o=>o.removeFromParent())
  extra.forEach(([parent,mesh])=>(parent||world).add(mesh))
  function add(name,geometry,m){
    const o=new T.Mesh(geometry,m)
    o.name=name
    world.add(o)
  }
  add('south-lake-surface',slab(footprint,lakeLevel-.005),mats['lake-water'])
  add('south-lake-bed',slab(footprint,lakeLevel-.59),mats['lake-bed'])
  const land=[...west.slice(1),...east,[-112.5,418],[-195.8,418]]
  add('south-bank-gardens',slab(land,.046),mats['garden-grass'])
  const rev=[]
  for(let i=1;i<bankLine.length;i++){
    const [x,z]=bankLine[i-1],[a,b]=bankLine[i],length=Math.hypot(x-a,z-b)
    const wall=new T.BoxGeometry(length+.18,2.65,.52)
    const uv=wall.attributes.uv
    for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*length/2.4,uv.getY(k)*1.6)
    rev.push(wall.rotateY(Math.atan2(z-b,a-x)).translate((a+x)/2,-1.24,(b+z)/2))
  }
  add('south-lake-revetment',mergeGeometries(rev),mats['lake-brick-rev'])
  waterfront(world)
}

function waterfront(world){
  const batches=new Map()
  function put(color,part){
    if(!batches.has(color))batches.set(color,[])
    batches.get(color).push(part)
  }
  function box(color,x,y,z,w,h,d,yaw=0){
    put(color,new T.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z))
  }
  let seed=301
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const paint=[0xbaa99a,0xd7d2c6,0x9f9385,0xa88b75,0xbab8ac,0xd4c6ad]
  for(const side of [1,2]){
    const dir=side===1?-1:1
    const end=side===1?-195.8:-112.5
    // Waterfront row houses face the pond, leaving small gaps and
    // a second line of low buildings only where the ground widens.
    for(let z=148;z<404;z+=8.9+random()*2.9){
      const edge=shore(z,side)
      const gap=Math.min(Math.abs(shore(z-4,side)-end),Math.abs(shore(z+4,side)-end))
      if(gap<8||random()<(side===1?.5:.13))continue
      const width=5.7+random()*2.4
      const depth=Math.min(10,gap-3.2)
      const floors=1+Math.floor(random()*4)
      const wall=paint[Math.floor(random()*paint.length)]
      const h=floors*3.1,front=edge+dir*(2.1+random()*1.35),cx=front+dir*depth*.5
      box(wall,cx,h*.5,z,depth,h,width)
      box(0x68615b,cx,h,z,depth+.52,.23,width+.32)
      box(0xa9a596,cx,h+.65,z+1.45,1.45,1.17,1.35)
      for(let j=0;j<floors;j++){
        const y=j*3.1+1.75
        for(const dz of [-width*.25,width*.25]){
          box(0x334049,front-dir*.04,y,z+dz,.095,1.56,1.68)
          box(0xe3dcd0,front-dir*.13,y-.8,z+dz,.29,.1,1.85)
          for(const k of [-1,0,1])box(0xadb1ac,front-dir*.1,y,z+dz+k*.8,.06,1.57,.05)
          box(0x929895,front-dir*.1,y+.39,z+dz,.07,.05,1.65)
        }
        const sideZ=z-width*.5
        if(j%2||floors>2){
          box(0x465254,cx-.7,y,sideZ-.04,1.2,1.44,.1)
          box(0xddd9cb,cx-.7,y-.69,sideZ-.11,1.42,.1,.25)
          box(0x898e88,cx-.7,y,sideZ-.11,.075,1.45,.07)
        }
        if(j===1){
          box(0xc8c3b3,cx+1,y-.14,sideZ-.23,.91,.61,.5)
          box(0x797e7b,cx+1,y-.14,sideZ-.5,.52,.47,.05)
        }
        if(!j||random()<.48)continue
        box(0x847b70,front-dir*.48,y-1.65,z,1.16,.14,width*.94)
        box(0x595856,front-dir*.98,y-.74,z,.07,.055,width*.94)
        for(let k=-10;k<=10;k++)box(0x71716e,front-dir*.98,y-1.18,z+width*.046*k,.035,.9,.035)
      }
    }
  }
  // Follow the two landward lanes, with breaks between compounds.
  for(const x of [-194,-114.5]){
    const start=x<-160?151:141
    box(0x777775,x,.061,(start+417)/2,3.45,.025,417-start)
    for(let z=239;z<398;z+=12){
      if(random()<.25)continue
      const center=x+(x<-160?7.2:-7.2)
      const h=3.1*(2+Math.floor(random()*3))
      box(paint[Math.floor(random()*paint.length)],center,h/2,z,9,h,10.6)
      box(0x676967,center,h,z,9.65,.21,10.95)
      for(let y=1.7;y<h;y+=3.1)for(const delta of [-3,0,3])
        box(0x435158,center+delta,y,z-5.32,1.65,1.6,.12)
    }
  }
  const poles=[[-196.55,124],[-120,147],[-123,179],[-131,209],[-138,244]]
  for(const [x,z] of poles){
    box(0x87867c,x,4.15,z,.19,8.3,.19)
    box(0x504d45,x,8,z,1.85,.085,.095)
  }
  for(let i=1;i<poles.length;i++)for(const dx of [-.7,0,.7]){
    const pts=Array.from({length:19},(_,j)=>{
      const t=j/18,[x,z]=poles[i-1].map((a,k)=>T.MathUtils.lerp(a,poles[i][k],t))
      return new T.Vector3(x+dx,8.05-3.3*t*(1-t),z)
    })
    put(0x504d45,new T.TubeGeometry(new T.CatmullRomCurve3(pts),18,.034,5,false))
  }
  for(const [color,parts] of batches){
    const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({color,roughness:.89,name:'south-bank-'+color}))
    mesh.name='bank-detail-'+color
    world.add(mesh)
  }
}

