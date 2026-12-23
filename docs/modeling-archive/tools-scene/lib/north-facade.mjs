// Local x runs along the frontage. Local +z faces the road.
import { THREE, G, addPart } from "./glb.mjs";
import { mergeGeos } from "./flora.mjs";

export function frontage(ctx, parent, name, {x=0, y=0, z=0, rot=0}={}) {
  const buckets=new Map();
  function put(mat,geo) {
    if (!buckets.has(mat)) buckets.set(mat,[]);
    buckets.get(mat).push(geo);
  }
  function box(mat,u,v,d,w,h,t,angle=0) {
    put(mat,G.box(w,h,t,{x:u,y:v,z:d,rotY:angle}));
  }
  function rod(mat,p,q,r=.022) {
    const a=new THREE.Vector3(...p),b=new THREE.Vector3(...q);
    const axis=b.clone().sub(a);
    const geo=new THREE.CylinderGeometry(r,r,axis.length(),6);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()));
    put(mat,geo.translate(...a.lerp(b,.5).toArray()));
  }
  function screen(mat,u,v,d,w,h,spacing=.16,rows=2) {
    const n=Math.ceil(w/spacing);
    for(let k=0;k<=n;k++) box(mat,u+w*(k/n-.5),v,d,.022,h,.024);
    for(let k=0;k<=rows;k++) box(mat,u,v+h*(k/rows-.5),d,w,.032,.036);
  }
  function condenser(shell,vent,u,v,d) {
    box(shell,u,v,d+.18,.78,.54,.36);
    put(vent,new THREE.CylinderGeometry(.202,.202,.025,12).rotateX(Math.PI/2).translate(u-.1,v,d+.369));
    for(const off of [-.26,.26]) box(vent,u+off,v-.295,d+.18,.043,.05,.41);
  }
  function flush(){
    for(const [mat,parts] of buckets){
      const mesh=mergeGeos(parts).rotateY(rot).translate(x,y,z);
      addPart(ctx,parent,name+"-"+mat.getName(),mesh,mat);
    }
    buckets.clear();
  }
  return {put,box,rod,screen,condenser,flush};
}
