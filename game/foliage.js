import * as T from 'three/webgpu'
import {cameraViewMatrix,normalWorldGeometry,vec3,vec4} from 'three/tsl'

// Use a folded, upward-biased normal on both sides of thin leaves. Avoid
// per-card tangent seams and the flip when a camera passes a back face.
export function leafLight(m,bias=.44){
  const n=normalWorldGeometry
  const lit=vec3(n.x,n.y.abs().add(bias),n.z).normalize()
  m.normalNode=cameraViewMatrix.mul(vec4(lit,0)).xyz.normalize()
  m.side=m.shadowSide=T.DoubleSide
  return m
}

export const avenue=/^(ave-palms|cen-palms|court-border|grove-palms|art-palms|dx-royal)-(shafts|fronds-(?:light|mid|dark))$/

// The GLB batches all shafts in a row. Each small connected group has
// one crown socket; use its top rim rather than the centre of the trunk.
export function sockets(points){
  const groups=[]
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2]
    let g=groups.find(a=>(a.x-x)**2+(a.z-z)**2<.86)
    if(!g){g={x,z,y,points:[]};groups.push(g)}
    g.y=Math.max(g.y,y)
    g.points.push(i)
  }
  return groups.map(({y,points:ids})=>{
    const ring=new T.Box3(),p=new T.Vector3()
    for(const i of ids)if(points[i+1]>=y-.065)ring.expandByPoint(p.fromArray(points,i))
    ring.getCenter(p)
    return [p.x,y-.085,p.z]
  })
}
