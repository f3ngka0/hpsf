import {advanceAir,airTime,dx,dz} from './breeze.js'
import * as T from 'three/webgpu'
import {hepuSun,sunDir,clearDay} from './solstice.js'
import {shadow,Fn,If,Loop,Break,uniform,uv,vec3,vec4,float,positionWorld,cameraPosition,texture,texture3D,pass,mrt,output,normalView,roughness,getViewPosition,mix,time,reflect,dot,abs,exp,step,sign,max,min,normalize,rtt,atan,asin,sin,cos} from 'three/tsl'
import {denoise} from 'three/addons/tsl/display/DenoiseNode.js'
import {ao} from 'three/addons/tsl/display/GTAONode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {ssr} from 'three/addons/tsl/display/SSRNode.js'
import {velocity,vec2,renderOutput} from 'three/tsl'
import {traa} from 'three/addons/tsl/display/TRAANode.js'
import {smaa} from 'three/addons/tsl/display/SMAANode.js'
import {wet,wind,random} from './world.js'
import {QUALITY_PRESETS} from './quality.js'

const courts=[-5.8,15.2,-40.5,-73,46.8,76]

const dusk=uniform(0),sunset=uniform(0)

// Ease the dry daylight out as snow gathers. Manual flake changes never
// pump the exposure, and seeking a preset needs no light adaptation frames.
export function winterDaylight(snow,night){
  const dry=1-T.MathUtils.smoothstep(snow,0,.86)
  const clear=dry*(1-night)
  return {
    clear,
    key:(3.75-.89*snow+.31*clear)*(1-night)**2+.095,
    fill:1.49-.87*night+.043*clear,
    density:.00132+snow*.00062-.00064*clear,
    exposure:1.09-.068*clear
  }
}

// Keep the shadow texel grid fixed in light space on slow dolly moves.
export function snapSun(target,dir,stepSize){
  const right=new T.Vector3(dir.z,0,-dir.x).normalize()
  const up=new T.Vector3().crossVectors(dir,right)
  for(const axis of [right,up]){
    const d=target.dot(axis)
    target.addScaledVector(axis,Math.round(d/stepSize)*stepSize-d)
  }
  return target
}
const storm=uniform(0),haze=uniform(new T.Color())
// World coordinates are metres. Keep the opposite side of the sports
// field readable, with stronger extinction reserved for thunderstorms.
export function fogDensity(cloud){
  const w=T.MathUtils.clamp(cloud,0,1)
  return .00125+.00185*w*w+.00065*T.MathUtils.smoothstep(w,.76,1)
}

export function cameraCut(previous,forward,position,direction){
  return previous.distanceToSquared(position)>64||forward.dot(direction)<.65
}

// Post-ACES perceptual CAS sharpening: restore crisp architectural and
// foliage detail after AA without ringing on high-contrast silhouettes.
function detail(buffer,strength=.65){
  return Fn(()=>{
    const texel=vec2(1).div(buffer.size()).toVar()
    const tap=(x,y)=>buffer.sample(uv().add(texel.mul(vec2(x,y)))).rgb.toVar()
    const c=tap(0,0),n=tap(0,1),s=tap(0,-1),e=tap(1,0),w=tap(-1,0)
    const lo=c.min(n).min(s).min(e).min(w)
    const hi=c.max(n).max(s).max(e).max(w)
    const weights=vec3(.2126,.7152,.0722)
    const mn=dot(lo,weights).max(0)
    const mx=dot(hi,weights).max(.0001)
    const amp=mn.min(mx.oneMinus().mul(2)).div(mx).saturate().sqrt()
    const delta=c.sub(n.add(s).add(e).add(w).mul(.25))
    return vec4(c.add(delta.mul(amp.mul(strength))).clamp(lo,hi).saturate(),1)
  })()
}
const skyline=dir=>{
  const altitude=dir.y.saturate()
  const t=mix(altitude.pow(.55),altitude.pow(.38),clearDay)
  const glow=dot(dir,sunDir).saturate()
  const high=mix(vec3(.1,.36,.69),vec3(.11,.17,.25),storm)
  const blue=mix(mix(high,vec3(.021,.172,.535),clearDay),vec3(.004,.013,.054),dusk)
  const lastLight=vec3(.84,.27,.12).mul(sunset).mul(t.oneMinus().max(0).pow(3)).mul(glow.add(.19))
  const halo=glow.pow(13).mul(.74).add(glow.pow(500).mul(3)).add(glow.pow(26000).mul(16))
  const disk=glow.smoothstep(.999978,.999995).mul(23)
  const direct=glow.pow(8).mul(.115).add(glow.pow(105).mul(.35)).add(glow.pow(1800).mul(2.2)).add(disk)
  const beam=mix(vec3(1,.62,.27).mul(halo),vec3(1,.84,.61).mul(direct),clearDay)
  // Relative air mass saturates near the horizon. The blue channel
  // scatters earlier, then loses saturation on long aerosol paths.
  const mass=altitude.mul(altitude).add(.007).sqrt().reciprocal()
  const scatter=exp(vec3(-.078,-.157,-.31).mul(mass)).oneMinus()
  const phase=dot(dir,sunDir).pow2().mul(.27).add(.9)
  const air=scatter.mul(vec3(.26,.83,1.56)).mul(phase)
  const veil=exp(mass.sub(1).max(0).mul(-.071)).oneMinus()
  const clearSky=mix(air,vec3(.67,.87,1.09),veil)
  const skyColor=mix(mix(haze,blue,t),clearSky,clearDay)
  return skyColor.add(lastLight).add(beam.mul(storm.oneMinus()).mul(dusk.oneMinus()))
}
// Crisp 512x512 tileable 2D FBM cloud texture for direct-rendered 'low'/'medium' skies (256 KB vs 3D raymarch).
function fastCloudTexture(rng){
  const S=512,out=new Uint8Array(S*S)
  const octs=[[6,.46],[12,.27],[24,.15],[48,.08],[96,.04]].map(([n,w])=>[n,w,Float32Array.from({length:n*n},()=>rng())])
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    let v=0
    for(const [n,w,g] of octs){
      const fx=x*n/S,fy=y*n/S,x0=fx|0,y0=fy|0,x1=(x0+1)%n,y1=(y0+1)%n
      const tx=fx-x0,ty=fy-y0,ux=tx*tx*(3-2*tx),uy=ty*ty*(3-2*ty)
      const a=g[y0*n+x0]*(1-ux)+g[y0*n+x1]*ux
      const b=g[y1*n+x0]*(1-ux)+g[y1*n+x1]*ux
      v+=(a*(1-uy)+b*uy)*w
    }
    out[y*S+x]=Math.min(255,Math.max(0,(v*255+.5)|0))
  }
  const tex=new T.DataTexture(out,S,S,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}

function cloudSky(sun,winter,quality=QUALITY_PRESETS.ultra,cameraFar=1050){
  const r=random(11)
  const mat=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false,fog:false})
  const marchSteps=quality.cloudSteps??48
  const safeMaxRadius=Math.max(300,(cameraFar||1050)*.72)
  let skyCache=null
  if(quality.clouds==='fast'||marchSteps<=0){
    // Zero-3D-raymarch crisp 2-layer sunlit cumulus sky (0.15ms GPU, razor sharp at native DPR).
    const cloud2D=fastCloudTexture(r)
    mat.colorNode=Fn(()=>{
      const dir=positionWorld.sub(cameraPosition).normalize().toVar()
      const col=skyline(dir).toVar()
      If(dir.y.greaterThan(.012),()=>{
        const proj=dir.xz.div(dir.y.max(.085))
        const drift1=airTime.mul(vec2(-dx*.00028,-dz*.00028))
        const drift2=airTime.mul(vec2(-dx*.00016,-dz*.00016))
        const n1=texture(cloud2D,proj.mul(.078).add(drift1)).r
        const n2=texture(cloud2D,proj.mul(.195).add(drift2).add(vec2(.37,.61))).r
        const detailN=texture(cloud2D,proj.mul(.44).add(drift1.mul(1.3)).add(vec2(.19,.83))).r
        const body=n1.mul(.62).add(n2.mul(.28)).add(detailN.mul(.10))
        // Offset sample toward the sun for believable sunlit cloud tops vs shaded bellies.
        const sunShift=sunDir.xz.mul(.018)
        const litSample=texture(cloud2D,proj.mul(.078).add(drift1).add(sunShift)).r
        const topLight=n1.sub(litSample).mul(2.4).add(.58).saturate()
        const thresh=mix(.56,.27,storm).sub(clearDay.mul(.02))
        const cover=body.sub(thresh).mul(4.2).saturate()
        const rim=dot(dir,sunDir).saturate().pow(10).mul(.75).add(.85)
        const baseShade=mix(vec3(.38,.46,.58),vec3(.21,.26,.33),storm)
        const sunLit=mix(vec3(1.24,1.20,1.14),vec3(.56,.64,.74),storm).mul(rim)
        const lit=mix(baseShade,sunLit,topLight.mul(.65).add(n1.smoothstep(.35,.78).mul(.35)))
        const cloudCol=mix(lit,lit.mul(vec3(.04,.07,.14)),dusk)
        col.assign(mix(col,cloudCol,cover.mul(.88).mul(dir.y.smoothstep(.02,.20))))
      })
      return vec4(col,1)
    })()
    const mesh=new T.Mesh(new T.SphereGeometry(Math.min(560,safeMaxRadius),32,20),mat)
    mesh.frustumCulled=false
    mesh.renderOrder=100
    mesh.userData.skyCache=null
    return mesh
  }
  const data=Uint8Array.from({length:64**3},()=>r()*255)
  const fog=new T.Data3DTexture(data,64,64,64)
  fog.format=T.RedFormat
  fog.minFilter=fog.magFilter=T.LinearFilter
  fog.wrapS=fog.wrapT=fog.wrapR=T.RepeatWrapping
  fog.needsUpdate=true
  const sample=q=>texture3D(fog,q).level(0).r
  // A single moving slab in world metres. Intersect it from both
  // the camera and the receivers, so orbiting never moves the weather.
  const drift=vec3(-dx,0,-dz).mul(airTime.mul(.00049))
  const origin=(eye,dir)=>eye.add(dir.mul(float(810).sub(eye.y).div(dir.y.max(.035))))
    .mul(.000049).add(drift)
  const column=dir=>dir.mul(.012).div(dir.y.max(.035))
  const densityAt=(q,h)=>{
    const broad=sample(q.mul(.34)).sub(.5)
    const body=sample(q).mul(.53).add(sample(q.mul(2.36)).mul(.26))
      .add(sample(q.mul(5.83)).mul(.13)).add(sample(q.mul(12.8)).mul(.08))
    const erosion=sample(q.mul(29)).sub(.5).mul(.06)
    const envelope=h.smoothstep(0,.14).mul(h.smoothstep(.52,1).oneMinus())
    const billow=float(0)
    return body.add(billow).add(broad.mul(.22)).add(erosion).sub(mix(.596,.317,storm))
      .sub(clearDay.mul(.029)).sub(envelope.oneMinus().mul(.135)).max(0)
  }
  const shadowSteps=quality.cloudShadowSteps??6
  if(winter&&shadowSteps>0){
    const transmission=Fn(()=>{
      const factor=float(1).toVar()
      If(clearDay.greaterThan(.02),()=>{
        const ray=column(sunDir).toVar(),base=origin(positionWorld,sunDir).toVar()
        const depth=float(0).toVar()
        Loop(shadowSteps,({i})=>{
          const h=float(i).add(.5).div(shadowSteps)
          depth.addAssign(densityAt(base.add(ray.mul(h)),h))
        })
        factor.assign(mix(1,exp(depth.mul(10/shadowSteps).mul(-2.6)),clearDay.mul(.58)))
      })
      return factor
    })()
    sun.shadow.shadowNode=shadow(sun).mul(transmission)
  }
  const sunSteps=quality.cloudSunSteps??6
  const cloudSampleAt=dir=>{
    const col=skyline(dir).toVar()
    If(dir.y.greaterThan(.012),()=>{
      const ray=column(dir).toVar(),base=origin(vec3(0,12,0),dir).toVar()
      // Wind shear stretches high ice filaments across the lower cloud deck.
      const high=dir.xz.div(dir.y.max(.04)).mul(.095).add(airTime.mul(vec2(-dx*.00019,-dz*.00019)))
      const curl=high.mul(31).add(.5)
      const smoothUV=curl.floor().add(curl.fract().smoothstep(0,1)).add(.5).div(64)
      const bend=sample(vec3(smoothUV,.35)).mul(.009).add(sample(vec3(high.mul(2),.17)).mul(.0013))
      const streak=vec3(high.x.mul(.55),high.y.add(high.x.mul(.34)).add(bend).mul(4.3),.61)
      const veil=sample(streak).mul(.46).add(sample(streak.mul(2.3)).mul(.31)).add(sample(streak.mul(6.7)).mul(.23))
        .smoothstep(.44,.84).mul(sample(vec3(high.mul(.42),.28)).smoothstep(.38,.79))
      col.assign(mix(col,vec3(1.45,1.53,1.63),veil.mul(.21).mul(clearDay).mul(dir.y.smoothstep(.05,.32))))
      const light=vec3(0).toVar(),trans=float(1).toVar()
      const stepScale=48/marchSteps
      Loop(marchSteps,({i})=>{
        const h=float(i).add(.5).div(marchSteps).toVar()
        const q=base.add(ray.mul(h)).toVar()
        const density=densityAt(q,h).toVar()
        If(density.greaterThan(.0001),()=>{
          const depth=float(0).toVar()
          Loop(sunSteps,({i:j})=>{
            const d=float(j).add(.5).div(sunSteps).mul(h.oneMinus())
            depth.addAssign(densityAt(q.add(column(sunDir).mul(d)),h.add(d)))
          })
          const direct=exp(depth.mul(6/sunSteps).mul(h.oneMinus()).mul(-8.4))
          const a=exp(density.mul(-.66*stepScale).div(dir.y.max(.24).sqrt())).oneMinus()
          const rim=dot(dir,sunDir).saturate().pow(12).mul(.9).add(1)
          const shade=vec3(.21,.285,.395).mul(h.mul(.76).add(.86))
          const daylight=shade.add(vec3(1.39,1.32,1.22).mul(direct).mul(rim))
          const grey=mix(vec3(.18,.22,.29),mix(vec3(1.9,1.52,1.15),vec3(.52,.64,.76),storm),direct)
          light.addAssign(mix(grey,daylight,clearDay).mul(a).mul(trans))
          trans.mulAssign(a.oneMinus())
        })
        If(trans.lessThan(.015),()=>Break())
      })
      col.assign(mix(col,col.mul(trans).add(light.mul(mix(vec3(1),vec3(.025,.054,.114),dusk))),dir.y.smoothstep(.025,.21)))
    })
    return vec4(col,1)
  }
  if(quality.clouds==='cached'&&(quality.cloudCacheW??0)>0){
    // Render volumetric clouds into an upper-hemisphere equirectangular cache updated every N frames.
    // Mapping theta in [-0.06, pi/2] doubles vertical cloud resolution with zero extra pixels.
    const thetaSpan=Math.PI*.5+.06
    const equirect=Fn(()=>{
      const q=uv()
      const phi=q.x.mul(Math.PI*2)
      const theta=q.y.mul(thetaSpan).sub(.06)
      const ct=cos(theta)
      const dir=vec3(ct.mul(cos(phi)),sin(theta),ct.mul(sin(phi))).normalize().toVar()
      return cloudSampleAt(dir)
    })()
    skyCache=rtt(equirect,quality.cloudCacheW,quality.cloudCacheH,{autoUpdate:false})
    skyCache.renderTarget.texture.wrapS=T.RepeatWrapping
    skyCache.renderTarget.texture.wrapT=T.ClampToEdgeWrapping
    skyCache.renderTarget.texture.minFilter=skyCache.renderTarget.texture.magFilter=T.LinearFilter
    const skyDir=positionWorld.sub(cameraPosition).normalize()
    const skyU=atan(skyDir.z,skyDir.x).div(Math.PI*2).fract()
    const skyV=asin(skyDir.y.clamp(-1,1)).add(.06).div(thetaSpan).clamp(.002,.998)
    skyCache.uvNode=vec2(skyU,skyV)
    mat.colorNode=vec4(skyCache.rgb,1)
  }else{
    mat.colorNode=Fn(()=>{
      const dir=positionWorld.sub(cameraPosition).normalize().toVar()
      return cloudSampleAt(dir)
    })()
  }
  const mesh=new T.Mesh(new T.SphereGeometry(Math.min(580,safeMaxRadius),40,24),mat)
  // Opaque depth rejects sky shading behind the campus; never frustum-cull the sky dome.
  mesh.frustumCulled=false
  mesh.renderOrder=100
  mesh.userData.skyCache=skyCache
  return mesh
}

// Amanatides & Woo traversal. texels encode sRGB-like albedo, alpha = occupancy.
// Automatically adapts to 256x24x256 (L2-friendly 6 MiB) or 512x48x512 grids.
export function traceVolume(grid,start,dir,maxSteps=36){
  const gw=grid?.image?.width||512,gh=grid?.image?.height||48,gd=grid?.image?.depth||512
  const scale=vec3(gw/512,gh/48,gd/512)
  const p=start.add(vec3(300,0,248)).mul(scale).toVar()
  const vdir=dir.mul(scale).normalize().toVar()
  const cell=p.floor().toVar(),delta=abs(vdir).max(.0001).reciprocal().toVar()
  const inc=sign(vdir).toVar()
  const distances=cell.sub(p).mul(inc).add(step(0,vdir)).mul(delta).toVar()
  const result=skyline(dir).toVar()
  const dims=vec3(gw,gh,gd),invScale=vec3(512/gw,48/gh,512/gd)
  Loop(maxSteps,()=>{
    const axis=step(distances,distances.yzx.min(distances.zxy))
    cell.addAssign(axis.mul(inc))
    distances.addAssign(axis.mul(delta))
    const st=cell.add(.5).div(dims).toVar()
    If(min(min(st.x,st.y),st.z).lessThan(0).or(max(max(st.x,st.y),st.z).greaterThan(1)),()=>Break())
    const hit=texture3D(grid,st).level(0).toVar()
    If(hit.a.greaterThan(.5),()=>{
      const dist=cell.sub(p).mul(invScale).length()
      const lighting=dot(inc.negate().mul(axis),sunDir).max(0).mul(storm.oneMinus()).add(.48)
      result.assign(mix(hit.rgb.pow(2).mul(lighting),haze,dist.mul(.006).saturate()))
      Break()
    })
  })
  return result
}

export function lighting(scene,camera,renderer,grid,winter,quality=QUALITY_PRESETS.ultra){
  const sun=new T.DirectionalLight(0xffdfa2,3),fill=new T.HemisphereLight(0xcbe2ff,0xd7ad83,1)
  sun.castShadow=true
  // The mirror and beauty cameras share the same light space. Refresh
  // on a smart cadence (moving vs idle), keeping contact shadows sharp.
  sun.shadow.autoUpdate=false
  sun.shadow.camera.layers.enable(1)
  const shSize=winter?(quality.winterShadowSize??4096):(quality.shadowSize??4096)
  const shSpan=quality.shadowFrustum??80
  sun.shadow.mapSize.set(shSize,shSize)
  Object.assign(sun.shadow.camera,{near:1,far:315,left:-shSpan,right:shSpan,top:shSpan,bottom:-shSpan})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=winter?.018:.03
  sun.shadow.bias=winter?-.000067:-.00012
  sun.shadow.radius=shSize>=4096?2.2:1.75
  const sky=cloudSky(sun,winter,quality,camera.far),afternoon=hepuSun()
  const skyCache=sky.userData.skyCache
  scene.add(sun,sun.target,fill,sky)
  scene.fog=new T.FogExp2(0xc3d6e0,fogDensity(storm.value))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.09

  const mode=quality.postprocess??'full'
  const sunScreen=uniform(new T.Vector2()),sunStrength=uniform(0),bloomGate=uniform(1)
  const previous=new T.Vector3(),forward=new T.Vector3()
  let pipeline=null,beauty=null,resolve=null,shaftsRtt=null

  if(mode!=='direct'){
    pipeline=new T.RenderPipeline(renderer)
    beauty=pass(scene,camera,{samples:0})
    const useFull=mode==='full'
    const temporal=renderer.backend.isWebGPUBackend&&useFull
    if(useFull||temporal){
      const targets={output}
      if(useFull)targets.surface=vec4(normalView,roughness)
      if(temporal)targets.velocity=velocity
      beauty.setMRT(mrt(targets))
    }
    const color=beauty.getTextureNode(),z=beauty.getTextureNode('depth')
    const inv=uniform(camera.projectionMatrixInverse),world=uniform(camera.matrixWorld)
    const shaftSteps=quality.shafts??(useFull?16:8)
    const shaftsScale=quality.shaftsScale??.25
    const rawShafts=shaftSteps>0?Fn(()=>{
      const visibility=float(0).toVar()
      If(sunStrength.greaterThan(.001),()=>{
        const delta=sunScreen.sub(uv()).toVar()
        const p=uv().toVar()
        const stepMul=.72/shaftSteps
        Loop(shaftSteps,()=>{
          p.addAssign(delta.mul(stepMul))
          visibility.addAssign(z.sample(p).level(0).r.smoothstep(.9998,.99998))
        })
        visibility.mulAssign(delta.length().mul(-3.6).exp().mul(sunStrength).div(shaftSteps))
      })
      return vec4(vec3(1,.62,.28).mul(visibility),1)
    })():null
    if(rawShafts&&shaftsScale<1)shaftsRtt=rtt(rawShafts,null,null,{resolutionScale:shaftsScale,autoUpdate:false})
    const shafts=shaftsRtt?shaftsRtt.rgb:(rawShafts?rawShafts.rgb:vec3(0))

    let baseRgb=color.rgb
    if(useFull){
      const surface=beauty.getTextureNode('surface')
      let litNode=color.rgb
      if(quality.gtao!==false){
        const occlusion=ao(z,surface,camera)
        occlusion.radius.value=1.75
        occlusion.thickness.value=1.1
        occlusion.samples.value=winter?(quality.winterGtaoSamples??quality.gtaoSamples??20):(quality.gtaoSamples??8)
        occlusion.scale.value=1.35
        if(quality.gtaoScale&&quality.gtaoScale<1)occlusion.resolutionScale=quality.gtaoScale
        const filteredRaw=denoise(occlusion.getTextureNode(),z,surface,camera)
        filteredRaw.radius.value=3
        // Run the 52-fetch bilateral denoise at half-res (4x fewer pixels) instead of inline at full-res!
        const denScale=quality.denoiseScale??quality.gtaoScale??1
        const filtered=denScale<1?rtt(filteredRaw,null,null,{resolutionScale:denScale}):filteredRaw
        litNode=color.rgb.mul(mix(.21,1,filtered.r))
      }
      if(quality.ssr!==false){
        // Tighten roughness mask so dry matte roads/masonry don't pay full SSR + voxel cost.
        const mask=surface.a.smoothstep(.04,.32).oneMinus().mul(clearDay.mul(surface.a.smoothstep(.12,.30)).mul(-.78).add(1))
        const ssrQ=quality.ssrQuality??.25
        const reflections=ssr(color,z,surface,{camera,metalnessNode:mask,roughnessNode:surface.a,binaryRefine:quality.ssrBinaryRefine??false})
        reflections.maxDistance.value=quality.ssrMaxDist??42
        reflections.thickness.value=.42
        reflections.quality.value=ssrQ
        if(quality.ssrScale&&quality.ssrScale<1)reflections.resolutionScale=quality.ssrScale
        // On high (ssrQuality <= 0.3), skip SSRNode's 5x 25-tap boxBlur mip passes and sample raw SSR directly.
        if(ssrQ<=.3){
          reflections._blurRenderTarget.texture.mipmaps.length=0
          reflections.getTextureNode=()=>reflections._textureNode
        }
        // In daily dry sunny weather (wet < 0.22), skip the SSR raymarch pass entirely; wakes up seamlessly in rain.
        if(!winter&&reflections.updateBefore){
          const origSsrUpdate=reflections.updateBefore.bind(reflections)
          let ssrReady=false
          reflections.updateBefore=function(frame){
            if(ssrReady&&wet.value<.22)return
            ssrReady=true
            return origSsrUpdate(frame)
          }
        }
        const vSteps=quality.voxelSteps??12
        const thetaSpan=Math.PI*.5+.06
        const skyEnv=dir=>{
          if(!skyCache)return skyline(dir)
          const u=atan(dir.z,dir.x).div(Math.PI*2).fract()
          const v=asin(dir.y.clamp(-1,1)).add(.06).div(thetaSpan).clamp(.002,.998)
          return texture(skyCache.renderTarget.texture,vec2(u,v)).rgb
        }
        baseRgb=Fn(()=>{
          const lit=litNode.toVar()
          If(mask.greaterThan(.02).and(z.r.lessThan(.99999)),()=>{
            const pos=getViewPosition(uv(),z.r,inv)
            const eye=normalize(pos)
            const n=normalize(surface.rgb)
            const fresnel=float(.045).add(dot(eye.negate(),n).saturate().oneMinus().pow(5).mul(.91))
            const runFullReflect=()=>{
              const mirrored=reflections.getTextureNode().toVar()
              const hit=mirrored.a.smoothstep(.01,.24)
              const screenWeight=mask.mul(fresnel.mul(.52).add(.13))
              const fallback=lit.toVar()
              If(hit.lessThan(.98),()=>{
                const reflected=reflect(eye,n)
                const dir=world.mul(vec4(reflected,0)).xyz.toVar()
                const point=world.mul(vec4(pos,1)).xyz
                const bounce=vSteps>0?traceVolume(grid,point.add(dir.mul(.48)),dir,vSteps):skyEnv(dir)
                const skyWeight=fresnel.mul(mask).mul(.69)
                fallback.assign(mix(lit,bounce,skyWeight))
              })
              lit.assign(mix(fallback,mix(lit,mirrored.rgb,screenWeight),hit))
            }
            if(winter){
              runFullReflect()
            }else{
              If(wet.greaterThan(.22),runFullReflect).Else(()=>{
                const reflected=reflect(eye,n)
                const dir=world.mul(vec4(reflected,0)).xyz.normalize()
                lit.assign(mix(lit,skyEnv(dir),fresnel.mul(mask).mul(.56)))
              })
            }
          })
          return lit
        })()
      }else{
        baseRgb=litNode
      }
    }

    let glow=vec3(0)
    if(quality.bloom!==false){
      const bloomNode=bloom(color,.25,.6,1.1)
      if(quality.id!=='ultra'){
        bloomNode._nMips=3
        bloomNode.setResolutionScale(useFull?.35:.25)
      }
      if(!winter&&bloomNode.updateBefore){
        const origBloomUpdate=bloomNode.updateBefore.bind(bloomNode)
        let bloomReady=false
        bloomNode.updateBefore=function(frame){
          if(bloomReady&&bloomGate.value<.001)return
          bloomReady=true
          return origBloomUpdate(frame)
        }
      }
      glow=bloomNode.rgb.mul(clearDay.mul(-.87).add(1)).mul(bloomGate)
    }
    const vignette=uv().sub(.5).length().smoothstep(.23,.74).mul(clearDay.mul(-.17).add(.27)).oneMinus()
    const fieldMist=winter&&useFull?Fn(()=>{
      const view=getViewPosition(uv(),z.r,inv)
      const dir=world.mul(vec4(normalize(view),0)).xyz
      const origin=world.mul(vec4(0,0,0,1)).xyz
      const sum=float(0).toVar()
      If(dusk.greaterThan(.01),()=>{
        for(const [i,x] of courts.entries()){
          const delta=vec3(x,5.35,i<2?-40:-41.3).sub(origin)
          const along=dot(delta,dir)
          const lateral=delta.sub(dir.mul(along))
          const weight=lateral.dot(lateral).mul(-.095).exp()
          const fade=view.length().sub(along).smoothstep(-3.5,3.5).mul(along.smoothstep(-2,2))
          sum.addAssign(weight.mul(fade))
        }
      })
      return vec3(.026,.021,.014).mul(sum).mul(dusk)
    })():vec3(0)

    const graded=baseRgb.add(fieldMist).add(glow).add(shafts)
      .mul(vignette).mul(mix(vec3(1.03,1,.974),vec3(1,1,.996),clearDay))
      .add(vec3(.002,.005,.008).mul(clearDay.mul(-.38).add(1)))

    const toned=renderOutput(vec4(graded,1),renderer.toneMapping,renderer.outputColorSpace)
    pipeline.outputColorTransform=false
    if(temporal){
      resolve=traa(toned,z,beauty.getTextureNode('velocity'),camera)
      resolve.maxVelocityLength=winter?18:36
      pipeline.outputNode=detail(resolve.getTextureNode(),.68)
    }else{
      const aa=smaa(toned)
      pipeline.outputNode=detail(aa.getTextureNode(),useFull?.45:.35)
    }
  }

  const warm=new T.Color(0xffc27a),grey=new T.Color(0xd3e2f7)
  const lightFog=new T.Color(0xc3d6e0),darkFog=new T.Color(0x8299ac)
  const drySky=new T.Color(0xb5d4ff),groundBounce=new T.Color(0xd2c4b2)
  const blueHorizon=new T.Color(0xc6daf0),daySun=new T.Color(0xfff3e1)
  // Hoisted winter scratch colors (zero per-frame allocations!)
  const wSunset=new T.Color(0xffb889),wNightSun=new T.Color(0xb7d7ff)
  const wNightFill=new T.Color(0x769dff),wNightGround=new T.Color(0x5770b0),wNightHaze=new T.Color(0x344c88)
  const focus=new T.Vector3(),projected=new T.Vector3(),lastShadowPos=new T.Vector3(1e9,1e9,1e9)
  let weather=1,rain=0,elapsed=0,lightning=0,shadowFrame=0,cloudFrame=0,lastCloudStorm=-1,lastCloudDusk=-1,shaftsLit=true,lastShadowWeather=-1
  const shadowInterval=Math.max(1,quality.shadowInterval??1)
  const shadowIdleInterval=quality.shadowIdleInterval??shadowInterval
  const shadowThreshSq=(quality.shadowMoveThreshold??0)**2
  const cloudEvery=Math.max(1,quality.cloudCacheEvery??4)
  const labels=['自动','晴朗','阵雨','雷雨','雨后']
  function syncState(dt){
    elapsed+=dt
    advanceAir(dt,winter?.snow.value??0)
    const auto=(1-Math.cos(elapsed*.032))*.49
    const intensity=[auto,0,.73,1,.14][weather]
    storm.value=T.MathUtils.damp(storm.value,intensity,.72,dt)
    if(winter){
      winter.tick(dt)
      dusk.value=winter.night.value
      sunset.value=4*dusk.value*(1-dusk.value)
      storm.value=Math.max(.055+.12*winter.snow.value,winter.cloud??0)
    }
    const w=storm.value
    wind.value=.32+w*1.55
    rain=T.MathUtils.smoothstep(w,.43,.95)
    wet.value=T.MathUtils.damp(wet.value,weather===4?.97:Math.min(1,rain*1.6+.09),rain>.2?1:.022,dt)
    const sunDrift=(weather===0||shadowIdleInterval>0)?.055*Math.sin(elapsed*.007):0
    sunDir.value.set(-.85,.295+sunDrift,.365).normalize()
    if(winter){
      wind.value=.29
      wet.value=.02+.56*winter.snow.value+.07*T.MathUtils.smoothstep(winter.snow.value,0,.86)
      sunDir.value.set(-.74,.57-.42*dusk.value,.52).normalize().lerp(afternoon,1-T.MathUtils.smoothstep(winter.snow.value,0,.86)).normalize()
    }
    camera.getWorldDirection(focus)
    if(resolve){
      // A resize makes TRAA seed its history from the current image.
      if(cameraCut(previous,forward,camera.position,focus))resolve.setSize(1,1)
      previous.copy(camera.position)
      forward.copy(focus)
    }
    projected.copy(camera.position).addScaledVector(sunDir.value,500).project(camera)
    sunScreen.value.set(projected.x*.5+.5,.5-projected.y*.5)
    const edge=Math.max(Math.abs(projected.x),Math.abs(projected.y))
    sunStrength.value=focus.dot(sunDir.value)>0?.15*(1-w)**2*(1-T.MathUtils.smoothstep(edge,.9,1.19)):0
    focus.multiplyScalar(32).add(camera.position)
    focus.y=4
    snapSun(focus,sunDir.value,(2*shSpan)/sun.shadow.mapSize.x)
    sun.target.position.copy(focus)
    sun.position.copy(focus).addScaledVector(sunDir.value,150)
    sun.intensity=(4.05*(1-w)**2+.22)*(1-.95*T.MathUtils.smoothstep(w,.39,.76))
    sun.color.copy(warm).lerp(grey,w)
    if(w>.88&&Math.random()<dt*.18)lightning=2.6
    lightning*=Math.exp(-dt*10)
    bloomGate.value=(winter||w>=.2||lightning>=.05)?1:0
    fill.intensity=1.31+w*.27+lightning
    sky.position.copy(camera.position)
    haze.value.copy(lightFog).lerp(darkFog,w)
    scene.fog.color.copy(haze.value)
    scene.fog.density=fogDensity(w)
    if(winter){
      const n=dusk.value
      const day=winterDaylight(Math.max(winter.snow.value,winter.cloud??0),n)
      clearDay.value=day.clear
      renderer.toneMappingExposure=day.exposure
      sunStrength.value*=(1-n)*(1-.83*day.clear)
      sun.intensity=day.key
      sun.color.setHex(0xffebcf).lerp(wSunset,sunset.value).lerp(wNightSun,n**4)
      fill.color.setHex(0xb2d3ff).lerp(wNightFill,n)
      fill.groundColor.setHex(0xbecddd).lerp(wNightGround,n)
      sun.color.lerp(daySun,day.clear)
      fill.color.lerp(drySky,day.clear)
      fill.groundColor.lerp(groundBounce,day.clear)
      fill.intensity=day.fill
      haze.value.setHex(0xc3dcf6).lerp(wNightHaze,n).lerp(blueHorizon,day.clear)
      scene.fog.color.copy(haze.value)
      scene.fog.density=day.density
    }
  }
  return {
    get rain(){return rain},
    get labels(){return labels},
    get label(){return winter?winter.label:labels[weather]},
    get current(){return weather},
    change(i=(weather+1)%labels.length){if(winter)winter.change();else weather=i},
    async compile(onProgress){
      syncState(0)
      camera.updateMatrixWorld()
      const report=ev=>onProgress?.({phase:'scene',loaded:ev?.loaded??0,total:ev?.total??0})
      if(beauty){
        const prevRT=renderer.getRenderTarget()
        const prevMRT=renderer.getMRT()
        const prevCtx=renderer.contextNode
        beauty.renderTarget.samples=beauty.options.samples===undefined?renderer.samples:beauty.options.samples
        beauty.renderTarget.texture.type=renderer.getOutputBufferType()
        if(renderer.reversedDepthBuffer===true&&beauty.renderTarget.depthTexture!==null){
          beauty.renderTarget.depthTexture.type=T.FloatType
        }
        const sz=new T.Vector2()
        renderer.getDrawingBufferSize(sz)
        beauty.setSize(sz.width,sz.height)
        renderer.setRenderTarget(beauty.renderTarget)
        renderer.setMRT(beauty._mrt)
        if(beauty.contextNode!==null)renderer.contextNode=beauty._getContextNode(renderer)
        try{
          await renderer.compileAsync(scene,camera,null,report)
        }finally{
          renderer.setRenderTarget(prevRT)
          renderer.setMRT(prevMRT)
          renderer.contextNode=prevCtx
        }
      }else{
        await renderer.compileAsync(scene,camera,null,report)
      }
    },
    render(dt,animate){
      syncState(dt)
      if(shaftsRtt){
        const active=sunStrength.value>.001
        if(active||shaftsLit){
          shaftsRtt.textureNeedsUpdate=true
          shaftsLit=active
        }
      }
      if(skyCache){
        const weatherJump=Math.abs(storm.value-lastCloudStorm)>.012||Math.abs(dusk.value-lastCloudDusk)>.012
        if(cloudFrame===0||weatherJump||(cloudFrame%cloudEvery===0)){
          skyCache.textureNeedsUpdate=true
          lastCloudStorm=storm.value
          lastCloudDusk=dusk.value
        }
        cloudFrame++
      }
      animate?.()
      const movedShadow=shadowThreshSq<=0||focus.distanceToSquared(lastShadowPos)>=shadowThreshSq
      const weatherShadow=weather!==lastShadowWeather
      const needShadow=shadowFrame===0||weatherShadow||(movedShadow?(shadowFrame%shadowInterval===0):(shadowIdleInterval>0&&shadowFrame%shadowIdleInterval===0))
      if(needShadow){
        sun.shadow.needsUpdate=true
        lastShadowPos.copy(focus)
        lastShadowWeather=weather
      }
      shadowFrame++
      if(pipeline)pipeline.render()
      else renderer.render(scene,camera)
    }
  }
}
