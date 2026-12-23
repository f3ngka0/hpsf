import * as T from 'three/webgpu'

// A lightweight 1 m light field built from the architectural survey. It is
// intentionally only *spill*: individual panes stay owned by the façade
// shaders, while snow and airborne flakes borrow a warm pool around each
// inhabited building. This keeps 30k flakes and half a million snow triangles
// at O(1) extra lookups instead of testing them against every window.
export function campusLightField(data,size=512){
  const out=new Float32Array(size*size)
  const scale=size/512
  const span=512, ox=308, oz=248, n=data?.buildings?.length||0
  const strength={classroom:.8,office:.82,dorm:.88,lab:.72,comprehensive:.9,training:.95,art:.82,apartment:.86,residence:.84,canteen:.94,hall:.84,library:.8,gym:.68,pavilion:.48,'music-pavilion':.5,'tianhan-pavilion':.5,gate:.55,'pavilion-wing':.45,shop:.64,'guard-booth':.55}
  const exp=Math.exp
  for(const b of data?.buildings||[]){
    if(!b?.position||!isFinite(b.position[0])||!isFinite(b.position[1]))continue
    const w=Math.max(.8,b.width||4)*.5,d=Math.max(.8,b.depth||4)*.5,hw=b.height||((b.floors||1)*3.6)
    if(hw<2.2)continue
    const power=(strength[b.kind]??.66)*(.7+.3*Math.min(1,hw/12))
    const a=(b.angle||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),cx=b.position[0],cz=b.position[1]
    const reach=16,ext=Math.hypot(w,d)+reach
    const x0=Math.max(0,Math.floor((cx-ext+ox)*scale)),x1=Math.min(size-1,Math.ceil((cx+ext+ox)*scale))
    const z0=Math.max(0,Math.floor((cz-ext+oz)*scale)),z1=Math.min(size-1,Math.ceil((cz+ext+oz)*scale))
    for(let iz=z0;iz<=z1;iz++){
      const z=iz/scale-oz
      for(let ix=x0;ix<=x1;ix++){
        const x=ix/scale-ox,dx=x-cx,dz=z-cz
        const lx=(dx*c+dz*s)/w,lz=(-dx*s+dz*c)/d
        const qx=Math.max(Math.abs(lx)-1,0)*w,qz=Math.max(Math.abs(lz)-1,0)*d
        if(qx>reach||qz>reach)continue
        const distance=Math.hypot(qx,qz)
        const pool=exp(-distance/4.4)*(1-T.MathUtils.smoothstep(distance,9,reach))
        if(pool<.009)continue
        // Soft stripes echo the window bays instead of painting a uniform ring.
        const along=(qx>qz?dx:-dz)+cx*0.13+cz*0.17
        const bays=.69+.31*Math.pow(Math.cos(along*.94+b.position[0]*.031),2)
        out[ix+iz*size]+=pool*bays*power
      }
    }
  }
  const dataOut=new Uint8Array(size*size)
  for(let i=0;i<out.length;i++)dataOut[i]=Math.round(255*(1-Math.exp(-out[i])))
  const tex=new T.DataTexture(dataOut,size,size,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  const near=(x,z)=>{
    const ix=Math.floor((x+ox)*scale),iz=Math.floor((z+oz)*scale)
    return ix<0||iz<0||ix>=size||iz>=size?0:dataOut[ix+iz*size]/255
  }
  return {texture:tex,data:dataOut,size,near,buildings:n}
}
