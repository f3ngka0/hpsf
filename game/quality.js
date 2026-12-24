// Performance & visual quality preset system with automatic hardware detection.
// High-FPS-first 4-tier ladder: 'low' (极速), 'medium' (均衡), 'high' (高清), 'ultra' (极致).

const STORAGE_KEY='hepu-showcase-prefs'

export const QUALITY_ORDER=['low','medium','high','ultra']

export const QUALITY_PRESETS={
  low:{
    id:'low',
    label:'极速',
    desc:'手机与核显满帧锐利档，直出 WebGL2 + 硬件抗锯齿、按需阴影与轻量化植被',
    preferWebGL:true,
    shaderTier:'lite',
    gpuRipples:true,
    skipWoodReplace:true,
    skipHedgeSprays:true,
    skipMeadow:true,
    coarseFlora:true,
    skipBackgroundCity:true,
    treeLightRes:49,
    dprMax:1.5,
    mobileDprMax:1.35,
    winterDprMin:1,
    shadowSize:1536,
    winterShadowSize:1536,
    shadowFrustum:78,
    shadowInterval:1,
    shadowIdleInterval:0,
    shadowMoveThreshold:12,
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
    floraDetail:.5,
    firDetail:.32,
    soilStep:.14,
    litterScale:.12,
    rollingLeaves:false,
    rollingDist:0,
    rainCount:1200,
    snowFlakeScale:.35,
    walkerLimit:6,
    walkerAnimDist:22,
    cameraFar:1050,
    anisotropy:8,
  },
  medium:{
    id:'medium',
    label:'均衡',
    desc:'主流电脑与平板高帧推荐，直出硬件抗锯齿、高清晴雨天空与轻量化材质',
    preferWebGL:true,
    shaderTier:'lite',
    gpuRipples:true,
    skipWoodReplace:true,
    skipHedgeSprays:true,
    skipMeadow:true,
    coarseFlora:true,
    skipBackgroundCity:false,
    treeLightRes:65,
    dprMax:1.75,
    mobileDprMax:1.5,
    winterDprMin:1,
    shadowSize:2048,
    winterShadowSize:2048,
    shadowFrustum:84,
    shadowInterval:1,
    shadowIdleInterval:0,
    shadowMoveThreshold:8,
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
    faultSize:1024,
    snowAtlasSize:2048,
    rippleSize:384,
    twigDensity:0,
    twigDist:0,
    treeTwigDist:0,
    understoryDensity:0,
    grassRadius:0,
    floraDetail:.7,
    firDetail:.45,
    soilStep:.11,
    litterScale:.28,
    rollingLeaves:true,
    rollingDist:22,
    rainCount:2400,
    snowFlakeScale:.55,
    walkerLimit:10,
    walkerAnimDist:32,
    cameraFar:1150,
    anisotropy:12,
  },
  high:{
    id:'high',
    label:'高清',
    desc:'独显高帧锐利档，原生硬件抗锯齿、高清阴影、湖面倒影与精细建筑材质',
    preferWebGL:true,
    shaderTier:'full',
    gpuRipples:true,
    skipWoodReplace:true,
    skipHedgeSprays:true,
    skipMeadow:true,
    coarseFlora:true,
    skipBackgroundCity:false,
    treeLightRes:85,
    dprMax:2,
    mobileDprMax:1.6,
    winterDprMin:1,
    shadowSize:2048,
    winterShadowSize:2048,
    shadowFrustum:74,
    shadowInterval:2,
    shadowIdleInterval:0,
    shadowMoveThreshold:4,
    postprocess:'direct',
    clouds:'cached',
    cloudCacheW:1024,
    cloudCacheH:384,
    cloudCacheEvery:8,
    cloudSteps:24,
    cloudSunSteps:3,
    cloudShadowSteps:3,
    gtao:false,
    gtaoSamples:0,
    gtaoScale:0,
    denoiseScale:.5,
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
    waterMirror:true,
    waterMirrorScale:.45,
    waterMirrorInterval:3,
    facadeMirror:false,
    facadeMirrorScale:0,
    facadeMirrorInterval:0,
    faultSize:1024,
    snowAtlasSize:2048,
    rippleSize:512,
    twigDensity:0,
    twigDist:0,
    treeTwigDist:0,
    understoryDensity:0,
    grassRadius:0,
    floraDetail:.85,
    firDetail:.55,
    soilStep:.085,
    litterScale:.48,
    rollingLeaves:true,
    rollingDist:30,
    rainCount:3800,
    snowFlakeScale:.75,
    walkerLimit:14,
    walkerAnimDist:40,
    cameraFar:1250,
    anisotropy:16,
  },
  ultra:{
    id:'ultra',
    label:'极致',
    desc:'旗舰显卡全特效档，WebGPU 多通道环境遮蔽、屏幕反射、4K 阴影与全量植被',
    preferWebGL:false,
    shaderTier:'full',
    gpuRipples:false,
    skipWoodReplace:false,
    skipHedgeSprays:false,
    skipMeadow:false,
    coarseFlora:false,
    skipBackgroundCity:false,
    treeLightRes:105,
    dprMax:2,
    mobileDprMax:1.75,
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
    cameraFar:1350,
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
  if(flagshipGPU)return isWebGPU?'ultra':'high'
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
