import {MeshBVH} from 'three-mesh-bvh'

// A drop needs just the first height and surface below (x,65,z).
// Borrow the campus collision buffers, without building a second tree
// or allocating normals, vectors and hit objects for every query.
export function raincast(tree,surface,names){
  const {version,roots,indirectBuffer:faces,index}=MeshBVH.serialize(tree,{cloneBuffers:false})
  const pos=tree.geometry.attributes.position
  // Fall back to the regular floor query for other BVH layouts.
  if(version!==1||roots.length!==1||!faces||!index||pos.itemSize!==3||
    pos.normalized||pos.isInterleavedBufferAttribute)return
  const box=new Float32Array(roots[0]),nodes=new Uint32Array(roots[0]),p=pos.array
  const stack=[]
  return (x,z,hit)=>{
    let best=-15,face=-1
    stack.push(0)
    while(stack.length){
      const i=stack.pop()
      if(x<box[i]||x>box[i+3]||z<box[i+2]||z>box[i+5]||box[i+4]<best||box[i+1]>65)continue
      // v1 packs eight 32-bit words per node. Word six stores the
      // relative right-child offset, or the first face for a leaf.
      const offset=nodes[i+6],tag=nodes[i+7]
      if((tag>>>16)!==65535){
        const left=i+8,right=i+offset*8
        if(tag===1)stack.push(left,right)
        else stack.push(right,left)
        continue
      }
      for(let j=offset,end=j+(tag&65535);j<end;j++){
        const f=faces[j],k=f*3
        const a=index[k]*3,b=index[k+1]*3,c=index[k+2]*3
        // Project directly onto XZ. Keep Three's watertight edge signs
        // and evaluation order, including both sides and shared edges.
        const ax=p[a]-x,az=p[a+2]-z,bx=p[b]-x,bz=p[b+2]-z,cx=p[c]-x,cz=p[c+2]-z
        const u=cx*bz-cz*bx,v=ax*cz-az*cx,w=bx*az-bz*ax
        if((u<0||v<0||w<0)&&(u>0||v>0||w>0))continue
        const det=u+v+w
        if(det===0)continue
        const distance=-(u*(p[a+1]-65)+v*(p[b+1]-65)+w*(p[c+1]-65))/det
        const y=65-distance
        if(distance<.001||distance>80||y<best||(face!==-1&&y===best))continue
        best=y
        face=f
      }
    }
    hit.y=face<0?-2:best
    hit.surface=face<0?undefined:names[surface[face]]
  }
}
