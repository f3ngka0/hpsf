import * as T from 'three/webgpu'
import {wardrobe} from './character.js'
const V=T.Vector3, {damp,clamp}=T.MathUtils
const up=new V(0,1,0)
const yawTo=(x,z)=>Math.atan2(-x,-z)
const rotate=(a,b,rate)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*rate
const walkable=h=>h&&!/^(lake-water|lake-bed)$/.test(h.surface)&&Math.abs(h.face.normal.y)>.65
const rim=Array.from({length:8},(_,i)=>new V(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)))
const nearPlane=[[0,0],[-1,-1],[-1,1],[1,-1],[1,1]]

export function player(scene,camera,gltf,space,audio,loadCharacter){
  const actor=gltf.some(Boolean)?wardrobe(gltf,scene,loadCharacter):null
  const root=actor?.root??new T.Object3D(),p=root.position
  const keys=new Set(),velocity=new V(),input=new V(),forward=new V(),side=new V()
  const pivot=new V(),probe=new V(),direction=new V(),corner=new V(),nextPos=new V()
  let yaw=1.84,pitch=-.085,zoom=3.68,fly=false,flySpeed=10,ground=true,jump=0,grace=0,impact=0
  let vault=null,camHeight=0,arm=zoom,rain=0,lastSurface=null,vaultArc=0,vaultPhase=1
  const stick={x:0,y:0}
  // Use the same foot clearance when landing a vault and leaving flight.
  // The centre alone may be on a rail, or just barely on the shore.
  function supported(point){
    if(space.cast(probe.copy(point).addScaledVector(up,.08),up,1.76))return false
    for(const dir of rim){
      const edge=space.floor(point.x+dir.x*.29,point.z+dir.z*.29,point.y+.46,.91)
      if(!walkable(edge)||Math.abs(edge.point.y-point.y)>.28)return false
      for(const height of [.35,.97,1.57]){
        if(space.cast(probe.copy(point).addScaledVector(up,height),dir,.29))return false
      }
    }
    return true
  }
  function safe(x,z,radius){
    for(let r=0;r<=radius;r+=.5)for(let a=0;a<6.28;a+=r?.48/r:7){
      const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r
      const h=space.floor(X,Z,1.75,4)
      if(walkable(h)&&supported(h.point))return h.point
    }
  }
  function spawn(x,z,targetX,targetZ,radius=12){
    const place=safe(x,z,radius)
    if(!place)return false
    p.copy(place)
    yaw=yawTo(targetX-p.x,targetZ-p.z)
    root.rotation.y=yaw+Math.PI
    pitch=-.085
    ground=true
    camHeight=p.y
    velocity.set(0,0,0)
    jump=grace=impact=0
    vault=null
    if(fly)camera.position.copy(p).addScaledVector(up,4)
    return true
  }
  function mode(){
    if(fly){
      const q=camera.position
      const heading=yaw,tilt=pitch
      if(!spawn(q.x,q.z,q.x-Math.sin(heading),q.z-Math.cos(heading),2)){
        velocity.set(0,0,0)
        return false
      }
      yaw=heading
      pitch=clamp(tilt,-1.3,1.03)
      root.rotation.y=yaw+Math.PI
    }else{
      camera.position.copy(p).addScaledVector(up,1.58)
    }
    fly=!fly
    root.visible=!fly
    velocity.set(0,0,0)
    jump=0
    vault=null
    keys.clear()
    return true
  }
  function blocked(origin,dir,range,low=.45,high=1.68){
    for(let y=low;y<=high+.01;y+=.3){
      for(const edge of [0,.2,-.2]){
        probe.set(origin.x+dir.z*edge,origin.y+y,origin.z-dir.x*edge)
        const hit=space.cast(probe,dir,range)
        if(hit&&Math.abs(hit.face.normal.y)<.72)return hit
      }
    }
  }
  function tryVault(dir){
    // Scan a full cross section. Reject deep obstacles and unsafe landings.
    const front=blocked(p,dir,1.06)
    if(!front)return false
    let top=p.y,land
    // A raked backrest overhangs the lower slat hit by the first probe.
    // Begin before that hit so the arc also clears its upper edge.
    for(let d=Math.max(.02,front.distance-.16);d<2.55;d+=.02){
      const h=space.floor(p.x+dir.x*d,p.z+dir.z*d,p.y+2,3.2)
      // Steep slats are valid obstacles, but never valid foot supports.
      if(!h||h.point.y-p.y>1.35||/^(lake-water|lake-bed)$/.test(h.surface))return false
      top=Math.max(top,h.point.y)
      if(d>front.distance+.86&&h.point.y-p.y<.32&&h.point.y-p.y>-.65&&walkable(h)&&supported(h.point)){
        land=h.point
        break
      }
    }
    if(!land||top-p.y<.38)return false
    const high=p.clone()
    high.y=top
    if(blocked(high,dir,land.distanceTo(p)+.16,.08,1.66))return false
    // A horizontal lintel can slip through the forward-facing wall rays.
    // Probe the actual tucked arc, including both shoulders.
    for(let i=1;i<16;i++){
      const s=i/16
      vaultPoint(high,p,land,top,s)
      for(const side of [-.19,0,.19]){
        probe.set(high.x+dir.z*side,high.y+.08,high.z-dir.x*side)
        if(space.cast(probe,up,1.73-.36*Math.sin(Math.PI*s)))return false
      }
    }
    vault={from:p.clone(),land,top,time:0}
    root.rotation.y=yawTo(dir.x,dir.z)+Math.PI
    velocity.set(0,0,0)
    return true
  }
  function vaultPoint(out,from,land,top,s){
    out.lerpVectors(from,land,s*s*(3-2*s))
    out.y+=(top-Math.min(from.y,land.y)+.19)*Math.min(1,Math.sin(s*Math.PI)*1.57)
  }
  function move(dt){
    for(const axis of ['x','z']){
      const d=velocity[axis]*dt
      if(Math.abs(d)<.00001)continue
      direction.set(0,0,0)[axis]=Math.sign(d)
      if(blocked(p,direction,Math.abs(d)+.27,ground?.45:.08)){velocity[axis]=0;continue}
      nextPos.copy(p).addScaledVector(direction,Math.abs(d))
      const h=space.floor(nextPos.x,nextPos.z,p.y+(ground?.42:.06),8)
      if(!walkable(h)||(ground&&h.point.y<p.y-2.8)){velocity[axis]=0;continue}
      if(ground&&h.point.y>p.y-.3)p.y=h.point.y
      p[axis]=nextPos[axis]
    }
  }
  const flyMin=new V(-435,-45,-380),flyMax=new V(370,460,375)
  function tick(dt){
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw))
    side.set(Math.cos(yaw),0,-Math.sin(yaw))
    const key=(...codes)=>Number(codes.some(k=>keys.has(k)))
    const x=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+stick.x
    const z=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')-stick.y
    const sprint=key('ShiftLeft','ShiftRight','Sprint')
    if(fly){
      forward.multiplyScalar(Math.cos(pitch)).y=Math.sin(pitch)
      input.copy(forward).multiplyScalar(z).addScaledVector(side,x)
      input.y+=key('Space','KeyE')-key('ShiftLeft','ShiftRight','KeyQ','KeyC')
      input.clampLength(0,1).multiplyScalar(flySpeed*(key('ControlLeft','ControlRight','Sprint')?3:1))
      velocity.lerp(input,1-Math.exp(-dt*7))
      camera.position.addScaledVector(velocity,dt).clamp(flyMin,flyMax)
      return
    }
    input.copy(forward).multiplyScalar(z).addScaledVector(side,x).clampLength(0,1)
    if(vault){
      const s=Math.min(1,vault.time+=dt/.76)
      vaultArc=Math.sin(s*Math.PI)
      vaultPhase=s
      vaultPoint(p,vault.from,vault.land,vault.top,s)
      if(s>=1){vault=null;ground=true;impact=.72;audio.step(1)}
      return
    }
    vaultArc=0
    const speed=sprint?5.85:1.93
    if(input.lengthSq()>.001)root.rotation.y=rotate(root.rotation.y,yawTo(input.x,input.z)+Math.PI,1-Math.exp(-dt*14))
    const k=1-Math.exp(-dt*(ground?14:3.4))
    for(const a of ['x','z'])velocity[a]+=(input[a]*speed-velocity[a])*k
    grace=ground?.11:grace-dt
    if(jump>0&&grace>0){
      jump=grace=0
      if(ground&&tryVault(input.lengthSq()>.01?input.normalize():forward))return
      velocity.y=4.55
      ground=false
    }
    jump-=dt
    move(dt)
    velocity.y-=11.8*dt
    if(velocity.y>0&&space.cast(probe.copy(p).addScaledVector(up,1.55),up,.18+velocity.y*dt))velocity.y=0
    const h=space.floor(p.x,p.z,p.y+.09,8)
    p.y+=velocity.y*dt
    if(walkable(h)&&p.y<=h.point.y&&velocity.y<=0){
      if(!ground&&velocity.y<-2){impact=1;audio.step(1)}
      ground=true
      p.y=h.point.y
      velocity.y=0
    }else ground=false
    if(p.y<-5)spawn(135,-77,95,-65)
    impact=damp(impact,0,9,dt)
    lastSurface=h?.surface
  }
  function update(dt,intensity=0){
    rain=!fly&&intensity>.01&&!space.cast(probe.copy(p).addScaledVector(up,1.59),up,80)?intensity:0
    const steps=Math.min(4,Math.ceil(dt*90)||1)
    for(let i=0;i<steps;i++)tick(dt/steps)
    // Run skeletal AnimationMixer + IK ONCE per render frame instead of inside physics substeps!
    if(!fly&&actor){
      if(vault||vaultArc>0){
        actor.update(dt,4,true,vaultArc,0,vaultPhase)
      }else{
        const speedNow=Math.hypot(velocity.x,velocity.z)
        const step=actor.update(dt,speedNow,!ground,0,impact,ground?1:clamp(.5-velocity.y/9.1,0,1),yaw+Math.PI-root.rotation.y,rain)
        if(step&&impact<.4)audio.step(speedNow>3?.68:.43,lastSurface)
      }
    }
    camera.rotation.set(pitch,yaw,0,'YXZ')
    if(fly){camera.updateMatrixWorld();return}
    camHeight=damp(camHeight,p.y,ground?18:10,dt)
    if(!actor){
      camera.position.set(p.x,camHeight+1.62-impact*.075,p.z)
      camera.updateMatrixWorld()
      return
    }
    pivot.set(p.x,camHeight+1.38-impact*.086,p.z)
    camera.getWorldDirection(direction).negate()
    let limit=zoom
    // Sweep the four near-plane corners as well as the lens centre. A
    // single ray misses walls when only a corner clips a door frame.
    const half=camera.near*Math.tan(T.MathUtils.degToRad(camera.fov)*.5)
    for(const [x,y] of nearPlane){
      corner.set(x*half*camera.aspect,y*half,0).applyQuaternion(camera.quaternion).add(pivot)
      const wall=space.cast(corner,direction,limit+.22)
      if(wall)limit=Math.max(.12,wall.distance-.22)
    }
    arm=Math.min(limit,damp(arm,limit,8,dt))
    root.visible=arm>.64
    camera.position.copy(pivot).addScaledVector(direction,arm)
    const fov=damp(camera.fov,54+Math.max(0,Math.hypot(velocity.x,velocity.z)-2)*1.7,6,dt)
    if(Math.abs(fov-camera.fov)>.001){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.updateMatrixWorld()
  }
  spawn(135,-77.45,94,-65)
  function frame(eye,target){
    if(!fly)mode()
    velocity.set(0,0,0)
    camera.position.fromArray(eye)
    const dir=new V().fromArray(target).sub(camera.position).normalize()
    yaw=yawTo(dir.x,dir.z)
    pitch=Math.asin(dir.y)
    camera.rotation.set(pitch,yaw,0,'YXZ')
  }
  function setView(newYaw,newPitch){
    yaw=newYaw
    if(Number.isFinite(newPitch))pitch=clamp(newPitch,fly?-1.56:-1.3,fly?1.56:1.03)
    if(!fly)root.rotation.y=yaw+Math.PI
    camera.rotation.set(pitch,yaw,0,'YXZ')
  }
  return {keys,stick,spawn,mode,update,frame,setView,
    get outfit(){return actor?.name??''}, get outfitIndex(){return actor?.index??0}, get outfits(){return actor?.list??[]},
    changeOutfit(){return actor?.change()}, selectOutfit(i){return actor?.select(i)},
    prefetchOutfit(i){return actor?.prefetch(i)},
    get fly(){return fly},get yaw(){return yaw},get pitch(){return pitch},get pos(){return fly?camera.position:p},
    get sprinting(){return !fly&&Math.hypot(velocity.x,velocity.z)>3},
    get state(){return fly?'旁观者':vault?'翻越':!ground?'腾空':Math.hypot(velocity.x,velocity.z)>3?'疾跑':'漫步'},
    get speed(){return flySpeed},
    press(code){keys.add(code);if(!fly&&code==='Space')jump=.16},
    look(dx,dy){yaw-=dx*.0035;pitch=clamp(pitch-dy*.0035,fly?-1.56:-1.3,fly?1.56:1.03)},
    scroll(d){if(fly)flySpeed=clamp(flySpeed*Math.exp(-d*.0018),.75,85);else zoom=clamp(zoom+d*.003,1.6,7)}
  }
}
