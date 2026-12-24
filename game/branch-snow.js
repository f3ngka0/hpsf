import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {attribute,positionLocal,vec3} from 'three/tsl'
import {bough,needleTexture} from './spruce.js'
import {bendWind,gustAt,dx,dz,airTime} from './breeze.js'

// Same profiles and random stream as buildHeroRoyalPalm in east-corridor.
// Keep rachis positions and the existing trunks, replace flat pairs of quads.
const profiles=[
    [137.45,-72.04,15.25,0.31,-0.31,-0.44,3.30,3.10,34,0.15],
    [131.84,-72.19,16.32,0.35, 0.23,-0.36,3.65,3.48,38,0.74],
    [125.60,-71.97,16.88,0.36,-0.15,-0.25,3.25,2.73,32,1.50],
    [119.12,-72.11,15.94,0.34, 0.21,-0.41,3.56,3.40,36,2.44],
    [112.38,-72.02,16.53,0.35,-0.18,-0.23,3.32,3.05,35,1.87],
    [105.83,-72.16,15.42,0.39, 0.34,-0.33,3.73,3.61,39,0.48],
    [110.8,-82.67,16.60,0.34,-0.35,0.15,3.14,3.10,34,0.42],
    [116.4,-82.57,17.22,0.32, 0.16,0.38,3.53,3.41,36,1.27],
    [133.2,-82.48,15.86,0.33,-0.16,0.08,3.41,2.61,37,2.18],
    [138.2,-82.59,16.74,0.36, 0.56,0.21,3.48,3.65,40,0.86],
]
function stream(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

export function palmCrown(index,anchors=[],lod=1){
  const [x,z,h,,dx,dz,span,drop,count,azimuth]=profiles[index]
  const rng=stream(101*(index+1)),detail=stream(784+index)
  const pos=[],color=[],frond=[],faces=[]
  const palette=[0x779242,0x497033,0x30552e].map(c=>new T.Color(c))
  const mobile=lod<=.5,coarse=!mobile&&lod<=.55,simple=lod<.95
  const segs=mobile?6:coarse?8:simple?Math.max(10,Math.round(8+14*lod)):23
  const rSides=mobile||coarse?3:simple?4:6
  const leafRows=mobile||coarse?1:simple?2:4
  const kStep=mobile?2:1
  const anchorK=Math.round(segs*17/23)
  for(let i=0;i<count;i++){
    const age=i/(count-1),a=azimuth+i*2.39996+.22*rng()
    const ca=Math.cos(a),sa=Math.sin(a)
    const length=span*(.45+.55*Math.sin(2.2*age))*(.91+.17*rng())
    const fall=drop*age**1.6*(.83+.3*rng()),bend=(rng()-.5)*span*.32
    const tint=palette[Math.min(2,Math.floor((age*.8+rng()*.2)*3))]
    const arch=2.48*(1-.89*age),phase=detail()*6.28
    const base=h+(index<6?.15:.32)-1.72+(.1-age)*.54
    function point(t){
      return [x+dx+ca*length*t-sa*bend*t*t,base+arch*Math.sin(2.2*t)-fall*t*t,z+dz+sa*length*t+ca*bend*t*t]
    }
    function vertex(p,t,extra,cap,hold,light){
      pos.push(...p)
      color.push(tint.r*light,tint.g*light,tint.b*light)
      frond.push(t*t*(.28+.16*age)+extra,phase,cap,hold)
    }
    function join(stride){
      const k=pos.length/3-1
      faces.push(k-stride-1,k-1,k,k-stride-1,k,k-stride)
    }
    for(let k=0;k<=segs;k++){
      const t=k/segs,p=point(t),r=.035*(1-.86*t)
      const snow=r*(.82+detail())*(1-age*.55)
      for(let j=0;j<=rSides;j++){
        const angle=j*Math.PI*2/rSides,w=Math.cos(angle)*r,u=Math.sin(angle)
        vertex([p[0]-sa*w,p[1]+u*r,p[2]+ca*w],t,0,Math.max(0,u)*snow,u*.36-.1,1.48)
        if(k&&j)join(rSides+1)
      }
      if(anchors&&k===anchorK&&i%7===2)anchors.push([...p,t*t*(.28+.16*age),phase])
    }
    const startK=Math.max(1,Math.round(segs*2/23))
    for(let k=startK;k<=segs;k+=kStep)for(const sign of [-1,1]){
      const t=k/segs,size=.83*(.4+.64*Math.sin(t*Math.PI))*(.84+.26*rng())
      const down=.27+.72*age+.12*rng(),roll=(detail()-.5)*1.36
      const hold=detail()*.26-.1-age*.1,light=.76+detail()*.44
      for(let l=0;l<=leafRows;l++){
        const u=l/leafRows,v=t-.5/segs,root=point(v)
        const width=(.51+.61*Math.sin(u*3.6))*(1-.92*u**4)*(.036+.026*length/3)*(mobile?2:coarse?1.65:simple?1.35:1)
        for(let j=-1;j<=1;j++){
          const w=width*j,f=size*.62*u+w,s=sign*(size*.74*u-w*.47)
          const y=size*(.135*Math.sin(u*3.14)-down*u**1.6)+roll*w+(j===0?.011*(1-u):0)
          vertex([root[0]+ca*f-sa*s,root[1]+y,root[2]+sa*f+ca*s],v,.135*size*u*u,
            j===0?.012*(1-u):0,hold-u*.28-Math.abs(j)*.09,light*(j===0?1.27:1))
          if(l&&j>-1)join(3)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,n] of [['position',pos,3],['color',color,3],['frond',frond,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,n))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Reproduce the actual whorl angles and branch lengths of stage-landmark-pine.
export function whorls(){
  const rng=stream(6201),out=[]
  for(let tier=0;tier<20;tier++){
    const f=tier/19,r=((1-f*.89)*2.68+.33)*(.96+.12*Math.sin(tier*1.8))
    const count=Math.round(9-f*4)
    for(let b=0;b<count;b++){
      const angle=tier*.72+b/count*Math.PI*2+(rng()-.5)*.25
      const length=r*(.58+rng()*.28)+(.72-f*.38)*(.85+rng()*.32)*1.46
      out.push({angle,length,y:3+f*15.9,tilt:.24+(rng()-.5)*.16})
    }
  }
  return out
}

// Compact, full-silhouette palm crown matching the original GLB palm-frond-* style
// (~360 tris/tree vs ~15,000 tris for procedural pinnae) used for placeholder trunks in coarseFlora mode.
function coarsePalmCrown(rngSeed=421){
  const rng=stream(rngSeed)
  const pos=[],color=[],frond=[],faces=[]
  const palette=[0x6d913c,0x497131,0x315429].map(c=>new T.Color(c))
  const count=22,segs=4
  for(let i=0;i<count;i++){
    const layer=i<6?0:i<14?1:2
    const age=layer/2*.85+rng()*.15
    const a=i*2.39996+(rng()-.5)*.28
    const ca=Math.cos(a),sa=Math.sin(a)
    const span=(layer===0?2.6:layer===1?3.45:3.15)*(.88+rng()*.2)
    const arch=layer===0?1.9:layer===1?1.05:.35
    const drop=layer===0?.75:layer===1?1.85:2.55
    const baseY=.22-layer*.26
    const bend=(rng()-.5)*.38
    const tint=palette[layer]
    const phase=rng()*6.28
    const light=.88+rng()*.24
    const baseIdx=pos.length/3
    for(let k=0;k<=segs;k++){
      const t=k/segs
      const dist=span*t
      const cx=ca*dist-sa*bend*t*t
      const cz=sa*dist+ca*bend*t*t
      const cy=baseY+arch*Math.sin(t*Math.PI*.82)-drop*t*t
      const w=(.14+.62*Math.sin(t*Math.PI*.88))*(t===segs?.22:1)*(layer===0?.85:1)
      const droop=.06+.22*Math.sin(t*Math.PI)
      for(let j=-1;j<=1;j++){
        const off=j*w
        const px=cx-sa*off,pz=cz+ca*off
        const py=cy-(j===0?-.05:droop)
        pos.push(px,py,pz)
        const shade=light*(j===0?1.12:.92)*(0.78+0.26*t)
        color.push(tint.r*shade,tint.g*shade,tint.b*shade)
        frond.push(t*t*(.22+.14*age),phase,j===0?.015*(1-t):0,-.1)
      }
      if(k>0){
        const r0=baseIdx+(k-1)*3,r1=baseIdx+k*3
        faces.push(r0,r0+1,r1, r0+1,r1+1,r1, r0+1,r0+2,r1+1, r0+2,r1+2,r1+1)
      }
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,n] of [['position',pos,3],['color',color,3],['frond',frond,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,n))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export function branchSnow(scene,{snow,flakes},coat,sites=[],rain=false,quality){
  const detail=quality?.floraDetail??1
  const coarse=!!quality?.coarseFlora
  const castPalmShadow=quality?.id!=='low'
  const anchors=[],mat=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide})
  const f=attribute('frond','vec4')
  mat.positionNode=positionLocal.add(vec3(0,f.z.sub(f.x).mul(snow),0))
    .add(bendWind('frond',f.x.mul(.49)))
  leafLight(mat,.32)
  coat(mat,'palm')
  function plant(mesh,name,shadow=true){
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    mesh.name=name
    scene.add(mesh)
  }
  if(!coarse){
    const eastCrowns=profiles.map((_,i)=>palmCrown(i,anchors,detail))
    const mergedEast=mergeGeometries(eastCrowns)
    if(mergedEast){
      eastCrowns.forEach(g=>g.dispose())
      plant(new T.Mesh(mergedEast,mat),'东廊 · 王棕',castPalmShadow)
    }else{
      eastCrowns.forEach((g,i)=>plant(new T.Mesh(g,mat),'东廊 · 王棕 '+i,castPalmShadow))
    }
  }
  // Three shared ages retain the scale, handedness and hue variation of
  // the East Hall palms. Cluster into 160m spatial cells so off-screen rows
  // frustum-cull cleanly. In coarseFlora mode use compact frond fans matching
  // the preserved GLB palm crowns for placeholder trunks.
  const rngPalm=stream(421),pose=new T.Object3D()
  const sharedLod=detail<=.85?.45:detail
  const sharedShadow=detail>=.9
  const variants=coarse?[0]:[0,2,6]
  for(const [variant,id] of variants.entries()){
    const subset=coarse?sites:sites.filter((_,i)=>i%3===variant)
    if(!subset.length)continue
    const [x,z,h,,dx,dz,r]=profiles[id]
    const g=coarse?coarsePalmCrown(421+id):palmCrown(id,null,sharedLod)
    if(!coarse)g.translate(-x-dx,1.72-h-(id<6?.15:.32),-z-dz)
    const cells=new Map()
    for(const site of subset){
      const key=`${Math.floor(site[0]/160)},${Math.floor(site[2]/160)}`
      let list=cells.get(key)
      if(!list){list=[];cells.set(key,list)}
      list.push(site)
    }
    let cellIdx=0
    for(const list of cells.values()){
      const row=new T.InstancedMesh(g,mat,list.length)
      list.forEach(([sx,sy,sz],i)=>{
        const size=coarse?(.92+rngPalm()*.22):(Math.min(3.46,1.54+sy*.117)*(.9+rngPalm()*.14)/r)
        pose.position.set(sx,sy,sz)
        pose.rotation.set(0,rngPalm()*6.283,0)
        pose.scale.set(size,size*(.78+rngPalm()*.24),size)
        pose.updateMatrix()
        row.setMatrixAt(i,pose.matrix)
      })
      row.computeBoundingSphere()
      plant(row,`校园 · 共享王棕 ${variant}-${cellIdx++}`,coarse?castPalmShadow&&quality?.id==='high':sharedShadow)
    }
  }
  if(rain)return ()=>{}
  const needles=new T.MeshStandardNodeMaterial({map:needleTexture(stream(593)),alphaTest:.38,
    vertexColors:true,side:T.DoubleSide,roughness:.92})
  const mantle=attribute('mantle','vec4'),rng=stream(18371)
  const branches=whorls(),o=new T.Object3D()
  for(let b=0;b<6;b++){
    const len=[1.25,2.15,3.15][b%3]
    const {geometry}=bough(len,b<3?.53:.81,rng,true,detail)
    const data=geometry.attributes.position,flex=[]
    for(let i=0;i<data.count;i++)flex.push((data.getZ(i)/len)**2*len)
    geometry.setAttribute('reach',new T.Float32BufferAttribute(flex,1))
    const chosen=branches.filter(({length},i)=>(length<1.65?0:length<2.55?1:2)+i%2*3===b)
    const mesh=new T.InstancedMesh(geometry,needles,chosen.length)
    chosen.forEach(({angle,y,length,tilt},i)=>{
      o.position.set(-11.2,y,-33.6)
      o.rotation.set(-Math.atan2(tilt+.12*len,length),Math.PI/2-angle,0,'YXZ')
      o.scale.set(.77,.83,length/len)
      o.updateMatrix()
      mesh.setMatrixAt(i,o.matrix)
    })
    mesh.computeBoundingSphere()
    plant(mesh,'舞台 · 南洋杉轮生枝 '+b,detail>=.7)
  }
  const reach=attribute('reach','float')
  needles.positionNode=positionLocal.add(mantle.xyz.mul(snow))
    .add(vec3(0,snow.mul(-.075).add(.05),0).mul(reach))
    .add(bendWind('frond',reach.mul(.055)))
  leafLight(needles)
  coat(needles,'pine')
  const release=shedding(scene,anchors,snow,flakes)
  return dt=>release(airTime.value,dt)
}

// Short, staggered bursts from loaded rachises as they spring up.
function shedding(scene,anchors,snow,flakes){
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({color:0xeff7ff}),anchors.length*12)
  mesh.name='王棕 · 抖落的雪粒'
  mesh.frustumCulled=false
  scene.add(mesh)
  const rng=stream(81),o=new T.Object3D()
  const grains=Array.from({length:12},()=>[rng()*.15,rng()-.2,rng()-.5,.006+rng()*.019])
  const bursts=new Map()
  return (elapsed,dt)=>{
    let n=0
    if(snow.value<=.42||flakes.value<=0)bursts.clear()
    else for(const [x,y,z,sag,phase] of anchors){
      const gust=gustAt(x,z,elapsed)
      if(gust>.76+.08*Math.sin(phase*12)&&elapsed-(bursts.get(x)??-20)>12)bursts.set(x,elapsed-dt)
      const t=elapsed-(bursts.get(x)??-20)
      if(t>1.4)continue
      for(const [delay,vx,vz,r] of grains){
        const u=t-delay
        if(u<0||u>1.24)continue
        o.position.set(x+dx*(.09+u*.54)+vx*u*.53,y-sag*snow.value-3.7*u*u,z+dz*(.09+u*.54)+vz*u*.53)
        o.scale.setScalar(r*(1-u/1.24)*snow.value)
        o.updateMatrix()
        mesh.setMatrixAt(n++,o.matrix)
      }
    }
    mesh.visible=n>0
    mesh.count=n
    if(n)mesh.instanceMatrix.needsUpdate=true
  }
}
