import {lakeLevel} from './water.js'
import * as T from 'three/webgpu'
import {texture,vec2,vec3,mix,cameraViewMatrix,vec4} from 'three/tsl'

function filtered(data,w,h,format){
  const map=new T.DataTexture(data,w,h,format)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// Distances in 1/32 m. Filling capsules instead of drawing strips keeps
// bends continuous. At junctions choose the most deeply cleared road.
export function roadDistances(roads,size=2048){
  if(typeof size==='object'&&size!==null)size=size.id==='low'?512:size.id==='ultra'?2048:1024
  const scale=size/512,data=new Uint8Array(size*size*2)
  for(const {points,width,kind,id} of roads){
    if(kind!=='road'||width<4||!points)continue
    // The surveyed concrete drive continues west between the two palm rows.
    const path=id==='entrance'?[...points.slice(0,3),[103,-77.5],...points.slice(3)]:points
    const half=width/2
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[u,v]=path[i],dx=u-x,dz=v-z,len=dx*dx+dz*dz
      if(!len)continue
      const left=Math.max(0,Math.floor((308+Math.min(x,u)-half)*scale))
      const right=Math.min(size,Math.ceil((308+Math.max(x,u)+half)*scale))
      const top=Math.max(0,Math.floor((248+Math.min(z,v)-half)*scale))
      const end=Math.min(size,Math.ceil((248+Math.max(z,v)+half)*scale))
      for(let j=top;j<end;j++)for(let k=left;k<right;k++){
        const a=(k+.5)/scale-308-x,b=(j+.5)/scale-248-z
        const t=Math.max(0,Math.min(1,(a*dx+b*dz)/len))
        const d=Math.hypot(a-t*dx,b-t*dz),at=2*(j*size+k)
        const clearance=Math.round((half-d)*32)
        if(clearance<=data[at+1])continue
        data[at]=Math.min(255,Math.round(d*32))
        data[at+1]=Math.min(255,clearance)
      }
    }
  }
  return filtered(data,size,size,T.RGFormat)
}

// Vertical revetments project to zero area. Intersect them with the water
// plane before rasterizing so the hidden overlap behind a wall cannot
// displace the ice. Bridge decks above water never enter this slice.
export function traceWall(p,a,b,c,size,cuts){
  const hits=[]
  for(const [i,j] of [[a,b],[b,c],[c,a]]){
    if((p[i+1]<lakeLevel)===(p[j+1]<lakeLevel))continue
    const t=(lakeLevel-p[i+1])/(p[j+1]-p[i+1])
    hits.push((p[i]+t*(p[j]-p[i])+308)*size/512,(p[i+2]+t*(p[j+2]-p[i+2])+248)*size/512)
  }
  if(hits.length!==4)return
  const [x,z,u,v]=hits,n=Math.max(1,Math.ceil(Math.hypot(u-x,v-z)*2))
  for(let k=0;k<=n;k++){
    const col=Math.floor(x+(u-x)*k/n),row=Math.floor(z+(v-z)*k/n)
    if(col>=0&&row>=0&&col<size&&row<size)cuts.add(col+row*size)
  }
}

// Rasterized water remains water even when a bridge or a roof wins the
// precipitation depth test. Only allocate GPU storage around the basins.
export function shoreDistances(mask,size,bounds){
  const [x0,z0,x1,z1]=bounds
  if(x1<x0)return null
  const w=x1-x0+3,h=z1-z0+3,data=new Uint8Array(w*h)
  for(let j=1;j<h-1;j++){
    const start=(z0+j-1)*size+x0
    data.set(mask.subarray(start,start+w-2),j*w+1)
  }
  for(const dir of [1,-1]){
    for(let i=dir>0?w+1:data.length-w-2;i>w&&i<data.length-w-1;i+=dir){
      if(!data[i])continue
      const row=i-w*dir
      data[i]=Math.min(data[i],data[i-dir]+5,data[row]+5,data[row-1]+7,data[row+1]+7)
    }
  }
  return {map:filtered(data,w,h,T.RedFormat),w,h,x:x0-1,z:z0-1,scale:size/512}
}

export function roadSnow(routes,p,noise,bank,fresh,wide,clump,grit,snow,up){
  const uv=p.xz.add(vec2(308,248)).div(512)
  const route=texture(routes,uv).rg.mul(255/32)
  const edge=route.y.smoothstep(.08,.74).mul(p.y.abs().smoothstep(.32,.78).oneMinus())
  const waviness=wide.sub(.5).mul(.36)
  const track=route.x.add(waviness).add(grit.r.sub(.5).mul(.06)).sub(.79).abs()
  const wheel=track.smoothstep(.066,.152).oneMinus().mul(edge)
  const ridge=track.sub(.194).abs().smoothstep(.01,.081).oneMinus().mul(edge)
  const scuff=texture(noise,p.xz.mul(4.6)).r.sub(.5)
  const verge=bank.add(scuff.mul(.28)).smoothstep(.075,1.35).oneMinus()
  const clearing=mix(verge.oneMinus().mul(.38),route.y.smoothstep(.19,.98).mul(.48),edge)
  const level=fresh.add(scuff.mul(.34)).add(verge.mul(.21)).sub(clearing)
    .sub(wheel.mul(.48)).add(ridge.mul(clump.smoothstep(.34,.68)).mul(.17))
  const weight=level.smoothstep(.53,.88).mul(up.smoothstep(.55,.88))
  const wet=snow.smoothstep(.025,.36).mul(up.smoothstep(.68,.95))
    .mul(grit.g.mul(.39).add(.19).add(wheel.mul(.4))).saturate()
  return {weight,wet,slush:wheel.add(ridge.mul(.7)).mul(snow)}
}

export function iceFinish(mat,shore,p,noise,snow,wide,clump,grit,exposed,color){
  const coord=p.xz.add(vec2(308,248)).mul(shore.scale).sub(vec2(shore.x,shore.z))
  const distance=texture(shore.map,coord.div(vec2(shore.w,shore.h))).r.mul(255/(5*shore.scale))
  const fracture=texture(noise,p.xz.mul(vec2(.84,2.7))).r
  const reach=snow.mul(wide.mul(1.74).add(1.68))
  const depth=reach.sub(distance).add(clump.sub(.5).mul(1.08)).add(grit.r.sub(.5).mul(.3))
  const frozen=depth.smoothstep(-.12,.22).mul(snow.smoothstep(.04,.32))
  const powder=depth.add(fracture.sub(.5).mul(.88)).smoothstep(.83,2.15).mul(exposed)
  const frost=fracture.smoothstep(.61,.87).mul(grit.g)
  const blue=mix(vec3(.034,.094,.122),vec3(.28,.46,.54),depth.smoothstep(-.1,1.7))
  const tint=mix(blue.add(frost.mul(.18)),color,powder)
  // Keep a little of the live planar reflection on glassy ice. Powder
  // suppresses it, and the frozen margin no longer inherits wave normals.
  const normal=cameraViewMatrix.mul(vec4(grit.r.sub(.5).mul(.045),1,grit.g.sub(.5).mul(.045),0)).xyz
  mat.normalNode=mix(mat.normalNode,normal,frozen).normalize()
  return {frozen,tint,roughness:mix(grit.r.mul(.13).add(.245),.87,powder),
    reflection:frozen.mul(powder.mul(.64).add(.36))}
}
