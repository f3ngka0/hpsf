import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {positionWorld,vec3,sin,time} from 'three/tsl'
import {random} from './world.js'
import {lamps,palms} from './drifts.js'

const tau=2*Math.PI
// The portal fascia is only 1.39 m tall. Project the inscription into the
// existing material in metre coordinates, preserving its grout and relief.
export function greeting(){
  const canvas=document.createElement('canvas')
  canvas.width=2048
  canvas.height=256
  const c=canvas.getContext('2d')
  c.fillStyle='#fff'
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='italic 182px "Edwardian Script ITC", "Times New Roman", serif'
  c.shadowColor='#fff'
  c.shadowBlur=9
  c.fillText('Merry Christmas',1024,122,1650)
  for(const x of [118,1930]){
    for(let i=0;i<8;i++){
      const a=i*tau/8
      c.beginPath()
      c.moveTo(x,122)
      for(const d of [-.41,0,.41]){
        const r=d===0?(i%2?48:78):11
        c.lineTo(x+Math.cos(a+d)*r,122+Math.sin(a+d)*r)
      }
      c.fill()
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=8
  return map
}

function banner(){
  const c=document.createElement('canvas')
  c.width=256
  c.height=768
  const pen=c.getContext('2d')
  pen.fillStyle='#821e30'
  pen.fillRect(0,0,256,768)
  pen.strokeStyle='#ecc98b'
  pen.lineWidth=4
  pen.strokeRect(17,19,222,730)
  pen.translate(128,337)
  for(let i=0;i<6;i++){
    pen.rotate(tau/6)
    pen.beginPath()
    pen.moveTo(0,0)
    pen.lineTo(0,105)
    for(const x of [-31,31]){
      pen.moveTo(0,52)
      pen.lineTo(x,81)
    }
    pen.stroke()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

export function garlands(scene,state,quality){
  const low=(quality??state?.quality)?.id==='low'
  const group=new T.Group(),rng=random(61225),pose=new T.Object3D()
  const sphere=new T.OctahedronGeometry(1,0),box=new T.BoxGeometry(1,1,1)
  const pieces=new Map()
  function put(geo,mat,x,y,z,w,h,d,color,angle=0,roll=0){
    pose.position.set(x,y,z)
    pose.rotation.set(0,angle,roll,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    if(!pieces.has(mat))pieces.set(mat,{geo,items:[]})
    pieces.get(mat).items.push([pose.matrix.clone(),new T.Color(color)])
  }
  const bulb=wave=>{
    const mat=new T.MeshStandardNodeMaterial({color:0x6f5637,roughness:.31})
    const phase=sin(positionWorld.z.mul(4).add(positionWorld.y.mul(23)).add(state.filmClock??time)).mul(.065).add(.94)
    mat.emissiveNode=vec3(6.8,3.62,1.02).mul(wave).mul(phase)
    return mat
  }
  const string=bulb(state.garlands),trim=bulb(state.eaves)
  const brass=new T.MeshStandardMaterial({roughness:.38,metalness:.4})
  const flag=new T.MeshStandardMaterial({map:banner(),roughness:.88,side:T.DoubleSide})
  const ball=(x,y,z,r=.023,m=string)=>put(sphere,m,x,y,z,r,r,r,0xffdeb0)
  const needles=new T.MeshStandardMaterial({roughness:.82})
  const cone=new T.ConeGeometry(1,1,5)
  function sprig(x,y,z,r,angle){
    for(let i=0;i<11;i++){
      const a=rng()*tau,dx=Math.cos(a)*r,dz=Math.sin(a)*r
      const frost=i%4===0
      put(cone,needles,x+dx,y+r*(frost?.94:rng()-.5),z+dz,r*.52,r*(1+rng()*1.7),r*.6,
        frost?0xcbdcef:rng()<.5?0x1c432e:0x35553c,angle+rng()*.72,rng()*1.91-.94)
    }
  }
  for(const [x,z] of lamps){
    for(const s of [-1,1]){
      put(box,brass,x+s*.355,3.74,z,.75,.031,.033,0x987147)
      put(box,flag,x+s*.38,3.04,z,.435,1.37,.015,0xffffff)
    }
    for(let j=0;j<32;j++){
      const a=tau*j/32,b=x+.185*Math.cos(a),c=z+.185*Math.sin(a)
      sprig(b,3.88,c,.055,a)
      if(j%3===0)ball(x+.243*Math.cos(a),3.895,z+.243*Math.sin(a),.022)
    }
  }
  // The avenue palms are tapered and lean above the first few metres.
  const south=[[137.45,-72.04],[131.84,-72.19],[125.6,-71.97],[119.12,-72.11],[112.38,-72.02],[105.83,-72.16]]
  const profiles=[[.34,-.35,.15],[.32,.16,.38],[.33,-.16,.08],[.36,.56,.21],[.31,-.31,-.44],
    [.35,.23,-.36],[.36,-.15,-.25],[.34,.21,-.41],[.35,-.18,-.23],[.39,.34,-.33]]
  for(const [i,[x,z]] of [...palms,...south].entries()){
    const [r,dx,dz]=profiles[i]
    for(let j=0;j<480;j++){
      const t=j/480,a=tau*t*24,y=.93+5.28*t
      const rad=r*(1.026-.11*t)+.024
      ball(x+Math.sin(a)*rad+dx*(y/13)**2,y,z+Math.cos(a)*rad+dz*(y/13)**2,.017+rng()*.009)
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<=128;i++){
      const f=i/128-.5,x=12.2*f,z=side*3.393
      const u=-181+x*Math.cos(.28)+z*Math.sin(.28)
      const v=115.5-x*Math.sin(.28)+z*Math.cos(.28)
      const rail=1.083+.74*Math.cos(f*Math.PI)
      ball(u,rail,v,.03)
      if(i%2===0)for(let j=1,n=2+Math.floor(rng()*6);j<=n;j++)ball(u,rail-j*.093,v,.024)
    }
  }
  for(const [x,y,z,length] of [[116.73,5.61,-91.79,12.15],[109.31,24.42,-97.84,27],[116.54,24.86,-97.91,12.52]]){
    for(let d=0;d<length;d+=.137)ball(x+d,y,z,.029,trim)
  }
  // Inward face of the arch. Leave the school name on the outer face clear.
  for(let i=0;i<98;i++){
    const a=tau*i/98,y=9.34+.77*Math.cos(a),z=-77.5+.77*Math.sin(a)
    sprig(148.53,y,z,.122,a)
    if(i%2===0)ball(148.391,y,z,.031)
  }
  for(let i=0;i<99;i++){
    const z=-81+i/14
    sprig(148.54,10.29,z,.078,i)
    ball(148.415,10.24,z,.026)
  }
  const red=new T.MeshStandardMaterial({roughness:.65})
  for(const side of [-1,1])put(box,red,148.34,8.53,-77.5+side*.173,.39,.207,.13,0x972633,Math.PI/2,side*.37)
  // Keep the east track opening clear. Wire and wreaths follow the actual
  // 43.95 m railing arc, with just six festoons by the end post.
  function wreath(x,y,z,r,yaw){
    const dx=Math.cos(yaw),dz=-Math.sin(yaw)
    for(let k=0;k<72;k++){
      const a=k*tau/72,u=r*Math.cos(a),v=r*Math.sin(a)
      sprig(x+dx*u,y+v,z+dz*u,r*.184,a)
      if(k%6===0)ball(x+dx*u-dz*r*.22,y+v,z+dz*u+dx*r*.22,r*.061)
    }
    for(const s of [-1,1]){
      const u=s*.24*r
      put(box,red,x+dx*u-dz*.11,y-r*.84,z+dz*u+dx*.11,.56*r,.29*r,.068,0xa32930,yaw,s*.35)
      put(box,red,x+dx*u-dz*.11,y-r*1.2,z+dz*u+dx*.11,.16*r,.61*r,.043,0x92202d,yaw,s*.29)
    }
  }
  const starGeos=[],wireGeos=[]
  function star(x,y,z,r,yaw){
    const points=[]
    for(let i=0;i<=10;i++){
      const a=i*tau/10,d=i%2?r*.42:r
      points.push(new T.Vector3(x+Math.sin(a)*d*Math.cos(yaw),y+Math.cos(a)*d,z-Math.sin(a)*d*Math.sin(yaw)))
    }
    const path=new T.CurvePath()
    for(let i=1;i<points.length;i++)path.add(new T.LineCurve3(points[i-1],points[i]))
    const g=new T.TubeGeometry(path,80,.012,5,true)
    starGeos.push(g.index?g.toNonIndexed():g)
  }
  const rail=i=>{
    const a=Math.asin(-38/43.95)*(1-i/31)+Math.asin(35.7/43.95)*i/31
    return [48.5+43.95*Math.cos(a),-84+43.95*Math.sin(a),Math.PI/2-a]
  }
  const wire=new T.MeshStandardMaterial({color:0x3b4439})
  for(let j=25;j<31;j++){
    const line=[]
    for(let i=0;i<=28;i++){
      const f=i/28,[x,z]=rail(j+f),y=.971-.29*Math.sin(f*Math.PI)
      line.push(new T.Vector3(x,y,z))
      if(i%2===1)ball(x,y-.018,z,.028)
    }
    const g=new T.TubeGeometry(new T.CatmullRomCurve3(line),32,.009,5)
    wireGeos.push(g.index?g.toNonIndexed():g)
  }
  if(wireGeos.length)group.add(new T.Mesh(mergeGeometries(wireGeos),wire))
  const [rx,rz,yaw]=rail(30.48)
  wreath(rx-.146,.891,rz-.171,.406,yaw+Math.PI)
  wreath(-62.705,2.85,10.64,.331,Math.PI/2)
  for(const [x,z] of lamps){
    star(x,2.64,z+.112,.172,0)
    put(box,brass,x,3.276,z+.112,.009,.94,.009,0x997954)
  }
  if(starGeos.length)group.add(new T.Mesh(mergeGeometries(starGeos),trim))
  // One small pair outside the gift ring, away from the running lanes.
  const snow=new T.MeshStandardMaterial({color:0xe7f3fc,roughness:.89})
  const coal=new T.MeshStandardMaterial({color:0x29252a,roughness:.8})
  const carrot=new T.MeshStandardMaterial({color:0xd86b28})
  for(const [x,z,s,tone] of [[14.4,-76.45,1,0x8b2332],[15.36,-77.07,.67,0x20584b]]){
    const doll=new T.Group()
    doll.name='树下 · 雪人'
    doll.position.set(x,.195,z);doll.scale.setScalar(s);doll.rotation.y=.81
    group.add(doll)
    const scarf=new T.MeshStandardMaterial({color:tone,roughness:.95})
    const buckets=new Map()
    function piece(g,m,px,py,pz){
      const o=new T.Object3D()
      o.position.set(px,py,pz)
      if(!buckets.has(m))buckets.set(m,[])
      buckets.get(m).push([g,o])
      return o
    }
    const orb=(r,m,px,py,pz)=>piece(new T.SphereGeometry(r,r<.05?6:14,r<.05?4:10),m,px,py,pz)
    orb(.435,snow,0,.347,0).scale.x=1.04
    orb(.32,snow,-.024,.89,0)
    orb(.254,snow,.017,1.339,.029)
    for(const side of [-1,1]){
      orb(.022,coal,side*.091,1.38,.258)
      const points=[[side*.23,.97,0],[side*.405,1.06,0],[side*.622,1.2,-.041]]
      piece(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),8,.018,6),wire,0,0,0)
    }
    for(let i=0;i<5;i++)orb(.012,coal,(i-2)*.041,1.232+(i-2)**2*.009,.254)
    for(let i=0;i<3;i++)orb(.026,coal,0,.783+i*.124,.306-i*.012)
    piece(new T.ConeGeometry(.042,.179,8),carrot,0,1.314,.346).rotation.x=1.54
    piece(new T.TorusGeometry(.231,.064,8,20),scarf,0,1.122,0).rotation.x=Math.PI/2
    piece(new T.BoxGeometry(.119,.339,.049),scarf,.112,.96,.305).rotation.z=.19
    orb(.222,scarf,.013,1.485,.027).scale.y=.82
    orb(.071,snow,.013,1.69,.027)
    for(const [m,list] of buckets){
      const geos=list.map(([g,o])=>{
        o.updateMatrix()
        const ng=g.index?g.toNonIndexed():g
        ng.applyMatrix4(o.matrix)
        return ng
      })
      const mesh=new T.Mesh(mergeGeometries(geos),m)
      mesh.receiveShadow=true
      mesh.castShadow=m===snow||m===scarf
      doll.add(mesh)
    }
  }
  for(const [mat,{geo,items}] of pieces){
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,col)})
    mesh.receiveShadow=true
    group.add(mesh)
  }
  scene.add(group)
  const light=low?[]:lamps.map(([x,z])=>{
    const lamp=new T.PointLight(0xffc577,0,10,1.8)
    lamp.position.set(x,5.6,z)
    lamp.visible=false
    scene.add(lamp)
    return lamp
  })
  return ()=>{
    group.visible=state.filmTime===undefined?state.snow.value>.69:state.reveal.value>.99
    for(const lamp of light){
      lamp.intensity=state.windows.value*31
      lamp.visible=lamp.intensity>0
    }
  }
}
