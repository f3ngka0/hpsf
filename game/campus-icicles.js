import * as T from 'three/webgpu'
import {attribute,positionLocal,vec3,mix,normalWorld,cameraPosition,positionWorld,uniform} from 'three/tsl'

// 全校檐口冰挂 —— generated from real campus roof boundary edges.
//
// Geometry provenance: every site below is a boundary edge of a roof/awning
// mesh in the campus GLB (materials from the roof-snow whitelist); merged
// collinear edges, tested for an outward solid facade just below the lip and
// an actual enclosed roof inward.  See the baked table at the bottom of this
// file: 92 roof meshes, 512 eaves, ~5.8 km of eave line.
//
// Rendering: one merged, faceted BufferGeometry in a single Mesh with a
// MeshStandardNodeMaterial.  Per-vertex `anchor` (eave height) + `tip`
// (0 at the lip .. 1 at the point) let `state.snow` grow every icicle from
// the eave exactly like game/icicles.js: y = mix(anchor, y, smoothstep(.58,1,snow)).
// Color is mixed with the same view-rim term as icicles.js and then toward a
// pale, slightly emissive tip so thin ends read as translucent; state.radiance
// is attached when available, so tree light feeds the ice just like the
// existing 檐下冰挂 mesh.

export const SNOW_START=0.58
export const MIN_CLEARANCE=2.06 // metres above ground for the lowest ice tip
export const DEFAULT_SEED=0xC1C1E5

// ---------------------------------------------------------------------------
// Building families: label drives diagnostics; maxLen caps the physical drop
// at full snow (the eave height clearance is applied on top); spread scales
// the gap between runoff clusters (smaller = denser).
const FAMILY_INFO={
  teaching:{label:'教学楼',maxLen:1.10,spread:.98},
  office:{label:'办公楼',maxLen:1.06,spread:1.0},
  canteen:{label:'食堂/礼堂',maxLen:1.08,spread:.98},
  gate:{label:'校门/门楼',maxLen:.72,spread:1.05},
  corridor:{label:'旧廊/长廊',maxLen:1.08,spread:.86},
  sports:{label:'体育馆/舞台',maxLen:1.08,spread:1.0},
  training:{label:'实训楼',maxLen:1.16,spread:1.0},
  pavilion:{label:'亭/廊/桥',maxLen:.78,spread:.44},
  library:{label:'图书馆',maxLen:1.06,spread:.95},
  utility:{label:'设备房/垃圾房',maxLen:.86,spread:.95},
  dorm:{label:'学生宿舍',maxLen:1.04,spread:.95},
  fuzhong:{label:'附中',maxLen:1.08,spread:.96},
  comprehensive:{label:'综合楼',maxLen:1.08,spread:.98},
  'south-campus':{label:'南区附中/宿舍雨棚',maxLen:.94,spread:.9},
  'north-teacher':{label:'北教工宿舍',maxLen:1.06,spread:.92},
  arts:{label:'东北艺术楼/公寓/教师楼',maxLen:1.08,spread:.96},
  dongxu:{label:'东北粗模建筑群',maxLen:1.10,spread:1.02},
  other:{label:'其他檐口',maxLen:.92,spread:1.0},
}

const FAMILY_OF={
  'teaching-1-courtyard-1to1':'teaching','teaching-2-1to1':'teaching',
  'office-building-1to1':'office',
  'student-canteen-main':'canteen','dining-wash-pavilion':'canteen','canteen-orange-wing':'canteen','old-auditorium-complex':'canteen',
  'west-gate-paifang':'gate','gate-structure':'gate','gate-checkpoint':'gate','gate-east-street':'gate',
  'south-gallery-neighbors':'corridor','north-old-buildings':'corridor','avenue-gallery-neighbors':'corridor',
  'gym-1to1':'sports','open-stage-and-annexes-1to1':'sports',
  'tb-volume':'training','tb-south':'training','tb-props':'training',
  'tianhan-pavilion-1to1':'pavilion','music-pavilion-1to1':'pavilion','hefeng-island-and-bridges':'pavilion',
  'dongpo-pavilion-complex':'pavilion','bianzhou-pavilion-1to1':'pavilion',
  'zhongshan-library-building':'library',
  'equipment-room-1to1':'utility','garbage-shelter-1to1':'utility',
  'dorm-1-1to1':'dorm','dorm-2-1to1':'dorm','dorm-2-1-courtyard':'dorm','dorm-3-1to1':'dorm',
  'fuzhong-teaching-1to1':'fuzhong','comprehensive-bldg-1to1':'comprehensive','south-dorms-shed-1to1':'south-campus',
  'north-teacher-dorm-buildings':'north-teacher',
  'teacher-east':'arts','art-building-complex':'arts','teacher-apartments-12f':'arts',
}

export function familyOf(building,group=''){
  if(Object.prototype.hasOwnProperty.call(FAMILY_OF,building))return FAMILY_OF[building]
  if(typeof building==='string'&&building.startsWith('dongxu-'))return 'dongxu'
  if(/teacher-dorm/i.test(building))return 'north-teacher'
  return 'other'
}

// ---------------------------------------------------------------------------
// Small deterministic PRNG. Callers may pass their own rng function (e.g.
// MathUtils random(5408) from drifts.js) or a numeric seed.
export function mulberry32(seed=DEFAULT_SEED){
  let a=seed>>>0
  return()=>{
    a=(a+0x6D2B79F5)>>>0
    let t=a
    t=Math.imul(t^(t>>>15),t|1)
    t^=t+Math.imul(t^(t>>>7),t|61)
    return((t^(t>>>14))>>>0)/4294967296
  }
}
function asRng(rng){
  if(typeof rng==='function')return rng
  if(typeof rng==='number')return mulberry32(rng)
  return mulberry32(DEFAULT_SEED)
}

// Same curve as icicles.js: hidden until snow=.58, then grows to full length.
export function snowGrowth(snow=1){
  const v=typeof snow==='number'?snow:(snow&&typeof snow.value==='number'?snow.value:1)
  if(!Number.isFinite(v)||v<=SNOW_START)return 0
  if(v>=1)return 1
  const t=(v-SNOW_START)/(1-SNOW_START)
  return t*t*(3-2*t)
}

// ---------------------------------------------------------------------------
// Eave site normalisation. Accepts:
//   * the baked table (default),
//   * compact entries ['group','building','material',[ax,ay,az,bx,by,bz,...]],
//   * raw mesh records {group,building,mat,segs:[[ax,ay,az,bx,by,bz],...]},
//   * canonical sites returned by eaveSites(),
//   * {ax..bz} or {a:[x,y,z],b:[x,y,z]} objects.
// Anything unrecognised (for example future/opaque roof panels) is ignored;
// when nothing usable was supplied the baked real-eave table is used, so the
// caller can always pass roof panels without depending on an unlanded schema.
export function eaveSites(source=EAVE_GEOMETRY,{minLength=.28}={}){
  const out=[]
  let id=0
  const add=(group,building,mat,ax,ay,az,bx,by,bz)=>{
    if(![ax,ay,az,bx,by,bz].every(Number.isFinite))return
    const ddx=bx-ax,ddy=by-ay,ddz=bz-az,len=Math.hypot(ddx,ddy,ddz)
    if(!(len>0)||len<minLength)return
    const g=typeof group==='string'&&group?group:'custom'
    const b=typeof building==='string'&&building?building:'custom'
    const family=familyOf(b,g)
    const info=FAMILY_INFO[family]||FAMILY_INFO.other
    out.push(Object.freeze({
      id:id++,group:g,building:b,mat:typeof mat==='string'?mat:'',
      family,familyLabel:info.label,
      ax,ay,az,bx,by,bz,len,dx:ddx/len,dy:ddy/len,dz:ddz/len,
    }))
  }
  const readMesh=(group,building,mat,segs)=>{
    if(!segs)return
    const arr=Array.isArray(segs)?segs:(ArrayBuffer.isView(segs)?Array.from(segs):null)
    if(!arr)return
    if(arr.length>=6&&typeof arr[0]==='number'&&typeof arr[arr.length-1]==='number'){
      for(let i=0;i+5<arr.length;i+=6)add(group,building,mat,arr[i],arr[i+1],arr[i+2],arr[i+3],arr[i+4],arr[i+5])
      return
    }
    for(const seg of arr){
      if(!seg)continue
      if(Array.isArray(seg)&&seg.length===6&&seg.every(Number.isFinite))add(group,building,mat,seg[0],seg[1],seg[2],seg[3],seg[4],seg[5])
      else if(Array.isArray(seg)&&seg.length===2){
        const a=seg[0],b=seg[1]
        if(Array.isArray(a)&&Array.isArray(b)&&a.length===3&&b.length===3)add(group,building,mat,a[0],a[1],a[2],b[0],b[1],b[2])
        else if(a&&b&&[a.x,a.y,a.z,b.x,b.y,b.z].every(Number.isFinite))add(group,building,mat,a.x,a.y,a.z,b.x,b.y,b.z)
      }
    }
  }
  if(Array.isArray(source)||ArrayBuffer.isView(source)){
    const list=Array.isArray(source)?source:Array.from(source)
    for(const entry of list){
      if(!entry)continue
      if(Array.isArray(entry)){
        if(entry.length===4&&typeof entry[0]==='string')readMesh(entry[0],entry[1],entry[2],entry[3])
        else if(entry.length>=7&&entry.slice(0,6).every(v=>typeof v==='number')&&Number.isFinite(entry[entry.length-1]))readMesh(entry[0],entry[1],entry[2],entry.slice(3))
      }else if(typeof entry==='object'){
        const segs=entry.segs!==undefined?entry.segs:entry.segments
        if(segs!==undefined){readMesh(entry.group,entry.building,entry.mat,segs);continue}
        if([entry.ax,entry.ay,entry.az,entry.bx,entry.by,entry.bz].every(Number.isFinite)){add(entry.group,entry.building,entry.mat,entry.ax,entry.ay,entry.az,entry.bx,entry.by,entry.bz);continue}
        if(Array.isArray(entry.a)&&Array.isArray(entry.b)&&entry.a.length===3&&entry.b.length===3)
          add(entry.group,entry.building,entry.mat,entry.a[0],entry.a[1],entry.a[2],entry.b[0],entry.b[1],entry.b[2])
      }
    }
  }
  if(out.length===0&&source!==EAVE_GEOMETRY)return eaveSites(EAVE_GEOMETRY,{minLength})
  return out
}

// ---------------------------------------------------------------------------
// Faceted icicle profiles: [distance down / length, radius / max radius].
// The top ring is broad (frozen collar on the lip), then the point tapers.
const SPIKE_PROFILE=[[0,.64],[.07,1],[.2,.9],[.42,.72],[.66,.5],[.86,.25],[1,.022]]
const BEAD_PROFILE=[[0,.52],[.12,1],[.32,.97],[.55,.8],[.78,.48],[1,.035]]
const TAU=Math.PI*2

function spikeWidth(h,kind,rng){
  if(kind==='bead')return .016+.026*Math.sqrt(h)+rng()*.004
  return(.013+.036*Math.pow(h,.78))*(.86+rng()*.28)
}

// One tapered ice column. Vertices are duplicated per facet side, indexed
// along the length, so computeVertexNormals() yields flat, crisp facet normals
// while staying compact (5 sides x 7 rings = 35 vertices per long icicle).
function addSpike(buf,rng,growth,kind,ax,ay,az,h,width,meta){
  const bead=kind==='bead'
  const profile=bead?BEAD_PROFILE:SPIKE_PROFILE
  const K=profile.length
  const sides=kind==='long'&&h>.62?6:5
  const base=buf.pos.length/3
  const leanAngle=rng()*TAU
  const lean=(bead?.008+rng()*.02:.01+rng()*.034)*h
  const lx=Math.cos(leanAngle)*lean,lz=Math.sin(leanAngle)*lean
  const phase=rng()*TAU
  for(let s=0;s<sides;s++){
    const a=phase+TAU*s/sides,ca=Math.cos(a),sa=Math.sin(a)
    for(let k=0;k<K;k++){
      const t=profile[k][0],r=profile[k][1]
      const jitter=k===0?1:.93+rng()*.14
      const reach=width*r*jitter
      const bend=t*t
      buf.pos.push(ax+lx*bend+reach*ca,ay-h*t*growth,az+lz*bend+reach*sa)
      buf.anchor.push(ay)
      buf.tip.push(t)
      buf.hint.push(ca,.25,sa)
    }
  }
  for(let s=0;s<sides;s++){
    const s2=(s+1)%sides
    for(let k=0;k<K-1;k++){
      const a=base+s*K+k,b=base+s*K+k+1,c=base+s2*K+k,d=base+s2*K+k+1
      buf.idx.push(a,c,b,c,d,b)
    }
  }
  buf.instances.push({...meta,kind,x:ax,y:ay,z:az,h,width,tipY:ay-h*growth,rot:phase,sides})
}

// A thin frozen sheet (连片薄冰) hanging from a stretch of the same eave:
// scalloped lower edge, two-sided skin, top edge exactly on the roof lip.
function addSheet(buf,rng,growth,ox,oy,oz,ux,uz,slope,W,H,thick,meta){
  const cols=6,rows=3
  const phase=rng()*TAU,phase2=rng()*TAU
  const nx=-uz,nz=ux
  const base=buf.pos.length/3
  const bottom=[]
  for(let i=0;i<=cols;i++){
    const u=i/cols
    const centre=Math.pow(Math.sin(Math.PI*u),.55)
    const lobes=.62+.38*Math.pow(Math.abs(Math.sin(u*Math.PI*3+phase)),.8)
    bottom.push(Math.min(H,H*(.16+.84*centre*lobes)*(.86+.28*Math.sin(u*11+phase2))))
  }
  for(const side of[1,-1]){
    for(let i=0;i<=cols;i++){
      const u=i/cols
      const topY=oy+slope*W*u
      for(let j=0;j<rows;j++){
        const v=j/(rows-1)
        const off=side*thick*.5
        buf.pos.push(ox+ux*(W*u)+nx*off,topY-bottom[i]*v*growth,oz+uz*(W*u)+nz*off)
        buf.anchor.push(topY)
        buf.tip.push(.35+.65*v)
        buf.hint.push(nx*side,.05,nz*side)
      }
    }
  }
  const strip=(cols+1)*rows
  for(const side of[1,-1]){
    const start=base+(side===1?0:strip)
    for(let i=0;i<cols;i++)for(let j=0;j<rows-1;j++){
      const a=start+i*rows+j,b=start+(i+1)*rows+j,c=start+i*rows+j+1,d=start+(i+1)*rows+j+1
      if(side===1)buf.idx.push(a,c,b,b,c,d)
      else buf.idx.push(a,b,c,b,d,c)
    }
  }
  buf.instances.push({...meta,kind:'sheet',x:ox+ux*W*.5,y:oy+slope*W*.5,z:oz+uz*W*.5,h:H,width:W,thick,tipY:Math.min(oy,oy+slope*W)-H*growth,rot:Math.atan2(uz,ux)})
}

// ---------------------------------------------------------------------------
// Pure geometry builder. `growth` is the 0..1 snow factor (1 = full snow);
// runtime rendering uses the GPU path above instead of rebuilding.
export function icicleGeometry(input,rng,options={}){
  if(typeof input==='function'||typeof input==='number'){
    options=(rng&&typeof rng==='object'&&!Array.isArray(rng))?rng:{}
    rng=input
    input=undefined
  }
  const sites=eaveSites(input)
  const rand=asRng(rng)
  const growth=Math.max(0,Math.min(1.2,Number.isFinite(options.growth)?options.growth:1))
  const buf={pos:[],anchor:[],tip:[],hint:[],idx:[],instances:[],clusters:[]}
  const clusters=buf.clusters

  for(const site of sites){
    const cfg=FAMILY_INFO[site.family]||FAMILY_INFO.other
    const {ax,ay,az,len}=site
    const margin=Math.min(.16,len*.12)
    const usable=len-margin*2
    if(usable<=.08)continue
    const hlen=Math.hypot(site.dx,site.dz)||1
    const ux=site.dx/hlen,uz=site.dz/hlen
    const slope=site.dy/hlen
    const at=s=>{
      const d=margin+Math.max(0,Math.min(usable,s))
      const u=d/len
      return{u,x:ax+site.dx*d,y:ay+site.dy*d,z:az+site.dz*d}
    }
    const capAt=y=>Math.max(.045,Math.min(cfg.maxLen,y-MIN_CLEARANCE))
    const baseMeta=()=>({group:site.group,building:site.building,family:site.family,site:site.id})

    const clusterAt=s=>{
      const cs=Math.max(0,Math.min(usable,s))
      const p0=at(cs)
      const cap=capAt(p0.y)
      if(cap<=.05)return
      const roll=rand()
      let kind=roll<.13?'beads':roll<.26?'curtain':roll<.39?'long':'fingers'
      if(kind==='long'&&cap<.42)kind='fingers'
      if(kind==='curtain'){
        const Wmax=(usable-cs)/hlen
        const W=Math.min(Wmax,0.34+rand()*.58) // horizontal run along the eave
        if(W<.22||cap<.16){kind=rand()<.5?'beads':'fingers'}
        else{
          const H=Math.min(cap,.14+rand()*.24)
          const thick=.008+rand()*.008
          addSheet(buf,rand,growth,p0.x,p0.y,p0.z,ux,uz,slope,W,H,thick,{...baseMeta(),along:at(cs+W/(2*hlen)).u})
          clusters.push({site:site.id,kind,x:p0.x,y:p0.y,z:p0.z,W,H})
          // one or two frozen beads beside the sheet blend it into the eave
          if(rand()<.6){
            const n=1+Math.floor(rand()*2)
            for(let i=0;i<n;i++){
              const p=at(Math.min(usable,cs+(W+.04+rand()*.16)/hlen))
              const c=capAt(p.y)
              const h=Math.min(c,.045+rand()*.09)
              addSpike(buf,rand,growth,'bead',p.x,p.y,p.z,Math.max(.035,h),spikeWidth(h,'bead',rand),{...baseMeta(),along:p.u})
            }
          }
          return
        }
      }
      if(kind==='beads'){
        const n=3+Math.floor(rand()*4)
        const span=Math.min(usable-cs,.2+rand()*.5)
        for(let i=0;i<n;i++){
          const off=(i/(n-1)-.5)*span*(.65+rand()*.35)
          const p=at(Math.max(0,Math.min(usable,cs+off)))
          const c=capAt(p.y)
          let h=Math.min(c,(.045+rand()*.15)*(.75+rand()*.45))
          h=Math.max(.035,h)
          addSpike(buf,rand,growth,'bead',p.x,p.y,p.z,h,spikeWidth(h,'bead',rand),{...baseMeta(),along:p.u})
        }
        clusters.push({site:site.id,kind,x:p0.x,y:p0.y,z:p0.z,n})
        return
      }
      if(kind==='long'){
        const n=1+Math.floor(rand()*3)
        const leadH=cap*(.7+rand()*.3)
        for(let i=0;i<n;i++){
          const off=(i-(n-1)/2)*(.1+rand()*.15)+(rand()-.5)*.05
          const p=at(Math.max(0,Math.min(usable,cs+off)))
          const c=capAt(p.y)
          const h=Math.min(c,i===(n>>1)?leadH:leadH*(.42+rand()*.34))
          addSpike(buf,rand,growth,'long',p.x,p.y,p.z,h,spikeWidth(h,'long',rand),{...baseMeta(),along:p.u})
        }
        const nb=1+Math.floor(rand()*2)
        for(let i=0;i<nb;i++){
          const p=at(Math.max(0,Math.min(usable,cs+(rand()-.5)*.42)))
          const c=capAt(p.y)
          const h=Math.min(c,.045+rand()*.085)
          addSpike(buf,rand,growth,'bead',p.x,p.y,p.z,Math.max(.035,h),spikeWidth(h,'bead',rand),{...baseMeta(),along:p.u})
        }
        clusters.push({site:site.id,kind,x:p0.x,y:p0.y,z:p0.z,n})
        return
      }
      // mixed fingers: one leader with shorter companions and small beads
      const n=2+Math.floor(rand()*5)
      const span=Math.min(usable,.16+rand()*.42)
      const leadIdx=Math.floor(rand()*n)
      const leadH=cap*(.38+rand()*.62)
      for(let i=0;i<n;i++){
        const off=(i/(n-1)-.5)*span+(rand()-.5)*.05
        const p=at(Math.max(0,Math.min(usable,cs+off)))
        const c=capAt(p.y)
        const fall=1-.45*Math.abs(i-leadIdx)/Math.max(1,n-1)
        const rollBead=rand()
        if(i!==leadIdx&&rollBead<.18){
          const hh=Math.min(c,.045+rand()*.1)
          addSpike(buf,rand,growth,'bead',p.x,p.y,p.z,Math.max(.035,hh),spikeWidth(hh,'bead',rand),{...baseMeta(),along:p.u})
        }else{
          const h=Math.max(.07,Math.min(c,i===leadIdx?leadH:leadH*(.28+rand()*.58)*fall))
          addSpike(buf,rand,growth,'fingers',p.x,p.y,p.z,h,spikeWidth(h,'fingers',rand),{...baseMeta(),along:p.u})
        }
      }
      clusters.push({site:site.id,kind,x:p0.x,y:p0.y,z:p0.z,n})
    }

    if(len<1.25){ // short ornamental eave (pavilion pieces, awnings)
      if(rand()<.9)clusterAt(usable*(.2+rand()*.6))
      continue
    }
    let s=rand()*Math.min(usable,1.35*cfg.spread) // start offset: never a straight row
    let guard=0
    while(s<usable-.04&&guard++<2000){
      if(rand()<.13){ // bare stretch of eave without runoff
        s+=(1.5+rand()*3.0)*cfg.spread
        continue
      }
      clusterAt(s)
      s+=(1.75+rand()*4.3)*cfg.spread
    }
  }

  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(buf.pos,3))
  geometry.setAttribute('anchor',new T.Float32BufferAttribute(buf.anchor,1))
  geometry.setAttribute('tip',new T.Float32BufferAttribute(buf.tip,1))
  const vertexCount=buf.pos.length/3
  geometry.setIndex(new T.BufferAttribute(vertexCount>65535?new Uint32Array(buf.idx):new Uint16Array(buf.idx),1))
  geometry.computeVertexNormals()
  // Folded/side-collinear strips can cancel to a zero sampled normal; fall back to
  // the outward facet hint so every vertex has a finite unit normal.
  const normals=geometry.attributes.normal.array
  for(let i=0;i<normals.length;i+=3){
    const l=Math.hypot(normals[i],normals[i+1],normals[i+2])
    if(!Number.isFinite(l)||l<.5){
      const hl=Math.hypot(buf.hint[i],buf.hint[i+1],buf.hint[i+2])||1
      normals[i]=buf.hint[i]/hl;normals[i+1]=buf.hint[i+1]/hl;normals[i+2]=buf.hint[i+2]/hl
    }
  }
  geometry.attributes.normal.needsUpdate=true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  const instances=buf.instances
  const matrices=new Float32Array(instances.length*16)
  const kinds={fingers:0,long:0,beads:0,sheets:0}
  const buildings=new Set(),families=new Set()
  let minTipY=Infinity,maxLen=0
  instances.forEach((it,i)=>{
    const kk=it.kind==='bead'?'beads':it.kind==='sheet'?'sheets':it.kind
    kinds[kk]=(kinds[kk]||0)+1
    buildings.add(it.building)
    families.add(it.family)
    minTipY=Math.min(minTipY,it.tipY)
    maxLen=Math.max(maxLen,it.h)
    const rot=it.rot||0,c=Math.cos(rot),s=Math.sin(rot)
    const sx=it.kind==='sheet'?it.width:it.width,sy=it.h*growth,sz=it.kind==='sheet'?it.thick:it.width
    matrices.set([c*sx,0,-s*sx,0,0,sy,0,0,s*sz,0,c*sz,0,it.x,it.y,it.z,1],i*16)
  })
  const stats={
    sites:sites.length,eaveLength:+sites.reduce((a,s)=>a+s.len,0).toFixed(2),
    clusters:clusters.length,count:instances.length,kinds,
    buildings:buildings.size,families:families.size,
    familyKeys:[...families].sort(),buildingKeys:[...buildings].sort(),
    vertices:vertexCount,triangles:buf.idx.length/3,
    maxLength:+maxLen.toFixed(3),minTipY:+minTipY.toFixed(3),growth,
    drawCalls:1,
  }
  return{geometry,count:instances.length,clusters,instances,anchors:instances,matrices,stats,sites}
}

// ---------------------------------------------------------------------------
// Scene-facing API.
//   const ice = campusIcicles(scene, state, rng, {panels})
//   → { mesh, material, geometry, count, anchors, instances, matrices, stats, sites, update, dispose }
// state.snow may be a TSL uniform/node (as in winter.js), a {value:number}
// object or a plain number. state.radiance.attach(mat) is used when present.
export function campusIcicles(scene,state,rng=DEFAULT_SEED,options={}){
  const rand=typeof rng==='function'||typeof rng==='number'?asRng(rng):asRng(DEFAULT_SEED)
  const built=icicleGeometry(options.sites||eaveSites(options.panels),rand,{growth:1})
  const {geometry}=built
  const snow=state?.snow
  const isNodeSnow=!!(snow&&typeof snow.smoothstep==='function')
  const growthUniform=isNodeSnow?null:uniform(snowGrowth(snow??1))
  const growthNode=isNodeSnow?snow.smoothstep(SNOW_START,1):growthUniform

  const mat=new T.MeshStandardNodeMaterial({
    roughness:.17,metalness:.1,side:options.side??T.DoubleSide,
  })
  mat.name='全校檐口冰挂 · 冰晶材质'
  const y=attribute('anchor','float'),tip=attribute('tip','float'),p=positionLocal
  mat.positionNode=vec3(p.x,y.add(p.y.sub(y).mul(growthNode)),p.z)
  const rim=normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs().oneMinus().pow(2)
  const ice=mix(vec3(.32,.52,.69),vec3(.93,.985,1),rim)
  // Pale, slightly self-lit tips: thin ice transmits the winter light.
  mat.colorNode=mix(ice,vec3(.78,.93,1.0),tip.mul(.42))
  mat.emissiveNode=vec3(.035,.07,.095).mul(tip.mul(tip))
  if(typeof state?.radiance?.attach==='function')state.radiance.attach(mat)

  const mesh=new T.Mesh(geometry,mat)
  mesh.name='全校檐口冰挂'
  mesh.receiveShadow=true
  mesh.castShadow=false
  mesh.userData.campusIcicles={count:built.count,stats:built.stats}
  if(scene&&typeof scene.add==='function')scene.add(mesh)

  const snowValue=v=>typeof v==='number'?v:(v&&typeof v.value==='number'?v.value:1)
  let currentSnow=snowValue(snow??(options.growth??1))
  const manageVisibility=options.manageVisibility!==false
  function update(next){
    if(next!==undefined)currentSnow=snowValue(next)
    else if(snow!==undefined)currentSnow=snowValue(snow)
    const g=snowGrowth(currentSnow)
    if(growthUniform)growthUniform.value=g
    if(manageVisibility)mesh.visible=currentSnow>SNOW_START
    mesh.userData.snow=currentSnow
    mesh.userData.growth=g
    return{snow:currentSnow,growth:g,visible:mesh.visible}
  }
  update(snow)
  return{
    mesh,material:mat,geometry,
    count:built.count,anchors:built.anchors,instances:built.instances,clusters:built.clusters,
    matrices:built.matrices,stats:built.stats,sites:built.sites,
    update,
    dispose(){if(scene&&typeof scene.remove==='function')scene.remove(mesh);geometry.dispose();if(typeof mat.dispose==='function')mat.dispose()},
  }
}

// ---------------------------------------------------------------------------
// Real roof-eave geometry captured from the campus GLB (see .tmp extractor
// provenance in the handoff notes).  Format:
//   [group, building, roof/awning material, [ax,ay,az,bx,by,bz, ...]]
// 92 mesh records → 512 merged eave segments.  Coordinates are world metres.
/*__EAVE_GEOMETRY__*/
const EAVE_GEOMETRY=[
  ["central-academic","office-building-1to1","off-clay-tiles",[24.22,18.39,28.11,-17.22,18.39,28.11,23.91,18.35,24.18,20.57,18.35,24.18]],
  ["central-academic","teaching-2-1to1","cen-roof-flat",[-32.4,18.53,-2.1,-71.4,18.53,-2.1,-71.4,18.53,10.1,-32.4,18.53,10.1]],
  ["central-academic","teaching-2-1to1","cen-roof-flat",[-71.44,4.73,16.06,-62.95,4.73,16.06,-62.95,4.73,16.06,-62.95,4.73,10.36]],
  ["central-academic","teaching-2-1to1","cen-roof-flat",[-24.6,18.53,-2,-32,18.53,-2,-32,18.53,15.5,-24.6,18.53,15.5]],
  ["central-academic","teaching-1-courtyard-1to1","t1-aged-tile",[-23.77,14.52,43.72,-68.32,14.52,43.72]],
  ["west-canteen","student-canteen-main","wc-flat-roof",[-254.55,11,38.4,-254.55,11,57.1,-213.45,11,38.4,-254.55,11,38.4,-254.55,11,57.1,-213.45,11,57.1,-213.45,11,57.1,-213.45,11,38.4]],
  ["west-canteen","dining-wash-pavilion","wc-flat-roof",[-240.65,3.14,60.03,-240.65,3.14,64.37,-218.95,3.14,60.03,-240.65,3.14,60.03,-240.65,3.14,64.37,-218.95,3.14,64.37,-218.95,3.14,64.37,-218.95,3.14,60.03]],
  ["west-canteen","canteen-orange-wing","wc-clay-roof",[-252.19,5.3,83.43,-252.19,5.3,83.77,-213.81,5.3,83.77,-213.81,5.3,83.43,-253.38,3.76,77.1,-253.38,3.76,86.5,-249.77,5.55,86.54,-249.43,5.55,86.54,-249.43,5.55,77.06,-249.77,5.55,77.06]],
  ["west-canteen","old-auditorium-complex","wc-clay-roof",[-249.4,6.04,118.09,-213.6,6.04,118.09,-249.44,10,109.73,-249.44,10,110.07,-213.56,10,110.07,-213.56,10,109.73]],
  ["west-canteen","old-auditorium-complex","wc-clay-roof",[-245.75,3.24,122.03,-222.25,3.24,122.03]],
  ["west-canteen","west-gate-paifang","wc-paifang-roof",[-248.53,6.62,123,-248.53,6.62,130.6,-246.07,6.62,130.6,-246.07,6.62,123,-248.27,4.59,120.63,-248.27,4.59,124.07,-248.27,4.59,129.53,-248.27,4.59,132.98]],
  ["east-corridor","south-gallery-neighbors","ec-red-glazed-tile",[145.6,3.31,-71.43,102.4,3.31,-71.43]],
  ["east-corridor","south-gallery-neighbors","ec-red-glazed-tile",[102.37,3.31,-71.2,102.37,3.31,-51.4]],
  ["east-corridor","south-gallery-neighbors","ec-roof-dark",[104.25,14.33,-69.55,104.25,14.33,-59.35]],
  ["east-corridor","south-gallery-neighbors","ec-roof-dark",[134.35,5.85,-58.28,145.15,5.85,-58.28]],
  ["east-corridor","north-old-buildings","ec-roof-dark",[137.65,15.13,-97.95,137.65,15.13,-88.05,144.55,15.13,-88.05,144.55,15.13,-97.95]],
  ["east-corridor","north-old-buildings","ec-old-tile-roof",[137.58,4.15,-105.8,137.58,4.15,-98.6]],
  ["east-corridor","north-old-buildings","ec-old-tile-roof",[144.42,4.15,-98.6,144.42,4.15,-105.8]],
  ["east-gate","gate-structure","eg-roof-dark",[145.16,12.18,-86.84,145.16,12.18,-81.16,145.16,12.18,-81.16,152.02,12.18,-81.16,154.34,12.18,-83.6,154.34,12.18,-86.84,153.2,12.18,-83.6,154.34,12.18,-83.6]],
  ["east-gate","gate-structure","eg-roof-dark",[145.16,12.18,-73.84,145.16,12.18,-68.16,152.02,12.18,-73.84,145.16,12.18,-73.84,154.34,12.18,-68.16,154.34,12.18,-71.4,154.34,12.18,-71.4,153.2,12.18,-71.4]],
  ["east-gate","gate-structure","eg-roof-dark",[148.78,10.4,-81,148.78,10.4,-74,150.86,10.4,-74,150.86,10.4,-81]],
  ["east-gate","gate-checkpoint","eg-booth-roof",[144.06,2.78,-74.26,139.14,2.78,-74.26]],
  ["east-gate","gate-east-street","eg-nbr-blue-roof",[149.75,16,-97.9,149.75,16,-87.6,154.55,16,-97.9,149.75,16,-97.9,149.75,16,-87.6,154.55,16,-87.6,154.55,16,-87.6,154.55,16,-97.9]],
  ["east-gate","gate-east-street","eg-nbr-awning",[155.2,11.64,-56.3,155.2,11.64,-68.2]],
  ["sports-complex","gym-1to1","spt-gym-roof",[1.32,4.11,0.24,8.08,4.11,0.24]],
  ["sports-complex","gym-1to1","spt-gym-roof",[-17.5,10.53,-1.41,26.9,10.53,-1.41]],
  ["sports-complex","open-stage-and-annexes-1to1","spt-gym-roof",[-5.15,12.31,-37.05,-5.15,12.31,-25.55,-5.15,12.31,-25.55,14.55,12.31,-25.55,14.55,12.31,-25.55,14.55,12.31,-37.05]],
  ["training-building","tb-volume","tb-roof-dark",[122.99,24.18,-98.17,136.01,24.18,-98.17,136.01,24.18,-98.17,136.01,24.18,-142.8]],
  ["training-building","tb-volume","tb-roof-dark",[109.5,24.13,-105.84,109.5,24.13,-98.17,122.8,24.13,-105.84,109.5,24.13,-105.84,109.5,24.13,-98.17,122.8,24.13,-98.17]],
  ["training-building","tb-volume","tb-roof-dark",[113.32,24.58,-146.7,113.32,24.58,-142.79,132.28,24.58,-142.79,132.28,24.58,-146.7]],
  ["training-building","tb-volume","tb-roof-dark",[136.09,24.04,-145.34,132.32,24.04,-145.34,136.09,24.04,-142.85,136.09,24.04,-145.34]],
  ["training-building","tb-volume","tb-roof-dark",[109.53,24.04,-145.34,109.53,24.04,-139,113.26,24.04,-145.34,109.53,24.04,-145.34,109.53,24.04,-139,113.26,24.04,-139]],
  ["training-building","tb-south","tb-roof-dark",[116.91,6.17,-97.63,116.91,6.17,-92.05]],
  ["training-building","tb-props","tb-kiosk-roof",[131.99,2.64,-92.79,131.99,2.64,-90.37,134.87,2.64,-92.79,131.99,2.64,-92.79,131.99,2.64,-90.37,134.87,2.64,-90.37,134.87,2.64,-90.37,134.87,2.64,-92.79]],
  ["grove-dongpo-lake","tianhan-pavilion-1to1","tianhan-roof",[-115.19,4.54,-9.8,-116.98,4.54,-6.7,-111.61,4.54,-3.6,-109.82,4.54,-6.7]],
  ["grove-dongpo-lake","music-pavilion-1to1","music-roof",[-114.86,3.88,-26.93,-114.86,3.88,-26.27,-114.86,3.88,-26.93,-115.04,3.88,-27.58,-115.04,3.88,-27.58,-115.18,3.88,-27.88,-115.18,3.88,-27.88,-115.59,3.88,-28.41,-115.59,3.88,-28.41,-116.12,3.88,-28.82,-116.12,3.88,-28.82,-116.74,3.88,-29.07,-116.74,3.88,-29.07,-117.07,3.88,-29.14,-117.07,3.88,-29.14,-117.73,3.88,-29.14,-117.73,3.88,-29.14,-118.38,3.88,-28.96,-118.38,3.88,-28.96,-118.68,3.88,-28.82,-118.68,3.88,-28.82,-119.21,3.88,-28.41,-119.21,3.88,-28.41,-119.62,3.88,-27.88,-119.62,3.88,-27.88,-119.87,3.88,-27.26,-119.87,3.88,-27.26,-119.94,3.88,-26.93,-119.94,3.88,-26.93,-119.94,3.88,-26.27,-119.94,3.88,-26.27,-119.76,3.88,-25.62,-119.76,3.88,-25.62,-119.62,3.88,-25.32,-119.62,3.88,-25.32,-119.21,3.88,-24.79,-119.21,3.88,-24.79,-118.68,3.88,-24.38,-118.68,3.88,-24.38,-118.06,3.88,-24.13,-118.06,3.88,-24.13,-117.73,3.88,-24.06,-117.73,3.88,-24.06,-117.07,3.88,-24.06,-117.07,3.88,-24.06,-116.42,3.88,-24.24,-116.42,3.88,-24.24,-116.12,3.88,-24.38,-116.12,3.88,-24.38,-115.59,3.88,-24.79,-115.59,3.88,-24.79,-115.18,3.88,-25.32,-115.18,3.88,-25.32,-114.93,3.88,-25.94,-114.93,3.88,-25.94,-114.86,3.88,-26.27]],
  ["grove-dongpo-lake","hefeng-island-and-bridges","hefeng-roof",[-142.94,2.83,27.9,-146.06,2.83,27.9,-146.06,2.83,33.3,-142.94,2.83,33.3]],
  ["grove-dongpo-lake","dongpo-pavilion-complex","dongpo-roof",[-146.52,4.2,77.05,-163.48,4.2,77.05,-164.11,4.2,77.17,-164.11,4.2,89.23,-164.11,4.2,89.23,-162.74,4.68,89.23,-145.89,4.2,77.17,-147.26,4.68,77.17,-145.89,4.2,89.23,-145.89,4.2,77.17]],
  ["grove-dongpo-lake","dongpo-pavilion-complex","dongpo-roof",[-160.94,6.2,79.27,-162.31,5.72,79.27,-162.31,5.72,87.13,-160.94,6.2,87.13,-147.69,5.72,79.27,-149.06,6.2,79.27,-149.06,6.2,87.13,-147.69,5.72,87.13]],
  ["grove-dongpo-lake","dongpo-pavilion-complex","dongpo-roof",[-160.02,4.04,95.25,-149.98,4.04,95.25,-149.98,4.04,95.25,-149.98,5.36,91.7]],
  ["grove-dongpo-lake","bianzhou-pavilion-1to1","bianzhou-roof",[-165.47,4.57,88.94,-170.1,6.53,90.27,-162.2,4.57,100.33,-165.47,4.57,88.94,-174.63,4.57,91.58,-171.36,4.57,102.96,-171.36,4.57,102.96,-166.73,6.53,101.63]],
  ["zhongshan-library","zhongshan-library-building","zl-lib-roof",[-191.21,8.13,-32.14,-190.66,8.13,-22.5,-173.24,8.13,-33.16,-191.21,8.13,-32.14,-172.69,8.13,-23.52,-173.24,8.13,-33.16,-187.7,9.99,-29.08,-187.52,9.99,-25.93,-176.38,9.99,-29.73,-187.7,9.99,-29.08,-187.52,9.99,-25.93,-176.2,9.99,-26.58,-176.2,9.99,-26.58,-176.38,9.99,-29.73]],
  ["east-avenue","avenue-gallery-neighbors","ave-red-glazed-tile",[102.37,3.31,-51.4,102.37,3.31,82.8]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,13.97,-58.7,104.25,13.97,-36.3]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,12.57,-35.2,104.25,12.57,-12.3]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,14.77,-11.2,104.25,14.77,13.7]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,11.37,15.1,104.25,11.37,37.7]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,13.57,39.1,104.25,13.57,61.7]],
  ["east-avenue","avenue-gallery-neighbors","ave-roof-dark",[104.25,12.17,63.1,104.25,12.17,82.3,104.25,12.17,82.3,115.85,12.17,82.3]],
  ["east-avenue","equipment-room-1to1","ave-equip-roof",[84.7,3.59,63.25,79.68,4.71,63.25,84.7,3.59,84.15,84.7,3.59,63.25]],
  ["east-avenue","equipment-room-1to1","ave-equip-roof",[74.7,3.59,63.25,74.7,3.59,84.15,74.7,3.59,84.15,79.72,4.71,84.15]],
  ["east-avenue","garbage-shelter-1to1","ave-roof-dark",[98.1,5.29,82.45,98.1,5.29,92.55,98.1,5.29,92.55,105.2,5.29,92.55,105.2,5.29,92.55,105.2,5.29,82.45]],
  ["east-avenue","garbage-shelter-1to1","ave-roof-dark",[99.05,4.36,105.65,106.15,4.36,105.65,106.15,4.36,105.65,106.15,4.36,92.05]],
  ["east-avenue","garbage-shelter-1to1","ave-roof-dark",[99.65,4.02,102.65,93.15,4.02,102.65,93.15,4.02,115.15,99.65,4.02,115.15]],
  ["east-dorms","dorm-3-1to1","drm-roof-flat",[33.74,16.97,-1.39,33.74,16.97,11.79,33.74,16.97,11.79,89.26,16.97,11.79,89.26,16.97,11.79,89.26,16.97,-1.39]],
  ["east-dorms","dorm-3-1to1","drm-roof-flat",[33.49,16.7,11.97,33.49,16.7,15.83,33.49,16.7,15.83,37.11,16.7,15.83,37.11,16.7,15.83,37.11,16.7,11.97,85.89,16.7,11.97,85.89,16.7,15.83,85.89,16.7,15.83,89.51,16.7,15.83,89.51,16.7,15.83,89.51,16.7,11.97]],
  ["east-dorms","dorm-3-1to1","drm-shed-blue",[26.51,2.4,-1.4,26.51,2.4,16.4,26.51,2.4,16.4,29.49,2.72,16.4]],
  ["east-dorms","dorm-2-1to1","drm-roof-flat",[89.25,10.73,20.75,32.05,10.73,20.75,89.25,10.73,30.45,89.25,10.73,20.75]],
  ["east-dorms","dorm-2-1to1","drm-shed-cyan",[25.05,2.42,24.13,25.05,2.42,19.17]],
  ["east-dorms","dorm-2-1to1","drm-shed-white",[25.05,2.42,14.27,20.16,3.16,14.27,25.05,2.42,19.23,25.05,2.42,14.27]],
  ["east-dorms","dorm-2-1-courtyard","drm-roof-flat",[36.6,3.21,39.72,36.6,3.21,44.78,46.4,3.21,39.72,36.6,3.21,39.72,36.6,3.21,44.78,46.4,3.21,44.78,46.4,3.21,44.78,46.4,3.21,39.72]],
  ["east-dorms","dorm-1-1to1","drm-roof-brown",[90.7,13.92,45.86,34.2,13.92,45.86]],
  ["east-dorms","dorm-1-1to1","drm-roof-brown",[34.2,13.92,56.94,90.7,13.92,56.94]],
  ["south-complex","fuzhong-teaching-1to1","sou-roof-flat",[-56.1,11.46,101.8,-56.1,11.46,117,-3.6,11.46,101.8,-56.1,11.46,101.8,-56.1,11.46,117,-3.6,11.46,117,-3.6,11.46,117,-3.6,11.46,101.8]],
  ["south-complex","comprehensive-bldg-1to1","sou-roof-flat",[-14.75,23.48,136.25,-14.75,23.48,172.25,-14.75,23.48,172.25,-3.45,23.48,172.25,-3.45,23.48,172.25,-3.45,23.48,136.25]],
  ["south-complex","comprehensive-bldg-1to1","sou-roof-flat",[-34.8,19.73,118.7,-45.2,19.73,118.7]],
  ["south-complex","south-dorms-shed-1to1","sou-roof-flat",[13.75,11.33,103.25,13.75,11.33,114.75,93.25,11.33,103.25,13.75,11.33,103.25,13.75,11.33,114.75,93.25,11.33,114.75,93.25,11.33,114.75,93.25,11.33,103.25]],
  ["south-complex","south-dorms-shed-1to1","sou-post-roof",[10.63,2.74,103.03,10.63,2.74,105.57,13.38,2.74,103.03,10.63,2.74,103.03,10.63,2.74,105.57,13.38,2.74,105.57]],
  ["south-complex","south-dorms-shed-1to1","sou-post-roof",[10.57,3.03,102.98,10.57,3.03,105.62,13.43,3.03,102.98,10.57,3.03,102.98,10.57,3.03,105.62,13.43,3.03,105.62]],
  ["south-complex","south-dorms-shed-1to1","sou-roof-flat",[15.3,3.79,138.7,15.3,3.79,144.5,15.3,3.79,144.5,30.3,3.79,144.5,30.3,3.79,144.5,30.3,3.79,138.7]],
  ["south-complex","south-dorms-shed-1to1","sou-roof-flat",[-20.75,14.33,175.65,-20.75,14.33,187.55,-20.75,14.33,187.55,28.75,14.33,187.55,28.75,14.33,187.55,28.75,14.33,175.65]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-269.06,21.62,-48.31,-265.71,21.62,-37.57,-245.73,21.62,-55.57,-269.06,21.62,-48.31,-265.71,21.62,-37.57,-242.38,21.62,-44.83,-242.38,21.62,-44.83,-245.73,21.62,-55.57,-257.68,23.91,-49.35,-256.29,23.91,-44.89,-253.71,23.91,-50.59,-257.68,23.91,-49.35,-256.29,23.91,-44.89,-252.31,23.91,-46.12,-252.31,23.91,-46.12,-253.71,23.91,-50.59]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-244.33,21.62,-56.27,-240.89,21.62,-45.24,-222.81,21.62,-62.98,-244.33,21.62,-56.27,-240.89,21.62,-45.24,-219.37,21.62,-51.95,-219.37,21.62,-51.95,-222.81,21.62,-62.98,-237.28,23.91,-55.81,-235.89,23.91,-51.34,-233.31,23.91,-57.05,-237.28,23.91,-55.81,-235.89,23.91,-51.34,-231.92,23.91,-52.58,-231.92,23.91,-52.58,-233.31,23.91,-57.05]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-220.6,21.61,-63.35,-217.29,21.61,-53.33,-201.29,21.61,-69.73,-220.6,21.61,-63.35,-217.29,21.61,-53.33,-197.98,21.61,-59.71,-197.98,21.61,-59.71,-201.29,21.61,-69.73,-211.29,23.91,-64.28,-209.83,23.91,-59.84,-207.34,23.91,-65.59,-211.29,23.91,-64.28,-209.83,23.91,-59.84,-205.88,23.91,-61.14,-205.88,23.91,-61.14,-207.34,23.91,-65.59]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-199.07,12.46,-71.42,-195.8,12.46,-61.92,-163.2,12.46,-83.78,-199.07,12.46,-71.42,-195.8,12.46,-61.92,-159.93,12.46,-74.28,-159.93,12.46,-74.28,-163.2,12.46,-83.78,-192.73,14.76,-71.72,-191.21,14.76,-67.29,-188.8,14.76,-73.07,-192.73,14.76,-71.72,-191.21,14.76,-67.29,-187.28,14.76,-68.65,-187.28,14.76,-68.65,-188.8,14.76,-73.07,-173.35,14.76,-78.4,-171.83,14.76,-73.97,-169.42,14.76,-79.75,-173.35,14.76,-78.4,-171.83,14.76,-73.97,-167.89,14.76,-75.33,-167.89,14.76,-75.33,-169.42,14.76,-79.75]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-160.09,18.57,-86.16,-156.45,18.57,-75.09,-137.63,18.57,-93.55,-160.09,18.57,-86.16,-156.45,18.57,-75.09,-133.99,18.57,-82.48,-133.99,18.57,-82.48,-137.63,18.57,-93.55,-149.04,20.86,-87.07,-147.58,20.86,-82.63,-145.09,20.86,-88.37,-149.04,20.86,-87.07,-147.58,20.86,-82.63,-143.63,20.86,-83.93,-143.63,20.86,-83.93,-145.09,20.86,-88.37]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-134.34,12.47,-94.97,-130.86,12.47,-85.76,-110.54,12.47,-103.96,-134.34,12.47,-94.97,-130.86,12.47,-85.76,-107.06,12.47,-94.75,-107.06,12.47,-94.75,-110.54,12.47,-103.96,-122.82,14.76,-97.52,-121.16,14.76,-93.14,-118.93,14.76,-98.99,-122.82,14.76,-97.52,-121.16,14.76,-93.14,-117.27,14.76,-94.62,-117.27,14.76,-94.62,-118.93,14.76,-98.99]],
  ["north-teacher-dorms","north-teacher-dorm-buildings","ntd-roof-grey",[-108.58,18.57,-106.57,-103.8,18.57,-94.43,-89,18.57,-114.27,-108.58,18.57,-106.57,-103.8,18.57,-94.43,-84.22,18.57,-102.13,-84.22,18.57,-102.13,-89,18.57,-114.27,-98.55,20.86,-106.98,-96.84,20.86,-102.63,-94.68,20.86,-108.51,-98.55,20.86,-106.98,-96.84,20.86,-102.63,-92.97,20.86,-104.15,-92.97,20.86,-104.15,-94.68,20.86,-108.51]],
  ["northeast-art-apartments","teacher-east","ne-grey-roof",[-3.94,25.63,-142.03,-0.45,25.63,-130.95,27.65,25.63,-151.97,-3.94,25.63,-142.03,-0.45,25.63,-130.95,31.14,25.63,-140.89,31.14,25.63,-140.89,27.65,25.63,-151.97]],
  ["northeast-art-apartments","art-building-complex","ne-grey-roof",[72.58,4.8,-145.98,82.84,4.8,-148.14,91.9,4.06,-147.32,92.56,4.06,-147.46,92.56,4.06,-147.46,89.39,4.06,-162.57,91.9,7.58,-147.32,92.56,7.58,-147.46,92.56,7.58,-147.46,89.39,7.58,-162.57,91.9,10.48,-147.32,92.56,10.48,-147.46,92.56,10.48,-147.46,89.39,10.48,-162.57]],
  ["northeast-art-apartments","art-building-complex","ne-art-shed-blue",[95.64,2.79,-155.77,91.21,2.79,-154.84]],
  ["northeast-art-apartments","art-building-complex","ne-art-red-roof",[83.24,13.41,-145.34,87.73,14.18,-146.29,92.24,13.41,-147.24,89.01,13.41,-162.65,86.17,13.31,-168.79,76.42,14.52,-166.74,87.61,13.31,-161.93,86.17,13.31,-168.79,58.63,12.89,-162.67,60.09,12.89,-155.73,66.74,12.89,-164.37,62.7,13.92,-163.52]],
  ["northeast-art-apartments","teacher-apartments-12f","ne-grey-roof",[91.36,37.21,-196.73,92.1,37.21,-182.03,130.86,37.21,-198.7,91.36,37.21,-196.73,131.6,37.21,-184.01,130.86,37.21,-198.7,118.53,3.36,-180.66,125.13,3.36,-180.99]],
  ["northeast-art-apartments","teacher-apartments-12f","ne-grey-roof",[96.86,37.21,-183.16,97.61,37.21,-168.22,105.44,3.36,-165.91,112.03,3.36,-166.24]],
  ["dongxu-north","dongxu-dx-old","dx-old",[142.9,9.9,-198.97,142.9,9.9,-188.73,154.7,9.9,-198.97,142.9,9.9,-198.97,154.7,9.9,-188.73,154.7,9.9,-198.97,142.8,9.9,-177.38,142.8,9.9,-167.22,156.7,9.9,-167.22,156.7,9.9,-177.38,144.43,9.9,-153.37,144.43,9.9,-145.82,144.43,9.9,-145.82,158.9,9.9,-145.82,158.9,9.9,-145.82,158.9,9.9,-153.37,150.2,13.01,-117.57,150.2,13.01,-111.43,160.7,13.01,-117.57,150.2,13.01,-117.57,150.2,13.01,-111.43,160.7,13.01,-111.43,160.7,13.01,-111.43,160.7,13.01,-117.57,145.5,13.01,-105.77,145.5,13.01,-98.57,156.2,13.01,-105.77,145.5,13.01,-105.77,156.2,13.01,-98.57,156.2,13.01,-105.77,194.93,6.76,-136.1,185.65,6.76,-136.1,194.93,6.76,-102.74,194.93,6.76,-136.1,183.5,3.37,-136.08,183.5,3.37,-131.94,182.49,3.37,-131.91,182.49,3.37,-127.78,182.89,3.37,-127.75,182.89,3.37,-123.61,182.73,3.37,-123.58,182.73,3.37,-119.44,183.5,3.37,-119.41,183.5,3.37,-115.27,182.49,3.37,-115.24,182.49,3.37,-111.1,182.89,3.37,-111.07,182.89,3.37,-106.92,182.73,3.37,-106.9,182.73,3.37,-102.75,190.41,8.97,-120.58,190.41,8.97,-116.26,193.63,8.97,-116.26,193.63,8.97,-120.58,186.25,6.79,-86.47,186.25,6.79,-80.83,196.05,6.79,-80.83,196.05,6.79,-86.47,186.9,13.01,-80.57,186.9,13.01,-72.78,199.68,13.01,-80.57,186.9,13.01,-80.57,199.68,13.01,-72.78,199.68,13.01,-80.57,203,12.2,-89.65,203,12.2,-75.95,213.4,12.2,-89.65,203,12.2,-89.65,203,12.2,-75.95,213.4,12.2,-75.95,213.4,12.2,-75.95,213.4,12.2,-89.65,212.15,14.68,-88.35,207.37,14.68,-88.35,207.37,14.68,-84.65,212.15,14.68,-84.65]],
  ["dongxu-north","dongxu-dx-tar","dx-tar",[142.85,10.01,-199,142.85,10.01,-188.7,154.75,10.01,-199,142.85,10.01,-199,154.75,10.01,-188.7,154.75,10.01,-199,142.85,13.13,-188.7,142.85,13.13,-177.4,155.65,13.13,-188.7,142.85,13.13,-188.7,142.85,13.13,-177.4,155.65,13.13,-177.4,155.65,13.13,-177.4,155.65,13.13,-188.7,142.75,10.01,-177.4,142.75,10.01,-167.2,156.75,10.01,-167.2,156.75,10.01,-177.4,142.75,13.13,-167.1,142.75,13.13,-160.6,157.45,13.13,-167.1,142.75,13.13,-167.1,142.75,13.13,-160.6,157.45,13.13,-160.6,157.45,13.13,-160.6,157.45,13.13,-167.1,142.75,10.01,-160.6,142.75,10.01,-153.5,158.15,10.01,-153.5,158.15,10.01,-160.6,144.38,10.01,-153.4,144.38,10.01,-145.8,144.38,10.01,-145.8,158.95,10.01,-145.8,158.95,10.01,-145.8,158.95,10.01,-153.4,147.95,6.91,-145.8,147.95,6.91,-140.6,147.95,6.91,-140.6,158.65,6.91,-140.6,158.65,6.91,-140.6,158.65,6.91,-145.8,146.15,13.13,-136.7,146.15,13.13,-128.3,158.05,13.13,-136.7,146.15,13.13,-136.7,146.15,13.13,-128.3,158.05,13.13,-128.3,158.05,13.13,-128.3,158.05,13.13,-136.7,150.15,13.13,-117.6,150.15,13.13,-111.4,160.75,13.13,-117.6,150.15,13.13,-117.6,150.15,13.13,-111.4,160.75,13.13,-111.4,160.75,13.13,-111.4,160.75,13.13,-117.6,148.85,10.01,-111.4,148.85,10.01,-105.9,161.25,10.01,-105.9,161.25,10.01,-111.4,145.45,13.13,-105.8,145.45,13.13,-98.55,156.25,13.13,-105.8,145.45,13.13,-105.8,156.25,13.13,-98.55,156.25,13.13,-105.8,183.26,3.53,-136.09,183.26,3.53,-131.94,182.64,3.52,-127.74,182.64,3.52,-123.61,182.49,3.51,-123.57,182.49,3.51,-119.44,183.26,3.53,-119.4,183.26,3.53,-115.27,182.25,3.5,-115.23,182.25,3.5,-111.1,182.64,3.52,-111.06,182.64,3.52,-106.93,182.49,3.51,-106.89,182.49,3.51,-102.76,184.5,6.93,-136.2,184.5,6.93,-102.64,195.05,6.93,-136.2,184.5,6.93,-136.2,195.05,6.93,-102.64,195.05,6.93,-136.2,190.26,9.11,-120.75,190.26,9.11,-116.09,193.78,9.11,-116.09,193.78,9.11,-120.75,186.05,10.01,-102.7,186.05,10.01,-94.3,197.75,10.01,-102.7,186.05,10.01,-102.7,197.75,10.01,-94.3,197.75,10.01,-102.7,186.27,10.01,-94.3,186.27,10.01,-86.5,186.27,10.01,-86.5,198.37,10.01,-86.5,198.37,10.01,-86.5,198.37,10.01,-94.3,186.2,6.91,-86.5,186.2,6.91,-80.8,196.1,6.91,-80.8,196.1,6.91,-86.5,186.85,13.13,-80.6,186.85,13.13,-72.75,199.73,13.13,-80.6,186.85,13.13,-80.6,199.73,13.13,-72.75,199.73,13.13,-80.6,185.85,13.13,-72.6,185.85,13.13,-65.5,185.85,13.13,-65.5,199.35,13.13,-65.5,199.35,13.13,-65.5,199.35,13.13,-72.6,184.24,10.01,-65.5,184.24,10.01,-55.2,184.24,10.01,-55.2,199.14,10.01,-55.2,199.14,10.01,-55.2,199.14,10.01,-65.5,204.92,15.36,-193.08,204.92,15.36,-150.92,217.18,15.36,-193.08,204.92,15.36,-193.08,204.92,15.36,-150.92,217.18,15.36,-150.92,217.18,15.36,-150.92,217.18,15.36,-193.08,207.92,18.4,-125.57,207.92,18.4,-93.43,218.48,18.4,-125.57,207.92,18.4,-125.57,207.92,18.4,-93.43,218.48,18.4,-93.43,218.48,18.4,-93.43,218.48,18.4,-125.57,227.93,33.66,-141.87,227.93,33.66,-120.73,242.9,33.66,-141.87,227.93,33.66,-141.87,227.93,33.66,-120.73,242.9,33.66,-120.73,242.9,33.66,-120.73,242.9,33.66,-141.87,231.92,33.66,-117.88,231.92,33.66,-93.73,247.2,33.66,-117.88,231.92,33.66,-117.88,231.92,33.66,-93.73,247.2,33.66,-93.73,247.2,33.66,-93.73,247.2,33.66,-117.88,221.92,33.66,-82.53,221.92,33.66,-63.67,236.48,33.66,-82.53,221.92,33.66,-82.53,221.92,33.66,-63.67,236.48,33.66,-63.67,236.48,33.66,-63.67,236.48,33.66,-82.53,202.92,12.3,-89.72,202.92,12.3,-75.87,213.47,12.3,-89.72,202.92,12.3,-89.72,202.92,12.3,-75.87,213.47,12.3,-75.87,213.47,12.3,-75.87,213.47,12.3,-89.72,214.97,15.36,-74.07,202.92,15.36,-74.07,202.92,15.36,-56.73,214.97,15.36,-56.73,214.97,15.36,-56.73,214.97,15.36,-74.07]],
  ["dongxu-north","dongxu-dx-chalk","dx-chalk",[188.48,6.76,-198,179.2,6.76,-198,181.51,6.76,-143.78,190.79,6.76,-143.78,205,15.25,-193,205,15.25,-151,217.1,15.25,-193,205,15.25,-193,205,15.25,-151,217.1,15.25,-151,217.1,15.25,-151,217.1,15.25,-193,210.08,17.73,-189.01,210.08,17.73,-177.67,215.65,17.73,-189.01,210.08,17.73,-189.01,210.08,17.73,-177.67,215.65,17.73,-177.67,215.65,17.73,-177.67,215.65,17.73,-189.01,208,18.3,-125.5,208,18.3,-93.5,218.4,18.3,-125.5,208,18.3,-125.5,208,18.3,-93.5,218.4,18.3,-93.5,218.4,18.3,-93.5,218.4,18.3,-125.5,212.37,20.78,-122.46,212.37,20.78,-113.82,217.15,20.78,-122.46,212.37,20.78,-122.46,212.37,20.78,-113.82,217.15,20.78,-113.82,217.15,20.78,-113.82,217.15,20.78,-122.46,232,33.55,-117.8,232,33.55,-93.8,247.12,33.55,-117.8,232,33.55,-117.8,232,33.55,-93.8,247.12,33.55,-93.8,247.12,33.55,-93.8,247.12,33.55,-117.8,238.35,36.03,-115.52,238.35,36.03,-109.04,245.3,36.03,-115.52,238.35,36.03,-115.52,238.35,36.03,-109.04,245.3,36.03,-109.04,245.3,36.03,-109.04,245.3,36.03,-115.52,201.7,3.27,-74,201.7,3.27,-69.7,201.7,6.32,-74,201.7,6.32,-69.7,201.7,9.37,-74,201.7,9.37,-69.7,201.7,12.42,-74,201.7,12.42,-69.7,201.7,3.27,-65.4,201.7,3.27,-61.1,201.7,6.32,-65.4,201.7,6.32,-61.1,201.7,9.37,-65.4,201.7,9.37,-61.1,201.7,12.42,-65.4,201.7,12.42,-61.1]],
  ["dongxu-north","dongxu-dx-blue","dx-blue",[145.62,11.63,-198.81,145.62,11.63,-188.89,156.72,3.23,-188.74,156.72,3.23,-198.96,146,11.59,-177.21,146,11.59,-167.39,158.72,3.23,-167.24,158.72,3.23,-177.36,147.97,14.75,-105.61,147.97,14.75,-98.74,147.97,14.79,-98.72,153.73,15.05,-98.72,158.22,3.23,-98.59,158.22,3.23,-105.76,188.98,14.71,-72.41,188.98,14.71,-65.69,188.98,14.71,-65.69,196.21,15.04,-65.69,188.98,14.76,-65.66,196.21,15.08,-65.66,183.88,3.23,-72.56,183.88,3.23,-65.54,209.65,3,-141.3,209.65,3,-128.7,209.65,3,-128.7,216.34,3.3,-128.7,209.65,3.04,-128.67,216.34,3.34,-128.67]],
  ["dongxu-north","dongxu-dx-rust","dx-rust",[145.83,14.73,-188.51,145.83,14.73,-177.59,145.83,14.73,-177.59,152.67,15.03,-177.59,145.83,14.77,-177.57,152.67,15.07,-177.57,147.76,11.59,-153.21,147.76,11.59,-145.99,147.76,11.59,-145.99,155.57,11.94,-145.99,147.76,11.63,-145.97,155.57,11.99,-145.97,188.5,8.54,-86.31,188.5,8.54,-80.99]],
  ["dongxu-north","dongxu-dx-ivory","dx-ivory",[142.8,13.01,-167.07,142.8,13.01,-160.63,157.4,13.01,-167.07,142.8,13.01,-167.07,142.8,13.01,-160.63,157.4,13.01,-160.63,157.4,13.01,-160.63,157.4,13.01,-167.07,142.8,9.9,-160.58,142.8,9.9,-153.53,158.1,9.9,-153.53,158.1,9.9,-160.58,148,6.79,-145.77,148,6.79,-140.63,148,6.79,-140.63,158.6,6.79,-140.63,158.6,6.79,-140.63,158.6,6.79,-145.77,148.9,9.9,-111.37,148.9,9.9,-105.93,161.2,9.9,-105.93,161.2,9.9,-111.37,186.1,9.9,-102.67,186.1,9.9,-94.33,197.7,9.9,-102.67,186.1,9.9,-102.67,197.7,9.9,-94.33,197.7,9.9,-102.67,185.9,13.01,-72.58,185.9,13.01,-65.53,185.9,13.01,-65.53,199.3,13.01,-65.53,199.3,13.01,-65.53,199.3,13.01,-72.58,214.9,15.25,-74,203,15.25,-74,203,15.25,-56.8,214.9,15.25,-56.8,214.9,15.25,-56.8,214.9,15.25,-74,208,17.73,-72.37,208,17.73,-67.72,213.47,17.73,-72.37,208,17.73,-72.37,208,17.73,-67.72,213.47,17.73,-67.72,213.47,17.73,-67.72,213.47,17.73,-72.37]],
  ["dongxu-north","dongxu-dx-sky","dx-sky",[146.32,11.58,-160.41,146.32,11.58,-153.69,160.12,3.23,-153.54,160.12,3.23,-160.56,152.62,14.75,-117.41,152.62,14.75,-111.59,152.62,14.75,-111.59,158.28,15.01,-111.59,152.62,14.79,-111.56,158.28,15.05,-111.56,162.72,3.23,-111.44,162.72,3.23,-117.56,143.11,6.24,-153.16,143.11,6.24,-146.15,154.68,16.11,-98.07,149.63,16.26,-98.07,154.68,16.11,-87.42,154.68,16.11,-98.07,154.68,16.15,-98.1,149.63,16.31,-98.1,182.25,3.5,-131.91,182.25,3.5,-127.78,188.77,11.62,-102.51,188.77,11.62,-94.49,188.77,11.62,-94.49,195.03,11.91,-94.49,188.77,11.67,-94.47,195.03,11.95,-94.47,184.08,3.23,-102.66,184.08,3.23,-94.34]],
  ["dongxu-north","dongxu-dx-clay","dx-clay",[143.76,4.69,-128.33,143.76,4.69,-117.67,143.76,4.69,-117.67,151,6.68,-117.67,158.04,4.69,-117.67,158.04,4.69,-128.33,142.71,3.64,-118.05,142.71,3.64,-111.74,142.68,3.36,-111.91,142.68,3.36,-106.1,176.36,6.54,-198.07,176.36,6.54,-172.91,189.06,6.54,-198.07,182.73,8.16,-198.07,189.06,6.54,-172.91,189.06,6.54,-198.07,178.67,6.54,-173.05,178.67,6.54,-143.72,178.67,6.54,-143.72,185,8.16,-143.72,191.37,6.54,-143.72,191.37,6.54,-173.05]],
]
