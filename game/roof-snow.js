import * as T from 'three/webgpu'

const {min,max,abs,ceil,sin,cos,exp,sqrt,floor,hypot}=Math
const {smoothstep}=T.MathUtils
const clamp=(x,a=0,b=1)=>min(b,max(a,x))

// Only real exterior roof surfaces.  Material names in this table were matched
// against the campus GLB: a substring such as "roof", "clay" or "ridge" alone
// is not enough (lobby tiles, balcony rails, soffits and background boxes all
// reuse architectural words).
export const ROOF_MATERIALS=Object.freeze({
  'wc-flat-roof':'flat','wc-clay-roof':'clay','wc-clay-roof-rust':'clay','wc-paifang-roof':'pavilion',
  'ec-roof-dark':'flat','ec-old-tile-roof':'clay','ec-red-glazed-tile':'glazed',
  'eg-roof-dark':'flat','eg-booth-roof':'flat','eg-nbr-blue-roof':'metal','eg-nbr-awning':'awning',
  'spt-gym-roof':'metal',
  'tb-roof-dark':'flat','tb-kiosk-roof':'flat',
  'zl-lib-roof':'flat',
  'ave-roof-dark':'flat','ave-equip-roof':'clay','ave-red-glazed-tile':'glazed',
  'drm-roof-flat':'flat','drm-roof-brown':'clay','drm-shed-blue':'metal',
  'drm-shed-white':'metal','drm-shed-cyan':'metal',
  'sou-roof-flat':'flat','sou-roof-tilered':'clay','sou-shed-roof':'metal','sou-post-roof':'flat',
  'ntd-roof-grey':'flat','ne-grey-roof':'flat','ne-art-red-roof':'clay','ne-art-shed-blue':'metal',
  'dx-tar':'flat','dx-old':'clay','dx-clay':'clay',
  'cen-roof-flat':'flat','t1-aged-tile':'clay','off-clay-tiles':'clay',
  'tianhan-roof':'pavilion','music-roof':'pavilion','hefeng-roof':'pavilion',
  'bianzhou-roof':'pavilion','dongpo-roof':'pavilion',
})

// Documented negative families: checked explicitly by the material policy
// instead of relying on a broad /roof|clay|metal/ expression.
export const ROOF_EXCLUSIONS=Object.freeze([
  'campus-edge-roof','campus-edge-tile','spt-soffit','spt-stage-ceil','lake-soffit-white',
  'eg-soffit-light','dongpo-gable-red','dongpo-ridge','zl-clay','zl-red-tile','zl-pane',
  'cen-office-redgranite','drm-plaster-wall','drm-cap-brown','drm-shed-wall','ne-clay',
  'glaze-red','glaze-gold','glaze-green','ave-ridge','ec-red-ridge','wc-paifang-ridge',
  'ave-equip-ridge',
])

// Depth is in metres. rough/wind are relative to the original roof profile;
// slide thins steep snow, roll makes the rounded cornice just inside an eave.
export const SNOW_PROFILES=Object.freeze({
  flat:{depth:.184,rough:1.02,wind:1.10,bank:true,slide:0,roll:0,shelter:1,spacing:.36,genericSpacing:.42},
  clay:{depth:.152,rough:.82,wind:.70,bank:false,slide:.38,roll:.82,shelter:1,spacing:.34,genericSpacing:.32},
  glazed:{depth:.124,rough:.74,wind:.58,bank:false,slide:.34,roll:.68,shelter:1,spacing:.32,genericSpacing:.30},
  pavilion:{depth:.138,rough:.80,wind:.66,bank:false,slide:.28,roll:.95,shelter:1,spacing:.32,genericSpacing:.30},
  metal:{depth:.112,rough:.56,wind:.42,bank:false,slide:.16,roll:.15,shelter:1,spacing:.32,genericSpacing:.30},
  awning:{depth:.106,rough:.52,wind:.38,bank:false,slide:.08,roll:0,shelter:1,spacing:.32,genericSpacing:.32},
})
const legacyDepths={roof:.168,rim:.134,unit:.112,sill:.077,awning:.17}
function legacyProfile(type){
  const depth=legacyDepths[type]||.168
  return {depth,rough:1,wind:1,bank:type==='roof'||type==='awning',slide:0,roll:0,shelter:0,
    spacing:type==='roof'||type==='awning'?.28:type==='unit'?.047:.112}
}
export function roofStyle(name){return Object.prototype.hasOwnProperty.call(ROOF_MATERIALS,name)?ROOF_MATERIALS[name]:null}

const unit=/ac-body|ac-white/
const sill=/tb-grey-tile|drm-eyebrow-grey|ne-white-trim/
const wall=/tb-beige-tile|drm-white-tile|ne-(?:art-mint|apt-white|te-cream)/
function kind(name,y,w,d){
  const short=min(w,d),long=max(w,d)
  if(short<.103||long<.47)return
  if(unit.test(name)&&short>.24&&long>.73&&long<1.3)return 'unit'
  if(sill.test(name)&&short<.65&&long>.8)return 'sill'
  if(name==='eg-nbr-awning'&&y>2.3)return 'awning'
  if(roofStyle(name)&&y>2.3)return short<.62?'rim':'roof'
  if(wall.test(name)){
    if(y>6&&short<.55&&long>1.2)return 'rim'
    if(name==='tb-beige-tile'&&abs(y-5.175)<.02&&abs(w*d-22.08)<.2)return 'awning'
    if(y>9&&short>1.5)return 'roof'
  }
}
const keyOf=q=>`${Math.round(q[0]*1000)},${Math.round(q[1]*1000)},${Math.round(q[2]*1000)}`
const edge2=(a,b)=>abs(a[0]-b[0])<=.012&&abs(a[2]-b[2])<=.012

// Immutable, connected components of the upward triangles of one material.
function components(tris){
  const parent=new Int32Array(tris.length)
  for(let i=0;i<parent.length;i++)parent[i]=i
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
  const owner=new Map()
  for(let i=0;i<tris.length;i++)for(const k of tris[i].keys){
    if(owner.has(k)){const a=find(i),b=find(owner.get(k));if(a!==b)parent[a]=b}else owner.set(k,i)
  }
  const groups=new Map()
  for(let i=0;i<tris.length;i++){
    const r=find(i);let g=groups.get(r)
    if(!g){g={tris:[],indices:[],area:0,ny:0,minY:Infinity,maxY:-Infinity,sumY:0,minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};groups.set(r,g)}
    const t=tris[i];g.tris.push(t);g.indices.push(i);g.area+=t.area;g.ny+=t.ny*t.area;g.sumY+=t.cy*t.area
    for(const q of t.v){g.minY=min(g.minY,q[1]);g.maxY=max(g.maxY,q[1]);g.minX=min(g.minX,q[0]);g.maxX=max(g.maxX,q[0]);g.minZ=min(g.minZ,q[2]);g.maxZ=max(g.maxZ,q[2])}
  }
  return [...groups.values()].map(g=>{
    const dx=g.maxX-g.minX,dz=g.maxZ-g.minZ
    return {...g,ny:g.ny/g.area,avgY:g.sumY/g.area,aspect:max(dx,dz)/max(.001,min(dx,dz)),width:min(dx,dz)}
  })
}

// Mixed materials that also describe steps, wall copings or ground floors.
function isRealRoofComponent(name,c){
  if(name==='ne-grey-roof'){
    if(c.area<9.5||c.maxY<2.3||c.avgY<=2.3)return false
    // Long, low strips at y≈2.55 are the running-track wall coping.
    if(c.avgY<2.9&&c.area<20&&c.aspect>3)return false
    return true
  }
  if(name==='ntd-roof-grey')return c.area>=5&&c.avgY>2.3&&c.maxY>2.3
  return true
}

// These families either have no rectangular right-angle pair (round fan or
// four-triangle curved pavilion) or retain a substantial non-right tile panel.
const GENERIC_MIN={ 'wc-paifang-roof':3,'dongpo-roof':3,'off-clay-tiles':40,'sou-roof-flat':30,
  'tianhan-roof':1,'music-roof':1,'hefeng-roof':1 }

class MinHeap{
  constructor(){this.d=[];this.v=[]}
  push(d,v){
    const a=this.d,b=this.v;let i=a.length;a.push(d);b.push(v)
    while(i){const p=(i-1)>>1;if(a[p]<=d)break;a[i]=a[p];b[i]=b[p];i=p}a[i]=d;b[i]=v
  }
  pop(){
    const a=this.d,b=this.v,top={d:a[0],v:b[0]},ld=a.pop(),lv=b.pop()
    if(a.length){
      let i=0;const n=a.length
      while(true){let c=i*2+1;if(c>=n)break;if(c+1<n&&a[c+1]<a[c])c++;if(a[c]>=ld)break;a[i]=a[c];b[i]=b[c];i=c}
      a[i]=ld;b[i]=lv
    }
    return top
  }
  get length(){return this.d.length}
}

// Tessellate a non-rectangular connected roof patch and compute geodesic
// distance to its open rim.  Every original edge is sampled once and shared by
// both adjacent faces; a small fan closes each face around its centroid.  This
// conforming triangulation avoids T-junction cracks and false "eave" lines on
// curved pavilions, and is much cheaper than a dense grid on long thin tiles.
function buildGenericSurface(tris,style){
  const profile=SNOW_PROFILES[style],spacing=profile.genericSpacing
  const map=new Map(),xs=[],ys=[],zs=[],inds=[]
  let ny=0,area=0
  function vertex(x,y,z){
    const k=`${Math.round(x*1e4)},${Math.round(y*1e4)},${Math.round(z*1e4)}`
    let v=map.get(k)
    if(v===undefined){v=xs.length;map.set(k,v);xs.push(x);ys.push(y);zs.push(z)}
    return v
  }
  const raw=[]
  for(const tri of tris){
    ny+=tri.ny*tri.area;area+=tri.area
    const ids=tri.v.map(q=>vertex(q[0],q[1],q[2]))
    if(ids[0]!==ids[1]&&ids[1]!==ids[2]&&ids[2]!==ids[0])raw.push(ids)
  }
  const edges=new Map()
  function edge(a,b){
    const flip=a>b,lo=flip?b:a,hi=flip?a:b,k=`${lo}/${hi}`
    let list=edges.get(k)
    if(!list){
      const dx=xs[hi]-xs[lo],dy=ys[hi]-ys[lo],dz=zs[hi]-zs[lo]
      const n=max(1,ceil(hypot(dx,dy,dz)/spacing))
      list=[lo]
      for(let i=1;i<n;i++)list.push(vertex(xs[lo]+dx*i/n,ys[lo]+dy*i/n,zs[lo]+dz*i/n))
      list.push(hi);edges.set(k,list)
    }
    return flip?list.slice().reverse():list
  }
  for(const [a,b,c] of raw){
    const boundary=[...edge(a,b).slice(0,-1),...edge(b,c).slice(0,-1),...edge(c,a).slice(0,-1)]
    const loop=[]
    for(const v of boundary)if(v!==loop[loop.length-1])loop.push(v)
    if(loop.length>1&&loop[0]===loop[loop.length-1])loop.pop()
    if(loop.length<3)continue
    const centre=xs.length
    xs.push((xs[a]+xs[b]+xs[c])/3);ys.push((ys[a]+ys[b]+ys[c])/3);zs.push((zs[a]+zs[b]+zs[c])/3)
    for(let i=0;i<loop.length;i++){
      const p=loop[i],q=loop[(i+1)%loop.length]
      if(p!==q)inds.push(centre,p,q)
    }
  }
  const count=xs.length,edgeCount=new Map()
  for(let i=0;i<inds.length;i+=3)for(const [a,b] of [[inds[i],inds[i+1]],[inds[i+1],inds[i+2]],[inds[i+2],inds[i]]]){
    const k=a<b?a*count+b:b*count+a;edgeCount.set(k,(edgeCount.get(k)||0)+1)
  }
  const adj=Array.from({length:count},()=>[]),dist=new Float64Array(count);dist.fill(Infinity)
  const heap=new MinHeap()
  const seed=v=>{if(dist[v]!==0){dist[v]=0;heap.push(0,v)}}
  for(const [k,n] of edgeCount){
    const a=floor(k/count),b=k%count,wt=hypot(xs[a]-xs[b],ys[a]-ys[b],zs[a]-zs[b])
    adj[a].push([b,wt]);adj[b].push([a,wt]);if(n===1){seed(a);seed(b)}
  }
  while(heap.length){
    const {d,v}=heap.pop();if(d!==dist[v])continue
    for(const [w,wt] of adj[v])if(d+wt<dist[w]){dist[w]=d+wt;heap.push(dist[w],w)}
  }
  for(let i=0;i<count;i++)if(!Number.isFinite(dist[i]))dist[i]=0
  return {xs,ys,zs,inds,dist,ny:area?clamp(ny/area):1}
}

// Pair upward right triangles by the shared diagonal, retaining the two
// original local axes. This preserves rotated blocks, pitched tiles and the
// exact legacy local axes consumed by roofCaps.
export function roofCollector(){
  const classic=[],roofs=[],seen=new Set(),seenQuads=new Set(),buffers=new Map()
  let dirty=false,built=false
  const quadKey=(o,u,v)=>[[o.x,o.y,o.z],[o.x+u.x,o.y+u.y,o.z+u.z],
    [o.x+v.x,o.y+v.y,o.z+v.z],[o.x+u.x+v.x,o.y+u.y+v.y,o.z+u.z+v.z]]
    .map(q=>q.map(x=>Math.round(x*1000)).join(',')).sort().join('/')
  function sampleLegacy(p,index,name){
    const pending=new Map()
    for(let i=0;i<index.length;i+=3){
      const ids=[3*index[i],3*index[i+1],3*index[i+2]]
      if(p[ids[0]+1]<.85)continue
      const pts=ids.map(j=>new T.Vector3().fromArray(p,j))
      for(let k=0;k<3;k++){
        const o=pts[k],a=pts[(k+1)%3],b=pts[(k+2)%3]
        const u=a.clone().sub(o),v=b.clone().sub(o),w=u.length(),d=v.length()
        if(u.z*v.x-u.x*v.z<w*d*.88||abs(u.dot(v))>.012*w*d)continue
        const type=kind(name,o.y,w,d)
        if(!type)break
        const key=[a,b].map(pt=>pt.toArray().map(x=>Math.round(x*1000)).join(',')).sort().join('/')
        const first=pending.get(key)
        if(!first)pending.set(key,{o,u,v,w,d,type})
        else if(!seen.has(key)&&first.o.clone().add(o).sub(a).sub(b).length()<.025){
          seen.add(key);first.material=name;classic.push(first)
        }
        break
      }
    }
  }
  function sample(p,index,name,solid){
    if(!solid)return
    const style=roofStyle(name)
    if(!style){
      if(![unit,sill,wall].some(re=>re.test(name)))return
      sampleLegacy(p,index,name);return
    }
    let buf=buffers.get(name)
    if(!buf){buf={tris:[],keys:new Set()};buffers.set(name,buf)}
    for(let i=0;i<index.length;i+=3){
      const a=3*index[i],b=3*index[i+1],c=3*index[i+2]
      if(max(p[a+1],p[b+1],p[c+1])<.85)continue
      const A=[p[a],p[a+1],p[a+2]],B=[p[b],p[b+1],p[b+2]],C=[p[c],p[c+1],p[c+2]]
      const ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2],vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2]
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=hypot(nx,ny,nz)
      if(len<1e-8||ny/len<=.06)continue
      const keys=[keyOf(A),keyOf(B),keyOf(C)],key=[...keys].sort().join('/')
      if(buf.keys.has(key))continue
      buf.keys.add(key);dirty=true
      buf.tris.push({v:[A,B,C],keys,area:len*.5,ny:ny/len,cy:(A[1]+B[1]+C[1])/3})
    }
  }
  function finalize(){
    if(built&&!dirty)return
    dirty=false;built=true
    // Rebuild the geometric dedup index together with the roof list.  Keeping
    // the old set across finalize() calls would drop the already-collected
    // roofs when a later sample marks the collector dirty again.
    seenQuads.clear()
    const all=[]
    for(const p of classic){
      const qk=quadKey(p.o,p.u,p.v)
      if(!seenQuads.has(qk)){seenQuads.add(qk);all.push(p)}
    }
    for(const [name,buf] of buffers){
      const style=roofStyle(name),profile=SNOW_PROFILES[style]
      let tris=buf.tris
      if(name==='ne-grey-roof'||name==='ntd-roof-grey')tris=components(tris).filter(c=>isRealRoofComponent(name,c)).flatMap(c=>c.tris)
      const used=new Uint8Array(tris.length),pending=new Map()
      for(let ti=0;ti<tris.length;ti++){
        const tri=tris[ti];let chosen=null
        for(let k=0;k<3;k++){
          const o=tri.v[k],a=tri.v[(k+1)%3],b=tri.v[(k+2)%3]
          const u=[a[0]-o[0],a[1]-o[1],a[2]-o[2]],v=[b[0]-o[0],b[1]-o[1],b[2]-o[2]]
          const w=hypot(...u),d=hypot(...v)
          if(u[2]*v[0]-u[0]*v[2]<w*d*.88||abs(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])>.012*w*d)continue
          const type=kind(name,o[1],w,d)
          if(type&&w*d>=1.2)chosen={ti,o,u,v,w,d,type,a,b}
          break
        }
        if(!chosen)continue
        const {o,a,b}=chosen,key=[keyOf(a),keyOf(b)].sort().join('/')
        const first=pending.get(key)
        if(!first){pending.set(key,chosen);continue}
        if(used[first.ti]||used[ti])continue
        const dx=first.o[0]+o[0]-a[0]-b[0],dy=first.o[1]+o[1]-a[1]-b[1],dz=first.o[2]+o[2]-a[2]-b[2]
        if(hypot(dx,dy,dz)<.025){
          const qk=quadKey({x:first.o[0],y:first.o[1],z:first.o[2]},{x:first.u[0],y:first.u[1],z:first.u[2]},{x:first.v[0],y:first.v[1],z:first.v[2]})
          if(seenQuads.has(qk)){used[first.ti]=1;used[ti]=1;continue}
          seenQuads.add(qk)
          used[first.ti]=1;used[ti]=1
          all.push({o:new T.Vector3().fromArray(first.o),u:new T.Vector3().fromArray(first.u),v:new T.Vector3().fromArray(first.v),w:first.w,d:first.d,type:first.type,material:name,style,
            ny:clamp((first.u[2]*first.v[0]-first.u[0]*first.v[2])/(first.w*first.d))})
        }
      }
      const minArea=GENERIC_MIN[name]
      if(minArea){
        const left=tris.filter((_,i)=>!used[i])
        if(left.length)for(const c of components(left))if(c.area>=minArea){
          const generic=buildGenericSurface(c.tris,style)
          all.push({type:'roof',material:name,style,generic})
        }
      }
    }
    // Remove old roof/grid shells that are wholly underneath a replacement
    // roof, and the kiosk body top directly beneath its own weather roof.
    for(const p of all){
      if(!p.o||(p.material!=='dx-old'&&p.material!=='sou-post-roof'))continue
      let covered=true
      for(const s of [.05,.5,.95])for(const t of [.05,.5,.95]){
        const X=p.o.x+p.u.x*s+p.v.x*t,Y=p.o.y+p.u.y*s+p.v.y*t,Z=p.o.z+p.u.z*s+p.v.z*t
        let hit=false
        for(const q of all){
          if(!q.o||q===p||q.w*q.d<1.2)continue
          if(p.material==='dx-old'?q.material!=='dx-tar':q.material!==p.material)continue
          const det=q.u.x*q.v.z-q.u.z*q.v.x;if(abs(det)<1e-8)continue
          const rx=X-q.o.x,rz=Z-q.o.z,a=(rx*q.v.z-q.v.x*rz)/det,b=(q.u.x*rz-rx*q.u.z)/det
          if(a<-.02||a>1.02||b<-.02||b>1.02)continue
          if(q.o.y+q.u.y*a+q.v.y*b>=Y+.025){hit=true;break}
        }
        if(!hit){covered=false;break}
      }
      p._covered=covered
    }
    roofs.length=0
    for(const p of all)if(!p._covered){delete p._covered;roofs.push(p)}
    for(const p of all)delete p._covered
    all.length=0
  }
  const api={sample,get panels(){finalize();return roofs}}
  return api
}

export function roofCaps(panels,atlas,{points,base,idx},options={}){
  const {skipDetail=false,stepScale=1}=options
  const {data,width}=atlas.image
  function height(x,z){
    const i=floor((x+308)*width/512),j=floor((z+248)*width/512)
    if(i<0||i>=width||j<0||j>=width)return -8
    const k=(i+width*j)*4
    return (256*data[k]+data[k+1])/512-8
  }
  const count={roof:0,rim:0,unit:0,sill:0,awning:0}
  function texture(X,Z,depth,profile){
    const rough=.102*sin(X*3.4+Z*2.4+sin(Z*1.44))+.078*cos(Z*5.9-X*2.3+cos(X))+.044*sin(13*X+8*Z)+.031*cos(22*Z-14*X)
    const wind=.16*sin(X*.52+Z*.33)+.12*cos(X*.29-Z*.82)
    return 1+(depth/.168)*(rough*profile.rough+wind*profile.wind)
  }
  for(const panel of panels){
    const {type}=panel
    if(skipDetail&&(type==='unit'||type==='sill'))continue
    if(panel.generic){
      const g=panel.generic,profile=SNOW_PROFILES[panel.style]||legacyProfile(type)
      const {depth}=profile,inset=min(.23,depth*1.1),tilt=clamp((1-g.ny)/.62),slideFactor=1-profile.slide*tilt
      const offset=base.length
      count[type]=(count[type]||0)+1
      for(let i=0;i<g.xs.length;i++){
        const X=g.xs[i],Y=g.ys[i],Z=g.zs[i],d=g.dist[i],lip=min(d/inset,1)
        let shape=sqrt(lip*(2-lip))
        if(profile.roll&&!profile.bank)shape*=1+profile.roll*exp(-(((d-.082)/.09)**2))*(.4+.6*tilt)
        const sheltered=height(X,Z)-Y
        let factor=1
        if(profile.bank){
          const lee=max(height(X-.75,Z-.25),height(X-.34,Z-.11))-Y
          const wallH=max(height(X+.62,Z),height(X,Z+.62),height(X,Z-.62))-Y
          const bank=smoothstep(max(lee,wallH),.1,.49)
          factor=(1-smoothstep(sheltered,.06,.32))*(1+bank*(.49+.16*sin(X+Z*.67)))
        }else factor=1-profile.shelter*smoothstep(sheltered,.06,.34)
        const h=depth*(texture(X,Z,depth,profile)*factor*slideFactor*shape-.064)
        base.push(Y);points.push(X,Y+h,Z)
      }
      for(const k of g.inds)idx.push(offset+k)
      continue
    }
    const {o,u,v,w,d}=panel
    const profile=panel.style?SNOW_PROFILES[panel.style]:legacyProfile(type)
    if(!profile)continue
    const depth=profile.depth
    const X0=o.x+(u.x+v.x)*.5,Y0=o.y+(u.y+v.y)*.5,Z0=o.z+(u.z+v.z)*.5
    const roofLike=type==='roof'||type==='awning'
    // A stair penthouse may cover the centre; leave the original five probes.
    if(roofLike&&[[.5,.5],[.12,.12],[.88,.12],[.12,.88],[.88,.88]].every(([a,b])=>
      height(o.x+a*u.x+b*v.x,o.z+a*u.z+b*v.z)>o.y+a*u.y+b*v.y+.055))continue
    const spacing=profile.spacing*stepScale
    const nx=max(5,ceil(w/spacing)),nz=max(5,ceil(d/spacing))
    const inset=min(.23,depth*1.1,w*.23,d*.23)
    const axis=(k,n,len)=>k===0?0:k===n?len:k===1?inset*.32:k===n-1?len-inset*.32:inset+(len-2*inset)*(k-2)/(n-4)
    const ny=panel.ny===undefined?clamp((u.z*v.x-u.x*v.z)/(w*d)):panel.ny
    const tilt=clamp((1-ny)/.62),slideFactor=1-profile.slide*tilt
    count[type]++
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const a=axis(i,nx,w),b=axis(j,nz,d),s=a/w,t=b/d
      const X=o.x+u.x*s+v.x*t,Y=o.y+u.y*s+v.y*t,Z=o.z+u.z*s+v.z*t
      const edge=min(a,w-a,b,d-b),lip=min(edge/inset,1)
      let shape=sqrt(lip*(2-lip))
      if(profile.roll&&!profile.bank){
        const du=u.y>1e-4?a:u.y<-1e-4?w-a:Infinity
        const dv=v.y>1e-4?b:v.y<-1e-4?d-b:Infinity
        const eave=min(du,dv)
        if(Number.isFinite(eave))shape*=1+profile.roll*exp(-(((eave-.082)/.09)**2))*(.4+.6*tilt)
      }
      const sheltered=height(X,Z)-Y
      let factor=1
      if(profile.bank&&roofLike){
        const lee=max(height(X-.75,Z-.25),height(X-.34,Z-.11))-Y
        const wallH=max(height(X+.62,Z),height(X,Z+.62),height(X,Z-.62))-Y
        const bank=smoothstep(max(lee,wallH),.1,.49)
        factor=(1-smoothstep(sheltered,.06,.32))*(1+bank*(.49+.16*sin(X+Z*.67)))
      }else if(profile.shelter)factor=1-profile.shelter*smoothstep(sheltered,.06,.34)
      else if(sheltered>.21)factor=type==='rim'?.34:.71
      const h=depth*(texture(X,Z,depth,profile)*factor*slideFactor*shape-.064)
      const k=base.length
      base.push(Y);points.push(X,Y+h,Z)
      if(i&&j)idx.push(k-nx-2,k,k-1,k-nx-2,k-nx-1,k)
    }
  }
  return count
}

// Same quadratic profile as the projecting brows on dormitory 3.
// The entrance replaces the two lowest brows with one deep canopy.
export function dormBrows({base,points,idx},stepScale=1){
  const scale=stepScale>1?stepScale*1.45:stepScale
  function bow(x,y,w,projection,h){
    const n=max(4,ceil(w/(.065*scale))),m=max(3,ceil(projection/(.062*scale)))
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const t=2*i/n-1,f=j/m,span=projection*(1-t*t)
      const X=x+t*w*.5,Z=-1.6-span*f
      const edge=min(f,1-f)*span
      const crest=smoothstep(edge,0,.078)
      const depth=h*(crest*(.91+.18*sin(X*5+Z*4)+.13*cos(X*13-Z*5))-.045)
      const k=base.length
      base.push(y)
      points.push(X,y+depth,Z)
      if(i&&j){
        if(i>1)idx.push(k-n-2,k,k-1)
        if(i<n)idx.push(k-n-2,k-n-1,k)
      }
    }
  }
  for(let b=0;b<14;b++){
    const x=35.5+4*b
    bow(x,16.85,3.94,1.24,.157)
    for(let f=(b===6||b===7)?1:0;f<4;f++)bow(x,3.01+3.25*f,3.73,.62,.083)
  }
  bow(61.5,4.58,9.9,3.52,.164)
}
