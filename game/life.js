import {airborne} from './airborne.js'
import {airTime,gustAt,dx as east,dz as south} from './breeze.js'
import {understory} from './understory.js'
import {campusGrass} from './meadow.js'
import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {positionLocal,positionWorld,cameraPosition,vec3,sin,uv,texture} from 'three/tsl'
import {roads,grass,random,wind,wet,feet} from './world.js'
import {updateRipples} from './water.js'

export function furniture(world){
  const wood=new T.MeshStandardMaterial({name:'teak',color:0x815834})
  const iron=new T.MeshStandardMaterial({name:'bench',color:0x313e3a,metalness:.7,roughness:.43})
  const brass=new T.MeshStandardMaterial({name:'rivet',color:0xaa8555,metalness:.76})
  const buckets=[[wood,[]],[iron,[]],[brass,[]]]
  const frame=new T.Object3D(),part=new T.Object3D(),mat4=new T.Matrix4()
  function bench(bx,bz,yaw){
    frame.position.set(bx,.1,bz)
    frame.rotation.set(0,yaw,0)
    frame.updateMatrix()
    function plank(bucket,w,h,d,x,y,z,rx=0){
      const g=new T.BoxGeometry(w,h,d)
      part.position.set(x,y,z)
      part.rotation.set(rx,0,0)
      part.updateMatrix()
      mat4.multiplyMatrices(frame.matrix,part.matrix)
      g.applyMatrix4(mat4)
      bucket.push(g)
    }
    const [,wb]=buckets[0],[,ib]=buckets[1],[,bb]=buckets[2]
    for(let i=-2;i<=2;i++)plank(wb,1.94,.057,.085,0,.42,i*.097)
    for(let i=0;i<3;i++)plank(wb,1.94,.095,.06,0,.59+i*.113,-.21-i*.015,-.13)
    for(const s of [-.79,.79]){
      for(const t of [-.17,.17])plank(ib,.075,.42,.065,s,.18,t)
      plank(ib,.07,.07,.55,s,.36,0)
      plank(ib,.065,.54,.055,s,.61,-.28,-.13)
      for(let i=0;i<3;i++)plank(bb,.024,.024,.01,s,.59+i*.113,-.179-i*.015)
    }
  }
  bench(129,-73.52,Math.PI)
  bench(116.5,-70.1,Math.PI-.29)
  for(const [m,geos] of buckets){
    const merged=mergeGeometries(geos,false)
    for(const g of geos)g.dispose()
    world.add(new T.Mesh(merged,m))
  }
}
export const leafLength=t=>.174+.086*t
export function litterLeaf(noise,low=false){
  const geo=new T.BufferGeometry(),xyz=[],indices=[],tex=[]
  function pushVert(i,t,w){
    const roll=i*(t-.55)*.073
    xyz.push(w*i+.061*t*t,.27*(t-.46)**2+.032-Math.abs(i)*.022+roll*.66,t-.5)
    tex.push(i,t)
  }
  if(low){
    // 4-triangle diamond leaf preserving midrib V-fold and [-0.5, 0.5] Z span for mobile.
    pushVert(0,0,0)
    for(let i=-1;i<=1;i++)pushVert(i,.48,.21)
    pushVert(0,1,0)
    indices.push(0,1,2, 0,2,3, 1,4,2, 2,4,3)
  }else{
    const rows=[[0,0],[.3,.175],[.64,.21],[1,0]]
    pushVert(0,rows[0][0],rows[0][1])
    for(let r=1;r<rows.length-1;r++){
      const [t,w]=rows[r]
      for(let i=-1;i<=1;i++)pushVert(i,t,w)
    }
    pushVert(0,rows[rows.length-1][0],rows[rows.length-1][1])
    // 8-triangle pointed curled blade preserving midrib V-fold and [-0.5, 0.5] Z span.
    indices.push(0,1,2, 0,2,3)
    indices.push(1,4,5, 1,5,2, 2,5,6, 2,6,3)
    indices.push(4,7,5, 5,7,6)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,roughness:.83})
  const edge=uv().x.abs()
  const vein=edge.smoothstep(.02,.087).oneMinus().add(sin(uv().y.sub(edge.mul(.174)).mul(41)).smoothstep(.91,1).mul(.26))
  const spots=texture(noise,uv().mul(.57)).r
  mat.colorNode=vec3(spots.mul(1.18).add(.38)).mul(edge.mul(-.29).add(1)).add(vec3(.47,.52,.18).mul(vein))
  leafLight(mat,1.2)
  return {geo,mat}
}
function receipt(anisotropy=8){
  const geo=new T.PlaneGeometry(1,1,3,2),p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    const crease=Math.abs(y-.27*x+.045)
    p.setZ(i,.001+.004*Math.exp(-crease*25)+.041*Math.max(0,x+y-.56)+.018*Math.max(0,-x-.24))
    if(y===-.5)p.setY(i,y+.029*Math.sin(47*x))
  }
  geo.computeVertexNormals()
  const canvas=document.createElement('canvas')
  canvas.width=192
  canvas.height=128
  const ctx=canvas.getContext('2d'),rnd=random(263)
  ctx.fillStyle='#efe9d8'
  ctx.fillRect(0,0,192,128)
  ctx.fillStyle='#6b6259'
  ctx.fillRect(16,12,47,7)
  ctx.fillRect(16,25,158,1)
  for(let y=32;y<100;y+=8){
    for(let x=17,end=48+rnd()*70;x<end;x+=6)ctx.fillRect(x,y,2+3*rnd(),4)
    ctx.fillRect(143,y,29*rnd(),4)
  }
  for(let x=17;x<89;x+=3)ctx.fillRect(x,106,1+rnd(),12)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=anisotropy
  return {geo,mat:new T.MeshStandardMaterial({map,roughness:.91,side:T.DoubleSide})}
}
export function landscape(scene,space,data,winter,camera,quality){
  const isLow=quality?.id==='low'
  const litterScale=isLow?Math.min(quality?.litterScale??.15,.15):(quality?.litterScale??1)
  const allowRolling=!isLow&&quality?.rollingLeaves!==false
  const rollingDistSq=(quality?.rollingDist??56)**2
  const rnd=random(9063),tmp=new T.Object3D(),paint=new T.Color()
  const CHUNK_SIZE=isLow?160:96,LITTER_DIST=isLow?40:64,staticChunks=[]
  function batch(geo,n,material=new T.MeshStandardMaterial({side:T.DoubleSide}),chunkSize=CHUNK_SIZE){
    const cells=new Map()
    let total=0
    const add=(x,y,z,w,h,d,c,rx=0,rz=0)=>{
      if(total>=n)return
      total++
      const key=`${Math.floor(x/chunkSize)},${Math.floor(z/chunkSize)}`
      let list=cells.get(key)
      if(!list){list=[];cells.set(key,list)}
      list.push(x,y,z,w,h,d,c,rx,rnd()*Math.PI*2,rz,.56+rnd()*.65)
    }
    add.flush=()=>{
      for(const list of cells.values()){
        const count=list.length/11
        const mesh=new T.InstancedMesh(geo,material,count)
        for(let i=0,k=0;i<count;i++,k+=11){
          tmp.position.set(list[k],list[k+1],list[k+2])
          tmp.rotation.set(list[k+7],list[k+8],list[k+9],'YXZ')
          tmp.scale.set(list[k+3],list[k+4],list[k+5])
          tmp.updateMatrix()
          mesh.setMatrixAt(i,tmp.matrix)
          mesh.setColorAt(i,paint.setHex(list[k+6]).multiplyScalar(list[k+10]))
        }
        mesh.count=count
        mesh.computeBoundingSphere()
        mesh.receiveShadow=true
        mesh.castShadow=false
        mesh.layers.set(5)
        scene.add(mesh)
        const s=mesh.boundingSphere
        staticChunks.push({mesh,cx:s.center.x,cy:s.center.y,cz:s.center.z,maxDistSq:(LITTER_DIST+s.radius)**2,vis:true})
      }
      cells.clear()
    }
    return add
  }
  const sharedLeaf=litterLeaf(space.noise,isLow)
  const {geo:leafGeo,mat:dry}=sharedLeaf
  const slip=receipt(quality?.anisotropy??8)
  dry.name='路面 · 卷边落叶'
  const leaf=batch(leafGeo,Math.max(1000,Math.round(46000*litterScale)),dry,CHUNK_SIZE)
  const paper=batch(slip.geo,isLow?0:Math.max(64,Math.round(520*litterScale)),slip.mat,1000)
  const can=batch(new T.CylinderGeometry(.031,.032,.118,10),isLow?0:Math.max(24,Math.round(125*litterScale)),new T.MeshStandardMaterial({metalness:.68,roughness:.33}),1000)
  const loose=space.loose=[],mobile=random(13971)
  const colors=[0xcb8942,0xa15f30,0xba9744,0xe3bc60,0x858033,0x966334]
  function scatter(x,z,litter=false){
    if(litterScale<1&&rnd()>litterScale)return
    const h=space.floor(x,z,1.28,1.65)
    if(!h||Math.abs(h.face.normal.y)<.94||(!roads.test(h.surface)&&!(litter&&/grass|soil|paver|concrete|tree-pit/.test(h.surface))))return
    const y=h.point.y+.004
    const w=.065+rnd()*.11
    if(!litter&&rnd()<.006)can(x,y+.024,z,1,1,1,rnd()<.5?0xba4033:0xe4e3ca,Math.PI/2)
    else if(!litter&&rnd()<.018)paper(x,y-.005,z,w+.03,.076,1,rnd()<.5?0xe0dcc5:0xbac3bc,-Math.PI/2)
    else{
      const size=leafLength(rnd())
      const tint=colors[Math.floor(rnd()*colors.length)]
      if(allowRolling&&mobile()<.083)loose.push({x,y,z,size,tint,yaw:mobile()*6.28,seed:mobile()*6.28,speed:0,fx:x,fz:z})
      else leaf(x,y,z,size,size,size,tint)
    }
  }
  for(const r of data.roads){
    const points=r.points
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],u=points[i][0]-x,v=points[i][1]-z,len=Math.hypot(u,v)
      for(let j=0;j<len*4.5;j++){
        const along=rnd(),across=(rnd()-.5)*(r.width||7)
        scatter(x+u*along+v/len*across,z+v*along-u/len*across)
      }
    }
  }
  for(const tree of data.plants)for(let j=0;j<32;j++)scatter(tree.position[0]+rnd()*8-4,tree.position[1]+rnd()*8-4)
  for(let i=0;i<1250;i++)scatter(100+rnd()*49,-84+rnd()*14)
  // Replace miniature road decals at their original sites. Concentrate
  // extra leaves against kerbs and under canopies, not in a uniform grid.
  for(const [x,z] of space.groundLeaves)scatter(x,z)
  for(const {min,max} of space.wood.shrubs)for(let i=0;i<16;i++){
    const a=rnd()*Math.PI*2,r=.41+rnd()*.29
    scatter((min.x+max.x)/2+Math.cos(a)*r*(max.x-min.x),(min.z+max.z)/2+Math.sin(a)*r*(max.z-min.z),true)
  }
  for(const [x,,z] of space.sites)for(let i=0;i<36;i++){
    const a=rnd()*6.283,r=.75+2.8*rnd()
    scatter(x+Math.cos(a)*r,z+Math.sin(a)*r)
  }
  for(let i=0;i<94;i++){
    const x=103+44*rnd(),z=rnd()<.5?-74.44:-80.42
    for(let k=0;k<6;k++)scatter(x+rnd()*1.14,z+(rnd()-.5)*.96)
  }
  leaf.flush();paper.flush();can.flush()
  understory(scene,space,winter,wind,wet,litterLeaf,receipt,quality)
  const ground=campusGrass(scene,space,camera,grass,winter?.snow,quality)
  const animate=airborne(scene,space,winter,camera,sharedLeaf,random(286),quality)
  if(winter){
    const bury=winter.snow.smoothstep(.055,.45)
    dry.positionNode=positionLocal.sub(vec3(0,texture(space.noise,positionLocal.xz.mul(.5)).level(0).r.mul(.07).add(.028).mul(bury),0))
  }
  const rolling=allowRolling?new T.InstancedMesh(leafGeo,dry,Math.max(512,loose.length+512)):null
  if(rolling){
    // Compile the instance-colour shader on the loading frame as well.
    // Adding instanceColor after first draw leaves the cached pipeline white.
    rolling.setColorAt(0,paint.setHex(0xb58a3c))
    rolling.count=0
    rolling.visible=false
    space.looseLimit=rolling.instanceMatrix.count
    rolling.name='路缘 · 风吹落叶'
    rolling.frustumCulled=false
    rolling.receiveShadow=true
    rolling.castShadow=false
    rolling.layers.set(5)
    scene.add(rolling)
  }else{
    space.looseLimit=0
  }
  let lastRollCamX=Infinity,lastRollCamZ=Infinity,lastLooseLen=-1
  const nearLoose=[]
  const FLOOR_STEP_SQ=.18*.18
  return (dt,actor)=>{
    ground()
    animate(dt)
    if(actor.fly)feet.value.set(0,-99,0)
    else feet.value.copy(actor.pos)
    const ex=camera.position.x,ey=camera.position.y,ez=camera.position.z
    for(let i=0;i<staticChunks.length;i++){
      const c=staticChunks[i]
      const dx=c.cx-ex,dy=c.cy-ey,dz=c.cz-ez
      const vis=dx*dx+dy*dy+dz*dz<=c.maxDistSq
      if(vis!==c.vis){c.vis=vis;c.mesh.visible=vis}
    }
    if(!rolling)return
    const cover=winter?.snow.value??0
    const t=airTime.value
    const camMoved=(ex-lastRollCamX)**2+(ez-lastRollCamZ)**2>=1||loose.length!==lastLooseLen
    if(camMoved){
      lastRollCamX=ex;lastRollCamZ=ez;lastLooseLen=loose.length
      nearLoose.length=0
      const cap=rolling.instanceMatrix.count
      for(let i=0;i<loose.length;i++){
        if(nearLoose.length===cap)break
        const lf=loose[i],dx=lf.x-ex,dz=lf.z-ez
        if(dx*dx+dz*dz<=rollingDistSq)nearLoose.push(lf)
      }
    }
    let anyMoved=false
    for(let i=0;i<nearLoose.length;i++){
      const lf=nearLoose[i]
      const prevSpeed=lf.speed
      const g=gustAt(lf.x,lf.z,t)
      const threshold=.69+.18*Math.sin(lf.seed)+cover*1.45+wet.value*.16
      lf.speed=Math.min(.82,Math.max(0,lf.speed+dt*(g-threshold)*6))
      if(lf.speed>.001){
        const roll=t*7+lf.seed
        const step=lf.speed*dt,swirl=.42*Math.cos(roll*.41)
        const x=lf.x+step*(east+south*swirl),z=lf.z+step*(south-east*swirl)
        const fx=lf.fx??lf.x,fz=lf.fz??lf.z
        if((x-fx)**2+(z-fz)**2>=FLOOR_STEP_SQ){
          const h=space.floor(x,z,lf.y+.21,.4)
          if(h&&h.face.normal.y>.94&&Math.abs(h.point.y-lf.y)<.055){
            lf.x=x;lf.z=z;lf.y=h.point.y+.004;lf.fx=x;lf.fz=z
            lf.yaw+=step*5*Math.sin(lf.seed)
          }else lf.speed=0
        }else{
          lf.x=x;lf.z=z
          lf.yaw+=step*5*Math.sin(lf.seed)
        }
        anyMoved=true
      }else if(prevSpeed>.001){
        anyMoved=true
      }
    }
    if(!camMoved&&!anyMoved)return
    rolling.count=0
    for(let i=0;i<nearLoose.length;i++){
      const lf=nearLoose[i]
      const tilt=lf.speed*Math.sin(t*7+lf.seed)
      tmp.position.set(lf.x,lf.y+Math.abs(tilt)*lf.size*.58,lf.z)
      tmp.rotation.set(tilt,lf.yaw,tilt*.32,'YXZ')
      tmp.scale.setScalar(lf.size)
      tmp.updateMatrix()
      rolling.setMatrixAt(rolling.count,tmp.matrix)
      if(camMoved)rolling.setColorAt(rolling.count,paint.setHex(lf.tint??0xb58a3c))
      rolling.count++
    }
    rolling.visible=rolling.count>0
    if(rolling.visible){
      rolling.instanceMatrix.clearUpdateRanges()
      rolling.instanceMatrix.addUpdateRange(0,rolling.count*16)
      rolling.instanceMatrix.needsUpdate=true
      if(camMoved&&rolling.instanceColor){
        rolling.instanceColor.clearUpdateRanges()
        rolling.instanceColor.addUpdateRange(0,rolling.count*3)
        rolling.instanceColor.needsUpdate=true
      }
    }
  }
}

// Test a swept streak against the animated umbrella panels, not the actor
// bounds. A drop intercepted by fabric stays spent until its next cycle.
const castRain=new T.Raycaster(),hits=[]
export function intercepted(x,y,z,dx,dy,shelters){
  for(const {mesh,tip} of shelters){
    if(y>tip.y+.19||y+dy<tip.y-.49||Math.abs(x-tip.x)>.82+dx||Math.abs(z-tip.z)>.82)continue
    castRain.ray.origin.set(x-dx,y+dy,z)
    castRain.ray.direction.set(dx,-dy,0).normalize()
    castRain.far=Math.hypot(dx,dy)
    hits.length=0
    castRain.intersectObject(mesh,false,hits)
    if(hits.length)return true
  }
  return false
}

// Same XYZ rotation (0, azimuth, atan(drift / speed)) and uniform scale
// as a composed Object3D. Reuse each streak's fixed azimuth.
export function streak(matrix,x,y,z,drop,drift){
  const scale=drop.v/13
  const length=Math.sqrt(drift*drift+drop.v*drop.v)
  const c=scale*drop.v/length,s=scale*drift/length
  const {sin,cos}=drop
  matrix.set(cos*c,-cos*s,sin*scale,x-drift*.009,
             s,c,0,y+drop.v*.009,
             -sin*c,sin*s,cos*scale,z,
             0,0,0,1)
}

export function rainfall(scene,space,quality){
  const isLow=quality?.id==='low',gpuRipples=!!quality?.gpuRipples
  const r=random(122),N=Math.max(64,Math.round((quality?.rainCount??7000)*(isLow?.4:1))),matrix=new T.Matrix4()
  const rainMat=new T.MeshBasicNodeMaterial({color:0xd8e5f1,transparent:true,depthWrite:false,side:T.DoubleSide})
  const fade=positionWorld.sub(cameraPosition).length().smoothstep(.48,1.75)
  rainMat.opacityNode=uv().y.mul(3.14159).sin().mul(.32).mul(fade)
  const drops=new T.InstancedMesh(new T.PlaneGeometry(.008,.24),rainMat,N)
  scene.add(drops)
  drops.frustumCulled=false
  const list=Array.from({length:N},(_,i)=>({x:32*r(),z:32*r(),y:21*r(),v:10+r()*6,sin:Math.sin(i),cos:Math.cos(i)}))
  const splash=[],shelters=[],tipPool=[]
  return (dt,eye,intensity,walkers=[])=>{
    const count=intensity>.005?Math.floor(N*intensity):0
    if(!count&&!splash.length){drops.visible=false;drops.count=0;return}
    shelters.length=0
    if(count){
      let si=0
      for(const {root,fabric,dist} of walkers){
        if(!fabric||!root.visible||dist>27**2)continue
        fabric.updateWorldMatrix(true,false)
        const tip=tipPool[si]||(tipPool[si]=new T.Vector3())
        tip.set(0,.94,0).applyMatrix4(fabric.matrixWorld)
        shelters.push({mesh:fabric,tip})
        si++
      }
    }
    drops.count=0
    const drift=wind.value*1.65
    for(let i=0;i<count;i++){
      const a=list[i]
      a.y-=a.v*dt
      a.x+=dt*drift
      const x=a.x-Math.round((a.x-eye.x)/32)*32,z=a.z-Math.round((a.z-eye.z)/32)*32
      const y=a.y-Math.round((a.y-eye.y-4)/21)*21
      if(!a.hit||y>a.prevY+1||Math.abs(x-a.hit.x)>16||z!==a.hit.z)a.spent=false
      a.prevY=y
      if(!a.hit||Math.abs(x-a.hit.x)>.55||z!==a.hit.z||Math.abs(y-a.hit.y)<1.5){
        const hit=a.hit??={}
        hit.x=x
        hit.z=z
        if(space.raincast)space.raincast(x,z,hit)
        else{
          const floor=space.floor(x,z,65,80)
          hit.y=floor?.point.y??-2
          hit.surface=floor?.surface
        }
      }
      if(!a.spent&&shelters.length&&intercepted(x,y,z,drift*dt,a.v*dt,shelters))a.spent=true
      if(!a.spent&&y<=a.hit.y){
        if(!gpuRipples){
          const age=(a.hit.y-y)/a.v
          if(age<dt&&(a.hit.surface==='lake-water'||roads.test(a.hit.surface))){
            splash.push({x:x-age*drift,y:a.hit.y,z,age:age-dt})
          }
        }
        a.spent=true
      }
      // Extend the trail behind the tip, so it never dips through a roof.
      if(a.spent)continue
      streak(matrix,x,y,z,a,drift)
      drops.setMatrixAt(drops.count++,matrix)
    }
    if(!gpuRipples){
      for(let i=splash.length-1;i>=0;i--){
        const s=splash[i]
        s.age+=dt
        if(s.age>.52){splash[i]=splash[splash.length-1];splash.pop()}
      }
      updateRipples(eye,splash)
    }
    drops.visible=drops.count>0
    if(drops.visible){
      drops.instanceMatrix.clearUpdateRanges()
      drops.instanceMatrix.addUpdateRange(0,drops.count*16)
      drops.instanceMatrix.needsUpdate=true
    }
  }
}

export function sound(){
  let ctx,out,buffer,rain,enabled=true,nextBird=0
  function noise(hz,gain,loop){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),vol=ctx.createGain()
    filter.frequency.value=hz
    filter.type='lowpass'
    vol.gain.value=gain
    src.buffer=buffer
    src.loop=loop
    src.connect(filter).connect(vol).connect(out)
    src.start(0,Math.random())
    return {src,vol}
  }
  function tone(hz,duration,delay=0,end=hz){
    const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+delay
    o.connect(g).connect(out)
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+duration)
    g.gain.setValueAtTime(0,t)
    g.gain.linearRampToValueAtTime(.036,t+.022)
    g.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.start(t);o.stop(t+duration)
  }
  return {
    start(){
      if(!window.AudioContext)return
      if(ctx){ctx.resume();return}
      ctx=new AudioContext()
      out=ctx.createGain()
      out.gain.value=enabled?.48:0
      out.connect(ctx.destination)
      buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
      const a=buffer.getChannelData(0)
      for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
      noise(390,.092,true)
      rain=noise(5500,.001,true)
    },
    toggle(){enabled=!enabled;if(out)out.gain.value=enabled?.48:0;return enabled},
    step(force,surface){
      if(!ctx)return
      const {vol,src}=noise(grass.test(surface)?1720:810,.92*force,false)
      vol.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.155)
      src.stop(ctx.currentTime+.18)
    },
    stamp(){if(ctx)[523,784,1046].forEach((hz,i)=>tone(hz,.6,i*.12))},
    update(amount,paused){
      if(!ctx)return
      const t=ctx.currentTime
      out.gain.setTargetAtTime(enabled?(paused?.15:.48):0,t,.15)
      rain.vol.gain.setTargetAtTime(amount*.22+.0001,t,.14)
      if(t>nextBird&&!paused&&amount<.16){
        tone(2450,.18,0,3900)
        tone(3100,.13,.21,2270)
        nextBird=t+5+Math.random()*11
      }
    }
  }
}
