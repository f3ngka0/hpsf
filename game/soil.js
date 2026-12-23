import * as T from 'three/webgpu'
import {attribute,bumpMap,mix,positionLocal,positionWorld,texture,vec2,vec3,uniform} from 'three/tsl'
import {splitWood} from './woodland.js'

export const managedLawn=/^ground-(ave|corridor)-grass$/
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function fieldSeed(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function noise(x,z){
  function hash(i,j){
    let n=Math.imul(i,374761393)+Math.imul(j,668265263)
    n=Math.imul(n^(n>>>13),1274126177)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  const i=Math.floor(x),j=Math.floor(z),a=ease(x-i),b=ease(z-j)
  return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b
}

// A single field drives relief, moisture, plants, fallen material and snow.
// Distance from the long kerb follows the local drainage and wear bands.
export function siteSample(site,x,z){
  const {min,max,roots}=site
  const side=max.x-x,edge=Math.min(x-min.x,side,z-min.z,max.z-z)
  const broad=noise(x*.58,z*.58),grain=noise(x*4.9,z*4.9),patch=noise(x*1.79,z*1.79)
  const variation=.54*broad+.31*patch+.15*grain
  let root=0,shade=0,lift=0
  for(const t of roots){
    const dx=x-t.lo.x,dz=z-t.lo.z,r=Math.hypot(dx,dz)
    if(r>5.6)continue
    const w=t.radius
    const flare=Math.cos(Math.atan2(dz,dx)*6+r*2.5)
    const d=r/(w*(1+.16*flare)+.16)
    const foot=1-ease((d-.46)/2.4)
    lift=Math.max(lift,.079*foot**2*(1+.24*flare))
    root=Math.max(root,foot)
    shade=Math.max(shade,1-ease(r/(2.9+4*w)))
  }
  const verge=1-ease(edge/.36),taper=ease(edge/.19)
  const trail=Math.abs(side-.64-(broad-.5)*.43-.1*Math.sin(z*1.5))
  const compact=(1-ease((trail-.055)/.265))*(.48+.52*ease((noise(z*.31,9)-.18)*3))
  const hollow=clamp(1-Math.abs(side-.7+(patch-.5)*.31)/.43)
  const basin=hollow**2*(.43+.57*Math.sin((z+29.32)*1.55+1.57))**2
  const undulation=(broad-.5)*.052+(patch-.5)*.023+(grain-.5)*.009
    +(noise(x*13.8,z*13.8)-.5)*.0057+(noise(x*7.1,z*7.1)-.5)*.009*hollow
  const height=max.y+Math.max(-.049,taper*(undulation+lift+verge*.045-.018*compact-.046*basin))
  const pool=ease((max.y-.019-height)/.025)*ease(hollow*2)
  const damp=clamp(.18+.43*shade+.56*(1-broad)+pool*.67-.15*lift)
  const bare=clamp(.95*root+compact*.96+pool*.73+(.53-variation)*1.16+verge*.12)
  const growth=clamp((1-bare)*(.83-.35*shade+.68*(patch-.36)+.29*verge))
  const wind=Math.sin(x*11+z*4+patch*2.4+Math.sin(z*3.22))
  const drift=.018*Math.max(0,wind)**3+.008*grain+.006*noise(x*8,z*6)
  const depth=taper*Math.max(.001,(.063+.062*(broad-.55)+drift+.017*verge-.043*pool)
    *(1-.58*shade)*(1-.85*root)*(1-.76*pool)*(1-.31*compact))
  const mask=clamp((1-.85*root)*(1-.46*shade)*(1-.66*pool)+.5*(grain-.45))
  return {x,z,height,edge,taper,root,shade,verge,compact,pool,damp,bare,growth,depth,mask,patch,grain}
}

// Same diagonal interpolation as the indexed ground. Keep the tips of
// debris tangent to the local bed instead of the old planar GLB.
export function soilMesh(site,spacing=.041){
  const {min,max}=site,n=Math.ceil((max.x-min.x)/spacing),m=Math.ceil((max.z-min.z)/spacing)
  const dx=(max.x-min.x)/n,dz=(max.z-min.z)/m
  const pos=[],soil=[],ice=[],idx=[],samples=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const s=siteSample(site,min.x+i*dx,min.z+j*dz),k=samples.length
    samples.push(s)
    pos.push(s.x,s.height,s.z)
    soil.push(s.bare,s.damp,s.root,s.compact)
    ice.push(s.depth,s.mask,s.pool,s.taper)
    if(i&&j)idx.push(k-n-2,k-1,k-n-1,k-n-1,k-1,k)
  }
  site.at=(x,z)=>{
    const u=clamp((x-min.x)/(max.x-min.x))*n,v=clamp((z-min.z)/(max.z-min.z))*m
    const i=Math.min(n-1,Math.floor(u)),j=Math.min(m-1,Math.floor(v)),a=u-i,b=v-j,k=j*(n+1)+i
    const l=samples[k+1],r=samples[k+n+1],q=a+b<=1?samples[k]:samples[k+n+2]
    const h=a+b<=1?b:1-a,w=a+b<=1?a:1-b
    const s={x,z}
    for(const name of ['height','edge','shade','root','depth','mask','pool','bare','growth','verge','patch','damp'])
      s[name]=l[name]*w+r[name]*h+q[name]*(1-h-w)
    return s
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('soil',new T.Float32BufferAttribute(soil,4))
  g.setAttribute('frost',new T.Float32BufferAttribute(ice,4))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}

// Periodic dirt texture. R carries granular relief, G the split soil cells,
// B a sparse network of old runners and desiccated grass fibres.
export function loam(size=512){
  const data=new Uint8Array(size*size*4),rng=fieldSeed(7729),cells=12
  const centers=Array.from({length:cells*cells},()=>[rng(),rng()])
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(x+y*size)*4,u=x*cells/size+.093*Math.sin(y*.12)+rng()*.047,v=y*cells/size+.066*Math.sin(x*.23)
    let d0=8,d1=8
    for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++)for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++){
      const c=centers[(i+cells)%cells+cells*((j+cells)%cells)]
      const d=(i+c[0]-u)**2+(j+c[1]-v)**2
      if(d<d0){d1=d0;d0=d}else if(d<d1)d1=d
    }
    const crack=(1-ease((d1-d0)*29))*ease((noise(x*.037,y*.037)-.34)*4)
    data[k]=Math.max(0,58+145*rng()+42*noise(x*.13,y*.13)-crack*68)
    data[k+1]=crack*255;data[k+3]=255
  }
  for(let j=0;j<1300;j++){
    let x=rng()*size,y=rng()*size,a=rng()*6.28
    const length=6+rng()**2*35
    for(let t=0;t<length;t++){
      const k=((Math.floor(x)+size)%size+size*((Math.floor(y)+size)%size))*4
      data[k+2]=125+120*rng()
      x+=Math.cos(a);y+=Math.sin(a);a+=(rng()-.5)*.46
    }
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true;map.anisotropy=8
  return map
}
function topsoil(noise,map,wet,snow,winter){
  const m=new T.MeshStandardNodeMaterial({roughness:.89})
  const p=positionWorld.xz,soil=attribute('soil','vec4'),f=attribute('frost','vec4')
  const grit=texture(map,p.mul(.72)),fine=texture(noise,p.mul(2.16)).r
  const patch=texture(noise,p.mul(.53)).r
  const bare=soil.x.add(fine.sub(.5).mul(.92)).smoothstep(.13,.86)
  const water=f.z.mul(wet.mul(1.78).add(.07).saturate())
  const moss=soil.y.mul(patch.add(.14)).smoothstep(.32,.63)
  const humus=mix(vec3(.147,.079,.038),vec3(.057,.033,.017),soil.z)
  const earth=mix(humus,vec3(.065,.092,.021),moss.mul(.48))
    .mul(grit.g.mul(-.46).add(1)).mul(wet.mul(-.42).add(1))
  const sod=mix(vec3(.046,.088,.019),vec3(.137,.159,.046),patch)
  const dirt=mix(sod,earth,bare).mul(grit.r.mul(.98).add(.41))
    .add(vec3(.096,.071,.027).mul(grit.b)).mul(fine.mul(.7).add(.65))
  const powder=snow.mul(1.02).add(f.y.mul(.55)).add(fine.sub(.5).mul(.91))
    .sub(soil.z.mul(.65)).sub(f.z.mul(.42)).smoothstep(.54,1.06).mul(snow.smoothstep(.002,.19))
  const frost=snow.smoothstep(.34,.92).mul(fine.add(.22))
  const pool=mix(vec3(.027,.032,.02),vec3(.29,.39,.45),frost)
  m.colorNode=mix(mix(dirt,pool,water),vec3(.83,.904,.988).mul(fine.mul(.24).add(.88)),powder)
  m.roughnessNode=mix(mix(.91,.145,water),.84,powder)
  m.normalNode=bumpMap(grit.r,grit.g.mul(.003).add(.002).mul(water.oneMinus()).mul(powder.mul(-.77).add(1)))
  m.positionNode=positionLocal.add(vec3(0,f.x.mul(snow),0))
  winter?.radiance.attach(m,true)
  m.userData.soil=true
  return m
}

export function prepareLawns(world,noise,wet,winter,quality){
  const lawns=[],roots=[],sources=[]
  world.traverseVisible(o=>{
    if(!o.isMesh)return
    if(managedLawn.test(o.material.name)){sources.push(o);return}
    const name=o.userData.name||o.name
    if(!(name==='ave-broadleaf-bark'||name==='trunk'&&o.parent.name.startsWith('broadleaf-track-')))return
    const a=o.geometry.attributes.position,pts=new Float32Array(a.count*3),v=new T.Vector3()
    for(let i=0;i<a.count;i++)v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld).toArray(pts,i*3)
    for(const part of splitWood(pts,o.geometry.index.array)){
      if(part.lo.y<.75&&part.hi.y>1.32&&part.radius>.04)roots.push(part)
    }
  })
  const map=loam(),snow=winter?.snow??uniform(0)
  // Keep only the top upward-facing horizontal quad per parent so underground
  // bottom faces (y ≈ 0) of split lawn boxes never duplicate soil & understory!
  const bestPerParent=new Map()
  const va=new T.Vector3(),vb=new T.Vector3(),vc=new T.Vector3(),fn=new T.Vector3()
  for(const o of sources){
    const g=o.geometry,a=g.attributes.position,index=g.index.array
    const box=new T.Box3().setFromBufferAttribute(a).applyMatrix4(o.matrixWorld)
    const {min,max}=box
    if(max.x-min.x<1||max.z-min.z<1)continue
    const keep=[],removed=[]
    for(let i=0;i<index.length;i+=3){
      const i0=index[i],i1=index[i+1],i2=index[i+2]
      va.fromBufferAttribute(a,i0).applyMatrix4(o.matrixWorld)
      vb.fromBufferAttribute(a,i1).applyMatrix4(o.matrixWorld)
      vc.fromBufferAttribute(a,i2).applyMatrix4(o.matrixWorld)
      if(va.y>max.y-.001&&vb.y>max.y-.001&&vc.y>max.y-.001){
        fn.subVectors(vb,va).cross(vc.sub(va))
        removed.push(fn.y)
      }else keep.push(i0,i1,i2)
    }
    if(keep.length!==index.length-6)continue
    if(!removed.some(ny=>ny>0))continue
    const prev=bestPerParent.get(o.parent)
    if(!prev||max.y>prev.box.max.y)bestPerParent.set(o.parent,{o,g,box,keep})
  }
  for(const {o,g,box,keep} of bestPerParent.values()){
    const {min,max}=box
    const site={min,max,roots:roots.filter(t=>box.distanceToPoint(t.lo)<5.6)}
    const surface=topsoil(noise,map,wet,snow,winter)
    surface.name=o.material.name
    const top=new T.Mesh(soilMesh(site,quality?.soilStep??.041),surface)
    site.geometry=top.geometry
    site.surface=surface
    top.name='林下 · '+o.parent.name
    top.receiveShadow=true
    top.applyMatrix4(world.matrixWorld.clone().invert())
    world.add(top)
    top.updateMatrixWorld()
    o.geometry=g.clone().setIndex(keep)
    lawns.push(site)
  }
  return lawns
}

// The plane intersects the bowl along a horizontal waterline. Emit only
// triangles in the drainage band. The actual bed clips the shallows.
export function meltwater(site,noise,wet,snow){
  const g=site.geometry,bed=g.attributes.position,idx=g.index.array
  const p=[],heights=[]
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    if(Math.min(bed.getY(a),bed.getY(b),bed.getY(c))>site.max.y-.014)continue
    if(Math.max(bed.getX(a),bed.getX(b),bed.getX(c))<site.max.x-1.42)continue
    for(const j of [a,b,c]){
      p.push(bed.getX(j),site.max.y-.0495,bed.getZ(j))
      heights.push(bed.getY(j))
    }
  }
  const pool=new T.BufferGeometry()
  pool.setAttribute('position',new T.Float32BufferAttribute(p,3))
  pool.setAttribute('bed',new T.Float32BufferAttribute(heights,1))
  pool.computeVertexNormals()
  const m=new T.MeshStandardNodeMaterial({roughness:.12})
  const q=positionWorld.xz,grain=texture(noise,q.mul(.97)).r,fine=texture(noise,q.mul(4.23)).r
  const depth=positionWorld.y.sub(attribute('bed','float'))
  const ice=snow.mul(.82).add(grain.sub(.5).mul(1.6)).add(fine.sub(.5).mul(.6))
    .sub(depth.mul(8)).smoothstep(.53,.87).mul(snow.smoothstep(.22,.53))
  const fluid=mix(vec3(.073,.058,.037),vec3(.024,.034,.028),depth.smoothstep(.001,.021))
  m.positionNode=positionLocal.add(vec3(0,wet.mul(.031),0))
  const rim=depth.add(fine.sub(.5).mul(.008)).smoothstep(.002,.016).oneMinus()
  const crust=texture(noise,q.mul(11.2)).r
  const slush=ice.mul(.76).add(rim.mul(snow).mul(.86)).add(crust.sub(.5).mul(.43).mul(ice)).saturate()
  const crystals=mix(vec3(.23,.34,.43),vec3(.74,.83,.89),rim.mul(.76).add(crust.mul(.24)))
  m.colorNode=mix(fluid,crystals.mul(fine.add(.42)),slush)
  m.roughnessNode=mix(.118,.52,slush)
  m.normalNode=bumpMap(crust,slush.mul(.002).add(.00019))
  const mesh=new T.Mesh(pool,m)
  mesh.receiveShadow=true
  mesh.name='林下 · 浅沟冰水'
  return mesh
}
// Persistent canopy/root fields in campus coordinates. The analytic
// lawns use the finer per-vertex field above. Other natural surfaces
// read this map for light, soil colour and shelter after snowfall.
export function groveAtlas(size=2048){
  const data=new Uint8Array(size*size*2),k=size/512
  const map=new T.DataTexture(data,size,size,T.RGFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  function stamp(x,z,r){
    const cx=(x+308)*k-.5,cz=(z+248)*k-.5,reach=(2.36+5*r)*k
    for(let j=Math.max(0,Math.ceil(cz-reach));j<=Math.min(size-1,cz+reach);j++)
      for(let i=Math.max(0,Math.ceil(cx-reach));i<=Math.min(size-1,cx+reach);i++){
        const dx=i-cx,dz=j-cz,dist=Math.hypot(dx,dz)
        const at=(j*size+i)*2
        const irregular=1+.16*Math.sin(dx*.62+dz*.17)*Math.sin(dz*.43)
        const shade=1-ease(dist/reach*irregular)
        const root=1-ease((dist/k-r)/(r*2+.53))
        data[at]=Math.max(data[at],Math.round(root*255))
        data[at+1]=Math.max(data[at+1],Math.round(shade*255))
      }
  }
  function fill(wood,sites){
    for(const {lo,radius} of [...wood.mature,...wood.rows])stamp(lo.x,lo.z,radius)
    for(const [x,,z] of sites)stamp(x,z,.2)
    map.needsUpdate=true
  }
  return {map,fill}
}

export function groveField(map,xz){
  return texture(map,xz.add(vec2(308,248)).div(512))
}
export function soilTint(mat,map,noise,wet){
  const p=positionWorld.xz,bed=groveField(map,p)
  const fleck=texture(noise,p.mul(1.93)).r
  const humus=bed.x.add(fleck.sub(.5).mul(.61)).smoothstep(.16,.77)
  const moss=mix(vec3(.117,.061,.027),vec3(.046,.082,.018),fleck.smoothstep(.43,.69))
  mat.colorNode=mix(mat.colorNode.mul(bed.y.mul(-.23).add(1)),moss.mul(wet.mul(-.38).add(1)),humus)
  mat.roughnessNode=mix(.9,.64,wet.mul(bed.y))
  mat.grove=map
}
