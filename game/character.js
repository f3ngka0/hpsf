import * as T from 'three/webgpu'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {materialColor,positionGeometry,vec3,mix,uniform} from 'three/tsl'

// Metres per complete left/right cycle measured from the planted shoe's
// rearward travel in the in-place clips. Clearance is the sole offset in
// millimetres at six samples per half cycle, starting at clip time zero.
export const characters=[
  {id:'teen-girl',name:'背包 · 风衣',height:1.6,stride:[1.27,2.77],
    sole:[22,25,22,22,16,17,19,20,22,19,21,19],runSole:[10,12]},
  {id:'man-in-t-shirt',name:'短袖 · 牛仔裤',height:1.78,stride:[1.43,3.13],
    sole:[24,27,22,22,13,14,16,17,19,19,21,19],runSole:[5,9]},
  {id:'woman-in-sweater',name:'针织衫 · 球鞋',height:1.65,stride:[1.31,2.87],
    sole:[27,30,27,34,12,12,15,16,18,18,27,26],runSole:[4,18]}
]
const {clamp,damp}=T.MathUtils
const cache=new WeakMap()

// The rigs are in centimetres under a 0.01 armature. Keep the authored
// stance from hips down and average opposing arm swings for a relaxed pose.
function restPose(gltf,walk){
  const times=[0,1.15,2.46,3.72,4.8]
  const tracks=[]
  for(const track of walk.tracks){
    const [name,prop]=track.name.split('.')
    const bone=gltf.scene.getObjectByName(name)
    if(prop==='position'&&name==='Hips'){
      const {x,y,z}=bone.position
      tracks.push(new T.VectorKeyframeTrack(track.name,times,[x,y,z,x+.77,y,z,x+.33,y,z,x-.58,y,z,x,y,z]))
    }
    if(prop!=='quaternion')continue
    const rest=bone.quaternion.clone()
    if(/Shoulder|Arm|Hand/.test(name)){
      const sample=track.createInterpolant()
      const at=t=>new T.Quaternion().fromArray(sample.evaluate(t*walk.duration)).normalize()
      rest.copy(at(0)).slerp(at(.5),.5)
    }
    const values=[]
    for(const t of times){
      const f=t*Math.PI*2/4.8,wave=Math.sin(f)
      const q=rest.clone()
      if(name==='Spine01')q.multiply(new T.Quaternion().setFromEuler(new T.Euler(.018*wave,.008*wave,-.012*wave)))
      if(name==='Head')q.multiply(new T.Quaternion().setFromEuler(new T.Euler(.011*wave,.041*Math.sin(f*2),0)))
      if(name.endsWith('ForeArm'))q.multiply(new T.Quaternion().setFromEuler(new T.Euler(.032*wave,0,0)))
      values.push(...q.toArray())
    }
    tracks.push(new T.QuaternionKeyframeTrack(track.name,times,values))
  }
  return new T.AnimationClip('rest',4.8,tracks)
}
function clips(gltf){
  if(!cache.has(gltf)){
    const find=name=>gltf.animations.find(a=>a.name===name)
    const walk=find('walk'),run=find('run')
    if(!walk||!run||!gltf.scene.getObjectByName('Hips'))throw Error('角色缺少动作或骨骼')
    // Keep the airborne layer independent from the running clock.
    const tucked=run.clone()
    tucked.name='air'
    cache.set(gltf,[restPose(gltf,walk),walk,run,tucked])
  }
  return cache.get(gltf)
}

// Preserve the bone's authored twist while swinging its long axis towards
// a target direction in character space. The rigs all use local +Y.
const up=new T.Vector3(0,1,0)
const q=new T.Quaternion(),pose=new T.Quaternion(),aim=new T.Vector3(),axis=new T.Vector3()
export function swing(bone,base,amount,x,y,z){
  bone.parent.getWorldQuaternion(q)
  aim.set(x,y,z).normalize().applyQuaternion(base).applyQuaternion(q.invert())
  pose.setFromUnitVectors(axis.copy(up).applyQuaternion(bone.quaternion),aim)
  pose.multiply(bone.quaternion)
  bone.quaternion.slerp(pose,amount)
}

function airbornePose(model,root){
  const base=new T.Quaternion()
  const joint=name=>model.getObjectByName(name)
  const arms=['Left','Right'].map(side=>[joint(side+'Arm'),joint(side+'ForeArm')])
  const front=joint('LeftUpLeg'),rear=joint('RightUpLeg')
  const shin=joint('LeftLeg'),backShin=joint('RightLeg')
  return (weight,phase,vault)=>{
    if(weight<.005)return
    root.getWorldQuaternion(base)
    const tuck=Math.sin(phase*Math.PI)
    const reach=T.MathUtils.smoothstep(phase,.35,.88)
    // Drive the lead knee up and return both feet beneath the pelvis.
    swing(front,base,weight,.12,-1+1.15*tuck,.19+.81*tuck)
    swing(shin,base,weight,.04,-.95,-.59*tuck)
    swing(rear,base,weight,-.18,-1+.38*tuck,-.36+.54*reach)
    swing(backShin,base,weight,-.03,-1+.79*tuck,-.28-.74*tuck)
    swing(arms[0][0],base,weight,.24+.48*reach,-.85,-.51+.78*reach)
    swing(arms[0][1],base,weight,.14,-.64,.58)
    swing(arms[1][0],base,weight,-.32-.31*reach,-.56,.8-.72*reach)
    swing(arms[1][1],base,weight,-.12,.62-reach,.75)
    if(vault>0){
      // Extend the support arm down as the torso rolls across the obstacle.
      swing(arms[1][0],base,vault,-.19,-.91,.25-.59*phase)
      swing(arms[1][1],base,vault,.1,-.98,.18-.45*phase)
      swing(front,base,vault,1,.2,.82)
      swing(rear,base,vault,.73,-.45,-.37)
    }
  }
}

// Use the pre-skin position to tint clothing consistently throughout a stride.
// Shared geometry, textures and clips stay immutable across different walkers.
// Cache dyed materials by (original, profile.id, shade) and pass shade via uniform
// so all walkers of an archetype compile a single WGSL shader pipeline.
const dyedMaterials=new WeakMap()
function dye(original,profile,shade){
  let map=dyedMaterials.get(original)
  if(!map){map=new Map();dyedMaterials.set(original,map)}
  const key=profile.id+'|'+shade.join(',')
  const cached=map.get(key)
  if(cached)return cached
  const mat=new T.MeshStandardNodeMaterial()
  T.MeshStandardMaterial.prototype.copy.call(mat,original)
  const y=positionGeometry.y.div(profile.height)
  const jacket=profile.id==='teen-girl'
  const waist=jacket?.478:.45
  const torso=y.smoothstep(waist-.012,waist+.009).mul(y.smoothstep(.82,.85).oneMinus())
  const cloth=materialColor.rgb
  // The wool is golden, the jacket olive and the tee blue. Use chroma
  // rather than brightness to separate the respective fabrics from skin.
  const knit=profile.id==='woman-in-sweater'
  const mask=knit?cloth.g.sub(cloth.b.mul(2)).smoothstep(.01,.065)
    :jacket?cloth.g.sub(cloth.r.mul(.98)).smoothstep(.001,.011)
    :cloth.b.sub(cloth.r.mul(.92)).smoothstep(.001,.014)
  const luma=cloth.dot(vec3(.213,.715,.072))
  const tint=uniform(new T.Vector3(shade[0],shade[1],shade[2]))
  const dyed=tint.mul(luma).mul(knit?.84:1.55)
  mat.colorNode=mix(cloth,dyed,torso.mul(mask))
  mat.normalScale?.multiplyScalar(.78)
  map.set(key,mat)
  return mat
}

function soleOffset(profile,walk,run){
  const i=walk.time/walk.getClip().duration*12
  const a=Math.floor(i)%12,b=(a+1)%12
  const k=T.MathUtils.smootherstep(i%1,0,1)
  const sole=T.MathUtils.lerp(profile.sole[a],profile.sole[b],k)
  // Keep the airborne part of the run. Interpolate the two shoe offsets
  // between mid-stance frames, about 40% and 90% through the run cycle.
  const side=.5-.5*Math.cos((run.time/run.getClip().duration-.4)*Math.PI*2)
  const sprint=T.MathUtils.lerp(...profile.runSole,side)
  return .001*(sole*walk.weight+sprint*run.weight)
}

// Find a bent elbow for a wrist target relative to the moving brow. The
// elbow pole stays outside the face even when turning the camera.
function rainPose(model,root,height){
  const joint=name=>model.getObjectByName(name)
  const shoulder=joint('RightArm'),elbow=joint('RightForeArm'),hand=joint('RightHand')
  const face=joint('headfront')
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),forward=new T.Vector3()
  const dir=new T.Vector3(),out=new T.Vector3(),base=new T.Quaternion()
  // Fingers across the brow, thumb towards the forehead and palm down.
  const tilt=1.19
  const palm=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0,Math.cos(tilt),Math.sin(tilt)),new T.Vector3(1,0,0),
    new T.Vector3(0,Math.sin(tilt),-Math.cos(tilt))))
  const target=new T.Quaternion()
  let amount=0
  return (dt,rain,speed,flying)=>{
    const shelter=T.MathUtils.smoothstep(rain,.16,.52)*(1-T.MathUtils.smoothstep(speed,2,4.3))
    amount=damp(amount,flying?0:shelter,flying?25:5,dt)
    if(amount<.003||flying)return
    root.getWorldQuaternion(base)
    shoulder.getWorldPosition(a)
    const upper=elbow.getWorldPosition(b).distanceTo(a)
    const lower=hand.getWorldPosition(c).distanceTo(b)
    const scale=height/1.6
    face.getWorldPosition(c)
    // Local +Y of headfront faces out of the nose.
    forward.copy(up).applyQuaternion(face.getWorldQuaternion(target))
    c.addScaledVector(forward,.085*scale)
    c.add(out.set(-.09*scale,.155*scale,0).applyQuaternion(base))
    dir.subVectors(c,a)
    const reach=clamp(dir.length(),Math.abs(upper-lower)+.001,upper+lower-.005)
    dir.normalize()
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach)
    out.set(-.72,-.85,1.17).applyQuaternion(base)
    out.addScaledVector(dir,-out.dot(dir)).normalize()
    b.copy(dir).multiplyScalar(along).addScaledVector(out,Math.sqrt(Math.max(0,upper*upper-along*along)))
    dir.multiplyScalar(reach).sub(b)
    swing(shoulder,identity,amount,b.x,b.y,b.z)
    swing(elbow,identity,amount,dir.x,dir.y,dir.z)
    elbow.getWorldQuaternion(target).invert().multiply(base).multiply(palm)
    hand.quaternion.slerp(target,amount)
  }
}
const identity=new T.Quaternion()

export function character(gltf,parent,style={}){
  const model=clone(gltf.scene),root=new T.Group(),pivot=new T.Group()
  const height=gltf.profile.height,scale=(style.height||height)/height
  const waist=.53*height*scale
  model.scale.multiplyScalar(scale)
  model.position.y=-waist
  pivot.position.y=waist
  pivot.add(model)
  root.add(pivot)
  parent.add(root)
  // All three rigs stay within one body length of the waist, even
  // mid-vault. Test each camera (including reflection and shadow passes)
  // independently, without CPU skinning hundreds of thousands of vertices.
  const envelope=new T.Sphere(new T.Vector3(),height*scale*1.25)
  function inView(frustum){
    envelope.center.setFromMatrixPosition(pivot.matrixWorld)
    return frustum.intersectsSphere(envelope)
  }
  model.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=o.receiveShadow=true
    o.frustumCulled=true
    o.intersectsFrustum=inView
    if(style.shade){
      o.material=dye(o.material,gltf.profile,style.shade)
    }else{
      o.material=o.material.clone()
      o.material.normalScale?.multiplyScalar(.78)
    }
    const aniso=style.anisotropy??4
    for(const tex of [o.material.map,o.material.normalMap,o.material.roughnessMap])if(tex)tex.anisotropy=aniso
  })
  const mixer=new T.AnimationMixer(model)
  const actions=clips(gltf).map(c=>mixer.clipAction(c).setEffectiveWeight(0).play())
  const [idle,walk,run,air]=actions
  idle.weight=1
  walk.paused=run.paused=air.paused=true
  const airborne=airbornePose(model,root)
  const shield=rainPose(model,root,height*scale)
  mixer.update(style.phase||0)
  let lean=0,cycle=style.phase%1||0,glance=0
  const head=model.getObjectByName('Head'),neck=model.getObjectByName('neck')
  // The mixer may skip writing a constant track (especially wrists at
  // rest). Never let IK, an umbrella grip or an in-air pose become its
  // input on the following frame.
  const joints=[]
  model.traverse(o=>{
    if(o.isBone&&/Arm|Hand|Leg|^neck$|^Head$/.test(o.name))joints.push([o,o.quaternion.clone()])
  })
  const parentQ=new T.Quaternion(),turn=new T.Quaternion()
  function look(bone,angle){
    bone.parent.getWorldQuaternion(parentQ)
    turn.setFromAxisAngle(up,angle)
    turn.multiply(parentQ).premultiply(parentQ.invert())
    bone.quaternion.premultiply(turn)
  }
  const weightTargets=[1,0,0,0]
  function update(dt,speed,flying=false,vault=0,impact=0,phase=1,view=0,rain=0){
    const motion=clamp(speed/1.15,0,1)
    const sprint=T.MathUtils.smoothstep(speed,2.05,3.85)
    if(flying){weightTargets[0]=0;weightTargets[1]=0;weightTargets[2]=0;weightTargets[3]=1}
    else{weightTargets[0]=1-motion;weightTargets[1]=motion*(1-sprint);weightTargets[2]=motion*sprint;weightTargets[3]=0}
    const distance=T.MathUtils.lerp(...gltf.profile.stride,sprint)*scale
    const next=cycle+(flying?0:dt*Math.max(speed,.74)/distance)
    const footfall=Math.floor(next*2)!==Math.floor(cycle*2)
    cycle=next%1
    // Both layers touch down at cycle 0 and 0.5 during acceleration.
    walk.time=((cycle+7/24)%1)*walk.getClip().duration
    run.time=((cycle+8/24)%1)*run.getClip().duration
    air.time=air.getClip().duration*(.15+.42*phase)
    for(let i=0;i<4;i++)actions[i].weight=damp(actions[i].weight,weightTargets[i],16,dt)
    for(const [joint,base] of joints)joint.quaternion.copy(base)
    mixer.update(dt)
    for(const [joint,base] of joints)base.copy(joint.quaternion)
    lean=damp(lean,vault*.86+impact*.29,20,dt)
    pivot.rotation.x=lean
    pivot.rotation.z=-vault*.38
    pivot.position.y=waist-impact*.017-scale*soleOffset(gltf.profile,walk,run)
    airborne(air.weight,phase,vault)
    // Ease back to neutral when the orbit camera passes in front of the
    // character. Avoid snapping the neck across the ±pi discontinuity.
    glance=damp(glance,flying?0:Math.sin(view)*(.61-.37*motion)*(1-.6*rain),6,dt)
    if(Math.abs(glance)>.001){
      look(neck,glance*.35)
      look(head,glance*.65)
    }
    shield(dt,rain,speed,flying)
    return footfall&&motion>.48&&!flying
  }
  return {root,model,update}
}

export function wardrobe(models,scene,loadCharacter){
  const root=new T.Group()
  scene.add(root)
  const slots=characters.map((profile,i)=>models[i]||null)
  const bodies=slots.map(gltf=>{
    if(!gltf)return null
    const body=character(gltf,root)
    body.root.visible=false
    return body
  })
  let index=Math.max(0,bodies.findIndex(Boolean))
  if(bodies[index])bodies[index].root.visible=true
  let pendingIndex=index
  function ensure(i){
    if(bodies[i])return Promise.resolve(bodies[i])
    if(!loadCharacter)return Promise.resolve(null)
    return loadCharacter(characters[i]).then(gltf=>{
      if(!bodies[i]){
        slots[i]=gltf
        const body=character(gltf,root)
        body.root.visible=false
        bodies[i]=body
      }
      if(pendingIndex===i){
        bodies.forEach((b,k)=>{if(b)b.root.visible=k===i})
        index=i
      }
      return bodies[i]
    })
  }
  return {
    root,
    get index(){return pendingIndex},
    get list(){return characters},
    get name(){return characters[pendingIndex].name},
    select(i){
      const next=((i%characters.length)+characters.length)%characters.length
      pendingIndex=next
      if(bodies[next]){
        if(bodies[index])bodies[index].root.visible=false
        index=next
        bodies[index].root.visible=true
        return Promise.resolve(bodies[next])
      }
      return ensure(next)
    },
    change(){
      return this.select((pendingIndex+1)%characters.length)
    },
    prefetch(i){return ensure(i)},
    update(...args){return bodies[index]?.update(...args)}
  }
}
