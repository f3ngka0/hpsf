// Cut an axis-aligned opening in an existing indexed ground mesh. Work on its
// original quantization grid so reapplying a cut does not subdivide the rim.
export function cutGround(doc, {nodes, box, removeEndCap=false}) {
  const [west,east,north,south] = box;
  for (const node of doc.getRoot().listNodes()) {
    if (!nodes.includes(node.getName())) continue;
    const m = node.getWorldMatrix();
    if (m[0]<=0 || m[10]<=0 || [1,2,4,6,8,9].some(i=>Math.abs(m[i])>1e-8))
      throw Error("Ground cut requires aligned axes: "+node.getName());
    for (const prim of node.getMesh().listPrimitives()) {
      const indices=prim.getIndices(), position=prim.getAttribute("POSITION");
      if (!indices || prim.getMode()!==4 || !position.getNormalized() ||
          !(position.getArray() instanceof Int16Array)) throw Error("Unexpected ground mesh: "+node.getName());
      const planes = [[0,west,1],[0,east,-1],[2,north,1],[2,south,-1]].map(([axis,value,dir])=>
        [axis,Math.round((value-m[12+axis])*32767/m[axis*5]),dir]);
      const attrs = prim.listSemantics().map(key=>{
        const attr=prim.getAttribute(key);
        return {key,attr,size:attr.getElementSize(),data:Array.from(attr.getArray())};
      });
      const pos=attrs.find(a=>a.key==="POSITION").data;
      const source=indices.getArray(), result=[];
      let changed=false;
      const distance = (i,[axis,cut,d]) => d*(pos[i*3+axis]-cut);
      function intersect(i,j,plane) {
        const a=distance(i,plane), b=distance(j,plane);
        if (!a) return i;
        if (!b) return j;
        const t=a/(a-b), next=pos.length/3;
        for (const {attr,size,data} of attrs) {
          for(let k=0;k<size;k++) {
            const value=data[i*size+k]*(1-t)+data[j*size+k]*t;
            data.push(attr.getComponentType()===5126 ? value : Math.round(value));
          }
        }
        return next;
      }
      for(let i=0;i<source.length;i+=3) {
        let polygon=[source[i],source[i+1],source[i+2]];
        if (planes.some(plane=>polygon.every(k=>distance(k,plane)<=0))) {
          result.push(...polygon);
          continue;
        }
        changed=true;
        // Keep each exterior piece once, passing only the remaining polygon
        // to the next half-space. Discard the final interior.
        for (const plane of planes) {
          const outside=[], inside=[];
          for(let j=0;j<polygon.length;j++) {
            const a=polygon[j], b=polygon[(j+1)%polygon.length];
            const da=distance(a,plane), db=distance(b,plane);
            if(da>=0) inside.push(a);
            if(da<=0) outside.push(a);
            if(da*db<0) {
              const p=intersect(a,b,plane);
              inside.push(p);
              outside.push(p);
            }
          }
          for(let j=2;j<outside.length;j++) result.push(outside[0],outside[j-1],outside[j]);
          polygon=inside;
          if(polygon.length<3) break;
        }
      }
      if(!changed) continue;
      // A box road can have one primitive per face. Its old end wall lies
      // entirely within the junction. Never drop the roadbed or a shared mesh.
      if(!result.length && removeEndCap && source.length===6 &&
         source.every(i=>pos[3*i]===pos[3*source[0]]) && node.getMesh().listPrimitives().length>1){
        node.getMesh().removePrimitive(prim);
        continue;
      }
      if(!result.length) throw Error("Cut would consume a complete primitive: "+node.getName());
      for(const {key,attr,data} of attrs) {
        prim.setAttribute(key,attr.clone().setArray(new (attr.getArray().constructor)(data)));
      }
      const Index = pos.length/3>65535 ? Uint32Array : indices.getArray().constructor;
      prim.setIndices(indices.clone().setArray(new Index(result)));
    }
  }
}
