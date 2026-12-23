import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The campus GLB often splits a single box into six sibling draws. Retain
// the original quantized coordinates, normal transforms, UVs and winding.
function canBatch(o){
  const g=o.geometry,m=o.material
  return !o.children.length&&!o.isSkinnedMesh&&!o.isInstancedMesh&&!o.morphTargetInfluences&&
    !m.transparent&&!m.positionNode&&m.name!=='lake-water'&&!o.renderOrder&&
    !g.drawRange.start&&g.drawRange.count===Infinity&&g.attributes.position.count<=32768
}

function batchKey(o){
  const g=o.geometry,m=o.material
  const layout=Object.keys(g.attributes).sort().map(k=>{
    const a=g.attributes[k]
    return [k,a.itemSize,a.array.constructor.name,a.normalized,a.gpuType].join(':')
  })
  return [m.id,o.castShadow,o.receiveShadow,o.layers.mask,!!g.index,...layout,...o.matrixWorld.elements].join('|')
}

function mergeGroup(world,bounds,list,local,mat,geomRefs,releaseGeom){
  const parts=list.map(o=>{
    const g=new T.BufferGeometry()
    for(const [name,a] of Object.entries(o.geometry.attributes)){
      const data=new Float32Array(a.count*a.itemSize)
      for(let i=0;i<a.count;i++)for(let c=0;c<a.itemSize;c++)data[i*a.itemSize+c]=a.getComponent(i,c)
      g.setAttribute(name,new T.BufferAttribute(data,a.itemSize))
    }
    const vCount=o.geometry.attributes.position.count
    const srcIdx=o.geometry.index
    const idx=srcIdx?new Uint32Array(srcIdx.array):Uint32Array.from({length:vCount},(_,i)=>i)
    mat.multiplyMatrices(local,o.matrixWorld)
    if(mat.determinant()<0){
      for(let i=0;i+2<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}
    }
    g.setIndex(new T.BufferAttribute(idx,1))
    return g.applyMatrix4(mat)
  })
  const g=mergeGeometries(parts)
  for(const pg of parts)pg.dispose()
  if(!g)return
  const first=list[0],merged=new T.Mesh(g,first.material)
  merged.name=first.name
  merged.castShadow=first.castShadow
  merged.receiveShadow=first.receiveShadow
  merged.layers.mask=first.layers.mask
  geomRefs.set(g,1)
  const box=new T.Box3()
  for(const part of list){
    box.union(bounds.get(part))
    bounds.delete(part)
    part.removeFromParent()
    releaseGeom(part.geometry)
  }
  world.add(merged)
  merged.updateMatrixWorld()
  bounds.set(merged,box)
}

// Bake small opaque, rigid props into neighbourhood batches. Supports
// position/normal/UV/color layouts, negative-determinant reflections (by
// flipping triangle winding) and mixed indexed/non-indexed meshes.
function neighbourhoods(world,bounds,geomRefs,releaseGeom){
  const groups=new Map(),center=new T.Vector3()
  for(const [o,box] of bounds){
    const m=o.material,g=o.geometry
    if(!canBatch(o)||m.name==='eg-lantern-red'||m.alphaTest||m.alphaTestNode||
      o.matrixWorld.determinant()===0||
      Object.keys(g.attributes).some(k=>!['position','normal','uv','color'].includes(k)))continue
    if(!g.attributes.normal)g.computeVertexNormals()
    box.getCenter(center)
    const tile=g.attributes.position.count<1024?128:64
    const key=[m.id,o.layers.mask,o.receiveShadow,o.castShadow,!!g.attributes.uv,!!g.attributes.color,
      tile,Math.floor(center.x/tile),Math.floor(center.z/tile)].join('|')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(o)
  }
  const local=world.matrixWorld.clone().invert(),mat=new T.Matrix4()
  for(const list of groups.values()){
    if(list.length<2)continue
    mergeGroup(world,bounds,list,local,mat,geomRefs,releaseGeom)
  }
}

// Foliage wind sway (bendWind) is purely world-space, so foliage meshes sharing
// a material and spatial cell can safely bake into world-space neighbourhood batches.
function swayBatches(world,swayBounds,geomRefs,releaseGeom){
  const groups=new Map(),center=new T.Vector3()
  for(const [o,box] of swayBounds){
    const m=o.material,g=o.geometry
    if(o.children.length||o.isSkinnedMesh||o.isInstancedMesh||o.morphTargetInfluences||
      m.transparent||o.renderOrder||g.drawRange.start||g.drawRange.count!==Infinity||
      g.attributes.position.count>32768||o.matrixWorld.determinant()===0||
      Object.keys(g.attributes).some(k=>!['position','normal','uv','color'].includes(k)))continue
    if(!g.attributes.normal)g.computeVertexNormals()
    box.getCenter(center)
    const key=[m.id,o.layers.mask,o.receiveShadow,o.castShadow,!!g.attributes.uv,!!g.attributes.color,
      128,Math.floor(center.x/128),Math.floor(center.z/128)].join('|')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(o)
  }
  const local=world.matrixWorld.clone().invert(),mat=new T.Matrix4()
  for(const list of groups.values()){
    if(list.length<2)continue
    mergeGroup(world,swayBounds,list,local,mat,geomRefs,releaseGeom)
  }
}

export function compileCampus(world,meshes){
  world.updateMatrixWorld(true)
  const batches=new Map(),bounds=new Map(),swayBounds=new Map(),visible=new Set()
  const geomRefs=new Map()
  world.traverse(o=>{
    if(o.isMesh&&o.geometry)geomRefs.set(o.geometry,(geomRefs.get(o.geometry)||0)+1)
  })
  const releaseGeom=g=>{
    const left=(geomRefs.get(g)||0)-1
    if(left<=0){geomRefs.delete(g);g?.dispose?.()}
    else geomRefs.set(g,left)
  }
  world.traverseVisible(o=>visible.add(o))
  for(const {o,box} of meshes){
    if(!visible.has(o)||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences)continue
    if(o.material.positionNode){
      swayBounds.set(o,box)
      continue
    }
    // The largest axis of a GLB dequantization transform can be hundreds
    // of times the smallest. A scaled local sphere then covers whole blocks.
    bounds.set(o,box)
    if(!canBatch(o))continue
    const key=batchKey(o)
    if(!batches.has(key))batches.set(key,[])
    batches.get(key).push(o)
  }
  for(const list of batches.values()){
    if(list.length<2)continue
    const oldGeoms=list.map(o=>o.geometry)
    const merged=mergeGeometries(oldGeoms)
    if(!merged)continue
    const first=list[0]
    first.geometry=merged
    geomRefs.set(merged,1)
    for(let i=1;i<list.length;i++){
      const part=list[i]
      bounds.get(first).union(bounds.get(part))
      bounds.delete(part)
      part.removeFromParent()
    }
    for(const g of oldGeoms)releaseGeom(g)
  }
  neighbourhoods(world,bounds,geomRefs,releaseGeom)
  swayBatches(world,swayBounds,geomRefs,releaseGeom)
  for(const [o,box] of bounds){
    box.expandByScalar(.01)
    o.intersectsFrustum=frustum=>frustum.intersectsBox(box)
  }
  for(const [o,box] of swayBounds){
    box.expandByScalar(.45)
    o.intersectsFrustum=frustum=>frustum.intersectsBox(box)
  }
  // Only the imported campus and its immobile fittings live under world.
  // Characters, animated rain and the camera have separate scene roots.
  world.traverse(o=>{
    o.matrixAutoUpdate=false
    o.matrixWorldAutoUpdate=false
  })
}
