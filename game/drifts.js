import {dx as east,dz as south} from './breeze.js'
import {campusIcicles} from './campus-icicles.js'
import * as T from 'three/webgpu'
import {attribute,cameraPosition,cameraWorldMatrix,cos,float,min,positionLocal,positionWorld,sin,texture,uniform,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {pitchFinish} from './pitch-snow.js'
import {roofCaps,dormBrows} from './roof-snow.js'
import {perimeter} from './perimeter.js'
import {treeSite} from './tree-light.js'
import {random} from './world.js'

export const palms=[[110.8,-82.67],[116.4,-82.57],[133.2,-82.48],[138.2,-82.59]]
export const lamps=[[118.65,-82.2],[131.1,-82.3],[140.4,-82.4]]
const tau=Math.PI*2

// Rounded cross-sections sunk into the support at both edges. The base
// height stays fixed as the cap swells, even across the stair treads.
export function drifts(scene,noise,state,panels=[],atlas,quality){
  const points=[],base=[],idx=[],rng=random(344)
  const stepScale=!quality?1:quality.id==='low'?3.5:quality.id==='medium'?2.8:quality.id==='high'?2.2:1.6
  function bank(path,length,width,depth,rough=.25,loop=false,inwardCap=Infinity){
    const n=Math.max(2,Math.ceil(length/(.065*stepScale))),m=stepScale>1?Math.max(6,Math.round(12/Math.sqrt(stepScale))):12,phase=rng()*tau
    for(let i=0;i<=n;i++){
      const t=i/n,[x,y,z,nx,nz]=path(t),u=t*length
      const fade=loop?1:Math.sqrt(Math.min(1,u/width,(length-u)/width))
      const drift=Math.sin(phase+u*2.1)*.56+Math.sin(u*7)*.26+Math.sin(u*13.4+phase)*.18
      for(let j=0;j<=m;j++){
        const s=j/m*2-1
        const f=drift+.3*Math.cos(s*6+u*3.7)+.2*Math.sin(u*17+s*4)+.14*(rng()-.5)
        const h=depth*(Math.sqrt(Math.max(0,1-s*s))*(1+f*rough)*fade-.19)
        const span=width*(1+rough*drift*.64)*fade
        const a=(s>0?Math.min(span,inwardCap):span)*s
        const k=base.length
        points.push(x+a*nx,y+h,z+a*nz)
        base.push(y)
        // Cross-strip tangent first, then along the path, for upward normals.
        if(i&&j)idx.push(k-m-2,k,k-1,k-m-2,k-m-1,k)
      }
    }
  }
  const line=(x,y,z,length,w,h,rough,alongZ=false)=>bank(t=>alongZ?[x,y,z+t*length,-1,0]:[x+t*length,y,z,0,1],length,w,h,rough)
  const ring=(x,y,z,r,w,h,rough)=>bank(t=>{
    const a=t*tau,c=Math.cos(a),s=Math.sin(a)
    return [x+r*c,y,z+r*s,-c,-s]
  },tau*r,w,h,rough,true,r*.88)
  line(102.8,.059,-74.04,42.8,.62,.26,.49)
  line(103.45,.14,-71.46,41.6,.49,.19,.54)
  line(95.78,.06,-87.9,20.3,.65,.26,.52,true)
  line(93,3.79,-83.57,11.65,.38,.167,.16,true)
  line(94.43,.32,-83.2,10.9,.34,.211,.49,true)
  line(93.78,.59,-83.2,10.9,.32,.287,.48,true)
  line(102.43,3.32,-71.37,43.2,.139,.16,.24)
  line(116.73,6.14,-91.88,12.14,.147,.135,.27)
  // Drift along exposed plinths, leaving entrance openings clear.
  for(const x of [109.3,128.91])line(x,.06,-97.82,7.36,.52,.237,.46)
  for(const z of [-138.82,-117.77])line(109.17,.06,z,11.14,.44,.226,.47,true)
  for(const x of [33.5,65.5])line(x,.08,-1.76,23.92,.53,.254,.43)
  for(let i=0;i<8;i++)for(const side of [-1,1]){
    line(122.8+(side<0?-5.64:4.18),1.119-.1325*i,-91.73+i*.3875,1.46,.178,.123,.27)
  }
  for(const [x,z] of palms){
    ring(x,.062,z,1.53,.48,.253,.45)
    ring(x,.41,z,1.29,.127,.09,.19)
    ring(x,.54,z,.87,.377,.256,.57)
  }
  for(const [x,z] of lamps)ring(x,.062,z,.36,.32,.19,.5)
  for(const [x,z] of [[137.45,-72.04],[131.84,-72.19],[125.6,-71.97],[119.12,-72.11],[112.38,-72.02],[105.83,-72.16]])
    ring(x,.14,z,.53,.42,.275,.53)
  line(128.03,.548,-73.52,1.94,.236,.11,.32)
  line(128.03,.942,-73.28,1.94,.048,.061,.34)
  // 116 mm crossbars of the two goals. Leave the underside exposed.
  for(const x of [-41.5,48.5])line(x,2.632,-87.73,7.46,.051,.075,.24,true)
  perimeter({bank,line,ring,points,base,idx},stepScale)
  if(atlas){
    roofCaps(panels,atlas,{points,base,idx},{skipDetail:true,stepScale})
    dormBrows({points,base,idx},stepScale)
    line(106.963,5.17,-127.1,9.2,.064,.092,.3,true)
    // Follow the south access ramp on each side, including its handrails.
    for(const side of [-1,1]){
      const z=-94.9+side*.75
      bank(t=>[109.5+7.3*t,1.034+1.06*t,z,0,1],7.3,.023,.046,.22)
      bank(t=>[109.5+7.3*t,.07+1.05*t,z-side*.092,0,1],7.3,.134,.092,.42)
    }
    line(110.33,21.08,-138.7,32.5,.65,.38,.18,true)
    bank(t=>[122.68,21.08,-138.7+t*32.5,-1,0],32.5,.97,.426,.146)
    line(123.39,24.18,-142.7,44.36,.456,.32,.35,true)
    line(135.67,24.18,-142.7,44.36,.494,.35,.29,true)
  }
  // North dorm lawn sits 17 mm below the open pavers. Taper the berm
  // into both surfaces, rather than leaving the vertical lip exposed.
  for(const x of [80.601,90.199])line(x,.14,-44,33.8,.22,.077,.39,true)
  for(const z of [-44,-10.2])line(80.601,.14,z,9.598,.19,.069,.36)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('support',new T.Float32BufferAttribute(base,1))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mat=new T.MeshStandardNodeMaterial({side:T.FrontSide,roughness:.91})
  const h=attribute('support','float')
  mat.positionNode=vec3(positionLocal.x,h.add(positionLocal.y.sub(h).mul(state.snow)).sub(state.snow.oneMinus().mul(.045)),positionLocal.z)
  const q=positionWorld.xz.add(positionWorld.y.mul(.53))
  const patch=texture(noise,q.mul(.31))
  mat.colorNode=pitchFinish(mat,noise,state,.58).mul(patch.r.mul(.11).add(patch.g.mul(.1)).add(.9))
  state.radiance.attach(mat)
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=false
  mesh.receiveShadow=true
  mesh.name='积雪 · 场边设施、屋檐与雪埂'
  scene.add(mesh)
  const ice=campusIcicles(scene,state,random(5408),{side:T.FrontSide})
  const cut=new URLSearchParams(globalThis.location?.search)
  if(cut.has('short')||cut.has('orbit')||cut.has('glide')||cut.has('seasons')){
    // Deep cornice and longer pendants on the two library roof tiers.
    const rng=random(401),pose=new T.Object3D()
    const lines=[[-191.21,-32.14,18,9.66,8.13],[-187.7,-29.08,11.34,3.15,9.99]]
    const points=[]
    for(const [x,z,w,d,y] of lines){
      for(const [u,v,a,b] of [[0,d,w,0],[w,0,0,d],[0,0,w,0],[0,0,0,d]]){
        for(let t=0;t<a+b;t+=.105){
          const i=u+(a?t:0),j=v+(b?t:0)
          points.push([x+.9983*i+.057*j,y,z-.057*i+.9983*j])
        }
      }
    }
    const frost=new T.MeshStandardMaterial({color:0xe3f2ff,roughness:.84})
    const crystal=new T.MeshStandardMaterial({color:0xb5d7f2,roughness:.2,emissive:0x304153})
    const cap=new T.InstancedMesh(new T.SphereGeometry(1,10,7),frost,points.length)
    const spikes=new T.InstancedMesh(new T.ConeGeometry(1,1,7).rotateZ(Math.PI).translate(0,-.5,0),crystal,points.length)
    const sizes=points.map(()=>[.12+rng()*.12,.24+1.5*rng()**2,.035+rng()*.06])
    scene.add(cap,spikes)
    cap.frustumCulled=spikes.frustumCulled=false
    let last=-1
    const tick=ice.update
    ice.update=()=>{
      tick()
      const s=state.snow.value
      if(s===last)return
      last=s
      cap.visible=s>.02
      spikes.visible=s>.46
      const g=T.MathUtils.smoothstep(s,.46,1)
      points.forEach(([x,y,z],i)=>{
        const [r,h,w]=sizes[i]
        pose.position.set(x,y,z)
        pose.scale.set(.26*s,r*s,.26*s)
        pose.updateMatrix()
        cap.setMatrixAt(i,pose.matrix)
        pose.scale.set(w*g,h*g,w*g)
        pose.updateMatrix()
        spikes.setMatrixAt(i,pose.matrix)
      })
      cap.instanceMatrix.needsUpdate=spikes.instanceMatrix.needsUpdate=true
    }
  }
  return ()=>{
    mesh.visible=state.snow.value>.11
    ice.update()
  }
}

// Periodic fields move in world coordinates. Wrap at the outer boundary
// of each depth band, fading individual flakes on both sides of the seam.
// 100% GPU vertex-shader advection, billboarding, height culling & tinting:
// 0.0 ms per-frame CPU loop and 0 bytes/frame dynamic GPU buffer upload.
export function snowfall(scene,camera,state,atlas,light=null,quality){
  const rng=random(2512)
  const flakeScale=quality?.snowFlakeScale??1
  const tNode=uniform(0)
  const treeNode=state.treeLight?.isNode?state.treeLight:uniform(state.treeLight?.value??0)
  const winNode=state.windows?.isNode?state.windows:uniform(state.windows?.value??0)
  const camRight=cameraWorldMatrix.mul(vec4(1,0,0,0)).xyz
  const camUp=cameraWorldMatrix.mul(vec4(0,1,0,0)).xyz
  const treePos=vec3(...treeSite)
  const layers=[[12,Math.max(200,Math.round(2050*flakeScale)),.032],[35,Math.max(600,Math.round(10100*flakeScale)),.046],[94,Math.max(900,Math.round(17900*flakeScale)),.076]].map(([span,count,width],band)=>{
    const geo=new T.PlaneGeometry(1,1)
    const offsets=new Float32Array(count*3)
    const seeds=new Float32Array(count*4)
    for(let i=0;i<count;i++){
      const o3=i*3,o4=i*4
      offsets[o3]=rng()*span
      offsets[o3+1]=rng()*span
      offsets[o3+2]=rng()*span
      seeds[o4]=.56+rng()*.8
      seeds[o4+1]=(.5+rng())*width
      seeds[o4+2]=rng()*tau
      seeds[o4+3]=0
    }
    geo.setAttribute('aOffset',new T.InstancedBufferAttribute(offsets,3))
    geo.setAttribute('aSeed',new T.InstancedBufferAttribute(seeds,4))

    const off=attribute('aOffset','vec3')
    const sd=attribute('aSeed','vec4')
    const spd=sd.x,w=sd.y,phase=sd.z
    const angle=tNode.mul(spd).add(phase)
    const drift=tNode.mul(.56).add(sin(tNode.mul(.65).add(phase)).mul(.25))
    const wrap=v=>v.sub(float(span).mul(v.div(span).round()))
    const dx=wrap(off.x.add(float(east).mul(drift)).add(sin(angle).mul(.26)).sub(cameraPosition.x))
    const dy=wrap(off.y.sub(tNode.mul(spd)).add(sin(angle.mul(2)).mul(.067)).sub(cameraPosition.y))
    const dz=wrap(off.z.add(float(south).mul(drift)).add(cos(angle.mul(.82)).mul(.23)).sub(cameraPosition.z))
    const rSq=dx.mul(dx).add(dy.mul(dy)).add(dz.mul(dz))
    const r=rSq.max(1e-6).sqrt()
    const wp=cameraPosition.add(vec3(dx,dy,dz))

    const au=wp.x.add(308).div(512).clamp(.001,.999)
    const av=wp.z.add(248).div(512).clamp(.001,.999)
    const aUv=vec2(au,av)
    const atlasSample=texture(atlas,aUv).level(0)
    const groundH=atlasSample.r.mul(127.5).add(atlasSample.g.mul(255/512)).sub(8)

    const rMin=[.39,3.6,11][band],rMax=span*.495
    const rMinSq=rMin*rMin,rMaxSq=rMax*rMax
    const vis=rSq.lessThanEqual(rMaxSq).and(rSq.greaterThanEqual(rMinSq)).and(wp.y.greaterThanEqual(groundH))
    const fade=min(float(1),min(float(span*.5).sub(r).mul(.91),r.mul(1.1))).max(0)
    const sz=vis.select(w.mul(fade),float(0))
    const sx=sz.mul(sin(angle.mul(3)).mul(.21).add(.76)),sy=sz
    const ca=cos(angle),sa=sin(angle)
    const corner=attribute('position','vec3')
    const lx=corner.x.mul(sx),ly=corner.y.mul(sy)
    const rx=lx.mul(ca).sub(ly.mul(sa)),ry=lx.mul(sa).add(ly.mul(ca))

    // Warm illumination from Christmas tree + campus light field, evaluated once per vertex.
    const td=wp.sub(treePos)
    const tDistSq=td.x.mul(td.x).add(td.z.mul(td.z)).add(td.y.mul(td.y).mul(.25))
    const treePow=treeNode.mul(float(180).div(tDistSq.add(90)))
    let lamp=treePow.div(treePow.add(1))
    const entrance=float(1).sub(wp.x.sub(129).abs().mul(.06)).max(0)
      .mul(float(1).sub(wp.z.add(82.3).abs().mul(.21)).max(0))
      .mul(float(1).sub(wp.y.sub(4).abs().mul(.19)).max(0))
    const site=light?.texture
      ?texture(light.texture,aUv).level(0).r.mul(.78).mul(float(1).sub(wp.y.sub(7).abs().mul(.075)).max(.2))
      :float(0)
    lamp=lamp.add(winNode.mul(entrance.add(site)))
    const bright=sin(angle.mul(4)).mul(.25).add(.74)
    const flakeColor=vec3(lamp.mul(2.1).add(1),lamp.mul(.77).add(1),float(1.07).sub(lamp.mul(.12))).mul(bright)

    const material=new T.MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide})
    // Transparent quad corners are clipped; flakes stay out of depth.
    material.alphaTest=.035
    material.positionNode=wp.add(camRight.mul(rx)).add(camUp.mul(ry))
    material.colorNode=varying(flakeColor,'vFlakeColor_'+band)
    const d=uv().sub(.5).length()
    material.opacityNode=d.smoothstep(band===1?.17:.05,.5).oneMinus().mul([.86,.94,.72][band])

    const batch=new T.InstancedMesh(geo,material,count)
    // Static identity instance matrices (initialized once; never uploaded again).
    const mats=batch.instanceMatrix.array
    for(let i=0;i<count;i++){const o=i*16;mats[o]=mats[o+5]=mats[o+10]=mats[o+15]=1}
    batch.instanceMatrix.needsUpdate=true
    batch.frustumCulled=false
    batch.name='飞雪 · '+band
    batch.renderOrder=120+2-band
    batch.visible=false
    batch.count=0
    scene.add(batch)
    return {batch,count}
  })
  let time=0,lastFlakes=-1
  return dt=>{
    time=state.filmTime??(time+dt)
    tNode.value=time
    if(!state.treeLight?.isNode)treeNode.value=state.treeLight?.value??0
    if(!state.windows?.isNode)winNode.value=state.windows?.value??0
    const flakes=state.flakes.value
    if(flakes!==lastFlakes){
      lastFlakes=flakes
      const ratio=flakes>0?(flakes/3)**1.7:0
      for(const {batch,count} of layers){
        const limit=Math.floor(count*ratio)
        batch.count=limit
        batch.visible=limit>0
      }
    }
  }
}
