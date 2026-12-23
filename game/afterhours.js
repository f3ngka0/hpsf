import * as T from 'three/webgpu'
import {positionWorld,normalWorldGeometry,cameraPosition,vec3,Fn,reflect,mix,diffuseColor} from 'three/tsl'
import {rooms} from './stories.js'
import {traceVolume} from './light.js'

// Survey only the two teaching blocks. Training-centre glazing stays intact.
export function surveyNight(plan,o,pts,index){
  const m=o.material.name
  if(/^cen-t[12]-win/.test(m)){
    for(let i=0;i<index.length;i+=3){
      const b=new T.Box3()
      for(let j=i;j<i+3;j++)b.expandByPoint(new T.Vector3().fromArray(pts,3*index[j]))
      const s=b.getSize(new T.Vector3()),p=b.getCenter(new T.Vector3())
      const side=s.x<s.z,w=side?s.z:s.x
      if(w<1||s.y<.67)continue
      const axis=side?p.x:p.z,u=side?p.z:p.x
      const school=m.startsWith('cen-t1')?1:2
      const sign=side?(p.x>130?1:-1):p.z<(school===1?46:0)?-1:1
      const y=p.y,h=s.y,level=Math.floor(y/(school===1?3.5:3.55))
      const key=[school,Math.round(axis*5),Math.round(u*10),level].join('/')
      plan.bays.set(key,{school,sign,side,axis,u,y,h,w,level})
    }
  }
  if(/^(cen-lamp-globe|wc-lamp-glass|ec-lamp-globe|lamp-glass)$/.test(m)&&!o.name.startsWith('mu-led')){
    // Merge the petals of multi-globe lanterns around a single pole.
    for(let i=0;i<pts.length;i+=3){
      const p=new T.Vector3().fromArray(pts,i)
      let lamp=plan.lamps.find(l=>l.anchor.distanceToSquared(p)<3.24)
      if(!lamp){lamp={anchor:p,bounds:new T.Box3()};plan.lamps.push(lamp)}
      lamp.bounds.expandByPoint(p)
    }
  }
}

// Clip the visible shell only, after static geometry batching. The survey
// and collision BVH retain the original sealed envelope. Vertices carry
// world coordinates followed by the original local position, normal and UV.
export function subtractPane(poly,axis,lo,hi,bottom,top){
  const out=[]
  for(const [k,limit,sign] of [[axis,lo,1],[axis,hi,-1],[1,bottom,1],[1,top,-1]]){
    const inside=[],outside=[]
    let a=poly.at(-1)
    for(const b of poly){
      const da=(a[k]-limit)*sign,db=(b[k]-limit)*sign
      if((da<0)!==(db<0)){
        const t=da/(da-db)
        const v=a.map((x,i)=>x+(b[i]-x)*t)
        inside.push(v);outside.push(v)
      }
      ;(db<0?outside:inside).push(b)
      a=b
    }
    if(outside.length>=3)out.push(outside)
    if(inside.length<3)break
    poly=inside
  }
  return out
}

function openWalls(scene,bays){
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
    const m=o.material
    if(!o.isMesh||!m?.isNodeMaterial||!/^(cen-white-verttile|cen-blue-vivid|cen-blue-band|cen-t[12]-win.*)$/.test(m.name))return
    m.maskNode=null
    const g=o.geometry,{position,normal,uv}=g.attributes
    const src=[],v=new T.Vector3()
    for(let i=0;i<position.count;i++){
      const p=v.fromBufferAttribute(position,i).toArray()
      src.push([...v.applyMatrix4(o.matrixWorld),...p,normal.getX(i),normal.getY(i),normal.getZ(i),uv?.getX(i)??0,uv?.getY(i)??0])
    }
    const pos=[],norm=[],tex=[]
    let changed=false
    const idx=g.index?.array??src.map((_,i)=>i)
    for(let i=0;i<idx.length;i+=3){
      const tri=[src[idx[i]],src[idx[i+1]],src[idx[i+2]]]
      let polys=[tri]
      const min=[0,1,2].map(k=>Math.min(...tri.map(v=>v[k])))
      const max=[0,1,2].map(k=>Math.max(...tri.map(v=>v[k])))
      if(max[1]-min[1]>.001)for(const b of bays){
        const a=b.side?0:2,u=2-a
        if(max[a]-min[a]>.018||Math.abs(min[a]-b.axis)>.183)continue
        const lo=b.u-b.w*.5+.024,hi=b.u+b.w*.5-.024,bottom=b.y-b.h*.5+.024,top=b.y+b.h*.5-.024
        if(max[1]<=bottom||min[1]>=top||max[u]<=lo||min[u]>=hi)continue
        changed=true
        polys=polys.flatMap(poly=>poly.every(v=>v[u]<=lo)||poly.every(v=>v[u]>=hi)||
          poly.every(v=>v[1]<=bottom)||poly.every(v=>v[1]>=top)?[poly]:subtractPane(poly,u,lo,hi,bottom,top))
      }
      for(const poly of polys)for(let j=2;j<poly.length;j++){
        for(const p of [poly[0],poly[j-1],poly[j]]){
          pos.push(...p.slice(3,6));norm.push(...p.slice(6,9));tex.push(p[9],p[10])
        }
      }
    }
    if(!changed)return
    const result=new T.BufferGeometry()
    result.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    result.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
    if(uv)result.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
    g.dispose()
    o.geometry=result
  })
}

export function roomKey(b){
  const {school,side,u,axis,level}=b
  const zone=side?20+Math.floor(u/9):school===1?(u<-68?Math.floor((u+92)/8.5):3+[-58,-47,-37].filter(k=>u>k).length):
    axis>16?12+Math.floor((u+91)/9):axis>11?15:[-72,-58,-45,-32].filter(k=>u>k).length
  return [school,level,zone]
}

function sampleRoom(b){
  if(b.school===2&&!b.side&&Math.abs(b.axis-7.66)<.15)
    return rooms.find(r=>r.level===b.level&&Math.abs(r.x-b.u)<3.3)
}

export function usage(b){
  const [school,level,zone]=roomKey(b)
  const sample=sampleRoom(b)
  if(sample)return sample.light?2:0
  const n=(level*61+zone*97+school*389+17)
  const r=Math.sin(n*73.11)*9283.1
  const chance=[.46,.82,.69,.49,.24][level]??.17
  return r-Math.floor(r)>chance?0:1+n%3
}


export function classrooms(scene,space,state,plan,quality){
  const q=quality??state?.quality
  const lite=q?.shaderTier==='lite'
  const bays=[...plan.bays.values()]
  openWalls(scene,bays)
  const root=new T.Group()
  root.name='教学楼 · 晚自习'
  scene.add(root)
  const parts=new Map(),pose=new T.Object3D(),shape=new T.BoxGeometry(),pane=new T.PlaneGeometry(1,1)
  const glass=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.FrontSide})
  const view=positionWorld.sub(cameraPosition).normalize(),normal=normalWorldGeometry
  const ray=reflect(view,normal)
  const fresnel=normal.dot(view).abs().oneMinus().pow(4)
  if(lite){
    // 0-raymarch sky-gradient reflection for mobile/lite tier.
    const sky=mix(vec3(.32,.45,.60),vec3(.72,.84,.96),ray.y.mul(.5).add(.5).saturate())
    const env=mix(vec3(.14,.18,.22),sky,ray.y.smoothstep(-.15,.12))
    glass.colorNode=env.mul(vec3(.74,.91,1)).mul(state.night.mul(-.72).add(1))
  }else{
    glass.colorNode=Fn(()=>traceVolume(space.grid,positionWorld.add(ray.mul(1.1)),ray,12))()
      .mul(vec3(.74,.91,1)).mul(state.night.mul(-.72).add(1))
  }
  glass.opacityNode=fresnel.mul(.47).add(mix(.205,.125,state.night))
  const frame=new T.MeshStandardMaterial({roughness:.42,metalness:.27})
  const finishes=[0,1,2,3].map(i=>{
    const m=new T.MeshStandardNodeMaterial({roughness:.8})
    const tone=[vec3(.012,.019,.032),vec3(.67,.45,.28),vec3(.54,.58,.63),vec3(.47,.39,.28)][i]
    const level=state.windows.smoothstep(i*.12,.58+i*.12)
    const gradient=positionWorld.y.mul(1.7).sin().mul(.11).add(.87)
    m.emissiveNode=diffuseColor.rgb.mul(mix(vec3(.087),tone,level)).mul(gradient)
    return m
  })
  const tubes=[0,1,2,3].map(i=>{
    const m=new T.MeshStandardNodeMaterial()
    m.emissiveNode=vec3(1,.91,.77).mul(state.windows.smoothstep(i*.12,.58+i*.12)).mul([0,2.8,3.5,1.73][i])
    return m
  })
  let base,angle
  function box(m,c,x,y,z,w,h,d,yaw=0){
    pose.position.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,angle).add(base)
    pose.rotation.set(0,angle+yaw,0)
    pose.scale.set(w,h,d);pose.updateMatrix()
    if(!parts.has(m))parts.set(m,[])
    parts.get(m).push([pose.matrix.clone(),new T.Color(c)])
  }
  const groups=new Map()
  for(const b of bays){
    const {school,side,axis,sign,u,w,h,y,level}=b
    angle=side?sign*Math.PI/2:sign<0?Math.PI:0
    base=side?new T.Vector3(axis,y,u):new T.Vector3(u,y,axis)
    const use=usage(b),m=finishes[use]
    for(const s of [-1,1]){
      box(frame,0xd3d6ce,s*(w/2-.032),0,-.107,.075,h,.263)
      box(frame,0xbfc2b7,0,s*(h/2-.031),-.107,w,.075,.265)
    }
    const cols=Math.max(2,Math.round(w/.83))
    for(let j=1;j<cols;j++)box(frame,0xadb5b6,w*(j/cols-.5),0,-.025,.042,h,.088)
    box(frame,0xc5c9c5,0,h*.225,-.026,w,.048,.092)
    box(glass,0xffffff,0,0,-.055,w-.07,h-.07,1)
    if(sampleRoom(b))continue
    const seed=Math.abs(Math.sin(u*25+y*3))
    for(const s of [-1,1]){
      const span=w*(s<0?.073+.41*seed**4:.046+.347*(1-seed)**2)
      const n=Math.ceil(span/.085)
      for(let k=0;k<n;k++){
        const fold=k%2===0
        box(m,fold?0x316767:0x1f4f55,s*(w*.5-(k+.5)*span/n),-.044,-.33+Math.sin(k*.74)*.024,
          span/n*1.42,h+.27,.027,fold?.67:-.67)
      }
    }
    const key=roomKey(b).join('/')+'/'+Math.round(axis)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(b)
  }
  for(const list of groups.values()){
    const b=list[0],{school,level,axis,sign,side}=b,use=usage(b),m=finishes[use]
    const lo=Math.min(...list.map(q=>q.u-q.w/2))-.18,hi=Math.max(...list.map(q=>q.u+q.w/2))+.18
    const width=hi-lo,u=(hi+lo)/2,depth=side?2.25:school===1?3.66:axis>12?3.85:axis<0?3.13:4.42
    const step=school===1?3.5:3.55,bottom=level*step
    base=side?new T.Vector3(axis,bottom,u):new T.Vector3(u,bottom,axis)
    angle=side?sign*Math.PI/2:sign<0?Math.PI:0
    const panel=(...a)=>box(m,...a)
    base.addScaledVector(new T.Vector3(Math.sin(angle),0,Math.cos(angle)),-.175)
    panel(0xb5b3a8,0,.04,-depth/2,width,.08,depth)
    panel(0xd9dbd1,0,step-.12,-depth/2,width,.17,depth)
    panel(0xc1bfad,0,step/2,-depth,width,step,.07)
    panel(0x46685e,0,.59,-depth+.056,width,1.02,.05)
    for(const s of [-1,1])panel(0xb6b7a8,s*width/2,step/2,-depth/2,.058,step,depth)
    const length=Math.min(3.8,width*.68)
    panel(0x875c34,0,1.74,-depth+.062,length,1.34,.069)
    panel(0x193d35,0,1.74,-depth+.104,length-.075,1.25,.023)
    for(const f of [-.25,0,.25])panel(0x95724d,f*length,1.74,-depth+.13,.023,1.27,.032)
    const columns=Math.max(1,Math.floor(width/1.12))
    for(let col=0;col<columns;col++){
      const x=width*((col+.5)/columns-.5)
      for(let row=0;row<Math.floor((depth-.61)/1.08);row++){
        const z=-1-row*1.08
        panel(0xb77a48,x,.77,z,.69,.046,.469)
        panel(0x774527,x,.634,z-.12,.61,.211,.21)
        panel(0x94572e,x,.43,z+.437,.36,.046,.319)
        for(const s of [-1,1]){
          panel(0x7d4a29,x+s*.29,.405,z,.045,.73,.178)
          panel(0x704627,x+s*.14,.23,z+.432,.034,.4,.181)
        }
        const v=Math.sin(11*col+row*7+u)
        if(v>-.55)panel(v>.5?0x427573:0xc4b693,x+.159,.805+(v+.55)*.072,z,.198,.026+(v+.55)*.144,.215)
      }
    }
    const count=Math.ceil(width/3.3)
    for(let j=0;j<count;j++){
      const x=width*((j+.5)/count-.5)
      for(let z=-1.42;z>-depth+.57;z-=2.64){
        panel(0xa7a79b,x,step-.58,z,.185,.055,1.32)
        for(const s of [-1,1]){
          box(tubes[use],0xe7eade,x+s*.048,step-.625,z,.032,.033,1.25)
          panel(0x4f5757,x,step-.38,z+s*.53,.008,.39,.008)
        }
      }
    }
  }
  for(const [z,x0,n,floors,pitch] of [[8.96,-68.6,6,5,3.55],[53,-65,7,4,3.5]]){
    base=new T.Vector3();angle=0
    for(let f=0;f<floors;f++)for(let i=0;i<n;i++){
      box(tubes[(f+i)%4===0?0:1],0xefe9d8,x0+i*6.46,(f+1)*pitch-.25,z,1.04,.057,.152)
    }
  }
  for(const [material,items] of parts){
    const mesh=new T.InstancedMesh(material===glass?pane:shape,material,items.length)
    items.forEach(([mat,color],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,color)})
    mesh.receiveShadow=material!==glass
    mesh.castShadow=false
    root.add(mesh)
  }
  root.userData={bays:bays.length,rooms:groups.size,lit:bays.filter(usage).length}
}
