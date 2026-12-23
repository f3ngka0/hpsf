import {gustNode,dx,dz,airTime} from './breeze.js'
import * as T from 'three/webgpu'
import {Fn,If,cameraPosition,cameraViewMatrix,cos,dot,float,mix,positionWorld,reflect,reflector,
  sin,texture,uniform,vec2,vec3,vec4} from 'three/tsl'
import {sunDir} from './solstice.js'
import {wet} from './world.js'

// The two connected basins in grove-dongpo-lake.mjs differ by 5 mm.
export const lakeLevel=-1.85
const span=18
let N=1536,texels=N/span
const clampByte=x=>Math.min(255,Math.max(0,Math.round(x)))
const center=uniform(new T.Vector2())

// Reuse the same analytic crest and trough for every impact. Cubic
// interpolation at ~0.02 mm spacing keeps error below RGBA8 precision.
const rate=50000
const profile=Float64Array.from({length:8200},(_,i)=>{
  const d=i/rate-.112,front=d/.018,tail=(d+.056)/.016
  return 2.3*front*Math.exp(-front*front)-1.24*tail*Math.exp(-tail*tail)
})
function crest(d){
  const t=(d+.112)*rate,i=t|0,f=t-i
  const a=profile[i-1],b=profile[i],c=profile[i+1],d1=profile[i+2]
  return b+.5*f*(c-a+f*(2*a-5*b+4*c-d1+f*(3*(b-c)+d1-a)))
}

// A camera-local slope field in world XZ. RGB stores signed slopes and
// crest strength. A tags the impact height so bridges don't ripple the lake.
export function stampRipple(data,n,cx,cy,y,age){
  const radius=.013+age*.42,limit=(radius+.073)*texels
  const amplitude=Math.max(0,1-age/.52)**1.38
  const height=clampByte((y+4)*10)
  if(amplitude===0||y>21||y<-4)return
  const left=Math.max(0,Math.floor(cx-limit)),right=Math.min(n-1,Math.ceil(cx+limit))
  const top=Math.max(0,Math.floor(cy-limit)),bottom=Math.min(n-1,Math.ceil(cy+limit))
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const x=i-cx,z=j-cy,len=Math.sqrt(x*x+z*z)
    const d=len/texels-radius
    if(d>.073||d<-.134)continue
    const k=4*(i+j*n)
    // Pad the height channel by two texels so bilinear filtering never
    // clips the crest against the surrounding zero-height background.
    data[k+3]=height
    if(d>.049||d<-.11||len<.0001)continue
    const wave=crest(d)
    const slope=wave*amplitude*119/Math.max(len,1.4)
    data[k]=Math.min(255,Math.max(0,(data[k]+slope*x+.5)|0))
    data[k+1]=Math.min(255,Math.max(0,(data[k+1]+slope*z+.5)|0))
    data[k+2]=Math.min(255,(data[k+2]+Math.abs(wave)*amplitude*255+.5)|0)
  }
}

let pixels=null,words=null,targetSize=512,gpuMode=false
const placeholder=new Uint8Array([128,128,0,0])
const field=new T.DataTexture(placeholder,1,1)
field.minFilter=field.magFilter=T.LinearFilter
field.needsUpdate=true
let active=false

export function configureRipples(size){
  targetSize=Math.max(256,Math.min(1536,size|0))
  if(pixels&&targetSize===N)return
  pixels=null
  words=null
}

export function updateRipples(eye,splashes){
  if(gpuMode)return
  if(!active&&!splashes.length)return
  active=splashes.length>0
  if(!pixels){
    N=targetSize
    texels=N/span
    pixels=new Uint8Array(N*N*4)
    words=new Uint32Array(pixels.buffer)
    field.image={data:pixels,width:N,height:N}
  }
  words.fill(0x00008080)
  // Keep texels fixed in world space while the camera is in motion.
  const x=Math.round(eye.x*texels)/texels,z=Math.round(eye.z*texels)/texels
  center.value.set(x,z)
  for(const s of splashes){
    const dx=(s.x-x)*texels,dz=(s.z-z)*texels
    if(Math.max(Math.abs(dx),Math.abs(dz))>N*.5+28)continue
    stampRipple(pixels,N,dx+N*.5-.5,dz+N*.5-.5,s.y,s.age)
  }
  field.needsUpdate=true
}

function gpuRippleLayer(posXZ,scale,shift,speed){
  const q=posXZ.mul(scale).add(shift)
  const cell=q.floor()
  const local=q.fract().sub(.5)
  const h1=sin(dot(cell,vec2(127.1,311.7))).mul(43758.5453).fract()
  const h2=sin(dot(cell,vec2(269.5,183.3))).mul(43758.5453).fract()
  const origin=vec2(h1,h2).sub(.5).mul(.44)
  const age=airTime.mul(speed).add(h1.mul(13.7).add(h2.mul(7.3))).fract()
  const d=local.sub(origin)
  const len=d.length().max(.002)
  const ring=len.sub(age.mul(.42).add(.02))
  const env=ring.mul(22).pow2().negate().exp().mul(age.oneMinus().pow(1.45))
  const wave=sin(ring.mul(56)).mul(env)
  return vec3(d.div(len).mul(wave),wave.abs())
}

export function rainSlope(){
  if(gpuMode){
    return Fn(()=>{
      const out=vec3(0).toVar()
      If(wet.greaterThan(.45),()=>{
        const posXZ=positionWorld.xz
        const distFade=cameraPosition.xz.sub(posXZ).length().smoothstep(14,26).oneMinus()
        const wetGain=wet.smoothstep(.45,.82).mul(distFade)
        const r1=gpuRippleLayer(posXZ,1.65,vec2(0,0),1.15)
        const r2=gpuRippleLayer(posXZ,2.35,vec2(7.13,3.71),1.42)
        out.assign(r1.add(r2.mul(.75)).mul(vec3(.24,.24,.55)).mul(wetGain))
      })
      return out
    })()
  }
  const p=positionWorld
  const local=p.xz.sub(center)
  const hit=texture(field,local.div(span).add(.5)).level(0)
  const fade=local.length().smoothstep(span*.36,span*.49).oneMinus()
  const sameHeight=hit.a.mul(25.5).sub(4).sub(p.y).abs().smoothstep(.12,.42).oneMinus()
  return hit.rgb.sub(vec3(128/255,128/255,0)).mul(fade.mul(sameHeight))
}

export function viewOffset(slope){
  return cameraViewMatrix.mul(vec4(slope.x,0,slope.y,0)).xyz
}

// Use the deep-water dispersion relation so short waves move differently
// from swells. Return the surface gradient, independent of camera rotation.
function waveSlope(noise,wind,distance){
  const pos=positionWorld.xz
  const front=gustNode(positionWorld)
  const eddy=texture(noise,pos.mul(.063).sub(vec2(dx,dz).mul(airTime.mul(.009)))).r
  const phase=eddy.mul(4.6)
  let slope=vec2(0)
  for(const [period,angle,steepness] of [
    [4.38,.27,.009],[2.67,-.42,.012],[1.32,1.09,.008],
    [.81,-.17,.014],[.49,.57,.012],[.31,-.73,.008],[.17,.05,.006]
  ]){
    const heading=Math.atan2(dz,dx)+angle
    const dir=vec2(Math.cos(heading),Math.sin(heading))
    const k=2*Math.PI/period
    const theta=dot(pos,dir).mul(k).sub(airTime.mul(Math.sqrt(9.81*k))).add(phase.mul(1+angle*.4))
    const fade=distance.smoothstep(period*78,period*190).oneMinus()
    slope=slope.add(dir.mul(cos(theta)).mul(steepness).mul(fade))
  }
  const cross=texture(noise,pos.mul(vec2(.29,.52)).sub(vec2(dx*.024,dz*.024).mul(airTime))).r
  const chop=texture(noise,pos.mul(vec2(.48,.28)).sub(vec2(dx*.015,dz*.015).mul(airTime))).r
  const fine=vec2(cross,chop).sub(.5).mul(.086).mul(distance.smoothstep(9,68).oneMinus())
  return slope.add(fine).mul(eddy.add(.48)).mul(wind.mul(.56).add(.39)).mul(front.mul(.91).add(.72))
}

export function lakeMaterial(world,noise,wind,quality){
  gpuMode=!!quality?.gpuRipples
  if(!gpuMode&&quality?.rippleSize)configureRipples(quality.rippleSize)
  const mat=new T.MeshStandardNodeMaterial({name:'lake-water',side:T.DoubleSide,roughness:.094})
  const view=cameraPosition.sub(positionWorld),distance=view.length()
  const rain=rainSlope()
  const slope=waveSlope(noise,wind,distance).add(rain.xy.mul(.325))
  const normal=vec3(slope.x,1,slope.y).normalize()
  const eyeDir=view.normalize()
  const mu=dot(normal,eyeDir).saturate()
  const fresnel=float(.0204).add(mu.oneMinus().pow(5).mul(.9796))
  const swirl=texture(noise,positionWorld.xz.mul(.044)).r
  const body=mix(vec3(.012,.052,.048),vec3(.053,.139,.096),swirl)
  mat.normalNode=cameraViewMatrix.mul(vec4(normal,0)).xyz.normalize()
  mat.colorNode=body.mul(fresnel.oneMinus())
  mat.roughnessNode=wind.mul(.025).add(.073)
  if(quality?.waterMirror===false){
    // Analytical Fresnel sky + warm/green shoreline bounce + solar glitter (0 planar passes).
    const refl=reflect(eyeDir.negate(),normal)
    const upY=refl.y.saturate()
    const skyGrad=mix(vec3(.48,.58,.62),vec3(.16,.34,.58),upY.pow(.55))
    const shoreTint=mix(vec3(.14,.22,.16),vec3(.30,.28,.22),swirl)
    const env=mix(shoreTint,skyGrad,upY.smoothstep(.02,.25))
    const glint=dot(refl,sunDir).saturate().pow(72).mul(vec3(1.55,1.2,.82))
    const broad=dot(refl,sunDir).saturate().pow(12).mul(vec3(.24,.20,.14))
    mat.emissiveNode=env.add(glint).add(broad).mul(fresnel).add(rain.z.mul(.022))
    return mat
  }
  // One shared obliquely clipped mirror for the two lakes. Disable full mip-chain
  // generation (saves 9-10 WebGPU render passes/frame) and frustum+distance gate updates!
  const mirror=reflector({bounces:false,generateMipmaps:false,resolutionScale:quality?.waterMirrorScale??.5})
  mirror.target.rotation.x=-Math.PI/2
  mirror.target.position.y=lakeLevel
  world.add(mirror.target)
  const reflBase=mirror.reflector
  if(reflBase?.updateBefore){
    const origUpdate=reflBase.updateBefore.bind(reflBase)
    const lakeBounds=new T.Box3(new T.Vector3(-255,-2.6,-145),new T.Vector3(-62,-.8,160))
    const frustum=new T.Frustum(),projScreen=new T.Matrix4()
    const interval=Math.max(1,quality?.waterMirrorInterval??1)
    let frameN=0,initialized=false
    reflBase.updateBefore=function(frame){
      const cam=frame.camera,scn=frame.scene
      if(initialized&&cam){
        if(cam.position.x>65&&cam.position.y<20)return
        const distSq=lakeBounds.distanceToPoint(cam.position)**2
        if(distSq>145*145)return
        projScreen.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
        frustum.setFromProjectionMatrix(projScreen)
        if(!frustum.intersectsBox(lakeBounds))return
        if(interval>1&&(frameN++%interval!==0))return
      }
      initialized=true
      const vc=reflBase.getVirtualCamera?.(cam)
      if(vc)vc.layers.disable(5)
      const prevAuto=scn?.matrixWorldAutoUpdate
      const prevFar=cam?.far
      if(scn)scn.matrixWorldAutoUpdate=false
      if(cam&&prevFar>360){cam.far=360;cam.updateProjectionMatrix()}
      try{return origUpdate(frame)}finally{
        if(cam&&prevFar>360){cam.far=prevFar;cam.updateProjectionMatrix()}
        if(scn)scn.matrixWorldAutoUpdate=prevAuto
      }
    }
  }
  const offset=viewOffset(slope)
  const attenuation=distance.mul(.015).add(1).reciprocal()
  const distortion=offset.xy.mul(.39).add(vec2(0,offset.z.mul(.64))).mul(attenuation)
  const edge=mirror.uvNode.min(mirror.uvNode.oneMinus())
  mirror.uvNode=mirror.uvNode.sub(distortion.mul(edge.smoothstep(0,.058))).clamp(.001,.999)
  mat.emissiveNode=mirror.rgb.mul(fresnel).add(rain.z.mul(.018))
  // The mirror already supplies reflected radiance; the custom view normal
  // remains available to the scene shading pass without a material-only MRT.
  return mat
}
