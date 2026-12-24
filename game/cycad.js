import {bendWind} from './breeze.js'
import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {attribute,mix,positionLocal,sin,time,vec3} from 'three/tsl'

// The outer ring of a cycad hangs down below the crown. Young fronds
// are shorter and upright. The old survey used a single sawtooth sheet.
export function frond(age,rng,detail=1){
  const xyz=[],rgb=[],index=[],bend=[]
  const length=(.78+.58*Math.sin(age*2.45))*(.86+rng()*.21)
  const rise=1.14-.93*age,drop=.15+.83*age
  const lean=rng()*.25-.125
  const center=t=>new T.Vector3(lean*t*t,rise*Math.sin(2.3*t)-drop*t*t,length*t)
  function vertex(p,c,f){
    xyz.push(p.x,p.y,p.z)
    rgb.push(c,c,c*.79)
    bend.push(f)
  }
  const mobile=detail<=.5,simple=detail<.95
  const rows=mobile?12:simple?Math.max(16,Math.round(14+24*detail)):72
  const rSides=mobile?3:simple?4:5
  for(let j=0;j<=rows;j++){
    const t=j/rows,p=center(t),w=.012*(1-t*.91)
    for(let i=0;i<rSides;i++){
      const a=i*2*Math.PI/rSides
      vertex(p.clone().add(new T.Vector3(Math.cos(a)*w,Math.sin(a)*w,0)),1.83,t*t)
      const k=rSides*j+i,b=rSides*j+(i+1)%rSides
      if(j)index.push(k-rSides,b-rSides,k,k,b-rSides,b)
    }
  }
  const startRow=mobile?2:Math.max(2,Math.round(rows*5/72))
  for(let j=startRow;j<rows;j++)for(const side of [-1,1]){
    if(age>.77&&rng()<.087)continue
    const t=(j+.21*side+rng()*.25)/rows,base=center(t)
    const width=(.0054+rng()*.0029)*(.91+.16*Math.sin(t*3.14))*(mobile?2.2:simple?1.35:1)
    const size=(.205+rng()*.052)*(.28+Math.sin(t*3.25)*.75)
    const tip=.28+rng()*.4-age*.27
    const hue=.71+rng()*.67
    if(simple){
      const bIdx=bend.length
      const p0=base.clone(),pMidL=base.clone(),pMidR=base.clone(),pTip=base.clone()
      const xm=.48*size,ym=size*(tip*.48-.46*.48*.48),zm=size*.48*(.32+.25*t)
      pMidL.x+=side*xm;pMidL.y+=ym-width*(.51-age*.7)-width*.44;pMidL.z+=zm-width
      pMidR.x+=side*xm;pMidR.y+=ym+width*(.51-age*.7)-width*.44;pMidR.z+=zm+width
      pTip.x+=side*size;pTip.y+=size*(tip-.46);pTip.z+=size*(.32+.25*t)
      vertex(p0,hue*.62,t*t)
      vertex(pMidL,hue*.96,t*t+.045)
      vertex(pMidR,hue*1.12,t*t+.045)
      vertex(pTip,hue*1.2,t*t+.095)
      index.push(bIdx,bIdx+1,bIdx+2,bIdx+1,bIdx+3,bIdx+2)
    }else{
      for(let r=0;r<=4;r++)for(let u=-1;u<=1;u++){
        const f=r/4,across=u*width*[.42,1,.91,.63,.025][r]
        const p=base.clone()
        p.x+=side*f*size
        p.y+=size*(tip*f-.46*f*f)+across*(.51-age*.7)-Math.abs(across)*.44
        p.z+=size*f*(.32+.25*t)+across
        vertex(p,hue*(u===0?1.27:.87)*(.62+.55*f),t*t+f*.095)
        const k=bend.length-1
        if(r&&u>-1)index.push(k-4,k-1,k,k-4,k,k-3)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('bend',new T.Float32BufferAttribute(bend,1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
export function cycads(world,wind,wet,rng,quality){
  if(quality?.coarseFlora)return {sample(){},finish(){}}
  const detail=quality?.floraDetail??.7
  const castSh=quality?.id!=='low'
  const groups=new Map()
  function sample(o,points){
    if(!/^(cycad-trunk-dark|cycad-frond-green|ec-cycad-deep|ec-cycad-aged|garden-frond)$/.test(o.material.name))return
    const trunk=o.material.name==='cycad-trunk-dark'
    const parent=trunk&&o.parent.name.startsWith('trunk')?o.parent.parent:o.parent
    if(!groups.has(parent))groups.set(parent,{bounds:new T.Box3(),old:[]})
    const entry=groups.get(parent)
    if(trunk)entry.bounds.union(new T.Box3().setFromArray(points))
    else entry.old.push(o)
  }
  function finish(){
    // Share ONE material and 7 frond geometries across all cycads (21 draws -> 7 draws!).
    const valid=[...groups.values()].filter(({bounds,old})=>!bounds.isEmpty()&&old.length>=2)
    if(!valid.length)return
    const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true})
    const p=positionLocal
    mat.positionNode=p.add(bendWind('frond',attribute('bend','float').mul(.061)))
    mat.roughnessNode=mix(.7,.46,wet)
    leafLight(mat,.46)
    mat.shadowSide=T.DoubleSide
    const transform=new T.Object3D(),tint=new T.Color()
    const palette=[0x879b3b,0x637f2e,0x476b24,0x33531e,0x3d5c24,0x59712c,0x8b8331]
    const perRing=Array.from({length:7},()=>({mats:[],cols:[]}))
    for(const {bounds,old} of valid){
      const center=bounds.getCenter(new T.Vector3())
      center.y=bounds.max.y-.077
      for(let k=0;k<7;k++){
        const age=k/6,count=k===0?6:10,bucket=perRing[k]
        for(let i=0;i<count;i++){
          transform.position.copy(center)
          transform.position.y+=.145-age*.21
          transform.rotation.set((rng()-.5)*.18,(i+rng()*.18)*6.283/count+k*2.399,(rng()-.5)*.36,'YXZ')
          transform.scale.setScalar(.91+rng()*.19)
          transform.updateMatrix()
          bucket.mats.push(transform.matrix.clone())
          bucket.cols.push(tint.setHex(palette[k]).multiplyScalar(.8+.53*rng()).clone())
        }
      }
      for(const o of old)o.visible=false
    }
    for(let k=0;k<7;k++){
      const {mats,cols}=perRing[k]
      if(!mats.length)continue
      const mesh=new T.InstancedMesh(frond(k/6,rng,detail),mat,mats.length)
      mesh.name='苏铁 · 羽叶 '+k
      mesh.castShadow=castSh
      mesh.receiveShadow=true
      for(let i=0;i<mats.length;i++){mesh.setMatrixAt(i,mats[i]);mesh.setColorAt(i,cols[i])}
      mesh.computeBoundingSphere()
      world.add(mesh)
    }
  }
  return {sample,finish}
}
