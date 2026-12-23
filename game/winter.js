import {nightPlan,illuminate} from './night-lights.js'
import {roadDistances} from './winter-routes.js'
import * as T from 'three/webgpu'
import {branchSnow} from './branch-snow.js'
import {roofCollector} from './roof-snow.js'
import {pitchSnow} from './pitch-snow.js'
import {treeRadiance} from './tree-light.js'
import {christmasTree} from './fir.js'
import {garlands} from './garlands.js'
import {drifts,snowfall} from './drifts.js'
import {uniform} from 'three/tsl'
import {snowAtlas,fieldNodes,dressCampus} from './snowfield.js'
import {campusLightField} from './campus-lightfield.js'
import {campusDrifts} from './campus-drifts.js'

const marks=[0,12,33,46,63]
const phases=['晴日','初雪','银装','蓝调','平安夜']
const amounts=['停雪','微雪','中雪','大雪']
export function winterTime(t){
  const ramp=(a,b)=>T.MathUtils.smoothstep(t,a,b)
  return {
    snow:ramp(5,31),night:ramp(34,53),
    flakes:ramp(4,5)+ramp(10,26)+ramp(46,61),
    reveal:ramp(21,31),windows:ramp(39,45),garlands:ramp(43,48),
    eaves:ramp(46,51),treeLight:ramp(52,62)
  }
}
export function winterScene(quality){
  const roofs=roofCollector(),plan=nightPlan()
  let atlas=snowAtlas(quality?.snowAtlasSize??4096),t=marks[1],playing=false,manual=null,muted=false
  const signals=Object.fromEntries(Object.entries(winterTime(t)).map(([k,v])=>[k,uniform(v)]))
  signals.radiance=treeRadiance(signals.treeLight,quality)
  function apply(){
    const v=winterTime(t)
    if(manual!==null)v.flakes=manual
    if(muted)v.treeLight=0
    for(const k in v)signals[k].value=v[k]
  }
  return {
    ...signals,plan,quality,
    sample(...args){atlas.sample(...args);roofs.sample(...args)},
    buildSite(data){
      this.light=campusLightField(data)
      this.light.pools=plan.map
      const roadSize=quality?.id==='low'?512:quality?.id==='ultra'?2048:1024
      this.routes=roadDistances(data.roads,roadSize)
    },
    dress(world,noise,q=quality){
      this.quality=q
      this.atlas=atlas.finish()
      atlas=null
      this.coat=fieldNodes(this.atlas,noise,signals,this.light,this.routes,world,q).coat
      dressCampus(world,this.coat)
    },
    install(scene,space,camera,q=quality){
      this.quality=q
      this.nightTick=illuminate(scene,space,this,plan)
      this.branches=branchSnow(scene,signals,this.coat,space.sites,false,q)
      this.decor=garlands(scene,signals,q)
      this.fir=christmasTree(scene,space.noise,signals,this.atlas,camera,q)
      this.pitch=pitchSnow(scene,space.noise,signals,camera,q)
      this.campusBanks=campusDrifts(scene,space.noise,signals,roofs.panels,this.atlas,q)
      this.banks=drifts(scene,space.noise,signals,roofs.panels,this.atlas,q)
      roofs.panels.length=0
      this.fall=snowfall(scene,camera,signals,this.atlas,this.light,q)
    },
    phases,amounts,
    get phaseIndex(){return t<4?0:t<28?1:t<39?2:t<52?3:4},
    get flakeIndex(){return Math.round(signals.flakes.value)},
    get treeEnabled(){return !muted},
    get label(){
      const phase=t<4?0:t<28?1:t<39?2:t<52?3:4
      return phases[phase]+' · '+amounts[Math.round(signals.flakes.value)]
    },
    get playing(){return playing},
    seek(i,run=false){t=marks[i];playing=run;muted=false;manual=i===2&&!run?1:null;apply()},
    setFlakes(n){manual=Math.max(0,Math.min(3,n));if(manual!==null)playing=false;apply()},
    toggleTree(){muted=!muted;apply();return !muted},
    play(){if(t>=63){t=0;muted=false}playing=!playing;manual=null;apply()},
    change(){manual=(Math.round(signals.flakes.value)+1)%4;apply()},
    tick(dt){
      if(playing){
        t=Math.min(63,t+dt)
        if(t>=63)playing=false
        apply()
      }
      this.nightTick()
      this.branches(dt)
      this.decor()
      this.fir(dt)
      this.pitch()
      this.campusBanks()
      this.banks()
      this.fall(dt)
    }
  }
}
