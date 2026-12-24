import {bendWind} from './breeze.js'
import {leafLight} from './foliage.js'
import * as T from 'three/webgpu'
import {materialColor,mix,normalWorld,positionLocal,positionWorld,sin,texture,time,uv,vec2,vec3} from 'three/tsl'

// Only the older, solid-colour version of the west-bank trees needs this
// pass. Rebuilt campus models may already have cutout leaves on these nodes.
const crown=/^wc-(?:hero|broadleaf-trees)-leaf-([lmd])$/
const tau=2*Math.PI

function spray(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([
    -.5,.5,-.09, .5,.5,-.05, .5,-.5,-.17, -.5,-.5,-.11, 0,0,.08
  ],3))
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,.5,.5],2))
  g.setIndex([1,0,4,2,1,4,3,2,4,0,3,4])
  g.computeVertexNormals()
  return g
}

export function canopy(world,atlas,wind,wet,random,options){
  if(!atlas?.map||options?.skipAll){const noop=()=>{};noop.finish=()=>{};return noop}
  const batch=!!options?.batch
  const skipHedges=!!options?.skipHedges
  const skipWestCrowns=!!options?.skipWestCrowns
  const density=options?.density??1
  const sizeBoost=density<.99?Math.min(1.24,1/Math.sqrt(Math.max(.25,density))):1
  const castTreeShadow=options?.castTreeShadow!==false
  const geometry=spray()
  const mat=new T.MeshStandardNodeMaterial({
    map:atlas.map,normalMap:atlas.normalMap,normalScale:new T.Vector2(.38,-.38),
    side:T.DoubleSide,alphaTest:.41
  })
  leafLight(mat,.72)
  mat.roughnessNode=mix(.82,.51,wet)
  const p=positionLocal
  mat.positionNode=p.add(bendWind('leaf',uv().sub(.5).length().add(.35)))
  // A little transmitted green on backlit leaves underneath the crown.
  mat.emissiveNode=materialColor.rgb.mul(vec3(.035,.063,.026))

  const a=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3()
  const branch=new T.Object3D(),color=new T.Color(),purpleTint=new T.Color(1.4,.32,.55)
  const shadowCells=new Map(),hedgeCells=new Map()
  const pushCell=(cells,x,z,matArr,colArr)=>{
    const key=(Math.floor(x/160)<<12)^Math.floor(z/160)
    let bucket=cells.get(key)
    if(!bucket){bucket={matrices:[],colors:[]};cells.set(key,bucket)}
    for(let i=0;i<16;i++)bucket.matrices.push(matArr[i])
    bucket.colors.push(colArr[0],colArr[1],colArr[2])
  }
  const tmpMat=new Float32Array(16),tmpCol=[0,0,0]
  const sample=(o,points,idx)=>{
    const match=crown.exec(o.userData.name||o.name)
    if(skipWestCrowns&&match)return
    if(skipHedges&&!match)return
    const coarse=/^leaf-(light|mid|dark)$/.test(o.material.name)
    const clipped=/^(final-hedge|garden-foliage-\d|hedge-.+|tb-hedge-.+|spt-shrub-dark|drm-leaf|lake-hedge|canopy-(ave|drm|cen)-leaf-.+)$/.test(o.material.name)
    if(!(match||coarse||clipped)||o.material.map||!o.visible)return
    if(/^planter-north-/.test(o.parent?.name))return
    const tint=match?{l:1.04,m:.93,d:.76}[match[1]]:clipped?.95:.89
    const isPurple=/purple/.test(o.material.name)
    const matrices=[],colors=[]
    const targetCells=match?shadowCells:hedgeCells
    for(let i=0;i<idx.length;i+=3){
      a.fromArray(points,3*idx[i])
      u.fromArray(points,3*idx[i+1]).sub(a)
      v.fromArray(points,3*idx[i+2]).sub(a)
      n.crossVectors(u,v)
      const area=n.length()*.5
      if(!area)continue
      n.normalize()
      // Stochastic rounding keeps density independent of triangle size.
      // Break up the original sphere silhouettes with gaps and tufts at
      // the scale of a bough, independently of the per-spray jitter.
      const patch=Math.sin(a.x*2+a.z)*Math.sin(a.z*1.73-a.y*2.4)
      const count=Math.floor(area*(clipped?10+3*patch:coarse?1.34+.6*patch:3.65+2.8*patch)*density+random())
      for(let j=0;j<count;j++){
        const s=Math.sqrt(random()),t=random(),depth=(random()-.65+.47*patch)*(clipped?.15:coarse?.46:1)
        branch.position.copy(a).addScaledVector(u,s*(1-t)).addScaledVector(v,s*t).addScaledVector(n,depth)
        branch.rotation.set(-random()*1.6,random()*tau,random()*1.9-.95,'YXZ')
        const size=(.96+random()*.98)*(clipped?.31:coarse?.8:1)*sizeBoost
        branch.scale.set(size,size*(.78+random()*.37),size)
        branch.updateMatrix()
        const light=tint*(.84+.17*n.y+.21*depth)*(.76+.5*random())
        color.setRGB(.82+random()*.39,.91,.73+random()*.26).multiplyScalar(light)
        if(isPurple)color.multiply(purpleTint)
        if(batch){
          branch.matrix.toArray(tmpMat,0)
          tmpCol[0]=color.r;tmpCol[1]=color.g;tmpCol[2]=color.b
          pushCell(targetCells,branch.position.x,branch.position.z,tmpMat,tmpCol)
        }else{
          branch.matrix.toArray(matrices,matrices.length)
          color.toArray(colors,colors.length)
        }
      }
    }
    if(batch){
      if(match)o.visible=false
      return
    }
    if(!colors.length)return
    const mesh=new T.InstancedMesh(geometry,mat,colors.length/3)
    mesh.name=o.name+'-sprays'
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3)
    mesh.computeBoundingSphere()
    mesh.castShadow=mesh.receiveShadow=true
    world.add(mesh)
    if(match)o.visible=false
  }
  sample.finish=()=>{
    if(!batch)return
    const emit=(cells,prefix,cast)=>{
      let id=0
      for(const {matrices,colors} of cells.values()){
        const n=colors.length/3
        if(!n)continue
        const mesh=new T.InstancedMesh(geometry,mat,n)
        mesh.name=`${prefix}-${id++}-sprays`
        mesh.instanceMatrix.array.set(matrices)
        mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3)
        mesh.computeBoundingSphere()
        mesh.castShadow=cast
        mesh.receiveShadow=true
        world.add(mesh)
      }
    }
    emit(shadowCells,'树冠枝叶',castTreeShadow)
    emit(hedgeCells,'灌木枝叶',false)
  }
  return sample
}

// The palm photograph includes a building along its left edge. Mirror a
// clean strip of bark on both axes and blend projections around the trunk.
export function bark(base,photo,noise,wet,palm){
  const mat=new T.MeshStandardNodeMaterial()
  mat.name=base.name
  const p=positionWorld
  const blend=normalWorld.x.abs().smoothstep(.38,.89)
  const mirror=x=>x.fract().mul(2).sub(1).abs()
  const grain=texture(noise,p.xz.mul(.32)).r.sub(.5)
  const height=p.y.add(grain.mul(.23))
  const y=palm?height.mul(-.115).add(.367):height.mul(-.26)
  function project(x){
    const rough=texture(noise,vec2(x,p.y).mul(vec2(.58,.23))).r.sub(.5)
    const drift=x.mul(.78).add(rough.mul(.39)).add(p.y.mul(.07))
    const v=y.add(rough.mul(.069))
    const coord=vec2(mirror(drift).mul(.36).add(.565),
      palm?mirror(v).mul(.76).add(.13):mirror(v).mul(.25).add(.57))
    return texture(photo,coord).rgb
  }
  const albedo=mix(project(p.x),project(p.z),blend)
  const rings=sin(height.mul(37)).smoothstep(.8,1)
  const pigment=palm?vec3(.84,.83,.78).mul(rings.mul(-.21).add(1)):vec3(1.32,1.15,.95)
  mat.colorNode=albedo.mul(pigment).mul(mix(1,.65,wet.mul(p.y.smoothstep(.12,2).oneMinus())))
  mat.roughnessNode=mix(.97,.72,wet)
  return mat
}
