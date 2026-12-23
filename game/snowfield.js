import {sunDir,clearDay} from './solstice.js'
import {airTime} from './breeze.js'
import {cameraPosition} from 'three/tsl'
import {groveField} from './soil.js'
import {traceWall,shoreDistances,iceFinish,roadSnow} from './winter-routes.js'
import * as T from 'three/webgpu'
import {Fn,If,struct,diffuseColor,positionLocal,positionWorld,normalWorldGeometry,normalViewGeometry,materialMetalness,materialRoughness,
  attribute,materialEmissive,texture,uv as leafUV,vec2,vec3,mix,sin,float} from 'three/tsl'
import {pitchFinish} from './pitch-snow.js'
import {trainingGlass,southCurtain} from './training-glass.js'
import {campusGlass,glassProfile} from './campus-glass.js'
import {isLampGlow} from './campus-materials.js'
import {greeting} from './garlands.js'
import {grass,roads,foliage} from './world.js'
import {paintedLine} from './weathering.js'

// World-space precipitation atlas. Project the actual dequantized triangles,
// not the mesh bounds. Canopies are porous and never seal the space below.
const span=512
export function surfaceKind(name){
  if(name==='lake-water')return 'lake'
  if(/hedge|shrub|bush|croton/.test(name))return 'bush'
  if(foliage.test(name)||/palm.*green|leaflet|needles/.test(name))return 'leaf'
  if(grass.test(name)||/soil|turf|field|track(?!-rail)|sport-|terrain|court-(?:green|red)/.test(name))return 'field'
  if(/curb|parapet|roof|coping|rail/.test(name))return 'ledge'
  if(roads.test(name)||paintedLine.test(name)||/step|walkway|bridge-deck|plaza|pavement|road-|path-|ground-.*line/.test(name))return 'path'
  return 'ledge'
}
// Reduce the same topmost triangles used by the snow solver. RG stores
// track and grass coverage, B elevated masonry, A tree shelter. Mips
// integrate the wider patch of ground seen by receivers higher up a wall.
function bounceMap(size,top,crown,ground){
  const step=Math.max(1,Math.floor(size/1024)),n=Math.ceil(size/step)
  const pixels=new Uint8Array(n*n*4)
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    let red=0,green=0,building=0,tree=0
    for(let j=z*step;j<(z+1)*step;j++)for(let i=x*step;i<(x+1)*step;i++){
      if(i>=size||j>=size)continue
      const k=i+j*size
      if(top[k]>3)building++
      else if(ground[k]===1)red++
      else if(ground[k]===2)green++
      if(crown[k]>20)tree++
    }
    const k=(x+z*n)*4,f=255/(step*step)
    pixels[k]=Math.round(red*f)
    pixels[k+1]=Math.round(green*f)
    pixels[k+2]=Math.round(building*f)
    pixels[k+3]=Math.round(tree*f)
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

function reflectedDaylight(map,p){
  return Fn(()=>{
    const out=vec3(0).toVar()
    If(clearDay.greaterThan(.01),()=>{
      const facing=normalWorldGeometry.xz
      const reach=p.y.max(0).mul(.56).add(1.4).min(9)
      const patch=p.xz.add(vec2(308,248)).add(facing.mul(reach))
      const level=reach.mul(map.image.width/span).log2().max(0)
      const near=texture(map,patch.div(span)).level(level)
      const far=texture(map,patch.add(facing.mul(4)).div(span)).level(level.add(1.55))
      const terrain=mix(near,far,.32)
      const wall=normalWorldGeometry.y.abs().oneMinus()
      const falloff=p.y.smoothstep(.2,9).oneMinus().mul(wall)
      const ground=vec3(.108,.021,.012).mul(terrain.r).add(vec3(.034,.084,.012).mul(terrain.g))
      const bounce=ground.mul(falloff).mul(terrain.a.mul(-.61).add(1))
      const opposite=vec3(.092,.077,.057).mul(far.b).mul(wall).mul(p.y.smoothstep(6,20).oneMinus())
      out.assign(bounce.add(opposite).mul(clearDay))
    })
    return out
  })()
}

export function snowAtlas(size=4096){
  const scale=size/span,count=size*size
  const top=new Float32Array(count).fill(-8),crown=new Uint8Array(count)
  const ground=new Uint8Array(count)
  const type=new Uint8Array(count),water=new Uint8Array(count)
  const bounds=[size,size,-1,-1],cuts=new Set()
  function sample(p,idx,name,solid){
    // Thin branches intercept some snow like leaves. Rasterizing them
    // as roofs cuts hard, stair-stepped spokes into the snow below.
    const kind=surfaceKind(name)
    const leaf=kind==='leaf'||kind==='bush'||/(?:^|-)(?:bark|trunk|branches)(?:-|$)/.test(name)
    if(!solid&&!leaf&&kind!=='field')return
    const wall=/^lake-(brick-rev|rubble|concrete|stone-)/.test(name)
    const tint=name==='spt-track-rubber'?1:grass.test(name)||/turf/.test(name)?2:0
    const code=kind==='lake'?2:kind==='path'?1:0
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3
      if(wall)traceWall(p,a,b,c,size,cuts)
      const x=(p[a]+308)*scale-.5,z=(p[a+2]+248)*scale-.5
      const u=(p[b]-p[a])*scale,v=(p[b+2]-p[a+2])*scale
      const s=(p[c]-p[a])*scale,t=(p[c+2]-p[a+2])*scale
      const det=u*t-s*v
      if(Math.abs(det)<.0001)continue
      const x0=Math.max(0,Math.ceil(x+Math.min(0,u,s))),x1=Math.min(size-1,Math.floor(x+Math.max(0,u,s)))
      if(x1<x0)continue
      const z0=Math.max(0,Math.ceil(z+Math.min(0,v,t))),z1=Math.min(size-1,Math.floor(z+Math.max(0,v,t)))
      for(let j=z0;j<=z1;j++)for(let k=x0;k<=x1;k++){
        const f=((k-x)*t-(j-z)*s)/det,g=((j-z)*u-(k-x)*v)/det
        if(f<-.00001||g<-.00001||f+g>1.00001)continue
        const h=p[a+1]+f*(p[b+1]-p[a+1])+g*(p[c+1]-p[a+1]),at=k+j*size
        if(code===2){
          water[at]=255
          bounds[0]=Math.min(bounds[0],k)
          bounds[1]=Math.min(bounds[1],j)
          bounds[2]=Math.max(bounds[2],k)
          bounds[3]=Math.max(bounds[3],j)
        }
        if(leaf)crown[at]=Math.max(crown[at],Math.min(255,Math.round(h*8)))
        else if(h>top[at]){top[at]=h;type[at]=code;ground[at]=tint}
      }
    }
  }
  function finish(){
    // Chamfer distance from the nearest bank or pavement break in metres.
    const packed=new Uint8Array(count*4)
    for(let pass=0;pass<2;pass++){
      const d=pass?-1:1
      for(let i=pass?count-1:0;i>=0&&i<count;i+=d){
        if(!type[i])continue
        const row=i-size*d
        const cost=(j,w)=>type[j]===type[i]&&Math.abs(top[i]-top[j])<.105?packed[4*j+2]+w:w
        packed[4*i+2]=Math.min(pass?packed[4*i+2]:255,cost(i-d,4),cost(row,4),cost(row-d,6),cost(row+d,6))
      }
    }
    for(let i=0;i<count;i++){
      const h=Math.round((top[i]+8)*512)
      packed[i*4]=h>>8
      packed[i*4+1]=h&255
      packed[i*4+3]=crown[i]
    }
    const atlas=new T.DataTexture(packed,size,size)
    atlas.needsUpdate=true
    for(const at of cuts)water[at]=0
    atlas.bounce=bounceMap(size,top,crown,ground)
    atlas.shore=shoreDistances(water,size,bounds)
    return atlas
  }
  return {sample,finish}
}

// A separate filtered exposure for the perimeter paving. Thin overhead
// members block vertical samples but allow windblown snow to fill underneath.
export function vergeMap(atlas){
  const {data,width}=atlas.image,n=width/4,scale=width/512
  const map=new Uint8Array(2*n*n)
  for(let j=0;j<n;j++)for(let i=0;i<2*n;i++){
    const x=i/scale-128,z=j/scale-148
    if(Math.abs(Math.hypot(Math.max(0,Math.abs(x-3.5)-45),z+84)-43.5)>11)continue
    const k=i+180*scale+(j+100*scale)*width
    let count=0
    for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){
      const p=(k+u+v*width)*4
      if(data[p]*256+data[p+1]<8.45*512)count++
    }
    map[i+2*n*j]=Math.round(T.MathUtils.smoothstep(count,3,18)*255)
  }
  const tex=new T.DataTexture(map,2*n,n,T.RedFormat)
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}

const SnowData=struct({color:'vec3',weight:'float',melt:'float',rough:'float',meltRough:'float'},'SnowData')
const LakeSnowData=struct({color:'vec3',weight:'float',rough:'float',reflection:'float',normal:'vec3'},'LakeSnowData')

export function fieldNodes(atlas,noise,state,light,routes,world,quality){
  const p=positionWorld,xz=p.xz,up=normalWorldGeometry.y
  const lite=quality?.shaderTier==='lite'||quality?.id==='low'
  const lowMed=lite||quality?.id==='medium'
  const uv=xz.add(p.y.mul(vec2(.21,.45)))
  const {snow,night,windows,radiance}=state
  const vergeTex=lite?null:vergeMap(atlas)
  const message=greeting()
  const reflected=lite?null:reflectedDaylight(atlas.bounce,p)
  const sampleHeight=()=>{
    const cell=texture(atlas,xz.add(vec2(308,248)).div(span))
    return cell.r.mul(256).add(cell.g).mul(255/512).sub(8)
  }
  const coated=new WeakSet()
  function coat(m,kind){
    if(coated.has(m))return
    coated.add(m)
    radiance.attach(m)
    const leaf=['leaf','spray','bush','twig','cycad','palm','pine'].includes(kind),road=kind==='path',lake=kind==='lake'
    const isTrackGrass=m.name==='spt-track-grass',isTrackRubber=m.name==='spt-track-rubber'
    if(leaf&&(kind==='twig'||m.name==='新梢')){
      const flex=attribute('flex','float')
      m.positionNode=(m.positionNode??positionLocal).add(vec3(0,flex.mul(snow).mul(-.042),0))
    }else if(leaf&&kind==='cycad'){
      const flex=attribute('bend','float')
      m.positionNode=m.positionNode.add(vec3(0,flex.mul(snow).mul(-.135),0))
    }
    const hasMelt=road||m.name==='spt-drain-grate'||m.name==='spt-gym-plinth'||m.name==='spt-flag-granite'||!!m.grove
    const origNormal=m.normalNode
    let weight,melt,snowColor,snowRough,meltRough,iceRefl
    if(lake){
      const lakeData=Fn(()=>{
        const res=LakeSnowData(vec3(0),float(0),float(.8),float(0),origNormal).toVar()
        If(snow.greaterThan(.005),()=>{
          const cell=texture(atlas,xz.add(vec2(308,248)).div(span))
          const h=cell.r.mul(256).add(cell.g).mul(255/512).sub(8)
          const exposed=h.sub(p.y).smoothstep(.13,.51).oneMinus()
          const grit=texture(noise,uv.mul(lite?.52:1.96))
          const wide=lite?grit.r:texture(noise,uv.mul(.043)).r
          const clump=lite?grit.g:texture(noise,uv.mul(.36)).r
          const color=vec3(.86,.925,1).mul(clump.mul(.14).add(grit.r.mul(.13)).add(.81))
            .add(grit.g.smoothstep(.954,.999).mul(.28))
          const proxy={normalNode:origNormal}
          const ice=iceFinish(proxy,atlas.shore,p,noise,snow,wide,clump,grit,exposed,color)
          res.get('color').assign(ice.tint)
          res.get('weight').assign(ice.frozen)
          res.get('rough').assign(ice.roughness)
          res.get('reflection').assign(ice.reflection)
          res.get('normal').assign(proxy.normalNode)
        })
        return res
      })().toVar()
      m.normalNode=lakeData.get('normal')
      snowColor=lakeData.get('color')
      weight=lakeData.get('weight')
      snowRough=lakeData.get('rough')
      iceRefl=lakeData.get('reflection')
    }else if(isTrackGrass){
      // Bare turf keeps its daytime mower bands & fibre relief even when snow === 0.
      weight=Fn(()=>{
        const w=float(0).toVar()
        If(snow.greaterThan(.005),()=>{
          const cell=texture(atlas,xz.add(vec2(308,248)).div(span))
          const h=cell.r.mul(256).add(cell.g).mul(255/512).sub(8)
          const exposed=h.sub(p.y).smoothstep(.13,.51).oneMinus()
          const grit=texture(noise,uv.mul(lite?.52:1.96))
          const wide=lite?grit.r:texture(noise,uv.mul(.043)).r
          const clump=lite?grit.g:texture(noise,uv.mul(.36)).r
          const drift=wide.mul(.46).add(clump.mul(.36)).add(grit.r.mul(.18))
          const tuft=lite?grit.b.sub(.5):texture(noise,xz.mul(2.9)).r.sub(.5)
          const dust=snow.add(drift.sub(.5).mul(1.76)).add(tuft.mul(.56))
          w.assign(dust.smoothstep(.124,.31).mul(snow.smoothstep(.012,.135)).mul(up.smoothstep(.56,.9)).mul(exposed))
        })
        return w
      })().toVar()
      snowColor=pitchFinish(m,noise,state,weight,null,quality)
      snowRough=lite?float(.79):Fn(()=>{
        const r=float(.8).toVar()
        If(snow.greaterThan(.005),()=>{
          r.assign(texture(noise,uv.mul(1.96)).g.mul(.14).add(.72))
        })
        return r
      })()
    }else if(isTrackRubber){
      const baseNormal=origNormal??normalViewGeometry
      const trackData=Fn(()=>{
        const res=LakeSnowData(vec3(0),float(0),float(.8),float(0),baseNormal).toVar()
        If(snow.greaterThan(.005),()=>{
          const cell=texture(atlas,xz.add(vec2(308,248)).div(span))
          const h=cell.r.mul(256).add(cell.g).mul(255/512).sub(8)
          const exposed=h.sub(p.y).smoothstep(.13,.51).oneMinus()
          const grit=texture(noise,uv.mul(lite?.52:1.96))
          const wide=lite?grit.r:texture(noise,uv.mul(.043)).r
          const clump=lite?grit.g:texture(noise,uv.mul(.36)).r
          const drift=wide.mul(.46).add(clump.mul(.36)).add(grit.r.mul(.18))
          const tuft=lite?grit.b.sub(.5):texture(noise,xz.mul(2.9)).r.sub(.5)
          const dust=snow.add(drift.sub(.5).mul(1.76)).add(tuft.mul(.56))
          const w=dust.smoothstep(.234,.46).mul(snow.smoothstep(.012,.135)).mul(up.smoothstep(.56,.9)).mul(exposed)
          const proxy={name:m.name,colorNode:m.colorNode,normalNode:baseNormal}
          const powder=pitchFinish(proxy,noise,state,w,null,quality)
          res.get('color').assign(powder)
          res.get('weight').assign(w)
          res.get('rough').assign(grit.g.mul(.14).add(.72))
          res.get('normal').assign(proxy.normalNode)
        })
        return res
      })().toVar()
      m.normalNode=trackData.get('normal')
      snowColor=trackData.get('color')
      weight=trackData.get('weight')
      snowRough=trackData.get('rough')
    }else{
      const snowData=Fn(()=>{
        const res=SnowData(vec3(0),float(0),float(0),float(.8),float(.35)).toVar()
        If(snow.greaterThan(.005),()=>{
          const cell=texture(atlas,xz.add(vec2(308,248)).div(span))
          const h=cell.r.mul(256).add(cell.g).mul(255/512).sub(8)
          const exposed=h.sub(p.y).smoothstep(.13,.51).oneMinus()
          const above=cell.a.mul(255/8).sub(p.y)
          const grit=texture(noise,uv.mul(lite?.52:1.96))
          const wide=lite?grit.r:texture(noise,uv.mul(.043)).r
          const clump=lite?grit.g:texture(noise,uv.mul(.36)).r
          const drift=wide.mul(.46).add(clump.mul(.36)).add(grit.r.mul(.18))
          const bank=cell.b.mul(255*span/atlas.image.width/4)
          const fresh=snow.mul(.94).add(drift.sub(.5).mul(1.8))
          const color=vec3(.86,.925,1).mul(clump.mul(.14).add(grit.r.mul(.13)).add(.81))
            .add(grit.g.smoothstep(.954,.999).mul(.28))
          let w,paving,mWet=null,powder=color
          if(leaf){
            // Break up the snow along leaf veins and keep green edges on steep blades.
            // A tall porous crown must not fully shelter the flower bed beneath it.
            const shade=above.smoothstep(.13,kind==='bush'?.72:2.4)
            const speck=lite?grit.b.sub(.5):texture(noise,uv.mul(5.7)).r.sub(.5)
            // Cards from different source meshes share a world-space loading
            // field. Keep the normal contribution modest across card boundaries.
            const cluster=/flora-card|spray|willow-frond/.test(m.name)||kind==='spray'
            const incline=cluster?up.abs().mul(.16).add(.235):up.abs().mul(.46)
            const load=snow.mul(.69).add(clump.sub(.5).mul(.61)).add(grit.r.sub(.5).mul(.7))
              .add(speck.mul(.46)).add(incline).sub(shade.mul(.21))
            w=load.smoothstep(.69,.94)
            if(!lite&&(/^flora-card-broadleaf-/.test(m.name)||kind==='twig'||m.name==='新梢')){
              // Independent projections avoid vertical streaks down a stack of leaves.
              const flake=texture(noise,p.xy.add(p.z.mul(vec2(-.53,.27))).mul(3.42)).r.sub(.5)
              const pocket=texture(noise,p.yz.add(p.x.mul(vec2(.64,-.47))).mul(.91)).r.sub(.5)
              const exposure=up.abs().smoothstep(.14,.91)
              const cover=snow.mul(.74).add(exposure.mul(.21)).add(.139)
                .add(pocket.mul(.84)).add(flake.mul(.91)).add(speck.mul(.84))
                .add(grit.r.sub(.5).mul(.43)).sub(shade.mul(.195))
              w=cover.smoothstep(.716,.924)
              if(kind==='twig'||m.name==='新梢'){
                const flex=attribute('flex','float')
                const t=leafUV().y
                const margin=leafUV().x.abs().sub(t.mul(t.oneMinus()).mul(4)).smoothstep(-.23,.025)
                w=cover.sub(flex.mul(.064)).sub(margin.mul(.204)).smoothstep(.67,.875)
              }
            }
            if(kind==='bush')w=load.add(up.mul(.13)).smoothstep(.73,.96)
            if(kind==='palm'){
              const ridge=attribute('frond','vec4').w
              const frost=ridge.add(speck.mul(.3)).smoothstep(.12,.23).mul(snow.smoothstep(.025,.24))
              w=load.add(ridge).smoothstep(.72,.95).max(frost)
            }else if(kind==='pine'){
              w=load.sub(.26).smoothstep(.7,.94).max(attribute('mantle','vec4').w.mul(snow.smoothstep(.035,.56)))
            }else if(kind==='cycad'){
              const flex=attribute('bend','float')
              w=load.sub(flex.mul(.18)).smoothstep(.66,.89)
            }
          }else if(kind==='wood'){
            const shelf=attribute('snowDepth','float').mul(18).saturate()
            w=snow.add(grit.r.sub(.5).mul(.67)).add(clump.sub(.5).mul(.71))
              .sub(above.smoothstep(.18,3).mul(.18)).smoothstep(.31,.83)
              .mul(shelf.smoothstep(.025,.32))
          }else if(road){
            paving=roadSnow(routes,p,noise,bank,fresh,wide,clump,grit,snow,up)
            w=paving.weight
          }else{
            const slope=up.smoothstep(.22,.86)
            w=fresh.add(slope.mul(.59)).smoothstep(.66,1.03).mul(slope)
          }
          // The pavers sit a few centimetres above the grass. Fill that short
          // vertical lip as the adjacent snow rises, leaving high kerbs intact.
          if(/grass|grass-block/.test(m.name)&&!leaf){
            const lip=p.y.abs().smoothstep(.16,.21).oneMinus().mul(up.abs().smoothstep(.12,.4).oneMinus())
            w=w.max(lip.mul(snow.smoothstep(.26,.84)))
          }
          w=w.mul(snow.smoothstep(0,.19))
          if(leaf&&!['pine','palm'].includes(kind)){
            if(lowMed){
              w=w.mul(exposed)
            }else{
              // Feather roof shadows across foliage; already gated by snow > .005.
              const sum=exposed.toVar()
              If(snow.greaterThan(.01),()=>{
                for(const [dx,dz] of [[.31,.21],[-.31,-.21],[.21,-.31],[-.21,.31]]){
                  const c=texture(atlas,xz.add(vec2(308+dx,248+dz)).div(span))
                  sum.addAssign(c.r.mul(256).add(c.g).mul(255/512).sub(8).sub(p.y).smoothstep(.13,.51).oneMinus())
                }
                sum.assign(sum.mul(.2))
              })
              w=w.mul(sum.add(grit.r.sub(.5).mul(.25)).smoothstep(.08,.72))
            }
          }else w=w.mul(exposed)
          if(kind==='field')w=w.mul(.962)
          const wVar=w.toVar()
          if(vergeTex&&(road||kind==='field'||m.name==='spt-flag-granite')&&!m.name.startsWith('spt-track-')){
            const radial=vec2(p.x.sub(3.5).abs().sub(45).max(0),p.z.add(84)).length().sub(43.5)
            const verge=radial.smoothstep(-.4,.12).mul(radial.smoothstep(7,10).oneMinus())
              .mul(p.y.smoothstep(.17,.27).oneMinus()).mul(up.smoothstep(.63,.92))
            If(verge.greaterThan(.001),()=>{
              const perimeter=texture(vergeTex,xz.add(vec2(128,148)).div(vec2(256,128))).level(0).r
              const swept=radial.smoothstep(.6,2.7).mul(road?.44:.055)
              const fill=fresh.sub(swept).add(grit.r.sub(.5).mul(.41)).smoothstep(.42,.92)
              wVar.assign(mix(wVar,fill.mul(perimeter).mul(snow.smoothstep(0,.19)),verge))
            })
          }
          // Runoff follows the 72 cm drain. Thin islands of slush survive
          // on the margins, while the centre darkens as the surface gets wet.
          mWet=paving?.wet??null
          if(paving)powder=mix(color,vec3(.43,.49,.53),paving.slush)
          if(m.name==='spt-drain-grate'){
            const margin=p.z.add(40.12).abs().add(clump.sub(.5).mul(.49)).add(grit.r.sub(.5).mul(.24))
            const centre=margin.smoothstep(.066,.342).oneMinus()
            mWet=centre.mul(snow.smoothstep(.02,.46)).mul(up.smoothstep(.5,.92))
            wVar.assign(margin.add(drift.sub(.5).mul(.37)).smoothstep(.11,.31)
              .mul(fresh.smoothstep(.3,.79)).mul(up.smoothstep(.52,.92)).mul(exposed))
            powder=mix(color,vec3(.34,.43,.52),centre)
          }
          if(m.name==='spt-gym-plinth'||m.name==='spt-flag-granite'){
            const radial=vec2(p.x.sub(3.5).abs().sub(45).max(0),p.z.add(84)).length().sub(43.5)
            const verge=radial.smoothstep(-.4,.12).mul(radial.smoothstep(7,10).oneMinus())
              .mul(p.y.smoothstep(.17,.27).oneMinus()).mul(up.smoothstep(.63,.92))
            const worn=clump.add(grit.r.mul(.39)).smoothstep(.46,.86)
            wVar.assign(wVar.mul(worn.mul(.56).add(.4).max(verge)))
            mWet=snow.mul(wVar.oneMinus()).mul(up.smoothstep(.5,.97))
          }
          if(m.grove){
            const bed=groveField(m.grove,p.xz)
            const meltRing=bed.x.mul(.71).add(bed.y.mul(.27)).add(grit.r.sub(.5).mul(.33))
            wVar.assign(wVar.mul(meltRing.smoothstep(.16,1.09).mul(-.87).add(1)))
            mWet=bed.x.mul(snow.smoothstep(.02,.6))
          }
          res.get('color').assign(powder)
          res.get('weight').assign(wVar)
          if(mWet)res.get('melt').assign(mWet)
          res.get('rough').assign(grit.g.mul(.14).add(.72))
          if(mWet)res.get('meltRough').assign(grit.r.mul(.16).add(.293))
        })
        return res
      })().toVar()
      snowColor=snowData.get('color')
      weight=snowData.get('weight')
      melt=hasMelt?snowData.get('melt'):null
      snowRough=snowData.get('rough')
      meltRough=hasMelt?snowData.get('meltRough'):null
    }
    // Apply AFTER vertex and instance tint so white snow stays neutral on
    // green leaves. Keep the original opacity, alpha cutouts and wind.
    const base=m.setupDiffuseColor
    m.setupDiffuseColor=function(builder){
      base.call(this,builder)
      if(melt)diffuseColor.rgb.mulAssign(melt.mul(-.46).add(1))
      diffuseColor.rgb.assign(mix(diffuseColor.rgb,snowColor,weight))
    }
    m.roughnessNode=mix(m.roughnessNode??materialRoughness,snowRough,weight)
    if(melt)m.roughnessNode=mix(m.roughnessNode,meltRough,melt.mul(weight.oneMinus()))
    m.metalnessNode=mix(m.metalnessNode??materialMetalness,0,weight)
    let emission=m.emissiveNode??materialEmissive
    const name=m.name
    const lamp=isLampGlow(name),glazing=glassProfile(name)
    if(lamp){
      emission=vec3(3.8,1.93,.65).mul(windows)
    }else if(/^tb-(front-reflection|curtain-blue|win-blue|dark-glass)$/.test(name)){
      emission=mix(emission,trainingGlass(m,windows,night),night)
      if(world&&name==='tb-front-reflection')emission=southCurtain(world,quality)(m,emission)
    }else if(glazing){
      emission=mix(emission,campusGlass(m,windows,night).mul(name==='cen-t1-stairwin'?.24:.62),night)
    }else if(name==='冬窗'){
      const id=sin(p.x.add(p.z).div(3.4).floor().mul(36.7).add(p.y.div(3.75).floor().mul(97.8))).mul(539).fract()
      const lit=windows.mul(.82).sub(id).smoothstep(.01,.22)
      const folds=sin(p.x.add(p.z).mul(36)).mul(.08).add(.83)
      const sill=p.y.div(3.75).fract().smoothstep(.02,.85).mul(.58).add(.42)
      const warm=mix(vec3(.72,.29,.085),vec3(.93,.64,.31),id)
      emission=emission.mul(windows.mul(.54).add(.22)).add(warm.mul(lit).mul(up.abs().oneMinus()).mul(folds).mul(sill).mul(.79))
    }else if(!lake)emission=emission.mul(night.mul(-.85).add(1))
    if(leaf){
      // Diffuse transmission retains the leaf pigment beneath backlit
      // canopies. Suppress it on snow and in darkness.
      const viewRay=p.sub(cameraPosition).normalize()
      const forward=viewRay.dot(sunDir).saturate().pow(4)
      const incidence=normalWorldGeometry.dot(sunDir).abs()
      const pigment=vec3(.74,1,.39).mul(forward.mul(.56).add(.14)).mul(incidence.mul(.73).add(.27))
      const scatter=diffuseColor.rgb.mul(mix(vec3(.21),pigment,clearDay)).add(vec3(.006,.009,.0028))
      emission=emission.add(scatter.mul(weight.oneMinus()).mul(night.oneMinus()))
    }
    if(name==='tb-beige-tile'){
      const eavesGlow=Fn(()=>{
        const out=vec3(0).toVar()
        If(state.eaves.greaterThan(.005),()=>{
          const coord=p.xy.sub(vec2(122.8,5.148)).div(vec2(10.91,1.01)).add(.5)
          const light=texture(message,coord).a.mul(state.eaves.smoothstep(.36,1))
          const receiver=p.z.add(91.9).abs().smoothstep(.08,.14).oneMinus()
          const c=lite?float(.5):texture(noise,uv.mul(.36)).r
          out.assign(vec3(3.2,1.65,.51).mul(light).mul(receiver).mul(c.mul(.63).add(.62)))
        })
        return out
      })()
      emission=emission.add(eavesGlow)
    }
    if(!leaf&&!lake&&!lamp&&!glazing){
      if(reflected)emission=emission.add(diffuseColor.rgb.mul(reflected).mul(materialMetalness.oneMinus()))
      const isCen=/^cen-/.test(name)
      const nightGlow=Fn(()=>{
        const out=vec3(0).toVar()
        If(windows.greaterThan(.005),()=>{
          const field=light?.pools?texture(light.pools,xz.add(vec2(308,248)).div(span)):null
          const pools=field?field.rgb:vec3(0)
          const spill=field?field.a:light?texture(light.texture,xz.add(vec2(308,248)).div(span)).r:float(0)
          const entrance=p.sub(vec3(122.8,2,-95)).length().smoothstep(1,9).oneMinus().pow(2)
          const pool=entrance.mul(windows)
          const c=lite?float(.5):texture(noise,uv.mul(.36)).r
          const warm=spill.mul(windows).mul(p.y.smoothstep(.1,9).oneMinus()).mul(c.mul(.3).add(.74))
          out.addAssign(vec3(.69,.31,.083).mul(pool).mul(weight.mul(.8).add(.2)))
          out.addAssign(vec3(.72,.34,.105).mul(warm).mul(.16))
          const beams=vec3(1,.613,.26).mul(pools.r).add(vec3(.72,.81,1).mul(pools.g))
          const ground=p.y.smoothstep(.32,1.86).oneMinus()
          const lowWall=p.y.smoothstep(.32,5.2).oneMinus()
          const wash=beams.mul(ground).add(vec3(.74,.56,.34).mul(pools.b).mul(lowWall))
          out.addAssign(wash.mul(windows).mul(diffuseColor.rgb.add(.11)))
          if(isCen){
            const first=p.z.sub(53).abs().smoothstep(.7,2.3).oneMinus()
            const second=p.z.sub(8.96).abs().smoothstep(.7,2.3).oneMinus()
            const along=mix(p.x.add(68.6),p.x.add(65),first).div(6.46)
            const poolC=along.add(.5).fract().sub(.5).mul(6.46)
            const floorY=p.y.div(mix(3.55,3.5,first)).fract()
            const lit=poolC.mul(poolC).add(floorY.oneMinus().pow(2).mul(4)).add(1).reciprocal()
            const corridor=first.max(second).mul(p.x.smoothstep(-72,-68)).mul(p.x.smoothstep(-29,-24).oneMinus())
            out.addAssign(vec3(.52,.36,.19).mul(lit).mul(corridor).mul(windows).mul(diffuseColor.rgb))
          }
        })
        return out
      })()
      emission=emission.add(nightGlow)
    }
    m.emissiveNode=lake?emission.mul(iceRefl.oneMinus()):emission
  }
  return {coat,get height(){return sampleHeight()}}
}

export function dressCampus(world,coat){
  const materials=new Map(),roomMaterials=new Map()
  world.traverse(o=>{
    const m=o.material
    if(m?.userData?.soil)return
    if(!o.isMesh||!(m?.isMeshStandardMaterial||m?.isMeshStandardNodeMaterial)||(m.transparent&&!glassProfile(m.name)))return
    const isRoom=!!o.geometry.attributes.room
    const cache=isRoom?roomMaterials:materials
    if(!cache.has(m)){
      const mat=(!isRoom&&m.isNodeMaterial)?m:new T.MeshStandardNodeMaterial()
      if(mat!==m)T.MeshStandardMaterial.prototype.copy.call(mat,m)
      if(isRoom)mat.name='冬窗'
      const leaf=/复叶|自生草|垂枝|羽叶|棕榈花池|sprays/.test(o.name)
      const {flex,bend}=o.geometry.attributes
      coat(mat,o.name.endsWith('-sprays')?'spray':flex?'twig':bend&&leaf?'cycad':leaf?'leaf':surfaceKind(mat.name))
      cache.set(m,mat)
    }
    o.material=cache.get(m)
  })
}
