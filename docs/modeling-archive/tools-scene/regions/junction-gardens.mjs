// Planting and shared edges that cross the boundaries of surveyed regions.
import {fileURLToPath} from "node:url";
import {G, THREE, addPart, group, material} from "../lib/glb.mjs";
import {makeRng, mergeGeos, organicFoliageGeo, buildShrubBatch, buildBroadleafBatch} from "../lib/flora.mjs";
import {buildCycad} from "./east-corridor.mjs";

export const REGION={
  id:"junction-gardens", anchor:[0,0,0], rotationDeg:0, siteAlongside:"east-street",
  siteClips:[
    // Only the fragments of the legacy palm batch between earlier cuts.
    {node:"planting",box:[-129,-95,-91,-53.9,-1,22]},
    {node:"campus-edge-greenery",box:[-266,-112,134,151,-1,22]},
    {node:"campus-edge-greenery",box:[-112,-46,103,177,-1,22]},
  ],
};

export function build(doc,ctx,root){
  const texture=path=>fileURLToPath(new URL("../assets/"+path,import.meta.url));
  const paint=(id,color,map)=>material(ctx,"garden-"+id,{color,roughness:.95,
    ...(map?{map:texture(map),wrap:"REPEAT"}:{})});
  const grass=paint("grass","#b4cc9a","lake/woodland_grass.png");
  const concrete=paint("slabs","#e6e3db","corridor/concrete_slab.jpg");
  const kerb=paint("stone","#bcbcb0"), bark=paint("bark","#665341");
  const greens=["#bedfbd","#d8ebbb","#f2f8ba"].map((col,i)=>paint("foliage-"+i,col,"photo-tex/hedge_leaf.jpg"));
  const random=makeRng(314862);
  function surface(name,points,top,mat,repeat=5){
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,z)));
    const geo=G.prism(shape,top+.14,{y:-.14});
    const {position:p,uv}=geo.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/repeat,p.getZ(i)/repeat);
    addPart(ctx,root,name,geo,mat);
  }
  const lawn=(id,poly,y=.14)=>surface("garden-lawn-"+id,poly,y,grass,6.3);
  const edges=[],trees=[],shrubs=[],masses=greens.map(()=>[]);
  function rim(points,y=.185){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i];
      edges.push(G.box(Math.hypot(u-x,v-z)+.015,.134,.132,
        {x:(x+u)/2,y:y-.067,z:(z+v)/2,rotY:Math.atan2(z-v,u-x)}));
    }
  }
  function tree(x,z,h,crownR,leanX=0,leanZ=0){
    trees.push({x,z,h,crownR,leanX,leanZ,seed:28137+trees.length*137,baseY:.075});
  }
  function bush(x,z,r,h=.9,clipped=false){
    const seed=5617+shrubs.length*83;
    const g=organicFoliageGeo(r,{x,y:.12+h*.41,z,scaleY:h*(clipped ? .89 : .64)/r,
      scaleZ:.89+random()*.24,amp:clipped ? .09 : .22,seed,detail:2});
    const {position:p,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      if(clipped)p.setY(i,Math.min(p.getY(i),.1+h+random()*.045));
      // Crop the leaf area, avoiding the fence and soil in the source.
      uv.setXY(i,.778+.18*Math.cos(uv.getX(i)*19+seed),.251+.083*Math.cos(uv.getY(i)*12));
    }
    if(clipped)g.computeVertexNormals();
    masses[clipped?0:Math.floor(random()*3)].push(g);
    shrubs.push({x,z,r:r*1.06,seed,y:.135+h*.14,hScale:h*.86/r});
  }
  // Interleave crowns, understory and ground cover. Keep the row ends clear.
  function copse(a,b,width,spacing,high=11){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const at=(s,t)=>[a[0]+(dx*s-dz*t)/len,a[1]+(dz*s+dx*t)/len];
    for(let s=1.1;s<len-.4;s+=spacing*(.77+.48*random())){
      const h=high*(.68+.46*random());
      tree(...at(s,(random()-.5)*width*.56),h,h*(.31+.11*random()),random()*1.8-.9,random()*1.4-.7);
    }
    for(let s=.5;s<len;s+=.59+random()*.71){
      bush(...at(s,(random()-.5)*width*.58),.74+random()*.67,.65+random()*1.36);
      if(random()<.47)bush(...at(s,(random()-.5)*width*.9),.4+random()*.53,.43+random()*.52);
    }
  }

  // DJI_0317 and 0458. The opening faces the straight of the track. Match
  // the inside edge of both planting beds to the outside of the red arc.
  const arc=(z,r=43.5)=>48.5+Math.sqrt(Math.max(0,r*r-(z+84)**2));
  function bend(a,b){
    const start=Math.asin((a+84)/43.5),end=Math.asin((b+84)/43.5);
    return Array.from({length:29},(_,i)=>{
      const t=start+(end-start)*i/28;
      return [48.5+43.5*Math.cos(t),-84+43.5*Math.sin(t)];
    });
  }
  const north=-47.7,south=-45.1;
  lawn("cradle",[...bend(-67.5,north),[90.2,north],[90.2,-52],[93.2,-52],[93.2,-67.5]]);
  surface("track-garden-walk",[...bend(north,south),[90.2,south],[90.2,north]],.128,concrete,2.62);
  lawn("court",[...bend(south,-40.5),[80.6,-40.5],[80.6,-44],[90.2,-44],[90.2,south]]);
  rim([[arc(north),north],[90.15,north]]);
  rim([[arc(south),south],[90.15,south]]);
  rim([[93.16,-67.45],[93.16,-52],[90.2,-52],[90.2,north]]);
  function clippedRow(x0,x1,z){
    const n=Math.ceil((x1-x0)/.65);
    for(let i=0;i<=n;i++)bush(x0+(x1-x0)*i/n,z,.56+random()*.1,.83,true);
  }
  clippedRow(arc(north)+1.95,89.44,north-.72);
  clippedRow(arc(south)+.62,89.48,south+.69);
  for(let t=.414;t<.931;t+=.015){
    bush(48.5+44.82*Math.cos(t),-84+44.82*Math.sin(t),.59,.78,true);
  }
  for(let z=-43.3;z<-11.45;z+=.56)bush(81.32,z,.56,.91,true);
  for(const t of [[85.2,-55.26,10.4,4.18,-1.23,.32],[80.51,-51.09,12.7,4.61,-.81,-.83],
    [88.78,-50.33,8.3,3.3,.36,.24],[76.52,-42.37,6.14,2.47,.5,-.52],
    [91.52,-56.7,7.64,2.82,-.37,.51]])tree(...t);
  buildCycad(ctx,group(ctx,"cradle-cycad",root),90,-62,.14,{cycadBark:bark,cycadLeaf:paint("frond","#527935")});
  for(const [x,z,r,h] of [[91.6,-59.6,.84,.72],[88,-54.3,1.05,1.25],[86.65,-54.57,.8,.75],
    [87.25,-53.61,.66,.64],[78.5,-49.7,.84,.8],[92,-64,.67,.6],[84,-52,.82,.7]])bush(x,z,r,h);

  // The west side of this garden is the top of the lakeside ramp. Leave
  // a continuous east-west walk to the outdoor equipment and library.
  surface("teacher-crossing",[[-124.08,-61.35],[-122,-59.35],[-98.2,-59.35],[-95.5,-61.9],
    [-95.5,-54.5],[-124.08,-54.5]],.125,concrete);
  surface("teacher-spur",[[-95.5,-90.28],[-92.6,-91.3],[-92.6,-54.5],[-95.5,-54.5]],.114,concrete);
  const grove=[[-124.08,-77.05],[-95.5,-87.08],[-95.5,-61.9],[-98.2,-59.35],[-122,-59.35],[-124.08,-61.35]];
  lawn("teacher",grove);
  lawn("library",[[-189,-56.5],[-128.6,-78.68],[-129.11,-57.75],[-189,-49.89]],.109);
  rim([...grove.slice(1),grove[0]]);
  copse([-122,-74.85],[-97,-83.9],3.8,5.7,12.75);
  copse([-121,-61.63],[-98,-61.88],3.15,6.28,9.5);
  copse([-99,-65],[-101,-79],3.6,5.6,11);
  tree(-115.8,-69.26,12.3,4.69,-1.1,.31);
  tree(-107.7,-70.4,8.66,3.53,.81,1.03);
  for(let i=0;i<23;i++){
    const a=i*2.4,r=Math.sqrt(random());
    bush(-116.2+3.85*r*Math.cos(a),-69.23+2.3*r*Math.sin(a),.62+random()*.7,.54+random()*.86);
  }
  for(let i=0;i<10;i++)bush(-115.3+i*1.01,-53.57+random()*.31,.6,.56+random()*.29);

  // From the south arcade, keep the 4th dorm entrance and cycle shed clear.
  const dorm=[[14.34,141.1],[34.6,141.1],[36.4,143],[36.4,156],[43.5,160],[77,161],
    [86,172],[36,176],[32.6,172.35],[17.1,172.35],[14.34,169.1]];
  lawn("dorm",dorm);
  rim([dorm[8],dorm[9],dorm[10],dorm[0],dorm[1]]);
  copse([16.4,142.6],[16.5,170.5],3.4,4.7,10.6);
  copse([22.2,170.5],[22.3,143],5.1,5.5,14.7);
  copse([29.7,142.6],[30.7,171.2],5,4.4,12.4);
  copse([34.1,164],[77,167],6.2,5.3,12.3);
  copse([37,172.7],[64,170.8],3.7,6.4,9);
  for(let z=142;z<169;z+=.85)bush(15.21,z,.79,1.23,true);

  // Red-tile boundary wall, then the short lanes and gardens behind it.
  lawn("wall",[[-112.5,103.3],[-98,102.4],[-56.1,102.4],[-56.1,107.8],[-106.5,107.8],
    [-106.5,130.98],[-112.5,131]]);
  copse([-109,105.95],[-58.3,105.52],3.22,5.36,12.7);
  copse([-109.7,109.1],[-109.55,130.6],3.24,6.53,11.5);
  lawn("lane",[[-96,134],[-50,134],[-50,162],[-54,162],[-54,136],[-94,136]]);
  copse([-93,135],[-53,135],1.56,7.72,7.6);
  copse([-52,137],[-52,161],2.37,6.44,9.4);
  lawn("corner",[[-90,137.5],[-78,137.5],[-78,148.2],[-64,149],[-64,162],
    [-50,162],[-50,170],[-45.3,171],[-45.3,179],[-52,177.1]]);
  copse([-86,140.5],[-53,174],2.21,4.82,9.6);

  // South bank occupies the strip between the stone wall and the sidewalk.
  lawn("waterfront",[[-195.8,139.6],[-177,136.3],[-155,132.8],[-132,131.9],[-112.5,131],
    [-112.5,135.3],[-156,137.95],[-195.8,143.8]],.092);
  copse([-194.2,141.26],[-155.2,135.56],2.62,5.41,10.4);
  copse([-154,135.54],[-113.1,133.31],2.37,5.32,9.2);
  lawn("west",[[-263,135.3],[-245,135.3],[-245,146.75],[-259,146.75]]);
  lawn("service",[[-212.3,135],[-206.7,131.7],[-195.8,131.7],[-195.8,143.8],[-212.3,146.52]]);
  copse([-258.5,140.2],[-246,141.4],6.5,4.4,12.6);
  copse([-210.4,138.2],[-197.55,137.2],5.7,4.3,11.6);
  copse([-211.2,144.15],[-197.4,142],2.05,4.7,8.5);
  copse([-245.9,136.37],[-212.5,136.34],1.14,6.6,8.4);

  addPart(ctx,root,"garden-coping",mergeGeos(edges),kerb);
  masses.forEach((geos,i)=>addPart(ctx,root,"garden-shrub-core-"+i,mergeGeos(geos),greens[i]));
  buildShrubBatch(ctx,root,"garden-shrub",shrubs,{});
  buildBroadleafBatch(ctx,root,"garden-broadleaf",trees,{treeBarkDark:bark});
}
