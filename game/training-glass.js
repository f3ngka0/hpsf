import * as T from 'three/webgpu'
import {clearDay} from './solstice.js'
import {reflector,vec2,positionWorld,cameraPosition,normalWorldGeometry,materialColor,vec3,mix,float,sin} from 'three/tsl'

// Reference dimensions in tools/scene/regions/training-building.mjs.
// Floors and classrooms have different pitches on the two long elevations.
export const bays={
  east:{start:-141.4,pitch:4.5},westNorth:{start:-139,pitch:4},
  westSouth:{start:-118,pitch:4},clerestory:{start:117,pitch:2.9}
}

export function trainingGlass(mat,windows,night){
  const p=positionWorld
  const facing=normalWorldGeometry.y.abs().oneMinus()
  const offset=p.x.sub(122.8),rise=p.y.div(25).saturate()
  const blue=mix(vec3(.009,.022,.044),vec3(.038,.074,.147),rise)
  const glass=mat.name==='tb-front-reflection'||mat.name==='tb-curtain-blue'
  // A blue curtain wall is a continuous envelope. Do not light it like
  // a bank of rooms, or substitute the daytime photo for reflected night sky.
  let light=blue
  if(glass){
    if(mat.name==='tb-front-reflection'){
      const paneX=offset.add(3.11).div(6.22).mul(6).fract()
      // Match the metal rails of s-curtain-l/r, including the short bottom row.
      const paneY=p.y.sub(6.86).div(1.15).fract()
      const sash=paneX.min(paneX.oneMinus()).smoothstep(.009,.039)
        .mul(paneY.min(paneY.oneMinus()).smoothstep(.009,.034))
      light=blue.mul(sash.mul(.74).add(.26))
    }else{
      // The lateral sections already carry metal frames in the GLB.
      // Suppress the second set of mullions printed into the day texture.
      light=blue
    }
    const eye=cameraPosition.sub(p).normalize()
    const skyBand=eye.y.add(rise.mul(.56)).smoothstep(-.3,.72)
    light=light.mul(skyBand.mul(.47).add(.69))
    const lowGlow=p.y.sub(6).abs().mul(-.46).exp().mul(offset.abs().mul(-.19).exp())
    light=light.add(vec3(.103,.048,.016).mul(lowGlow).mul(windows))
  }else if(mat.name==='tb-win-blue'){
    // Sealed reflective panes, with no classroom lights, blinds or ceiling strips.
    const eye=cameraPosition.sub(p).normalize()
    const grazing=eye.dot(normalWorldGeometry).abs().oneMinus().pow(4)
    light=blue.mul(grazing.mul(.54).add(.43))
    mat.transparent=false
    mat.depthWrite=true
    mat.opacity=1
  }else{
    // The lobby is a single room, including the doors and their transoms.
    const lobby=p.y.smoothstep(4.6,5.2).oneMinus()
    light=blue.add(vec3(.52,.279,.109).mul(lobby).mul(windows).mul(p.y.mul(.14).add(.31)))
  }
  mat.colorNode=mix(materialColor.rgb,vec3(.014,.031,.061),night)
  // Damp discontinuous screen-space highlights on dark glass.
  mat.roughnessNode=mix(mat.roughnessNode,float(.5),night)
  return light.mul(facing)
}

// The south wall faces +Z. Only the central six bays use this material.
// Sample the actual campus behind the camera, including palms and moving
// clouds. Keep the night shader and avoid adding a second SSR reflection.
export function southCurtain(world,quality){
  const useMirror=quality?.facadeMirror!==false
  const mirror=useMirror?reflector({bounces:false,generateMipmaps:false,resolutionScale:quality?.facadeMirrorScale??.4}):null
  if(mirror){
    mirror.target.position.set(122.8,13.015,-97.68)
    world.add(mirror.target)
    const reflBase=mirror.reflector
    if(reflBase?.updateBefore){
      const origUpdate=reflBase.updateBefore.bind(reflBase)
      const curtainBox=new T.Box3(new T.Vector3(114,4,-101),new T.Vector3(132,24,-95))
      const frustum=new T.Frustum(),projScreen=new T.Matrix4()
      const interval=Math.max(1,quality?.facadeMirrorInterval??2)
      let frameN=0,initialized=false
      reflBase.updateBefore=function(frame){
        const cam=frame.camera,scn=frame.scene
        if(clearDay.value<.01)return
        if(initialized&&cam){
          if(curtainBox.distanceToPoint(cam.position)>135)return
          projScreen.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
          frustum.setFromProjectionMatrix(projScreen)
          if(!frustum.intersectsBox(curtainBox))return
          if(interval>1&&(frameN++%interval!==0))return
        }
        initialized=true
        const vc=reflBase.getVirtualCamera?.(cam)
        if(vc)vc.layers.disable(5)
        const prevAuto=scn?.matrixWorldAutoUpdate
        if(scn)scn.matrixWorldAutoUpdate=false
        try{return origUpdate(frame)}finally{
          if(scn)scn.matrixWorldAutoUpdate=prevAuto
        }
      }
    }
  }
  const p=positionWorld
  const pane=vec2(p.x.sub(119.69).mul(6/6.22),p.y.sub(6.86).div(1.15))
  const local=pane.fract().sub(.5)
  const border=local.abs().max(0)
  const frame=border.x.max(border.y).smoothstep(.477,.491)
  const seal=border.x.max(border.y).smoothstep(.455,.482)
  const id=sin(pane.floor().dot(vec2(23.71,63.12))).mul(783.21).fract()
  const ray=cameraPosition.sub(p).normalize()
  const incidence=ray.z.abs().saturate()
  const fresnel=incidence.oneMinus().pow(5).mul(.62).add(.29)
  // Slight pane bow at the gasket, with a common undisturbed horizon.
  if(mirror){
    const warp=local.mul(local.dot(local)).mul(id.mul(.004).add(.002))
    mirror.uvNode=mirror.uvNode.add(warp).clamp(.001,.999)
  }
  const through=p.xy.sub(ray.xy.mul(float(.74).div(incidence.max(.22))))
  const reveal=through.y.sub(1).div(4).fract()
  const ceiling=reveal.smoothstep(.79,.82).mul(reveal.smoothstep(.955,.98).oneMinus())
  const blinds=sin(through.x.mul(28)).mul(.008).add(.045)
  const interior=vec3(.014,.042,.063).add(blinds.mul(ceiling).mul(vec3(.67,.81,.87)))
  const skyFallback=mix(vec3(.42,.56,.68),vec3(.14,.32,.56),ray.y.negate().add(.35).saturate())
  const reflected=(mirror?mirror.rgb:skyFallback).mul(vec3(.59,.84,1)).mul(fresnel).mul(id.mul(.105).add(.94))
  return (mat,emission)=>{
    const substrate=vec3(.023,.069,.104).mul(id.mul(.09).add(.96))
    const tint=mix(mix(substrate,vec3(.013,.022,.029),seal),vec3(.13,.16,.18),frame)
    mat.colorNode=mix(mat.colorNode,tint,clearDay)
    mat.roughnessNode=mix(mat.roughnessNode,.51,clearDay)
    mat.metalnessNode=mix(mat.metalnessNode,.18,clearDay)
    return mix(emission,reflected.add(interior).mul(seal.oneMinus()),clearDay)
  }
}
