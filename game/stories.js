import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {attribute,positionLocal,positionWorld,uv,vec3,sin} from 'three/tsl'
import {airTime,gustNode} from './breeze.js'
import {litterLeaf} from './life.js'
import {random} from './world.js'

export const storyViews=[
  ['课后 · 球架',[72.41,.61,-10.28],[72.25,.31,-11.77]],
  ['二教 · 走廊窗前',[-50.56,5.57,9.81],[-50.56,5.53,6]],
  ['二教 · 粉笔字',[-50.14,4.98,4.54],[-55.48,5.08,4.54]],
  ['二教 · 木课桌',[-54.77,4.09,4.94],[-50.56,4.21,4.94]],
  ['校道 · 板报',[100.38,1.6,-31.6],[103.3,1.78,-31.63]],
  ['转角 · 南方的雪',[100.8,1.7,-55],[103.3,1.78,-55]],
  ['雨棚 · 停车',[125.03,2.45,-93.45],[126.49,2.18,-96.69]],
  ['雨棚 · 清洁角',[117.95,2.25,-94.26],[118.86,1.79,-96.59]],
  ['东门 · 公告栏',[143.12,1.5,-83.64],[143.12,1.39,-85.5]],
  ['路边 · 扫拢的落叶',[102.94,.87,-31.15],[100.96,.24,-31]]
]
// The two full interiors occupy the second teaching block, facing its
// south access gallery. The training centre is a sealed blue facade.
export const rooms=[{x:-50.56,level:1,light:true},{x:-38.42,level:2,light:false}]

const V=T.Vector3
function place(root,g,m,x,y,z){
  const o=new T.Mesh(g,m)
  o.position.set(x,y,z)
  o.castShadow=false
  o.receiveShadow=true
  root.add(o)
  return o
}
function group(root,name,x,y,z){
  const o=new T.Group()
  o.name=name;o.position.set(x,y,z)
  root.add(o)
  return o
}
function material(color,props={}){return new T.MeshStandardMaterial({color,roughness:.76,...props})}
function box(root,m,x,y,z,w,h,d,r=0){
  return place(root,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z)
}
function rod(root,m,a,b,r,s=r,seg=16){
  const start=new V(...a),v=new V(...b).sub(start),mid=start.addScaledVector(v,.5)
  const o=place(root,new T.CylinderGeometry(s,r,v.length(),seg),m,...mid.toArray())
  o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize())
  return o
}
let sharedCurtainMat
function curtainMaterial(){
  if(sharedCurtainMat)return sharedCurtainMat
  const fabric=new T.MeshStandardNodeMaterial({side:T.DoubleSide,color:0x277573,roughness:1})
  const q=positionLocal,t=uv().y.oneMinus().pow(2),amp=attribute('amp','float')
  const air=gustNode(positionWorld)
  const fold=sin(airTime.mul(2.6).add(q.z.mul(4)).add(q.y.mul(1.84)))
  const sway=air.add(.16).mul(fold).mul(t).mul(amp)
  fabric.positionNode=q.add(vec3(sway,sway.abs().mul(.28),sway.mul(-.54)))
  return sharedCurtainMat=fabric
}
function mergeChildrenByMaterial(root,skip=()=>false){
  const pieces=new Map()
  for(const child of [...root.children]){
    if(!child.isMesh||skip(child))continue
    child.updateMatrix()
    const g=child.geometry.index?child.geometry.toNonIndexed():child.geometry
    g.applyMatrix4(child.matrix)
    if(!pieces.has(child.material))pieces.set(child.material,[])
    pieces.get(child.material).push(g)
    root.remove(child)
  }
  for(const [m,geos] of pieces)place(root,mergeGeometries(geos),m,0,0,0)
}
function tube(root,m,points,r){
  const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
  return place(root,new T.TubeGeometry(path,32,r,8),m,0,0,0)
}
function artwork(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

function classroom(scene,{x,level,light},winter,photos,low=false){
  const y=level*3.55+.135
  const room=group(scene,'二教 · 样板教室',x,y,7.574)
  room.rotation.y=Math.PI/2
  room.scale.set(.844,.886,.9)
  const palette=new Map()
  function paint(c){
    if(!palette.has(c))palette.set(c,material(c,{emissive:c,emissiveIntensity:.08}))
    return palette.get(c)
  }
  const wood=paint(0xae8051),steel=paint(0x526168),white=paint(0xd9dbcf),green=paint(0xcec9bd)
  box(room,paint(0xc2bfb0),3.6,-.05,0,7.2,.1,12)
  box(room,white,3.6,3.88,0,7.2,.1,12)
  for(const s of [-1,1]){
    box(room,white,3.6,1.95,s*6,7.2,3.9,.12)
    box(room,green,3.6,.56,s*5.93,7.2,1.12,.035)
  }
  // Line the three openings from the inside without covering the exterior frame.
  box(room,green,.082,.455,0,.115,.91,12)
  box(room,white,.082,3.686,0,.115,.443,12)
  for(const s of [-1,1]){
    box(room,white,.082,2.19,s*2.215,.115,2.57,1.404)
    box(room,white,.082,2.19,s*5.075,.115,2.57,1.85)
  }
  // A lit corridor through the partially open classroom door.
  for(const [center,width] of [[-5.32,1.36],[1.24,9.52]]){
    box(room,white,7.16,1.95,center,.1,3.9,width)
    box(room,green,7.09,.56,center,.04,1.12,width)
  }
  box(room,white,7.16,3.08,-4.08,.1,1.62,1.15)
  box(room,paint(0xb9af99),8.85,1.93,-4.08,.1,3.86,8)
  box(room,paint(0x587469),8.78,.54,-4.08,.08,1.08,8)
  box(room,wood,8.72,1.11,-4.08,.08,.05,8)
  box(room,wood,7.042,2.276,-4.08,.097,.084,1.28)
  for(const s of [-1,1])box(room,wood,7.042,1.136,-4.08+s*.572,.105,2.27,.081)
  box(room,steel,7.037,2.57,-4.08,.043,.238,.51)
  const number=artwork(340,140,c=>{
    c.fillStyle='#365c62';c.fillRect(0,0,340,140)
    c.fillStyle='#f8f6e5';c.font='bold 101px Arial';c.fillText(light?'203':'301',83,107)
  })
  place(room,new T.PlaneGeometry(.485,.21),material(0xffffff,{map:number,emissiveMap:number,emissive:0x888888}),7.012,2.57,-4.08).rotation.y=-Math.PI/2
  box(room,steel,8,-.04,-4.08,1.7,.08,6)
  const door=group(room,'半开的教室门',7.04,0,-4.64)
  door.rotation.y=light?-.88:-.27
  box(door,paint(0x387695),0,1.115,.55,.06,2.23,1.1)
  rod(door,steel,[-.09,1,.91],[-.09,1,1.04],.021)
  furnish(room,door,paint,light,photos,palette)
  if(!light||!photos){
    const blackboard=artwork(1720,480,c=>{
      c.fillStyle='#21443d';c.fillRect(0,0,1720,480)
      const rng=random(341)
      for(let i=0;i<180;i++){
        c.fillStyle='rgba(220,239,207,.019)'
        c.fillRect(1550*rng(),470*rng(),40+110*rng(),8+18*rng())
      }
      c.fillStyle='#e5e8ce';c.font='46px KaiTi,serif';c.fillText('课后练习',1245,95)
      c.font='35px KaiTi,serif';c.fillText('粉笔字　一页',1248,172)
      c.fillText('明早交到讲台',1248,229)
      c.fillStyle='#ead7a2';c.fillText('值日生记得关窗',1248,410)
      c.fillRect(1246,115,330,2)
      for(let i=0;i<4;i++){
        const x=i*217+100
        c.strokeStyle='rgba(236,232,212,.43)';c.lineWidth=2
        c.strokeRect(x,105,174,174)
        c.setLineDash([6,7]);c.strokeRect(x+87,105,.5,174);c.strokeRect(x,192,174,.5);c.setLineDash([])
        c.fillStyle='#e5e8ce';c.font='133px KaiTi,serif';c.fillText('春风化雨'[i],x+20,246)
      }
    })
    place(room,new T.PlaneGeometry(4.37,1.224),material(0xffffff,{map:blackboard,emissiveMap:blackboard,emissive:0x727272}),3.54,1.78,-5.813)
  }
  for(let i=1;i<12;i++)blockLine(i*.6,0,.003,12)
  for(let i=-9;i<=9;i++)blockLine(3.6,i*.6,7.2,.003)
  function blockLine(x,z,w,d){box(room,steel,x,.0002,z,w,.0004,d)}
  for(const side of [-1,1]){
    for(let i=1;i<24;i++)box(room,paint(0xafa99e),i*.3,.56,side*5.911,.004,1.12,.004)
    for(let i=1;i<4;i++)box(room,paint(0xafa99e),3.6,i*.3,side*5.911,7.2,.004,.004)
  }
  const spill=[]
  if(light&&!low)for(const k of [-3.65,0,3.65]){
    const source=new T.PointLight(0xf5f8ff,0,4.9,2)
    source.position.set(3.54,3.06,k)
    source.visible=false
    room.add(source)
    spill.push(source)
  }
  const lamp=material(0xf8f8f2,{emissive:0xf6f9ff})
  for(const x of [1.09,3.6,6.11])for(const k of [-3.7,0,3.7]){
    box(room,white,x,3.135,k,.174,.047,1.29)
    for(const s of [-1,1]){
      rod(room,lamp,[x+s*.041,3.09,k-.61],[x+s*.041,3.09,k+.61],.021)
      rod(room,steel,[x,3.15,k+s*.53],[x,3.84,k+s*.53],.004)
    }
  }
  const curtainGeos=[]
  for(const offset of [-3.545,0,3.545]){
    const open=offset===0
    const extent=open?1.63:.719
    rod(room,steel,[.21,3.51,offset-extent],[.21,3.51,offset+extent],.018)
    for(const side of [-1,1]){
      const width=open?.61:side<0?.43:.24
      const g=new T.PlaneGeometry(width,2.71,16,10),p=g.attributes.position
      for(let k=0;k<p.count;k++){
        const u=g.attributes.uv.getX(k),v=g.attributes.uv.getY(k)
        p.setXYZ(k,.21+.061*Math.sin(u*34)+.027*Math.sin(u*16+v*3),p.getY(k)+2.15,
          offset+side*(extent-u*width*(1.12-.22*v)))
      }
      g.computeVertexNormals()
      const ng=g.index?g.toNonIndexed():g
      ng.setAttribute('amp',new T.Float32BufferAttribute(new Float32Array(ng.attributes.position.count).fill(open?.21:.034),1))
      curtainGeos.push(ng)
    }
  }
  place(room,mergeGeometries(curtainGeos),curtainMaterial(),0,0,0)
  // Keep the fabric dynamic and batch rigid furniture by finish.
  mergeChildrenByMaterial(room,child=>child.material.isNodeMaterial)
  let lastNight=-1
  return ()=>{
    const n=winter?.night.value??0
    if(n===lastNight)return
    lastNight=n
    const on=light ? .46+.54*n : 0
    lamp.emissiveIntensity=on*1.48
    const lp=light ? n*10.1 : 0
    for(const source of spill){source.intensity=lp;source.visible=lp>0}
    for(const m of palette.values())m.emissiveIntensity=.048+on*.29
  }
}
function courts(scene,winter){
  const root=group(scene,'球架 · 训练结束',72.2,.095,-11.806)
  const paint=c=>{
    const m=new T.MeshStandardNodeMaterial({color:c,roughness:.78})
    winter?.coat(m,'ledge')
    return m
  }
  const seam=paint(0x302524),leather=paint(0xc05c2a)
  const grain=artwork(1024,512,c=>{
    c.fillStyle='#737373';c.fillRect(0,0,1024,512)
    const rng=random(377)
    for(let j=0;j<128;j++)for(let i=0;i<256;i++){
      c.fillStyle=rng()<.12?'#999':'#ddd'
      c.beginPath();c.arc(i*4+(j%2)*2,j*4,1.58,0,Math.PI*2);c.fill()
    }
  })
  grain.colorSpace=T.NoColorSpace
  leather.bumpMap=grain;leather.bumpScale=.0014
  leather.roughness=.88
  const ball=group(root,'篮球',-.387,.12,.08)
  ball.rotation.set(.45,.36,.72)
  place(ball,new T.SphereGeometry(.12,24,16),leather,0,0,0)
  for(const a of [0,Math.PI/2])place(ball,new T.TorusGeometry(.119,.0022,6,36),seam,0,0,0).rotation.y=a
  for(const s of [-1,1]){
    const path=Array.from({length:65},(_,i)=>{
      const a=i*Math.PI/32,lat=s*(.48+.27*Math.cos(2*a))
      return [.119*Math.sin(a)*Math.cos(lat),.119*Math.sin(lat),.119*Math.cos(a)*Math.cos(lat)]
    })
    tube(ball,seam,path,.00215)
  }
  mergeChildrenByMaterial(ball,child=>child.geometry.type==='SphereGeometry')
  const orange=paint(0xe46728),chalk=paint(0xe9e7da)
  for(let j=0;j<3;j++){
    const y=.015*j
    rod(root,orange,[.49,y,-.24],[.49,y+.012,-.24],.114,.114,12)
    const cone=place(root,new T.CylinderGeometry(.028,.106,.064,20,1,true),orange,.49,y+.042,-.24)
    cone.material.side=T.DoubleSide
    place(root,new T.TorusGeometry(.027,.006,6,16),orange,.49,y+.074,-.24).rotation.x=Math.PI/2
  }
  const blue=paint(0x24658a)
  const bottle=group(root,'水壶',.345,0,.128)
  rod(bottle,blue,[0,0,0],[0,.202,0],.042,.039,12)
  rod(bottle,blue,[0,.202,0],[0,.23,0],.039,.025,12)
  rod(bottle,chalk,[0,.23,0],[0,.254,0],.028,.028,12)
  rod(bottle,blue,[0,.254,0],[0,.271,0],.012,.012,10)
  for(const y of [.019,.025,.078,.088,.169])place(bottle,new T.TorusGeometry(.041,.002,5,16),chalk,0,y,0).rotation.x=Math.PI/2
  tube(bottle,blue,[[.022,.24,0],[.047,.24,0],[.057,.224,0],[.039,.181,0]],.004)
  mergeChildrenByMaterial(bottle)
  for(const x of [-.184,.184])for(const z of [-.184,.184])
    place(root,new T.CylinderGeometry(.016,.016,.015,6),seam,x,.133,z)
  mergeChildrenByMaterial(root)
}

function portico(scene){
  const m=material(0x667170,{metalness:.58,roughness:.42}),dark=material(0x252c2b)
  const bike=group(scene,'实训楼 · 停放的单车',126.95,1.44,-96.48)
  for(const [x,y,r] of [[0,0,.096],[-.51,.04,.042]]){
    place(bike,new T.TorusGeometry(r,.009,8,40),m,x,y,.064)
    rod(bike,m,[x,y,-.08],[x,y,.08],.021)
  }
  for(const s of [-1,1]){
    rod(bike,dark,[0,s*.096,.065],[-.51,.04+s*.042,.065],.006)
    rod(bike,m,[0,0,s*.076],[s*.12,s*.09,s*.076],.012)
    box(bike,dark,s*.12,s*.09,s*.13,.081,.021,.126,.006)
    rod(bike,dark,[.36,.87,s*.15],[.36,.87,s*.265],.024)
    rod(bike,m,[-.62,.37,s*.075],[-.51,.04,s*.055],.008)
  }
  box(bike,m,-.52,.38,0,.45,.016,.16,.006)
  tube(bike,dark,[[.36,.86,.14],[.52,.67,.12],[.44,.55,.06],[.54,.21,.03]],.005)
  tube(bike,dark,[[-.41,.27,.09],[-.44,.18,.098],[-.18,.17,.076],[-.22,.32,.07],[-.41,.27,.09]],.014)
  rod(bike,m,[0,0,.04],[-.16,-.32,.21],.013)
  mergeChildrenByMaterial(bike)
  const root=group(scene,'雨棚 · 值日角',118.65,1.12,-96.82)
  const teal=material(0x31695e),rubber=material(0x34403e),sand=material(0xb38b54)
  const bin=group(root,'半开的垃圾桶',.55,0,.36)
  box(bin,teal,0,.395,0,.49,.73,.48,.032)
  box(bin,rubber,0,.764,0,.5,.026,.49,.012)
  for(const s of [-1,1]){
    box(bin,teal,s*.249,.79,0,.023,.074,.51)
    box(bin,teal,0,.79,s*.243,.51,.074,.027)
    rod(bin,dark,[.219*s,.086,-.19],[.272*s,.086,-.19],.086)
  }
  const lid=group(bin,'铰接桶盖',0,.836,-.25)
  lid.rotation.x=-.43
  box(lid,teal,0,0,.255,.56,.052,.55,.018)
  box(lid,rubber,0,.031,.47,.17,.023,.041,.009)
  rod(bin,m,[-.272,.834,-.25],[.272,.834,-.25],.022)
  const tag=artwork(512,244,c=>{
    c.fillStyle='#e5e9d2';c.fillRect(0,0,512,244);c.fillStyle='#26514a'
    c.font='bold 86px Microsoft YaHei';c.fillText('其他垃圾',83,151)
  })
  place(bin,new T.PlaneGeometry(.29,.14),material(0xffffff,{map:tag}),0,.538,.242)
  box(bin,rubber,0,.088,.25,.144,.027,.108,.008)
  for(const x of [-.12,.12])box(bin,teal,x,.272,.243,.022,.24,.014,.005)
  mergeChildrenByMaterial(bin)
  const pail=material(0x567992,{side:T.DoubleSide})
  place(root,new T.CylinderGeometry(.166,.127,.287,20,1,true),pail,-.036,.147,.49)
  rod(root,dark,[-.036,.014,.49],[-.036,.022,.49],.131,.131,12)
  place(root,new T.TorusGeometry(.165,.012,6,20),pail,-.036,.286,.49).rotation.x=Math.PI/2
  tube(root,m,[[-.2,.25,.49],[-.16,.12,.624],[-.035,.093,.658],[.082,.12,.62],[.132,.25,.49]],.005)
  rod(root,sand,[-.38,.14,.29],[-.47,1.54,-.35],.015)
  box(root,teal,-.38,.123,.29,.365,.055,.068,.01)
  const rng=random(192)
  const bristleGeo=new T.CylinderGeometry(.011,.008,1,6)
  const bristles=new T.InstancedMesh(bristleGeo,material(0xffffff),32)
  bristles.castShadow=false;bristles.receiveShadow=true
  const bp=new T.Object3D(),up=new V(0,1,0),cSand=new T.Color(0xb38b54),cRub=new T.Color(0x34403e)
  for(let i=0;i<32;i++){
    const x=-.38+(i-15.5)*.0108
    const a=new V(x,.11,.29),b=new V(x+(x+.38)*.13,.005,.31+rng()*.045)
    const v=b.sub(a),len=v.length()
    bp.position.copy(a).addScaledVector(v,.5)
    bp.quaternion.setFromUnitVectors(up,v.divideScalar(len))
    bp.scale.set(1,len,1);bp.updateMatrix()
    bristles.setMatrixAt(i,bp.matrix)
    bristles.setColorAt(i,i%3?cSand:cRub)
  }
  root.add(bristles)
  rod(root,m,[-.03,.17,.47],[.19,1.57,-.33],.014)
  rod(root,pail,[.162,1.41,-.24],[.19,1.57,-.33],.023)
  const paper=artwork(1500,550,c=>{
    c.fillStyle='#276482';c.fillRect(0,0,1500,550)
    for(let i=0;i<4;i++){
      const x=32+i*367
      c.fillStyle=i===2?'#f1deae':'#f2f0e6';c.fillRect(x,24,336,502)
      c.fillStyle='#a04334';c.font='bold 37px Microsoft YaHei'
      c.fillText(['本周值日安排','实训室开放时间','篮球队训练通知','失物招领'][i],x+32,98)
      c.fillRect(x+30,127,277,3)
      c.fillStyle='#334846';c.font='24px Microsoft YaHei'
      const lines=[
        ['周一、周三  一组','周二、周四  二组','周五  全班大扫除','请将工具放回原处'],
        ['周一至周五','上午  08:00 – 11:40','下午  14:30 – 17:30','请提前登记'],
        ['周四下午四点半','东侧篮球场集合','请带好水壶','训练后归还器材'],
        ['在图书馆拾到','一把蓝色折叠伞','请失主到值班室','核对领取']
      ][i]
      lines.forEach((l,j)=>c.fillText(l,x+32,204+55*j))
      c.fillText('实训楼值班室',x+151,473)
      c.fillStyle='#b9843c';c.fillRect(x+141,19,56,16)
    }
  })
  place(scene,new T.PlaneGeometry(2.88,1.04),material(0xffffff,{map:paper,emissiveMap:paper,emissive:0x555555}),126.23,2.49,-97.204)
}

function sweptLeaves(scene,space,winter){
  const rng=random(580),{geo,mat}=litterLeaf(space.noise)
  const batch=new T.InstancedMesh(geo,mat,108),pose=new T.Object3D()
  batch.name='路沿 · 扫拢的落叶'
  batch.castShadow=false
  batch.receiveShadow=true
  batch.count=0
  for(const [cx,cz] of [[100.92,-31],[100.94,-67.3]])for(let i=0;i<54;i++){
    const a=rng()*6.28,r=rng()**.74
    const x=cx+Math.sin(a)*r*.234,z=cz+Math.cos(a)*r*.63
    const hit=space.floor(x,z,1.2,1.5)
    if(!hit||Math.abs(hit.point.y)>.125||hit.face.normal.y<.92)continue
    pose.position.set(x,hit.point.y+.006+.078*(1-r)*rng(),z)
    pose.scale.setScalar(.146+rng()*.095)
    pose.rotation.set((rng()-.5)*.44,rng()*6.28,(rng()-.5)*.48)
    pose.updateMatrix()
    batch.setMatrixAt(batch.count,pose.matrix)
    batch.setColorAt(batch.count++,new T.Color([0x956028,0xb18234,0x784023,0x8c7329][i%4]))
  }
  if(winter)mat.positionNode=positionLocal.sub(vec3(0,winter.snow.mul(.071),0))
  scene.add(batch)
}

export function campusStories(scene,space,winter,photos,quality){
  const low=(quality??winter?.quality)?.id==='low'
  const lights=rooms.map(room=>classroom(scene,room,winter,photos,low))
  courts(scene,winter)
  portico(scene)
  sweptLeaves(scene,space,winter)
  return ()=>lights.forEach(update=>update())
}

// Coordinates are in the two supplied 2400 × 1600 photos. UV patches share
// the original textures, including the perspective of each individual plank.
function furnish(room,door,paint,light,photos,palette){
  const rng=random(light?145:817),pi=Math.PI
  const wood=paint(0xa76338),rim=paint(0xc78a53),ink=paint(0x22282b),cream=paint(0xe8e3d5),metal=paint(0x746955)
  const paper=photos?.map(map=>{
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    const m=material(0xffffff,{map,emissive:0xffffff,emissiveMap:map})
    // participate in the same day/night fill as the wood
    palette.set(map,m)
    return m
  })
  function patch(id,x,y,z,w,h,[a,b,c,d,e=b,f=d],yaw=0,parent=room){
    if(!paper)return
    const g=new T.PlaneGeometry(w,h)
    const uv=g.attributes.uv
    ;[[a,b],[c,e],[a,d],[c,f]].forEach(([u,v],i)=>uv.setXY(i,u/2400,1-v/1600))
    place(parent,g,paper[id],x,y,z).rotation.y=yaw
  }
  const block=(...args)=>box(room,...args)
  patch(0,-.031,1.115,.55,1.094,2.222,[1860,758,2062,1091,749,1090],-pi/2,door)
  box(door,ink,-.048,1.02,.97,.035,.18,.04)
  const rails=paint(0x675239)
  for(let i=0;i<4;i++){
    const x=1.86+i*1.12
    block(rails,x,1.78,-5.874,1.12,1.38,.113)
    const k=i*267
    if(light)patch(0,x,1.78,-5.814,1.081,1.285,[538+k,695-i*3,788+k,982-i*5,692-i*3,977-i*5])
    block(metal,x-.54,1.78,-5.806,.012,1.32,.022)
  }
  block(rails,3.54,1.085,-5.76,4.54,.045,.19)
  block(rim,2.26,1.13,-5.76,.19,.053,.101)
  rod(room,cream,[3.18,1.12,-5.72],[3.274,1.12,-5.72],.008)
  block(wood,2.08,.49,-4.99,1.36,.98,.56)
  block(rim,2.08,1,-4.99,1.49,.061,.67,.012)
  block(paint(0x959992),2.08,.78,-4.697,1.19,.35,.035)
  for(const x of [1.52,5.56]){
    block(ink,x,2.66,-5.8,.294,.4,.24,.012)
    for(const [y,r] of [[2.61,.097],[2.76,.043]])rod(room,paint(0x161719),[x,y,-5.68],[x,y,-5.666],r)
  }
  tube(room,ink,[[.14,2.5,-5.85],[.65,2.56,-5.86],[1.51,2.62,-5.88]],.007)
  tube(room,ink,[[4.2,1.1,-5.864],[4.38,.94,-5.865],[4.67,1.1,-5.864]],.006)
  block(cream,.84,2.49,-5.79,.2,.28,.1)
  block(paint(0xbcb29a),.46,1,-5.46,.61,2,.52,.048)
  for(let i=0;i<8;i++)block(metal,.46,1.68+.029*i,-5.196,.49,.012,.009)
  for(let i=0;i<2;i++){
    const x=.81+.165*i,y=1.88-.08*i
    for(const [a,b] of [[[x,y],[x+.26,y-.48]],[[x+.26,y-.48],[x+.26,y]],[[x+.26,y],[x,y]]])
      rod(room,rim,[...a,-5.815+i*.04],[...b,-5.815+i*.04],.022)
  }
  rod(room,metal,[2.47,2.79,-5.934],[2.47,2.79,-5.875],.195)
  if(paper){
    const clock=new T.CircleGeometry(.186,64),uv=clock.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,(761+uv.getX(i)*90)/2400,1-(632-uv.getY(i)*90)/1600)
    place(room,clock,paper[0],2.47,2.79,-5.872)
  }
  patch(0,6.29,1.59,-5.884,.878,1.015,[1626,793,1834,1013])
  for(const [x,y] of [[1.94,2.77],[3.01,2.77],[4.05,2.77],[4.46,2.77],[4.88,2.76],[4.05,3.044],[4.46,3.044]])
    patch(0,x,y,-5.915,.396,.256,[1210,501,1294,557])
  const flag=artwork(600,400,c=>{
    c.fillStyle='#c61f25';c.fillRect(0,0,600,400)
    c.fillStyle='#ffdb48'
    for(const [x,y,r] of [[100,100,60],[200,40,20],[240,80,20],[240,140,20],[200,180,20]]){
      c.beginPath()
      for(let i=0;i<10;i++){
        const a=(r===60?-pi/2:Math.atan2(100-y,100-x))+i*pi/5,d=i%2?r*.382:r
        c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)
      }
      c.fill()
    }
  })
  place(room,new T.PlaneGeometry(.6,.4),material(0xffffff,{map:flag,emissiveMap:flag,emissive:0x717171}),3.55,2.834,-5.917)
  for(const z of [-3.5,0,3.5]){
    block(cream,3.6,3.728,z,7.1,.205,.29)
    for(const x of [2.24,4.96]){
      rod(room,metal,[x,3.66,z],[x,3.431,z],.038)
      const axis=new V(x<3?.31:-.31,-1,.31).normalize(),center=new V(x,3.406,z)
      const quat=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis)
      const point=(r,a,h)=>new V(r*Math.cos(a),r*Math.sin(a),h).applyQuaternion(quat).add(center).toArray()
      for(const [r,h] of [[.224,0],[.22,.039],[.161,.076],[.08,.089],[.22,-.047]]){
        place(room,new T.TorusGeometry(r,.004,4,20),ink,...point(0,0,h)).quaternion.copy(quat)
      }
      for(let i=0;i<16;i++){
        const a=i*pi/8
        rod(room,ink,point(.035,a,.096),point(.161,a,.076),.0018,.0018,6)
        rod(room,ink,point(.161,a,.076),point(.224,a,.021),.0018,.0018,6)
      }
      for(let i=0;i<3;i++){
        const a=i*pi*2/3+z
        const blade=place(room,new T.SphereGeometry(1,8,5),paint(0x204355),...point(.117,a,0))
        blade.scale.set(.094,.059,.01);blade.quaternion.copy(quat);blade.rotateZ(a);blade.rotateX(.28)
      }
      rod(room,cream,point(0,0,-.1),point(0,0,.095),.055,.045,10)
    }
  }

  // Contact falloff for furniture in the diffuse fluorescent fill.
  const ao=artwork(96,96,c=>{
    for(let i=48;i>0;i--){
      c.fillStyle='rgba(255,255,255,.035)'
      c.beginPath();c.arc(48,48,i,0,2*pi);c.fill()
    }
  })
  const shade=new T.MeshBasicMaterial({map:ao,color:0x291e16,transparent:true,opacity:.59,depthWrite:false})
  function shadow(x,y,z,w,d){
    place(room,new T.PlaneGeometry(w,d),shade,x,y,z).rotation.x=-pi/2
  }
  // A folded umbrella tucked beneath the aisle desk.
  rod(room,ink,[3.158,.048,-3.415],[3.23,.082,-3.97],.036,.077)
  for(let n=0;n<9;n++){
    const a=n*2*pi/9
    rod(room,paint(n%2?0x23282c:0x181a20),[3.158+.024*Math.cos(a),.048+.024*Math.sin(a),-3.415],
      [3.23+.067*Math.cos(a),.082+.067*Math.sin(a),-3.969],.008,.015)
  }
  rod(room,ink,[3.23,.082,-3.963],[3.246,.095,-4.092],.029)
  shadow(3.2,.003,-3.79,.302,.84)
  const grain=random(810)
  const boards=['#bc7843','#b16c42','#c18755','#b87540','#b87e55'].map(color=>{
    const map=artwork(512,192,c=>{
      c.fillStyle=color;c.fillRect(0,0,512,192)
      for(let n=0;n<2050;n++){
        c.fillStyle=n%2?'#fff0cb':'#693310'
        c.globalAlpha=grain()*.152
        c.fillRect(grain()*620-110,grain()*192,grain()*127,grain()*1.7)
      }
      for(let n=0;n<70;n++){
        c.fillStyle=n%3?'#e7b97e':'#693310';c.globalAlpha=grain()*.59
        c.fillRect(grain()*512,grain()*192,grain()*10,grain()*3)
      }
    })
    const m=material(0xffffff,{map,emissive:0xffffff,emissiveMap:map})
    palette.set(map,m)
    return m
  })
  const covers=[0x43868b,0x758c9e,0xd3bd75,0x85a580,0xd5d5c8,0x478185,0xb26447].map(paint)
  for(let i=0;i<6;i++)for(let j=0;j<8;j++){
    const x=1.01+i*.885+Math.floor(i/2)*.37+(rng()-.5)*.058
    const z=-3.58+j*1.174+(rng()-.5)*.065,chair=z+.49+rng()*.112
    shadow(x,.001,z+.16,1.18,1.29)
    const timber=rng()<.53?wood:paint(0xb47648)
    const plank=boards[Math.floor(grain()*boards.length)]
    block(plank,x,.755,z,.702,.043,.478,.009)
    block(timber,x,.525,z,.631,.03,.407)
    block(plank,x,.634,z-.196,.608,.2,.026)
    const a=765+rng()*182,w=478+rng()*80,b=480-(a-765)*.043
    if((i+3*j)%7===2)patch(1,x,.634,z-.211,.589,.197,[a,b,a+w,b+178,b-23,b+155],pi)
    for(const s of [-1,1]){
      block(timber,x+s*.289,.632,z,.024,.2,.376)
      block(timber,x+s*.302,.146,z,.024,.036,.385)
      for(const t of [-1,1]){
        shadow(x+s*.302,.002,z+t*.184,.174,.147)
        shadow(x+s*.146,.002,chair+t*.126,.125,.112)
        block(timber,x+s*.302,.368,z+t*.184,.041,.736,.043)
        block(timber,x+s*.146,.21,chair+t*.126,.031,.42,.032)
      }
      block(timber,x,.132,chair+s*.126,.295,.03,.024)
    }
    block(wood,x,.115,z-.182,.592,.033,.03)
    block(rim,x,.427,chair,.355,.034,.311,.005)
    if(rng()<.36||i===2&&j===0){
      const bag=rng()<.7?ink:paint(0x434550)
      block(bag,x,.628,chair+.052,.322,.367,.18,.049)
      block(bag,x,.56,chair+.142,.279,.18,.059,.025)
      block(metal,x,.612,chair+.172,.239,.005,.005)
      tube(room,bag,[[x-.055,.793,chair],[x,.857,chair],[x+.055,.793,chair]],.012)
    }
    if(rng()<.76){
      const layers=2+Math.floor(grain()*5)
      for(let l=0;l<layers;l++){
        const dx=x-.08+grain()*.042
        block(cream,dx,.548+l*.016,z+.035,.253,.015,.278)
        block(covers[(i+l+j)%7],dx,.555+l*.016,z+.035,.256,.002,.281)
      }
    }
    const side=rng()<.5?-1:1,bx=x+side*.184
    shadow(bx,.777,z,.399,.454)
    if(rng()<.42){
      const count=8+Math.floor(rng()*6)
      for(let n=0;n<count;n++){
        const h=.219+rng()*.071,d=.175+.033*rng(),offset=(n-count/2)*.0195
        block(covers[Math.floor(rng()*7)],bx+offset,.777+h/2,z-.069,.019,h,d)
        block(cream,bx+offset,.777+h,z-.069,.015,.002,d-.006)
        const u=1270+Math.floor(rng()*14)*18
        patch(0,bx+offset,.777+h/2,z-.067+d/2,.019,h,[u,1300,u+17,1530])
      }
      for(const s of [-1,1]){
        block(cream,bx+s*(count*.00975+.012)-.01,.863,z-.072,.006,.173,.163)
        rod(room,metal,[bx+s*.115,.814,z-.183],[bx-s*.115,.922,z-.183],.005)
      }
    }else{
      let y=.777
      const stack=4+Math.floor(rng()*10)
      for(let k=0;k<stack;k++){
        const h=.01+.014*rng(),dx=bx+(rng()-.5)*.031,dz=z+(rng()-.5)*.045,angle=(rng()-.5)*.189
        block(cream,dx,y+h/2,dz,.213,h,.274).rotation.y=angle
        block(covers[Math.floor(rng()*7)],dx,y+h,dz,.217,.0025,.278).rotation.y=angle
        const v=208+Math.floor(rng()*7)*24
        patch(1,dx+.14*Math.sin(angle),y+h/2,dz+.14*Math.cos(angle),.212,h,[1274,v,1577,v+21],angle)
        patch(1,dx-.14*Math.sin(angle),y+h/2,dz-.14*Math.cos(angle),.212,h,[1274,v,1577,v+21],pi+angle)
        y+=h+.002
      }
    }
    if(rng()<.72){
      for(const s of [-1,1]){
        const page=block(cream,x-side*.14+s*.078,.794,z+.073,.157,.011,.232)
        page.rotation.z=-s*.105
        for(let n=0;n<9;n++)block(paint(0x979e99),page.position.x,.8,z+.012+n*.016,.119,.0009,.0014).rotation.z=-s*.105
      }
      if(rng()<.48)rod(room,ink,[x-side*.23,.807,z+.08],[x-side*.099,.813,z+.126],.005)
    }else{
      const dx=x-side*.225
      rod(room,paint(rng()<.5?0x77a3ad:0xe1ddcb),[dx,.778,z],[dx,1.003,z],.038)
      rod(room,ink,[dx,1.003,z],[dx,1.03,z],.039)
    }
  }
}
