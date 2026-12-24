import {restoreBank} from './south-bank.js'
import {surveyNight} from './afterhours.js'
import {illustrate} from './murals.js'
import {bendWind,strength} from './breeze.js'
import {groveAtlas,soilTint,prepareLawns} from './soil.js'
import {blockers} from './sight.js'
import {splitSprays} from './crown.js'
import {woodSurvey,trackFan} from './woodland.js'
import {turfGrain} from './meadow.js'
import {avenue,sockets,leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {MeshBVH} from 'three-mesh-bvh'
import {characters} from './character.js'
import {compileCampus} from './static.js'
import {raincast} from './raincast.js'
import {planters} from './planters.js'
import {bark,canopy} from './canopy.js'
import {botany,thinFoliage} from './botany.js'
import {cycads} from './cycad.js'
import {facades,lanternSilk} from './facade.js'
import {lakeMaterial} from './water.js'
import {surfaces,settle,rainPools,paintedLine,fittings,wornFinish,masonryFinish,roadFinish} from './weathering.js'
import {uniform, uniformArray, positionLocal, positionWorld, sin, vec3, texture, materialColor, mix, time} from 'three/tsl'
import {QUALITY_PRESETS} from './quality.js'

export const wet = uniform(.05), wind = strength
export const feet = uniform(new T.Vector3(0, -99, 0))
export const nearbyFeet=Array.from({length:8},()=>new T.Vector3(0,-99,0))
const walkers=uniformArray(nearbyFeet)
export const foliage = /flora-card|foliage|leaf(?!let)|frond|hedge|leaves|rhapis|shrub|flower|bamboo-leaf|petal|lotus|lily|canopy-pine|ec-cycad|spt-sago|dp-gold-tips|^dx-(?:deep|green|lime)$/
export const grass = /grass(?!block)|woodland|roadside-green/
export const roads = /asphalt|concrete|paver|paving|pinkwalk|greytile|pinktile|redbrick|forecourt|mosaicpath|grate/
const glass = /glass|window/
const masonry = /wall|plaster|white-tile|beige-tile|brick-rev|tile-plinth|lib-white|stone-|white-smooth|white-verttile|aged-tile|facade|old-tile|curb/
export const waitFrame = () => new Promise(r=>{
  let done=false
  const finish=()=>{if(!done){done=true;r()}}
  if(typeof document!=='undefined'&&document.hidden){setTimeout(finish,0);return}
  requestAnimationFrame(()=>setTimeout(finish,0))
  setTimeout(finish,120)
})
export function random(seed) {
  return () => (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
}
const B91_ALPHABET="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~'"
const B91_TABLE=new Int16Array(128).fill(-1)
for(let i=0;i<B91_ALPHABET.length;i++)B91_TABLE[B91_ALPHABET.charCodeAt(i)]=i
const scriptPromises=new Map()
export function loadScript(src) {
  if(scriptPromises.has(src))return scriptPromises.get(src)
  const p=new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.src=src
    s.onload=resolve
    s.onerror=()=>{scriptPromises.delete(src);reject(Error('无法读取 '+src))}
    document.head.append(s)
  })
  scriptPromises.set(src,p)
  return p
}
async function loadScriptStream(src,onProgress){
  if(typeof fetch!=='function'||typeof location==='undefined'||location.protocol==='file:'){
    await loadScript(src)
    onProgress?.(1,1,true)
    return
  }
  try{
    const res=await fetch(src)
    if(!res.ok||!res.body)throw new Error('fallback')
    const total=Number(res.headers.get('content-length'))||0
    const reader=res.body.getReader()
    const chunks=[]
    let loaded=0
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      chunks.push(value)
      loaded+=value.byteLength
      onProgress?.(loaded,total,false)
    }
    const url=URL.createObjectURL(new Blob(chunks,{type:'text/javascript'}))
    try{await loadScript(url)}finally{URL.revokeObjectURL(url)}
    onProgress?.(loaded,total||loaded,true)
  }catch{
    await loadScript(src)
    onProgress?.(1,1,true)
  }
}
async function unpack(str,progress){
  // Same alphabet and 13/14 bit packing as tools/scene/data/campus-codec.mjs.
  const bytes=new Uint8Array(Math.ceil(str.length*.82)+4)
  let p=0,v=-1,b=0,n=0
  const stride=progress?600000:0
  for(let i=0;i<str.length;i++){
    if(stride&&!(i%stride)){
      const r=i/str.length
      progress(25+Math.floor(10*r),`正在解码校园数据 (${Math.round(r*100)}%)`,{stage:'decompress',pct:r*.6,stepPct:r,ceiling:36})
      await waitFrame()
    }
    const c=B91_TABLE[str.charCodeAt(i)]
    if(c<0)continue
    if(v<0)v=c
    else {
      v+=c*91
      b|=v<<n
      n+=(v&8191)>88?13:14
      do{bytes[p++]=b&255;b>>>=8;n-=8}while(n>7)
      v=-1
    }
  }
  if(v>=0)bytes[p++]=(b|v<<n)&255
  if(progress){
    progress(36,'正在解压三维校园模型…',{stage:'decompress',pct:.7,stepPct:.7,ceiling:39,busyHint:'解压中'})
    await waitFrame()
  }
  return new Response(new Blob([bytes.subarray(0,p)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function decodeCharacterPayload(text){
  if(text.startsWith('gz:'))return unpack(text.slice(3))
  const bin=Uint8Array.fromBase64?Uint8Array.fromBase64(text):Uint8Array.from(atob(text),v=>v.charCodeAt(0))
  return bin.buffer
}
const sharedLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const characterCache=new Map()
export function loadCharacter(profile){
  if(characterCache.has(profile.id))return characterCache.get(profile.id)
  const p=(async()=>{
    window.__rainModels=window.__rainModels||{}
    if(!window.__rainModels[profile.id])await loadScript('models/'+profile.id+'.glb.js')
    const text=window.__rainModels[profile.id]
    delete window.__rainModels[profile.id]
    const buf=await decodeCharacterPayload(text)
    const gltf=await sharedLoader.parseAsync(buf,'')
    return {...gltf,profile}
  })()
  characterCache.set(profile.id,p)
  return p
}
export async function load(progress,winter=false,onData,initialOutfit=0) {
  const profiles=characters
  const firstIdx=Math.max(0,Math.min(profiles.length-1,initialOutfit|0))
  progress(3,'正在读取校园档案…',{stage:'download',pct:.08,stepPct:.08,ceiling:7})
  window.__rainModels={}
  await loadScript('data/campus.js')
  const data=await window.__HEPU_CAMPUS_DATA_READY__
  onData?.(data)
  progress(7,'正在下载三维校园与角色模型…',{stage:'download',pct:.14,stepPct:.02,ceiling:25})
  // Lazy-load secondary characters after startup to cut initial transfer & parse time.
  const files=[
    {src:'models/campus.glb.gz.js',est:12274000},
    {src:'models/surfaces.js',est:1405000},
    {src:'models/'+profiles[firstIdx].id+'.glb.js',est:780000},
  ]
  const loadedBytes=files.map(()=>0),totalBytes=files.map(f=>f.est)
  let lastPaint=0
  const reportDownload=(force=false)=>{
    const now=performance.now()
    if(!force&&now-lastPaint<90)return
    lastPaint=now
    const sumL=loadedBytes.reduce((a,b)=>a+b,0)
    const sumT=Math.max(sumL,totalBytes.reduce((a,b)=>a+b,0))
    const r=Math.min(1,sumL/sumT)
    const mbL=(sumL/1048576).toFixed(1),mbT=(sumT/1048576).toFixed(1)
    const label=location.protocol==='file:'?'正在读取本地三维模型…':`正在下载三维校园 (${mbL} / ${mbT} MB)`
    progress(7+Math.floor(r*18),label,{stage:'download',pct:.14+r*.86,stepPct:r,ceiling:25})
  }
  await Promise.all(files.map((f,idx)=>loadScriptStream(f.src,(l,t,done)=>{
    if(done&&l<=1){loadedBytes[idx]=totalBytes[idx]}
    else{loadedBytes[idx]=l;if(t>0)totalBytes[idx]=t}
    reportDownload(done)
  })))
  reportDownload(true)
  const bytes=await unpack(window.__HEPU_GLB__campus,progress)
  window.__HEPU_GLB__campus=null
  progress(39,'正在解析校舍建筑与人物…',{stage:'decompress',pct:.82,stepPct:.82,ceiling:44,busyHint:'解析中'})
  await waitFrame()
  const [world,firstHero]=await Promise.all([
    sharedLoader.parseAsync(bytes,''),
    loadCharacter(profiles[firstIdx]),
  ])
  const hero=profiles.map((_,i)=>i===firstIdx?firstHero:null)
  progress(44,'三维校舍解析完成，准备构建场景…',{stage:'decompress',pct:1,stepPct:1,ceiling:46})
  await waitFrame()
  restoreBank(world.scene)
  return {world:world.scene,hero,data,loadCharacter}
}

// A 2 m grid (256x24x256 = 6 MiB, fits cleanly in GPU L2 cache) holding
// diffuse colour and coverage for secondary reflection fallback rays.
const size=256, height=24
function voxelize(grid,points,idx,name,color) {
  const canopy=foliage.test(name)
  const c=canopy?new T.Color(0x486032):glass.test(name)?new T.Color(0x48626b):color
  const pack=v=>Math.min(255,Math.round(190*Math.sqrt(v)))
  const value=(255<<24)|(pack(c.b)<<16)|(pack(c.g)<<8)|pack(c.r)
  for(let i=0;i<idx.length;i+=3){
    const a=3*idx[i],b=3*idx[i+1],d=3*idx[i+2]
    const y0=points[a+1],y1=points[b+1],y2=points[d+1]
    if(Math.max(y0,y1,y2)<.9)continue
    const x=(points[a]+300)*.5,y=y0*.5,z=(points[a+2]+248)*.5
    const u=(points[b]-points[a])*.5,v=(y1-y0)*.5,w=(points[b+2]-points[a+2])*.5
    const l=(points[d]-points[a])*.5,m=(y2-y0)*.5,n=(points[d+2]-points[a+2])*.5
    const count=Math.min(128,Math.ceil(1.5*Math.max(Math.abs(u),Math.abs(v),Math.abs(w),Math.abs(l),Math.abs(m),Math.abs(n))))
    for(let j=0;j<=count;j++)for(let k=0;k<=count-j;k++){
      const s=j/(count||1),t=k/(count||1)
      const Yf=y+v*s+m*t
      if(Yf<.45)continue
      const X=Math.floor(x+u*s+l*t),Y=Math.floor(Yf),Z=Math.floor(z+w*s+n*t)
      if(X>=0&&Z>=0&&X<size&&Z<size&&Y>=0&&Y<height)grid[X+size*(Y+height*Z)]=value
    }
  }
}
function noiseMap(anisotropy=8){
  const r=random(91),N=512,pixels=new Uint8Array(N*N*4)
  const layers=[4,11,33,90,232,512].map(n=>[n,Float32Array.from({length:n*n},r)])
  for(let i=0;i<N*N;i++){
    let h=0
    for(let j=0;j<layers.length;j++){
      const [n,grid]=layers[j],x=i%N*n/N,y=Math.floor(i/N)*n/N,X=Math.floor(x),Y=Math.floor(y)
      const a=x-X,b=y-Y,xx=(X+1)%n,yy=(Y+1)%n
      h+=((grid[X+Y*n]*(1-a)+grid[xx+Y*n]*a)*(1-b)+(grid[X+yy*n]*(1-a)+grid[xx+yy*n]*a)*b)*[.34,.27,.17,.12,.06,.04][j]
    }
    pixels[i*4]=255*h
    pixels[i*4+1]=255*r()
    pixels[i*4+2]=255*r()
    pixels[i*4+3]=255
  }
  const tex=new T.DataTexture(pixels,N,N)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=anisotropy
  tex.generateMipmaps=tex.needsUpdate=true
  return tex
}
function applyAnisotropy(m,anisotropy){
  if(m.map)m.map.anisotropy=anisotropy
  if(m.normalMap)m.normalMap.anisotropy=anisotropy
  if(m.roughnessMap)m.roughnessMap.anisotropy=anisotropy
  if(m.metalnessMap)m.metalnessMap.anisotropy=anisotropy
}
function finishMaterial(m,noise,barkPhoto,maps,grove,anisotropy=8,walkerCount=8,quality=null,winter=false,barkCache=null){
  if(m.userData.soil)return m
  const n=m.name
  applyAnisotropy(m,anisotropy)
  const isLow=quality?.id==='low'&&!winter
  const isMed=quality?.id==='medium'&&!winter
  if(barkPhoto&&/^(?:palm-(?:ave|royal)-bark|lake-palm-trunk|wc-bark|tree-.*bark.*|willow-bark|cycad-trunk-dark|lake-bark|garden-bark|bark)$/.test(n)){
    if(isLow)return m
    barkPhoto.anisotropy=anisotropy
    const isPalm=/palm/.test(n)
    const key=isPalm?'palm':'tree'
    if(barkCache?.[key])return barkCache[key]
    const bm=bark(m,barkPhoto,noise,wet,isPalm)
    if(barkCache)barkCache[key]=bm
    return bm
  }
  if(n==='eg-lantern-red')return lanternSilk()
  const road=roads.test(n)||paintedLine.test(n)
  const isGrass=grass.test(n),isFoliage=foliage.test(n),isMasonry=masonry.test(n),isFit=fittings.test(n)
  // On low (daily), keep all static architecture, roads, grass and fittings as native
  // MeshStandardMaterial — shares 2-4 cached WebGL2 PBR shaders (like hpsf-campus) instead of
  // compiling hundreds of custom TSL node graphs.
  if(isLow&&!isFoliage){
    if(glass.test(n)){m.roughness=.16;m.metalness=.28;m.color.multiplyScalar(.65)}
    if(/lamp-(globe|glass|glow|head)/.test(n))m.emissive.setHex(0xffaf58).multiplyScalar(3.4)
    return m
  }
  // On medium (daily), keep textured walls/fittings/grass as native MeshStandardMaterial
  // so GLB WebP textures stay crisp and shader compile stays fast; keep TSL on foliage & roads.
  if(isMed&&!isFoliage&&!road&&m.map){
    if(glass.test(n)){m.roughness=.16;m.metalness=.28;m.color.multiplyScalar(.65)}
    if(/lamp-(globe|glass|glow|head)/.test(n))m.emissive.setHex(0xffaf58).multiplyScalar(3.4)
    return m
  }
  if(isFit)return wornFinish(m,maps,noise,wet,quality)
  if(road||isGrass||isFoliage||isMasonry){
    const mat=new T.MeshStandardNodeMaterial()
    // Copy PBR properties without replacing NodeMaterial's shader graph.
    T.MeshStandardMaterial.prototype.copy.call(mat,m)
    if(m.userData?.vertexTint)mat.userData.vertexTint=true
    if(road||isGrass){
      const uv=positionWorld.xz
      const patch=texture(noise,uv.mul(.078)).r
      const grit=texture(noise,uv.mul(.57))
      if(road)roadFinish(mat,n,maps,noise,wet,quality)
      else mat.colorNode=materialColor.mul(patch.mul(.65).add(.59)).mul(grit.r.mul(.52).add(.71)).mul(vec3(.59,.66,.45)).mul(turfGrain(noise))
      if(!road&&!/track|block|corridor-grass|ave-grass/.test(n))soilTint(mat,grove.map,noise,wet)
      // Shade the ground directly. A transparent shadow quad would overwrite
      // the normal and roughness attachments underneath the character.
      if(walkerCount>0||!isLow){
        const distanceToFoot=foot=>positionWorld.sub(foot).mul(vec3(1,1.6,1)).length()
        let nearest=distanceToFoot(feet)
        for(let i=0;i<walkerCount;i++)nearest=nearest.min(distanceToFoot(walkers.element(i)))
        const contact=nearest.smoothstep(.06,.63)
        mat.colorNode=mat.colorNode.mul(mix(.35,1,contact))
      }
    } else if(isMasonry){
      masonryFinish(mat,n,maps,noise,wet,quality)
    } else {
      const p=positionLocal
      mat.positionNode=p.add(bendWind('leaf',.62))
      mat.colorNode=materialColor.mul(vec3(.73,.83,.62))
      mat.shadowSide=T.DoubleSide
      thinFoliage(mat,n,noise)
      leafLight(mat)
    }
    return mat
  }
  if(glass.test(n)){
    m.roughness=.16
    m.metalness=.28
    m.color.multiplyScalar(.65)
  }
  if(/lamp-(globe|glass|glow|head)/.test(n))m.emissive.setHex(0xffaf58).multiplyScalar(3.4)
  return m
}
const keepNamedMat=/(?:glass|window|win(?:[-_\d]|$)|pane|front-reflection|lamp|glow|globe|beacon|drape|curtain|eg-lantern|spt-china-flag|tb-beige-tile|spt-drain-grate|spt-gym-plinth|spt-flag-granite|spt-track-|lake-water|^cen-)/i
const keepNamedMatDaily=/(?:front-reflection|lamp-(?:globe|glass|glow|head)|eg-lantern|spt-china-flag|lake-water)/i
const flatNoShadow=/lake-water|campus-edge|edge-foliage|transition-terrain|^(?:ground-|soil|paving|concrete|east-red-brick|avenue-yellow|line$|court-|sport-|garden-grass|lake-bed|lake-sidewalk|lake-concrete|spt-track|spt-concrete|cen-corr-floor|edge-transition)|-(?:yline|wline|road-paint|line-white|road-yellow|road-white|white-line|grass|paver|paving|asphalt|concrete|greytile|pinktile|redbrick|forecourt|mosaicpath)$/
const bgFillerMat=/^(?:campus-edge-(?:roof|tile|leaf-card|bark-bg|facade-|shutters|walk|road|apron)|edge-foliage-)/
function winterSurfaceKind(name){
  if(name==='lake-water')return 'lake'
  if(/hedge|shrub|bush|croton/.test(name))return 'bush'
  if(foliage.test(name)||/palm.*green|leaflet|needles/.test(name))return 'leaf'
  if(grass.test(name)||/soil|turf|field|track(?!-rail)|sport-|terrain|court-(?:green|red)/.test(name))return 'field'
  if(/curb|parapet|roof|coping|rail/.test(name))return 'ledge'
  if(roads.test(name)||paintedLine.test(name)||/step|walkway|bridge-deck|plaza|pavement|road-|path-|ground-.*line/.test(name))return 'path'
  return 'ledge'
}
function collapseArch(m,quality,winter){
  const n=m.name||''
  if(!m.isNodeMaterial)return 'std'
  const lite=quality?.shaderTier==='lite'
  if(fittings.test(n)&&n!=='teak'&&n!=='bench')return 'fit'
  if(masonry.test(n)&&n!=='eg-white-tile'&&!roads.test(n)&&!paintedLine.test(n)&&!grass.test(n)){
    if(/curb/.test(n))return lite?'mas-curb':null
    if(lite)return 'mas'
    if(/old|plaster|aged|booth/.test(n))return 'mas-old'
    if(/tile|brick|stone/.test(n))return 'mas-tile'
    return 'mas'
  }
  if(lite&&!winter&&(roads.test(n)||paintedLine.test(n))&&n!=='ground-corridor-concrete'){
    if(/redbrick|pinkwalk|pinktile/.test(n))return 'rd-brick'
    if(/concrete|forecourt/.test(n))return 'rd-conc'
    return 'rd-other'
  }
  return null
}
function collapseSolidMaterials(meshes,winter,noise,barkPhoto,maps,grove,anisotropy,walkerCount,quality,barkCache){
  const buckets=new Map(),geomUsers=new Map()
  const keepRe=winter?keepNamedMat:keepNamedMatDaily
  for(const {o} of meshes){
    if(!o.visible||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences)continue
    geomUsers.set(o.geometry,(geomUsers.get(o.geometry)||0)+1)
    const m=o.material
    if(!m||!m.isMeshStandardMaterial||m.transparent||m.alphaMap||m.emissiveMap||m.vertexColors||m.userData?.soil)continue
    if(m.emissive&&(m.emissive.r+m.emissive.g+m.emissive.b)>1e-4)continue
    if(keepRe.test(m.name||''))continue
    const g=o.geometry
    if(Object.keys(g.attributes).some(k=>!['position','normal','uv'].includes(k)))continue
    if(!g.attributes.normal)g.computeVertexNormals()
    const hasTex=!!(m.map||m.normalMap||m.roughnessMap||m.metalnessMap)
    const kind=winter?winterSurfaceKind(m.name||''):'all'
    let key=null
    if(!hasTex&&!m.alphaTest){
      const arch=collapseArch(m,quality,winter)
      if(!arch)continue
      key=['solid',arch,m.side,Math.round(m.roughness*2),Math.round(m.metalness*2),kind].join('|')
    }else if(hasTex){
      const texArch=!m.isNodeMaterial?'tex-std':(!winter&&foliage.test(m.name||'')&&m.alphaTest>0?'tex-foliage':null)
      if(!texArch)continue
      key=[
        texArch,
        m.map?.source?.id||0,
        m.normalMap?.source?.id||0,
        m.roughnessMap?.source?.id||0,
        m.metalnessMap?.source?.id||0,
        m.side,Math.round((m.alphaTest||0)*10),
        Math.round(m.roughness*2),Math.round(m.metalness*2),kind,
      ].join('|')
    }
    if(!key)continue
    let list=buckets.get(key)
    if(!list){list=[];buckets.set(key,list)}
    list.push(o)
  }
  for(const [key,list] of buckets){
    const uniqueMats=new Set(list.map(o=>o.material))
    if(uniqueMats.size<2)continue
    const parts=key.split('|'),mode=parts[0],arch=parts[1]
    const first=list[0].material
    let shared
    if(mode==='tex-std'){
      shared=new T.MeshStandardMaterial({
        name:first.name,color:0xffffff,vertexColors:true,
        map:first.map||null,normalMap:first.normalMap||null,
        roughnessMap:first.roughnessMap||null,metalnessMap:first.metalnessMap||null,
        alphaTest:first.alphaTest||0,roughness:first.roughness,metalness:first.metalness,side:first.side,
      })
      if(first.normalScale)shared.normalScale.copy(first.normalScale)
    }else if(mode==='tex-foliage'){
      const base=new T.MeshStandardMaterial({
        name:first.name,color:0xffffff,vertexColors:true,
        map:first.map||null,normalMap:first.normalMap||null,
        alphaTest:first.alphaTest||0,roughness:first.roughness,metalness:first.metalness,side:first.side,
      })
      if(first.normalScale)base.normalScale.copy(first.normalScale)
      shared=finishMaterial(base,noise,barkPhoto,maps,grove,anisotropy,walkerCount,quality,winter,barkCache)
    }else if(arch==='std'){
      shared=new T.MeshStandardMaterial({
        name:first.name,color:0xffffff,vertexColors:true,
        roughness:first.roughness,metalness:first.metalness,side:first.side,
      })
    }else{
      const base=new T.MeshStandardMaterial({
        name:first.name,color:0xffffff,
        roughness:first.roughness,metalness:first.metalness,side:first.side,
      })
      base.userData.vertexTint=true
      shared=finishMaterial(base,noise,barkPhoto,maps,grove,anisotropy,walkerCount,quality,winter,barkCache)
    }
    for(const o of list){
      const c=o.material.color
      if((geomUsers.get(o.geometry)||0)>1)o.geometry=o.geometry.clone()
      const n=o.geometry.attributes.position.count
      const arr=new Float32Array(n*3)
      for(let i=0;i<n;i++){arr[i*3]=c.r;arr[i*3+1]=c.g;arr[i*3+2]=c.b}
      o.geometry.setAttribute('color',new T.BufferAttribute(arr,3))
      o.material=shared
    }
  }
}
export async function prepare(world,progress,winter,quality=QUALITY_PRESETS.ultra){
  world.updateMatrixWorld(true)
  let flagMap
  const anisotropy=quality.anisotropy??8
  const meshes=[],materials=new Map(),noise=noiseMap(anisotropy)
  const grove=groveAtlas(quality.id==='low'&&!winter?64:quality.id==='medium'&&!winter?512:2048)
  const lawns=(!winter&&quality.skipMeadow&&(quality.understoryDensity??1)<=0)?[]:prepareLawns(world,noise,wet,winter,quality)
  const maps=await surfaces(random(384),quality)
  const barkCache={}
  const garden=planters(world,noise,wet,wind,time,random(491),quality)
  const sight=blockers(),survey=quality.skipWoodReplace?{sample(){},finish(){return {mature:[],rows:[],shrubs:[]}}}:woodSurvey()
  const sites=[],oldCrowns=new Map(),groundLeaves=[]
  const plants=botany(world,noise,wet,wind,random,quality)
  const palms=cycads(world,wind,wet,random(775),quality)
  const lake=lakeMaterial(world,noise,wind,quality)
  const doVoxelize=quality.voxelize!==false
  const voxels=doVoxelize?new Uint32Array(size*size*height):null
  const walkerCount=quality.id==='low'?0:quality.id==='ultra'?8:4
  // Deduplicate GLB materials that share identical names and PBR properties.
  const dedupMats=new Map()
  let count=0,indexCount=0,settled=false
  world.traverse(o=>{
    if(!o.isMesh)return
    const m0=o.material
    if(m0&&!m0.isNodeMaterial&&m0.name){
      const mk=[m0.name,m0.color?.getHex?.()??0,Math.round((m0.roughness??1)*100),Math.round((m0.metalness??0)*100),
        m0.transparent?1:0,Math.round((m0.opacity??1)*100),m0.side,m0.alphaTest||0,
        m0.map?.id||0,m0.normalMap?.id||0,m0.roughnessMap?.id||0,m0.metalnessMap?.id||0,
        m0.emissive?.getHex?.()??0].join('|')
      const cached=dedupMats.get(mk)
      if(cached)o.material=cached
      else dedupMats.set(mk,m0)
    }
    // Normalize the avenue topiary before collision, canopy and snow
    // sampling so its core receives the same leaf sprays as other hedges.
    if(o.material.name==='ave-topiary-core')o.material.name='hedge-ave-topiary'
    illustrate(o,quality)
    if(settle(o))settled=true
    const g=o.geometry,n=o.material.name
    if(n==='spt-china-flag'&&o.material.map){flagMap=o.material.map;o.visible=false;return}
    if(quality.skipBackgroundCity&&bgFillerMat.test(n)){o.visible=false;return}
    const solid=!foliage.test(n)&&!o.material.alphaTest&&!/campus-edge|transition-terrain|ground-leaf|edge-bg/.test(n)
    if(solid){count+=g.attributes.position.count;indexCount+=g.index?.count??g.attributes.position.count}
    meshes.push({o,solid})
  })
  const source=name=>meshes.find(({o})=>o.material.name===name&&o.material.map)?.o.material
  const leaves=canopy(world,source('flora-card-broadleaf-m'),wind,wet,random(1729),{
    batch:true,density:quality.floraDetail??1,castTreeShadow:quality.id!=='low',
    skipHedges:!!quality.skipHedgeSprays,
    skipWestCrowns:!!quality.coarseFlora,
    skipAll:!!quality.coarseFlora,
  })
  const barkPhoto=source('palm-ave-bark')?.map||source('palm-royal-bark')?.map
  const pos=new Float32Array(count*3),indices=new Uint32Array(indexCount),surface=new Uint16Array(indexCount/3)
  const names=[],pt=new T.Vector3()
  let at=0,ix=0
  for(let j=0;j<meshes.length;j++){
    if(j%180===0){const r=j/meshes.length;progress(45+Math.floor(r*13),`正在构建建筑与植被 (${j} / ${meshes.length})`,{stage:'build',pct:r*.42,stepPct:r,ceiling:59});await waitFrame()}
    const {o,solid}=meshes[j],m=o.material,n=m.name
    if(!solid&&!quality.coarseFlora&&quality.id!=='low'&&(quality.floraDetail??1)>.45&&/^flora-card-broadleaf-/.test(n)&&!trackFan(o))splitSprays(o,random(1487+j))
    const g=o.geometry,p=g.attributes.position
    const pts=solid?pos.subarray(at*3,(at+p.count)*3):new Float32Array(3*p.count)
    for(let i=0;i<p.count;i++)pt.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).toArray(pts,i*3)
    meshes[j].box=new T.Box3().setFromArray(pts)
    const idx=g.index?.array??Uint32Array.from({length:p.count},(_,i)=>i)
    if(/^(ground|final)-leaf$/.test(n)){
      o.visible=false
      for(let i=0;i<idx.length;i+=3){
        const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
        groundLeaves.push([(pts[a]+pts[b]+pts[c])/3,(pts[a+2]+pts[b+2]+pts[c+2])/3])
      }
    }
    if(winter)surveyNight(winter.plan,o,pts,idx)
    const hideFrond=(!quality.coarseFlora&&/^palm-frond-(light|mid|dark)$/.test(n))||winter&&/^spt-pine-leaf-[ab]$/.test(n)
    if(voxels&&o.visible&&!hideFrond)voxelize(voxels,pts,idx,n,m.color)
    const row=avenue.exec(o.name)
    if(row){
      if(!oldCrowns.has(row[1]))oldCrowns.set(row[1],{tips:[],leaves:[]})
      const group=oldCrowns.get(row[1])
      if(row[2]==='shafts')group.tips.push(...sockets(pts))
      else group.leaves.push(o)
    }
    if(winter&&o.visible)winter.sample(pts,idx,n,solid)
    sight.sample(o,pts,idx,solid)
    survey.sample(o,pts,idx)
    if(solid){
      surface.fill(names.length,ix/3,(ix+idx.length)/3)
      names.push(n)
      for(let i=0;i<idx.length;i++)indices[ix++]=idx[i]+at
      at+=p.count
    }
    if(hideFrond)o.visible=false
    if(!trackFan(o))plants.sample(o,pts,idx)
    palms.sample(o,pts)
    leaves(o,pts,idx)
    if(!materials.has(m))materials.set(m,n==='lake-water'?lake:finishMaterial(m,noise,barkPhoto,maps,grove,anisotropy,walkerCount,quality,!!winter,barkCache))
    o.material=materials.get(m)
    garden.sample(o,pts,idx)
    o.receiveShadow=true
    o.castShadow=!flatNoShadow.test(n)
  }
  for(const {tips,leaves} of oldCrowns.values())if(tips.length&&leaves.length){
    if(quality.coarseFlora){
      const leafTris=leaves.reduce((s,o)=>s+Math.floor((o.geometry.index?.count??o.geometry.attributes.position.count)/3),0)
      if(leafTris<=16){
        sites.push(...tips)
        for(const o of leaves)o.visible=false
      }
    }else{
      sites.push(...tips)
      for(const o of leaves)o.visible=false
    }
  }
  progress(59,'正在铺设草地与灌木花坛…',{stage:'build',pct:.48,stepPct:.25,ceiling:62})
  await waitFrame()
  const wood=survey.finish()
  grove.fill(wood,sites)
  garden.finish()
  if(settled&&quality.shaderTier!=='lite')rainPools(world,wet,maps)
  plants.finish()
  palms.finish()
  progress(63,'正在生成树冠叶丛与建筑立面…',{stage:'build',pct:.58,stepPct:.55,ceiling:66})
  await waitFrame()
  leaves.finish()
  facades(world,noise,wet,random(2031),quality)
  progress(66,'正在合批校舍网格与材质…',{stage:'build',pct:.66,stepPct:.75,ceiling:69})
  await waitFrame()
  collapseSolidMaterials(meshes,!!winter,noise,barkPhoto,maps,grove,anisotropy,walkerCount,quality,barkCache)
  compileCampus(world,meshes,quality)
  if(winter){
    progress(69,'正在计算屋檐遮挡与路缘积雪…',{stage:'build',pct:.74,stepPct:.82,ceiling:71})
    await waitFrame()
    winter.dress(world,noise,quality)
  }
  const grid=voxels
    ?new T.Data3DTexture(new Uint8Array(voxels.buffer),size,height,size)
    :new T.Data3DTexture(new Uint8Array(4),1,1,1)
  grid.needsUpdate=true
  progress(70,'正在建立地形与建筑碰撞索引…',{stage:'build',pct:.78,stepPct:.9,ceiling:72})
  await waitFrame()
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(pos,3))
  geom.setIndex(new T.BufferAttribute(indices,1))
  const tree=new MeshBVH(geom,{indirect:true})
  const ray=new T.Ray(),down=new T.Vector3(0,-1,0)
  function cast(origin,dir,range){
    ray.set(origin,dir)
    const h=tree.raycastFirst(ray,T.DoubleSide,.001,range)
    if(h)h.surface=names[surface[h.faceIndex]]
    return h
  }
  function floor(x,z,top=2,depth=6){
    pt.set(x,top,z)
    return cast(pt,down,depth)
  }
  return {flagMap,floor,cast,grid,noise,sight,lawns,grove,barkPhoto,wood,sites,groundLeaves,raincast:raincast(tree,surface,names)}
}
