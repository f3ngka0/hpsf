import test from 'node:test'
import assert from 'node:assert/strict'
import {uniform} from 'three/tsl'
import * as T from 'three/webgpu'
import {
  campusIcicles,icicleGeometry,eaveSites,snowGrowth,familyOf,mulberry32,
  MIN_CLEARANCE,SNOW_START,
} from './campus-icicles.js'

// Shared at-full-snow build: every check below runs against the real campus
// eave table baked from the GLB roof boundary extraction.
const full=icicleGeometry(eaveSites(),12345)
const geo=full.geometry
const pos=geo.attributes.position.array
const nrm=geo.attributes.normal.array
const anc=geo.attributes.anchor.array
const tip=geo.attributes.tip.array
const idx=geo.index.array

test('real-eave table covers the whole campus across many building families',()=>{
  const sites=eaveSites()
  assert.ok(sites.length>=400,'expected hundreds of merged real eave segments')
  const total=sites.reduce((a,s)=>a+s.len,0)
  assert.ok(total>5000,'expected kilometres of eave line, got '+total.toFixed(1))
  assert.equal(full.stats.sites,sites.length)
  assert.ok(full.stats.eaveLength>5000)
  assert.ok(sites.every(s=>s.family!=='other'),'every baked building must map to a known family')
  // at least 8 distinct families, and each named family must actually occur
  assert.ok(full.stats.families>=8)
  for(const f of ['teaching','office','canteen','gate','corridor','sports','training','pavilion','library','utility','dorm','fuzhong','comprehensive','south-campus','north-teacher','arts','dongxu']){
    assert.ok(full.stats.familyKeys.includes(f),'missing family '+f)
  }
  // 46 individual buildings, including the coarse northeast blocks and all dorm buildings
  assert.ok(full.stats.buildings>=40)
  for(const b of ['tianhan-pavilion-1to1','hefeng-island-and-bridges','bianzhou-pavilion-1to1','music-pavilion-1to1','dongpo-pavilion-complex','zhongshan-library-building','dorm-1-1to1','dorm-2-1to1','dorm-3-1to1','north-teacher-dorm-buildings','teacher-east','art-building-complex','teacher-apartments-12f','equipment-room-1to1','garbage-shelter-1to1','gate-structure','west-gate-paifang','gym-1to1','open-stage-and-annexes-1to1','canteen-orange-wing','old-auditorium-complex','fuzhong-teaching-1to1','comprehensive-bldg-1to1']){
    assert.ok(full.stats.buildingKeys.includes(b),'missing building '+b)
  }
  for(const b of ['dongxu-dx-old','dongxu-dx-tar','dongxu-dx-chalk','dongxu-dx-blue','dongxu-dx-rust','dongxu-dx-ivory','dongxu-dx-sky','dongxu-dx-clay']){
    assert.ok(full.stats.buildingKeys.includes(b),'missing coarse block '+b)
    assert.ok(full.instances.filter(i=>i.building===b).length>=10,'too sparse on '+b)
  }
})

test('coverage is visible on landmark eaves, not just present as zero-length tokens',()=>{
  const by=b=>full.instances.filter(i=>i.building===b)
  for(const b of ['tianhan-pavilion-1to1','hefeng-island-and-bridges','music-pavilion-1to1','zhongshan-library-building','tb-volume','north-teacher-dorm-buildings','art-building-complex','student-canteen-main','gym-1to1','dorm-1-1to1','dorm-2-1to1','dorm-3-1to1']){
    assert.ok(by(b).length>=10,'too sparse on '+b+': '+by(b).length)
  }
  for(const it of full.instances) assert.ok(it.h>0.02,'zero/negative icicle length on '+it.building)
  // every building in the table gets at least one ice body
  for(const b of full.stats.buildingKeys){
    assert.ok(by(b).length>=1,'no icicles on '+b)
  }
})

test('single merged draw: body count and buffer budget are sane for the whole campus',()=>{
  assert.equal(full.stats.drawCalls,1)
  assert.ok(full.count===full.instances.length&&full.count===full.anchors.length)
  assert.ok(full.count>=2500&&full.count<=9000,'body count outside budget: '+full.count)
  assert.ok(pos.length/3<=240000,'vertex budget exceeded: '+pos.length/3)
  assert.ok(idx.length/3<=420000,'triangle budget exceeded: '+idx.length/3)
  assert.equal(pos.length/3,anc.length)
  assert.equal(pos.length/3,tip.length)
  // all three ice forms occur in quantity: short beads, long columns, thin sheets
  assert.ok(full.stats.kinds.fingers>1500)
  assert.ok(full.stats.kinds.long>200)
  assert.ok(full.stats.kinds.beads>800)
  assert.ok(full.stats.kinds.sheets>80)
  assert.ok(full.stats.kinds.fingers+full.stats.kinds.long+full.stats.kinds.beads+full.stats.kinds.sheets===full.count)
  assert.ok(full.stats.clusters>800&&full.stats.clusters<full.count,'clusters should hold several fingers')
})

test('every anchor is on a real eave segment and hangs downward with its top attached',()=>{
  for(const it of full.instances){
    const s=full.sites[it.site]
    assert.ok(s,'site ref valid')
    assert.equal(it.building,s.building)
    assert.equal(it.family,s.family)
    assert.ok(it.along>=0&&it.along<=1,'anchor along eave range')
    const ex=s.ax+(s.bx-s.ax)*it.along,ey=s.ay+(s.by-s.ay)*it.along,ez=s.az+(s.bz-s.az)*it.along
    const err=Math.hypot(it.x-ex,it.y-ey,it.z-ez)
    assert.ok(err<1e-6,`anchor off eave by ${err} on ${it.building}`)
    assert.ok(it.h>0)
    assert.ok(it.tipY<it.y-0.02,`${it.kind} on ${it.building} is not hanging downward`)
    // horizontal lean is small: tip stays under the eave, never sideways out over a wall
    // a sloped eave segment varies in height by |dy/len|·W along the anchor run
    const drop=it.kind==='sheet'?Math.abs(s.dy)*it.width/(2*Math.hypot(s.dx,s.dz)):0
    assert.ok(it.tipY>=it.y-it.h-drop-1e-6)
  }
})

test('geometry tops sit on the eave anchors: no floating vertices, every body has a top ring',()=>{
  let topVerts=0
  for(let i=0;i<pos.length;i+=3){
    const dy=pos[i+1]-anc[i/3]
    assert.ok(dy<=1e-4,`vertex above eave anchor at ${i/3}`)
    assert.ok(dy>=-1.1601,`vertex hangs too far below its anchor: ${dy}`)
    if(Math.abs(dy)<1e-4)topVerts++
  }
  // count expected top vertices: sides per spike (top ring), 2 sides x 7 columns per sheet
  let expectTop=0
  for(const it of full.instances){
    if(it.kind==='sheet')expectTop+=14
    else expectTop+=(it.sides||5)
  }
  assert.equal(topVerts,expectTop,'each icicle must have a top ring exactly at its anchor height')
  // per-body check: sequentially walk vertices; each body's first ring is the anchor row
  let v=0
  for(const it of full.instances){
    if(it.kind==='sheet'){
      const s=full.sites[it.site]
      const slope=Math.abs(s.dy)/Math.hypot(s.dx,s.dz)
      for(const side of[0,1])for(let col=0;col<7;col++){
        const k=v+side*21+col*3
        // top row vertex lies exactly on the (possibly sloped) eave line; anchor
        // attribute is the eave height at that column, within half a sheet of centre
        assert.ok(Math.abs(anc[k]-pos[k*3+1])<1e-4,'sheet top vertex must sit on its eave anchor')
        assert.ok(Math.abs(anc[k]-it.y)<=slope*it.width/2+1e-4,'sheet anchor row')
      }
      v+=42
    }else{
      const K=it.kind==='bead'?6:7,sides=it.sides||5
      for(let s=0;s<sides;s++){
        const k=v+s*K
        // geometry attributes are Float32: world heights round within ~1e-5
        assert.ok(Math.abs(pos[k*3+1]-it.y)<2e-4,'top vertex must touch its anchor')
        assert.ok(Math.abs(anc[k]-it.y)<5e-4)
        assert.equal(tip[k],0)
      }
      v+=K*sides
    }
  }
  assert.equal(v,pos.length/3,'instance vertex accounting matches buffers')
})

test('ice never blocks head-height passages: clearance floor holds for every body',()=>{
  let minTip=Infinity,minVertexY=Infinity
  for(const it of full.instances){
    minTip=Math.min(minTip,it.tipY)
    assert.ok(it.tipY>=MIN_CLEARANCE-1e-3,`tip below clearance floor on ${it.building}: ${it.tipY}`)
  }
  for(let i=1;i<pos.length;i+=3)minVertexY=Math.min(minVertexY,pos[i])
  assert.ok(minVertexY>=MIN_CLEARANCE-1e-3,'geometry vertex below clearance floor: '+minVertexY)
  assert.ok(full.stats.minTipY>=MIN_CLEARANCE-1e-3)
  // low eaves (kiosks, gate booth, dorm sheds, bridge pavilion) keep only short drops
  for(const it of full.instances){
    if(it.y<3.3)assert.ok(it.h<=it.y-MIN_CLEARANCE+1e-6,`long ice under a low eave on ${it.building}: h=${it.h} y=${it.y}`)
    if(it.family==='gate')assert.ok(it.h<=0.72+1e-6,'gate eave ice stays short')
  }
  // long icicles do exist on tall eaves (near-view readability)
  const longs=full.instances.filter(i=>i.kind==='long')
  assert.ok(longs.some(i=>i.h>0.95),'expected visible long columns above 0.95m')
  assert.ok(longs.every(i=>i.h<=1.16+1e-6))
})

test('length grows monotonically with snow via the same curve as icicles.js',()=>{
  assert.equal(snowGrowth(0),0)
  assert.equal(snowGrowth(SNOW_START),0)
  assert.equal(snowGrowth(1),1)
  let prev=-1
  for(const s of[.58,.6,.65,.7,.8,.9,1]){
    const g=snowGrowth(s)
    assert.ok(g>prev,'snowGrowth must strictly increase for '+s)
    assert.ok(g>=0&&g<=1)
    prev=g
  }
  assert.ok(Math.abs(snowGrowth(.8)-0.5356872907893317)<1e-9)
  // rebuild at increasing growth with the same seed: drop scales linearly, counts identical
  const gs=[0,.25,.6,1]
  const runs=gs.map(g=>icicleGeometry(undefined,12345,{growth:g}))
  for(const r of runs){
    assert.equal(r.count,full.count)
    assert.equal(r.stats.vertices,full.stats.vertices)
  }
  let prevMax=0
  for(const [i,r] of runs.entries()){
    let maxDrop=0
    for(const it of r.instances){
      if(it.kind==='sheet')continue
      const drop=it.y-it.tipY
      assert.ok(Math.abs(drop-it.h*gs[i])<1e-9,'drop must scale with growth')
      maxDrop=Math.max(maxDrop,drop)
    }
    if(i>0)assert.ok(maxDrop>prevMax*.8,'drop increases with snow')
    prevMax=maxDrop
    // geometry: every vertex stays at/below its anchor and the vertical extent follows growth
    const p=r.geometry.attributes.position.array,a=r.geometry.attributes.anchor.array
    let maxV=0
    for(let k=0;k<p.length;k+=3){
      const d=a[k/3]-p[k+1]
      assert.ok(d>=-1e-4)
      maxV=Math.max(maxV,d)
    }
    if(i===0)assert.ok(maxV<1e-4,'at zero growth ice collapses onto the eave')
    else assert.ok(maxV<=1.144*gs[i]+1e-3)
  }
  // full geometry is the growth=1 run
  assert.ok(Math.abs(runs[3].stats.vertices-full.stats.vertices)<1)
})

test('geometry buffers contain no NaN and facet normals are finite, unit and non-degenerate',()=>{
  for(const arr of [pos,nrm,anc,tip])for(const v of arr)assert.ok(Number.isFinite(v),'non-finite geometry attribute')
  assert.equal(nrm.length,pos.length)
  for(let i=0;i<nrm.length;i+=3){
    const l=Math.hypot(nrm[i],nrm[i+1],nrm[i+2])
    assert.ok(Math.abs(l-1)<2e-3,'normal not unit: '+l)
  }
  // tips attribute: 0 at top ring, 1 at the point
  let minTip=Infinity,maxTip=-Infinity
  for(const t of tip){minTip=Math.min(minTip,t);maxTip=Math.max(maxTip,t)}
  assert.equal(minTip,0)
  assert.ok(maxTip>=1-1e-6)
  // every triangle has finite non-zero area and valid index range
  const vcount=pos.length/3
  let degenerate=0
  for(let t=0;t<idx.length;t+=3){
    const a=idx[t],b=idx[t+1],c=idx[t+2]
    assert.ok(a<vcount&&b<vcount&&c<vcount&&a>=0&&b>=0&&c>=0)
    const ux=pos[b*3]-pos[a*3],uy=pos[b*3+1]-pos[a*3+1],uz=pos[b*3+2]-pos[a*3+2]
    const vx=pos[c*3]-pos[a*3],vy=pos[c*3+1]-pos[a*3+1],vz=pos[c*3+2]-pos[a*3+2]
    const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx
    const area=Math.hypot(cx,cy,cz)
    if(!(area>1e-10))degenerate++
  }
  assert.equal(degenerate,0,'no degenerate triangles allowed')
  // faceted shading: many distinct facet normals exist (not one smooth blob normal)
  const uniq=new Set()
  for(let i=0;i<nrm.length;i+=3)uniq.add(`${Math.round(nrm[i]*50)},${Math.round(nrm[i+1]*50)},${Math.round(nrm[i+2]*50)}`)
  assert.ok(uniq.size>800,'expected hundreds of distinct facet normals, got '+uniq.size)
  geo.computeBoundingBox();geo.computeBoundingSphere()
  assert.ok(geo.boundingSphere&&Number.isFinite(geo.boundingSphere.radius)&&geo.boundingSphere.radius<400)
})

test('all per-instance matrices are finite and match instance count',()=>{
  assert.equal(full.matrices.length,full.count*16)
  for(const v of full.matrices)assert.ok(Number.isFinite(v),'non-finite instance matrix entry')
  for(const it of full.instances){
    for(const k of ['x','y','z','h','width','tipY','along'])assert.ok(Number.isFinite(it[k]),'non-finite instance field '+k)
  }
  // translation column of each matrix equals its anchor
  for(let i=0;i<full.count;i++){
    const m=full.matrices,i16=i*16,it=full.instances[i]
    // Float32 storage rounds world coordinates (~hundreds of metres) to ~1e-5
    assert.ok(Math.abs(m[i16+12]-it.x)<5e-4)
    assert.ok(Math.abs(m[i16+13]-it.y)<5e-4)
    assert.ok(Math.abs(m[i16+14]-it.z)<5e-4)
  }
})

test('clustering is irregular: gaps vary and bare stretches exist instead of evenly spaced rows',()=>{
  const longest=[...full.sites].sort((a,b)=>b.len-a.len)[0]
  assert.ok(longest.len>100)
  const cl=full.clusters.filter(c=>c.site===longest.id).map(c=>{
    const s=longest
    const dx=c.x-s.ax,dz=c.z-s.az
    return (dx*s.dx+dz*s.dz)/s.len*s.len
  }).sort((a,b)=>a-b)
  assert.ok(cl.length>=15&&cl.length<=120,'unexpected runoff cluster count on the longest eave: '+cl.length)
  const gaps=cl.slice(1).map((v,i)=>v-cl[i])
  const mean=gaps.reduce((a,b)=>a+b,0)/gaps.length
  const sd=Math.sqrt(gaps.reduce((a,b)=>a+(b-mean)**2,0)/gaps.length)
  assert.ok(sd/mean>0.3,'gaps should not be uniform (cv='+(sd/mean).toFixed(2)+')')
  assert.ok(Math.max(...gaps)>2*Math.min(...gaps),'gap range should be wide')
  assert.ok(Math.max(...gaps)>0.9,'expected a bare stretch of eave between runoff clusters')
})

test('seeded output is deterministic; a different seed changes layout but stays in budget',()=>{
  const a=icicleGeometry(undefined,777)
  const b=icicleGeometry(undefined,777)
  const c=icicleGeometry(undefined,778)
  assert.equal(a.count,b.count)
  assert.equal(a.stats.vertices,b.stats.vertices)
  for(let i=0;i<Math.min(a.geometry.attributes.position.array.length,b.geometry.attributes.position.array.length);i+=257){
    assert.equal(a.geometry.attributes.position.array[i],b.geometry.attributes.position.array[i])
  }
  assert.notEqual(a.instances[10].x,c.instances[10].x)
  assert.notEqual(a.stats.clusters,c.stats.clusters)
  assert.ok(c.count>=2500&&c.count<=9000)
})

test('eaveSites tolerates foreign/empty panel data and falls back to the baked real eaves',()=>{
  const baked=eaveSites()
  assert.equal(eaveSites([]).length,baked.length)
  assert.equal(eaveSites(null).length,baked.length)
  assert.equal(eaveSites([{foo:1},{bar:2}]).length,baked.length)
  // raw mesh-record form and endpoint-pair form are both accepted
  const raw=eaveSites([{group:'central-academic',building:'teaching-2-1to1',mat:'cen-roof-flat',segs:[[0,10,0,8,10,0],[8,10,0,8,10,5]]}])
  assert.equal(raw.length,2)
  assert.equal(raw[0].family,'teaching')
  assert.equal(raw[0].building,'teaching-2-1to1')
  const pairs=eaveSites([{group:'x',building:'custom-eave',a:[0,6,0],b:[4,6,0]}])
  assert.equal(pairs.length,1)
  assert.equal(pairs[0].family,'other')
  assert.ok(Math.abs(pairs[0].len-4)<1e-12)
  // a single supplied site builds icicles only on that site
  const only=icicleGeometry(raw,42)
  assert.ok(only.count>0)
  assert.ok(only.instances.every(it=>it.site<2&&it.building==='teaching-2-1to1'))
  assert.ok(only.instances.every(it=>it.y<=10.0001&&it.y>=9.999))
})

test('campusIcicles wires one mesh, material nodes, radiance and state.snow updates',()=>{
  const added=[],removed=[]
  const scene={add:m=>added.push(m),remove:m=>removed.push(m)}
  let attachCount=0
  const state={snow:uniform(1),radiance:{attach(){attachCount++}}}
  const ice=campusIcicles(scene,state,12345)
  assert.equal(added.length,1)
  assert.equal(added[0],ice.mesh)
  assert.equal(attachCount,1)
  assert.equal(ice.mesh.type,'Mesh')
  assert.equal(ice.mesh.receiveShadow,true)
  assert.ok(ice.mesh.geometry===ice.geometry)
  assert.equal(ice.count,full.count)
  assert.equal(ice.stats.drawCalls,1)
  assert.ok(ice.material instanceof T.MeshStandardNodeMaterial)
  assert.ok(ice.material.positionNode,'snow growth positionNode must be wired')
  assert.ok(ice.material.colorNode,'ice colour node must be wired')
  assert.ok(ice.material.emissiveNode,'tip translucency emissiveNode must be wired')
  assert.ok(ice.material.side===T.DoubleSide)
  assert.ok(ice.material.roughness<.25)
  assert.equal(ice.mesh.visible,true)
  state.snow.value=.5
  let st=ice.update(state.snow)
  assert.equal(st.visible,false)
  assert.equal(ice.mesh.visible,false)
  assert.equal(st.growth,0)
  state.snow.value=.8
  st=ice.update(state.snow)
  assert.equal(st.visible,true)
  assert.equal(ice.mesh.visible,true)
  assert.ok(Math.abs(st.growth-snowGrowth(.8))<1e-9)
  ice.dispose()
  assert.equal(removed.length,1)

  // plain numeric state.snow path (hybrid CPU growth uniform + visibility)
  const plain=campusIcicles({add(){}},{snow:0.85},99)
  assert.equal(plain.mesh.visible,true)
  const r1=plain.update(0.7),r2=plain.update(0.96),r3=plain.update(0.6)
  assert.ok(r1.growth>0&&r2.growth>r1.growth&&r3.growth<r1.growth)
  const restored=plain.update() // no arg → re-read state.snow (0.85)
  assert.ok(Math.abs(restored.growth-snowGrowth(0.85))<1e-9)
  assert.equal(restored.visible,true)
  const low=plain.update(0.58)
  assert.equal(low.visible,false)
  // opaque panel data falls back instead of producing an empty scene
  const fallback=campusIcicles({add(){}},undefined,7,{panels:[{opaque:true}]})
  assert.ok(fallback.count>=2500)
  assert.equal(fallback.mesh.visible,true)
})
