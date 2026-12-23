// Performance & visual quality preset system with automatic hardware detection.
// High-FPS-first 4-tier ladder: 'low' (极速), 'medium' (均衡), 'high' (高清), 'ultra' (极致).

const STORAGE_KEY='hepu-showcase-prefs'

export const QUALITY_ORDER=['low','medium','high','ultra']

export const QUALITY_PRESETS={
  low:{
    id:'low',
    label:'极速',
    desc:'核显与手机流畅优先，直出渲染、解析云层与轻量化植被',
    shaderTier:'lite',
    gpuRipples:true,
    skipWoodReplace:true,
    skipHedgeSprays:true,
    skipMeadow:true,
    treeLightRes:49,
    dprMax:1.15,
    winterDprMin:1,
    shadowSize:1024,
    winterShadowSize:1024,
    shadowFrustum:48,
    shadowInterval:4,
    shadowIdleInterval:16,
    shadowMoveThreshold:.6,
    postprocess:'direct',
    clouds:'fast',
    cloudCacheW:0,
    cloudCacheH:0,
    cloudCacheEvery:0,
    cloudSteps:0,
    cloudSunSteps:0,
    cloudShadowSteps:0,
    gtao:false,
    gtaoSamples:0,
    gtaoScale:0,
    denoiseScale:0,
    ssr:false,
    ssrQuality:0,
    ssrMaxDist:0,
    ssrScale:0,
    ssrBinaryRefine:false,
    voxelSteps:0,
    voxelize:false,
    shafts:0,
    shaftsScale:0,
    bloom:false,
    waterMirror:false,
    waterMirrorScale:0,
    waterMirrorInterval:0,
    facadeMirror:false,
    facadeMirrorScale:0,
    facadeMirrorInterval:0,
    faultSize:512,
    snowAtlasSize:1024,
    rippleSize:256,
    twigDensity:0,
    twigDist:0,
    treeTwigDist:0,
    understoryDensity:0,
    grassRadius:0,
    floraDetail:.45,
    firDetail:.28,
    soilStep:.14,
    litterScale:.15,
    rollingLeaves:false,
    rollingDist:0,
    rainCount:1200,
    snowFlakeScale:.3,
    walkerLimit:6,
    walkerAnimDist:22,
    cameraFar:650,
    anisotropy:2,
  },
  medium:{
    id:'medium',
    label:'均衡',
    desc:'主流设备流畅推荐，缓存立体云、泛光抗锯齿与湖面倒影',
    shaderTier:'standard',
    gpuRipples:true,
    skipWoodReplace:false,
    skipHedgeSprays:false,
    skipMeadow:false,
    treeLightRes:73,
    dprMax:1.35,
    winterDprMin:1,
    shadowSize:2048,
    winterShadowSize:2048,
    shadowFrustum:60,
    shadowInterval:2,
    shadowIdleInterval:8,
    shadowMoveThreshold:.35,
    postprocess:'lite',
    clouds:'cached',
    cloudCacheW:768,
    cloudCacheH:256,
    cloudCacheEvery:6,
    cloudSteps:16,
    cloudSunSteps:2,
    cloudShadowSteps:0,
    gtao:false,
    gtaoSamples:0,
    gtaoScale:0,
    denoiseScale:0,
    ssr:false,
    ssrQuality:0,
    ssrMaxDist:0,
    ssrScale:0,
    ssrBinaryRefine:false,
    voxelSteps:0,
    voxelize:false,
    shafts:8,
    shaftsScale:.25,
    bloom:true,
    waterMirror:true,
    waterMirrorScale:.4,
    waterMirrorInterval:3,
    facadeMirror:false,
    facadeMirrorScale:0,
    facadeMirrorInterval:0,
    faultSize:1024,
    snowAtlasSize:2048,
    rippleSize:384,
    twigDensity:.18,
    twigDist:42,
    treeTwigDist:75,
    understoryDensity:.2,
    grassRadius:8,
    floraDetail:.72,
    firDetail:.42,
    soilStep:.11,
    litterScale:.32,
    rollingLeaves:true,
    rollingDist:22,
    rainCount:2400,
    snowFlakeScale:.5,
    walkerLimit:10,
    walkerAnimDist:32,
    cameraFar:850,
    anisotropy:4,
  },
  high:{
    id:'high',
    label:'高清',
    desc:'独显高帧首选，开启全套环境遮蔽、屏幕反射、高清体积云与倒影',
    shaderTier:'full',
    gpuRipples:false,
    skipWoodReplace:false,
    skipHedgeSprays:false,
    skipMeadow:false,
    treeLightRes:85,
    dprMax:1.5,
    winterDprMin:1,
    shadowSize:2048,
    winterShadowSize:2048,
    shadowFrustum:58,
    shadowInterval:2,
    shadowIdleInterval:6,
    shadowMoveThreshold:.22,
    postprocess:'full',
    clouds:'cached',
    cloudCacheW:1024,
    cloudCacheH:384,
    cloudCacheEvery:6,
    cloudSteps:28,
    cloudSunSteps:4,
    cloudShadowSteps:4,
    gtao:true,
    gtaoSamples:6,
    gtaoScale:.5,
    denoiseScale:.5,
    ssr:true,
    ssrQuality:.25,
    ssrMaxDist:42,
    ssrScale:.5,
    ssrBinaryRefine:false,
    voxelSteps:12,
    voxelize:true,
    shafts:12,
    shaftsScale:.25,
    bloom:true,
    waterMirror:true,
    waterMirrorScale:.5,
    waterMirrorInterval:2,
    facadeMirror:true,
    facadeMirrorScale:.35,
    facadeMirrorInterval:2,
    faultSize:1024,
    snowAtlasSize:2048,
    rippleSize:512,
    twigDensity:.42,
    twigDist:64,
    treeTwigDist:110,
    understoryDensity:.4,
    grassRadius:10,
    floraDetail:.88,
    firDetail:.55,
    soilStep:.08,
    litterScale:.55,
    rollingLeaves:true,
    rollingDist:32,
    rainCount:4000,
    snowFlakeScale:.75,
    walkerLimit:16,
    walkerAnimDist:42,
    cameraFar:1000,
    anisotropy:12,
  },
  ultra:{
    id:'ultra',
    label:'极致',
    desc:'旗舰级全画质上限，4K 锐利阴影、全景高清体积云与全量植被细节',
    shaderTier:'full',
    gpuRipples:false,
    skipWoodReplace:false,
    skipHedgeSprays:false,
    skipMeadow:false,
    treeLightRes:105,
    dprMax:2,
    winterDprMin:1.25,
    shadowSize:4096,
    winterShadowSize:4096,
    shadowFrustum:68,
    shadowInterval:1,
    shadowIdleInterval:4,
    shadowMoveThreshold:.12,
    postprocess:'full',
    clouds:'cached',
    cloudCacheW:1280,
    cloudCacheH:512,
    cloudCacheEvery:4,
    cloudSteps:48,
    cloudSunSteps:6,
    cloudShadowSteps:6,
    gtao:true,
    gtaoSamples:10,
    winterGtaoSamples:20,
    gtaoScale:.5,
    denoiseScale:.5,
    ssr:true,
    ssrQuality:.45,
    ssrMaxDist:56,
    ssrScale:.5,
    ssrBinaryRefine:true,
    voxelSteps:36,
    voxelize:true,
    shafts:16,
    shaftsScale:.5,
    bloom:true,
    waterMirror:true,
    waterMirrorScale:.75,
    waterMirrorInterval:1,
    facadeMirror:true,
    facadeMirrorScale:.5,
    facadeMirrorInterval:1,
    faultSize:2048,
    snowAtlasSize:4096,
    rippleSize:768,
    twigDensity:.85,
    twigDist:90,
    treeTwigDist:160,
    understoryDensity:.8,
    grassRadius:13,
    floraDetail:1,
    firDetail:.75,
    soilStep:.055,
    litterScale:.9,
    rollingLeaves:true,
    rollingDist:48,
    rainCount:6000,
    snowFlakeScale:1,
    walkerLimit:24,
    walkerAnimDist:60,
    cameraFar:1100,
    anisotropy:16,
  },
}

export function getPreset(id){
  return QUALITY_PRESETS[id]||QUALITY_PRESETS.medium
}

function readSavedQuality(){
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}')
    if(saved.quality&&QUALITY_PRESETS[saved.quality])return saved.quality
  }catch{}
  return null
}

export function saveQuality(id){
  if(!QUALITY_PRESETS[id])return
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}')
    saved.quality=id
    localStorage.setItem(STORAGE_KEY,JSON.stringify(saved))
  }catch{}
}

export function isMobileDevice(env={}){
  const nav=env.navigator??(typeof navigator!=='undefined'?navigator:{})
  const ua=String(nav.userAgent||'')
  if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua))return true
  const coarse=env.mobile??(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches)
  if(!coarse)return false
  const scr=env.screen??(typeof screen!=='undefined'?screen:null)
  const minDim=scr?Math.min(scr.width||9999,scr.height||9999):0
  return minDim<=900
}

export function detectHardwareQuality(renderer,env={}){
  const isWebGPU=!!(renderer?.backend?.isWebGPUBackend)
  const nav=env.navigator??(typeof navigator!=='undefined'?navigator:{})
  const mem=nav.deviceMemory??8
  const cores=nav.hardwareConcurrency??8
  const mobile=isMobileDevice(env)

  let gpuName=env.gpuName||''
  if(!gpuName&&renderer?.backend){
    try{
      if(isWebGPU){
        const info=renderer.backend.device?.adapterInfo||renderer.backend.adapter?.info
        gpuName=[info?.vendor,info?.architecture,info?.description,info?.device].filter(Boolean).join(' ')
      }else if(renderer.backend.gl){
        const gl=renderer.backend.gl
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        if(ext)gpuName=String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)||'')
      }
    }catch{}
  }

  const lowGPU=/SwiftShader|llvmpipe|Software|Basic Render|Intel\(R\) (?:HD|UHD)|Mali-G[35]|Adreno \(TM\) [3456]\d\d|PowerVR/i.test(gpuName)
  // Reserve auto-Ultra for flagship GPUs; mainstream discrete GPUs like RTX 5060/4060/3060 land on High (90-144+ FPS).
  const flagshipGPU=/RTX\s*(?:4080|4090|5080|5090|5070\s*Ti)|RX\s*(?:7900|9070\s*XT)|Apple M[2-9]\s*(?:Max|Ultra)/i.test(gpuName)
  const highGPU=/RTX|GTX\s*(?:16|10[78])|RX\s*(?:5[67]|6[6-9]|7[6-8]|90)|Apple M[1-9]|Arc\s*A[57]|Arc\s*B/i.test(gpuName)
  const appleM=/Apple M[1-9]/i.test(gpuName)

  if(lowGPU)return 'low'
  if(mobile){
    return appleM?'medium':'low'
  }
  if(!isWebGPU){
    if(mem<=4||cores<=4)return 'low'
    return 'medium'
  }
  if(flagshipGPU)return 'ultra'
  if(highGPU)return 'high'
  if(mem<=4||cores<=4)return 'low'
  return 'medium'
}

export function resolveQuality(renderer,search=typeof location!=='undefined'?location.search:''){
  const params=new URLSearchParams(search)
  const fromUrl=params.get('quality')||params.get('q')
  if(fromUrl&&QUALITY_PRESETS[fromUrl])return {preset:QUALITY_PRESETS[fromUrl],source:'url'}
  const saved=readSavedQuality()
  if(saved)return {preset:QUALITY_PRESETS[saved],source:'saved'}
  const autoId=detectHardwareQuality(renderer)
  return {preset:QUALITY_PRESETS[autoId],source:'auto'}
}
