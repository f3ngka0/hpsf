import * as T from 'three/webgpu'
import {Fn,If,positionWorld,normalWorld,texture,texture3D,vec3,mix,dot} from 'three/tsl'

export const treeSite=[3.5,.165,-84]
export const treeHeight=36,baseRadius=10.4
const {smoothstep,clamp}=T.MathUtils
const levels=12,sectors=24,extent=94
const half=T.DataUtils.toHalfFloat

// Integrate bulb flux into short arcs. Area matters: an oversized bulb
// contributes more light than a tiny pin light at the same luminance.
export function lampArcs(bulbs){
  const groups=Array.from({length:levels},()=>new Map())
  for(const [x,y,z,radius] of bulbs){
    const band=clamp(Math.floor((y+1.6)/(treeHeight+3)*levels),0,levels-1)
    const sector=Math.floor((Math.atan2(z,x)+Math.PI)*sectors/(2*Math.PI))%sectors
    const group=groups[band]
    if(!group.has(sector))group.set(sector,{x:0,y:0,z:0,power:0})
    const arc=group.get(sector)
    const power=(radius/.066)**2*(.365+.021*y)
    arc.x+=x*power
    arc.y+=y*power
    arc.z+=z*power
    arc.power+=power
  }
  return groups.map(group=>Array.from(group.values(),a=>{
    a.x/=a.power;a.y/=a.power;a.z/=a.power
    const radius=Math.hypot(a.x,a.z)||1
    a.nx=a.x/radius
    a.nz=a.z/radius
    a.soft=12+.052*radius*radius
    return a
  }))
}

// For each column, project intervening roof silhouettes from the light
// band onto the receiver. Skip the last metres to retain the lit facade.
function horizon(x,z,sourceY,atlas){
  const d=Math.hypot(x,z)
  if(!atlas||d<35)return -20
  const {data,width}=atlas.image
  let limit=-20
  for(let r=32;r<d-2.7;r+=1.25){
    const f=r/d
    const ix=Math.floor((treeSite[0]+308+x*f)*width/512)
    const iz=Math.floor((treeSite[2]+248+z*f)*width/512)
    const k=4*(ix+iz*width)
    const h=(data[k]*256+data[k+1])/512-8-treeSite[1]
    if(h>2.2)limit=Math.max(limit,sourceY+(h-sourceY)/f)
  }
  return limit
}

// Occlusion from the installed presents varies over centimetres, below the
// grid's resolution. Cast a soft shadow away from the luminous crown,
// using each actual box footprint, orientation and height.
function giftShadows(shade,boxes){
  const {data,width}=shade.image,step=36/width
  for(const [x,z,yaw,w,h] of boxes){
    const c=Math.cos(yaw),s=Math.sin(yaw),r=Math.hypot(x,z),ux=x/r,uz=z/r
    const reach=w+2.65*h
    for(let j=Math.max(0,Math.floor((z-reach+18)/step));j<width&&j*step<z+reach+18;j++){
      for(let i=Math.max(0,Math.floor((x-reach+18)/step));i<width&&i*step<x+reach+18;i++){
        const a=(i+.5)*step-18-x,b=(j+.5)*step-18-z
        const t=clamp((a*ux+b*uz)/h,0,2.14)
        const u=a-ux*t*h,v=b-uz*t*h
        const gap=Math.max(Math.abs(u*c-v*s),Math.abs(u*s+v*c))-w*.5
        const blur=.076+.42*t
        const penumbra=(1-smoothstep(gap,-blur,blur))*(1-smoothstep(t,.1,2.14))
        const base=Math.max(Math.abs(a*c-b*s),Math.abs(a*s+b*c))-w*.5
        const contact=1-smoothstep(base,-.026,.23)
        const block=Math.max(.58*penumbra,.89*contact)
        data[i+j*width]=Math.min(data[i+j*width],255*(1-block))
      }
    }
  }
  shade.needsUpdate=true
}

// Each texel stores the signed first angular moment and total irradiance.
// Cumulative volumes let a moving wave of lights cost two filtered samples
// per receiver, independent of the number of strings. The grid is finer
// at the root and at ground level, where incident light varies fastest.
export function treeRadiance(progress,quality){
  const n=quality?.treeLightRes??105
  const ny=n<70?13:23
  const layer=n*n*ny,center=(n-1)/2
  const axis=i=>Math.sign(i-center)*extent*(Math.abs(i-center)/center)**1.4
  const index=x=>Math.sign(x)*center*(Math.abs(x)/extent)**(1/1.4)+center
  const height=j=>49*(j/(ny-1))**1.55-1.25
  const volume=new T.Data3DTexture(new Uint16Array(4*layer*(levels+1)),n,ny,n*(levels+1))
  volume.type=T.HalfFloatType
  volume.minFilter=volume.magFilter=T.LinearFilter
  const shadeSize=n<70?256:512
  const shade=new T.DataTexture(new Uint8Array(shadeSize*shadeSize).fill(255),shadeSize,shadeSize,T.RedFormat)
  shade.minFilter=shade.magFilter=T.LinearFilter
  // Coherent uniform branch skips all 3D volume + shadow texture taps during daytime (progress === 0).
  const evalIrradiance=withGround=>Fn(()=>{
    const out=vec3(0).toVar()
    If(progress.greaterThan(.001),()=>{
      const local=positionWorld.sub(vec3(...treeSite))
      const coord=local.xz.abs().div(extent).saturate().pow(1/1.4).mul(local.xz.sign()).mul(center).add(center+.5).div(n)
      const h=local.y.add(1.25).div(49).saturate().pow(1/1.55).mul(ny-1).add(.5).div(ny)
      const wave=progress.mul(levels)
      const sample=i=>texture3D(volume,vec3(coord.x,h,coord.y.add(i).div(levels+1))).level(0)
      const energy=mix(sample(wave.floor()),sample(wave.ceil()),wave.fract())
      const flux=dot(normalWorld,energy.rgb).max(0).add(energy.a.mul(.135))
      const irr=vec3(1,.465,.125).mul(flux.div(flux.mul(.312).add(1)))
      if(withGround){
        const transmission=texture(shade,local.xz.div(36).add(.5)).r
        out.assign(irr.mul(mix(transmission,1,local.y.smoothstep(.08,.6))))
      }else out.assign(irr)
    })
    return out
  })()
  const illumination=new T.IrradianceNode(evalIrradiance(false))
  const ground=new T.IrradianceNode(evalIrradiance(true))
  function attach(material,onGround=false){
    material.setupLightMap=()=>onGround||material.name==='spt-track-grass'?ground:illumination
  }
  function bake(bulbs,atlas,boxes=[]){
    giftShadows(shade,boxes)
    const data=volume.image.data,arcs=lampArcs(bulbs)
    const sums=new Float32Array(4*layer)
    for(let band=0;band<levels;band++){
      const sources=arcs[band]
      for(let k=0;k<n;k++)for(let i=0;i<n;i++){
        const x=axis(i),z=axis(k)
        const distance=Math.hypot(x,z)
        const fade=1-smoothstep(distance,68,extent)
        if(fade===0)continue
        const limit=horizon(x,z,(band+.5)*(treeHeight+3)/levels-1.6,atlas)
        for(let j=0;j<ny;j++){
          let sx=0,sy=0,sz=0,total=0
          const y=height(j)
          // Interior needles absorb light from the far side of the tree.
          const rim=baseRadius*Math.max(0,1-y/34)**.86
          const canopy=.32+.68*smoothstep(distance,rim-4,rim+1.8)
          const visibility=(.045+.955*smoothstep(y,limit-3,limit+3))*fade*canopy*(1-smoothstep(y,39,47.75))
          for(let l=0;l<sources.length;l++){
            const a=sources[l],dx=a.x-x,dy=a.y-y,dz=a.z-z
            const inv=1/Math.sqrt(dx*dx+dy*dy+dz*dz+a.soft)
            // A ray passing through the dense crown loses most of its
            // energy. Outward-facing lamps and downward light escape.
            const outward=Math.max(0,-(dx*a.nx+dz*a.nz)*inv)
            const escape=.048+.86*outward+.12*Math.max(0,dy*inv)
            const power=a.power*escape*inv*inv*visibility
            sx+=dx*inv*power
            sy+=dy*inv*power
            sz+=dz*inv*power
            total+=power
          }
          const p=4*(i+n*(j+ny*k)),out=4*layer*(band+1)+p
          data[out]=half(sums[p]+=sx)
          data[out+1]=half(sums[p+1]+=sy)
          data[out+2]=half(sums[p+2]+=sz)
          data[out+3]=half(sums[p+3]+=total)
        }
      }
    }
    volume.needsUpdate=true
  }
  function probe(x,y,z,phase=progress.value,channel=3){
    if(Math.abs(x)>extent||Math.abs(z)>extent||y>47.75||y< -1.25)return 0
    const j=Math.round(((y+1.25)/49)**(1/1.55)*(ny-1))
    const p=4*(Math.round(index(x))+n*(j+ny*Math.round(index(z))))+channel
    const t=phase*levels
    const read=v=>T.DataUtils.fromHalfFloat(volume.image.data[p+4*layer*v])
    return T.MathUtils.lerp(read(Math.floor(t)),read(Math.ceil(t)),t%1)
  }
  return {attach,bake,probe}
}
