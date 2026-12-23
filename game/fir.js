import * as T from 'three/webgpu'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {diffuseColor,cameraPosition,mix,normalWorld,positionWorld,sin,texture,time,vec3} from 'three/tsl'
import {random} from './world.js'
import {bough,pineCone,bow,needleTexture} from './spruce.js'

const tau=2*Math.PI
import {treeSite,treeHeight,baseRadius} from './tree-light.js'
export {treeSite,treeHeight,baseRadius}
const starRadius=1.87,starY=treeHeight-starRadius,leader=starY-.82
const pine=0x153b2e,claret=0x952139,gold=0xe7a948,ivory=0xffe5bc
export const crownRadius=t=>baseRadius*Math.max(0,1-t)**.86
const xyz=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r]

function star(five=false){
  const n=five?10:16
  const p=[],idx=[]
  for(let side of [1,-1]){
    const start=p.length/3
    p.push(0,0,.22*side)
    for(let i=0;i<n;i++){
      const a=i*tau/n+(five?Math.PI/2:0),r=five?(i%2?.35:.78):i%2?.205:i%4?.49:.78
      p.push(Math.cos(a)*r,Math.sin(a)*r,0)
      const f=[start,start+1+i,start+1+(i+1)%n]
      idx.push(...(side===1?f:f.reverse()))
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(idx)
  const flat=g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

export function christmasTree(scene,noise,state,atlas,camera,quality){
  const firDetail=quality?.firDetail??.65
  const low=quality?.id==='low'
  const group=new T.Group(),rng=random(241225)
  group.name='平安夜 · 操场云杉'
  group.position.set(...treeSite)
  scene.add(group)
  const p=positionWorld.sub(vec3(...treeSite))
  const ripple=texture(noise,p.xz.add(p.y.mul(.18)).mul(.27)).r.sub(.5)
  const edge=state.reveal.mul(treeHeight+4).sub(p.y).add(ripple.mul(3)).sub(1.62)
  const shimmer=edge.abs().smoothstep(0,1.06).oneMinus()
  const wave=state.treeLight.mul(treeHeight+3).sub(p.y)
  const lit=wave.add(ripple.mul(2)).smoothstep(.04,3.26)
    .mul(state.treeLight.smoothstep(0,.065))
  const solidOf=new Map()
  function material(properties={},emission=vec3(0),ground=false){
    const mat=new T.MeshStandardNodeMaterial(properties)
    state.radiance.attach(mat,ground)
    mat.maskNode=edge.greaterThan(0)
    mat.emissiveNode=emission.add(vec3(3,1.73,.56).mul(shimmer))
    const solid=new T.MeshStandardNodeMaterial(properties)
    state.radiance.attach(solid,ground)
    solid.emissiveNode=emission
    solidOf.set(mat,solid)
    return mat
  }
  const ball=new T.SphereGeometry(1,firDetail>=.75?16:12,firDetail>=.75?12:8),box=new RoundedBoxGeometry(1,1,1,2,.029)
  const bounce=ripple.add(.12).smoothstep(-.09,.35).mul(lit)
  const pineneedle=material({vertexColors:true,map:needleTexture(random(412)),alphaTest:.38,side:T.DoubleSide,roughness:.91},
    vec3(.206,.086,.019).mul(bounce).mul(normalWorld.y.mul(.33).add(.68)).mul(diffuseColor.rgb.add(.13)))
  const paper=material({roughness:.69},vec3(.224,.149,.081).mul(lit).mul(diffuseColor.rgb))
  const silk=material({roughness:.39,metalness:.19,side:T.DoubleSide},vec3(.28,.12,.04).mul(lit).mul(diffuseColor.rgb))
  const white=material({roughness:.91},vec3(0),true)
  const bark=material({vertexColors:true,side:T.DoubleSide,roughness:.84})
  const direction=positionWorld.sub(cameraPosition).normalize().reflect(normalWorld)
  const glimmer=sin(direction.x.mul(37).add(direction.z.mul(17))).mul(.079)
  const horizon=direction.y.add(glimmer).smoothstep(-.43,.26)
  const sparkle=glimmer.abs().smoothstep(.064,.08).mul(direction.y.abs().smoothstep(.13,.44).oneMinus())
    .mul(sin(direction.y.mul(74)).smoothstep(.89,1))
  const gleam=direction.dot(vec3(-.45,.76,.47).normalize()).max(0).pow(86)
  const sheen=mix(vec3(.4,.46,.53),vec3(.032,.067,.132),horizon)
    .mul(diffuseColor.rgb.add(.033)).mul(mix(.72,.18,state.night))
    .add(vec3(1,.74,.39).mul(gleam.mul(2.69).add(lit.mul(sparkle).mul(3.7))))
    .add(diffuseColor.rgb.mul(vec3(.48,.32,.12)).mul(lit))
  const ornaments=[material({roughness:.29,metalness:.33},sheen),
    material({roughness:.48,metalness:.24},sheen.mul(.46))]
  const pulse=sin(time.mul(1.42).add(p.x.mul(7)).add(p.y.mul(15))).mul(.115).add(.885)
  const filament=material({color:0x675235},vec3(6.92,3.27,.89).mul(lit).mul(pulse))
  const glint=material({color:0xa19877},vec3(8,5.9,2.9).mul(lit).mul(pulse.pow(6).mul(1.8).add(.37)))
  let parcel=-1
  const poses=new Map(),pose=new T.Object3D()
  function add(geo,mat,x,y,z,w,h,d,tint,angle=0,tilt=0,roll=0){
    pose.position.set(x,y,z)
    pose.rotation.set(tilt,angle,roll,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    if(!poses.has(geo))poses.set(geo,new Map())
    const parts=poses.get(geo)
    if(!parts.has(mat))parts.set(mat,[])
    parts.get(mat).push([pose.matrix.clone(),new T.Color(tint),parcel])
  }
  const cord=new T.CylinderGeometry(1,1,1,6)
  const up=new T.Vector3(0,1,0)
  function connect(a,b,r,tint,mat=paper){
    const mid=a.clone().lerp(b,.5),diff=b.clone().sub(a)
    const q=new T.Quaternion().setFromUnitVectors(up,diff.clone().normalize())
    const e=new T.Euler().setFromQuaternion(q,'YXZ')
    add(cord,mat,mid.x,mid.y,mid.z,r,diff.length(),r,tint,e.y,e.x,e.z)
  }
  const bulb=new T.IcosahedronGeometry(1,0),cone=pineCone(),knot=bow()
  const cap=new T.CylinderGeometry(.91,1,1,8)
  const collar=new T.TorusGeometry(1,.051,4,14)
  const emitters=[],presents=[]
  let bulbIdx=0
  function light(point,w){
    emitters.push([point.x,point.y,point.z,w])
    const mat=rng()<.089?glint:filament
    if(low&&(bulbIdx++&1))return
    const rw=low?w*1.28:w
    add(bulb,mat,point.x,point.y,point.z,rw,rw*1.25,rw,ivory)
  }
  function ribbon(x,y,z,size,tint,angle,tilt=0){
    add(knot,silk,x,y,z,size,size,size,tint,angle,tilt)
    add(ball,silk,x,y,z,size*.192,size*.163,size*.17,tint,angle,tilt)
  }
  function pendant(anchor,a,f){
    const [x,y,z]=anchor
    const choice=rng()
    if(choice<.075){
      ribbon(x,y,z,.39+.21*(1-f),rng()<.66?claret:gold,a)
      return
    }
    const rad=(.173+.173*(1-f))*(.61+.54*rng())
    const hook=y-.15-rng()*.27
    if(!low)connect(new T.Vector3(...anchor),new T.Vector3(x,hook,z),.008,gold,silk)
    if(choice<.23){
      const size=rad*1.66
      add(cone,bark,x,hook-size*.49,z,size,size,size,ivory,a,0,(rng()-.5)*.18)
      return
    }
    const tint=[gold,claret,0xe8c286,claret,0xb07228][Math.floor(rng()*5)]
    const center=hook-rad-.061
    add(ball,ornaments[Number(rng()<.34)],x,center,z,rad,rad,rad,tint,a)
    add(cap,silk,x,hook-.035,z,rad*.26,.093,rad*.26,gold)
    if(rng()<.49&&!low){
      for(const side of [-1,1])
        add(collar,silk,x,center+rad*side*.135,z,rad*.99,rad*.99,rad*.51,gold,0,Math.PI/2)
    }
    if(rng()<.31)add(ball,white,x,center+rad*.797,z,rad*.646,rad*.247,rad*.646,0xeef4ff)
  }

  // Keep the needles and cones at a consistent scale up the tree. Only
  // deform a bough along its main axis within its own length class.
  add(new T.CylinderGeometry(.072,.82,leader,20),paper,0,leader/2,0,1,1,1,0x453427)
  const branchRandom=random(3121)
  const samples=[1.45,3,5,7.2,9.6].map(len=>[.19,.41,.69,.84].map(load=>bough(len,load,branchRandom,false,firDetail)))
  const tiers=38
  for(let tier=0;tier<tiers;tier++){
    const f=tier/tiers,y=3.12+(leader-3.12)*f
    const radius=crownRadius(f)
    const count=Math.ceil(6+radius*3.19)
    for(let i=0;i<count;i++){
      const a=tau*(i+rng()*.46)/count+tier*2.4
      const len=radius*(.862+rng()*.18)
      const row=samples[len<2.21?0:len<4?1:len<6.14?2:len<8.42?3:4]
      const {geometry,spine,length:reach}=row[Math.floor(rng()*row.length)]
      const h=y+(rng()-.5)*.49
      const width=.83+rng()*.31,sag=.77+rng()*.39
      add(geometry,pineneedle,0,h,0,width,sag,len/reach,0xffffff,a)
      const at=t=>xyz(a,len*t,h+spine(t)*sag)
      if(rng()<.546&&tier>0&&tier<tiers-1)pendant(at(.938+rng()*.054),a,f)
      // Individual pin lights embedded in the boughs break up the outline.
      for(let j=0;j<5;j++){
        const anchor=new T.Vector3(...at(.72+rng()*.286))
        anchor.y+=rng()*.28-.092
        light(anchor,.037+rng()*.061)
      }
    }
  }
  // Growing and hanging ends meet the stem of the star.
  add(samples[0][2].geometry,pineneedle,0,leader-1.17,0,.61,.56,.89,0xffffff,0,-Math.PI/2)
  const tip=material({color:gold,metalness:.64,roughness:.24},
    vec3(10,5.21,1.32).mul(state.treeLight.smoothstep(.92,1)))
  add(star(false),tip,0,starY,0,starRadius/.78,starRadius/.78,starRadius/.78,0xffffff,-1.009)

  // The wire dips between irregular suspension points. Arc-length sampling
  // keeps bulbs at a similar spacing on both short and long festoons.
  let a=0
  const turns=17
  function suspension(angle){
    const f=angle/(turns*tau),y=2.31+f*(leader-2.66)
    const r=crownRadius(f)*(.893+rng()*.086)+.033
    return new T.Vector3(...xyz(angle,r,y+(rng()-.5)*.33))
  }
  let start=suspension(0)
  while(a<turns*tau){
    const f=a/(turns*tau),spacing=3.56+rng()*1.87
    a=Math.min(turns*tau,a+Math.min(1.02,spacing/crownRadius(f)))
    const end=suspension(a),length=start.distanceTo(end)
    const sag=Math.min(1,length*.22)*(.44+rng()*.7)
    const steps=Math.ceil(length/.219)
    let previous=start
    for(let j=1;j<=steps;j++){
      const t=j/steps,middle=start.clone().lerp(end,t)
      middle.y-=sag*4*t*(1-t)
      if(!low)connect(previous,middle,.012,0x2f402d)
      light(middle,.047+rng()*.039)
      if(j===steps&&rng()<.42){
        const drops=2+Math.floor(rng()*4)
        const bottom=middle.clone()
        bottom.y-=drops*.181
        if(!low)connect(middle,bottom,.009,0x5e5135)
        for(let d=1;d<=drops;d++)light(middle.clone().lerp(bottom,d/drops),.054)
      }
      previous=middle
    }
    start=end
  }

  // Present clusters leave irregular gaps through which the snowy root
  // mound is visible. Keep the box dimensions independent of tree height.
  add(ball,white,0,-.042,0,baseRadius,.61,baseRadius,0xf3f8ff)
  // Low flared branches hide the bottom of the trunk, with overlapping
  // drifts where the outer tips meet the ground.
  const hem=random(917)
  for(let i=0;i<32;i++){
    const a=i*tau/32,rad=7.74+hem()*.79
    const b=samples[3][Math.floor(hem()*4)]
    add(b.geometry,pineneedle,0,1.64+.26*hem(),0,1.27,.69,rad/b.length,0xffffff,a)
    add(ball,white,...xyz(a,rad-.57,.19),1.06+hem()*.73,.33+hem()*.26,1.37,0xf2f8ff,a)
  }
  const ringRadius=baseRadius+1.04
  const rail=new T.TorusGeometry(ringRadius,.033,6,256)
  add(rail,silk,0,.036,0,1,1,1,0xb2914e,0,Math.PI/2)
  for(let i=0;i<285;i++){
    const a=i*tau/285
    light(new T.Vector3(...xyz(a,ringRadius,.085)),.049)
  }
  for(let i=0;i<10;i++){
    const angle=tau*i/10+.11*rng()
    const n=i%3===0?2:3
    for(let j=0;j<n;j++){
      const a=angle+(j-(n-1)/2)*.137
      const r=9.53+rng()*.7
      const [x,,z]=xyz(a,r,0)
      const w=.65+rng()*.552,h=.68+rng()*.76,y=-.004+h*.5
      const wrapping=[claret,pine,gold,ivory][(i+j)%4],tint=wrapping===ivory?claret:rng()<.65?gold:ivory
      const yaw=a+(rng()-.5)*.32
      parcel=presents.length
      presents.push([x,z,yaw,w,h])
      add(box,paper,x,y,z,w,h,w,wrapping,yaw)
      add(box,paper,x,y+h*.43,z,w+.047,h*.15,w+.047,wrapping,yaw)
      add(box,white,x,y+h*.51,z,w+.022,.057,w+.022,0xf4f9ff,yaw)
      for(let k=0;k<2;k++)
        add(box,silk,x,y,z,w+.059,h+.104,.123,tint,yaw+k*Math.PI/2)
      ribbon(x,y+h*.5+.1,z,w*.38,tint,yaw,-1.14)
    }
  }
  const swappable=[]
  for(const [geo,parts] of poses)for(const [mat,items] of parts){
    const mesh=new T.InstancedMesh(geo,mat,items.length)
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    if(mat===pineneedle)mesh.name='云杉 · 承雪枝'
    if(ornaments.includes(mat))mesh.name='金红挂球'
    if(geo===cone)mesh.name='松果'
    if(geo===bulb)mesh.name='微光灯珠'
    if(mat===tip){mesh.name='八芒星';mesh.frustumCulled=false}
    // Skip castShadow on tiny bulbs, cones, collars, cords, knots, ground rail, and ornaments; keep shadows on trunk, presents & boughs (high/ultra).
    const heavyShadow=mat!==filament&&mat!==glint&&!ornaments.includes(mat)&&geo!==bulb&&geo!==collar&&geo!==cap&&geo!==cone&&geo!==cord&&geo!==knot&&geo!==rail&&(mat!==pineneedle||firDetail>=.5)
    mesh.castShadow=heavyShadow
    mesh.receiveShadow=true
    swappable.push([mesh,mat,solidOf.get(mat)||mat])
    group.add(mesh)
  }
  state.radiance.bake(emitters,atlas,presents)
  // The star has its own delayed specular and diffuse contribution.
  const glow=new T.PointLight(0xffdda1,0,95,2)
  glow.position.copy(group.position)
  glow.position.y+=starY
  glow.visible=false
  scene.add(glow)

  // A moving band of gold flecks leads the reveal up the crown. Keep a
  // handful drifting around the star after the final wave of lights.
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:new T.Color(5.2,2.75,.85)}),540)
  sparks.name='星尘'
  sparks.frustumCulled=false
  group.add(sparks)
  const seeds=Array.from({length:sparks.count},()=>[rng()*tau,rng(),rng(),rng()])
  let t=0,usingSolid=false
  return (dt=0)=>{
    t+=dt
    const reveal=state.reveal.value,lit=state.treeLight.value
    group.visible=reveal>0
    const wantSolid=reveal>=1
    if(wantSolid!==usingSolid){
      usingSolid=wantSolid
      for(const [mesh,revealMat,solidMat] of swappable)mesh.material=wantSolid?solidMat:revealMat
    }
    glow.intensity=T.MathUtils.smoothstep(lit,.92,1)*163
    glow.visible=glow.intensity>0
    const forming=reveal>0&&reveal<1
    sparks.count=0
    const energy=forming?Math.min(1,reveal*14,(1-reveal)*12):T.MathUtils.smoothstep(lit,.79,1)
    if(!energy)return
    for(let i=0;i<(forming?seeds.length:178);i++){
      const [phase,offset,width,speed]=seeds[i]
      const u=(offset+t*(.1+.12*speed))%1
      const y=forming?reveal*(treeHeight+4)-2+(u-.5)*7:u*treeHeight
      if(y<.13)continue
      const r=crownRadius((y-2)/31)+width*(forming?2.7:3.9)
      const a=phase+t*.34+u*1.9
      const size=energy*(.027+speed*.062)*Math.sin(Math.PI*u)*(.71+.28*Math.sin(t*2.2+phase))
      pose.position.set(...xyz(a,r,y))
      pose.rotation.set(0,a,.22)
      pose.scale.set(size,1.65*size,size)
      pose.updateMatrix()
      sparks.setMatrixAt(sparks.count++,pose.matrix)
    }
    sparks.instanceMatrix.clearUpdateRanges()
    sparks.instanceMatrix.addUpdateRange(0,sparks.count*16)
    sparks.instanceMatrix.needsUpdate=true
  }
}
