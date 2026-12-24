import {bendWind} from './breeze.js'
import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {attribute,mix,normalWorld,positionLocal,positionWorld,sin,texture,uv,vec2,vec3} from 'three/tsl'

const tau=Math.PI*2,up=new T.Vector3(0,1,0)

// Each shoot shares a folded leaf mesh. The centre line stands proud and
// the two edges roll back towards the tip. Colours include self-shading.
function shoot(kind,simple=false){
  const positions=[],colors=[],flex=[],indices=[],leafUV=[]
  const flower=kind==='flower',bronze=kind==='bronze'
  function vertex(x,y,z,c,bend,u=1,v=0){
    positions.push(x,y,z)
    colors.push(c,c,c)
    flex.push(bend)
    leafUV.push(u,v)
  }
  const rows=simple?2:4
  const flowerWidths=simple?[.04,1,.18]:[.04,.55,1,.92,.18]
  const leafWidths=simple?[.025,1,.015]:[.025,.66,1,.82,.015]
  function blade(x,y,z,a,reach,rise,width,curl,c){
    const ca=Math.cos(a),sa=Math.sin(a)
    const start=flex.length
    for(let row=0;row<=rows;row++){
      const t=row/rows
      const w=width*(flower?flowerWidths:leafWidths)[row]
      const h=y+rise*t+curl*t*(1-t)
      for(let k=-1;k<=1;k++){
        const v=w*k
        vertex(x+ca*reach*t-sa*v,h-Math.abs(v)*.32+v*(t-.5)*.54,z+sa*reach*t+ca*v,
          (.43+.57*t)*c*(k===0?1.25:1),h+t*.035,flower?1:k,t)
        if(row&&k>-1){
          const i=start+row*3+k+1
          indices.push(i-4,i-1,i,i-4,i,i-3)
        }
      }
    }
  }
  // Thin tapered stalk. The base is sunk a few cm into the hedge core.
  const tip=flower?.159:bronze?.135:.105
  for(let i=0;i<3;i++){
    const a=i*tau/3
    vertex(.003*Math.cos(a),0,.003*Math.sin(a),.14,0)
    vertex(.001*Math.cos(a),tip,.001*Math.sin(a),.56,tip)
    const j=2*i,k=(j+2)%6
    indices.push(j,j+1,k,k,j+1,k+1)
  }
  if(flower){
    const florets=simple?6:12,petals=simple?3:4
    for(let i=0;i<florets;i++){
      const a=2.4*i,d=.012*Math.sqrt(i*(12/florets))
      const x=d*Math.cos(a),y=tip-d*.44,z=d*Math.sin(a)
      const k=flex.length
      vertex(-.001,tip-.046,0,.17,tip-.046)
      vertex(.001,tip-.046,0,.17,tip-.046)
      vertex(x,y,z,.79,y)
      indices.push(k,k+1,k+2)
      for(let j=0;j<petals;j++)blade(x,y,z,a+j*tau/petals,.013*(simple?1.2:1),.009,.006*(simple?1.2:1),-.01,.9+i%3*.2)
    }
  }else{
    const nBlades=simple?5:7
    for(let i=0;i<nBlades;i++){
      const t=i/(nBlades-1)
      blade(0,tip*(.18+t*.82),0,2.4*i,(bronze?.11:.078)*(1-t*.46),.007+t*(bronze?.12:.068),
        (bronze?.019:.016)*(1.25-.5*t)*(simple?1.15:1),.07-t*.064,.52+t*.72)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('flex',new T.Float32BufferAttribute(flex,1))
  g.setAttribute('uv',new T.Float32BufferAttribute(leafUV,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// A short section of the tiled circle with a small chamfer on the outer lip.
// Keep the old wall behind it as mortar and as the movement collider.
function tile(count,profile,gap){
  const pos=[],idx=[]
  const angle=Math.PI/count-gap/2
  for(let j=0;j<profile.length;j++){
    const [r,h]=profile[j]
    for(let i=-1;i<=1;i++){
      pos.push(Math.sin(angle*i)*r,h,Math.cos(angle*i)*r)
      if(j&&i>-1){
        const k=pos.length/3-1
        idx.push(k-4,k-3,k,k-4,k,k-1)
      }
    }
  }
  const end=(profile.length-1)*3
  for(let i=3;i<end;i+=3)idx.push(0,i,i+3,2,i+5,i+2)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(idx)
  const flat=g.toNonIndexed()
  flat.computeVertexNormals()
  return flat
}

function coursesAll(world,centers,mat,rng){
  if(!centers.length)return
  const rimProfile=[[1.18,.001],[1.39,.001],[1.4,.009],[1.4,.074],[1.392,.082],[1.185,.082],[1.18,.077],[1.18,.001]]
  const rimGeo=tile(40,rimProfile,.003)
  const bodyGeos=[0,1,2].map(row=>{
    const r=1.36-row*.04/3
    return tile(36,[[r-.04,.004],[r+.009,.004],[r+.013,.008],[r,.082],[r-.005,.086],[r-.04,.086],[r-.04,.004]],.005)
  })
  const transform=new T.Matrix4(),rot=new T.Matrix4(),trans=new T.Matrix4(),color=new T.Color()
  // Emit 1 InstancedMesh for all glazed rims + 3 InstancedMeshes for the 3 brick courses (4 draws total vs 4*N).
  for(let row=0;row<4;row++){
    const rim=row===3,n=rim?40:36,geo=rim?rimGeo:bodyGeos[row]
    const strip=new T.InstancedMesh(geo,mat,n*centers.length)
    strip.name=rim?'釉面压顶':'红陶面砖'
    if(centers.length===1){
      const center=centers[0]
      for(let i=0;i<n;i++){
        transform.makeRotationY(tau*(i+.5*(row%2))/n)
        strip.setMatrixAt(i,transform)
        color.setHex(rim?0x83a8b4:rng()<.45?0xaf6a52:0x994e3b)
        strip.setColorAt(i,color.multiplyScalar((.63+rng()*.58)*(row===0?.69:1)))
      }
      strip.position.set(center.x,center.y+.09*row,center.z)
    }else{
      let idx=0
      for(const center of centers){
        trans.makeTranslation(center.x,center.y+.09*row,center.z)
        for(let i=0;i<n;i++){
          rot.makeRotationY(tau*(i+.5*(row%2))/n)
          transform.multiplyMatrices(trans,rot)
          strip.setMatrixAt(idx,transform)
          color.setHex(rim?0x83a8b4:rng()<.45?0xaf6a52:0x994e3b)
          strip.setColorAt(idx,color.multiplyScalar((.63+rng()*.58)*(row===0?.69:1)))
          idx++
        }
      }
    }
    strip.computeBoundingSphere()
    strip.receiveShadow=strip.castShadow=true
    world.add(strip)
  }
}

export function planters(world,noise,wet,wind,time,rng,quality){
  const detail=quality?.floraDetail??1
  const simple=detail<.95
  const skipShoots=!!quality?.skipHedgeSprays
  const leafMat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true})
  const edge=uv().x.abs(),vein=edge.smoothstep(.012,.086).oneMinus()
  const ribs=sin(uv().y.sub(edge.mul(.19)).mul(49)).smoothstep(.72,1).mul(edge.oneMinus())
  const mottling=texture(noise,positionWorld.xz.add(positionWorld.y).mul(1.4)).r
  leafMat.colorNode=vec3(mottling.mul(.67).add(.68)).add(vec3(.62,.41,.21).mul(vein.add(ribs.mul(.31))))
  leafMat.roughnessNode=mix(.68,.34,wet).add(mottling.sub(.5).mul(.46))
  const p=positionLocal
  leafMat.positionNode=p.add(bendWind('frond',attribute('flex','float').mul(.049)))
  leafLight(leafMat,.46)
  const clay=new T.MeshStandardNodeMaterial({side:T.DoubleSide})
  // Dominant-axis planar projection keeps curved sides crisp with 2 texture taps instead of 6.
  const an=normalWorld.abs()
  const projUV=q=>an.x.greaterThan(an.y).and(an.x.greaterThan(an.z)).select(q.yz,an.y.greaterThan(an.z).select(q.xz,q.xy))
  const pores=texture(noise,projUV(positionWorld.mul(.67))).r,grain=texture(noise,projUV(positionWorld.mul(2))).g
  const grime=positionWorld.y.smoothstep(.07,.2).oneMinus().mul(pores)
  clay.colorNode=vec3(pores.mul(.9).add(grain.mul(.32)).add(.39)).mul(grime.mul(-.8).add(1))
  clay.roughnessNode=mix(.79,.29,wet).add(pores.sub(.5).mul(.56))
  const geometry={green:shoot('green',simple),bronze:shoot('bronze',simple),flower:shoot('flower',simple)}
  const palette={
    green:[0x659239,0x89a93c,0x487730,0x3b652d,0x779940],
    bronze:[0xa83328,0x763827,0xb84e2e,0x8a492e],
    flower:[0xff4523,0xff8253,0xf83419]
  }
  const beds=new Map(),paving=new Set(),darkened=new Map()
  const densityScale=Math.max(.35,detail)
  return {
    sample(o,points,index){
      if(o.material.name==='ground-corridor-concrete')paving.add(o.material)
      const parent=/^planter-north-/.test(o.parent.name)?o.parent:o.parent.parent
      if(!parent||!/^planter-north-/.test(parent.name))return
      const name=o.material.name
      if(!beds.has(parent))beds.set(parent,{green:[],bronze:[],flower:[]})
      const bed=beds.get(parent)
      // The GLB loader splits the wall into three primitives, but the rim
      // is a single ring whose bottom marks the third course.
      if(name==='ec-planter-rim'){
        const bounds=new T.Box3().setFromArray(points)
        bed.center=bounds.getCenter(new T.Vector3())
        bed.center.y=bounds.min.y-.27
      }
      if(name==='ec-planter-maroon'||name==='ec-planter-rim'){
        let cloned=darkened.get(o.material)
        if(!cloned){
          cloned=o.material.clone()
          cloned.color.setHex(name==='ec-planter-maroon'?0x74675b:0x58656a)
          darkened.set(o.material,cloned)
        }
        o.material=cloned
        return
      }
      const bronze=name==='leaf-croton-bronze'
      if(!bronze&&name!=='hedge-dwarf-green'&&name!=='canopy-leaf-mid')return
      if(skipShoots)return
      let cloned=darkened.get(o.material)
      if(!cloned){
        cloned=o.material.clone()
        cloned.color.multiplyScalar(.22)
        darkened.set(o.material,cloned)
      }
      o.material=cloned
      const a=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),normal=new T.Vector3()
      for(let i=0;i<index.length;i+=3){
        a.fromArray(points,index[i]*3)
        u.fromArray(points,index[i+1]*3).sub(a)
        v.fromArray(points,index[i+2]*3).sub(a)
        const area=normal.crossVectors(u,v).length()*.5
        normal.normalize()
        if(normal.y<-.57)continue
        const number=Math.floor(area*(bronze?112:192)*densityScale+rng())
        for(let j=0;j<number;j++){
          const s=Math.sqrt(rng()),t=rng()
          const base=a.clone().addScaledVector(u,s*(1-t)).addScaledVector(v,s*t)
          if(base.y<.385)continue
          const dir=normal.clone().add(new T.Vector3(rng()-.5,.27+.48*rng(),rng()-.5)).normalize()
          base.addScaledVector(dir,-.045)
          const angle=rng()*tau,scale=(.62+rng()*.72)*(simple?1.12:1)
          const kind=bronze?'bronze':'green'
          bed[kind].push({base,dir,angle,scale})
          if(!bronze&&dir.y>.57&&rng()<.056)bed.flower.push({base,dir,angle,scale})
        }
      }
    },
    finish(){
      const merged={green:[],bronze:[],flower:[]},centers=[]
      for(const {center,...clusters} of beds.values()){
        if(!center)continue
        const distance=positionWorld.xz.sub(vec2(center.x,center.z)).length()
        const contact=mix(.43,1,distance.smoothstep(1.33,1.57))
        for(const m of paving)if(m.colorNode)m.colorNode=m.colorNode.mul(contact)
        centers.push(center)
        for(const [kind,items] of Object.entries(clusters))merged[kind].push(...items)
      }
      coursesAll(world,centers,clay,rng)
      const transform=new T.Object3D(),tint=new T.Color()
      for(const [kind,items] of Object.entries(merged)){
        if(!items.length)continue
        const bush=new T.InstancedMesh(geometry[kind],leafMat,items.length)
        const swatches=palette[kind]
        bush.name='棕榈花池 · '+kind
        for(let i=0;i<items.length;i++){
          const {base,dir,angle,scale}=items[i]
          transform.position.copy(base)
          transform.quaternion.setFromUnitVectors(up,dir)
          transform.rotateY(angle)
          transform.scale.setScalar(scale)
          transform.updateMatrix()
          bush.setMatrixAt(i,transform.matrix)
          tint.setHex(swatches[Math.floor(rng()*swatches.length)]).multiplyScalar(.74+dir.y*.38+rng()*.26)
          bush.setColorAt(i,tint)
        }
        bush.computeBoundingSphere()
        bush.receiveShadow=true
        bush.castShadow=false
        world.add(bush)
      }
    }
  }
}
