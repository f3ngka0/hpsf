import * as T from 'three/webgpu'
import {Fn,If,attribute,cameraViewMatrix,materialColor,mix,normalView,normalWorld,positionLocal,positionWorld,texture,uv,vec2,vec3,vec4} from 'three/tsl'
import {rainSlope,viewOffset} from './water.js'

const span=16
// Relief tile in metres. Keep fine fault lines connected through the seams,
// and let some of their ends break into loose, irregular concrete.
export function faultMap(random,n=2048){
  const s=n/span,depth=new Float32Array(n*n),data=new Uint8Array(n*n*4)
  const wrap=i=>(i+n)%n
  function dab(x,z,r,d){
    const X=x*s,Z=z*s,R=Math.max(.72,s*r)
    for(let j=Math.floor(Z-R);j<=Z+R;j++)for(let i=Math.floor(X-R);i<=X+R;i++){
      const l=((X-i)**2+(Z-j)**2)/(R*R)
      if(l>=1)continue
      const k=wrap(j)*n+wrap(i)
      depth[k]=Math.max(depth[k],d*(1-l)**1.7)
    }
  }
  function crack(x,z,angle,length,w,branch){
    let yaw=angle
    for(let a=0;a<length;a+=.008){
      yaw+=(angle-yaw)*.21+(random()-.5)*.74
      x+=Math.cos(yaw)*.008
      z+=Math.sin(yaw)*.008
      const k=1-a/length,r=w*(.42+.75*k)*(.77+random()*.54)
      dab(x,z,r*2.9,.24*k)
      dab(x,z,r,.53+.47*k)
      if(random()<.083)dab(x+(random()-.5)*.062,z+(random()-.5)*.062,r*(.6+random()),.52)
      if(branch&&random()<.016)crack(x,z,yaw+(random()<.5?1:-1)*(.45+random()),.14+random()*.76,w*.63,false)
    }
  }
  for(let i=0;i<45;i++)crack(random()*span,random()*span,6.28*random(),.48+random()*2.8,.006+random()*.014,true)
  for(let i=0;i<65;i++){
    const x=random()*span,z=random()*span,r=.025+random()**3*.16
    for(let j=0;j<52;j++){
      const a=random()*6.28,d=r*Math.sqrt(random())
      dab(x+Math.cos(a)*d,z+Math.sin(a)*d*.64,.007+random()*.033,random()*.79)
    }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=i+j*n
    data[k*4]=depth[k]*255
    data[k*4+1]=128+117*(depth[wrap(i+1)+j*n]-depth[wrap(i-1)+j*n])
    data[k*4+2]=128+117*(depth[i+wrap(j+1)*n]-depth[i+wrap(j-1)*n])
    data[k*4+3]=255
  }
  const map=new T.DataTexture(data,n,n)
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Pre-filter the fine stamped rings at grazing angles along the avenue.
function paverMap(n=256){
  const bytes=new Uint8Array(n*n*4)
  const smooth=(low,high,x)=>{
    const t=Math.min(1,Math.max(0,(x-low)/(high-low)))
    return Math.round(255*t*t*(3-2*t))
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x+.5)/n-.5,v=(y+.5)/n-.5,i=4*(y*n+x)
    bytes[i]=smooth(.468,.5,Math.max(Math.abs(u),Math.abs(v)))
    bytes[i+1]=smooth(.43,.49,Math.abs((Math.hypot(u,v)*3.3)%1-.5))
    bytes[i+3]=255
  }
  const map=new T.DataTexture(bytes,n,n)
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function dummyFaultMap(){
  const map=new T.DataTexture(new Uint8Array([0,128,128,255]),1,1)
  map.generateMipmaps=false
  map.needsUpdate=true
  return map
}

export async function surfaces(random,quality){
  const lite=quality?.shaderTier==='lite'
  const maps={
    fault:lite?dummyFaultMap():faultMap(random,quality?.faultSize??2048),
    paver:paverMap(lite?128:256)
  }
  const loader=new T.TextureLoader()
  await Promise.all(Object.entries(window.__rainSurfaces).map(async ([name,url])=>{
    maps[name]=await loader.loadAsync(url)
  }))
  delete window.__rainSurfaces
  const aniso=quality?.anisotropy??12
  for(const map of Object.values(maps)){
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.anisotropy=aniso
    map.magFilter=T.LinearFilter
    map.minFilter=T.LinearMipmapLinearFilter
  }
  return maps
}

// Shallow settled patches on the entrance avenue. Coordinates are surveyed
// in the campus frame. The rendered mesh and BVH use the same lowered bed.
const sinks=[[131.72,-76.64,.56,.28,.021],[134.05,-75.25,.32,.44,.017],[124.2,-79.4,.68,.36,.027],
  [116,-75.12,.63,.29,.022],[107.31,-80.62,.37,.45,.019],[99.45,-77.9,.65,.53,.02],[142.9,-76.5,.48,.22,.018]]
export function depression(x,z){
  for(const [cx,cz,w,h,d] of sinks){
    const u=(x-cx)/w,v=(z-cz)/h
    if(Math.abs(u)>1.4||Math.abs(v)>1.4)continue
    const r=Math.hypot(u+.21*v,v)+.094*Math.sin(x*29+z*8)+.067*Math.sin(z*47)
    return d*(1-T.MathUtils.smoothstep(r,.38,1.05))
  }
  return 0
}
export function settle(o){
  if(o.parent?.name!=='plaza-main-conc'||o.material.name!=='ground-corridor-concrete')return
  const box=new T.Box3().setFromObject(o)
  if(box.max.y-box.min.y>.001||box.max.y<.05)return
  const w=box.max.x-box.min.x,h=box.max.z-box.min.z
  // Concentrate extra rows in the road, outside the pavilion and steps.
  const grid=new T.PlaneGeometry(w,h,Math.ceil(w/.073),Math.ceil(h/.073))
  const pos=grid.attributes.position,coord=grid.attributes.uv
  const inverse=o.matrixWorld.clone().invert(),p=new T.Vector3()
  for(let i=0;i<pos.count;i++){
    const x=box.min.x+coord.getX(i)*w,z=box.max.z-coord.getY(i)*h
    p.set(x,box.max.y-depression(x,z),z).applyMatrix4(inverse)
    pos.setXYZ(i,p.x,p.y,p.z)
    coord.setXY(i,coord.getX(i)*10.2,coord.getY(i)*4.2)
  }
  grid.computeVertexNormals()
  o.geometry=grid
  return true
}

// Horizontal water in the lowered patches, clipped naturally by their
// uneven sides. The walking surface remains the concrete below the film.
export function rainPools(world,wet,maps){
  const mat=new T.MeshStandardNodeMaterial({roughness:.245})
  const level=wet.smoothstep(.49,.98)
  mat.positionNode=positionLocal.add(vec3(0,level.mul(.026).sub(.032),0))
  mat.opacityNode=level
  mat.alphaTest=.08
  const ripple=rainSlope()
  const grain=texture(maps.grain,positionWorld.xz.mul(.19)).r
  mat.colorNode=vec3(.107,.093,.074).mul(grain.mul(.6).add(.69))
  const capillary=texture(maps.aggregate,positionWorld.xz.mul(.72)).rg.sub(.5).mul(.072)
  mat.normalNode=normalView.add(viewOffset(ripple.xy.mul(.29).add(capillary))).normalize()
  mat.emissiveNode=vec3(.043,.049,.053).mul(ripple.z)
  for(const [x,z,w,h] of sinks){
    const g=new T.PlaneGeometry(w*2.9,h*2.9).rotateX(-Math.PI*.5)
    const puddle=new T.Mesh(g,mat)
    puddle.name='路面低洼积水'
    puddle.position.set(x,.06,z)
    world.add(puddle)
  }
}

export const paintedLine=/-(?:yline|wline|road-paint|line-white|road-yellow|road-white|white-line)$/
export const fittings=/^(bench|teak|rivet)$|lamp-(?:pole|neck|iron|cup)|iron-gate|dark-iron|barrier-(red|white)|rail-(?:red|metal)|ochre-rail|pole-(white|yellow)|-old-stripes|-(?:dark-metal|steel|iron|aged-rail|hoop-blue|hoop-orange)$/
const cameraOffset=v=>cameraViewMatrix.mul(vec4(v,0)).xyz

export function roadFinish(mat,n,maps,noise,wet,quality){
  const p=positionWorld,coord=p.xz
  const concrete=/concrete|forecourt/.test(n),line=paintedLine.test(n),stone=/paver|tile|brick|grate|walk|mosaic/.test(n)
  if(quality?.shaderTier==='lite'){
    const baseRgb=mat.userData?.vertexTint?attribute('color','vec3'):materialColor.rgb
    const low=texture(noise,coord.mul(.057)).r
    const scan=texture(maps.grain,coord.mul(vec2(.191,-.191))).r
    const base=concrete?mix(baseRgb,vec3(.39,.338,.256),.52):baseRgb
    let col=base.mul(scan.mul(.85).add(.52)).mul(low.mul(.52).add(.72))
    if(/redbrick|pinkwalk|pinktile/.test(n))col=mix(col,vec3(.36,.167,.122).mul(scan.mul(.85).add(.52)),.58)
    const pool=low.add(wet.mul(.092)).smoothstep(.646,.695)
      .mul(wet.smoothstep(.53,.96)).mul(normalWorld.y.smoothstep(.92,1)).mul(stone?.33:1)
    mat.colorNode=col.mul(mix(1,.66,wet)).mul(pool.mul(-.14).add(1))
    mat.roughnessNode=mix(mix(.94,.69,wet),.218,pool).clamp(.2,1)
    return
  }
  const low=texture(noise,coord.mul(.057)).r
  const grit=texture(noise,coord.mul(.63))
  const film=texture(noise,coord.mul(.26)).r
  const warp=vec2(low,film).sub(.5)
  const sample=coord.mul(vec2(.191,-.191)).add(warp.mul(.046))
  const scan=texture(maps.grain,sample).r
  const aggregate=texture(maps.aggregate,sample)
  const fault=texture(maps.fault,coord.div(span).add(warp.mul(.014)))
  const weather=low.smoothstep(.26,.56).mul(stone?.43:1)
  const crack=fault.r.mul(weather)
  const settled=n==='ground-corridor-concrete'?p.y.smoothstep(.038,.058).oneMinus().mul(normalWorld.y.smoothstep(.8,.98)):low.mul(0)
  const holes=aggregate.b.smoothstep(.58,.93).mul(film.smoothstep(.35,.67))
  const worn=crack.mul(1.6).add(holes.mul(.81)).add(settled.mul(.42)).saturate()
  const tone=scan.mul(1.213).add(grit.r.mul(.297)).add(grit.g.mul(.24)).add(.126)
  const base=concrete?mix(materialColor.rgb,vec3(.39,.338,.256),.52):materialColor.rgb
  const chalk=texture(maps.paint,coord.mul(.84))
  const pigment=line?mix(base,vec3(.26,.245,.211),chalk.b.mul(2).add(aggregate.b).smoothstep(.54,.93)):base
  const grime=low.mul(.61).add(film.mul(.38)).add(.51)
  let stoneColor=pigment.mul(tone).mul(grime).mul(worn.mul(-.66).add(1))
  if(/redbrick|pinkwalk|pinktile/.test(n)){
    // Interlocking circular grooves on the pink avenue pavers (photo 18).
    const imprint=texture(maps.paver,coord.div(.32).add(warp.mul(.017)))
    const grooves=imprint.g,joints=imprint.r
    const brick=mix(stoneColor,vec3(.36,.167,.122).mul(tone),.61)
    const moss=film.add(grit.r.mul(.2)).add(joints.mul(.135)).smoothstep(.72,.84)
    stoneColor=mix(brick,vec3(.093,.106,.032),moss).mul(joints.mul(-.58).add(1)).mul(grooves.mul(-.32).add(1))
  }
  // Films darken pores, but only isolated low spots carry a smooth interface.
  const basin=low.mul(.78).add(film.mul(.22)).add(grit.r.sub(.5).mul(.1)).add(settled.mul(.4))
  const pool=basin.add(wet.mul(.092)).smoothstep(.646,.695)
    .mul(wet.smoothstep(.53,.96)).mul(normalWorld.y.smoothstep(.92,1)).mul(stone?.33:1)
  mat.colorNode=stoneColor.mul(mix(1,.66,wet)).mul(pool.mul(-.14).add(1))
  const rough=mix(.94,.69,wet).add(scan.sub(.5).mul(.17)).add(worn.mul(.095))
  mat.roughnessNode=mix(rough,.218,pool).clamp(.2,1)
  const ring=Fn(()=>{
    const out=vec3(0).toVar()
    If(wet.greaterThan(.45),()=>{out.assign(rainSlope())})
    return out
  })()
  const slope=aggregate.rg.sub(.5).mul(vec2(.94,-.94)).add(grit.gb.sub(.5).mul(.068))
    .add(fault.gb.sub(.502).mul(weather).mul(.96))
  mat.normalNode=normalView.add(viewOffset(slope.mul(pool.mul(-.9).add(1)).add(ring.xy.mul(pool).mul(.18)))).normalize()
  mat.emissiveNode=vec3(.033,.046,.05).mul(ring.z).mul(pool)
}

export function masonryFinish(mat,n,maps,noise,wet,quality){
  const p=positionWorld
  const horiz=normalWorld.x.abs().greaterThan(normalWorld.z.abs()).select(p.z,p.x)
  const wall=vec2(horiz,p.y.add(p.z.mul(normalWorld.y.abs())))
  const wash=texture(noise,wall.mul(vec2(.37,.034))).r
  const splash=p.y.smoothstep(.07,1.18).oneMinus()
  const baseRgb=mat.userData?.vertexTint?attribute('color','vec3'):materialColor.rgb
  if(quality?.shaderTier==='lite'){
    const streak=wash.smoothstep(.45,.74).mul(.6).add(splash.mul(wet.mul(.51).add(.22))).saturate()
    mat.colorNode=baseRgb.mul(mix(vec3(1),vec3(.46,.48,.38),streak))
    if(/curb/.test(n)){
      const moss=wash.add(p.y.smoothstep(.04,.19).oneMinus().mul(.35)).smoothstep(.62,.96)
      mat.colorNode=mix(mat.colorNode,vec3(.082,.082,.046),moss)
    }
    mat.roughnessNode=mix(.84,.61,wet.mul(streak))
    return
  }
  const age=texture(noise,wall.mul(.093)).r
  const grain=texture(maps.grain,wall.mul(.64)).r
  const exposure=wash.mul(.68).add(age.mul(.32)).add(splash.mul(.17))
  const tile=/tile|brick|stone/.test(n)
  const fragile=/old|plaster|aged|booth/.test(n)
  const distress=exposure.smoothstep(fragile?.39:.49,.687).mul(tile?.39:1)
  const layer=texture(maps.paint,wall.mul(.47).add(vec2(age,wash).mul(.04)))
  const edge=layer.b.smoothstep(.058,.4).mul(distress)
  const missing=layer.b.smoothstep(.42,.87).mul(distress)
  const streak=wash.smoothstep(.45,.74).mul(age).add(splash.mul(wet.mul(.51).add(.22))).saturate()
  const paint=baseRgb.mul(mix(vec3(1),vec3(.46,.48,.38),streak))
    .mul(grain.sub(.5).mul(.23).add(1)).mul(edge.mul(-.68).add(1))
  mat.colorNode=mix(paint,vec3(.23,.194,.138).mul(grain.add(.45)),missing)
  if(/curb/.test(n)){
    const dirt=grain.mul(.58).add(wash.mul(.54)).add(p.y.smoothstep(.04,.19).oneMinus().mul(.35))
    const moss=dirt.smoothstep(.62,.96)
    mat.colorNode=mix(mat.colorNode,vec3(.082,.082,.046).mul(grain.add(.18)),moss)
      .mul(grain.mul(.78).add(.61))
  }
  mat.roughnessNode=mix(.84,.61,wet.mul(streak)).add(missing.mul(.13))
  const slope=layer.rg.sub(.5).mul(distress)
  const tangent=vec3(normalWorld.z.abs(),0,normalWorld.x.abs())
  mat.normalNode=normalView.add(cameraOffset(tangent.mul(slope.x).add(vec3(0,slope.y,0)))).normalize()
}

export function wornFinish(m,maps,noise,wet,quality){
  if(quality?.shaderTier==='lite')return m
  const mat=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(mat,m)
  const p=positionWorld,wood=m.name==='teak'
  // Dominant-axis planar projection with continuous world-space LOD to prevent
  // 45-degree UV-switch mip-collapse seams on curved poles and handrails.
  const an=normalWorld.abs()
  const projUV=q=>an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)).select(q.yz,an.y.greaterThan(an.z).select(q.xz,q.xy))
  const paintScale=wood?1.55:2.2
  const pWidth=p.dFdx().length().max(p.dFdy().length())
  const lodPaint=pWidth.mul(paintScale*1024).max(1).log2().clamp(0,9)
  const lodNoise=pWidth.mul(.72*512).max(1).log2().clamp(0,8)
  const chip=texture(maps.paint,projUV(p.mul(paintScale))).level(lodPaint).b
  const fleck=texture(noise,projUV(p.mul(.72))).level(lodNoise)
  const lower=p.y.smoothstep(.04,.65).oneMinus()
  const nearRim=uv().sub(.5).abs()
  const edge=wood||m.name==='bench'?nearRim.x.max(nearRim.y).smoothstep(.415,.5):normalWorld.y.abs().mul(.51)
  const wear=chip.mul(.64).add(fleck.r.mul(.55)).add(lower.mul(.15)).add(edge.mul(.16)).add(fleck.g.mul(.068))
  const rim=wear.smoothstep(.58,.73),lost=wear.smoothstep(.685,.82)
  const grain=wood?texture(maps.grain,vec2(uv().x.mul(.57),uv().y.mul(.99))).r:fleck.r
  const baseRgb=m.userData?.vertexTint?attribute('color','vec3'):materialColor.rgb
  const coat=baseRgb.mul(grain.mul(wood?1.08:.54).add(wood?.46:.73))
  const primer=wood?vec3(.096,.04,.015):vec3(.117,.041,.012)
  const core=wood?vec3(.39,.241,.113):mix(vec3(.083,.061,.044),vec3(.29,.161,.079),fleck.r)
  mat.colorNode=mix(mix(coat,primer,rim),core.mul(grain.add(.49)),lost)
  mat.roughnessNode=mix(mix(.76,.59,wet),.96,rim)
  mat.metalnessNode=wood?lost.mul(0):mix(.075,.39,lost)
  return mat
}
