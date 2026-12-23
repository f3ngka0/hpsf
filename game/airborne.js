import * as T from 'three/webgpu'
import {dx,dz,airTime,gustAt,strength} from './breeze.js'

// Integrate unit tangents along each weft. Even when the cloth folds
// deeply the fly cannot stretch, and every point on the hoist stays fixed.
export function flagShape(geo,t){
  const {position:p}=geo.attributes,{widthSegments:n,heightSegments:m}=geo.parameters
  const gust=gustAt(-13.6,-37.2,t),pressure=Math.min(1,gust*Math.sqrt(strength.value/.29))
  for(let j=0;j<=m;j++){
    const v=j/m
    let x=-13.66,y=18.8-1.6*v,z=-37.2
    p.setXYZ(j*(n+1),x,y,z)
    for(let i=1;i<=n;i++){
      const u=i/n
      const phase=8.7*u-5.6*t+.63*v+.53*Math.sin(2.4*t-2.7*u)
      const yaw=(.39+.32*pressure)*Math.sin(phase)+.24*u*Math.sin(phase*2.15-v*2)
        +.13*Math.sin(1.56*t)+.18*(v-.5)
      const tilt=-.59*(1-pressure)*u+.12*u*Math.cos(phase-.62)+.045*Math.sin(3*phase)
      const length=2.4/n,run=length*Math.cos(tilt)
      x+=run*(dx*Math.cos(yaw)-dz*Math.sin(yaw))
      z+=run*(dz*Math.cos(yaw)+dx*Math.sin(yaw))
      y+=length*Math.sin(tilt)
      p.setXYZ(j*(n+1)+i,x,y,z)
    }
  }
  p.needsUpdate=true
  geo.computeVertexNormals()
}

function flag(scene,map){
  if(!map)return ()=>{}
  const geo=new T.PlaneGeometry(2.4,1.6,32,12)
  // GLTF image orientation is top-left.
  const uv=geo.attributes.uv
  if(!map.flipY)for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i))
  const cloth=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.88,side:T.DoubleSide}))
  cloth.name='升旗台 · 风中旗帜'
  cloth.castShadow=cloth.receiveShadow=true
  geo.boundingSphere=new T.Sphere(new T.Vector3(-13.6,18,-37.2),3.6)
  scene.add(cloth)
  flagShape(geo,0)
  return t=>flagShape(geo,t)
}

export function airborne(scene,space,winter,camera,litter,rng,quality){
  const isLow=quality?.id==='low'
  const airMul=isLow?.35:1
  const scale=(quality?.litterScale??1)*airMul
  const animateFlag=flag(scene,space.flagMap)
  const pose=new T.Object3D(),color=new T.Color()
  function batch(name,geo,mat,limit){
    const obj=new T.InstancedMesh(geo,mat,limit)
    obj.count=0
    obj.name=name
    obj.frustumCulled=false
    obj.receiveShadow=true
    scene.add(obj)
    return obj
  }
  const leaves=batch('树冠 · 离枝枯叶',litter.geo,litter.mat,Math.max(isLow?16:64,Math.round(512*scale)))
  leaves.setColorAt(0,color.setHex(0xa16d26))
  leaves.castShadow=!isLow&&scale>=.5
  const snow=batch('树冠 · 风落粉雪',new T.IcosahedronGeometry(1),new T.MeshStandardMaterial({color:0xf5faff}),Math.max(isLow?64:256,Math.round(3072*scale)))
  const dustCount=Math.max(isLow?20:60,Math.round(520*scale))
  const dust=batch('斜阳 · 浮尘',new T.CircleGeometry(.5,9),new T.MeshBasicMaterial({
    color:0xffebc7,transparent:true,opacity:.36,depthWrite:false}),dustCount)
  dust.receiveShadow=false
  const motes=Array.from({length:dustCount},()=>[rng()*21,rng()*21,rng()*21,rng()*6.28,.002+rng()*.007])
  const sources=[],moving=[]
  function sampleFloor(x,y,z){
    const h=space.floor(x,z,y+.32,Math.max(4,y+2))
    return h?{y:h.point.y,ny:h.face?.normal?.y??1}:{y:-Infinity,ny:0}
  }
  function stamp(obj,size,tint){
    if(obj.count>=obj.instanceMatrix.count)return
    pose.scale.setScalar(size)
    pose.updateMatrix()
    obj.setMatrixAt(obj.count,pose.matrix)
    if(tint)obj.setColorAt(obj.count,color.setHex(tint))
    obj.count++
  }
  const wrap=n=>n-21*Math.round(n/21)
  let flagAccum=0
  return dt=>{
    const t=airTime.value,cover=winter?.snow.value??0,eye=camera.position
    flagAccum+=dt
    const fdx=eye.x+13.6,fdy=eye.y-18,fdz=eye.z+37.2,flagDistSq=fdx*fdx+fdy*fdy+fdz*fdz
    const flagMaxDistSq=isLow?80*80:135*135
    const flagStep=isLow?.066:(flagDistSq<55*55?.033:.1)
    if(flagDistSq<flagMaxDistSq&&flagAccum>=flagStep){animateFlag(t);flagAccum=0}
    if(!sources.length)for(const p of space.releaseSites??[]){
      sources.push({p,ready:t+rng()*5,threshold:.56+.31*rng()})
    }
    snow.count=leaves.count=dust.count=0
    for(const src of sources){
      const {x,y,z}=src.p
      if(src.ready>t||src.p.distanceToSquared(eye)>65**2)continue
      const g=gustAt(x,z,t)
      if(g<src.threshold)continue
      src.ready=t+9+rng()*16
      const powder=cover>.38
      if(powder&&!winter.flakes.value)continue
      if(rng()>(powder?.32:.19)*airMul)continue
      const count=powder?9+Math.floor(12*rng()):1
      const sx=x+dx*g*.1,sz=z+dz*g*.1
      const fl=sampleFloor(sx,y,sz)
      for(let i=0;i<count;i++)moving.push({x:sx,y,z:sz,age:-rng()*.34,
        powder,size:powder?(.006+rng()*.024)*cover:.15+rng()*.084,
        phase:rng()*6.28,spin:rng()*3+2,vy:rng()*.51,along:rng()*.7,cross:rng()-.5,
        floorX:sx,floorZ:sz,floorY:fl.y,floorNy:fl.ny})
    }
    for(let i=moving.length-1;i>=0;i--){
      const m=moving[i],age=m.age+=dt
      if(age<0)continue
      const g=gustAt(m.x,m.z,t)
      const angle=m.phase+age*m.spin
      if(m.powder){
        m.vy=Math.max(-3.65,m.vy-7.3*dt)
        m.cross*=Math.exp(-dt*.95)
      }else{
        m.vy+=(-1.07+.39*Math.cos(angle*2)-m.vy)*Math.min(1,dt*5)
        m.cross=.78*Math.sin(angle)
      }
      const speed=.16+g*1.21+m.along
      m.x+=dt*(dx*speed+dz*m.cross)
      m.z+=dt*(dz*speed-dx*m.cross)
      m.y+=dt*m.vy
      if((m.x-m.floorX)**2+(m.z-m.floorZ)**2>2.25){
        const fl=sampleFloor(m.x,m.y,m.z)
        m.floorX=m.x;m.floorZ=m.z;m.floorY=fl.y;m.floorNy=fl.ny
      }
      const landed=m.floorY>-1e8&&m.floorY>=m.y-.024
      if(landed||age>(m.powder?2.2:16)||m.y<-.3||m.powder&&(cover<.2||!winter.flakes.value)){
        moving[i]=moving[moving.length-1]
        moving.pop()
        if(landed&&!m.powder&&cover<.23&&m.floorNy>.86&&space.loose.length<space.looseLimit)
          space.loose.push({x:m.x,z:m.z,y:m.floorY+.004,size:m.size,yaw:angle,speed:0,seed:m.phase,fx:m.x,fz:m.z})
        continue
      }
      pose.position.set(m.x,m.y,m.z)
      pose.rotation.set(.85*Math.sin(angle),angle*.7,Math.cos(angle)*.91)
      if(m.powder)stamp(snow,m.size*Math.min(1,age*12,Math.max(0,2.2-age)))
      else stamp(leaves,m.size*Math.min(1,age*7),m.phase>3?0xa16d26:0xc39c3c)
    }
    const sunlit=1-Math.min(1,cover*3+(winter?.flakes.value??0)*.42)
    if(sunlit>0)for(const a of motes){
      const x=wrap(a[0]-eye.x),z=wrap(a[2]-eye.z),y=wrap(a[1]-eye.y)
      const travel=dt*(.11+.73*gustAt(eye.x+x,eye.z+z,t))
      a[0]+=dx*travel;a[2]+=dz*travel;a[1]+=dt*(.11*Math.sin(a[3]+t)-.026)
      const r=Math.hypot(x,y,z)
      if(r>10||r<.6||eye.y+y<.18)continue
      pose.position.set(eye.x+x,eye.y+y,eye.z+z)
      pose.quaternion.copy(camera.quaternion)
      pose.rotateZ(a[3]+t*.6)
      stamp(dust,a[4]*sunlit*Math.min(1,10-r,r-.6)*(.73+.26*Math.sin(t*2+a[3])))
    }
    for(const obj of [leaves,snow,dust]){
      obj.visible=obj.count>0
      if(obj.count){
        obj.instanceMatrix.clearUpdateRanges()
        obj.instanceMatrix.addUpdateRange(0,obj.count*16)
        obj.instanceMatrix.needsUpdate=true
        if(obj.instanceColor){
          obj.instanceColor.clearUpdateRanges()
          obj.instanceColor.addUpdateRange(0,obj.count*3)
          obj.instanceColor.needsUpdate=true
        }
      }
    }
  }
}
