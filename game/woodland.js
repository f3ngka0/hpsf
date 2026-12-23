import {bendWind} from './breeze.js'
import {bark} from './canopy.js'
import * as T from 'three/webgpu'
import {attribute,positionLocal,texture,vec3,mix} from 'three/tsl'
import {barkTexture} from './wood-grain.js'
import {twig,leafMaterial} from './botany.js'

const V=T.Vector3,up=new V(0,1,0),tau=Math.PI*2
const horizontal=(a,r,y=0)=>new V(Math.cos(a)*r,y,Math.sin(a)*r)
const seedStream=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)

// Imported rows are a single mesh containing unconnected trunk and limb
// tubes. Recover the end rings without relying on meshopt vertex order.
export function splitWood(p,idx){
  const parent=Uint32Array.from({length:p.length/3},(_,i)=>i)
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(let i=0;i<idx.length;i+=3){
    const a=root(idx[i])
    parent[root(idx[i+1])]=a
    parent[root(idx[i+2])]=a
  }
  const parts=new Map()
  for(let i=0;i<parent.length;i++){
    const k=root(i)
    if(!parts.has(k))parts.set(k,[])
    parts.get(k).push(new V().fromArray(p,3*i))
  }
  return [...parts.values()].map(section)
}

function section(points){
  const box=new T.Box3().setFromPoints(points)
  const span=box.max.y-box.min.y
  const end=y=>new T.Box3().setFromPoints(points.filter(v=>Math.abs(v.y-y)<Math.max(.018,Math.min(.18,span*.14))))
  const foot=end(box.min.y),tip=end(box.max.y)
  const d=foot.getSize(new V())
  return {box,lo:foot.getCenter(new V()),hi:tip.getCenter(new V()),radius:(d.x+d.z)*.25}
}

export function treeGroup(o){
  for(let group=o.parent;group;group=group.parent){
    if(/^(broadleaf-track-\d+|street-tree-[ns])$/.test(group.name))return group
  }
}

export function trackFan(o){
  return /^flora-card-broadleaf-/.test(o.material.name)&&!!treeGroup(o)?.name.startsWith('broadleaf-track-')
}

export function woodSurvey(quality){
  const skipReplace=!!quality?.skipWoodReplace
  const singles=new Map(),rows=[],rowObjects=[],shrubs=[]
  function sample(o,p,idx){
    if(!o.visible)return
    const name=o.userData.name||o.name
    if(name==='ave-topiary'){
      for(const {box} of splitWood(p,idx))shrubs.push(box)
      return
    }
    if(/^(?:sports-broadleaf-trees|(?:ave|cen|dorm|dorm-screen|sou|ntd|ne|dx|garden|library)-broadleaf)-bark$/.test(name)){
      const parts=splitWood(p,idx)
      const trees=parts.filter(s=>s.lo.y<.75&&s.hi.y>1.32&&s.radius>.04)
      if(!trees.length)return
      for(const t of trees)t.limbs=[]
      for(const part of parts){
        if(trees.includes(part))continue
        let best=null,dist=1.25
        for(const t of trees){
          const d=t.hi.distanceTo(part.lo)
          if(d<dist){best=t;dist=d}
        }
        // Keep an unfamiliar batch intact rather than discarding limbs.
        if(!best)return
        best.limbs.push(part)
      }
      if(trees.some(t=>!t.limbs.length))return
      rows.push(...trees)
      rowObjects.push(o)
      if(!skipReplace)o.visible=false
      return
    }
    const fan=trackFan(o)
    if(!fan&&!/^tree-bark-(grey|dark)$/.test(o.material.name))return
    const group=treeGroup(o)
    if(!group)return
    if(!singles.has(group))singles.set(group,{objects:[],fans:[],limbs:[],sides:[],crown:[]})
    const t=singles.get(group)
    if(fan){
      for(const part of splitWood(p,idx))t.crown.push(part.box)
      t.fans.push(o)
      t.objects.push(o)
      return
    }
    t.objects.push(o)
    const part=section(Array.from({length:p.length/3},(_,i)=>new V().fromArray(p,i*3)))
    if(/^trunk/.test(name))Object.assign(t,part)
    if(/^branch-/.test(name))t.limbs.push(part)
    if(/^sub-/.test(name))t.sides.push(part)
  }
  function finish(){
    const mature=[]
    for(const t of singles.values()){
      if(!t.lo||!t.limbs.length)continue
      if(!skipReplace)for(const o of t.objects)o.visible=false
      mature.push(t)
    }
    return {mature,rows,rowObjects,shrubs}
  }
  return {sample,finish}
}

// Parallel-transport a ribbed cross section along the centreline.
// A duplicate UV edge shares the same normals, including at the root flare.
export function woodMesh(){
  const xyz=[],rgb=[],tex=[],normals=[],load=[],index=[]
  function tube(points,start,end,sides,steps,phase,kind='branch'){
    const path=new T.CatmullRomCurve3(points)
    const axis=path.getPoints(steps)
    let radial=new V(1,0,0),length=0
    const stem=kind==='stem',root=kind==='root',cut=kind==='cut'
    for(let i=0;i<=steps;i++){
      const t=i/steps,c=axis[i]
      if(i)length+=c.distanceTo(axis[i-1])
      const tangent=axis[Math.min(steps,i+1)].clone().sub(axis[Math.max(0,i-1)]).normalize()
      if(Math.abs(radial.dot(tangent))>.99)radial.set(0,1,0)
      radial.addScaledVector(tangent,-radial.dot(tangent)).normalize()
      const side=new V().crossVectors(tangent,radial)
      const flare=stem?Math.exp(-t*9):0
      const collar=stem||root?0:.28*Math.exp(-t*12)
      const r=T.MathUtils.lerp(start,end,t)*(1+collar+.59*flare+.06*Math.sin(8*t+phase))
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides
        const n=radial.clone().multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a))
        const rib=Math.sin(5*a+phase+t*1.2)*.064+Math.sin(9*a-phase+t*3.7)*.027
        const radius=r*(1+rib*(1+3.4*flare))
        const v=c.clone().addScaledVector(n,radius)
        const light=(.93+rib*1.4)*(1-.32*flare)*(root?.82:1)
        const k=load.length
        xyz.push(v.x,v.y,v.z)
        rgb.push(light,light*(.95+.065*Math.sin(phase)),light*.93)
        normals.push(n.x,n.y,n.z)
        tex.push(j/sides+phase,length/Math.max(.36,start*6)+phase)
        const catchment=Math.max(0,(n.y-.26)/.74)
        load.push(Math.min(.081,r*.74)*catchment**1.4*(.82+.18*Math.sin(phase+t*21)))
        if(i&&j)index.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)
      }
    }
    if(cut||stem){
      const k=xyz.length/3,tip=axis.at(-1),base=k-sides-1
      const n=tip.clone().sub(axis.at(-2)).normalize()
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides
        const i=(base+j)*3
        xyz.push(xyz[i],xyz[i+1],xyz[i+2])
        normals.push(n.x,n.y,n.z)
        rgb.push(1.6,1.31,.88)
        tex.push(.5+.08*Math.cos(a),.5+.08*Math.sin(a))
        load.push(load[base+j])
        if(j>1)index.push(k,k+j-1,k+j)
      }
    }
    return path
  }
  function finish(){
    const g=new T.BufferGeometry()
    for(const [key,data,size] of [['position',xyz,3],['normal',normals,3],['uv',tex,2],['color',rgb,3],['snowDepth',load,1]])
      g.setAttribute(key,new T.Float32BufferAttribute(data,size))
    g.setIndex(index)
    g.computeBoundingSphere()
    return g
  }
  return {tube,finish}
}

function growTree(tree,large,mesh,shoot,rng,floor){
  const {lo,hi,limbs}=tree,phase=rng()*tau
  const r=T.MathUtils.clamp(tree.radius,large?.24:.108,large?.39:.28)
  const root=lo.clone()
  const hit=floor(root.x+r*1.6,root.z,lo.y+.56,1.15)
  if(hit&&Math.abs(hit.point.y-lo.y)<.31)root.y=hit.point.y
  const at=t=>lo.clone().lerp(hi,t)
  const stem=mesh.tube([root.clone().addScaledVector(up,-.11),at(.16),at(.48).add(horizontal(phase,.28*r)),at(.8),hi],
    r,r*.76,large?28:14,large?23:10,phase,'stem')
  for(let i=0;i<(large?8:5);i++){
    const a=i*2.4+phase+.21*Math.sin(i*9),reach=r*(1.85+1.68*(.5+.5*Math.cos(a*4)))
    const curve=.24*Math.sin(a*6)
    const p=(t,h)=>root.clone().add(horizontal(a+curve*Math.sin(t*4),t*reach,h*r))
    mesh.tube([p(0,1.18),p(.31,.32),p(.63,-.057),p(1,-.42)],r*(.41+.08*Math.sin(a)),.009,large?11:7,large?10:5,a,'root')
  }
  // Short pruning stubs with a swollen collar and a lighter exposed cut.
  for(let j=0;j<(large?3:1);j++){
    const a=phase+2.37*j,p=stem.getPoint(.43+.28*rng())
    mesh.tube([p,p.clone().add(horizontal(a,.74*r,.18*r)),p.clone().add(horizontal(a,1.13*r,.55*r))],r*.36,r*.21,12,5,a,'cut')
  }
  const forks=[]
  limbs.forEach(({hi:tip},i)=>{
    const a=phase+i*2.4,b=stem.getPoint(.77+.216*(i+1)/limbs.length)
    const offset=tip.clone().sub(hi);offset.y=0
    const bend=offset.normalize().multiplyScalar(.65)
    const mid=(u,drift)=>b.clone().lerp(tip,u).addScaledVector(bend,drift).add(horizontal(a,drift*.48))
    const path=mesh.tube([b,mid(.19,.32),mid(.45,.45),mid(.76,.16),tip],r*(.32+.14*rng()),.019,large?12:8,large?13:6,a)
    forks.push(path)
    const count=large?5:2
    for(let j=0;j<count;j++){
      const t=.32+.57*(j+rng()*.68)/count,p=path.getPoint(t)
      const d=horizontal(a+j*2.4,.43+rng()*.62,.27+rng()*.63)
      const q=p.clone().add(d)
      const side=mesh.tube([p,p.clone().addScaledVector(d,.53).add(horizontal(a,.14,-.073)),q],r*.126,.006,5,4,a+j)
      shoot(q,d,large?1.28:1)
      if(large){
        const s=side.getPoint(.62),v=horizontal(a+j*2.4+1.19,.42,.36)
        mesh.tube([s,s.clone().addScaledVector(v,.4),s.clone().add(v)],.017,.004,5,3,a)
        shoot(s.add(v),v,1.1)
      }
    }
  })
  for(const limb of tree.sides||[]){
    let start=hi,dist=Infinity
    for(const path of forks)for(let j=4;j<19;j++){
      const v=path.getPoint(j/20),d=v.distanceToSquared(limb.lo)
      if(d<dist){start=v;dist=d}
    }
    const mid=start.clone().lerp(limb.hi,.49).add(horizontal(rng()*tau,.21))
    const side=mesh.tube([start,mid,limb.hi],.064,.009,7,7,rng()*tau)
    forks.push(side)
    shoot(limb.hi,limb.hi.clone().sub(mid),1.3)
  }
  if(tree.crown?.length)trackCrown(tree,forks,mesh,shoot,rng)
}

// The old fans supply the outer envelope. Anchor shoots around each crown
// box without generating hundreds of thousands of invisible 2-9mm micro-tubes.
function trackCrown(tree,forks,mesh,shoot,rng){
  const anchors=[]
  for(const path of forks)for(let i=6;i<=12;i++)anchors.push(path.getPoint(i/12))
  for(const box of tree.crown){
    const c=box.getCenter(new V()),extent=box.getSize(new V())
    const span=T.MathUtils.clamp(extent.length()*.34,.38,1.3)
    let start=anchors[0],best=Infinity
    for(const a of anchors){
      const d=a.distanceToSquared(c)
      if(d<best){best=d;start=a}
    }
    const angle=rng()*tau
    const elbow=start.clone().lerp(c,.56).add(horizontal(angle,.16,-.15))
    const leader=span>.72?mesh.tube([start,elbow,c],.024,.009,4,3,angle):new T.CatmullRomCurve3([start,elbow,c])
    const count=4+Math.round(span*3)
    for(let j=0;j<count;j++){
      const a=angle+2.4*j
      const p=leader.getPoint(.4+.60*(j+1)/count)
      const d=horizontal(a,span*(.28+rng()*.77),span*(rng()-.27)*.94)
      const tip=c.clone().lerp(p,.21+.35*(j%3)/2).add(d)
      const mid=p.clone().lerp(tip,.5).add(horizontal(a+.86,.09,-.075))
      const stem=new T.CatmullRomCurve3([p,mid,tip])
      for(let i=1;i<=5;i++){
        const t=i*.2
        const v=stem.getTangent(t).add(horizontal(a+i*2.4,1.23,.55+rng()*.7))
        shoot(stem.getPoint(t),v,1.36+rng()*.5)
      }
    }
  }
}

function growShrub(box,mesh,shoot,rng){
  const c=box.getCenter(new V()),s=box.getSize(new V())
  const root=c.clone();root.y=box.min.y-.04
  for(let i=0;i<12;i++){
    const a=i*2.4,h=s.y*(.54+rng()*.34)
    const end=root.clone().add(horizontal(a,s.x*(.17+.26*rng()),h))
    const fork=root.clone().lerp(end,.45).add(horizontal(a,.09,-.04))
    mesh.tube([root,fork,end],.026,.006,6,5,a)
    if(i%3===0){
      const dry=root.clone().add(horizontal(a,s.x*.51,h*.28))
      mesh.tube([fork,dry,dry.clone().add(horizontal(a+.5,.095,.07))],.013,.003,5,4,a)
    }
    shoot(end,end.clone().sub(fork),.71)
    for(const sign of [-1,1]){
      const d=horizontal(a+sign*.98,s.x*.19,h*.34)
      const tip=fork.clone().add(d)
      mesh.tube([fork,tip],.012,.003,5,3,a)
      shoot(tip,d,.78)
    }
  }
}

export function plantWood(scene,space,winter,wet,wind,quality){
  const detail=quality?.floraDetail??1
  const {mature,rows,rowObjects,shrubs}=space.wood
  if(quality?.skipWoodReplace){
    // Keep original GLB trunks & crowns visible on mobile/low (~30x fewer tris).
    for(const o of rowObjects||[])o.visible=true
    for(const t of mature)for(const o of t.objects||[])o.visible=true
    space.releaseSites=[]
    return
  }
  const material=space.barkPhoto?bark({},space.barkPhoto,space.noise,wet,false):new T.MeshStandardNodeMaterial()
  material.vertexColors=true
  material.side=T.FrontSide
  material.name='阔叶 · 裂纹树皮'
  const map=barkTexture()
  if(material.colorNode)material.colorNode=mix(material.colorNode,texture(map).rgb,.43)
  else material.map=map
  material.bumpMap=map
  material.bumpScale=.021
  material.roughnessNode=mix(.94,.64,wet)
  material.positionNode=positionLocal.add(bendWind('crown'))
  if(winter){
    material.positionNode=material.positionNode.add(vec3(0,attribute('snowDepth','float').mul(winter.snow),0))
    winter.coat(material,'wood')
  }
  const leaves=leafMaterial(space.noise,wet,wind)
  leaves.name='新梢'
  const leafGeo=twig(false,detail)
  if(winter)winter.coat(leaves,'leaf')
  space.releaseSites=[]
  // Keep original GLB leaf crowns visible on mature track trees so they stay
  // lush (and cast leafy shadows & glass reflections) at all distances & tiers.
  for(const tree of mature)for(const f of tree.fans||[])f.visible=true
  const pose=new T.Object3D(),color=new T.Color()
  const shootProb=detail<=.35?0:detail<=.65?.65:detail<=.9?.85:1
  for(const [name,list] of [['大树',mature],['行道树',rows],['灌木',shrubs]]){
    if(!list.length)continue
    const cells=new Map(),shoots=[],rng=seedStream(523+list.length)
    function shoot(p,d,size){
      if(shootProb<1&&rng()>shootProb)return
      pose.position.copy(p).addScaledVector(d.clone().normalize(),-.006)
      pose.quaternion.setFromUnitVectors(up,d.clone().normalize())
      pose.rotateY(rng()*tau)
      pose.scale.setScalar(size*(.87+rng()*.3))
      pose.updateMatrix()
      shoots.push(pose.matrix.clone())
    }
    for(const tree of list){
      const origin=name==='灌木'?tree.getCenter(new V()):tree.lo
      const key=name==='灌木'?'all':`${Math.floor(origin.x/64)},${Math.floor(origin.z/64)}`
      let cell=cells.get(key)
      if(!cell){cell={mesh:woodMesh(),plants:0,replacedFans:0};cells.set(key,cell)}
      cell.plants++
      cell.replacedFans+=tree.crown?.length||0
      if(name==='灌木')growShrub(tree,cell.mesh,shoot,rng)
      else{
        const start=shoots.length
        growTree(tree,name==='大树',cell.mesh,shoot,rng,space.floor)
        // Use actual twig sockets, not random points in the bounding box.
        const stride=Math.max(1,Math.floor((shoots.length-start)/9))
        for(let k=start;k<shoots.length;k+=stride){
          const p=new V().setFromMatrixPosition(shoots[k])
          if(p.y>2.4)space.releaseSites.push(p)
        }
      }
    }
    for(const cell of cells.values()){
      const wood=new T.Mesh(cell.mesh.finish(),material)
      wood.name=name+' · 木质分叉'
      wood.userData.plants=cell.plants
      wood.userData.replacedFans=cell.replacedFans
      wood.castShadow=wood.receiveShadow=true
      scene.add(wood)
    }
    if(!shoots.length)continue
    const tips=new T.InstancedMesh(leafGeo,leaves,shoots.length)
    tips.name=name+' · 末梢复叶'
    shoots.forEach((m,i)=>{
      tips.setMatrixAt(i,m)
      tips.setColorAt(i,color.setHex(i%3===0?0x617834:0x4b692f))
    })
    tips.computeBoundingSphere()
    tips.userData.fineShoots=true
    tips.userData.heroShoots=true
    // Source crowns and wood trunks already cast crisp shadows; disabling
    // castShadow on micro-tips eliminates the Layer 1 shadow bottleneck.
    tips.castShadow=false
    tips.receiveShadow=true
    scene.add(tips)
  }
}
