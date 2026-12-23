import * as T from 'three/webgpu'

// Each imported spray is a fan with four UV corners and a raised centre.
// Rebuild in metres, then return to the GLB's quantized local coordinates.
export function splitSprays(o,rand){
  const g=o.geometry,{position,uv}=g.attributes
  if(!uv||!g.index||position.count%5||g.index.count!==position.count*12/5)return false
  const V=T.Vector3,inv=o.matrixWorld.clone().invert()
  const xyz=[],tex=[],faces=[],points=Array.from({length:5},()=>new V())
  const normal=new V(),u=new V(),v=new V(),p=new V(),q=new V()
  for(let i=0;i<position.count;i+=5){
    const hits=[0,0,0,0,0]
    for(let j=0;j<12;j++){
      const k=g.index.getX(i/5*12+j)-i
      if(k<0||k>4)return false
      hits[k]++
    }
    const center=hits.indexOf(4)
    if(center<0||hits.filter(n=>n===2).length!==4)return false
    points.forEach((pt,j)=>pt.fromBufferAttribute(position,i+j).applyMatrix4(o.matrixWorld))
    const a=points[center],corners=points.filter(pt=>pt!==a)
    u.subVectors(corners[1],corners[0])
    v.subVectors(corners[2],corners[0])
    normal.crossVectors(u,v).normalize()
    if(!normal.lengthSq())return false
    u.normalize()
    v.crossVectors(normal,u)
    const size=Math.sqrt(corners.reduce((s,x)=>s+x.distanceToSquared(a),0)*.5)
    const copies=size>1.34?3:size>.79?2:1
    const phase=rand()*Math.PI*2
    for(let k=0;k<copies;k++){
      const angle=phase+k*2.4,spread=k===0?0:size*(.29+rand()*.16)
      const scale=copies===1?1:(k===0?.75:.48+rand()*.13)
      const tilt=k===0?0:(rand()-.5)*1.64
      const turn=k===0?0:angle
      p.copy(a).addScaledVector(u,spread*Math.cos(angle)).addScaledVector(v,spread*Math.sin(angle))
        .addScaledVector(normal,spread*(rand()-.5)*.91)
      const base=xyz.length/3
      points.forEach((pt,j)=>{
        q.copy(pt).sub(a).multiplyScalar(scale*(.89+.22*rand()))
          .applyAxisAngle(normal,turn).applyAxisAngle(u,tilt)
          .addScaledVector(normal,j===center?0:(rand()-.5)*size*.13)
          .add(p).applyMatrix4(inv)
        xyz.push(q.x,q.y,q.z)
        tex.push(uv.getX(i+j),uv.getY(i+j))
      })
      for(let j=0;j<12;j++)faces.push(base+g.index.getX(i/5*12+j)-i)
    }
  }
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  out.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  out.setIndex(faces)
  out.computeVertexNormals()
  o.geometry=out
  return true
}
