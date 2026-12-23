import {uniform,vec3,vec4,sin,modelWorldMatrix,modelWorldMatrixInverse,positionLocal} from 'three/tsl'

// Metres, seconds. Phase advances downwind from the NE corner of campus.
// Air speed is lower than the translation speed of the pressure front.
export const dx=-.8,dz=.6,frontSpeed=8
export const canopyGust=uniform(0)
export const airTime=uniform(0),strength=uniform(.29)
const branchTime=uniform(0),load=uniform(0)
export function seekAir(t){
  airTime.value=t
  const u=Math.min(1,Math.max(0,(t-17.7)/16.3))
  branchTime.value=t-.43*(16.3*(u**3-.5*u**4)+Math.max(0,t-34))
}
export function advanceAir(dt,snow){
  airTime.value+=dt
  load.value=snow
  // Integrate frequency rather than multiplying elapsed time by snow:
  // changing weather must not teleport the branch to a different phase.
  branchTime.value+=dt*(1-.43*snow)
}

export function gustAt(x,z,t){
  const a=t-(dx*x+dz*z)/frontSpeed,b=dz*x-dx*z
  const crest=.5+.5*Math.sin(.79*a+.66*Math.sin(.105*b)+.52*Math.sin(.31*a))
  return .18+.72*crest**3+.10*Math.sin(1.87*a+.29*b)
}
export function gustNode(p){
  const a=airTime.sub(p.x.mul(dx).add(p.z.mul(dz)).div(frontSpeed))
  const b=p.x.mul(dz).sub(p.z.mul(dx))
  const phase=a.mul(.79).add(sin(b.mul(.105)).mul(.66)).add(sin(a.mul(.31)).mul(.52))
  const crest=sin(phase).mul(.5).add(.5)
  return crest.pow(3).mul(.72).add(.18).add(sin(a.mul(1.87).add(b.mul(.29))).mul(.10))
}

// positionLocal already contains the instance transform. Convert only
// the displacement back to model units (some GLB meshes are quantised).
export function bendWind(kind,flex=1){
  const p=modelWorldMatrix.mul(vec4(positionLocal,1)).xyz
  const g=gustNode(p)
  const down=p.x.mul(dx).add(p.z.mul(dz))
  const side=p.x.mul(dz).sub(p.z.mul(dx))
  const wave=(speed,k,l)=>sin(branchTime.mul(speed).sub(down.mul(k)).add(side.mul(l)))
  const force=strength.div(.29).sqrt().mul(load.mul(-.36).add(1))
  let push,lift
  if(kind==='grass'){
    const ripple=sin(airTime.mul(4.9).sub(down.mul(2.4)).add(sin(side.mul(2.7))))
    push=g.mul(.49).add(ripple.mul(g.add(.23)).mul(.19)).mul(flex)
    lift=push.abs().mul(-.17)
  }else if(kind==='crown'||kind==='leaf'){
    // Identical continuous deformation on both sides of a fork and on
    // the attached petiole. Suppress the low shrub mode on tall stems.
    const trunk=p.y.smoothstep(1.35,9.8)
    const limb=p.y.smoothstep(2.5,7.5)
    const shrub=p.y.smoothstep(.17,1.15).mul(p.y.smoothstep(1.18,2.4).oneMinus())
    const main=g.mul(.114).add(wave(1.36,.12,.065).mul(.048)).mul(trunk)
    const twig=wave(2.81,.54,.41).mul(g.add(.26)).mul(.047).mul(limb)
    push=main.add(twig).add(g.add(wave(3.1,.77,.86).mul(.41)).mul(shrub).mul(.023))
    const sway=wave(2.48,.117,.12).mul(.14).add(g.mul(.21)).mul(canopyGust).mul(trunk)
    push=push.add(sway)
    lift=twig.mul(.42).sub(main.mul(.12)).sub(sway.abs().mul(.23))
    if(kind==='leaf'){
      const flicker=sin(branchTime.mul(9.7).sub(down.mul(6.7)).add(side.mul(9.1)).add(p.y.mul(14)))
        .mul(g.add(.32)).mul(flex).mul(.017)
      push=push.add(flicker)
      lift=lift.add(flicker.mul(.85))
    }
  }else{
    const pulse=wave(2.45,.54,.36).mul(.44).add(wave(5.31,1.67,1.21).mul(.17))
    push=g.add(pulse.mul(g.add(.34))).mul(flex)
    lift=pulse.mul(flex).mul(.69)
  }
  const motion=vec3(push.mul(dx),lift,push.mul(dz)).mul(force)
  return modelWorldMatrixInverse.mul(vec4(motion,0)).xyz
}
