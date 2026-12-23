import {lakeLevel} from './water.js'
import * as T from 'three/webgpu'
import {attribute,vec3,storage,mat3,positionLocal,positionPrevious,normalLocal,varying,uint} from 'three/tsl'

// Prepass only rigid, opaque, visible source triangles. Deformed surfaces,
// alpha cutouts, glass and tiny props cannot safely serve as occluders.
export function blockers(){
  const solid=[],lake=[]
  function sample(o,p,index,rigid){
    const m=o.material,water=m.name==='lake-water'
    if(!o.visible)return
    if(!water&&(!rigid||m.transparent||m.alphaTest||m.side===T.BackSide||
      /glass|window|grass|soil|tree|bark|woodland|leaf|lamp|water|line|rail|curb|sign/.test(m.name)))return
    const a=new T.Vector3(),b=a.clone(),c=a.clone(),flip=o.matrixWorld.determinant()<0
    for(let i=0;i<index.length;i+=3){
      const j=3*index[i],k=3*index[i+1],l=3*index[i+2]
      if(!water){
        a.fromArray(p,j)
        b.fromArray(p,k).sub(a).cross(c.fromArray(p,l).sub(a))
        if(b.lengthSq()<.18)continue
      }
      const list=water?lake:solid
      function push(x,y,z){list.push(p[x],p[x+1],p[x+2],p[y],p[y+1],p[y+2],p[z],p[z+1],p[z+2])}
      if(flip)push(j,l,k)
      else push(j,k,l)
      if(water||m.side===T.DoubleSide)push(j,flip?k:l,flip?l:k)
    }
  }
  return {sample,solid,lake}
}

const shader=`
struct View { vp:mat4x4f, size:vec2f, plane:f32, rain:f32, eye:vec3f, maxDist:f32 }
@group(0) @binding(0) var<uniform> view:View;
@vertex fn vs(@location(0) pos:vec3f)->@builtin(position) vec4f {
  return view.vp*vec4f(pos,1);
}
@fragment fn fs()->@location(0) f32 { return 1.; }
@group(0) @binding(1) var zbuf:texture_depth_2d;
@group(0) @binding(2) var lakes:texture_2d<f32>;
struct Tile { z:f32, wet:u32 }
@group(0) @binding(3) var<storage,read_write> tiles:array<Tile>;
var<workgroup> maxZ:atomic<u32>;
var<workgroup> wet:atomic<u32>;
struct Water { minX:atomic<u32>,minY:atomic<u32>,maxX:atomic<u32>,maxY:atomic<u32> }
@group(0) @binding(9) var<storage,read_write> bounds:Water;
@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u,@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) i:u32){
  let p=vec2i(id.xy);
  let d=textureLoad(zbuf,p,0);
  atomicMax(&maxZ,bitcast<u32>(d));
  if(textureLoad(lakes,p,0).x>0.){atomicStore(&wet,1);}
  workgroupBarrier();
  if(i==0){
    if(atomicLoad(&wet)!=0){
      atomicMin(&bounds.minX,g.x);atomicMin(&bounds.minY,g.y);
      atomicMax(&bounds.maxX,g.x);atomicMax(&bounds.maxY,g.y);
    }
    tiles[g.x+g.y*((u32(view.size.x)+7)/8)]=Tile(bitcast<f32>(atomicLoad(&maxZ)),atomicLoad(&wet));
  }
}
struct Shoot { x:vec4f, y:vec4f, z:vec4f, base:vec4f }
struct Draw { indices:u32, count:atomic<u32>, first:u32, offset:u32, instance:u32 }
@group(0) @binding(4) var<storage,read> src:array<Shoot>;
@group(0) @binding(5) var<storage,read_write> ids:array<f32>;
@group(0) @binding(6) var<storage,read_write> draw:Draw;
@group(0) @binding(7) var<storage,read_write> mirrors:array<f32>;
@group(0) @binding(8) var<storage,read_write> reflected:Draw;
fn visible(pos:vec3f,r:f32,mirror:bool)->bool{
  let dist=length(pos-view.eye);
  let limit=select(view.maxDist,min(view.maxDist,48.),mirror);
  if(limit<=0.||dist-r>limit){return false;}
  let p=view.vp*vec4f(pos,1);
  if(p.w+r<0.){return false;}
  if(p.w<=r+.2){return true;}
  let ndc=p.xy/p.w;
  let focal=vec2f(length(vec3f(view.vp[0].x,view.vp[1].x,view.vp[2].x)),
                   length(vec3f(view.vp[0].y,view.vp[1].y,view.vp[2].y)));
  let spread=(focal+abs(ndc))*r/(p.w-r);
  let d=vec2f(.5,-.5)*ndc+.5;
  let halfSize=spread*.5+vec2f(1.)/view.size;
  if(any(d+halfSize<vec2f(0.))||any(d-halfSize>vec2f(1.))){return false;}
  // The virtual image is sampled through rippling water. Bound displacement
  // in screen space and include a border for bilinear and mip sampling.
  let distortion=select(vec2f(.082,.095),vec2f(.22,.41),view.rain>0.);
  let margin=select(vec2f(0.),distortion,mirror);
  let lo=vec2u(max(d-halfSize-margin,vec2f(0.))*view.size)/8;
  let hi=vec2u(min((d+halfSize+margin)*view.size,view.size-1.))/8;
  if(mirror){
    return hi.x>=atomicLoad(&bounds.minX)&&hi.y>=atomicLoad(&bounds.minY)&&lo.x<=atomicLoad(&bounds.maxX)&&lo.y<=atomicLoad(&bounds.maxY);
  }
  if(any(hi-lo>vec2u(6))){return true;}
  let nearZ=(p.z-r*1.001)/(p.w-r)-.000001;
  // Refine small projections against full-resolution depth. A hole in a tile
  // need not expose a shoot when the hole falls outside its footprint.
  let start=vec2i(max(d-halfSize,vec2f(0.))*view.size);
  let end=vec2i(min((d+halfSize)*view.size,view.size-1.));
  if(all(end-start<=vec2i(6))){
    for(var y=start.y;y<=end.y;y++){
      for(var x=start.x;x<=end.x;x++){
        if(textureLoad(zbuf,vec2i(x,y),0)>=nearZ){return true;}
      }
    }
    return false;
  }
  let stride=(u32(view.size.x)+7)/8;
  for(var y=lo.y;y<=hi.y;y++){
    for(var x=lo.x;x<=hi.x;x++){
      let cell=tiles[x+y*stride];
      if(cell.z>=nearZ){return true;}
    }
  }
  return false;
}
@compute @workgroup_size(128)
fn cull(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=arrayLength(&src)){return;}
  let b=src[i].base;
  if(visible(b.xyz,b.w,false)){ids[atomicAdd(&draw.count,1)]=f32(i);}
  if(atomicLoad(&bounds.minX)!=0xffffffffu&&visible(vec3f(b.x,2.*view.plane-b.y,b.z),b.w,true)){
    mirrors[atomicAdd(&reflected.count,1)]=f32(i);
  }
}`

// Only IDs are compacted. Both motion-vector samples use the original static
// matrix, so reordering visible shoots never creates false motion in TRAA.
function group(shoots,world,renderer){
  const backend=renderer.backend
  const first=shoots[0],n=shoots.reduce((sum,m)=>sum+m.count,0)
  const data=new Float32Array(n*16)
  first.geometry.computeBoundingSphere()
  const {radius:reach,center}=first.geometry.boundingSphere
  let offset=0
  for(const m of shoots){
    const a=m.instanceMatrix.array,c=m.instanceColor.array
    data.set(a.subarray(0,m.count*16),offset)
    for(let j=0;j<m.count;j++){
      const k=offset+16*j
      data[k+3]=c[j*3];data[k+7]=c[j*3+1];data[k+11]=c[j*3+2]
      // Store the tight sphere centre instead of the petiole origin.
      for(let axis=0;axis<3;axis++)data[k+12+axis]+=data[k+axis]*center.x+data[k+4+axis]*center.y+data[k+8+axis]*center.z
      data[k+15]=reach*Math.hypot(data[k],data[k+1],data[k+2])+.34
    }
    offset+=16*m.count
  }
  const source=new T.StorageBufferAttribute(data,4)
  backend.createStorageAttribute(source)
  const records=storage(source,'vec4',4*n).toReadOnly()
  const base=uint(attribute('shootIndex','float')).mul(uint(4))
  const col=i=>records.element(base.add(uint(i)))
  const x=col(0),y=col(1),z=col(2),p=col(3)
  const basis=mat3(x.xyz,y.xyz,z.xyz)
  const origin=p.xyz.sub(basis.mul(vec3(center.x,center.y,center.z)))
  const mat=first.material.clone()
  mat.setupDiffuseColor=first.material.setupDiffuseColor
  mat.colorNode=first.material.colorNode.mul(varying(vec3(x.w,y.w,z.w)))
  mat.setupPosition=function(builder){
    positionLocal.assign(basis.mul(positionLocal).add(origin))
    if(builder.needsPreviousData())positionPrevious.assign(basis.mul(positionPrevious).add(origin))
    normalLocal.assign(basis.mul(normalLocal).normalize())
    return first.material.setupPosition.call(this,builder)
  }
  const buffers=[backend.get(source).buffer]
  const streams=[]
  for(const layer of [3,4]){
    const g=new T.InstancedBufferGeometry()
    for(const [k,v] of Object.entries(first.geometry.attributes))g.setAttribute(k,v)
    g.setIndex(first.geometry.index)
    const ids=new T.StorageInstancedBufferAttribute(n,1)
    const args=new T.IndirectStorageBufferAttribute(new Uint32Array([g.index.count,0,0,0,0]),1)
    backend.createStorageAttribute(ids)
    backend.createIndirectStorageAttribute(args)
    g.setAttribute('shootIndex',ids)
    g.setIndirect(args)
    g.instanceCount=n
    buffers.push(backend.get(ids).buffer,backend.get(args).buffer)
    const mesh=new T.Mesh(g,mat)
    mesh.layers.set(layer)
    mesh.name=first.name+' · GPU '+layer
    mesh.frustumCulled=false
    mesh.receiveShadow=true
    streams.push(mesh)
  }
  for(const m of shoots){
    if(m.castShadow){
      // Retain shadow casters on Layer 1 for the sun shadow pass.
      m.layers.set(1)
    }else{
      // Non-shadow fineShoots are fully replaced by the GPU indirect stream.
      // Remove them from the scene graph and drop instance arrays to free RAM/VRAM
      // (keep shared geometry attributes intact for the GPU streams).
      m.removeFromParent()
      m.instanceMatrix=null
      m.instanceColor=null
    }
  }
  world.add(...streams)
  return {buffers,n,hero:!!first.userData.heroShoots}
}

export function enableVisibility(scene,main,renderer,source,rain=false,quality){
  const maxDist=quality?.twigDist??64
  const heroDist=quality?.treeTwigDist??110
  const useGpu=renderer.backend.isWebGPUBackend&&
    renderer.backend.device?.limits?.maxStorageBuffersPerShaderStage>=7&&
    renderer.backend.device?.limits?.maxStorageBufferBindingSize>=64000000
  if(!useGpu){
    // WebGL 2 / low-limit fallback: distance-cull fineShoot spatial cells on CPU so
    // distant sub-pixel twigs never flood the vertex stage (up to 1000x triangle savings).
    const cells=[]
    scene.traverseVisible(o=>{
      if(!o.userData.fineShoots||!o.count)return
      if(!o.boundingSphere)o.computeBoundingSphere()
      if(o.boundingSphere)cells.push(o)
    })
    source.lake.length=source.solid.length=0
    if(!cells.length)return
    const webglLimit=Math.min(maxDist>0?maxDist:0,90)
    const webglHeroLimit=Math.min(heroDist>0?heroDist:0,120)
    const before=scene.onBeforeRender
    scene.onBeforeRender=function(r,s,c,target){
      before.call(this,r,s,c,target)
      if(c!==main)return
      const eye=main.position
      for(const o of cells){
        const limDist=o.userData.heroShoots?webglHeroLimit:webglLimit
        if(limDist<=0){o.visible=false;continue}
        const bs=o.boundingSphere
        const dx=bs.center.x-eye.x,dy=bs.center.y-eye.y,dz=bs.center.z-eye.z
        const lim=limDist+bs.radius
        o.visible=(dx*dx+dy*dy+dz*dz)<=lim*lim
      }
    }
    return
  }
  const d=renderer.backend.device
  const U=GPUBufferUsage
  // Spatial batches remain intact for WebGL. In WebGPU the per-shoot
  // lists replace them for main (3) and water (4); non-shadow sources are removed.
  const batches=new Map()
  scene.traverseVisible(o=>{
    if(!o.userData.fineShoots||!o.count||!o.instanceColor)return
    const key=o.geometry.id+(o.userData.heroShoots?':hero':':fine')
    const list=batches.get(key)||[]
    list.push(o)
    batches.set(key,list)
  })
  const sets=[]
  for(const list of batches.values()){
    let batch=[],count=0
    for(const o of list){
      if(count+o.count>1000000&&count){sets.push(group(batch,o.parent,renderer));batch=[];count=0}
      count+=o.count;batch.push(o)
    }
    if(count)sets.push(group(batch,batch[0].parent,renderer))
  }
  if(!sets.length){source.lake.length=source.solid.length=0;return sets}
  const module=d.createShaderModule({code:shader})
  function raster(lake){
    return d.createRenderPipeline({layout:'auto',vertex:{module,entryPoint:'vs',buffers:[
      {arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]},
      primitive:{cullMode:'back'},depthStencil:{format:'depth32float',depthWriteEnabled:!lake,depthCompare:'less-equal'},
      fragment:{module,entryPoint:'fs',targets:[{format:'r8unorm',writeMask:lake?1:0}]}})
  }
  const depth=raster(false),surface=raster(true)
  const compute=entryPoint=>d.createComputePipeline({layout:'auto',compute:{module,entryPoint}})
  const reduce=compute('reduce'),cull=compute('cull')
  const uniform=d.createBuffer({size:96,usage:U.UNIFORM|U.COPY_DST})
  const heroUniform=d.createBuffer({size:96,usage:U.UNIFORM|U.COPY_DST})
  const water=d.createBuffer({size:16,usage:U.STORAGE|U.COPY_DST})
  const reset=new Uint32Array([0xffffffff,0xffffffff,0,0])
  function bind(pipe,pairs){
    return d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:pairs.map(([binding,item])=>({
      binding,resource:item instanceof GPUBuffer?{buffer:item}:item
    }))})
  }
  const geometry=[depth,surface].map((pipe,i)=>{
    const data=new Float32Array(i?source.lake:source.solid)
    const buffer=d.createBuffer({size:Math.max(4,data.byteLength),usage:U.VERTEX|U.COPY_DST})
    if(data.length)d.queue.writeBuffer(buffer,0,data)
    return {pipe,buffer,group:bind(pipe,[[0,uniform]]),count:data.length/3}
  })
  source.lake.length=source.solid.length=0
  const vp=new T.Matrix4(),params=new Float32Array(24),size=new T.Vector2()
  const useLakeMirror=quality?.waterMirror!==false
  let z,mask,tiles,reduction,groups,cols,rows
  function resize(w,h){
    z?.destroy();mask?.destroy();tiles?.destroy()
    const tex=format=>d.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
    z=tex('depth32float');mask=tex('r8unorm')
    cols=Math.ceil(w/8);rows=Math.ceil(h/8)
    tiles=d.createBuffer({size:cols*rows*8,usage:U.STORAGE})
    const common=[[0,uniform],[3,tiles],[9,water]]
    reduction=bind(reduce,[...common,[1,z.createView()],[2,mask.createView()]])
    groups=sets.map(s=>bind(cull,[[0,s.hero?heroUniform:uniform],[3,tiles],[9,water],[1,z.createView()],...s.buffers.map((b,i)=>[i+4,b])]))
  }
  function run(){
    renderer.getDrawingBufferSize(size)
    if(!size.x||!size.y)return
    // Run blocker depth prepass & 8x8 tile reduction at 0.5x res (4x fewer pixels/threads!).
    const rw=Math.max(1,Math.floor(size.x*.5)),rh=Math.max(1,Math.floor(size.y*.5))
    if(rw!==params[16]||rh!==params[17])resize(rw,rh)
    vp.multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse).toArray(params)
    params.set([rw,rh,lakeLevel,+rain,main.position.x,main.position.y,main.position.z,maxDist],16)
    d.queue.writeBuffer(uniform,0,params)
    params[23]=heroDist
    d.queue.writeBuffer(heroUniform,0,params)
    params[23]=maxDist
    d.queue.writeBuffer(water,0,reset)
    const enc=d.createCommandEncoder()
    const pass=enc.beginRenderPass({colorAttachments:[{view:mask.createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],
      depthStencilAttachment:{view:z.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}})
    const geomCount=useLakeMirror?geometry.length:1
    for(let i=0;i<geomCount;i++){
      const g=geometry[i]
      pass.setPipeline(g.pipe);pass.setBindGroup(0,g.group);pass.setVertexBuffer(0,g.buffer);pass.draw(g.count)
    }
    pass.end()
    for(const s of sets){
      enc.clearBuffer(s.buffers[2],4,4)
      enc.clearBuffer(s.buffers[4],4,4)
    }
    const commands=enc.beginComputePass()
    commands.setPipeline(reduce);commands.setBindGroup(0,reduction);commands.dispatchWorkgroups(cols,rows)
    commands.setPipeline(cull)
    sets.forEach((s,i)=>{commands.setBindGroup(0,groups[i]);commands.dispatchWorkgroups(Math.ceil(s.n/128))})
    commands.end()
    d.queue.submit([enc.finish()])
  }
  const before=scene.onBeforeRender
  scene.onBeforeRender=function(r,s,c,target){
    before.call(this,r,s,c,target)
    if(c===main){c.layers.enable(3);run()}
    else if(c.isPerspectiveCamera){
      // Never feed unculled Layer 1 fineShoots to vertical facade glass mirrors (use Layer 0 coarse crowns).
      const facade=Math.abs(c.position.z-main.position.z)>.001
      c.layers.disable(3)
      c.layers.disable(1)
      if(facade)c.layers.disable(4)
      else c.layers.enable(4)
    }
  }
  return sets
}
