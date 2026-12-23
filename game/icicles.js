import * as T from 'three/webgpu'
import {attribute,positionLocal,vec3,mix,normalWorld,cameraPosition,positionWorld} from 'three/tsl'

// A few runoff points feed groups of ice fingers, each frozen to the lip
// at its broad end. Growth is measured from the anchor, not the midpoint.
export function icicleGeometry(rng){
  const xyz=[],tri=[],anchors=[],sides=9
  const profile=[[0,.84],[.08,1],[.19,.74],[.35,.63],[.52,.46],[.69,.38],[.86,.19],[.97,.12],[1,.025]]
  function drop(x,y,z,h){
    const width=.008+.058*h+rng()*.008,phase=rng()*6.28
    for(const [t,r] of profile){
      const k=xyz.length/3
      for(let j=0;j<sides;j++){
        const a=2*Math.PI*j/sides
        const reach=width*r*(.89+.18*rng())
        xyz.push(x+reach*Math.cos(a)+t*t*.007*Math.cos(phase),y-h*t,z+reach*Math.sin(a)+t*.006*Math.sin(phase))
        anchors.push(y)
        if(t){
          const b=k+j,c=k+(j+1)%sides
          tri.push(b-sides,c-sides,b,c-sides,c,b)
        }
      }
    }
  }
  function clusters(x,y,z,length,n,alongZ=false){
    for(let i=0;i<n;i++){
      const centre=length*(i+.26+rng()*.48)/n
      const size=.14+rng()*.31
      const count=2+Math.floor(rng()*5)
      for(let j=0;j<count;j++){
        const t=centre+(j-count*.5)*.056+rng()*.014
        const h=size*(.21+.79*rng())*(j===Math.floor(count/2)?1.26:.78)
        drop(x+(alongZ?0:t),y,z+(alongZ?t:0),h)
      }
    }
  }
  clusters(117.93,4.733,-91.848,9.74,13)
  clusters(106.944,4.55,-127.08,9.16,11,true)
  clusters(102.7,3.31,-71.468,42.6,32)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('anchor',new T.Float32BufferAttribute(anchors,1))
  g.setIndex(tri)
  g.computeVertexNormals()
  return g
}

export function icicles(scene,state,rng){
  const mat=new T.MeshStandardNodeMaterial({roughness:.19,metalness:.12})
  const y=attribute('anchor','float'),p=positionLocal
  mat.positionNode=vec3(p.x,mix(y,p.y,state.snow.smoothstep(.58,1)),p.z)
  const rim=normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs().oneMinus().pow(2)
  mat.colorNode=mix(vec3(.32,.52,.69),vec3(.93,.985,1),rim)
  state.radiance.attach(mat)
  const mesh=new T.Mesh(icicleGeometry(rng),mat)
  mesh.name='檐下冰挂'
  mesh.receiveShadow=true
  scene.add(mesh)
  return mesh
}
