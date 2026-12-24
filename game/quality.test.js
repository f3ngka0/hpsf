import test from 'node:test'
import assert from 'node:assert/strict'
import {QUALITY_ORDER,QUALITY_PRESETS,getPreset,isMobileDevice,detectHardwareQuality,resolveQuality} from './quality.js'

test('quality presets define an ordered 4-tier ladder from low to ultra',()=>{
  assert.deepEqual(QUALITY_ORDER,['low','medium','high','ultra'])
  for(const id of QUALITY_ORDER){
    const p=QUALITY_PRESETS[id]
    assert.equal(p.id,id)
    assert.ok(p.label.length>0)
    assert.ok(p.shadowSize>=1024)
    assert.ok(p.dprMax>=1&&p.dprMax<=2)
  }
  assert.equal(QUALITY_PRESETS.low.postprocess,'direct')
  assert.equal(QUALITY_PRESETS.low.shaderTier,'lite')
  assert.equal(QUALITY_PRESETS.low.gpuRipples,true)
  assert.equal(QUALITY_PRESETS.low.skipWoodReplace,true)
  assert.equal(QUALITY_PRESETS.low.skipHedgeSprays,true)
  assert.equal(QUALITY_PRESETS.low.skipMeadow,true)
  assert.equal(QUALITY_PRESETS.low.coarseFlora,true)
  assert.equal(QUALITY_PRESETS.medium.coarseFlora,true)
  assert.equal(QUALITY_PRESETS.high.coarseFlora,true)
  assert.equal(QUALITY_PRESETS.ultra.coarseFlora,false)
  assert.equal(QUALITY_PRESETS.low.twigDensity,0)
  assert.equal(QUALITY_PRESETS.low.waterMirror,false)
  assert.ok(QUALITY_PRESETS.low.cameraFar>=1000)
  assert.equal(QUALITY_PRESETS.medium.postprocess,'direct')
  assert.equal(QUALITY_PRESETS.high.postprocess,'direct')
  assert.equal(QUALITY_PRESETS.high.clouds,'cached')
  assert.equal(QUALITY_PRESETS.high.shaderTier,'full')
  assert.equal(QUALITY_PRESETS.high.winterDprMin,1)
  assert.equal(QUALITY_PRESETS.ultra.postprocess,'full')
  assert.equal(QUALITY_PRESETS.ultra.cloudSteps,48)
  assert.equal(QUALITY_PRESETS.ultra.shadowSize,4096)
})

test('hardware auto-detection routes RTX 5060 to high, flagship to ultra, mobile phones to low, and M-series iPads to medium',()=>{
  assert.equal(isMobileDevice({navigator:{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'},mobile:false}),false)
  assert.equal(isMobileDevice({navigator:{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'},mobile:true}),true)
  assert.equal(isMobileDevice({navigator:{userAgent:'Mozilla/5.0'},mobile:true,screen:{width:430,height:932}}),true)
  assert.equal(isMobileDevice({navigator:{userAgent:'Mozilla/5.0'},mobile:true,screen:{width:1920,height:1080}}),false)
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:false}},{gpuName:'ANGLE (Google, SwiftShader)',navigator:{deviceMemory:8,hardwareConcurrency:8},mobile:false}),'low')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Intel(R) UHD Graphics 630',navigator:{deviceMemory:8,hardwareConcurrency:8},mobile:false}),'low')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:false}},{gpuName:'Mali-G52',navigator:{deviceMemory:4,hardwareConcurrency:4,userAgent:'Android Mobile'},mobile:true}),'low')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Apple GPU',navigator:{deviceMemory:8,hardwareConcurrency:6,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'},mobile:true}),'low')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Adreno (TM) 750',navigator:{deviceMemory:12,hardwareConcurrency:8,userAgent:'Android 15 Mobile'},mobile:true}),'low')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Apple M2',navigator:{deviceMemory:8,hardwareConcurrency:8,userAgent:'Mozilla/5.0 (iPad; CPU OS 18_0)'},mobile:true}),'medium')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:false}},{gpuName:'NVIDIA GeForce RTX 5060',navigator:{deviceMemory:8,hardwareConcurrency:16},mobile:false}),'high')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'NVIDIA GeForce RTX 4080',navigator:{deviceMemory:8,hardwareConcurrency:16},mobile:false}),'ultra')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Apple M3 Max',navigator:{deviceMemory:8,hardwareConcurrency:12},mobile:false}),'ultra')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:true}},{gpuName:'Apple M3 Pro',navigator:{deviceMemory:8,hardwareConcurrency:12},mobile:false}),'high')
  assert.equal(detectHardwareQuality({backend:{isWebGPUBackend:false}},{gpuName:'NVIDIA GeForce RTX 3060',navigator:{deviceMemory:8,hardwareConcurrency:8},mobile:false}),'high')
})

test('resolveQuality honors URL query parameter and falls back gracefully',()=>{
  const r=resolveQuality({backend:{isWebGPUBackend:true}},'?quality=low')
  assert.equal(r.preset.id,'low')
  assert.equal(r.source,'url')
  assert.equal(getPreset('nonexistent').id,'medium')
})
