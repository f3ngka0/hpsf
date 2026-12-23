import {bendWind} from './breeze.js'
import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {attribute,positionLocal,positionWorld,sin,texture,uv,vec2,vec3,mix,time,materialColor} from 'three/tsl'

const tau=Math.PI*2,up=new T.Vector3(0,1,0)
const cellSize=7
const hedge=/^(tb-purple-leaf|dp-gold-tips|final-hedge|garden-foliage-\d|hedge-.+|leaf-croton-bronze|canopy-(?:ave-|cen-|drm-)?leaf-.+|canopy-pine-dark|tb-hedge-.+|tb-leaf-bright|spt-(?:shrub-dark|leaf-c)|wc-shrub-yellow|lake-(?:hedge|leaf-lush|leaf-gold)|drm-leaf(?:-light)?|sou-burgundy-leaf|flower-cen-.+|edge-foliage-.+)$/
const tree=/^(?:leaf-(?:light|mid|dark)|spt-pine-leaf-[ab]|wc-leaf-.+)$/
const cards=/^flora-card-(?:broadleaf|shrub|willow)-[lmd]$|^(?:shrub-spray-alpha|willow-frond-alpha)$/

// Keep the low-resolution crowns as the inner shadow mass. Thin them with
// the same world-space pattern for shadows, planar reflections and colour.
export function thinFoliage(mat,n,noise){
  const solid=hedge.test(n)||tree.test(n)
  if(!solid&&!cards.test(n))return
  const p=positionWorld
  const grain=texture(noise,p.xz.add(p.y.mul(vec2(.37,.79))).mul(.96)).r
  if(solid){
    // Keep inner hedge/crown cores opaque so Hardware Early-Z & Hi-Z stay intact!
    // Outer canopy sprays & twigs provide the cutout leafy silhouette.
    mat.colorNode=materialColor.rgb.mul(vec3(.64,.71,.52)).mul(grain.mul(.78).add(.58))
  }else{
    mat.colorNode=materialColor.mul(vec3(.96,1.04,.82))
    mat.alphaTest=.44
    mat.opacityNode=grain.mul(.32).add(.84)
  }
  mat.roughness=.79
}

// One curved petiole and a set of alternating leaves. UV x is signed
// distance from the midrib. The surface folds at x=0 and twists at the tip.
export function twig(narrow=false,detail=1){
  const pos=[],color=[],tex=[],flex=[],idx=[]
  function pt(x,y,z,k,u,t,bend){
    pos.push(x,y,z)
    color.push(k,k,k)
    tex.push(u,t)
    flex.push(bend)
  }
  const simple=detail<.95
  const count=narrow?(simple?(detail>=.8?14:10):18):(simple?(detail>=.8?10:7):12)
  const stemSegs=simple?2:3,stemSides=simple?3:4
  for(let j=0;j<=stemSegs;j++){
    const t=j/stemSegs,r=.0036*(1-.87*t)
    for(let k=0;k<stemSides;k++){
      const a=k*tau/stemSides
      pt(.016*t*t+Math.cos(a)*r,.205*t,.012*t+Math.sin(a)*r,.32,2,0,t)
      const i=stemSides*j+k,b=stemSides*j+(k+1)%stemSides
      if(j)idx.push(i-stemSides,i,b,b,b-stemSides,i-stemSides)
    }
  }
  for(let i=0;i<count;i++){
    const f=(i+1)/count,h=.205*f,a=i*2.398+.28*Math.sin(i*3.1)
    const ca=Math.cos(a),sa=Math.sin(a)
    const reach=(narrow?.167:.108)*(1-.37*f+.13*Math.sin(i*4))*(simple?1.15:1)
    const width=reach*(narrow?.07:.297)*(simple?1.15:1)
    const amount=.61+.38*f+.13*Math.sin(i*17)
    const slope=(narrow?-.64:-.34)+f*.98+.11*Math.cos(i)
    const twist=.36*Math.cos(i*2.4)
    const base=flex.length
    if(simple){
      // 4-tri folded diamond blade (2x fewer tris/leaf, same curved silhouette).
      for(const t of [0,.48,1]){
        const w=width*1.36
        for(const k of (t===0||t===1?[0]:[-1,0,1])){
          const l=k*w,d=t*reach
          const rise=reach*(t*slope+t*(1-t)*(.78+.35*Math.sin(i)))
          pt(.016*f*f+ca*d-sa*l,h+rise-Math.abs(l)*.26+twist*l*(2*t-1),
            .012*f+sa*d+ca*l,amount*(.64+.44*t)*(k===0?1.09:1),k*1.36,t,f+t*.22)
        }
      }
      for(const j of [0,1,2,0,2,3,1,4,2,2,4,3])idx.push(base+j)
    }else{
      for(const t of [0,.34,.68,1]){
        const w=width*(t<.5?1.39:1.31)
        for(const k of (t===0||t===1?[0]:[-1,0,1])){
          const l=k*w,d=t*reach
          const rise=reach*(t*slope+t*(1-t)*(.78+.35*Math.sin(i)))
          pt(.016*f*f+ca*d-sa*l,h+rise-Math.abs(l)*.26+twist*l*(2*t-1),
            .012*f+sa*d+ca*l,amount*(.64+.44*t)*(k===0?1.09:1),k*1.36,t,f+t*.22)
        }
      }
      for(const j of [0,1,2,0,2,3,1,4,5,1,5,2,2,5,6,2,6,3,4,7,5,5,7,6])idx.push(base+j)
    }
  }
  const g=new T.BufferGeometry()
  for(const [name,arr,stride] of [['position',pos,3],['color',color,3],['uv',tex,2],['flex',flex,1]])
    g.setAttribute(name,new T.Float32BufferAttribute(arr,stride))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function leafMaterial(noise,wet,wind){
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true})
  const u=uv().x.abs(),v=uv().y
  // Clip the folded blade to a tapered, slightly asymmetric outline.
  // Petioles have a separate UV island at x=2.
  const blade=v.mul(v.oneMinus()).mul(4.03).mul(v.mul(-.18).add(1.09))
  const serration=sin(v.mul(112).add(uv().x.mul(3))).mul(.014)
  mat.maskNode=u.greaterThan(1.7).or(u.lessThanEqual(blade.add(serration).add(.035)))
  const midrib=u.smoothstep(.008,.047).oneMinus()
  const edge=u.sub(blade).smoothstep(-.11,0)
  const t=v.sub(u.mul(.12)).sub(u.mul(u).mul(.042))
  const side=sin(t.mul(51).add(sin(v.mul(22)).mul(.41))).smoothstep(.84,1).mul(u.oneMinus().saturate())
  const freckles=texture(noise,uv().mul(vec2(.29,.7))).r
  const veins=midrib.mul(.48).add(side.mul(.16)).add(edge.mul(.088))
  const wax=mix(vec3(.91,.98,.89),vec3(1.08,1,.76),v).mul(freckles.mul(.51).add(.76)).add(vec3(1.4,1,.52).mul(veins))
  mat.colorNode=mix(wax,vec3(1.12,.57,.28),u.smoothstep(1.35,1.8))
  mat.roughnessNode=mix(.76,.49,wet).add(freckles.sub(.5).mul(.26))
  const p=positionLocal,bend=attribute('flex','float')
  mat.positionNode=p.add(bendWind('leaf',bend))
  mat.shadowSide=T.DoubleSide
  return leafLight(mat,.62)
}

// Permanent spatial batches let each camera cull offscreen cells without swapping detail.
export function botany(world,noise,wet,wind,random,quality){
  const densityScale=quality?.twigDensity??1
  const floraDetail=quality?.floraDetail??1
  if(quality?.twigDist===0||densityScale<=0)return {sample(){},finish(){}}
  const cells=new Map(),geos=[twig(false,floraDetail),twig(true,floraDetail)],material=leafMaterial(noise,wet,wind)
  const soil=new Map()
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
  const round=random(1169)
  let serial=0
  function sample(o,points,idx){
    if(densityScale<=0)return
    const name=o.material.name
    if(name==='soil-corridor'&&/^earth/.test(o.name)){
      const id=o.parent
      if(!soil.has(id))soil.set(id,new T.Box3())
      soil.get(id).union(new T.Box3().setFromArray(points))
    }
    const slot=hedge.test(name),large=tree.test(name),card=cards.test(name)
    if(name==='spt-pine-leaf-a'||name==='spt-pine-leaf-b')return
    if(!slot&&!large&&!card||!o.visible)return
    if(/^planter-north-/.test(o.parent.name)||o.name==='mon-leaves')return

    const willow=/willow/.test(name),shrub=/shrub/.test(name)
    const tint=/bronze|purple|burgundy/.test(name)?0x975036:/redflw|flower-cen-red/.test(o.name+' '+name)?0x7e3322:
      /gold|lime|bright|yellow/.test(name)||o.name==='mon-hedge'?0x9cb542:
      /-d$|dark|deep/.test(name)?0x41612f:/-l$|light/.test(name)?0x759244:0x577839
    const isMedCard=floraDetail<=.75&&card&&!shrub&&!willow
    const size=slot?.94:shrub?1.09:1.32*(isMedCard?1.22:1)
    const density=(slot?79:large?19:shrub?17:willow?7:5.6*(isMedCard?.55:1))*densityScale
    for(let i=0;i<idx.length;i+=3){
      a.fromArray(points,idx[i]*3)
      b.fromArray(points,idx[i+1]*3).sub(a)
      c.fromArray(points,idx[i+2]*3).sub(a)
      const area=n.crossVectors(b,c).length()*.5
      if(area===0)continue
      n.normalize()
      if(slot&&n.y<-.72)continue
      const keyX=Math.floor((a.x+(b.x+c.x)/3)/cellSize)
      const keyZ=Math.floor((a.z+(b.z+c.z)/3)/cellSize)
      const key=keyX+2048*keyZ
      if(!cells.has(key))cells.set(key,{items:[]})
      const count=Math.floor(area*density+round())
      if(!count)continue
      cells.get(key).items.push({uv:o.geometry?.attributes?.uv,p:points,idx,i,count,seed:++serial,tint,size,card,willow,slot})
    }
  }
  const pose=new T.Object3D(),tint=new T.Color(),dir=new T.Vector3()
  function allocate(index,count){
    if(!count)return
    const m=new T.InstancedMesh(geos[index],material,count)
    m.name=index?'柳树 · 垂枝':'常驻 · 复叶与枝梢'
    // Source fans already cast the crown silhouette into the sun atlas.
    m.userData.fineShoots=true
    m.castShadow=false
    m.receiveShadow=true
    m.count=0
    world.add(m)
    return m
  }
  function expand(cell){
    const totals=[0,0]
    for(const f of cell.items)totals[+f.willow]+=f.count
    cell.live=totals.map((count,i)=>allocate(i,count))
    for(const f of cell.items){
      const {p,idx,i,card,willow,slot,size}=f,mesh=cell.live[+willow]
      const r=random(f.seed*3779)
      a.fromArray(p,idx[i]*3)
      b.fromArray(p,idx[i+1]*3).sub(a)
      c.fromArray(p,idx[i+2]*3).sub(a)
      n.crossVectors(b,c).normalize()
      for(let k=0;k<f.count;k++){
        // The broadleaf cards are fans with a raised central vertex.
        // Bias the shoots inwards so their tips follow the branch, not
        // the rectangular corners of the transparent texture.
        const s=Math.sqrt(r()),t=r()
        pose.position.copy(a).addScaledVector(b,s*(1-t)).addScaledVector(c,s*t)
        if(card){
          for(let t=0;t<3;t++){
            const j=idx[i+t]
            if(Math.abs(f.uv?.getX(j)-.5)<.02){
              pose.position.lerp(dir.fromArray(p,j*3),.09+r()*.28)
              break
            }
          }
        }
        if(pose.position.y<.03)continue
        dir.copy(n).multiplyScalar(card?.39:1)
        dir.x+=r()-.5
        dir.z+=r()-.5
        dir.y+=willow?-1.15:slot?.39+r()*.34:r()-.18
        dir.normalize()
        const scale=size*(.72+.66*r())
        pose.position.addScaledVector(dir,scale*(card?-.14+r()*.074:-.086+r()*.038))
        pose.quaternion.setFromUnitVectors(up,dir)
        pose.rotateY(r()*tau)
        pose.scale.setScalar(scale)
        pose.updateMatrix()
        const j=mesh.count++
        mesh.setMatrixAt(j,pose.matrix)
        tint.setHex(f.tint).multiplyScalar((.86+r()*.43)*(1+dir.y*.13))
        tint.r*=.77+r()*.46
        tint.b*=.78+r()*.4
        mesh.setColorAt(j,tint)
      }
    }
    for(const m of cell.live)if(m){
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
      m.computeBoundingSphere()
    }
  }
  function finish(){
    if(densityScale<=0){cells.clear();soil.clear();return}
    for(const cell of cells.values())expand(cell)
    cells.clear()
    const r=random(612)
    const entries=[]
    for(const box of soil.values()){
      const root=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
      const strip=size.z>5
      const count=Math.max(12,Math.round((strip?4100:140)*densityScale))
      for(let i=0;i<count;i++){
        const a=r()*tau,dist=.47+r()**2*.49
        const dx=strip?(r()-.5)*size.x:Math.cos(a)*dist
        const dz=strip?(r()-.5)*size.z:Math.sin(a)*dist
        pose.position.set(root.x+dx,box.max.y-(strip?.012:.028),root.z+dz)
        pose.rotation.set((r()-.5)*1.2,a,(r()-.5)*1.3,'YXZ')
        const k=.3+.28*r()+Math.sin(dx*6+dz*4)*.12
        pose.scale.set(k,k*(strip?.58:1),k)
        pose.updateMatrix()
        const c=tint.setHex(r()<.09?0xa18b41:r()<.61?0x6e8233:0x4b642b).multiplyScalar(.57+r()*.82)
        entries.push([pose.matrix.clone(),c.clone()])
      }
    }
    soil.clear()
    if(entries.length){
      const plants=new T.InstancedMesh(geos[0],material,entries.length)
      plants.name='墙脚与树池 · 自生草'
      plants.castShadow=false
      plants.receiveShadow=true
      for(let i=0;i<entries.length;i++){
        plants.setMatrixAt(i,entries[i][0])
        plants.setColorAt(i,entries[i][1])
      }
      plants.computeBoundingSphere()
      world.add(plants)
    }
  }
  return {sample,finish}
}
