import * as T from 'three/webgpu'

// Periodic height and pigment, oriented along each branch by its tube UVs.
// Domain warping bends the long fissures around patches of newer bark.
export function barkTexture(size=512,anisotropy=8){
  let seed=197
  const table=Float32Array.from({length:65536},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const smooth=x=>x*x*(3-2*x)
  function sample(x,y,w,h){
    x*=w;y*=h
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j)
    const a=i&(w-1),b=(i+1)&(w-1),c=(j&(h-1))*256,d=((j+1)&(h-1))*256
    return (table[a+c]*(1-u)+table[b+c]*u)*(1-v)+(table[a+d]*(1-u)+table[b+d]*u)*v
  }
  const data=new Uint8Array(4*size*size)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,y=j/size,k=4*(j*size+i)
    const broad=sample(x,y,8,8),scale=sample(x,y,32,16),grain=sample(x,y,256,128)
    const u=x+broad*.029+scale*.013+grain*.002
    const ridge=sample(u,y,64,8)*.6+sample(u,y,128,16)*.4
    const crack=Math.max(0,1-Math.abs(ridge-.42)*16)*(.25+scale)
    const grey=61+broad*35+ridge*42+grain*28+sample(u,y,128,64)*16-crack*48
    const lichen=smooth(T.MathUtils.clamp((broad*.52+scale*.36+grain*.12-.63)*8,0,1))
    data[k]=grey+lichen*16
    data[k+1]=grey*.865+lichen*36
    data[k+2]=grey*.724+lichen*27
    data[k+3]=255
  }
  const t=new T.DataTexture(data,size,size)
  t.colorSpace=T.SRGBColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.generateMipmaps=true
  t.magFilter=T.LinearFilter
  t.minFilter=T.LinearMipmapLinearFilter
  t.anisotropy=anisotropy
  t.needsUpdate=true
  return t
}
