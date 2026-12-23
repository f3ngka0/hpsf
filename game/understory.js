import {bendWind} from './breeze.js'
import * as T from 'three/webgpu'
import {attribute,positionLocal,positionWorld,diffuseColor,mix,vec3,sin,time,uniform,uv,vec2,texture} from 'three/tsl'
import {fieldSeed,meltwater,groveField} from './soil.js'
import {leafLight} from './foliage.js'

const tau=Math.PI*2
// One blade profile is bent along its own axis. Seeded neighbours share
// colour and inclination at patch scale without rows or flat tile borders.
export function herbage(site,z0,z1,rng,density=39){
  const sx=site.max.x-site.min.x,sz=z1-z0,n=Math.ceil(sx*density),m=Math.ceil(sz*density)
  const cap=n*m*5
  const xyz=new Float32Array(cap*3),rgb=new Uint8Array(cap*3),bend=new Float32Array(cap*4)
  const idx=new Uint32Array(n*m*9),paint=new T.Color()
  let v=0,k=0
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){
    const x=site.min.x+sx*(i+rng())/n,z=z0+sz*(j+rng())/m
    const s=site.at(x,z)
    if(rng()>.13+1.31*s.growth||s.edge<.018||s.pool>.57)continue
    const old=rng()<.052+s.bare*.22
    const tall=s.patch>.43&&rng()<.062+.49*s.verge
    const angle=tau*rng(),dx=Math.cos(angle),dz=Math.sin(angle)
    const h=(.026+.062*rng())*(.53+.78*s.growth)*(tall?2.06:1)*(old?.72:1)
    const lean=h*(.29+.51*rng()+s.bare*.61)
    const w=.0018+rng()*.0021
    paint.setHex(old?0xa3864a:s.shade>.62?0x476030:s.patch>.53?0x688239:0x526e30)
    paint.multiplyScalar(.71+rng()*.56)
    function vert(t,l){
      const f=Math.min(lean*t*t,s.edge-.006),p=v*3,b=v*4
      xyz[p]=x+f*dx-dz*l;xyz[p+1]=s.height-.004+h*t;xyz[p+2]=z+f*dz+dx*l
      const light=255*(.33+.91*t)
      rgb[p]=paint.r*light;rgb[p+1]=paint.g*light;rgb[p+2]=paint.b*light
      bend[b]=h*t*t;bend[b+1]=s.depth;bend[b+2]=h*t;bend[b+3]=t
      v++
    }
    const base=v
    vert(0,-w);vert(0,w);vert(.56,-w*.66);vert(.56,w*.66);vert(1,0)
    idx[k++]=base;idx[k++]=base+2;idx[k++]=base+1
    idx[k++]=base+1;idx[k++]=base+2;idx[k++]=base+3
    idx[k++]=base+2;idx[k++]=base+4;idx[k++]=base+3
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz.slice(0,v*3),3))
  g.setAttribute('color',new T.BufferAttribute(rgb.slice(0,v*3),3,true))
  g.setAttribute('blade',new T.BufferAttribute(bend.slice(0,v*4),4))
  g.setIndex(new T.BufferAttribute(idx.slice(0,k),1))
  g.computeVertexNormals()
  return g
}
function blades(snow,wind,winter){
  const m=new T.MeshStandardNodeMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84})
  const b=attribute('blade','vec4'),p=positionLocal
  const press=b.y.mul(snow).smoothstep(.001,.077)
  const bend=b.x.mul(press.mul(.39))
  m.positionNode=p.add(vec3(bend,b.x.mul(press).mul(-.36),bend.mul(.35))).add(bendWind('grass',b.x.mul(press.mul(-.67).add(1))))
  const cover=b.y.mul(snow).sub(b.z.sub(b.x.mul(press).mul(.36)))
  const tip=cover.add(.013).smoothstep(0,.019).mul(snow.smoothstep(.015,.4))
  const base=m.setupDiffuseColor
  m.setupDiffuseColor=function(builder){
    base.call(this,builder)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.65,.74,.82),tip))
  }
  winter?.radiance.attach(m,true)
  return leafLight(m,1.7)
}

// Clover, low rosettes and long blades share one curved, folded leaf mesh.
function rosette(clover){
  const p=[],tex=[],idx=[],count=clover?3:7
  for(let i=0;i<count;i++){
    const a=tau*i/count,dx=Math.cos(a),dz=Math.sin(a)
    for(let j=0;j<=7;j++){
      const t=j/7,l=(clover?.056:.093+.019*Math.sin(i*13))*t
      const w=(clover?[.001,.001,.002,.012,.019,.02,.016,.001][j]:.014*Math.sin(Math.PI*t)**.81)
      for(let q=-1;q<=1;q++){
        const k=p.length/3,y=t*(clover?.048:.035+.026*Math.cos(i*7))+t*(1-t)*.105
        p.push(l*dx-w*q*dz,y-.24*w*Math.abs(q),l*dz+w*q*dx)
        tex.push(q,t)
        if(j&&q>-1)idx.push(k-4,k-1,k,k-4,k,k-3)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  g.setIndex(idx);g.computeVertexNormals()
  return g
}
function herb(snow){
  const m=new T.MeshStandardNodeMaterial({side:T.DoubleSide,roughness:.82})
  const v=uv().y,u=uv().x.abs()
  const mid=u.smoothstep(.01,.094).oneMinus()
  const band=v.sub(u.mul(.091)).sub(.66).abs().smoothstep(.016,.075).oneMinus()
  m.colorNode=vec3(.89,.96,.83).add(mid.mul(.38)).add(band.mul(.29))
  m.positionNode=positionLocal.add(vec3(v.mul(v).mul(snow).mul(.016),v.mul(snow).mul(-.017),0)).add(bendWind('grass',v.mul(v).mul(.039)))
  return leafLight(m,.82)
}

// Paint the small soft contact shadow beneath each low object. Height
// above the snow is reevaluated in the material as powder accumulates.
function contactSheet(site,snow){
  const {min,max}=site
  const scale=60,w=Math.ceil((max.x-min.x)*scale),h=Math.ceil((max.z-min.z)*scale)
  const bytes=new Uint8Array(w*h)
  const a=new T.DataTexture(bytes,w,h,T.RedFormat)
  a.magFilter=T.LinearFilter;a.minFilter=T.LinearMipmapLinearFilter
  a.generateMipmaps=a.needsUpdate=true
  const p=positionWorld.xz.sub(vec2(min.x,min.z)).mul(vec2(scale/w,scale/h))
  const shade=texture(a,p).r.mul(snow.mul(-.86).add(1))
  const mat=site.surface
  mat.colorNode=mat.colorNode.mul(shade.mul(-.64).add(1))
  function contact(s,rx,rz,angle,amount){
    const x=(s.x-min.x)*scale-.5,y=(s.z-min.z)*scale-.5
    const r=Math.ceil(Math.max(rx,rz)*scale)
    const c=Math.cos(angle),b=Math.sin(angle)
    for(let j=Math.max(0,Math.floor(y-r));j<=Math.min(h-1,y+r);j++){
      for(let i=Math.max(0,Math.floor(x-r));i<=Math.min(w-1,x+r);i++){
        const u=((i-x)*c-(j-y)*b)/(rx*scale),v=((j-y)*c+(i-x)*b)/(rz*scale)
        const d=1-u*u-v*v
        if(d>0)bytes[j*w+i]=Math.max(bytes[j*w+i],Math.round(d*d*255*amount))
      }
    }
  }
  for(const t of site.roots)contact({x:t.lo.x,z:t.lo.z},t.radius*2.3,t.radius*2.6,.53,.89)
  return contact
}

// Brown lesions, missing tips and a rim of early frost follow the
// individual curled blade. The raised snow surface buries the rest.
function patina(leaf,noise,wet,snow,torn){
  const m=leaf.mat,p=positionWorld.xz
  const spots=texture(noise,p.mul(3.62)).r
  const ribs=uv().x.abs()
  const wear=spots.add(ribs.mul(.17)).smoothstep(.69,.88)
  const frost=spots.add(snow.mul(.41)).add(ribs.mul(.045)).smoothstep(.91,1.08)
  m.colorNode=m.colorNode.mul(wear.mul(-.56).add(1)).mul(wet.mul(-.21).add(1))
  m.roughnessNode=mix(.88,.49,wet)
  if(torn)m.maskNode=spots.add(ribs.mul(.26)).lessThan(.921)
  const surface=m.setupDiffuseColor
  m.setupDiffuseColor=function(builder){
    surface.call(this,builder)
    diffuseColor.rgb.assign(mix(diffuseColor.rgb,vec3(.71,.81,.89),frost.mul(snow)))
  }
}

export function understory(scene,space,winter,wind,wet,litterLeaf,receipt,quality){
  const skipMeadow=!!quality?.skipMeadow
  const rawScale=quality?.understoryDensity??1
  if(rawScale<=0)return
  const scale=skipMeadow?rawScale*.25:rawScale
  const snow=winter?.snow??uniform(0),blade=blades(snow,wind,winter)
  const clean=litterLeaf(space.noise),broken=litterLeaf(space.noise)
  patina(clean,space.noise,wet,snow,false)
  patina(broken,space.noise,wet,snow,true)
  const edge=broken.geo.attributes.position
  for(const i of [8,11,15,21])edge.setX(i,edge.getX(i)*.29)
  broken.geo.computeVertexNormals()
  const stick=new T.CylinderGeometry(.003,.005,1,6).rotateZ(Math.PI/2)
  const pebble=new T.DodecahedronGeometry(1,0)
  const pod=new T.SphereGeometry(1,7,5)
  const paper=receipt()
  paper.geo.rotateX(-Math.PI/2)
  const clover=rosette(true),weed=rosette(false),green=herb(snow)
  const bark=new T.MeshStandardNodeMaterial({roughness:.93})
  const rock=new T.MeshStandardNodeMaterial({roughness:.88})
  const pose=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0)
  // Beyond the two graded beds use the real BVH. A separate random
  // stream preserves road litter and the main landscape layout.
  const fieldRandom=fieldSeed(286)
  const groups=new Map()
  const treeLitter=Math.max(4,Math.round(44*scale))
  for(const {lo,radius} of [...space.wood.mature,...space.wood.rows]){
    for(let i=0;i<treeLitter;i++){
      const a=fieldRandom()*tau,r=radius*1.42+.19+fieldRandom()**1.48*2.46
      const x=lo.x+Math.cos(a)*r,z=lo.z+Math.sin(a)*r
      const hit=space.floor(x,z,lo.y+.72,1.5)
      if(!hit||Math.abs(hit.face.normal.y)<.994||
         !/grass|woodland|roadside-green|soil/.test(hit.surface)||
         /track|block|corridor|ground-ave-grass/.test(hit.surface))continue
      const y=hit.point.y,k=fieldRandom()
      const yaw=fieldRandom()*tau
      const size=.174+fieldRandom()*.086
      pose.position.set(x,y+.005,z)
      pose.rotation.set(0,yaw,0)
      let geo,m,c
      if(k<.66){
        const leaf=fieldRandom()>.5?clean:broken
        geo=leaf.geo;m=leaf.mat;c=k<.1?0x6e772e:k<.29?0xc99637:0x704025
        pose.scale.setScalar(size)
      }else if(k<.81){
        geo=stick;m=bark;c=0x694225;pose.scale.set(size,1,1)
      }else{
        geo=k<.92?clover:weed;m=green;c=0x648438;pose.scale.setScalar(.74+fieldRandom()*.64)
      }
      pose.updateMatrix()
      const cellKey=`${Math.floor(x/64)},${Math.floor(z/64)}`
      if(!groups.has(geo))groups.set(geo,{m,cells:new Map()})
      const byCell=groups.get(geo).cells
      if(!byCell.has(cellKey))byCell.set(cellKey,[])
      byCell.get(cellKey).push([pose.matrix.clone(),color.setHex(c).clone()])
    }
  }
  for(const [geo,{m,cells}] of groups){
    const mat=m.clone()
    // Unmeshed lawns have colour-only snow, so bury each item by its
    // local exposure. Graded beds use actual snow height instead.
    const cover=groveField(space.grove.map,positionLocal.xz).level(0)
    const bury=cover.x.mul(-.64).add(1).mul(cover.y.mul(-.54).add(1)).mul(.061).mul(snow)
    mat.positionNode=(m.positionNode??positionLocal).sub(vec3(0,bury,0))
    for(const list of cells.values()){
      const litter=new T.InstancedMesh(geo,mat,list.length)
      list.forEach(([matrix,c],i)=>{litter.setMatrixAt(i,matrix);litter.setColorAt(i,c)})
      litter.computeBoundingSphere()
      litter.layers.set(5)
      litter.name='林下 · 校园树池'
      litter.receiveShadow=true
      scene.add(litter)
    }
  }
  for(const [id,site] of space.lawns.entries()){
    const rng=fieldSeed(6421+id)
    scene.add(meltwater(site,space.noise,wet,snow))
    const batches=new Map(),contact=contactSheet(site,snow)
    function place(g,m,name,s,c,w,h,d,y=0,angle=rng()*tau){
      if(s.edge<Math.max(.035,.48*Math.max(w,d))||s.pool>.65)return
      if(!batches.has(g))batches.set(g,{m,name,list:[]})
      const isLeaf=g===clean.geo||g===broken.geo
      if(isLeaf)contact(s,w*.36,d*.69,angle,.93)
      else if(g===stick)contact(s,w*.67,.026,angle,.89)
      else if(g===clover||g===weed)contact(s,.087*w,.082*d,angle,.41)
      else contact(s,.046,.052,angle,.68)
      const dx=site.at(s.x-.035,s.z).height-site.at(s.x+.035,s.z).height
      const dz=site.at(s.x,s.z-.035).height-site.at(s.x,s.z+.035).height
      pose.position.set(s.x,s.height+y,s.z)
      pose.quaternion.setFromUnitVectors(up,new T.Vector3(dx,.07,dz).normalize())
      pose.rotateY(angle);pose.scale.set(w,h,d);pose.updateMatrix()
      batches.get(g).list.push([pose.matrix.clone(),color.setHex(c).multiplyScalar(.76+.39*rng()).clone()])
    }
    if(!skipMeadow){
      const bladeDensity=Math.max(12,Math.round(39*Math.sqrt(scale)))
      for(let z=site.min.z;z<site.max.z;z+=12){
        const g=herbage(site,z,Math.min(z+12,site.max.z),rng,bladeDensity)
        const layer=new T.Mesh(g,blade)
        layer.name='草甸 · 弯曲草叶'
        layer.receiveShadow=true
        layer.layers.set(5)
        g.computeBoundingSphere();g.boundingSphere.radius+=.14
        scene.add(layer)
      }
    }
    const area=(site.max.x-site.min.x)*(site.max.z-site.min.z)
    const {min,max}=site
    function sample(){return site.at(min.x+rng()*(max.x-min.x),min.z+rng()*(max.z-min.z))}
    for(let i=0;i<area*2.8*scale;i++){
      const s=sample()
      if(s.bare>.54||s.patch<.49||s.root>.62)continue
      const trio=rng()<.69
      for(let j=0;j<(trio?11:4);j++){
        const a=rng()*tau,r=rng()*.23,x=s.x+r*Math.cos(a),z=s.z+r*Math.sin(a)
        if(x<min.x||x>max.x||z<min.z||z>max.z)continue
        const size=.57+rng()*.89
        place(trio?clover:weed,green,trio?'三叶草':'阔叶杂草',site.at(x,z),trio?0x6c913e:0x507029,size,size*(1+s.verge),size)
      }
    }
    for(let i=0;i<area*19*scale;i++){
      const s=sample(),shade=s.shade
      if(s.root>.92||rng()>.031+shade*.35+s.verge*.16+s.root*.38)continue
      const v=rng(),size=.174+.086*rng()
      if(v<.63){
        const leaf=rng()<.58?broken:clean
        const c=rng()<.12?0x6b8133:rng()<.47?0xc69138:rng()<.56?0x824324:0x58351f
        place(leaf.geo,leaf.mat,'林下 · 卷曲残叶',s,c,size,size*(.82+rng()*.6),size,.005+.019*s.growth)
      }else if(v<.73){
        const a=rng()*tau,length=.09+rng()*.29
        place(stick,bark,'林下 · 断枝',s,0x5e4228,length,1,1,.012,a)
        place(stick,bark,'林下 · 断枝',s,0x63462b,length*.39,.52,.52,.011,a+.56)
      }else if(v<.86){
        place(pod,bark,'林下 · 种荚与果实',s,rng()<.26?0x9e521b:0x684225,.011,.008,rng()<.57?.038:.013,.012)
      }else{
        const k=.008+rng()**2*.035
        place(pebble,rock,'林下 · 砂砾',s,rng()<.5?0x766756:0x908475,k,k*.57,k*.86,k*.31)
      }
    }
    for(let i=0;i<area*2.1*scale;i++){
      const s=sample()
      if(s.bare>.52||s.verge>.32){
        const k=.005+rng()*.012
        place(pebble,rock,'林下 · 砂砾',s,0x917f69,k,k*.55,k*.84,k*.27)
      }
    }
    // Small moss cushions and decaying fragments in the humid root zone.
    // A separate stream keeps the original litter distribution stable.
    const moss=fieldSeed(335+id)
    const mossClusters=Math.max(4,Math.round(42*scale))
    const mossItems=Math.max(4,Math.round(19*scale))
    for(const tree of site.roots){
      for(let j=0;j<mossClusters;j++){
        const theta=moss()*tau,dist=tree.radius*(1.25+moss()*3.1)
        const u=tree.lo.x+dist*Math.cos(theta),v=tree.lo.z+dist*Math.sin(theta)
        for(let i=0;i<mossItems;i++){
          const x=u+(moss()-.5)*.17,z=v+(moss()-.5)*.16
          if(x<min.x||x>max.x||z<min.z||z>max.z)continue
          const s=site.at(x,z),k=.007+moss()**1.7*.021
          if(s.root>.88||s.damp<.57)continue
          const green=s.patch+moss()*.38>.54
          place(pebble,rock,green?'林下 · 苔藓':'林下 · 腐殖屑',s,green?
            (moss()<.52?0x485b1b:0x627332):0x593b22,k,k*(green?.59:.3),k*.87,k*.1,theta)
        }
      }
    }
    const slip=site.at(site.max.x-.18,(min.z+max.z)*.5+.8)
    if(id===0)place(paper.geo,paper.mat,'林下 · 纸角',slip,0xb6ad8e,.071,1,.043,.011)
    for(const [geo,{m,name,list}] of batches){
      const mesh=new T.InstancedMesh(geo,m,list.length)
      mesh.name=name;mesh.receiveShadow=true
      mesh.layers.set(5)
      list.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)})
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
}
