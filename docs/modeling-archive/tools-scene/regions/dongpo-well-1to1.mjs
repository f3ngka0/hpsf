// P00–08 及 P28、29。南校道和场地标高由 south-complex 保持。
import { fileURLToPath } from "node:url";
import { G, addPart, material, THREE } from "../lib/glb.mjs";
import { addTextPlane } from "../lib/details.mjs";
import { mergeGeos, buildBroadleafBatch, makeLeafCardCluster } from "../lib/flora.mjs";
export const REGION={id:"dongpo-well-1to1",siteParent:"south-complex"};

export function build(doc,ctx,parent){
  const asset=name=>fileURLToPath(new URL("../assets/"+name,import.meta.url));
  const mat=(key,color,map,opts={})=>material(ctx,"well-"+key,{
    color,roughness:0.83,...(map?{map:asset(map)}:{}),...opts,
  });
  const stone=mat("ring","#89867c","corridor/concrete_slab.jpg");
  const red=mat("red","#ae685a","corridor/concrete_slab.jpg");
  const aged=mat("slits","#a89d8b","corridor/concrete_slab.jpg");
  const steel=mat("grate","#c2c1b8",null,{metalness:0.35,roughness:0.44});
  const shadow=mat("inside","#212a21");
  const timber=mat("frames","#633e31");
  const pave=mat("paving","#abb3b9","lake/courtyard_stone_tile.jpg",{wrap:"REPEAT"});
  const add=(name,g,m)=>addPart(ctx,parent,"well-"+name,g,m);
  const cx=-25.6,cz=89.48,y=0.183,back=87.70,front=91.26;
  const box=(x,h,z,w,b,d)=>G.box(w,b,d,{x,y:y+h,z});
  add("floor",G.box(5.32,0.044,3.62,{x:cx,y:y-0.022,z:cz,uvScale:2.4,uvScaleV:1.6}),pave);

  // P03 可见暗色井口、内环和透空铁箅，P07 石圈只露出约 20 cm。
  const z=cz+0.24;
  add("rim",G.lathe([[0.482,0],[0.482,0.193],[0.496,0.21],[0.55,0.21],[0.573,0.187],[0.586,0]],
    {x:cx,y,z,segments:48}),stone);
  add("opening",G.cylinder(0.49,0.49,0.014,{x:cx,y,z,radialSegments:40}),shadow);
  const bars=[G.torus(0.514,0.018,{x:cx,y:y+0.226,z,rotX:Math.PI/2})];
  for(let k=-5;k<=5;k++){
    const offset=k*0.09, len=2*Math.sqrt(0.516**2-offset**2);
    bars.push(box(cx,0.238,z+offset,len,0.018,0.019),
      box(cx+offset,0.218,z,0.019,0.023,len));
  }
  add("grid",mergeGeos(bars),steel);

  // P07 墩宽 31 cm、高 78 cm，墙高 56 cm。按 P03 十字孔上下错缝砌筑。
  const caps=[],panels=[];
  function run(x,z,len,n,side=false) {
    function block(bin,s,h,w,b,d){
      bin.push(box(x+(side?0:s),h,z+(side?s:0),side?d:w,b,side?w:d));
    }
    block(caps,0,0.068,len,0.136,0.212);
    block(caps,0,0.51,len,0.1,0.227);
    const unit=len/n;
    for(let k=0;k<n;k++){
      const s=-len/2+(k+0.5)*unit;
      for(const sign of [-1,1]){
        block(panels,s+sign*unit*0.37,0.296,unit*0.26,0.32,0.17);
        for(const h of [0.199,0.393])block(panels,s+sign*unit*0.18,h,unit*0.12,0.125,0.17);
      }
    }
  }
  for(const d of [-1,1]){
    run(cx+d*2.54,cz,3.32,8,true);
    run(cx+d*1.78,front,1.32,3);
    run(cx+d*1.60,back,1.66,4);
    for(const [px,pz] of [[cx+d*2.54,front],[cx+d*2.54,back],[cx+d*1.02,front]]){
      caps.push(box(px,0.37,pz,0.31,0.74,0.31),box(px,0.741,pz,0.35,0.058,0.35),
        G.cylinder(0.071,0.245,0.083,{x:px,y:y+0.762,z:pz,radialSegments:4,rotY:Math.PI/4}));
    }
  }
  caps.push(box(cx,0.12,back,1.59,0.24,0.81),box(cx,1,back,1.43,1.6,0.58),
    box(cx,1.84,back,1.62,0.13,0.72),box(cx,1.953,back,1.38,0.10,0.56));
  add("caps",mergeGeos(caps),red);
  add("cross-openwork",mergeGeos(panels),aged);
  function sign(name,x,h,z,w,b){
    addTextPlane(ctx,parent,"well-"+name,{x,y:y+h,z,w,h:b,facing:"z+",offset:0.008,
      mat:mat(name,"#e6e0d0","central/well_"+name+".png")});
  }
  sign("stele",cx,1,back+0.29,0.84,1.51);
  const boardX=cx-1.56,bz=back-0.53;
  const frames=[box(boardX,1.02,bz,1.01,0.76,0.082),box(boardX,1.47,bz,1.38,0.09,0.12)];
  for(const d of [-1,1]) frames.push(box(boardX+d*0.55,0.84,bz,0.094,1.72,0.102));
  add("intro-support",mergeGeos(frames),timber);
  sign("intro",boardX,1.02,bz+0.042,0.97,0.69);
  add("heritage-support",mergeGeos([box(cx+1.53,1.02,bz,1.06,0.65,0.05),
    ...[-0.34,0.34].map(d=>box(cx+1.53+d,0.50,bz,0.039,1.04,0.043))]),steel);
  sign("heritage",cx+1.53,1.02,bz+0.026,1.01,0.61);

  // P02、P07 东侧三球灯和斜枝树，碑后的簇生棕竹。
  const lx=-22.33,lz=91.01;
  add("lamp",mergeGeos([G.lathe([[0.14,0],[0.14,0.14],[0.085,0.2],[0.065,0.67],
    [0.045,0.78],[0.045,2.93]],{x:lx,y:0.15,z:lz,segments:10}),
    ...[-1,1].map(d=>G.tube([[lx,2.35,lz],[lx+d*0.26,2.42,lz],[lx+d*0.29,2.75,lz]],0.029))]),shadow);
  add("globes",mergeGeos([-1,0,1].map(d=>G.sphere(0.161,{x:lx+0.29*d,y:d?2.83:3.12,z:lz}))),
    mat("glass","#efeadf"));
  buildBroadleafBatch(ctx,parent,"well-tree",[
    {x:-20.54,z:90.75,baseY:0.15,h:9.34,crownR:4.63,leanX:-1.33,seed:473},
    {x:-29.84,z:91.13,baseY:0.15,h:10.82,crownR:3.99,leanX:0.92,seed:474},
    {x:-23.47,z:86.21,baseY:0.15,h:8.87,crownR:3.11,leanZ:0.77,seed:475},
    {x:-25.05,z:86.02,baseY:0.15,h:9.21,crownR:3.83,leanX:-0.26,seed:476},
    {x:-28.65,z:86.18,baseY:0.15,h:7.92,crownR:3.41,leanX:0.45,seed:477},
  ],{treeBarkDark:mat("bark","#605240","corridor/old_grey_plaster.png")});
  const stems=[],leaves=[];
  for(const [x,z,h,spread] of [[-28.27,86.54,3.82,0.4],[-21.65,86.51,2.19,0.88],[-34.36,86.95,2.5,0.75]]){
    for(let i=0;i<7;i++){
      const dx=spread*Math.cos(i*2.4),dz=spread*Math.sin(i*2.4),top=h*(0.78+0.22*Math.cos(i));
      stems.push(G.tube([[x+dx*0.12,0.146,z+dz*0.12],[x+dx,top,z+dz]],0.043,{radialSegments:6,tubularSegments:2}));
      leaves.push(makeLeafCardCluster(x+dx,top,z+dz,0.77,0.92,0.77,{cards:9,droop:true}));
    }
  }
  add("canes",mergeGeos(stems),stone);
  add("fronds",mergeGeos(leaves),mat("leaf","#b5bb92","flora/leaf_shrub.png",{alphaMode:"MASK",doubleSided:true}));
}
