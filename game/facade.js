import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {atan, attribute, cameraPosition, dot, float, mix, normalWorld, positionLocal, positionWorld, sin, texture, uv, vec2, vec3} from 'three/tsl'
import {noticeBoard,sign} from './notices.js'

// Rooms are virtual. Intersect the view ray in metres with the nearest
// side, ceiling or rear wall, so that the interior moves behind the sash.
function glazing(noise,wet){
  const material=new T.MeshStandardNodeMaterial()
  const room=attribute('room','vec3'),id=room.z
  const n=normalWorld,eye=positionWorld.sub(cameraPosition).normalize()
  const tangent=vec3(n.z,0,n.x.negate())
  const ray=vec3(dot(eye,tangent),eye.y,dot(eye,n).negate().max(.001))
  const start=vec3(uv().sub(.5).mul(room.xy),0)
  const limit=vec3(1.94,1.43,4.7)
  const travel=limit.sub(start.mul(ray.sign())).div(ray.abs().max(.0001))
  const length=travel.x.min(travel.y).min(travel.z)
  const hit=start.add(ray.mul(length))
  const top=hit.y.smoothstep(1.41,1.43)
  const rear=hit.z.smoothstep(4.66,4.7)
  const lit=id.smoothstep(.49,.50)
  const ambient=mix(vec3(.021,.036,.041),vec3(.19,.14,.08),lit)
  const dado=mix(vec3(.27,.54,.49),vec3(1),hit.y.smoothstep(-.31,-.28))
  const paint=ambient.mul(dado).mul(hit.z.mul(-.105).add(1))
  const panel=hit.x.abs().smoothstep(1.27,1.32).oneMinus().mul(hit.y.abs().smoothstep(.53,.58).oneMinus())
  const walls=paint.mul(rear.mul(panel).mul(-.77).add(1))
  const strip=hit.x.abs().smoothstep(.62,.67).oneMinus().mul(hit.z.sub(2.1).abs().smoothstep(.065,.105).oneMinus())
  const ceiling=ambient.mul(1.35).add(vec3(1.6,1.3,.89).mul(strip).mul(lit))
  const roomColor=mix(walls,ceiling,top)
  // Curtains lie 15 cm inside the room. Vary their opening even on
  // identical windows, and gather the fabric at the sides.
  const near=start.xy.add(ray.xy.mul(.15).div(ray.z)).div(room.xy)
  const folds=near.x.mul(73).add(id.mul(14)).add(sin(near.x.mul(29).add(near.y.mul(2.3))).mul(.95))
  const fold=sin(folds).mul(.23).add(sin(folds.mul(2)).mul(.082))
  const hem=near.y.sub(.409).abs().smoothstep(.004,.008)
  const cloth=mix(vec3(.038,.063,.073),vec3(.196,.149,.09),lit)
    .mul(fold.add(.85)).mul(near.y.mul(.46).add(.78)).mul(hem.mul(.3).add(.7))
  const opening=id.mul(8.72).fract().mul(.41).add(.08)
  const drape=near.x.add(id.sub(.5).mul(.16)).abs().sub(opening)
    .sub(sin(near.y.mul(5)).mul(.012)).smoothstep(-.007,.007)
  const trans=near.y.smoothstep(.47,.50).oneMinus()
  const interior=mix(roomColor,cloth,drape.mul(trans))
  const rim=uv().min(uv().oneMinus()).mul(room.xy)
  const seal=rim.x.min(rim.y).smoothstep(.012,.081)
  const dust=texture(noise,uv().mul(vec2(.49,.08))).r
  const dirt=dust.smoothstep(.5,.74).mul(wet).mul(.6)
  material.colorNode=vec3(.016,.028,.026).add(dirt.mul(.06))
  const facing=ray.z.smoothstep(0,.88)
  material.emissiveNode=interior.mul(mix(.17,1,seal)).mul(mix(.62,1,dust)).mul(mix(.28,1,facing))
  material.roughnessNode=float(.115).add(dirt.mul(.29))
  return material
}

export function lanternSilk(){
  const lamp=new T.MeshStandardNodeMaterial({name:'eg-lantern-red',roughness:.68,side:T.DoubleSide})
  const p=positionLocal,angle=atan(p.x,p.z)
  const band=p.y.abs().sub(.535).abs().smoothstep(.011,.023).oneMinus()
  const wire=sin(angle.mul(14)).smoothstep(.88,1)
  const core=p.y.abs().smoothstep(.01,.67).oneMinus()
  const pleats=sin(p.y.mul(139)).mul(.066).add(.91).sub(wire.mul(.52))
  lamp.colorNode=mix(vec3(.47,.018,.012),vec3(.86,.42,.12),band)
  lamp.emissiveNode=vec3(1,.073,.015).mul(core.mul(.92).add(.14)).mul(pleats)
    .add(vec3(.74,.31,.07).mul(band))
  return lamp
}

function rainMarks(wall,openings,noise,wet){
  const p=positionWorld
  // Darken the lip and follow runoff from the two ends of each sill.
  const channels=texture(noise,p.zy.mul(vec2(.81,.046))).r
  let stains=float(0)
  for(const {name,bounds} of openings){
    if(!name.startsWith('west-win-'))continue
    const edge=p.z.sub((bounds.min.z+bounds.max.z)*.5).abs().sub((bounds.max.z-bounds.min.z)*.5+.06)
    const below=float(bounds.min.y-.085).sub(p.y)
    const lip=edge.smoothstep(0,.12).oneMinus().mul(below.smoothstep(0,.18).oneMinus())
    const drip=edge.abs().smoothstep(.015,.14).oneMinus().mul(below.smoothstep(.08,.92).oneMinus())
    stains=stains.max(lip.add(drip).mul(below.smoothstep(-.06,0)))
  }
  const mask=stains.mul(channels.smoothstep(.32,.71)).mul(wet.mul(.38).add(.59)).saturate()
  wall.colorNode=wall.colorNode.mul(mix(vec3(1),vec3(.36,.33,.24),mask))
  wall.roughnessNode=wall.roughnessNode.mul(mix(1,.65,mask))
}

const directions={west:-Math.PI/2,east:Math.PI/2,north:Math.PI,south:0}
export function facing(name){
  if(/^west-win-.+-g$|^west-n-(ac|shutter|shutter-sign)$/.test(name))return 'west'
  if(/^n[ns]-win-.+-g$|^nn-shop-door$/.test(name))return 'east'
  if(/^jamb-win-s-.+-g$|^return-win-1-g$|^js-(win-g|door)$/.test(name))return 'north'
  if(/^og-win-s-\d+-\d+$|^jamb-win-n-.+-g$|^return-win--1-g$|^jn-(double-win-g|door)$|^north-board-inner$/.test(name))return 'south'
}

// Use the loaded model to locate the face of each opening. No edits to
// the original tour model or its collision geometry are required.
export function facades(world,noise,wet,rng,quality){
  const parts=new Map(),panes=[],noShadow=new Set()
  const cube=new T.BoxGeometry()
  const metal=new T.MeshStandardMaterial({roughness:.43,metalness:.38})
  const trim=new T.MeshStandardMaterial({roughness:.65})
  const frame=new T.Object3D(),part=new T.Object3D()
  function place(geometry,material,x,y,z,w,h,d,color,rot=0){
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    part.rotation.set(0,0,rot)
    part.updateMatrix()
    if(!parts.has(geometry))parts.set(geometry,new Map())
    const batch=parts.get(geometry)
    if(!batch.has(material))batch.set(material,[])
    batch.get(material).push({matrix:new T.Matrix4().multiplyMatrices(frame.matrix,part.matrix),color})
  }
  const box=(x,y,z,w,h,d,color,mat=trim,rot=0)=>place(cube,mat,x,y,z,w,h,d,color,rot)
  function print(map,w,h,z){
    const canvas=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.44,emissiveMap:map,emissive:0x4e4e4e}))
    canvas.position.z=z
    canvas.applyMatrix4(frame.matrix)
    canvas.receiveShadow=true
    world.add(canvas)
  }
  function windowPane(w,h,wood){
    const paint=wood?0x664331:0xbabdb5
    const g=new T.PlaneGeometry(w,h)
    const id=rng()
    g.setAttribute('room',new T.Float32BufferAttribute(Array.from({length:4},()=>[w,h,id]).flat(),3))
    g.translate(0,0,.003).applyMatrix4(frame.matrix)
    panes.push(g)
    for(const s of [-1,1]){
      // Rubber gasket inside the original metal or timber frame.
      box(s*(w/2-.014),0,.013,.022,h,.019,0x282c2a)
      box(0,s*(h/2-.014),.013,w,.022,.019,0x282c2a)
      if(wood){
        box(s*(w/2+.018),0,.026,.05,h+.103,.055,paint)
        box(0,s*(h/2+.02),.026,w+.035,.056,.055,paint)
      }
    }
    box(0,0,.014,.066,h,.012,0x282c2a)
    box(0,h*.22,.014,w,.066,.012,0x282c2a)
    if(wood){
      box(0,0,.036,.038,h,.048,paint)
      box(0,h*.22,.036,w,.04,.048,paint)
    }
    box(.048,-.17,.045,.014,.128,.025,0x735334,metal)
    box(0,-h/2-.083,.033,w+.24,.052,.205,wood?0x948672:0xb2aba0)
    box(0,-h/2-.108,.123,w+.22,.022,.018,0x756e64)
  }
  function shutter(w,h){
    const rows=Math.ceil(h/.078),step=h/rows
    for(let i=0;i<rows;i++){
      const y=(i+.5)*step-h/2
      const shade=new T.Color(0x99634b).multiplyScalar(.83+rng()*.25)
      box(0,y,.012,w,step*.94,.022,shade,metal)
      box(0,y-step*.38,.025,w,.011,.014,0x664230,metal)
      box(0,y+step*.37,.025,w,.009,.009,0xb1876a,metal)
    }
    for(const s of [-1,1]){
      box((w/2-.026)*s,0,.039,.073,h,.089,0x514844,metal)
      box((w/2-.065)*s,0,.07,.016,h,.02,0xb2a69b,metal)
      box(.55*s,-h/2+.16,.045,.16,.022,.036,0xb6ad99,metal)
    }
    box(0,-h/2+.046,.038,w,.09,.056,0x433830,metal)
    box(0,-h/2+.176,.051,.105,.106,.035,0x817561,metal)
    box(0,-h/2+.176,.073,.014,.046,.017,0x281b18,metal)
  }
  function door(w,h){
    for(const s of [-1,1]){
      box(s*(w/2-.026),0,.029,.065,h,.076,0x485350,metal)
      box(0,s*(h/2-.032),.029,w,.064,.076,0x485350,metal)
      box(.39*s,0,.008,.018,h-.24,.014,0x424846,metal)
      box(.468,s*.83,.037,.025,.11,.042,0x9c927b,metal)
    }
    box(0,-.997,.016,w-.15,.184,.021,0xaca69b,metal)
    box(-.43,-.14,.032,.078,.24,.024,0xbeb9ad,metal)
    box(-.43,-.105,.069,.029,.029,.087,0x9e9c93,metal)
    box(-.367,-.105,.115,.162,.027,.03,0xdddad2,metal)
    box(-.43,-.2,.047,.012,.03,.009,0x2e3436)
    for(let i=0;i<7;i++)box(0,-.61-i*.035,.024,.58,.02,.03,0x3f4645,metal)
    box(0,.47,.016,.42,.48,.022,0x37403e)
    box(0,.47,.031,.38,.44,.018,0x426462,metal)
    for(let i=-2;i<=2;i++)box(i*.066,.47,.044,.008,.44,.008,0x8f9896,metal)
  }
  function airConditioner(){
    const disc=new T.CircleGeometry(1,20),ring=new T.TorusGeometry(1,.022,4,18)
    noShadow.add(disc);noShadow.add(ring)
    place(disc,trim,-.09,0,.004,.226,.226,1,0x24282a)
    for(let i=1;i<=8;i++)place(ring,metal,-.09,0,.018,i*.028,i*.028,.16,0xacaea6)
    for(let i=0;i<6;i++)box(-.09,0,.02,.006,.45,.008,0xa4a59f,metal,i*Math.PI/6)
    place(disc,metal,-.09,0,.026,.051,.051,1,0xa7a9a3)
    box(.225,0,.003,.009,.55,.008,0x706b66)
    for(let i=0;i<12;i++)box(.305,-.19+i*.024,.007,.108,.01,.009,0x4e5152)
    box(.304,.178,.007,.132,.053,.009,0x325479)
    // Insulated refrigerant pair and drain, with a loop before the wall.
    function hose(points,r,color){
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
      const tube=new T.TubeGeometry(path,20,r,6)
      noShadow.add(tube)
      place(tube,trim,0,0,0,1,1,1,color)
    }
    hose([[.38,-.11,-.15],[.51,-.17,-.15],[.57,-.43,-.23],[.488,-.63,-.29],[.28,-.67,-.38]],.029,0xcabfa8)
    hose([[.38,-.21,-.21],[.49,-.27,-.19],[.54,-.43,-.24],[.48,-.59,-.32],[.28,-.63,-.38]],.011,0x312f2a)
    hose([[-.39,-.22,-.2],[-.51,-.29,-.22],[-.52,-.54,-.32],[-.51,-1.06,-.344]],.016,0xa7a69c)
    for(const s of [-1,1]){
      box(s*.31,-.3,-.16,.045,.04,.42,0x676760,metal)
      box(s*.31,-.392,-.32,.045,.214,.035,0x676760,metal)
    }
  }
  // GLTFLoader splits most boxes into six meshes. Measure the named
  // parent once, including its child surfaces, before adding new meshes.
  const openings=[],walls=new Set()
  world.traverse(o=>{
    if(o.material?.name==='eg-white-tile'&&o.material.colorNode)walls.add(o.material)
    const name=o.userData.name||o.name,face=facing(name)
    if(!face)return
    openings.push({name,face,bounds:new T.Box3().setFromObject(o,true)})
  })
  for(const wall of walls)rainMarks(wall,openings,noise,wet)
  for(const {name,face,bounds} of openings){
    const size=bounds.getSize(new T.Vector3())
    const lateral=face==='east'||face==='west'
    const w=lateral?size.z:size.x,h=size.y
    frame.rotation.y=directions[face]
    bounds.getCenter(frame.position)
    frame.translateZ((lateral?size.x:size.z)/2)
    frame.updateMatrix()
    if(name==='north-board-inner'){
      print(noticeBoard(quality),w,h,.004)
      for(const side of [-1,1]){
        box(side*(w/2+.018),0,.019,.038,h+.1,.049,0x774338,metal)
        box(0,side*(h/2+.018),.019,w+.06,.038,.049,0x774338,metal)
      }
      box(0,.73,0,w+.38,.042,.32,0x774438,metal)
      box(0,.701,.15,w+.38,.045,.016,0xba8972,metal)
    }else if(name==='west-n-shutter-sign'){
      print(sign(quality),w,h,.004)
      box(0,h*.5,.025,w+.05,.027,.137,0x3f4142,metal)
    }else if(name==='west-n-shutter'||name==='nn-shop-door')shutter(w,h)
    else if(name==='js-door'||name==='jn-door')door(w,h)
    else if(name==='west-n-ac')airConditioner()
    else {
      const wood=name.startsWith('og-win-s-')
      windowPane(w-(wood?.14:0),h-(wood?.15:0),wood)
    }
  }
  if(panes.length)world.add(new T.Mesh(mergeGeometries(panes),glazing(noise,wet)))
  for(const [geometry,groups] of parts)for(const [material,items] of groups){
    const batch=new T.InstancedMesh(geometry,material,items.length)
    items.forEach(({matrix,color},i)=>{
      batch.setMatrixAt(i,matrix)
      batch.setColorAt(i,new T.Color(color))
    })
    batch.castShadow=!noShadow.has(geometry)
    batch.receiveShadow=true
    world.add(batch)
  }
}
