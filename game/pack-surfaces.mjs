// Optional offline rebuild. Install sharp first (npm install --no-save sharp --prefix game).
// Pass a folder containing the Poly Haven JPG maps listed in the licence file.
import {createRequire} from 'node:module'
const sharp=createRequire(import.meta.url)('sharp')
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
const folder=process.argv[2]
const byte=x=>Math.min(255,Math.max(0,Math.round(x)))
const floor='concrete_floor_damaged_01',paint='peeling_painted_wall'
async function map(id,kind,n){
  const path=join(folder,id+'_'+kind+'_'+(id===floor?'4k':'2k')+'.jpg')
  return sharp(path).resize(n).toColourspace('srgb').raw().toBuffer()
}
async function encode(data,width,channels){
  const file=await sharp(data,{raw:{width,height:width,channels}})
    .jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer()
  return 'data:image/jpeg;base64,'+file.toString('base64')
}
const diffuse=await map(floor,'diff',4096)
const grain=Buffer.alloc(4096**2)
for(let i=0;i<grain.length;i++)grain[i]=byte(127+(diffuse[3*i+1]-67.5)*3.3)
const maps={grain:await encode(grain,4096,1)}
for(const id of [floor,paint]){
  const normal=await map(id,'nor_gl',2048),height=await map(id,'disp',2048)
  const rgb=await map(id,id===floor?'rough':'diff',2048)
  const out=Buffer.alloc(2048**2*3)
  for(let i=0;i<out.length;i+=3){
    out[i]=byte(128+(normal[i]-128)*2)
    out[i+1]=byte(128+(normal[i+1]-128)*2)
    // B is the exposed substrate mask on paint, and pits or scuffs on cement.
    out[i+2]=id===paint?byte((40-rgb[i]+rgb[i+1])*5+(133-height[i])*5):
      byte(92+(142-height[i])*24+(240-rgb[i])*.77)
  }
  maps[id===paint?'paint':'aggregate']=await encode(out,2048,3)
}
await writeFile(new URL('../models/surfaces.js',import.meta.url),'window.__rainSurfaces='+JSON.stringify(maps)+';\n')
