import * as breezeMod from './breeze.js'
import * as solsticeMod from './solstice.js'
import * as worldMod from './world.js'
import * as lifeMod from './life.js'
import * as lightMod from './light.js'
import * as soilMod from './soil.js'
import * as meadowMod from './meadow.js'
import * as weatheringMod from './weathering.js'
import * as waterMod from './water.js'
import * as branchSnowMod from './branch-snow.js'
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js'
import * as TSL from 'three/tsl'
import * as T from 'three/webgpu'
import {enableVisibility} from './sight.js'
import {plantWood} from './woodland.js'
import {createLoader,controls} from './interface.js'
import {player} from './player.js'
import {crowd} from './crowd.js'
import {isMobileDevice,resolveQuality,saveQuality} from './quality.js'

const {airTime,gustAt}=breezeMod
const {branchSnow}=branchSnowMod
const {furniture,landscape,rainfall,sound}=lifeMod
const {load,loadScript,prepare,waitFrame,wet,wind}=worldMod
const {lighting}=lightMod
const treeSite=[3.5,.165,-84]

// Expose shared singletons so the lazy winter bundle shares Three.js and live uniforms without duplication.
window.__HEPU_SHARED__={
  'three/webgpu':T,
  'three/tsl':TSL,
  'three/addons/utils/BufferGeometryUtils.js':BufferGeometryUtils,
  './breeze.js':breezeMod,
  './solstice.js':solsticeMod,
  './world.js':worldMod,
  './life.js':lifeMod,
  './light.js':lightMod,
  './soil.js':soilMod,
  './meadow.js':meadowMod,
  './weathering.js':weatheringMod,
  './water.js':waterMod,
  './branch-snow.js':branchSnowMod,
}

const params=new URLSearchParams(location.search)
const isWinter=params.has('winter')||params.get('season')==='winter'
const loader=createLoader(isWinter)

function readHandoff(){
  try{
    const raw=sessionStorage.getItem('hepu-season-handoff')
    if(!raw)return null
    sessionStorage.removeItem('hepu-season-handoff')
    return JSON.parse(raw)
  }catch{return null}
}

async function run(){
  const handoff=readHandoff()
  const canvas=document.getElementById('view')
  const preQ=params.get('quality')||params.get('q')||(()=>{try{return JSON.parse(localStorage.getItem('hepu-showcase-prefs')||'{}').quality}catch{return null}})()
  const mobile=isMobileDevice()
  // Direct WebGL 2 + hardware MSAA runs 2x faster and compiles 5-10x faster on desktop & mobile;
  // reserve WebGPU for explicit Ultra / ?webgpu where multi-pass TRAA + MRT post-processing is active.
  const wantWebGPU=params.has('webgpu')||(!params.has('webgl')&&preQ==='ultra')
  const renderer=new T.WebGPURenderer({canvas,forceWebGL:!wantWebGPU,antialias:!wantWebGPU})
  await renderer.init()
  const {preset:quality,source:qualitySource}=resolveQuality(renderer)

  let winterPack=null
  if(isWinter){
    document.title='合师漫游 · 冬日初雪'
    const wVer=typeof __HEPU_WINTER_VER__!=='undefined'&&__HEPU_WINTER_VER__?`?v=${__HEPU_WINTER_VER__}`:''
    await loadScript('./assets/winter-bundle.js'+wVer)
    winterPack=window.__HEPU_WINTER__
  }
  const winter=winterPack?winterPack.winterScene(quality):null
  const deviceLabel=(renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2')+' / Three.js r'+T.REVISION
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.12,quality.cameraFar??1100)
  camera.layers.enable(5)
  const resize=()=>{
    const cap=mobile?(quality.mobileDprMax??quality.dprMax??1.5):(quality.dprMax??2)
    const native=Math.min(devicePixelRatio,cap)
    const scale=winter?Math.max(native,Math.min(quality.winterDprMin??1.75,cap)):native
    renderer.setPixelRatio(Math.min(scale,8192/Math.max(innerWidth,innerHeight)))
    renderer.setSize(innerWidth,innerHeight)
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize',resize)

  const initialOutfit=Number.isInteger(handoff?.outfitIndex)?handoff.outfitIndex:0
  const {world,hero,data,loadCharacter}=await load(loader.progress,!!winter,d=>loader.setBlueprint(d),initialOutfit)
  if(winter)winter.buildSite(data)
  furniture(world)
  scene.add(world)
  const space=await prepare(world,loader.progress,winter,quality)
  loader.progress(72,'正在初始化天空与水景环境…',{stage:'build',pct:.84,stepPct:.84,ceiling:74})
  await waitFrame()
  const sky=lighting(scene,camera,renderer,space.grid,winter,quality)

  const audio=sound()
  const nature=landscape(scene,space,data,winter,camera,quality),rain=winter?null:rainfall(scene,space,quality)
  loader.progress(74,'正在种植校园行道树林…',{stage:'build',pct:.9,stepPct:.9,ceiling:76})
  await waitFrame()
  plantWood(scene,space,winter,wet,wind,quality)
  winter?.install(scene,space,camera,quality)
  const photos=winterPack?await Promise.all([winterPack.front,winterPack.desk].map(uri=>new T.TextureLoader().loadAsync(uri))):null
  const stories=winterPack?winterPack.campusStories(scene,space,winter,photos):null
  if(winterPack)winterPack.classrooms(scene,space,winter,winter.plan,quality)
  const shoots=enableVisibility(scene,camera,renderer,space.sight,!winter,quality)
  const rainPalms=winter?null:branchSnow(scene,{snow:TSL.uniform(0)},()=>{},space.sites,true,quality)

  loader.progress(76,winter?'正在点亮冬日校园灯光…':'正在布置步道与校园人物…',{stage:'build',pct:.96,stepPct:.96,ceiling:77})
  await waitFrame()
  const people=winter?null:crowd(scene,hero,space,data,quality)
  const actor=player(scene,camera,hero,space,audio,loadCharacter)

  // Restore position/state across season or quality switch, otherwise start in third-person sunny walk!
  if(handoff){
    if(Number.isInteger(handoff.outfitIndex))actor.selectOutfit(handoff.outfitIndex)
    if(handoff.fly){
      if(!actor.fly)actor.mode()
      camera.position.set(handoff.x,handoff.y,handoff.z)
      actor.setView(handoff.yaw??0,handoff.pitch??-.12)
    }else{
      const ok=actor.spawn(handoff.x,handoff.z,handoff.x-Math.sin(handoff.yaw??0),handoff.z-Math.cos(handoff.yaw??0),8)
      if(ok)actor.setView(handoff.yaw??0,handoff.pitch??-.085)
    }
    if(winter){
      if(Number.isInteger(handoff.winterPhase))winter.seek(handoff.winterPhase,false)
      if(Number.isInteger(handoff.winterFlakes))winter.setFlakes(handoff.winterFlakes)
    }else if(Number.isInteger(handoff.weather)){
      sky.change(handoff.weather)
    }
  }else if(winter){
    actor.spawn(-32.3,-61.6,treeSite[0],treeSite[2])
    winter.seek(1,false)
  }else{
    actor.spawn(135,-77.45,94,-65)
    sky.change(1)
  }

  function onQualityChange(nextId){
    if(nextId===quality.id)return
    saveQuality(nextId)
    try{
      const p=actor.pos
      sessionStorage.setItem('hepu-season-handoff',JSON.stringify({
        x:p.x,y:p.y,z:p.z,yaw:actor.yaw,pitch:actor.pitch,fly:actor.fly,outfitIndex:actor.outfitIndex,
        weather:winter?undefined:sky.current,
        winterPhase:winter?winter.phaseIndex:undefined,
        winterFlakes:winter?winter.flakeIndex:undefined,
      }))
    }catch{}
    const url=new URL(location.href)
    url.searchParams.delete('quality')
    url.searchParams.delete('q')
    location.href=url.toString()
  }

  const ui=controls({actor,sky,audio,camera,data,winter,canvas,deviceLabel,quality,qualitySource,onQualityChange})
  ui.update(0,60)
  loader.progress(78,'正在扫描场景光影着色器…',{stage:'compile',pct:.02,stepPct:.02,ceiling:80})
  await waitFrame()
  let lastCompilePaint=0
  await sky.compile(({loaded,total})=>{
    const now=performance.now()
    const done=total>0&&loaded>=total
    if(!done&&now-lastCompilePaint<50)return
    lastCompilePaint=now
    const r=total>0?Math.min(1,loaded/total):1
    const overall=78+Math.round(r*16)
    const msg=total>0?`正在编译光影着色器 (${loaded} / ${total} · ${Math.round(r*100)}%)`:'正在编译光影着色器…'
    loader.progress(overall,msg,{stage:'compile',pct:.05+r*.80,stepPct:r,ceiling:Math.min(95,overall+2),busyHint:'驱动编译中'})
  })
  loader.progress(95,'正在渲染首帧阴影与后期光影…',{stage:'compile',pct:.90,stepPct:.92,ceiling:99,busyHint:'首帧渲染中'})
  await waitFrame()
  sky.render(0)
  loader.progress(100,'合浦师范 · 加载完成',{stage:'compile',pct:1,stepPct:1})
  await waitFrame()
  loader.finish()

  // Quietly prefetch secondary character rigs after scene is already interactive (skip on mobile to save RAM).
  if(!mobile)setTimeout(()=>{
    for(let i=0;i<actor.outfits.length;i++){
      if(i!==initialOutfit)actor.prefetchOutfit?.(i)?.catch(()=>{})
    }
  },1200)

  let fpsAvg=60
  const perfRing=new Float32Array(120)
  let perfIdx=0,perfCount=0
  const perfStats={
    quality:quality.id,backend:renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2',
    fps:60,low1:60,frameMs:16.7,calls:0,passes:0,triangles:0,
    uiMs:0,crowdMs:0,rainMs:0,natureMs:0,renderMs:0,
    dpr:renderer.getPixelRatio(),width:innerWidth,height:innerHeight,
  }
  function snapshotPerf(){
    const n=perfCount
    if(n>0){
      const arr=Array.from(perfRing.subarray(0,n)).sort((a,b)=>a-b)
      const mean=arr.reduce((s,v)=>s+v,0)/n
      const p99=arr[Math.min(n-1,Math.floor(n*.99))]
      perfStats.frameMs=mean
      perfStats.fps=Math.round(1000/Math.max(1,mean))
      perfStats.low1=Math.round(1000/Math.max(1,p99))
    }
    const ri=renderer.info?.render
    if(ri){
      perfStats.calls=ri.drawCalls??ri.calls??0
      perfStats.passes=ri.frameCalls??0
      perfStats.triangles=ri.triangles||0
    }
    perfStats.dpr=renderer.getPixelRatio()
    perfStats.width=innerWidth
    perfStats.height=innerHeight
    return {...perfStats}
  }
  window.__CAMPUS__={
    ready:true,
    getState:()=>({...ui.getState(),quality:quality.id,qualityLabel:quality.label,fps:Math.round(fpsAvg)}),
    getPerf:snapshotPerf,
    selectSpot:ui.selectSpot,
    inspect:params.has('perf')?()=>{
      let visMeshes=0,instMeshes=0,skinMeshes=0,nodeMats=new Set(),stdMats=new Set(),totalSceneTris=0
      const top=[]
      const byType={}
      scene.traverseVisible(o=>{
        if(!o.isMesh||!o.geometry)return
        visMeshes++
        if(o.isInstancedMesh)instMeshes++
        if(o.isSkinnedMesh)skinMeshes++
        const g=o.geometry
        const baseTris=Math.floor((g.index?g.index.count:(g.attributes.position?.count||0))/3)
        const cnt=o.isInstancedMesh?o.count:1
        const tris=baseTris*cnt
        totalSceneTris+=tris
        const m=o.material
        if(m){if(m.isNodeMaterial)nodeMats.add(m.id);else stdMats.add(m.id)}
        const tag=o.isInstancedMesh?'inst':o.isSkinnedMesh?'skin':m?.isNodeMaterial?'node':'std'
        byType[tag]=(byType[tag]||0)+1
        top.push({name:o.name||'(anon)',mat:m?.name||'',tag,cnt,tris,cast:!!o.castShadow,hasMap:!!m?.map})
      })
      top.sort((a,b)=>b.tris-a.tris)
      return {visMeshes,instMeshes,skinMeshes,uniqueNodeMats:nodeMats.size,uniqueStdMats:stdMats.size,totalSceneTris,byType,top:top.slice(0,25)}
    }:undefined,
  }
  if(winter)window.__winterQA={
    airTime,gustAt,ready:true,shoots,scene,camera,renderer,actor,winter,sky,quality,
    frame(eye,target){if(!actor.fly)actor.mode();actor.keys.clear();actor.frame(eye,target)},
    phase(i){winter.seek(i);ui.syncWeatherUi()},
    flakes(n){winter.setFlakes(n);ui.syncWeatherUi()},
  }

  let last=performance.now(),perfAccum=0
  const trackPerf=params.has('perf')
  function frame(){
    const t=performance.now(),rawMs=t-last,rawDt=rawMs/1000,dt=Math.min(.08,rawDt)
    last=t
    if(rawDt>.001&&rawDt<.5){
      fpsAvg=fpsAvg*.9+(1/rawDt)*.1
      perfRing[perfIdx]=rawMs
      perfIdx=(perfIdx+1)%perfRing.length
      if(perfCount<perfRing.length)perfCount++
    }
    try{
      const t0=trackPerf?performance.now():0
      ui.update(dt,fpsAvg,trackPerf?perfStats:null)
      const t1=trackPerf?performance.now():0
      rainPalms?.(dt)
      people?.update(dt,actor,sky.rain,camera)
      const t2=trackPerf?performance.now():0
      rain?.(dt,camera.position,sky.rain,people?.walkers)
      const t3=trackPerf?performance.now():0
      let natureDur=0
      sky.render(dt,()=>{
        const tn0=trackPerf?performance.now():0
        nature(dt,actor)
        stories?.()
        if(trackPerf)natureDur=performance.now()-tn0
      })
      if(trackPerf){
        const t4=performance.now()
        perfStats.uiMs=perfStats.uiMs*.85+(t1-t0)*.15
        perfStats.crowdMs=perfStats.crowdMs*.85+(t2-t1)*.15
        perfStats.rainMs=perfStats.rainMs*.85+(t3-t2)*.15
        perfStats.natureMs=perfStats.natureMs*.85+natureDur*.15
        perfStats.renderMs=perfStats.renderMs*.85+Math.max(0,(t4-t3)-natureDur)*.15
        perfAccum+=dt
        if(perfAccum>=.25){perfAccum=0;snapshotPerf()}
      }
    }catch(e){renderer.setAnimationLoop(null);loader.fail(e)}
  }
  renderer.setAnimationLoop(frame)
}

run().catch(loader.fail)
