import {bendWind} from './breeze.js'
import {groveField} from './soil.js'
import * as T from 'three/webgpu'
import {attribute,normalViewGeometry,positionLocal,positionWorld,cameraPosition,texture,vec2,vec3,sin,time,uniform} from 'three/tsl'

// A stratified carpet, no bare ring round each tuft. Blades have a broad
// foot, a bent shoulder and a tapered tip. All dimensions are in metres.
export function carpet(side=2,rows=100,widthScale=1){
  const pos=[],colors=[],normals=[],index=[],rise=[]
  let seed=4389
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const color=new T.Color(),garden=side<1
  for(let j=0;j<rows;j++)for(let i=0;i<rows;i++){
    const x=(i+rand())*side/rows,z=(j+rand())*side/rows
    const a=rand()*6.283,dx=Math.cos(a),dz=Math.sin(a)
    const w=((garden?.004:.0027)+rand()*.0024)*widthScale,h=(.017+rand()*.03)*(garden?1.84:1)
    const bend=h*(.27+.53*rand()),k=rise.length
    color.setHex(rand()<.013?0xa59a52:rand()<.6?0x52722d:0x456126)
    function add(t,l,light){
      const offset=bend*t*t
      pos.push(T.MathUtils.clamp(x+dx*offset-dz*l,0,side-.0001),t*h,T.MathUtils.clamp(z+dz*offset+dx*l,0,side-.0001))
      colors.push(color.r*light,color.g*light,color.b*light)
      normals.push(-dx*.19,.982,-dz*.19)
      rise.push(t*h)
    }
    add(0,-w,.54);add(0,w,.54)
    add(.62,-w*.71,.89);add(.62,w*.71,.89);add(1,0,1.14)
    index.push(k,k+2,k+1,k+1,k+2,k+3,k+2,k+4,k+3)
  }
  const g=new T.BufferGeometry()
  for(const [key,data] of [['position',pos],['color',colors],['normal',normals],['rise',rise]])
    g.setAttribute(key,new T.Float32BufferAttribute(data,key==='rise'?1:3))
  g.setIndex(index)
  return g
}

// Use the same fibres and colour modulation under the meshes and beyond
// the geometry fade radius. Neither texture resets at a tile boundary.
export function turfGrain(noise){
  const q=positionWorld.xz
  const fibre=texture(noise,q.mul(vec2(4.5,1.48))).g
  const fleck=texture(noise,q.mul(vec2(1.37,5.1))).r
  return fibre.mul(.43).add(fleck.mul(.34)).add(.615)
}

export function campusGrass(scene,space,camera,grass,snow=uniform(0),quality){
  const rad=quality?.grassRadius??14
  if(quality?.skipMeadow||rad<=0)return ()=>{}
  const midTier=quality&&quality.id!=='ultra'
  const baseRows=rad<12?15:21
  const g=carpet(.5,midTier?Math.round(baseRows*Math.sqrt(.68)):baseRows,midTier?1.3:1)
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,vertexColors:true,roughness:.89})
  const p=positionLocal,h=attribute('rise','float')
  const fade=p.sub(cameraPosition).length().smoothstep(2,6.5).oneMinus()
  const growth=sin(p.x.mul(2.43).add(p.z.mul(1.67))).mul(.18)
    .add(sin(p.z.mul(4.74).sub(p.x)).mul(.14)).add(.86)
  const patch=texture(space.noise,p.xz.mul(.38)).level(0).r
  const bed=groveField(space.grove.map,p.xz).level(0)
  const length=bed.x.mul(-.8).add(1).mul(bed.y.mul(-.32).add(1)).mul(growth).mul(patch.mul(1.45).add(.26))
  const tip=h.mul(fade).mul(length).mul(snow.mul(-.42).add(1))
  const buried=bed.y.mul(-.55).add(1).mul(patch.oneMinus()).mul(.104).add(.021).mul(snow).mul(fade)
  mat.positionNode=vec3(p.x,p.y.sub(h).add(tip).sub(buried),p.z).add(bendWind('grass',tip))
  mat.colorNode=vec3(turfGrain(space.noise))
  mat.normalNode=normalViewGeometry
  const side=rad*2+1,radSq=rad*rad+4
  const field=new T.InstancedMesh(g,mat,side*side)
  field.name='校园 · 草地连续层'
  field.receiveShadow=true
  field.layers.set(5)
  field.frustumCulled=true
  field.boundingSphere=new T.Sphere(new T.Vector3(),rad*.5+2)
  field.count=0
  scene.add(field)
  const cache=new Map(),matrix=new T.Matrix4()
  let lastX,lastZ
  return ()=>{
    const {x,y,z}=camera.position
    field.visible=y<8
    if(!field.visible)return
    const ix=Math.floor(x*2),iz=Math.floor(z*2)
    if(ix===lastX&&iz===lastZ)return
    lastX=ix;lastZ=iz
    field.boundingSphere.center.set(x,y,z)
    field.count=0
    if(cache.size>18000)cache.clear()
    for(let i=ix-rad;i<=ix+rad;i++)for(let j=iz-rad;j<=iz+rad;j++){
      if((ix-i)**2+(iz-j)**2>radSq)continue
      const key=i*4096+j,u=i*.5,v=j*.5
      if(!cache.has(key)){
        const hit=space.floor(u+.25,v+.25,1.5,3.1)
        let tile=null
        if(hit&&grass.test(hit.surface)&&!/(track|block|ground-(ave|corridor)-grass)/.test(hit.surface)&&Math.abs(hit.face.normal.y)>.94){
          const n=hit.face.normal,dx=-n.x/n.y,dz=-n.z/n.y
          const turn=Math.abs((i*13+j*19+i*j)%4),c=Math.cos(turn*Math.PI/2),s=Math.sin(turn*Math.PI/2)
          const x0=(turn>=2?.5:0),z0=(turn===1||turn===2?.5:0)
          const height=hit.point.y-.004+(x0-.25)*dx+(z0-.25)*dz
          tile=matrix.set(c,0,s,u+x0,c*dx-s*dz,1,s*dx+c*dz,height,-s,0,c,v+z0,0,0,0,1).clone()
        }
        cache.set(key,tile)
      }
      const tile=cache.get(key)
      if(tile)field.setMatrixAt(field.count++,tile)
    }
    field.instanceMatrix.needsUpdate=true
  }
}
