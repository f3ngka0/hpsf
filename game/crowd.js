import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {character,swing} from './character.js'

import {random,nearbyFeet} from './world.js'

const V=T.Vector3, up=new V(0,1,0), clearStart=new V(), gearOffset=new V(.01,.065,.066)
const {damp,clamp}=T.MathUtils
const cloth=[[.48,1.08,1.43],[1.35,.29,.19],[1.51,.41,.32],[1.26,1.1,.84],[.55,.39,.86],[.23,.62,.91],[.38,.65,.51]]
const umbrellas=[0x903f38,0x375666,0xbc8a41,0x486456,0x755d78]

// The survey centre lines sometimes cross a planter, gate or railing. Break
// them at discontinuities and keep only stretches a walker can traverse.
function ground(space,x,z){
  const h=space.floor(x,z,1.1,1.8)
  if(!h||h.surface==='lake-water'||Math.abs(h.face.normal.y)<.88)return
  if(h.point.y>.49||h.point.y<-.18)return
  return h.point
}
function clear(space,p,dir,reach){
  for(const height of [.35,.95,1.55]){
    clearStart.copy(p).addScaledVector(up,height)
    if(space.cast(clearStart,dir,reach))return false
  }
  return true
}

export function openStretch(space,from,to,offset=0){
  const a=new V(from[0],0,from[1]),b=new V(to[0],0,to[1])
  const length=a.distanceTo(b)
  if(length<8)return
  const dir=b.sub(a).normalize(),side=new V(-dir.z,0,dir.x)
  a.addScaledVector(side,offset)
  let best,start=null,end=null
  function finish(){
    if(start&&end){
      const span=end.distanceTo(start)
      if(span>7&&(!best||span>best.length))best={start,dir,side,length:span}
    }
    start=end=null
  }
  const sample=new V()
  for(let d=.6;d<length-.6;d+=.4){
    sample.copy(a).addScaledVector(dir,d)
    const q=ground(space,sample.x,sample.z)
    if(!q||!clear(space,q,dir,.63)||space.cast(sample.copy(q).addScaledVector(up,.2),up,2.15)){
      finish()
      continue
    }
    if(end&&Math.abs(q.y-end.y)>.18)finish()
    if(!start)start=q
    end=q
  }
  finish()
  return best
}

function routes(data,space){
  const paths=[]
  function add(path,seed,direction=1){
    if(path)paths.push({...path,seed,direction})
  }
  // Separate near, far and returning lanes on the palm avenue.
  add(openStretch(space,[141,-77.5],[104,-67.4],-1.45),.41,1)
  add(openStretch(space,[140,-78.2],[101,-68.8],1.32),.78,-1)
  add(openStretch(space,[142,-78],[102,-68],-.26),.61,1)
  for(const road of data.roads){
    if(/street|entrance|bulletin-lane|hefeng-entry|round-pavilion-entry/.test(road.id))continue
    const pathsHere=[]
    for(let i=1;i<road.points.length;i++){
      const segment=openStretch(space,road.points[i-1],road.points[i],Math.min(.7,road.width*.15))
      if(segment)pathsHere.push(segment)
    }
    pathsHere.sort((a,b)=>b.length-a.length)
    for(const path of pathsHere.slice(0,2)){
      if(path.length<12&&pathsHere.length>1)continue
      add(path,.25+(paths.length*.382)%.5,paths.length%2?1:-1)
    }
  }
  add(openStretch(space,[96.8,-55],[96.8,73],.82),.17)
  add(openStretch(space,[1.8,95.71],[-136,100.71],-.7),.63,-1)
  return paths
}

let sharedUmbrella=null
const fabricMats=new Map()
function getUmbrellaAssets(color){
  if(!sharedUmbrella){
    const metal=new T.MeshStandardMaterial({color:0x413a34,roughness:.38,metalness:.6})
    const rod=new T.CylinderGeometry(.008,.008,1.08,8)
    rod.translate(0,.45,0)
    // Eight scalloped panels joined along the radial ribs.
    const points=[],faces=[],rows=5,cols=32
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const angle=Math.PI*2*j/cols,t=i/rows
      const fold=Math.sin(angle*4)**2
      const radius=.64*t*(1-.053*fold*t)
      points.push(radius*Math.cos(angle),.94-.255*t*t+.023*fold*t,radius*Math.sin(angle))
      if(i&&j){
        const k=i*(cols+1)+j
        faces.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1)
      }
    }
    const shellGeo=new T.BufferGeometry()
    shellGeo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    shellGeo.setIndex(faces)
    shellGeo.computeVertexNormals()
    const parts=[rod.toNonIndexed()]
    for(let i=0;i<cols;i+=4){
      const curve=[]
      for(let j=0;j<=rows;j++)curve.push(new V().fromArray(points,3*(j*(cols+1)+i)))
      parts.push(new T.TubeGeometry(new T.CatmullRomCurve3(curve),6,.004,4).toNonIndexed())
    }
    for(const p of parts)p.deleteAttribute('uv')
    const frameGeo=mergeGeometries(parts,false)
    for(const p of parts)p.dispose()
    rod.dispose()
    sharedUmbrella={metal,shellGeo,frameGeo}
  }
  if(!fabricMats.has(color))fabricMats.set(color,new T.MeshStandardMaterial({color,roughness:.55,side:T.DoubleSide}))
  return {metal:sharedUmbrella.metal,shellGeo:sharedUmbrella.shellGeo,frameGeo:sharedUmbrella.frameGeo,fabric:fabricMats.get(color)}
}
function canopy(color){
  const {metal,shellGeo,frameGeo,fabric}=getUmbrellaAssets(color)
  const group=new T.Group()
  const frame=new T.Mesh(frameGeo,metal)
  group.add(frame)
  const shell=new T.Mesh(shellGeo,fabric)
  shell.name='umbrella-fabric'
  shell.castShadow=shell.receiveShadow=true
  group.add(shell)
  group.rotation.z=-.16
  return group
}

// The source rig's arm bones run along local +Y. Rotate the chain after
// animation blending to hold a vertical shaft, leaving the other arm free.
export function rainGear(model,root,color){
  const umbrella=canopy(color)
  const fabric=umbrella.getObjectByName('umbrella-fabric')
  root.add(umbrella)
  umbrella.visible=false
  const arm=model.getObjectByName('RightArm')

  const forearm=model.getObjectByName('RightForeArm')
  const hand=model.getObjectByName('RightHand')
  const base=new T.Quaternion()
  let amount=0
  return (dt,open)=>{
    amount=clamp(amount+(open?1:-1)*dt*1.85,0,1)
    umbrella.visible=amount>.64
    if(!amount)return
    root.getWorldQuaternion(base)
    swing(arm,base,amount,-.32,-.91,.27)
    swing(forearm,base,amount,.21,.66,.75)
    swing(hand,base,amount,.16,.64,.72)
    if(!umbrella.visible)return
    hand.getWorldPosition(umbrella.position)
    root.worldToLocal(umbrella.position)
    umbrella.position.add(gearOffset)
    const spread=T.MathUtils.smoothstep(amount,.64,1)
    umbrella.scale.set(spread,1,spread)
    return fabric
  }
}

export function crowd(scene,hero,space,data,quality){
  const loaded=hero.filter(Boolean)
  if(!loaded.length)return {walkers:[],update(){}}
  const rand=random(781)
  const isLow=quality?.id==='low'
  const limit=isLow?Math.min(quality?.walkerLimit??4,4):(quality?.walkerLimit??Infinity)
  const animDistSq=(isLow?Math.min(quality?.walkerAnimDist??22,22):(quality?.walkerAnimDist??60))**2
  const shadowDistSq=isLow?0:38*38
  const farMod=isLow?4:5
  const aniso=quality?.anisotropy??4
  const allRoutes=routes(data,space)
  const chosen=Number.isFinite(limit)?allRoutes.slice(0,Math.max(0,limit)):allRoutes
  const walkers=chosen.map((path,index)=>{
    const source=loaded[(index+1)%loaded.length]
    const body=character(source,scene,{
      shade:cloth[index%cloth.length],
      height:source.profile.height*(.97+rand()*.075),
      phase:rand()*1.7,
      anisotropy:aniso,
    })
    const model=body.model
    const root=body.root
    root.name='walker-'+index
    const gear=rainGear(model,root,umbrellas[index%umbrellas.length])
    const meshes=[]
    model.traverse(o=>{if(o.isMesh)meshes.push(o)})
    const umbrellaFabric=root.getObjectByName('umbrella-fabric')
    if(umbrellaFabric)meshes.push(umbrellaFabric)
    if(isLow)for(const m of meshes)m.castShadow=false
    const distance=path.length*path.seed
    root.position.copy(path.start).addScaledVector(path.dir,distance)
    root.position.y=ground(space,root.position.x,root.position.z)?.y??path.start.y
    root.rotation.y=Math.atan2(path.dir.x*path.direction,path.dir.z*path.direction)
    return {path,body,root,meshes,gear,distance,lateral:0,step:0,pace:1.12+rand()*.42,rest:0,stuck:0,threshold:.14+rand()*.35,accDt:0,idx:index,shadowOn:!isLow}
  })
  const ahead=new V(),relative=new V(),move=new V(),next=new V()
  const frustum=new T.Frustum(),projScreen=new T.Matrix4(),boundSphere=new T.Sphere(new V(),2.1)
  const byDistance=[...walkers]
  let tick=0
  function update(dt,actor,rain,camera){
    tick++
    projScreen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projScreen)
    for(const w of walkers){
      const {path,body,root}=w
      const p=root.position
      w.dist=p.distanceToSquared(camera.position)
      boundSphere.center.set(p.x,p.y+1,p.z)
      const inFrustum=w.dist<155*155&&frustum.intersectsSphere(boundSphere)
      const far=!inFrustum||w.dist>animDistSq
      if(far&&(tick%farMod!==w.idx%farMod)){
        w.accDt+=dt
        continue
      }
      const stepDt=dt+w.accDt
      w.accDt=0
      if(w.rest>0){
        w.rest-=stepDt
        if(w.rest<=0)path.direction*=-1
      }
      ahead.copy(path.dir).multiplyScalar(path.direction)
      let lane=0,brake=1
      const carrying=rain>w.threshold
      function avoid(other){
        relative.subVectors(other,p)
        if(Math.abs(relative.y)>1.8)return
        const front=relative.dot(ahead),gap=relative.dot(path.side)
        const radius=carrying?1.23:.84
        if(front<-.45||front>2.75||Math.abs(gap)>radius+.1)return
        const sign=Math.abs(gap)<.08?path.direction:-Math.sign(gap)
        lane=clamp(w.lateral+sign*(radius+.08-Math.abs(gap)),-1.16,1.16)
        if(front>0&&Math.abs(gap)<radius)brake=Math.min(brake,T.MathUtils.smoothstep(front,.53,1.74))
      }
      if(!actor.fly)avoid(actor.pos)
      for(const other of walkers)if(w!==other)avoid(other.root.position)
      const desired=w.rest>0?0:w.pace*brake*(1+rain*.17)
      w.step=damp(w.step,desired,8,stepDt)
      const d=clamp(w.distance+path.direction*w.step*stepDt,0,path.length)
      const offset=damp(w.lateral,lane,3.6,stepDt)
      next.copy(path.start).addScaledVector(path.dir,d).addScaledVector(path.side,offset)
      const h=ground(space,next.x,next.z)
      move.subVectors(next,p).y=0
      const reach=move.length()
      const safe=h&&Math.abs(h.y-p.y)<.19&&(!reach||!inFrustum||clear(space,p,move.normalize(),reach+.24))
      if(safe){
        w.distance=d
        w.lateral=offset
        p.copy(h)
      }
      if(w.rest<=0){
        w.stuck=!safe||brake<.1?w.stuck+stepDt:0
        if(w.stuck>1.6||d===0||d===path.length){
          w.rest=1+rand()*3.4
          w.stuck=w.step=0
        }
      }
      const heading=reach>.002&&safe?move:ahead
      const diff=Math.atan2(heading.x,heading.z)-root.rotation.y
      root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-8*stepDt))
      // Keep the follow camera outside moving coats and open umbrellas.
      const eyeHeight=camera.position.y-p.y
      const near=camera.position.distanceToSquared(relative.copy(p).setY(camera.position.y))
      root.visible=w.dist<155**2&&(eyeHeight<0||eyeHeight>2.35||near>(carrying?.86:.37)**2)
      const wantShadow=shadowDistSq>0&&root.visible&&w.dist<shadowDistSq
      if(wantShadow!==w.shadowOn){
        w.shadowOn=wantShadow
        for(const m of w.meshes)m.castShadow=wantShadow
      }
      if(root.visible&&inFrustum){
        body.update(stepDt,safe?w.step:0,false,0,0)
        w.fabric=w.gear(stepDt,carrying)
      }else{
        w.fabric=null
      }
    }
    byDistance.sort((a,b)=>a.dist-b.dist)
    nearbyFeet.forEach((foot,i)=>{
      if(byDistance[i])foot.copy(byDistance[i].root.position)
      else foot.set(0,-99,0)
    })
  }
  return {walkers,update}
}
