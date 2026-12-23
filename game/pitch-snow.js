import {bendWind} from './breeze.js'
import {carpet,turfGrain} from './meadow.js'
import * as T from 'three/webgpu'
import {Fn,If,attribute,positionLocal,positionWorld,texture,vec2,vec3,vec4,mix,
  normalViewGeometry,cameraViewMatrix,cameraPosition} from 'three/tsl'
import {treeSite} from './tree-light.js'

// Survey dimensions from sports-complex.mjs. The red apron fills each
// semicircle except for two grass sectors at the west end.
const {smoothstep,clamp}=T.MathUtils
const {hypot,abs,max,min,floor}=Math
const half=45,turf=35.9,outer=43.5,inner=36.06,lane=1.24
const ridge=x=>max(0,1-x*x)**2
function hash(i,j){
  let n=Math.imul(i,1597334677)^Math.imul(j,3812015801)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return ((n^(n>>>16))>>>0)/2147483648-1
}
function noise(x,z){
  const i=floor(x),j=floor(z),s=smoothstep(x-i,0,1),t=smoothstep(z-j,0,1)
  return (hash(i,j)*(1-s)+hash(i+1,j)*s)*(1-t)+(hash(i,j+1)*(1-s)+hash(i+1,j+1)*s)*t
}
export function pitchSample(x,z){
  const u=x-treeSite[0],v=z-treeSite[2],a=abs(u)-half,b=abs(v)
  const radius=hypot(max(0,a),b)
  const wedge=u<0?max(radius-turf,.86-b,b-.634*(a-7.2)-.86):100
  const edge=min(max(a,b-turf),wedge)
  const grass=1-smoothstep(edge,-.13,.13)
  const support=.125+grass*(a>0&&u<0?.034:.04)
  // Flow follows the falling snow's horizontal drift (+X, +Z).
  const along=.95*u+.31*v,cross=.95*v-.31*u
  const broad=noise(along*.115,cross*.23)
  const warp=noise(along*.26,cross*.41)
  const folds=noise(along*.37,cross*1.61+warp*.81+broad)
  const fleck=noise(along*1.35,cross*3.03+warp)
  const crest=ridge((folds-.39)*2.1)*(.5+.5*warp)
  const wind=.032*broad+.018*warp+.016*folds+.028*crest+.011*fleck
  const laneDist=radius-inner
  const packing=(ridge((laneDist-lane*.54-.19*warp)/.86)+.51*ridge((laneDist-lane*1.67-.21*broad)/.75))
    *(.81+.23*noise(x*.073,z*.088)+.17*warp)
  const track=smoothstep(laneDist,-.35,.25)
  let depth=.084+.047*grass-.017*track+wind*(1-.33*track)-.044*packing
  // Snow settles on the leeward lip of the turf, along the fence
  // and around the posts and rear braces of both bare soccer goals.
  const trapped=ridge((edge+.1+.16*warp)/(.74+.21*broad))
  const bank=ridge((radius-42.94-.2*warp)/.83)
  const post=hypot(min(abs(a),abs(a-1.72)),b-3.66)
  const frame=ridge((b-3.66)/.39)*ridge((a-.86)/1.43)+ridge((a-1.72)/.34)*ridge(b/4.3)
  depth=clamp(depth,.019,.206)+max(0,.087+.079*warp+.041*fleck)*(trapped+1.62*bank)
    +.165*ridge(post/.71)+.096*frame
  depth=depth*smoothstep(outer-radius,0,.36)-.05*smoothstep(radius,outer-.12,outer+.04)
  return {support,depth,grass,packing,track,wind}
}

export function pitchGeometry(step=.18){
  const nx=Math.round(178.2/step),nz=Math.round(88.2/step),stride=nx+1,count=stride*(nz+1)
  const pos=new Float32Array(count*3),surface=new Float32Array(count*4)
  const indices=new Uint32Array(nx*nz*6)
  let at=0
  for(let j=0,k=0;j<=nz;j++)for(let i=0;i<=nx;i++,k++){
    const u=(i-nx/2)*step,v=(j-nz/2)*step
    const x=treeSite[0]+u,z=treeSite[2]+v
    const d=hypot(max(0,abs(u)-half),v)
    if(d>outer+.55)continue
    const s=pitchSample(x,z)
    pos[3*k]=x
    pos[3*k+1]=s.support+s.depth
    pos[3*k+2]=z
    surface[k*4]=s.support
    surface[k*4+1]=s.wind
    surface[k*4+2]=s.packing
    surface[k*4+3]=s.track
    if(d>outer+.21)continue
    indices[at++]=k-stride-1;indices[at++]=k-1;indices[at++]=k
    indices[at++]=k-stride-1;indices[at++]=k;indices[at++]=k-stride
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  g.setAttribute('snowBed',new T.BufferAttribute(surface,4))
  g.setIndex(new T.BufferAttribute(indices.slice(0,at),1))
  g.computeVertexNormals()
  return g
}

// One 16 m strip of left and right steps. Store slopes, compression and
// displaced rim separately so shadows rotate with the sun and tree.
export function soleMap(){
  const w=4096,h=256,step=16/w
  const bed=new Float32Array(w*h),data=new Uint8Array(w*h*4)
  for(let j=0;j<22;j++){
    const side=j%2?1:-1
    const x=(j+.5)*16/22+.065*hash(j,731)
    const z=.5+side*.092+.042*hash(j,822)+.075*Math.sin(j*.62)
    const yaw=side*.105+.09*hash(j,6),c=Math.cos(yaw),s=Math.sin(yaw)
    const strength=.79+.2*hash(j,341)
    for(let a=floor((x-.22)/step);a<(x+.22)/step;a++)for(let b=0;b<h;b++){
      const dx=a*step-x,dz=b*step-z
      const u=dx*c+dz*s,v=(dz*c-dx*s)*side
      const toe=hypot((u-.052)/.096,(v-.005)/.058)
      const heel=hypot((u+.092)/.058,(v+.002)/.046)
      const arch=hypot((u+.021)/.099,(v-.013)/.033)
      const d=min(toe,heel,arch)+.095*hash(a,b)+.094*noise(a*.29,b*.29)
      const tread=1-.21*ridge(Math.sin(u*132+abs(v)*38)*1.7)
      const load=(1-smoothstep(d,.62,1.28))*strength*tread
      const rim=ridge((d-1.38)*2.23)*(.67+.31*hash(b,a))
      const k=a+b*w
      bed[k]=-.03*load+.006*rim
      data[4*k+2]=load*255
      data[4*k+3]=rim*255
    }
  }
  for(let k=0;k<w*h;k++){
    const gradient=d=>clamp(128+(bed[k-d]-bed[k+d])*68/(step*2),0,255)
    data[4*k]=k%w===0||k%w===w-1?128:gradient(1)
    data[4*k+1]=k<w||k>=w*(h-1)?128:gradient(w)
  }
  const map=new T.DataTexture(data,w,h)
  map.wrapS=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  map.generateMipmaps=map.needsUpdate=true
  return map
}

function impressions(xz,growth,reveal){
  const map=soleMap()
  const local=xz.sub(vec2(treeSite[0],treeSite[2]))
  const side=local.y.abs()
  const off=local.x.abs().sub(half).max(0)
  const dir=vec2(off.mul(local.x.sign()),local.y)
  const radius=dir.length()
  const axis=dir.div(radius.max(.01))
  // Arc length keeps the stride uniform on straights and curves.
  const dist=local.x.clamp(-half,half).add(off.atan(side.max(.01)).mul(inner+.65).mul(local.x.sign()))
  const laneUV=vec2(dist.div(16),radius.sub(inner+.65).sub(dist.mul(.32).sin().mul(.124)).add(.5))
  const jog=texture(map,laneUV)
  const rotate=(t,x,y)=>{
    const grad=t.xy.sub(128/255).mul(3.1)
    return vec4(grad.x.mul(x).sub(grad.y.mul(y)),grad.y.mul(x).add(grad.x.mul(y)),t.z,t.w)
  }
  const runner=rotate(jog,axis.y.abs(),axis.x.negate())
    .mul(vec4(1,local.y.sign(),1,1)).mul(side.smoothstep(1,6))
  // Skip the second aniso-8 soleMap fetch before the tree approach reveals.
  const walker=Fn(()=>{
    const out=vec4(0).toVar()
    If(reveal.greaterThan(.005),()=>{
      const path=local.x.mul(.91).sub(local.y.mul(.414))
      const lateral=local.x.mul(.414).add(local.y.mul(.91)).add(path.mul(.31).sin().mul(.24))
      const walk=texture(map,vec2(path.div(16),lateral.add(.5)))
      out.assign(rotate(walk,.91,-.414).mul(path.smoothstep(-14,-12).oneMinus()).mul(reveal))
    })
    return out
  })()
  return runner.mul(.79).add(walker).mul(growth.smoothstep(.16,.94))
}

// Tangent slopes at millimetre scale. Filtering precomputed gradients
// keeps the powder stable when the camera skims along the field.
function powderMap(){
  const n=512,heights=new Float32Array(n*n),data=new Uint8Array(n*n*4)
  const at=(x,y)=>(x&511)+n*(y&511)
  for(let k=0;k<n*n;k++)heights[k]=hash(k,34)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=at(x,y)
    const h=(i,j)=>heights[at(x+i,y+j)]
    const broad=(h(-2,-1)+h(1,-2)+h(-1,2)+h(2,1))*.25
    data[k*4]=128+46*(h(-1,0)-h(1,0))+16*(h(-2,0)-h(2,0))
    data[k*4+1]=128+46*(h(0,-1)-h(0,1))+16*(h(0,-2)-h(0,2))
    data[k*4+2]=128+75*h(0,0)+48*broad
    data[k*4+3]=hash(k,941)>.981?255:0
  }
  const map=new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// The original turf and rubber catch flakes first. Use the same grains
// and normals as the rising snow cover so there is no material seam.
export function pitchFinish(m,noiseMap,state,weight,layer,quality){
  const xz=positionWorld.xz,solid=!!layer,bed=layer??vec4(0)
  const lite=quality?.shaderTier==='lite'||quality?.id==='low'
  const patch=texture(noiseMap,xz.mul(.196)).r.sub(.5)
  const grain=texture(noiseMap,xz.mul(1.56))
  const depth=positionWorld.y.sub(bed.x)
  const built=depth.smoothstep(.002,.018)
  if(lite){
    // Mobile/lite path: skip 4 MB soleMap, powderMap crystal taps and finite-diff crust taps.
    const slope=vec3(grain.g.sub(.5),0,grain.b.sub(.5)).mul(.28)
    let reliefNormal=slope.mul(weight)
    if(!solid&&m.name==='spt-track-grass'){
      const eye=cameraPosition.sub(positionWorld)
      const bare=weight.oneMinus().mul(state.snow.smoothstep(.08,.51).oneMinus())
      const band=xz.x.sub(treeSite[0]).add(patch.mul(.32)).mul(Math.PI/5.65).sin()
        .smoothstep(-.1,.1).mul(2).sub(1)
      const lay=band.mul(eye.normalize().z).mul(.125)
      const tint=vec3(.89,1.015,1.19).mul(lay.add(grain.r.sub(.5).mul(.22)).add(1))
      m.colorNode=m.colorNode.mul(mix(vec3(1),tint,bare))
      reliefNormal=reliefNormal.add(vec3(0,0,band.mul(.047)).mul(bare))
    }
    m.normalNode=normalViewGeometry.add(cameraViewMatrix.mul(vec4(reliefNormal,0)).xyz).normalize()
    const relief=bed.y.mul(2.66).mul(built).add(patch.mul(.44)).add(grain.r.sub(.5).mul(.46))
    const pressure=bed.z.add(bed.w.mul(.19)).mul(patch.mul(2.4).add(1.07)).saturate().mul(built)
    const fresh=vec3(.79,.875,.99).mul(relief.add(.99))
    if(solid)m.roughnessNode=grain.r.mul(.16).add(.755).sub(pressure.mul(.31))
    return mix(fresh,vec3(.39,.474,.61).mul(relief.add(.95)),pressure)
  }
  const flow=vec2(xz.x.add(xz.y.mul(.33)),xz.y.sub(xz.x.mul(.33)))
  const q=flow.mul(vec2(.49,1.31)).add(patch.mul(.16))
  const crust=texture(noiseMap,q).r
  const dx=texture(noiseMap,q.add(vec2(.006,0))).r.sub(crust)
  const dz=texture(noiseMap,q.add(vec2(0,.006))).r.sub(crust)
  // Erode the first few millimetres along individual grains, masking
  // the regular triangles where the two surfaces meet.
  const prints=solid?impressions(xz,state.snow.smoothstep(.24,1),state.reveal).mul(built):vec4(0)
  const grains=state.crystals??=powderMap()
  const rough=texture(grains,flow.mul(.104).add(patch.mul(.086)))
  const fine=texture(grains,xz.mul(.36))
  if(solid&&quality?.id==='ultra')m.maskNode=depth.greaterThan(rough.b.mul(.008).add(grain.r.mul(.008)))
  const micro=rough.xy.sub(128/255).mul(.68).add(fine.xy.sub(128/255).mul(.64))
  const slope=vec3(dz.mul(.65).sub(dx.mul(1.25)),0,dz.mul(-1.95).sub(dx.mul(.42)))
    .add(vec3(micro.x,0,micro.y).mul(prints.z.oneMinus()))
    .add(vec3(prints.x,0,prints.y))
    .add(vec3(grain.g.sub(.5),0,grain.b.sub(.5)).mul(.19))
  let reliefNormal=slope.mul(weight)
  if(!solid&&m.name==='spt-track-grass'){
    // A mower reverses the lay of the blades on each pass. The effect
    // reverses when viewed from the other end and fades under fresh snow.
    const eye=cameraPosition.sub(positionWorld)
    const bare=weight.oneMinus().mul(state.snow.smoothstep(.08,.51).oneMinus())
    const band=xz.x.sub(treeSite[0]).add(patch.mul(.32)).mul(Math.PI/5.65).sin()
      .smoothstep(-.1,.1).mul(2).sub(1)
    const lay=band.mul(eye.normalize().z).mul(.125)
    const close=eye.length().smoothstep(5,29).oneMinus()
    const blade=texture(noiseMap,xz.mul(vec2(5.6,1.95))).rgb.sub(.5)
    const fibre=blade.add(fine.rgb.sub(.5).mul(.68)).mul(close)
    const scuff=xz.x.sub(treeSite[0]).abs().sub(43).mul(.58)
    const worn=vec2(scuff,xz.y.sub(treeSite[2]).mul(.27)).length()
      .add(patch.mul(.91)).smoothstep(.28,1.39).oneMinus()
    const tint=vec3(.89,1.015,1.19).mul(lay.add(crust.sub(.5).mul(.23))
      .add(fibre.r.mul(.56)).add(1))
    m.colorNode=m.colorNode.mul(mix(vec3(1),tint,bare))
      .add(vec3(.108,.048,.013).mul(worn).mul(bare))
    const lean=vec3(fibre.x.mul(.47),0,fibre.y.mul(.36).add(band.mul(.047)))
    reliefNormal=reliefNormal.add(lean.mul(bare))
  }
  m.normalNode=normalViewGeometry.add(cameraViewMatrix.mul(vec4(reliefNormal,0)).xyz).normalize()
  const relief=bed.y.mul(2.66).mul(built).add(patch.mul(.39)).add(crust.sub(.5).mul(.46)).add(grain.r.sub(.5).mul(.35))
    .add(rough.b.sub(.5).mul(.47)).add(fine.b.sub(.5).mul(.39))
  const pressure=bed.z.add(bed.w.mul(.19)).mul(patch.mul(2.4).add(1.07)).saturate().mul(built)
  const fresh=vec3(.79,.875,.99).mul(relief.add(.99))
  const compact=mix(fresh,vec3(.39,.474,.61).mul(relief.add(.95)),pressure)
  // Isolated crystal facets respond to the eye direction. Modulate
  // reflected light so flakes stay in shadow when the tree is dark.
  const eye=cameraPosition.sub(positionWorld)
  const glint=rough.a.smoothstep(.146,.86).mul(eye.normalize().xz.dot(rough.xy).mul(9).cos().mul(.5).add(.5).pow(3))
    .mul(eye.length().smoothstep(3,14).oneMinus()).mul(prints.z.oneMinus())
  if(solid)m.roughnessNode=grain.r.mul(.16).add(.755).sub(pressure.mul(.31)).sub(prints.z.mul(.15))
  return mix(compact,vec3(.216,.306,.43),prints.z).add(prints.w.mul(.23))
    .mul(glint.mul(3.6).add(1))
}

// World-locked two-metre turf tiles. Only update instance transforms on
// tile crossings. The active square extends past the shader fade radius.
export function grassPatch(rows=100){return carpet(2,rows)}

export function grassTiles(x,z,circular=false){
  const tiles=[]
  const ix=Math.floor((x+41.5)/2),iz=Math.floor((z+119.9)/2)
  for(let i=Math.max(0,ix-5);i<=Math.min(44,ix+5);i++)
    for(let j=Math.max(0,iz-5);j<=Math.min(35,iz+5);j++){
      if(circular&&(i-ix)*(i-ix)+(j-iz)*(j-iz)>28)continue
      tiles.push([2*i-41.5,2*j-119.9,((i*13+j*19+i*j)%4)])
    }
  return tiles
}

function fieldGrass(scene,state,camera,noise,quality){
  const m=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,roughness:.93})
  const p=positionLocal
  // Thin blades transmit sunlight. Keep the same upward-biased normal on
  // both faces instead of turning half of the tips away from the sky.
  m.normalNode=normalViewGeometry
  m.colorNode=vec3(turfGrain(noise))
  const fade=p.sub(cameraPosition).length().smoothstep(2.5,9.6).oneMinus()
  const bare=state.snow.smoothstep(.025,.28).oneMinus()
  const tip=attribute("rise","float").mul(fade).mul(bare)
  const lean=p.x.sub(3.5).mul(Math.PI/5.65).sin().mul(.33)
  m.positionNode=vec3(p.x,tip.add(.164),p.z.add(lean.mul(tip))).add(bendWind('grass',tip.mul(.27)))
  const rows=quality?.id==='medium'?48:quality?.id==='high'?64:quality?.id==='ultra'?80:64
  const field=new T.InstancedMesh(grassPatch(rows),m,121)
  field.name='操场 · 晴日短草'
  field.receiveShadow=true
  field.frustumCulled=false
  field.count=0
  scene.add(field)
  const matrix=new T.Matrix4()
  let lastX,lastZ
  return ()=>{
    const {x,y,z}=camera.position
    field.visible=state.snow.value<.28&&y<10
    if(!field.visible)return
    const ix=Math.floor((x+41.5)/2),iz=Math.floor((z+119.9)/2)
    if(lastX===ix&&lastZ===iz)return
    lastX=ix
    lastZ=iz
    field.count=0
    for(const [u,v,turn] of grassTiles(x,z,true)){
      matrix.makeRotationY(turn*Math.PI/2)
      matrix.setPosition(u+(turn>=2?2:0),.165,v+(turn===1||turn===2?2:0))
      field.setMatrixAt(field.count++,matrix)
    }
    field.instanceMatrix.needsUpdate=true
  }
}

export function pitchSnow(scene,noiseMap,state,camera,quality){
  const grass=camera&&!quality?.skipMeadow&&(quality?.grassRadius??14)>0?fieldGrass(scene,state,camera,noiseMap,quality):null
  const m=new T.MeshStandardNodeMaterial()
  m.name='pitch-powder'
  const bed=attribute('snowBed','vec4'),p=positionLocal
  const growth=state.snow.smoothstep(.24,1)
  // The base and approach appear with the tree. Until then keep the
  // middle of the field continuous, without a telltale circular trench.
  const radius=p.xz.sub(vec2(treeSite[0],treeSite[2])).length()
  const clear=radius.smoothstep(11.53,12.75).oneMinus().mul(state.reveal.smoothstep(0,.16))
  const top=mix(p.y,bed.x.sub(.012),clear)
  m.positionNode=vec3(p.x,mix(bed.x.sub(.045),top,growth),p.z)
  m.colorNode=pitchFinish(m,noiseMap,state,1,bed,quality)
  state.radiance.attach(m,true)
  const step=quality?.id==='low'?.72:quality?.id==='medium'?.36:quality?.id==='high'?.36:quality?.id==='ultra'?.24:.18
  const mesh=new T.Mesh(pitchGeometry(step),m)
  mesh.name='操场 · 风积雪'
  mesh.receiveShadow=true
  scene.add(mesh)
  return ()=>{mesh.visible=state.snow.value>.24;grass?.()}
}
