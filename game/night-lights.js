import * as T from 'three/webgpu'
import {vec3} from 'three/tsl'
import {usage} from './afterhours.js'

export const courts=[-5.8,15.2,-40.5,-73,46.8,76]
export function nightPlan(){
  const size=2048
  const map=new T.DataTexture(new Uint8Array(size*size*4),size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  return {bays:new Map(),lamps:[],map}
}

export function illuminate(scene,space,state,plan){
  const sources=[],lookup=new Map()
  const root=new T.Group()
  root.name='平安夜 · 校道与场灯'
  scene.add(root)
  function add(x,y,z,r,power,kind='lamp'){
    sources.push({x,y,z,r,power,kind})
  }
  for(const l of plan.lamps){
    const p=l.bounds.getCenter(new T.Vector3())
    add(p.x,p.y,p.z,p.y*1.55+.72,.55)
  }
  for(const [i,x] of courts.entries())add(x,8.93,i<2?-38.32:-39.62,15,.73,'field')
  const doors=[[119,4.25,-94],[126.5,4.25,-94],[-65.7,3.921,12.2],[-42,3.16,53],[-30,3.16,53]]
  const doorMat=new T.MeshStandardNodeMaterial()
  doorMat.emissiveNode=vec3(3.4,2.1,1.18).mul(state.windows)
  const doorLamps=new T.InstancedMesh(new T.BoxGeometry(1.16,.071,.23),doorMat,doors.length)
  doorLamps.castShadow=false
  const pose=new T.Object3D()
  doors.forEach(([x,y,z],i)=>{
    add(x,y,z,6,.73,'door')
    pose.position.set(x,y,z);pose.updateMatrix()
    doorLamps.setMatrixAt(i,pose.matrix)
  })
  doorLamps.computeBoundingSphere()
  root.add(doorLamps)
  // Static irradiance on the road and snow. Ray-test the imported campus
  // along the light paths to retain tree, post and building silhouettes.
  const {data,width}=plan.map.image
  const origin=new T.Vector3(),dir=new T.Vector3()
  function paint(x,z,r,fn){
    const X=(x+308)*4,Z=(z+248)*4,R=r*4
    for(let j=Math.max(0,Math.floor(Z-R));j<Math.min(width,Z+R);j++){
      for(let i=Math.max(0,Math.floor(X-R));i<Math.min(width,X+R);i++){
        const dx=(i+.5-X)/4,dz=(j+.5-Z)/4
        if(dx*dx+dz*dz>=r*r)continue
        fn(dx,dz,4*(j*width+i))
      }
    }
  }
  for(const b of plan.bays.values()){
    const use=usage(b)
    if(!use||b.level>1)continue
    paint(b.side?b.axis:b.u,b.side?b.u:b.axis,8,(dx,dz,k)=>{
      const d=(b.side?dx:dz)*b.sign,u=b.side?dz:dx
      if(d<0)return
      const blur=.21+d*.117
      const a=1-T.MathUtils.smoothstep(Math.abs(u),b.w*.5-blur,b.w*.5+blur)
      const bar=.54+.46*T.MathUtils.smoothstep(Math.abs(u),0,blur)
      const fall=1-T.MathUtils.smoothstep(d,1,6+b.level)
      data[k+2]=Math.min(255,data[k+2]+a*bar*fall*(b.level?39:122))
    })
  }
  for(const l of sources){
    const {x,y,z,r,power,kind}=l
    const field=kind==='field'
    for(let i=Math.floor((x-r)/16);i<=Math.floor((x+r)/16);i++)
      for(let j=Math.floor((z-r)/16);j<=Math.floor((z+r)/16);j++){
        const key=i*128+j
        if(!lookup.has(key))lookup.set(key,[])
        lookup.get(key).push(l)
      }
    paint(x,z,r,(dx,dz,k)=>{
      const dist=Math.hypot(dx,dz)
      const angle=field?T.MathUtils.smoothstep(-dz,-3,4):1
      const reach=1-T.MathUtils.smoothstep(dist,r*.33,r)
      const energy=power*angle*reach/(1+dist*dist/(y*y))
      if(energy<.004)return
      const ground=space.floor(x+dx,z+dz,1.65,4)
      const h=ground?.point.y??.12
      origin.set(x+dx,h+.12,z+dz)
      dir.set(-dx,y-h-.12,-dz)
      const path=dir.length()
      const hit=space.cast(origin,dir.normalize(),path-(field?.69:.77))
      const channel=k+(field?1:0)
      data[channel]=Math.min(255,data[channel]+255*energy*(hit && hit.point.y>h+.15 ? .13 : 1))
    })
  }
  // Reuse the old spill sampler, preserving the measured light field in alpha.
  const side=state.light.size
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    data[4*(j*width+i)+3]=state.light.data[Math.floor(j*side/width)*side+Math.floor(i*side/width)]
  }
  plan.map.needsUpdate=true
  state.light.beam=(x,y,z)=>{
    const near=lookup.get(Math.floor(x/16)*128+Math.floor(z/16))
    let value=0
    if(near)for(const l of near){
      const d=l.y-y
      if(d<-.4||d>l.r)continue
      const radius=.64+Math.max(0,d)*.97
      const dx=x-l.x,dz=z-l.z+(l.kind==='field'?d*.45:0)
      value+=Math.max(0,1-(dx*dx+dz*dz)/(radius*radius))**2*l.power*3/(1+d*d*.047)
    }
    return value
  }
  // Keep the single dynamic directional shadow atlas. Local occlusion is baked above.
  const keys=[]
  for(const [x,y,z,to,power] of [[-5.8,8.8,-38.4,-49,145],[15.2,8.8,-38.4,-49,145],[122.8,4.25,-93.9,-90,32]]){
    const spot=new T.SpotLight(x>100?0xffd093:0xfff1d1,0,25,.84,.75,2)
    spot.position.set(x,y,z);spot.target.position.set(x,0,to)
    spot.castShadow=false
    spot.visible=false

    root.add(spot,spot.target);keys.push([spot,power])
  }
  root.userData.sources=sources
  return ()=>{
    for(const [spot,power] of keys){
      spot.intensity=power*state.windows.value
      spot.visible=spot.intensity>0
    }
  }
}
