// 东圩路北段。204、206 从实训楼北端俯看，519、520 从车库口朝东。
// 只处理路两侧的地块，保留 east-street 的弯道、东门前庭及门楼贴邻两户。
import { fileURLToPath } from "node:url";
import { G, THREE, material } from "../lib/glb.mjs";
import { frontage } from "../lib/north-facade.mjs";
import { buildBroadleafBatch, buildRoyalPalmBatch } from "../lib/flora.mjs";
import { buildScooterBatch, makeVehicleMaterials } from "../lib/vehicles.mjs";

export const REGION = {
  id:"dongxu-north", anchor:[0,0,0], rotationDeg:0,
  siteAlongside:"east-street",
  siteClips:[{node:"campus-edge-greenery",box:[141.8,185,-201.8,-54,-1,16]}],
};

function palette(ctx) {
  const paint=(id,color,file)=>material(ctx,"dx-"+id,{
    color, roughness:.87,
    ...(file?{map:fileURLToPath(new URL("../assets/"+file,import.meta.url)),wrap:"REPEAT"}:{})
  });
  return {
    old:paint("old","#ded7cc","corridor/old_grey_plaster.png"),
    tile:paint("ivory","#e2e2dd","corridor/gate_white_tile.png"),
    brick:paint("brick","#b79a83","central/play_brick_wall.png"),
    tar:paint("tar","#c4c0b7","corridor/roof_concrete_dark.png"),
    clay:paint("clay","#a99a91","canteen/old_clay_tile_roof.jpg"),
    shutter:paint("shutter","#b1b7b1","dorms/shop_shutter.png"),
    paving:paint("paving","#d1ccc2","corridor/concrete_slab.jpg"),
    chalk:paint("chalk","#dad6c9"),pink:paint("pink","#cda894"),
    cement:paint("cement","#99988e"),teal:paint("teal","#3d6866"),
    dark:paint("dark","#373b39"),glass:paint("glass","#405358"),
    frame:paint("frame","#b1b6b2"),rust:paint("rust","#984d3b"),
    blue:paint("blue","#548da9"),sky:paint("sky","#b0c4ca"),
    red:paint("red","#b02d21"),gold:paint("gold","#ecc369"),
    bark:paint("bark","#695545"),soil:paint("soil","#675848"),
    deep:paint("deep","#32492b"),green:paint("green","#527039"),lime:paint("lime","#809953"),
  };
}

// A shared batch for the entire row. Coordinates on each face are measured
// along z (north to south) and out from the facade, even on the opposite side.
function face(f,x0,z0,side) {
  function box(m,z,y,d,w,h,t,options={}) {
    f.put(m,G.box(t,h,w,{x:x0+side*d,y,z:z0+z,...options}));
  }
  function window(M,z,y,w,h,grille=false) {
    box(M.glass,z,y,.033,w,h,.07);
    for(const k of [-1,1]){
      box(M.frame,z+k*w/2,y,.08,.065,h,.07);
      box(M.frame,z,y+k*h/2,.09,w+.12,.07,.08);
    }
    box(M.frame,z,y+.21*h,.091,w,.045,.07);
    box(M.frame,z,y,.092,.05,h,.07);
    box(M.cement,z,y-h/2-.065,.13,w+.29,.11,.32);
    if(grille){
      for(let i=0;i<=10;i++)box(M.dark,z+w*(i/10-.5),y,.29,.022,h+.08,.027);
      for(let k of [-.5,0,.5])box(M.frame,z,y+k*h,.29,w+.09,.044,.05);
      box(M.tar,z,y+h/2+.08,.19,w+.14,.08,.44);
    }
  }
  function ac(M,z,y) {
    box(M.chalk,z,y,.21,.83,.6,.42);
    f.put(M.dark,G.cylinder(.21,.21,.04,{x:x0+.438*side,z:z0+z+.1,y,base:false,rotZ:Math.PI/2,radialSegments:12}));
    for(const k of [-.3,.3]) box(M.dark,z+k,y-.33,.2,.04,.06,.46);
  }
  return {box,window,ac};
}

function sheet(f,m,x,y,z,d,w,slope=.045) {
  f.put(m,G.box(d,.095,w,{x,y,z,rotZ:slope}));
  const count=Math.ceil(w/.44);
  for(let i=0;i<=count;i++)f.put(m,G.box(d,.054,.047,{x,y:y+.064,z:z+w*(i/count-.5),rotZ:slope}));
}

// Lots use explicit north and south limits. Back doors, lean-tos and barred
// windows face the school wall. Roller doors open onto the street.
function shop(f,M,side,[north,south,front,depth,levels,wall,roof,accent,bays]) {
  const w=south-north,z=(north+south)/2,x=front-side*depth/2;
  const h=3.68+3.11*(levels-1),pitch=w/bays;
  const a=face(f,front,z,side),b=face(f,front-side*depth,z,-side);
  a.box(wall,0,h/2,-depth/2,w-.055,h,depth,{uvScale:w/3,uvScaleV:h/3});
  a.box(M.tar,0,h+.045,-depth/2,w,.14,depth+.1,{uvScale:2,uvScaleV:3});
  for(const edge of [-1,1]){
    a.box(wall,edge*(w/2-.095),h+.32,-depth/2,.16,.56,depth);
    a.box(wall,0,h+.32,-depth/2+edge*(depth/2-.07),w,.56,.14);
  }
  a.box(M.cement,0,3.47,.45,w,.18,1.16);
  a.box(accent,0,3.02,.14,w-.15,.68,.19);
  for(let i=0;i<bays;i++){
    const u=(i+.5)*pitch-w/2;
    a.box(i===0 && roof===M.rust?M.dark:M.shutter,u,1.38,.048,pitch-.34,2.59,.115);
    a.box(M.cement,u, .135,.34,pitch-.14,.16,.72);
    if(i===0)b.box(M.dark,u,1.23,.03,1.28,2.35,.085);
    else b.window(M,u,1.93,1.27,1.23);
    for(let j=1;j<levels;j++){
      const y=2.14+3.11*j;
      a.window(M,u,y,Math.min(2.58,pitch-.77),1.79,(j+i+levels)%3===0);
      b.window(M,u+(i===0?.24:-.21),y-.05,Math.min(1.75,pitch-.88),1.55,side===1&&j===1);
      if((i+2*j+levels)%5===0)a.ac(M,u,y-1.28);
      if(side===1 && (j+i)%3===1)b.ac(M,u-.23,y-1.12);
    }
  }
  a.box(M.frame,w/2-.15,h/2,.105,.08,h,.09);
  b.box(M.cement,-w/2+.11,h/2,.06,.17,h,.12);
  if(roof){
    const d=depth*.54,span=w-.38;
    for(const dx of [-.46,.46])for(const dz of [-.47,.47])
      f.box(M.dark,x+dx*d,h+.91,z+span*dz,.073,1.82+dx*d*.045,.073);
    sheet(f,roof,x,h+1.82,z,d,span);
    if(roof===M.blue || roof===M.sky)sheet(f,roof,front+side*.97,3.32,z,2.11,w-.08,-side*.135);
  }else{
    f.box(wall,x-side*depth*.24,h+1.2,z-w*.19,3.12,2.4,w*.43);
    f.box(M.cement,x-side*depth*.24,h+2.45,z-w*.19,3.42,.12,w*.43+.24);
    f.put(M.frame,G.cylinder(.74,.74,1.55,{x:x+side*1.65,y:h+.13,z:z+w*.16,radialSegments:12}));
    for(const y of [.29,.86,1.54]) f.put(M.cement,G.cylinder(.76,.76,.052,{x:x+side*1.65,y:h+y,z:z+w*.16,radialSegments:12}));
  }
}

function schoolSide(f,M) {
  // 206 左下蓝棚、白棚和露砖山墙。车库正对的两户，分别用浅色防盗网和深灰露台。
  for(const lot of [
    [-199,-188.7,154.7,11.8,3,M.old,M.blue,M.cement,3],
    [-188.7,-177.4,155.6,12.7,4,M.brick,M.rust,M.teal,3],
    [-177.4,-167.2,156.7,13.9,3,M.old,M.blue,M.cement,2],
    [-167.1,-160.6,157.4,14.6,4,M.tile,null,M.blue,1],
    [-160.6,-153.5,158.1,15.3,3,M.tile,M.sky,M.rust,2],
    [-153.4,-145.8,158.9,14.47,3,M.old,M.rust,M.cement,2],
    [-145.8,-140.6,158.6,10.6,2,M.tile,null,M.chalk,1],
    [-136.7,-128.3,158,11.8,4,M.brick,null,M.cement,2],
    [-117.6,-111.4,160.7,10.5,4,M.old,M.sky,M.blue,2],
    [-111.4,-105.9,161.2,12.3,3,M.tile,null,M.teal,1],
    [-105.8,-98.55,156.2,10.7,4,M.old,M.blue,M.cement,2],
  ]) shop(f,M,1,lot);

  // Staggered tile eaves in the recess interrupt the taller party walls.
  for(const [x,z,d,w,h] of [[150.9,-123,14,10.36,4.65],[146,-114.9,6.3,6,3.6],[145.6,-109,5.55,5.5,3.32]]){
    f.box(M.old,x,h/2,z,d,h,w);
    const a=.268;
    for(const sign of [-1,1])f.put(M.clay,G.box((d/2+.24)/Math.cos(a),.15,w+.31,{
      x:x+sign*d*.25,y:h+d*.25*Math.tan(a),z,rotZ:-sign*a,uvScale:d/4,uvScaleV:w/2
    }));
    const end=new THREE.Shape([[-d/2,0],[0,d*.5*Math.tan(a)],[d/2,0]].map(p=>new THREE.Vector2(...p)));
    f.put(M.old,G.extrude(end,{x,y:h,z:z-w/2,depth:w}));
    face(f,x+d/2,z,1).window(M,0,2.3,1.66,1.49,true);
  }
  for(const [z,w,d,mat,h] of [[-164,6,1.16,M.blue,2.84],[-157,7,1.12,M.sky,3.06],
    [-152.15,2.65,1.9,M.rust,2.87],[-147.01,2.21,1.9,M.rust,2.87],[-144,3.75,4.64,M.blue,3.05],[-140.2,3.7,3.6,M.sky,2.86],
    [-136,4.4,4.32,M.blue,3.21],[-131.3,4.75,4.13,M.sky,2.97],[-125.1,7.6,2,M.blue,2.88]]){
    f.box(M.old,141.74+d/2,h/2-.11,z,d,h-.22,w-.16);
    sheet(f,mat,141.74+d/2,h,z,d+.12,w,.09);
  }
  // 窄巷深处晾晒的红布、外机、檐下小窗在车库口可见。
  const rear=face(f,144.43,-149.6,-1);
  rear.box(M.dark,0,4.1,.54,6.97,.11,1.35);
  rear.box(M.cement,0,4.5,1.11,7.15,.78,.13);
  rear.box(M.rust,-.49,5.08,1.21,1.13,1.29,.06);
  rear.box(M.frame,0,5.74,1.18,6.9,.04,.04);
  sheet(f,M.sky,143.86,6.26,-149.65,1.51,7.01,.09);
  // 0278、0458、0460 露出的屋顶台阶、北楼方格红窗框和南楼空调。
  const north=face(f,155.4,-92.75,1),south=face(f,155,-62.25,1);
  for(const y of [5,8.3,11.5])for(const z of [-2.55,2.95]){
    for(const k of [-1,1]) {
      north.box(M.rust,z+k*1.23,y,.109,.104,2.03,.075);
      north.box(M.rust,z,y+k*.964,.109,2.5,.1,.075);
    }
  }
  for(const dz of [-5.62,5.62])north.box(M.tile,dz,14.09,-4.45,.18,.57,8.88);
  north.box(M.tile,0,14.09,-.08,11.5,.57,.16);
  sheet(f,M.sky,152.15,16.14,-92.75,5.05,10.65,-.03);
  for(const y of [4.81,8.01])south.ac(M,-4.96,y-.67);
  for(const dz of [-2.9,1.21,4.08])south.box(M.shutter,dz,1.39,.03,2.51,2.6,.12);
  south.box(M.rust,0,10.42,.06,11.46,.38,.22);
}

// 206 的对街。红门左侧连续两层坡瓦房，右侧是后退的二层和分户加盖的平屋面。
function opposite(f,M) {
  // Short staggered runs follow the curb instead of cutting into the sidewalk.
  const terrace=(front,start,bays,pitched)=>{
    const pitch=4.17,w=pitch*bays,z=start+w/2;
    const a=face(f,front,z,-1);
    a.box(pitched?M.chalk:M.old,0,3.38,-4.64,w,6.76,9.28,{uvScale:w/4,uvScaleV:2});
    a.box(M.cement,0,3.56,.98,w,.19,2.24);
    a.box(M.old,0,3.61,2.12,w,.4,.22,{uvScale:w/3,uvScaleV:.22});
    for(let j=0;j<bays;j++){
      const u=(j+.5)*pitch-w/2;
      a.box(M.cement,u-pitch/2,1.78,.075,.21,3.56,.28);
      if(j%4===2||j===bays-1){
        a.box(M.rust,u+1.16,1.37,.06,1.14,2.51,.14);
        a.window(M,u-.78,1.91,1.63,1.35,true);
      }else a.box(M.shutter,u,1.47,.055,pitch-.37,2.78,.14);
      a.box(j%3?M.dark:M.rust,u-1.19,4.79,.045,1.03,2.25,.12);
      a.window(M,u+.72,5.24,1.71,1.41);
      if(j%3===1)a.ac(M,u+.84,4.09);
      if(pitched){
        a.box(M.chalk,u-pitch/2,5.03,1.99,.18,2.86,.18);
        a.box(M.frame,u,4.42,2.11,pitch,.063,.07);
        for(let k=0;k<10;k++)a.box(M.frame,u-pitch/2+k*pitch/10,4.1,2.11,.026,.65,.032);
      }else {
        const ext=[2.15,3.16,2.76,2.92][j%4];
        a.box(M.old,u,1.69,ext/2,pitch-.03,3.37,ext,{uvScale:1,uvScaleV:1.3});
        a.box(j===3?M.teal:M.shutter,u,1.48,ext+.03,pitch-.34,2.84,.095);
        sheet(f,j===1?M.sky:M.tar,front-ext/2,3.58,z+u,ext+.49,pitch-.03,.07);
        if(j%3===1)a.box(M.blue,u+.58,5.22,.18,1.97,1.74,.07);
      }
    }
    if(pitched){
      const rise=1.62,run=6.33;
      for(const k of [-1,1])f.put(M.clay,G.box(Math.hypot(run,rise),.17,w+.14,{
        x:front+3.51+k*run/2,y:7.27,z,rotZ:-k*Math.atan(rise/run),uvScale:3,uvScaleV:w/2.15}));
      a.box(M.dark,0,8.13,-3.51,w+.3,.17,.25);
      const gable=new THREE.Shape([[-5.21,0],[0,1.34],[5.21,0]].map(p=>new THREE.Vector2(...p)));
      for(const k of [-1,1])f.put(M.old,G.extrude(gable,{x:front+3.51,y:6.72,z:z+k*(w/2-.12),depth:.12}));
    }else{
      a.box(M.tar,0,6.84,-4.12,w+.21,.18,10.55,{uvScale:w/4,uvScaleV:3});
      a.box(M.old,0,7.16,.76,w,.6,.25,{uvScale:w/3,uvScaleV:.23});
      a.box(M.cement,0,7.49,.76,w,.087,.36);
      a.box(M.old,1,7.91,-6.37,4.32,2.12,3.22);
      a.box(M.tar,1,9.03,-6.37,4.65,.15,3.52);
    }
  };
  terrace(179.2,-198,6,true);
  terrace(181.51,-172.98,7,true);
  terrace(185.65,-136.1,8,false);
  const gate=face(f,181.72,-139.93,-1);
  for(const k of [-1,1]){
    gate.box(M.red,k*3.15,1.93,0,.49,3.85,.52);
    gate.box(M.cement,k*3.15,.36,0,.72,.71,.74);
    gate.box(M.gold,k*3.15,2.06,.273,.109,2.43,.035);
    gate.box(M.red,k*3.15,3.74,0,.72,.18,.74);
  }
  gate.box(M.red,0,3.54,0,6.62,.88,.44);
  gate.box(M.gold,0,3.99,0,6.84,.074,.56);
  // Only the colour of the banner is reliable. No invented shop names.
  for(const [j,mat] of [M.blue,M.red,M.gold,M.teal,M.red,M.sky,M.gold].entries()){
    const z=-142.65+j*.92;
    f.rod(M.frame,[181.75,4,z],[181.75,4.98,z],.025);
    f.box(mat,182,4.67,z,.52,.56,.03);
  }
  for(const lot of [
    [-102.7,-94.3,186.1,11.6,3,M.tile,M.sky,M.red,2],
    [-94.3,-86.5,186.32,12,3,M.pink,null,M.teal,2],
    [-86.5,-80.8,186.25,9.8,2,M.old,M.rust,M.chalk,1],
    [-80.6,-72.75,186.9,12.78,4,M.old,null,M.cement,2],
    [-72.6,-65.5,185.9,13.4,4,M.tile,M.blue,M.blue,2],
    [-65.5,-55.2,184.29,14.8,3,M.brick,null,M.teal,3]
  ])shop(f,M,-1,lot);
  const sign=face(f,186.1,-98.5,-1);
  sign.box(M.red,0,6.83,.51,7.81,1.09,.28);
  sign.box(M.chalk,0,7.42,.51,7.94,.088,.4);
}

// 0443/0451/0455: palms and apartments in the yard beyond the tiled wing.
// Use only the visible massing, white gables and recessed window bands here.
function courtyard(f,M){
  function block(x,z,w,d,levels,mat,bays,balconies){
    const h=levels*3.05;
    f.box(mat,x+d/2,h/2,z,d,h,w);
    f.box(M.tar,x+d/2,h+.04,z,d+.15,.13,w+.15);
    f.box(mat,x+.12,h+.36,z,.24,.68,w);
    f.box(mat,x+d*.65,h+1.24,z-w*.27,d*.46,2.48,w*.27);
    const a=face(f,x,z,-1);
    for(let i=0;i<bays;i++){
      const u=w*((i+.5)/bays-.5);
      const balcony=balconies && i%2===0;
      for(let j=0;j<levels;j++){
        const y=j*3.05;
        a.box(j%4===2?M.dark:M.glass,u,y+1.68,.04,w/bays*.62,1.62,.10);
        a.box(M.frame,u,y+1.68,.11,.074,1.62,.06);
        if(balcony) {
          a.box(M.chalk,u,y+.13,.61,w/bays,.18,1.38);
          a.box(M.frame,u,y+.61,1.23,w/bays,.84,.1);
          a.box(M.dark,u,y+1.08,1.23,w/bays,.06,.12);
        }
      }
      if(balcony)a.box(M.chalk,u-w/(bays*2),h/2,.58,.19,h,1.31);
    }
  }
  block(205,-172,42,12.1,5,M.chalk,11,false);
  block(208,-109.5,32,10.4,6,M.chalk,9,true);
  block(228,-131.3,21,14.82,11,M.pink,6,true);
  block(232,-105.8,24,15.12,11,M.chalk,7,true);
  block(222,-73.1,18.7,14.4,11,M.pink,5,true);
  block(203,-82.8,13.7,10.4,4,M.old,4,false);
  block(203,-65.4,17.2,11.9,5,M.tile,4,true);
  sheet(f,M.blue,213,3.1,-135,6.7,12.6);
  for(const x of [210,216])for(const z of [-140.8,-135,-129.2])f.box(M.dark,x,1.53,z,.105,3.06,.105);
}

function street(f,M) {
  function slab(m,coords,y,bottom){
    const shape=new THREE.Shape(coords.map(p=>new THREE.Vector2(...p)));
    const geo=G.prism(shape,y-bottom,{y:bottom});
    const {position:p,uv}=geo.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/5,p.getZ(i)/5);
    f.put(m,geo);
  }
  // Each side meets its existing strip of grey pavers at y=.03.
  slab(M.paving,[[142,-199],[159.83,-199],[170.08,-80.85],[166.19,-82.96],
    [166.19,-94],[154.5,-94],[154.5,-98.45],[144.6,-98.45],[144.6,-105.85],[141.68,-105.85]],.031,-.24);
  slab(M.paving,[[166.19,-72.42],[169.76,-74.82],[165.84,-55],[155,-55],[155,-60.98],[166.19,-60.98]],.037,-.22);
  slab(M.paving,[[172,-200],[182.37,-80.28],[182.44,-78],[182.03,-74.07],
    [178.08,-55],[249,-55],[249,-200]],.032,-.96);
  // 206 中线在电缆下方，路口没有斑马线。
  for(const [x0,z0,x1,z1] of [[165.89,-199.8,176.21,-80.6],[176.21,-80.6,176.05,-74.65],[176.05,-74.65,172.04,-55]]){
    const len=Math.hypot(x1-x0,z1-z0);
    f.box(M.chalk,(x0+x1)/2,.057,(z0+z1)/2,.093,.009,len,Math.atan2(x1-x0,z1-z0));
  }
  const poles=[[159.2,-194],[161.97,-161.8],[164.61,-130.5],[167.51,-97.7],[166.9,-59]];
  for(const [x,z] of poles){
    f.put(M.cement,G.cylinder(.096,.19,9.95,{x,y:.028,z,radialSegments:10}));
    for(const y of [6.67,9.51]){
      f.box(M.dark,x,y,z,1.88,.082,.085);
      for(const dx of [-.71,0,.71])f.put(M.chalk,G.cylinder(.054,.07,.16,{x:x+dx,y,z,radialSegments:7}));
    }
  }
  function span(a,b,y,offset,sag,endHeight=y){
    f.put(M.dark,G.tube([[a[0]+offset,y,a[1]],[(a[0]+b[0])/2+offset,(y+endHeight)/2-sag,(a[1]+b[1])/2],
      [b[0]+offset,endHeight,b[1]]],.027,{radialSegments:5,tubularSegments:12}));
  }
  for(let i=1;i<poles.length;i++)for(const k of [-.71,0,.71])
    span(poles[i-1],poles[i],9.68,k,.62+.12*k);
  for(let i=1;i<4;i++)span(poles[i-1],poles[i],6.83,0,.46);
  // Terminate the four existing gate spans on the two end poles.
  for(const [x,y] of [[158.6,13.8],[159.4,14.4],[160.2,13.2],[162.5,6.22]]){
    for(const [z,p] of [[-95.5,poles[3]],[-59.5,poles[4]]])span([x,z],p,y,0,.18,y>10?9.68:6.83);
  }
}

// 206 的两辆靠边轿车和树下电动车只作尺度参照，不固定路中行驶车辆。
function parking(ctx,root,f,M) {
  const v=makeVehicleMaterials(ctx,"dx-parking");
  buildScooterBatch(ctx,root,"dx-scooters",[
    [181.85,-114.5,1.84,"grey"],[182.16,-113.38,1.44,"red"],
    [164.1,-123,-1.22,"blue"],[164.29,-121.73,-1.52,"grey"],
    [158.67,-65.5,1.18,"red"],[159.21,-64.36,1.29,"blue"]
  ].map(([x,z,rotY,color],i)=>({x,z,y:.04,rotY,color,box:i%2===1})),v);
  for(const [x,z,rot,body] of [[178.1,-147.21,.084,v.bodyWhite],[177.53,-154.04,.105,M.dark]]){
    const car=frontage(ctx,root,"dx-parked-"+Math.abs(Math.round(z)),{x,z,y:.042,rot});
    car.box(body,0,.59,0,1.79,.55,4.45);
    car.box(M.glass,0,1.12,-.13,1.57,.53,2.04);
    car.box(body,0,1.412,-.13,1.59,.085,2.14);
    for(const k of [-1,1]){
      const dz=k===1?.72:.47;
      car.put(M.glass,G.box(1.58,.06,Math.hypot(dz,.54),{
        y:1.12,z:-.13+k*(1.02+dz/2),rotX:k*Math.atan2(.54,dz)}));
      car.box(body,k*.79,1.11,-.23,.052,.56,.084);
      car.box(body,k*.94,.99,.84,.18,.115,.18);
      car.box(M.red,k*.61,.71,-2.235,.47,.16,.04);
      car.box(v.bodyWhite,k*.61,.73,2.235,.45,.13,.04);
      for(const offset of [-1.4,1.4]){
        car.put(v.tire,G.cylinder(.33,.33,.21,{x:k*.849,y:.33,z:offset,base:false,rotZ:Math.PI/2,radialSegments:16}));
        car.put(v.metal,G.cylinder(.2,.2,.042,{x:k*.955,y:.33,z:offset,base:false,rotZ:Math.PI/2,radialSegments:12}));
      }
    }
    car.flush();
  }
}

function vegetation(ctx,root,f,M) {
  const trees=[
    [146.1,-138.45,9.39,2.19,.44,-.21],
    [142.25,-150.47,5.59,1.58,-.31,.36],
    [163.32,-126.13,12.1,5.06,-.38,.57],
    [165.71,-104.7,8.84,2.72,.31,.45],
    [179.95,-129.78,7.04,2.46,-.14,.45],
    [181.64,-117.83,8.36,3.52,-.45,.21],
    [182.4,-110.27,7.35,2.39,.44,-.16],
    [182.98,-95.05,5.68,1.92,.14,-.22],
    [197.89,-162.73,10.11,3.4,.31,.62],
    [199.46,-147.9,11.26,4.11,-.61,.31],
    [202.68,-133.74,9.07,3.52,.57,.35],
    [201.57,-104.73,12.28,4.53,-.61,.49],
    [203.24,-92.51,10.46,3.49,.21,-.13],
    [214.75,-85.4,11.12,4.09,.81,.37],
  ].map(([x,z,h,crownR,leanX,leanZ],i)=>({x,z,h,crownR,leanX,leanZ,baseY:.035,seed:13012+37*i}));
  for(const {x,z,crownR} of trees.slice(2,8)){
    const r=.39+.13*crownR;
    f.box(M.soil,x,.044,z,2*r,.03,2*r);
    for(const k of [-1,1]){
      f.box(M.cement,x+k*r,.106,z,.13,.15,2*r);
      f.box(M.cement,x,.106,z+k*r,2*r+.13,.15,.13);
    }
  }
  buildBroadleafBatch(ctx,root,"dx-broadleaf",trees,{treeBarkDark:M.bark});
  const palms=[
    [195.8,-178.2,11.2,.31,-.15],[196.4,-168.3,13.3,.43,-.27],
    [196.67,-156.1,12.47,-.15,.32],[197.7,-151.7,14.01,.26,.17],
    [201.13,-145.8,13.71,.24,-.33],[202.69,-129.32,12.67,-.41,.25],
    [201.3,-120.68,12.94,.16,-.36],[201.71,-113.8,11.92,-.52,.12]
  ].map(([x,z,h,leanX,leanZ],i)=>({x,z,h,leanX,leanZ,r:.26+h*.004,baseY:.03,seed:13532+19*i}));
  buildRoyalPalmBatch(ctx,root,"dx-royal",palms,{palmBark:M.cement,palmCrownshaft:M.green,
    palmLeafLight:M.lime,palmLeafMid:M.green,palmLeafDark:M.deep});
}

export function build(doc,ctx,root) {
  const M=palette(ctx),f=frontage(ctx,root,"dongxu");
  schoolSide(f,M);
  opposite(f,M);
  courtyard(f,M);
  street(f,M);
  parking(ctx,root,f,M);
  vegetation(ctx,root,f,M);
  f.flush();
}
