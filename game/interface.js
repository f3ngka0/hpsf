import * as T from 'three/webgpu'
import {QUALITY_ORDER,QUALITY_PRESETS} from './quality.js'

const treeSite=[3.5,.165,-84]

const ICONS={
  play:'<path d="m8 5 11 7-11 7Z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  rain:'<path d="M4.5 14.5A4.5 4.5 0 0 1 7.2 6.3a5.5 5.5 0 0 1 10.4 1.7A3.8 3.8 0 0 1 18.5 15H6a1.5 1.5 0 0 1-1.5-.5Z"/><path d="M8.5 18.5 7.5 21M12.5 18.5 11.5 21M16.5 18.5 15.5 21"/>',
  storm:'<path d="M4.5 14A4.5 4.5 0 0 1 7.2 6a5.5 5.5 0 0 1 10.4 1.7A3.8 3.8 0 0 1 18.5 14.5H15"/><path d="M13 11.5 9.5 17h3l-1 4.5 4.5-6.5h-3Z"/>',
  snow:'<path d="M12 2.5v19M4.5 7.2l15 9.6M19.5 7.2l-15 9.6"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2M4.5 11l2.5-1.2-.3-2.7M19.5 13l-2.5 1.2.3 2.7"/>',
  moon:'<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.4 5.6L8 16l2.4-5.6Z"/>',
  pin:'<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 1 0-13 0c0 5.4 6.5 11 6.5 11Z"/><circle cx="12" cy="10" r="2.2"/>',
  expand:'<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',
  shrink:'<path d="M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  prev:'<path d="m15 6-6 6 6 6"/>',
  next:'<path d="m9 6 6 6-6 6"/>',
  mapExpand:'<path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6"/>',
  check:'<path d="m5 12.5 4.2 4.2L19 7"/>',
  walk:'<circle cx="13.5" cy="4.5" r="2"/><path d="M9.5 21.5 11.5 15l3 2.5 1 4M7 13.5l2.2-4.5 4.3-.8 2.3 4.3 3.2.8M12 8.5l-1.3 6.5-4.7 3.5"/>',
  fly:'<path d="M3 11.5 21 4l-5.5 16-3.8-5.7L3 11.5Z"/><path d="M11.7 14.3 21 4"/>',
  sound:'<path d="M11 5 6.5 9H3.5v6h3L11 19V5Z"/><path d="M15.5 8.8a5 5 0 0 1 0 6.4M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  eyeOff:'<path d="M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 3.4 3.4"/><path d="M9.9 5.2A10 10 0 0 1 12 5c5.2 0 9.1 3.7 10 7a11 11 0 0 1-3.2 4.6M6.3 6.3A10.7 10.7 0 0 0 2 12c.9 3.3 4.8 7 10 7a9.7 9.7 0 0 0 4-.8"/>',
  eye:'<path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.8-2.5 2.2-2.5 3.7"/><circle cx="12" cy="17.2" r=".7" fill="currentColor" stroke="none"/>',
  jump:'<path d="M12 19V6M7 11l5-5 5 5"/><path d="M5 21h14"/>',
  bolt:'<path d="M13 2 4.5 13H11l-1 9 8.5-11H12Z"/>',
  chevUp:'<path d="m6 14 6-6 6 6"/>',
  chevDoubleUp:'<path d="m6 17 6-6 6 6M6 11l6-6 6 6"/>',
  chevDown:'<path d="m6 10 6 6 6-6"/>',
  chevLeft:'<path d="m14 6-6 6 6 6"/>',
  chevRight:'<path d="m10 6 6 6-6 6"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
}

const icon=(name,cls='')=>`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||ICONS.pin}</svg>`

const MEMORY_COPY={
  gate:{
    eyebrow:'校园入口 · 归来之处',
    title:'东校门',
    lead:'穿过高高的连楼拱门与摇曳的棕榈影，一切关于合师的记忆都从这里重新开始。',
    story:'石材双塔静静立在东侧大路旁，早读前急匆匆的脚步、傍晚结伴外出散步的笑声，还有离校那天回头望见的最后一眼，都留在这道门廊之下。',
  },
  library:{
    eyebrow:'人文地标 · 湖畔书香',
    title:'中山图书馆',
    lead:'踏过东坡湖上的曲桥，白墙绿窗之间藏着整个校园最安静的午后。',
    story:'湖风穿过拱廊，翻书声混着窗外的树叶沙沙作响。无论是备考时占下的靠窗座位，还是雨天听着湖面涟漪发呆的片刻，这里总让人心安。',
  },
  dongpo:{
    eyebrow:'人文地标 · 古树临水',
    title:'东坡亭',
    lead:'灰瓦飞檐映在碧水之上，古榕与南洋杉在亭旁守候了一届又一届学生。',
    story:'清晨常有朗朗读书声从亭边飘过，黄昏时分夕阳把湖面染成暖金色，三两好友坐在石凳上聊梦想与未来，时光在这里走得很慢。',
  },
  well:{
    eyebrow:'人文地标 · 岁月底色',
    title:'东坡井',
    lead:'藏在树荫与球场一隅的古老水井，默默记着合浦师范绵长百年的文脉。',
    story:'路过羽毛球场与排球场时总能瞥见它清幽的身影。喧闹的球声与安静的井台隔着几步树影，一动一静，都是母校独有的味道。',
  },
  'teaching-2':{
    eyebrow:'教学空间 · 长廊书声',
    title:'第二教学楼',
    lead:'长长的外廊连着一间间明亮的教室，下课铃一响，整条走廊便热闹起来。',
    story:'伏在走廊栏杆上看庭院里的绿树、听着雨点打在入口雨棚上的声音，粉笔灰落在讲台的光束里，成了青春里最平常却最难忘的日常。',
  },
  office:{
    eyebrow:'教学空间 · 中心庭院',
    title:'办公楼',
    lead:'守在校园中轴线上的方正楼宇，门前舒展的草坪把教学区和生活区温柔相连。',
    story:'每次路过这里，总能看见阳光斜斜铺在马赛克外墙和绿草地上，安静、端庄，像校园里永远稳重的坐标。',
  },
  gym:{
    eyebrow:'运动空间 · 挥洒青春',
    title:'体育馆',
    lead:'从体育馆门前望向红色跑道与篮球场，耳边仿佛又响起放学后的欢呼声。',
    story:'运动会上的呐喊、晚自习前酣畅淋漓的球赛、傍晚绕着跑道一圈又一圈的慢跑与闲谈，每一阵微风里都吹着少年的热烈。',
  },
  comprehensive:{
    eyebrow:'教学空间 · 南院时光',
    title:'综合楼',
    lead:'舒展的圆弧门廊迎着南院阳光，底层柱廊下藏着清凉的微风与并肩的脚印。',
    story:'沿着柱廊穿行而过，旁边就是通往宿舍区的小路。课后的闲聊、社团排练的片段，还有毕业合影时的灿烂笑容，都定格在这片庭院前。',
  },
  training:{
    eyebrow:'教学空间 · 湛蓝幕墙',
    title:'实训楼',
    lead:'暖色瓷砖配着通透的蓝玻璃幕墙，晴天时整面玻璃都映着天上的流云。',
    story:'在琴房、画室与实训教室里一遍遍打磨师范生技能的日子，既紧张又充实，抬头望向窗外的蓝天与树冠，总觉得前路明亮。',
  },
  art:{
    eyebrow:'教学空间 · 艺韵青绿',
    title:'艺术楼',
    lead:'青绿色楼翼围出一片清雅内院，隐约飘出的琴声与歌声总让人不自觉放慢脚步。',
    story:'红瓦低翼、静谧内院与洒落楼梯间的午后光影，这里是校园里最具诗意的一角，藏着画纸上的色彩与舞台前的彩排时光。',
  },
  'teaching-1':{
    eyebrow:'教学空间 · 蓝线长廊',
    title:'第一教学楼',
    lead:'素雅的楼身缠着一抹清爽的蓝色腰线，长廊尽头连着记忆里最熟悉的教室。',
    story:'早读时的晨光斜照进走廊，晚自习后灯火一排排亮起，无数张课桌与黑板见证了大家从青涩走向成熟的模样。',
  },
  stage:{
    eyebrow:'运动空间 · 星光舞台',
    title:'露天舞台',
    lead:'面向广阔操场的开敞舞台，夜幕降临时灯光亮起，整片操场都是观众席。',
    story:'迎新晚会、文艺汇演、毕业歌会……台上闪耀的灯光与台下晃动的荧光，让一个个夏夜闪闪发亮，怎么也忘不掉。',
  },
}

const PIN_HEIGHT={
  gate:13,library:15,dongpo:9,well:4.5,'teaching-2':16,office:16,
  gym:15,comprehensive:18,training:24,art:16,'teaching-1':16,stage:11,
}

const WEATHER_ORDER=[
  {id:1,label:'晴朗'},
  {id:4,label:'雨后'},
  {id:2,label:'阵雨'},
  {id:3,label:'雷雨'},
  {id:0,label:'自动流转'},
]

const $=s=>document.querySelector(s)
const $$=s=>[...document.querySelectorAll(s)]

function buildCampusSvgBase(d,includeLabels){
  const imgs=
    '<image class="map-img map-img-day" href="./assets/campus-map-day.webp" x="-295" y="-235" width="495" height="470" preserveAspectRatio="none"/>'+
    '<image class="map-img map-img-dusk" href="./assets/campus-map-dusk.webp" x="-295" y="-235" width="495" height="470" preserveAspectRatio="none"/>'+
    '<image class="map-img map-img-winter" href="./assets/campus-map-winter.webp" x="-295" y="-235" width="495" height="470" preserveAspectRatio="none"/>'
  if(!includeLabels)return imgs
  const labels=
    '<text class="map-lake-lbl" x="-166" y="16" style="writing-mode:vertical-rl">东坡湖</text>'+
    '<text class="map-zone-lbl" x="3.5" y="-81" text-anchor="middle">田径场</text>'+
    '<text class="map-zone-lbl" x="-52" y="-17" text-anchor="middle">篮球场</text>'+
    '<text class="map-zone-lbl" x="-126" y="-36" text-anchor="middle">小树林</text>'
  return imgs+labels
}

export function createLoader(isWinter){
  if(isWinter){
    document.documentElement.dataset.theme='winter'
    const meta=$('#theme-meta')
    if(meta)meta.content='#dce6ef'
  }
  const stage=$('#stage')
  const wrap=document.createElement('div')
  wrap.className='loader'
  wrap.id='loader'
  wrap.setAttribute('aria-live','polite')
  wrap.innerHTML=`
    <div class="loader-sonar-layer" id="loader-sonar" aria-hidden="true"></div>
    <div class="loader-core">
      <div class="loader-radar" id="loader-radar">
        <svg class="loader-gauge" viewBox="0 0 260 260" aria-hidden="true">
          <circle class="gauge-track" cx="130" cy="130" r="122" />
          <circle class="gauge-arc" id="loader-arc" cx="130" cy="130" r="122" />
        </svg>
        <div class="loader-disc">
          <svg id="loader-map" viewBox="-270 -215 465 425" aria-hidden="true">
            <defs>
              <linearGradient id="sweep-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="currentColor" stop-opacity="0" />
                <stop offset="68%" stop-color="currentColor" stop-opacity="0.16" />
                <stop offset="100%" stop-color="currentColor" stop-opacity="0.46" />
              </linearGradient>
            </defs>
            <image id="lr-map-img" href="./assets/campus-map-${isWinter?'winter':'day'}.webp" x="-295" y="-235" width="495" height="470" preserveAspectRatio="none" opacity="0" />
            <g class="lr-grid">
              <circle cx="-38" cy="0" r="76" />
              <circle cx="-38" cy="0" r="148" />
              <circle cx="-38" cy="0" r="218" />
              <line x1="-265" y1="0" x2="190" y2="0" />
              <line x1="-38" y1="-215" x2="-38" y2="210" />
            </g>
            <g id="lr-terrain" class="lr-layer"></g>
            <g id="lr-roads" class="lr-layer"></g>
            <g id="lr-buildings" class="lr-layer"></g>
            <g id="lr-spots" class="lr-layer"></g>
            <g id="loader-sweep" transform="translate(-38 0) rotate(0)" style="color:var(--accent)">
              <path d="M 0 0 L 0 -235 A 235 235 0 0 1 182 -148 Z" fill="url(#sweep-grad)" />
              <line x1="0" y1="0" x2="182" y2="-148" class="sweep-ray" />
            </g>
            <circle cx="-38" cy="0" r="4.5" class="lr-origin" />
          </svg>
          <div class="loader-vignette" aria-hidden="true"></div>
        </div>
        <span class="loader-north" aria-hidden="true">N</span>
        <div class="loader-ping" id="loader-ping" aria-hidden="true"></div>
      </div>
      <div class="loader-telemetry" id="loader-telemetry">
        <div class="loader-pct"><span id="loader-num">0</span><small>%</small></div>
        <div class="loader-status" id="loader-status"><span class="loader-status-dot" aria-hidden="true"></span><span id="loader-msg">正在准备三维校园…</span></div>
        <div class="loader-step-bar" aria-hidden="true"><i id="loader-step-fill"></i></div>
        <div class="loader-stages" role="group" aria-label="加载阶段进度">
          <div class="lstage active" id="st-download"><span class="lstage-dot"></span><span class="lstage-name">读取</span><strong class="lstage-val" id="val-download">0%</strong></div>
          <div class="lstage" id="st-decompress"><span class="lstage-dot"></span><span class="lstage-name">解码</span><strong class="lstage-val" id="val-decompress">0%</strong></div>
          <div class="lstage" id="st-build"><span class="lstage-dot"></span><span class="lstage-name">构建</span><strong class="lstage-val" id="val-build">0%</strong></div>
          <div class="lstage" id="st-compile"><span class="lstage-dot"></span><span class="lstage-name">编译</span><strong class="lstage-val" id="val-compile">0%</strong></div>
        </div>
        <div class="loader-stats" id="loader-stats">
          <span>建筑 <b id="cnt-b">0</b>/<i id="tot-b">--</i></span>
          <span>树木 <b id="cnt-t">0</b>/<i id="tot-t">--</i></span>
          <span>地标 <b id="cnt-s">0</b>/<i id="tot-s">--</i></span>
        </div>
        <p class="loader-err" id="load-error" hidden></p>
      </div>
    </div>
  `
  stage.append(wrap)

  const state={
    running:true,rafId:0,sweepDeg:0,targetOverall:.02,ceilingOverall:.06,displayOverall:0,
    activeStage:'download',stepPct:.02,baseMsg:'正在准备三维校园…',busyHint:'',lastUpdateAt:performance.now(),lastBusySec:0,
    stages:{download:0,decompress:0,build:0,compile:0},
    blueprintReady:false,buildingEls:[],spotItems:[],
    totalBuildings:0,totalTrees:0,totalSpots:0,litBuildings:0,litSpots:0,
    pingTimer:0,
  }
  const msgEl=$('#loader-msg'),stepFillEl=$('#loader-step-fill')
  const arcEl=$('#loader-arc'),sweepEl=$('#loader-sweep'),numEl=$('#loader-num')
  const circum=2*Math.PI*122
  arcEl.style.strokeDasharray=circum.toFixed(1)
  arcEl.style.strokeDashoffset=circum.toFixed(1)

  function syncVisuals(p){
    numEl.textContent=String(Math.round(p*100))
    arcEl.style.strokeDashoffset=(circum*(1-p)).toFixed(1)
    if(stepFillEl)stepFillEl.style.transform=`scaleX(${Math.max(.02,Math.min(1,state.stepPct)).toFixed(4)})`
    if(state.blueprintReady){
      const imgEl=$('#lr-map-img')
      if(imgEl)imgEl.setAttribute('opacity',Math.min(.94,p*.98).toFixed(3))
      $('#lr-terrain').style.opacity=String(Math.max(0,Math.min(.32,p/.24)*(1-p*.8)))
      $('#lr-roads').style.opacity=String(Math.max(0,Math.min(.42,(p-.18)/.28)*(1-p*.75)))
      const targetB=Math.round(Math.max(0,Math.min(1,(p-.28)/.34))*state.totalBuildings)
      if(targetB!==state.litBuildings){
        for(let i=state.litBuildings;i<targetB;i++)state.buildingEls[i]?.classList.add('lit')
        state.litBuildings=targetB
        $('#cnt-b').textContent=String(targetB)
      }
      $('#cnt-t').textContent=String(Math.round(Math.max(0,Math.min(1,(p-.44)/.30))*state.totalTrees))
      const targetS=Math.round(Math.max(0,Math.min(1,(p-.50)/.25))*state.totalSpots)
      if(targetS!==state.litSpots){
        for(let i=state.litSpots;i<targetS;i++)state.spotItems[i]?.el?.classList.add('lit')
        state.litSpots=targetS
        $('#cnt-s').textContent=String(targetS)
      }
    }
  }

  function spawnSonarWave(clientX,clientY,accent=false){
    const layer=$('#loader-sonar')
    if(!layer)return
    const wave=document.createElement('span')
    wave.className=accent?'sonar-wave hit':'sonar-wave'
    wave.style.left=clientX+'px'
    wave.style.top=clientY+'px'
    layer.append(wave)
    setTimeout(()=>wave.remove(),820)
  }

  function flashPing(name,spotEl){
    const pingEl=$('#loader-ping')
    if(pingEl&&name){
      pingEl.textContent=name
      pingEl.classList.add('show')
      clearTimeout(state.pingTimer)
      state.pingTimer=setTimeout(()=>pingEl.classList.remove('show'),1150)
    }
    if(spotEl){
      spotEl.classList.remove('pinged')
      void spotEl.offsetWidth
      spotEl.classList.add('pinged')
    }
  }

  function updateStagePill(id,pct){
    const el=$('#st-'+id),valEl=$('#val-'+id)
    if(!el||!valEl)return
    const p=Math.max(0,Math.min(1,pct||0))
    const done=p>=.999,active=!done&&p>0
    el.classList.toggle('done',done)
    el.classList.toggle('active',active)
    valEl.innerHTML=done?`${icon('check','ic-chk')}100%`:`${Math.round(p*100)}%`
  }

  function setBlueprint(d){
    if(state.blueprintReady||!d)return
    state.blueprintReady=true
    const pts=arr=>arr.map(p=>p.join(',')).join(' ')
    const tr=d.track
    $('#lr-terrain').innerHTML=
      `<polygon class="lr-ground" points="${pts(d.boundary)}"/>`+
      (d.greenAreas||[]).map(g=>`<polygon class="lr-green" points="${pts(g)}"/>`).join('')+
      (d.waterBodies||[]).map(w=>`<path class="lr-water" d="${[w.polygon,...(w.holes||[])].map(ring=>'M'+ring.map(p=>p.join(',')).join('L')+'Z').join('')}" fill-rule="evenodd"/>`).join('')
    $('#lr-roads').innerHTML=
      (d.roads||[]).map(r=>`<polyline class="${r.kind==='street'?'lr-street':'lr-road'}" points="${pts(r.points)}" fill="none" stroke-width="${r.width}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')+
      (tr?`<rect class="lr-track" x="${tr.position[0]-tr.length/2}" y="${tr.position[1]-tr.width/2}" width="${tr.length}" height="${tr.width}" rx="${tr.width/2}"/><rect class="lr-field" x="${tr.position[0]-tr.length/2+10.5}" y="${tr.position[1]-tr.width/2+10.5}" width="${tr.length-21}" height="${tr.width-21}" rx="${tr.width/2-10.5}"/>`:'')
    $('#lr-buildings').innerHTML=(d.buildings||[]).map((b,idx)=>{
      const polys=(b.footprints||[]).map(fp=>`<polygon points="${pts(fp)}"/>`).join('')
      return `<g class="lr-bld" data-bidx="${idx}">${polys}</g>`
    }).join('')
    $('#lr-spots').innerHTML=(d.spots||[]).map((s,idx)=>`<g class="lr-spot" data-sidx="${idx}" transform="translate(${s.position[0]} ${s.position[1]})"><circle class="lr-spot-ring" r="14"/><circle class="lr-spot-dot" r="5.5"/></g>`).join('')

    state.buildingEls=$$('#lr-buildings .lr-bld')
    state.totalBuildings=(d.buildings||[]).length
    state.totalTrees=(d.plants||[]).length
    state.totalSpots=(d.spots||[]).length
    $('#tot-b').textContent=state.totalBuildings
    $('#tot-t').textContent=state.totalTrees
    $('#tot-s').textContent=state.totalSpots
    state.spotItems=(d.spots||[]).map((s,idx)=>{
      const dx=s.position[0]-(-38),dy=s.position[1]
      const deg=((Math.atan2(dx,-dy)*180)/Math.PI+360)%360
      return {name:s.name,x:s.position[0],y:s.position[1],deg,el:$(`#lr-spots .lr-spot[data-sidx="${idx}"]`),lastPingAt:0}
    })
  }

  function progress(n,msg,meta){
    const ratio=Math.max(0,Math.min(1,(Number(n)||0)/100))
    state.targetOverall=Math.max(state.targetOverall,ratio)
    // Sync displayOverall immediately on stage milestones so the painted frame never lags behind the pill.
    state.displayOverall=Math.max(state.displayOverall,ratio)
    const ceil=meta?.ceiling!=null?Math.max(state.targetOverall,Math.min(.99,meta.ceiling/100)):Math.min(.99,state.targetOverall+.03)
    state.ceilingOverall=Math.max(state.targetOverall,ceil)
    if(msg){
      state.baseMsg=msg
      state.busyHint=meta?.busyHint||''
      state.lastUpdateAt=performance.now()
      state.lastBusySec=0
      if(msgEl)msgEl.textContent=msg
    }
    if(meta?.stage){
      state.activeStage=meta.stage
      const p=Math.max(0,Math.min(1,meta.pct??0))
      if(meta.stage==='download')state.stages.download=Math.max(state.stages.download,p)
      else if(meta.stage==='decompress'){state.stages.download=1;state.stages.decompress=Math.max(state.stages.decompress,p)}
      else if(meta.stage==='build'){state.stages.download=1;state.stages.decompress=1;state.stages.build=Math.max(state.stages.build,p)}
      else if(meta.stage==='compile'){state.stages.download=1;state.stages.decompress=1;state.stages.build=1;state.stages.compile=Math.max(state.stages.compile,p)}
      state.stepPct=meta.stepPct!=null?Math.max(0,Math.min(1,meta.stepPct)):p
    }else if(ratio<.25){
      state.activeStage='download'
      state.stages.download=Math.max(state.stages.download,ratio/.25)
      state.stepPct=state.stages.download
    }else if(ratio<.44){
      state.activeStage='decompress'
      state.stages.download=1
      state.stages.decompress=Math.max(state.stages.decompress,(ratio-.25)/.19)
      state.stepPct=state.stages.decompress
    }else if(ratio<.77){
      state.activeStage='build'
      state.stages.download=1;state.stages.decompress=1
      state.stages.build=Math.max(state.stages.build,(ratio-.44)/.33)
      state.stepPct=state.stages.build
    }else{
      state.activeStage='compile'
      state.stages.download=1;state.stages.decompress=1;state.stages.build=1
      state.stages.compile=Math.max(state.stages.compile,(ratio-.77)/.23)
      state.stepPct=state.stages.compile
    }
    updateStagePill('download',state.stages.download)
    updateStagePill('decompress',state.stages.decompress)
    updateStagePill('build',state.stages.build)
    updateStagePill('compile',state.stages.compile)
    syncVisuals(state.displayOverall)
  }

  wrap.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return
    let hit=null
    const mapSvg=$('#loader-map')
    if(mapSvg&&state.spotItems.length){
      const rect=mapSvg.getBoundingClientRect()
      if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom){
        const sx=-270+((e.clientX-rect.left)/rect.width)*465
        const sy=-215+((e.clientY-rect.top)/rect.height)*425
        let best=42
        for(let i=0;i<state.litSpots;i++){
          const sp=state.spotItems[i],d=Math.hypot(sp.x-sx,sp.y-sy)
          if(d<best){best=d;hit=sp}
        }
      }
    }
    spawnSonarWave(e.clientX,e.clientY,!!hit)
    if(hit)flashPing(hit.name,hit.el)
  })

  let lastTs=performance.now()
  const tick=now=>{
    if(!state.running)return
    const dt=Math.min(.05,(now-lastTs)/1000)
    lastTs=now
    state.sweepDeg=(state.sweepDeg+dt*105)%360
    const leadDeg=(state.sweepDeg+51)%360
    sweepEl.setAttribute('transform',`translate(-38 0) rotate(${state.sweepDeg.toFixed(1)})`)
    const diff=state.targetOverall-state.displayOverall
    if(diff>.0015){
      state.displayOverall+=diff*Math.min(1,dt*14)
    }else if(state.displayOverall<state.ceilingOverall&&state.targetOverall<1){
      const room=state.ceilingOverall-state.displayOverall
      state.displayOverall+=Math.min(room,Math.max(.0015,room*.45)*dt)
      const st=state.activeStage
      if(st&&state.stages[st]<.98){
        const nextStagePct=st==='download'?Math.min(.98,state.displayOverall/.25)
          :st==='decompress'?Math.min(.98,Math.max(0,(state.displayOverall-.25)/.19))
          :st==='build'?Math.min(.98,Math.max(0,(state.displayOverall-.44)/.33))
          :Math.min(.98,Math.max(0,(state.displayOverall-.77)/.23))
        if(nextStagePct>state.stages[st]){
          state.stages[st]=nextStagePct
          updateStagePill(st,nextStagePct)
        }
      }
    }else{
      state.displayOverall=Math.max(state.displayOverall,state.targetOverall)
    }
    const p=Math.max(0,Math.min(1,state.displayOverall))
    syncVisuals(p)
    if(state.busyHint&&state.targetOverall<1&&msgEl){
      const waitSec=Math.floor((now-state.lastUpdateAt)/1000)
      if(waitSec>=2&&waitSec!==state.lastBusySec){
        state.lastBusySec=waitSec
        msgEl.textContent=`${state.baseMsg} · ${state.busyHint} ${waitSec}s`
      }
    }

    if(state.blueprintReady){
      for(let i=0;i<state.litSpots;i++){
        const sp=state.spotItems[i]
        const delta=Math.abs(((leadDeg-sp.deg+540)%360)-180)
        if(delta<7&&now-sp.lastPingAt>2600){
          sp.lastPingAt=now
          flashPing(sp.name,sp.el)
          break
        }
      }
    }
    state.rafId=requestAnimationFrame(tick)
  }
  state.rafId=requestAnimationFrame(tick)

  function finish(){
    document.body.classList.add('scene-ready')
    progress(100,'合浦师范 · 加载完成',{stage:'compile',pct:1,stepPct:1})
    state.targetOverall=state.ceilingOverall=state.displayOverall=1
    numEl.textContent='100'
    arcEl.style.strokeDashoffset='0'
    if(state.blueprintReady){
      const imgEl=$('#lr-map-img')
      if(imgEl)imgEl.setAttribute('opacity','1')
      $('#lr-terrain').style.opacity='0'
      $('#lr-roads').style.opacity='0'
      state.buildingEls.forEach(el=>el.classList.add('lit'))
      state.spotItems.forEach(sp=>sp.el?.classList.add('lit'))
      $('#cnt-b').textContent=String(state.totalBuildings)
      $('#cnt-t').textContent=String(state.totalTrees)
      $('#cnt-s').textContent=String(state.totalSpots)
    }
    const bigRadar=$('#loader-radar'),targetRing=$('#radar-shell .radar-ring')
    setTimeout(()=>{
      if(bigRadar&&targetRing){
        const from=bigRadar.getBoundingClientRect(),to=targetRing.getBoundingClientRect()
        if(from.width>0&&to.width>0){
          const dx=to.left+to.width/2-(from.left+from.width/2)
          const dy=to.top+to.height/2-(from.top+from.height/2)
          bigRadar.style.transform=`translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${(to.width/from.width).toFixed(3)})`
        }
      }
      wrap.classList.add('loaded')
      setTimeout(()=>{
        state.running=false
        cancelAnimationFrame(state.rafId)
        wrap.remove()
      },620)
    },180)
  }

  function fail(err){
    console.error(err)
    state.running=false
    cancelAnimationFrame(state.rafId)
    wrap.hidden=false
    wrap.classList.remove('loaded')
    wrap.classList.add('failed')
    const errEl=$('#load-error')
    errEl.textContent=err?.message||String(err)||'校园加载中断，请刷新重试。'
    errEl.hidden=false
    if(!$('#loader-retry')){
      const retry=document.createElement('button')
      retry.id='loader-retry'
      retry.className='primary-btn'
      retry.textContent='重新载入'
      retry.onclick=()=>location.reload()
      $('#loader-telemetry').append(retry)
    }
  }

  return {setBlueprint,progress,finish,fail}
}

export function controls({actor,sky,audio,camera,data,winter,canvas,deviceLabel,quality=QUALITY_PRESETS.medium,qualitySource='auto',onQualityChange}){
  const stage=$('#stage'),app=$('#app')
  const isWinter=!!winter

  // Inject sfhp-style HUD elements alongside #scene
  const hudFrag=document.createElement('div')
  hudFrag.innerHTML=`
    <div class="scene-labels" id="scene-labels" aria-hidden="false"></div>
    <div class="fps-badge" id="fps-badge" hidden aria-live="off">60 FPS · ${quality.label}</div>
    <div class="perf-panel" id="perf-panel" hidden aria-live="off"></div>

    <button class="hud-restore" id="hud-restore" hidden aria-label="显示界面">${icon('eye')}<span>显示界面 (H)</span></button>

    <aside class="radar-shell" id="radar-shell" aria-label="校园雷达小地图与快捷控制">
      <div class="radar-cluster">
        <div class="radar-ring">
          <svg id="radar-svg" viewBox="-270 -215 465 425" role="img" aria-label="校园实时雷达，点击地标可前往对应位置"></svg>
          <div class="radar-vignette" aria-hidden="true"></div>
          <button id="radar-north" class="radar-north" title="一键回正北 (上北下南)" aria-label="回正北">N</button>
          <button id="radar-expand" class="radar-expand" title="展开校园总览图 (M)" aria-label="展开校园总览图">${icon('mapExpand')}</button>
        </div>
        <div class="radar-orbs" role="group" aria-label="视角、气象与设置">
          <button class="orb-btn" id="btn-view" title="漫游视角与人物" aria-label="漫游视角与人物" aria-expanded="false" aria-controls="view-pop">
            <span class="orb-ic">${icon('walk')}</span>
          </button>
          <button class="orb-btn" id="btn-weather" title="季节与天气" aria-label="季节与天气" aria-expanded="false" aria-controls="weather-pop">
            <span class="orb-ic">${icon(isWinter?'snow':'sun')}</span>
          </button>
          <button class="orb-btn" id="btn-settings" title="更多设置" aria-label="打开设置" aria-expanded="false" aria-controls="settings-pop">
            <span class="orb-ic">${icon('settings')}</span>
          </button>
        </div>
      </div>
      <div class="radar-tip" id="radar-tip" aria-live="polite"></div>

      <!-- View & Character Popover -->
      <div class="hud-pop view-pop" id="view-pop" hidden role="menu" aria-label="视角与人物">
        <div class="pop-section-label">漫游视角 · V 键切换</div>
        <div class="seg-tabs" role="tablist">
          <button class="seg-tab" id="mode-walk" role="tab">${icon('walk')}<span>第三人称</span></button>
          <button class="seg-tab" id="mode-fly" role="tab">${icon('fly')}<span>自由飞行</span></button>
        </div>
        <div class="pop-section-label">人物外观 · R 键切换</div>
        <div class="choice-grid cols-1" id="outfit-list"></div>
        <div class="pop-sep" aria-hidden="true"></div>
        <div class="choice-grid cols-2">
          <button class="choice-pill" id="btn-overview">${icon('compass')}<span>校园全景</span></button>
          <button class="choice-pill" id="btn-north-quick"><span>回正北</span></button>
        </div>
      </div>

      <!-- Season & Weather Popover -->
      <div class="hud-pop weather-pop" id="weather-pop" hidden role="menu" aria-label="季节与天气">
        <div class="pop-section-label">校园季节</div>
        <div class="seg-tabs" role="tablist">
          <button class="seg-tab${!isWinter?' active':''}" id="season-daily" role="tab">${icon('sun')}<span>日常晴雨</span></button>
          <button class="seg-tab${isWinter?' active':''}" id="season-winter" role="tab">${icon('snow')}<span>冬日初雪</span></button>
        </div>
        ${isWinter?`
          <div class="pop-section-label">冬日时段 · 1-5 键</div>
          <div class="choice-grid" id="winter-phases"></div>
          <div class="pop-section-label">降雪强度 · T 键</div>
          <div class="choice-grid cols-4" id="winter-flakes"></div>
          <div class="pop-sep" aria-hidden="true"></div>
          <label class="pop-switch" role="menuitemcheckbox">
            <span class="pop-item-left"><span>时段自动演进</span></span>
            <input type="checkbox" id="toggle-winter-play" />
            <span class="pop-track" aria-hidden="true"><i></i></span>
          </label>
          <label class="pop-switch" role="menuitemcheckbox">
            <span class="pop-item-left"><span>操场圣诞树灯</span></span>
            <input type="checkbox" id="toggle-winter-tree" checked />
            <span class="pop-track" aria-hidden="true"><i></i></span>
          </label>
        `:`
          <div class="pop-section-label">天气状态 · T 键切换</div>
          <div class="choice-grid" id="daily-weathers"></div>
          <div class="pop-hint">切换到「冬日初雪」将保留当前位置并进入雪景校园</div>
        `}
      </div>

      <!-- Settings Popover -->
      <div class="hud-pop settings-pop" id="settings-pop" hidden role="menu" aria-label="校园漫游设置">
        <div class="pop-section-label">性能与画质档位${qualitySource==='auto'?' · 自动匹配':''}</div>
        <div class="choice-grid cols-4" id="quality-presets"></div>
        <div class="pop-hint quality-desc" id="quality-desc">${quality.desc}</div>
        <div class="pop-sep" aria-hidden="true"></div>
        <label class="pop-switch" role="menuitemcheckbox" aria-checked="true">
          <span class="pop-item-left">${icon('pin')}<span>3D 建筑地标</span></span>
          <input type="checkbox" id="toggle-labels" checked />
          <span class="pop-track" aria-hidden="true"><i></i></span>
        </label>
        <label class="pop-switch" role="menuitemcheckbox" aria-checked="true">
          <span class="pop-item-left">${icon('sound')}<span>环境音效</span></span>
          <input type="checkbox" id="toggle-sound" checked />
          <span class="pop-track" aria-hidden="true"><i></i></span>
        </label>
        <label class="pop-switch" role="menuitemcheckbox" aria-checked="false">
          <span class="pop-item-left">${icon('bolt')}<span>实时帧率显示</span></span>
          <input type="checkbox" id="toggle-fps" />
          <span class="pop-track" aria-hidden="true"><i></i></span>
        </label>
        <div class="pop-sep" aria-hidden="true"></div>
        <button class="pop-item" id="btn-tour" role="menuitem">
          <span class="pop-item-left"><span class="tour-ic">${icon('play')}</span><span id="tour-lbl">自动漫游</span></span>
          <span class="pop-meta">12 景</span>
        </button>
        <button class="pop-item" id="btn-map-open" role="menuitem">
          <span class="pop-item-left">${icon('mapExpand')}<span>校园总览图</span></span>
          <span class="pop-meta">M</span>
        </button>
        <button class="pop-item" id="btn-fullscreen" role="menuitem">
          <span class="pop-item-left"><span class="fs-ic">${icon('expand')}</span><span id="fs-lbl">全屏浏览</span></span>
        </button>
        <button class="pop-item" id="btn-guide" role="menuitem">
          <span class="pop-item-left">${icon('help')}<span>操作指南</span></span>
        </button>
        <button class="pop-item" id="btn-hide-hud" role="menuitem">
          <span class="pop-item-left">${icon('eyeOff')}<span>隐藏界面</span></span>
          <span class="pop-meta">H</span>
        </button>
        <div class="pop-hint">漫步：WASD 移动 · Shift 疾跑 · 空格跳跃/翻越 ｜ 飞行：WASD · 空格/Q 升降</div>
      </div>
    </aside>

    <!-- Right-Side Editorial Memory Card (Text-Only) -->
    <section class="memory-card" id="memory-card" hidden aria-label="校园地标卡片">
      <div class="memory-sheet-bar" aria-hidden="true"><span></span></div>
      <button class="memory-close" id="memory-close" aria-label="收起卡片">${icon('close')}</button>
      <div class="memory-body">
        <span class="memory-eyebrow" id="memory-eyebrow"></span>
        <h2 id="memory-title"></h2>
        <p class="memory-lead" id="memory-lead"></p>
        <p class="memory-story" id="memory-story"></p>
        <div class="memory-actions">
          <button class="memory-action-btn" id="memory-walk-here">${icon('walk')}<span>步行至此</span></button>
          <button class="memory-action-btn" id="memory-fly-here">${icon('fly')}<span>空中俯瞰</span></button>
        </div>
      </div>
      <footer class="memory-nav">
        <button id="memory-prev" aria-label="上一站">${icon('prev')}<span>上一站</span></button>
        <span class="memory-index" id="memory-index">01 / 12</span>
        <button id="memory-next" aria-label="下一站"><span>下一站</span>${icon('next')}</button>
      </footer>
    </section>

    <!-- Mobile Free-Flight Controls -->
    <div class="drone-sticks spectator-controls" id="drone-sticks" aria-label="旁观飞行控制">
      <div class="stick-wrap left" id="stick-move" role="application" aria-label="左摇杆：朝视线方向飞行，左右平移">
        <div class="stick-base">
          <span class="stick-dir n"></span><span class="stick-dir s"></span>
          <span class="stick-dir w"></span><span class="stick-dir e"></span>
          <div class="stick-knob" id="knob-move"></div>
        </div>
        <span class="stick-caption">朝视线飞行</span>
      </div>
      <div class="spectator-alt" id="drone-alt-ctrl" role="group" aria-label="上升与下降">
        <button class="alt-btn" id="btn-alt-up" type="button" aria-label="上升">${icon('chevUp')}</button>
        <span class="alt-readout" id="drone-alt">12m</span>
        <button class="alt-btn" id="btn-alt-down" type="button" aria-label="下降">${icon('chevDown')}</button>
        <span class="alt-caption">升降</span>
      </div>
    </div>
    <div class="spectator-hint" id="spectator-hint" aria-hidden="true">拖动画面环顾 · 摇杆朝视线飞行 · 升降键调高度</div>

    <!-- Mobile Cross D-Pad & Jump Button (Walk Mode) -->
    <div class="walk-pad" id="walk-pad" role="application" aria-label="步行方向键，双击前进键加速，右侧按钮跳跃">
      <div class="wp-grid" id="wp-grid">
        <div class="wp-key fwd" id="wp-fwd" aria-label="前进（双击加速）">
          <span class="wp-ic normal">${icon('chevUp')}</span>
          <span class="wp-ic sprint">${icon('chevDoubleUp')}</span>
        </div>
        <div class="wp-key left" id="wp-left" aria-label="向左">${icon('chevLeft')}</div>
        <div class="wp-core" id="wp-core" aria-hidden="true">${icon('bolt')}</div>
        <div class="wp-key right" id="wp-right" aria-label="向右">${icon('chevRight')}</div>
        <div class="wp-key back" id="wp-back" aria-label="后退">${icon('chevDown')}</div>
      </div>
    </div>
    <button class="walk-jump" id="walk-jump" type="button" aria-label="跳跃或翻越">
      <span class="wj-ic">${icon('jump')}</span>
      <span class="wj-label">跳跃</span>
    </button>
  `
  while(hudFrag.firstChild)stage.append(hudFrag.firstChild)

  const modalsFrag=document.createElement('div')
  modalsFrag.innerHTML=`
    <div class="overlay" id="map-modal" hidden role="dialog" aria-modal="true" aria-label="校园总览图">
      <div class="overlay-card map-card">
        <header class="overlay-head">
          <div><span class="overlay-kicker">CAMPUS OVERVIEW · 1:1 实景重绘</span><h2>校园全景导览图</h2></div>
          <div class="map-head-tools">
            <div class="map-zoom-bar" role="group" aria-label="地图缩放">
              <button class="map-zoom-btn" id="map-zoom-out" type="button" title="缩小" aria-label="缩小地图">−</button>
              <button class="map-zoom-btn" id="map-zoom-reset" type="button" title="重置视角" aria-label="重置地图缩放">1:1</button>
              <button class="map-zoom-btn" id="map-zoom-in" type="button" title="放大" aria-label="放大地图">+</button>
            </div>
            <button class="overlay-close" data-close="map-modal" aria-label="关闭地图">${icon('close')}</button>
          </div>
        </header>
        <div class="full-map-wrap" id="full-map-wrap">
          <svg id="full-map-svg" viewBox="-295 -235 495 470" role="img" aria-label="点击任意地标前往该处"></svg>
          <div class="map-legend" aria-hidden="true">
            <span><i class="lg-bld"></i>校舍与亭台</span>
            <span><i class="lg-sport"></i>田径场与球场</span>
            <span><i class="lg-water"></i>东坡湖与桥</span>
            <span><i class="lg-green"></i>林荫与草坪</span>
          </div>
          <span class="map-compass" aria-hidden="true">N</span>
        </div>
        <div class="map-spot-chips" id="map-spot-chips"></div>
      </div>
    </div>

    <div class="overlay" id="guide-modal" hidden role="dialog" aria-modal="true" aria-label="操作指南">
      <div class="overlay-card guide-card">
        <header class="overlay-head">
          <div><span class="overlay-kicker">FIELD GUIDE</span><h2>操作指南</h2></div>
          <button class="overlay-close" data-close="guide-modal" aria-label="关闭操作指南">${icon('close')}</button>
        </header>
        <div class="guide-body">
          <div class="guide-block">
            <h3>第三人称漫步</h3>
            <p><kbd>W A S D</kbd> 或方向键移动　<kbd>Shift</kbd> 疾跑　<kbd>空格</kbd> 跳跃</p>
            <p>贴近长椅或矮墙，面向障碍按 <kbd>空格</kbd> 可直接翻越；雨天慢行时角色会自动抬手遮雨。</p>
          </div>
          <div class="guide-block">
            <h3>自由飞行（旁观者）</h3>
            <p><kbd>W A S D</kbd> 沿视线飞行　<kbd>空格</kbd>/<kbd>E</kbd> 上升　<kbd>Shift</kbd>/<kbd>Q</kbd>/<kbd>C</kbd> 下降　<kbd>Ctrl</kbd> 加速，滚轮调节飞行速度。</p>
          </div>
          <div class="guide-block">
            <h3>镜头与快捷键</h3>
            <p>鼠标拖动环顾，单击画面锁定视角（按 <kbd>Esc</kbd> 解锁），滚轮调节第三人称镜头距离。</p>
            <p><kbd>V</kbd> 切换漫步/飞行　<kbd>R</kbd> 切换人物外观　<kbd>T</kbd> 切换天气/雪量　<kbd>M</kbd> 校园总览图　<kbd>H</kbd> 隐藏界面</p>
            <p>冬日初雪下还可用 <kbd>1</kbd>–<kbd>5</kbd> 切换晴日、初雪、银装、蓝调与平安夜，<kbd>P</kbd> 演进时段，<kbd>L</kbd> 开关圣诞树灯。</p>
          </div>
          <div class="guide-block">
            <h3>移动端触控</h3>
            <p>漫步模式使用左下十字方向键（双击前进疾跑）与右下跳跃键；飞行模式使用左下摇杆与右侧升降柱，单指拖动画面环顾。</p>
          </div>
          <div class="guide-foot">
            <span>渲染引擎：${deviceLabel} · 当前档位：${quality.label}</span>
            <span>人物模型来自 Grab3D（CC0 1.0），表面材质来自 Poly Haven（CC0）；<a href="./assets/after-rain.LICENSE.txt" target="_blank" rel="noopener">查看第三方许可与署名</a></span>
          </div>
        </div>
      </div>
    </div>

    <div class="toast" id="toast" role="status" aria-live="polite"></div>
  `
  while(modalsFrag.firstChild)app.append(modalsFrag.firstChild)

  let currentSpot=null,tourTimer=null,tourIndex=0,toastTimer=0,hudHidden=false
  let labelsVisible=true,fpsVisible=false,soundStarted=false,openPopover=null
  let lastCamX=0,lastCamY=0,lastCamZ=0,lastYaw=0,lastPitch=0,movingFrames=0
  const pointers=new Map()

  try{
    const saved=JSON.parse(localStorage.getItem('hepu-showcase-prefs')||'{}')
    if(saved.labels===false)labelsVisible=false
    if(saved.fps===true)fpsVisible=true
  }catch{}
  function savePrefs(){
    try{
      const saved=JSON.parse(localStorage.getItem('hepu-showcase-prefs')||'{}')
      saved.labels=labelsVisible
      saved.fps=fpsVisible
      localStorage.setItem('hepu-showcase-prefs',JSON.stringify(saved))
    }catch{}
  }

  function toast(msg){
    const el=$('#toast')
    el.textContent=msg
    el.classList.add('visible')
    clearTimeout(toastTimer)
    toastTimer=setTimeout(()=>el.classList.remove('visible'),2600)
  }

  function ensureAudio(){
    if(!soundStarted){soundStarted=true;audio.start()}
  }

  function syncBodyState(){
    const anyModal=!$('#map-modal').hidden||!$('#guide-modal').hidden
    const cardOpen=!$('#memory-card').hidden
    document.body.classList.toggle('modal-open',anyModal)
    document.body.classList.toggle('card-open',cardOpen)
    document.body.classList.toggle('is-walking',!actor.fly)
  }

  function setPopover(name){
    const map={view:['#view-pop','#btn-view'],weather:['#weather-pop','#btn-weather'],settings:['#settings-pop','#btn-settings']}
    openPopover=openPopover===name?null:name
    for(const [key,[popSel,btnSel]] of Object.entries(map)){
      const pop=$(popSel),btn=$(btnSel),active=openPopover===key
      if(active){
        pop.hidden=false
        btn.classList.add('active')
        btn.setAttribute('aria-expanded','true')
        requestAnimationFrame(()=>pop.classList.add('open'))
      }else{
        pop.classList.remove('open')
        pop.hidden=true
        btn.classList.remove('active')
        btn.setAttribute('aria-expanded','false')
      }
    }
    if(openPopover&&document.pointerLockElement)document.exitPointerLock()
  }

  function closePopovers(){if(openPopover)setPopover(null)}

  function openModal(id){
    closePopovers()
    stopTour(false)
    if(document.pointerLockElement)document.exitPointerLock()
    const el=$('#'+id)
    if(!el)return
    el.hidden=false
    requestAnimationFrame(()=>el.classList.add('open'))
    syncBodyState()
  }

  function closeModal(id){
    const el=$('#'+id)
    if(!el||el.hidden)return
    el.classList.remove('open')
    el.hidden=true
    syncBodyState()
  }

  function closeAllModals(){
    closeModal('map-modal')
    closeModal('guide-modal')
  }

  function releaseInput(){
    actor.keys.clear()
    actor.stick.x=actor.stick.y=0
    pointers.clear()
    $('#knob-move').style.transform='translate3d(0px,0px,0px)'
    $('#stick-move').classList.remove('active')
    $('#btn-alt-up').classList.remove('pressed')
    $('#btn-alt-down').classList.remove('pressed')
    $('#walk-jump').classList.remove('pressed')
    for(const id of ['wp-fwd','wp-back','wp-left','wp-right','wp-core']){
      $('#'+id).classList.remove('pressed','sprinting')
    }
  }

  // ---------- Adaptive Theme & Status Sync ----------
  function syncTheme(){
    let theme='day'
    let weatherIcon='sun'
    if(isWinter){
      const pi=winter.phaseIndex
      theme=pi>=3?'dusk':'winter'
      weatherIcon=pi>=4?'moon':winter.flakeIndex>0?'snow':'sun'
    }else{
      const w=sky.current
      if(w===2){theme='dusk';weatherIcon='rain'}
      else if(w===3){theme='dusk';weatherIcon='storm'}
      else if(w===0&&sky.rain>=.25){theme='dusk';weatherIcon=sky.rain>.75?'storm':'rain'}
      else{theme='day';weatherIcon='sun'}
    }
    if(document.documentElement.dataset.theme!==theme){
      document.documentElement.dataset.theme=theme
      const meta=$('#theme-meta')
      if(meta)meta.content=theme==='dusk'?'#1f2022':theme==='winter'?'#dce6ef':'#e8eee7'
    }
    const wBtn=$('#btn-weather')
    if(wBtn.dataset.ic!==weatherIcon){
      wBtn.dataset.ic=weatherIcon
      wBtn.querySelector('.orb-ic').innerHTML=icon(weatherIcon)
    }
  }

  function syncViewUi(){
    const walking=!actor.fly
    document.body.classList.toggle('is-walking',walking)
    $('#mode-walk').classList.toggle('active',walking)
    $('#mode-fly').classList.toggle('active',!walking)
    const vBtn=$('#btn-view')
    const icName=walking?'walk':'fly'
    if(vBtn.dataset.ic!==icName){
      vBtn.dataset.ic=icName
      vBtn.querySelector('.orb-ic').innerHTML=icon(icName)
    }
    vBtn.title=walking?`视角与人物（当前：第三人称 · ${actor.outfit}）`:'视角与人物（当前：自由飞行）'
    $$('#outfit-list .choice-pill').forEach((btn,idx)=>{
      btn.classList.toggle('active',idx===actor.outfitIndex)
    })
  }

  function syncWeatherUi(){
    if(isWinter){
      $$('#winter-phases .choice-pill').forEach((btn,i)=>btn.classList.toggle('active',i===winter.phaseIndex))
      $$('#winter-flakes .choice-pill').forEach((btn,i)=>btn.classList.toggle('active',i===winter.flakeIndex))
      $('#toggle-winter-play').checked=winter.playing
      $('#toggle-winter-tree').checked=winter.treeEnabled
    }else{
      $$('#daily-weathers .choice-pill').forEach(btn=>{
        btn.classList.toggle('active',Number(btn.dataset.wid)===sky.current)
      })
    }
    syncTheme()
  }

  // Build quality preset buttons in Settings
  const qWrap=$('#quality-presets')
  QUALITY_ORDER.forEach(id=>{
    const preset=QUALITY_PRESETS[id]
    const btn=document.createElement('button')
    btn.className='choice-pill'+(id===quality.id?' active':'')
    btn.dataset.qid=id
    btn.textContent=preset.label
    btn.title=preset.desc
    btn.onclick=()=>{
      ensureAudio()
      if(id===quality.id){toast(`当前已是「${preset.label}」画质`);return}
      toast(`正在切换至「${preset.label}」画质…`)
      onQualityChange?.(id)
    }
    qWrap.append(btn)
  })
  const fpsBadge=$('#fps-badge')
  fpsBadge.hidden=!fpsVisible
  $('#toggle-fps').checked=fpsVisible
  $('#toggle-fps').closest('.pop-switch')?.setAttribute('aria-checked',String(fpsVisible))
  $('#toggle-fps').onchange=e=>{
    fpsVisible=!!e.target.checked
    fpsBadge.hidden=!fpsVisible
    e.target.closest('.pop-switch')?.setAttribute('aria-checked',String(fpsVisible))
    savePrefs()
    toast(fpsVisible?'已开启实时帧率显示':'已隐藏实时帧率显示')
  }

  // Build outfit buttons
  const outfitList=$('#outfit-list')
  actor.outfits.forEach((profile,i)=>{
    const btn=document.createElement('button')
    btn.className='choice-pill wide'
    btn.innerHTML=`<span>${profile.name}</span><em>${i+1}</em>`
    btn.onclick=()=>{
      ensureAudio()
      actor.selectOutfit(i)
      syncViewUi()
      toast('已切换人物：'+profile.name)
    }
    outfitList.append(btn)
  })

  // Build weather buttons
  if(isWinter){
    const phWrap=$('#winter-phases')
    winter.phases.forEach((name,i)=>{
      const btn=document.createElement('button')
      btn.className='choice-pill'
      btn.textContent=name
      btn.onclick=()=>{
        ensureAudio()
        winter.seek(i)
        syncWeatherUi()
        toast('冬日时段 · '+winter.label)
      }
      phWrap.append(btn)
    })
    const flWrap=$('#winter-flakes')
    winter.amounts.forEach((name,i)=>{
      const btn=document.createElement('button')
      btn.className='choice-pill'
      btn.textContent=name
      btn.onclick=()=>{
        ensureAudio()
        winter.setFlakes(i)
        syncWeatherUi()
        toast('降雪强度 · '+winter.label)
      }
      flWrap.append(btn)
    })
    $('#toggle-winter-play').onchange=()=>{
      ensureAudio()
      winter.play()
      syncWeatherUi()
      toast(winter.playing?'已开启冬日时段演进':'已定格当前冬日时段')
    }
    $('#toggle-winter-tree').onchange=()=>{
      ensureAudio()
      const on=winter.toggleTree()
      syncWeatherUi()
      toast(on?'操场圣诞树灯已开启':'操场圣诞树灯已关闭')
    }
  }else{
    const wWrap=$('#daily-weathers')
    WEATHER_ORDER.forEach(({id,label})=>{
      const btn=document.createElement('button')
      btn.className='choice-pill'
      btn.dataset.wid=String(id)
      btn.textContent=label
      btn.onclick=()=>{
        ensureAudio()
        sky.change(id)
        syncWeatherUi()
        toast('天气 · '+label)
      }
      wWrap.append(btn)
    })
  }

  // Season switch (reloads seamlessly preserving position, orientation, mode, outfit)
  function switchSeason(targetWinter){
    if(targetWinter===isWinter)return
    try{
      const p=actor.pos
      sessionStorage.setItem('hepu-season-handoff',JSON.stringify({
        x:p.x,y:p.y,z:p.z,yaw:actor.yaw,pitch:actor.pitch,fly:actor.fly,outfitIndex:actor.outfitIndex,
      }))
    }catch{}
    const url=new URL(location.href)
    url.searchParams.delete('rain')
    url.searchParams.delete('winter')
    url.searchParams.delete('season')
    if(targetWinter)url.searchParams.set('season','winter')
    location.href=url.toString()
  }
  $('#season-daily').onclick=()=>switchSeason(false)
  $('#season-winter').onclick=()=>switchSeason(true)

  // ---------- Radar & Full Campus SVG Map ----------
  function renderRadarAndFullMap(){
    const baseSmall=buildCampusSvgBase(data,false)
    const fovDef='<defs><radialGradient id="fov-grad" cx="50%" cy="100%" r="100%"><stop offset="0%" stop-color="var(--fov-color)" stop-opacity="0.62"/><stop offset="72%" stop-color="var(--fov-color)" stop-opacity="0.16"/><stop offset="100%" stop-color="var(--fov-color)" stop-opacity="0"/></radialGradient></defs>'
    const radarSpots=data.spots.map(s=>`<g class="radar-spot" data-spot="${s.id}" data-name="${s.name}" tabindex="0" role="button" aria-label="前往${s.name}" transform="translate(${s.position[0]} ${s.position[1]})"><circle class="spot-hit" r="17"/><circle class="spot-pulse" r="12"/><circle class="spot-core" r="6.5"/></g>`).join('')
    const fovMarker='<g id="radar-fov" transform="translate(-40 0) rotate(0)"><path class="fov-cone" d="M 0 0 L -54 -96 A 110 110 0 0 1 54 -96 Z" fill="url(#fov-grad)"/><circle class="fov-halo" r="11"/><circle class="fov-dot" r="5.5"/></g>'
    $('#radar-svg').innerHTML=fovDef+baseSmall+fovMarker+radarSpots

    const labelOffset={
      gym:{x:15,y:4,anchor:'start'},office:{x:15,y:4,anchor:'start'},
      'teaching-1':{x:-14,y:4,anchor:'end'},'teaching-2':{x:-14,y:4,anchor:'end'},
      well:{x:0,y:22,anchor:'middle'},comprehensive:{x:0,y:22,anchor:'middle'},dongpo:{x:0,y:22,anchor:'middle'},
    }
    const baseFull=buildCampusSvgBase(data,true)
    const fullSpots=data.spots.map(s=>{
      const lo=labelOffset[s.id]||{x:0,y:-15,anchor:'middle'}
      return `<g class="full-spot" data-spot="${s.id}" tabindex="0" role="button" aria-label="前往${s.name}" transform="translate(${s.position[0]} ${s.position[1]})"><circle class="fspot-ring" r="14"/><circle class="fspot-dot" r="6.5"/><text class="fspot-name" x="${lo.x}" y="${lo.y}" text-anchor="${lo.anchor}">${s.name}</text></g>`
    }).join('')
    const fullFovDef='<defs><radialGradient id="full-fov-grad" cx="50%" cy="100%" r="100%"><stop offset="0%" stop-color="var(--fov-color)" stop-opacity="0.58"/><stop offset="72%" stop-color="var(--fov-color)" stop-opacity="0.14"/><stop offset="100%" stop-color="var(--fov-color)" stop-opacity="0"/></radialGradient></defs>'
    const fullFov='<g id="full-map-fov" transform="translate(-40 0) rotate(0)"><path class="fov-cone" d="M 0 0 L -46 -80 A 92 92 0 0 1 46 -80 Z" fill="url(#full-fov-grad)"/><circle class="fov-dot" r="5"/></g>'
    $('#full-map-svg').innerHTML=fullFovDef+baseFull+fullFov+fullSpots

    $('#map-spot-chips').innerHTML=data.spots.map(s=>`<button class="map-chip" data-spot="${s.id}">${s.name}</button>`).join('')

    const tipEl=$('#radar-tip')
    $$('#radar-svg .radar-spot').forEach(el=>{
      el.addEventListener('pointerenter',()=>{tipEl.textContent=el.dataset.name;tipEl.classList.add('show')})
      el.addEventListener('pointerleave',()=>tipEl.classList.remove('show'))
      el.addEventListener('click',e=>{
        e.stopPropagation();ensureAudio();stopTour(false);closePopovers()
        selectSpot(el.dataset.spot,true)
      })
      el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}})
    })

    $$('#full-map-svg .full-spot, #map-spot-chips .map-chip').forEach(el=>{
      el.addEventListener('click',()=>{
        ensureAudio();closeModal('map-modal');stopTour(false)
        selectSpot(el.dataset.spot,true)
      })
    })

    // Interactive zoom & drag pan on the full campus map modal
    const mapSvg=$('#full-map-svg'),mapWrap=$('#full-map-wrap')
    if(mapSvg&&mapWrap){
      const base={x:-295,y:-235,w:495,h:470}
      let zoom=1,cx=base.x+base.w/2,cy=base.y+base.h/2
      const applyView=()=>{
        const vw=base.w/zoom,vh=base.h/zoom
        const minCx=base.x+vw/2,maxCx=base.x+base.w-vw/2
        const minCy=base.y+vh/2,maxCy=base.y+base.h-vh/2
        cx=Math.max(minCx,Math.min(maxCx,cx))
        cy=Math.max(minCy,Math.min(maxCy,cy))
        mapSvg.setAttribute('viewBox',`${(cx-vw/2).toFixed(1)} ${(cy-vh/2).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`)
        mapWrap.classList.toggle('is-zoomed',zoom>1.02)
      }
      const setZoom=next=>{zoom=Math.max(1,Math.min(3.2,next));applyView()}
      $('#map-zoom-in')?.addEventListener('click',()=>setZoom(zoom*1.32))
      $('#map-zoom-out')?.addEventListener('click',()=>setZoom(zoom/1.32))
      $('#map-zoom-reset')?.addEventListener('click',()=>{zoom=1;cx=base.x+base.w/2;cy=base.y+base.h/2;applyView()})
      mapWrap.addEventListener('wheel',e=>{
        e.preventDefault()
        setZoom(zoom*(e.deltaY<0?1.18:1/1.18))
      },{passive:false})
      let dragId=null,dragX=0,dragY=0
      mapSvg.addEventListener('pointerdown',e=>{
        if(zoom<=1.02||e.target.closest('.full-spot'))return
        dragId=e.pointerId;dragX=e.clientX;dragY=e.clientY
        try{mapSvg.setPointerCapture(e.pointerId)}catch{}
      })
      mapSvg.addEventListener('pointermove',e=>{
        if(e.pointerId!==dragId)return
        const rect=mapSvg.getBoundingClientRect()
        const scaleX=(base.w/zoom)/Math.max(1,rect.width)
        const scaleY=(base.h/zoom)/Math.max(1,rect.height)
        cx-=(e.clientX-dragX)*scaleX
        cy-=(e.clientY-dragY)*scaleY
        dragX=e.clientX;dragY=e.clientY
        applyView()
      })
      const endDrag=e=>{if(e.pointerId===dragId)dragId=null}
      mapSvg.addEventListener('pointerup',endDrag)
      mapSvg.addEventListener('pointercancel',endDrag)
    }
  }
  renderRadarAndFullMap()

  // ---------- 3D Projected Landmark Pins ----------
  const labelsEl=$('#scene-labels')
  const mapModalEl=$('#map-modal'),guideModalEl=$('#guide-modal')
  const radarFovEl=$('#radar-fov'),fullMapFovEl=$('#full-map-fov'),droneAltEl=$('#drone-alt')
  const perfPanelEl=$('#perf-panel')
  const perfMode=new URLSearchParams(location.search).has('perf')
  if(perfMode&&perfPanelEl)perfPanelEl.hidden=false
  const pinItems=data.spots.map(s=>{
    const btn=document.createElement('button')
    btn.className='world-pin'
    btn.dataset.spot=s.id
    btn.setAttribute('aria-label','前往'+s.name)
    btn.innerHTML=`<span class="world-pin-dot"><i></i></span><span class="world-pin-name">${s.name}</span>`
    btn.onclick=e=>{
      e.stopPropagation();ensureAudio();stopTour(false);closePopovers()
      selectSpot(s.id,true)
    }
    labelsEl.append(btn)
    return {spot:s,el:btn,world:new T.Vector3(s.position[0],PIN_HEIGHT[s.id]||12,s.position[1]),sx:0,sy:0,dist:0,visible:false,lastHidden:false,lastTransform:'',lastDistant:false,lastSelected:false,lastCompact:false}
  })
  labelsEl.hidden=!labelsVisible
  $('#toggle-labels').checked=labelsVisible

  const projVec=new T.Vector3()
  let pinCamX=NaN,pinCamY=NaN,pinCamZ=NaN,pinYaw=NaN,pinPitch=NaN,pinW=0,pinH=0,pinSpotId=null
  function updateWorldPins(){
    if(!labelsVisible||hudHidden)return
    const w=innerWidth,h=innerHeight,cp=camera.position,curId=currentSpot?.id??null
    if(Math.abs(cp.x-pinCamX)<1e-4&&Math.abs(cp.y-pinCamY)<1e-4&&Math.abs(cp.z-pinCamZ)<1e-4&&
       Math.abs(actor.yaw-pinYaw)<1e-4&&Math.abs(actor.pitch-pinPitch)<1e-4&&
       w===pinW&&h===pinH&&curId===pinSpotId)return
    pinCamX=cp.x;pinCamY=cp.y;pinCamZ=cp.z;pinYaw=actor.yaw;pinPitch=actor.pitch;pinW=w;pinH=h;pinSpotId=curId
    const visible=[]
    for(const item of pinItems){
      projVec.copy(item.world).project(camera)
      const inFront=projVec.z>=-1&&projVec.z<=1
      const sx=(projVec.x*.5+.5)*w,sy=(.5-projVec.y*.5)*h
      const dist=cp.distanceTo(item.world)
      const onScreen=inFront&&sx>-40&&sx<w+40&&sy>-20&&sy<h+20&&dist>8
      item.visible=onScreen
      if(!onScreen){
        if(!item.lastHidden){item.el.hidden=true;item.lastHidden=true}
        continue
      }
      item.sx=sx;item.sy=sy;item.dist=dist
      if(item.lastHidden){item.el.hidden=false;item.lastHidden=false}
      const tf=`translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) translate(-10px,-50%)`
      if(tf!==item.lastTransform){item.el.style.transform=tf;item.lastTransform=tf}
      const distant=dist>140
      if(distant!==item.lastDistant){item.el.classList.toggle('is-distant',distant);item.lastDistant=distant}
      const sel=curId===item.spot.id
      if(sel!==item.lastSelected){item.el.classList.toggle('selected',sel);item.lastSelected=sel}
      visible.push(item)
    }
    // Auto-declutter overlapping pins: selected first, then nearest
    visible.sort((a,b)=>(b.spot.id===curId?1:0)-(a.spot.id===curId?1:0)||a.dist-b.dist)
    const boxes=[]
    for(const item of visible){
      const bw=item.spot.name.length*13+34,bh=26
      const overlap=boxes.some(b=>Math.abs(item.sx-b.x)<(bw+b.w)*.48&&Math.abs(item.sy-b.y)<bh)
      const compact=overlap&&item.spot.id!==curId
      if(compact!==item.lastCompact){item.el.classList.toggle('is-compact',compact);item.lastCompact=compact}
      if(!compact)boxes.push({x:item.sx,y:item.sy,w:bw})
    }
  }

  // ---------- Spot Navigation & Memory Card ----------
  function syncSelectedHighlights(spotId){
    $$('.radar-spot, .full-spot, .map-chip, .world-pin').forEach(el=>{
      el.classList.toggle('selected',!!spotId&&el.dataset.spot===spotId)
    })
  }

  function flyToSpot(spot){
    const wx=spot.walk?.[0]??spot.position[0]+20,wz=spot.walk?.[1]??spot.position[1]+20
    const px=spot.position[0],pz=spot.position[1]
    const dx=wx-px,dz=wz-pz,len=Math.hypot(dx,dz)||1
    const dist=Math.max(24,Math.min(40,len+14))
    const eye=[px+dx/len*dist,15,pz+dz/len*dist]
    actor.frame(eye,[px,4,pz])
    syncViewUi()
  }

  function walkToSpot(spot){
    if(actor.fly){
      // First spawn safely, then ensure walk mode
      const ok=actor.spawn(...spot.walk,...spot.position)
      if(!ok){toast('该地标附近暂时无法落脚');return}
      if(actor.fly)actor.mode()
      actor.spawn(...spot.walk,...spot.position)
    }else{
      const ok=actor.spawn(...spot.walk,...spot.position)
      if(!ok){toast('该地标附近暂时无法落脚');return}
    }
    syncViewUi()
  }

  function selectSpot(spotId,travel=true,forceFly=false){
    const spot=data.spots.find(s=>s.id===spotId)
    if(!spot)return
    currentSpot=spot
    const copy=MEMORY_COPY[spot.id]||{eyebrow:spot.category||'校园地标',title:spot.name,lead:spot.description||'',story:''}
    const idx=data.spots.indexOf(spot)
    $('#memory-eyebrow').textContent=copy.eyebrow
    $('#memory-title').textContent=copy.title
    $('#memory-lead').textContent=copy.lead
    $('#memory-story').textContent=copy.story
    $('#memory-story').hidden=!copy.story
    $('#memory-index').textContent=`${String(idx+1).padStart(2,'0')} / ${String(data.spots.length).padStart(2,'0')}`

    const card=$('#memory-card')
    card.hidden=false
    requestAnimationFrame(()=>card.classList.add('open'))
    syncSelectedHighlights(spot.id)
    syncBodyState()

    if(travel){
      if(forceFly||actor.fly)flyToSpot(spot)
      else walkToSpot(spot)
    }
  }

  function closeMemoryCard(){
    const card=$('#memory-card')
    card.classList.remove('open')
    card.hidden=true
    currentSpot=null
    syncSelectedHighlights(null)
    syncBodyState()
  }

  function stepSpot(delta){
    const cur=currentSpot?data.spots.indexOf(currentSpot):-1
    const next=(cur+delta+data.spots.length)%data.spots.length
    stopTour(false)
    selectSpot(data.spots[next].id,true)
  }

  // ---------- View Mode & Overview ----------
  function setWalkMode(walk,silent=false){
    const wantFly=!walk
    if(actor.fly===wantFly){syncViewUi();return}
    const switched=actor.mode()
    if(!switched){
      toast('附近没有安全落脚点，请飞近道路或从地图选择地标')
      syncViewUi()
      return
    }
    if(walk)stopTour(false)
    syncViewUi()
    syncBodyState()
    if(!silent){
      const isTouch=matchMedia('(pointer: coarse)').matches
      toast(walk?(isTouch?'第三人称漫步 · 方向键移动，右侧跳跃，滑屏环顾':'第三人称漫步 · WASD 移动，Shift 疾跑，空格跳跃/翻越'):'自由飞行 · WASD 飞行，空格/Q 升降，滚轮调速')
    }
  }

  function goOverview(){
    closePopovers()
    stopTour(false)
    closeMemoryCard()
    if(isWinter)actor.frame([107,51,-54],[treeSite[0],11,treeSite[2]])
    else actor.frame([152,62,-16],[-22,6,-18])
    syncViewUi()
    toast('已切换至校园高空全景')
  }

  function resetNorth(){
    stopTour(false)
    actor.setView(0,actor.fly?-.22:-.085)
    toast('已回正北方向')
  }

  // ---------- Auto Tour ----------
  function stopTour(showMsg=false){
    if(!tourTimer)return
    clearInterval(tourTimer)
    tourTimer=null
    const btn=$('#btn-tour')
    btn.classList.remove('running')
    btn.querySelector('.tour-ic').innerHTML=icon('play')
    $('#tour-lbl').textContent='自动漫游'
    $('#btn-settings').classList.remove('has-dot')
    if(showMsg)toast('已暂停自动漫游，可随时自由探索')
  }

  function toggleTour(){
    closePopovers()
    if(tourTimer){stopTour(true);return}
    ensureAudio()
    tourIndex=currentSpot?data.spots.indexOf(currentSpot):0
    if(tourIndex<0)tourIndex=0
    const btn=$('#btn-tour')
    btn.classList.add('running')
    btn.querySelector('.tour-ic').innerHTML=icon('pause')
    $('#tour-lbl').textContent='暂停漫游'
    $('#btn-settings').classList.add('has-dot')
    selectSpot(data.spots[tourIndex].id,true,true)
    toast('开始自动漫游（12 景），操作画面可随时接管')
    tourTimer=setInterval(()=>{
      tourIndex++
      if(tourIndex>=data.spots.length){
        stopTour(false)
        toast('十二处校园风景已巡游完毕')
        return
      }
      selectSpot(data.spots[tourIndex].id,true,true)
    },9000)
  }

  function setHudHidden(hide){
    hudHidden=!!hide
    if(hudHidden){closePopovers();closeAllModals()}
    document.body.classList.toggle('hud-hidden',hudHidden)
    $('#hud-restore').hidden=!hudHidden
    if(hudHidden)toast('界面已隐藏，按 H 键恢复')
  }

  // ---------- Wire All UI Buttons ----------
  $('#radar-north').onclick=()=>{ensureAudio();resetNorth()}
  $('#radar-expand').onclick=()=>{ensureAudio();openModal('map-modal')}
  $('#btn-view').onclick=e=>{e.stopPropagation();ensureAudio();setPopover('view')}
  $('#btn-weather').onclick=e=>{e.stopPropagation();ensureAudio();setPopover('weather')}
  $('#btn-settings').onclick=e=>{e.stopPropagation();ensureAudio();setPopover('settings')}

  $('#mode-walk').onclick=()=>{ensureAudio();setWalkMode(true);closePopovers()}
  $('#mode-fly').onclick=()=>{ensureAudio();setWalkMode(false);closePopovers()}
  $('#btn-overview').onclick=()=>{ensureAudio();goOverview()}
  $('#btn-north-quick').onclick=()=>{ensureAudio();closePopovers();resetNorth()}

  $('#toggle-labels').onchange=e=>{
    labelsVisible=!!e.target.checked
    labelsEl.hidden=!labelsVisible
    e.target.closest('.pop-switch')?.setAttribute('aria-checked',String(labelsVisible))
    savePrefs()
    toast(labelsVisible?'已开启 3D 建筑地标':'已隐藏 3D 建筑地标')
  }

  $('#toggle-sound').onchange=e=>{
    ensureAudio()
    const on=audio.toggle()
    e.target.checked=on
    e.target.closest('.pop-switch')?.setAttribute('aria-checked',String(on))
    toast(on?'环境音效已开启':'环境音效已静音')
  }

  $('#btn-tour').onclick=toggleTour
  $('#btn-map-open').onclick=()=>{ensureAudio();openModal('map-modal')}
  $('#btn-guide').onclick=()=>{ensureAudio();openModal('guide-modal')}
  $('#btn-hide-hud').onclick=()=>{closePopovers();setHudHidden(true)}
  $('#hud-restore').onclick=()=>setHudHidden(false)

  $('#btn-fullscreen').onclick=async()=>{
    closePopovers()
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{toast('当前浏览器暂不支持一键全屏')}
  }
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement
    const btn=$('#btn-fullscreen')
    btn.classList.toggle('active',full)
    btn.querySelector('.fs-ic').innerHTML=icon(full?'shrink':'expand')
    $('#fs-lbl').textContent=full?'退出全屏':'全屏浏览'
  })

  $('#memory-close').onclick=closeMemoryCard
  $('#memory-prev').onclick=()=>stepSpot(-1)
  $('#memory-next').onclick=()=>stepSpot(1)
  $('#memory-walk-here').onclick=()=>{if(currentSpot){ensureAudio();stopTour(false);walkToSpot(currentSpot)}}
  $('#memory-fly-here').onclick=()=>{if(currentSpot){ensureAudio();stopTour(false);flyToSpot(currentSpot)}}

  $$('[data-close]').forEach(btn=>btn.onclick=()=>closeModal(btn.dataset.close))
  $$('.overlay').forEach(ov=>ov.addEventListener('click',e=>{if(e.target===ov)closeModal(ov.id)}))

  document.addEventListener('pointerdown',e=>{
    if(!openPopover)return
    if(!e.target.closest('.hud-pop')&&!e.target.closest('.orb-btn'))closePopovers()
  })

  // ---------- Desktop Keyboard & Canvas Pointer Controls ----------
  addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.repeat)return
    if(e.target?.closest?.('input,textarea,select'))return
    if(e.code==='Escape'){
      if(openPopover){closePopovers();return}
      if(!$('#map-modal').hidden||!$('#guide-modal').hidden){closeAllModals();return}
      if(!$('#memory-card').hidden){closeMemoryCard();return}
      if(hudHidden){setHudHidden(false);return}
      return
    }
    if(e.code==='KeyM'){
      e.preventDefault()
      if($('#map-modal').hidden)openModal('map-modal')
      else closeModal('map-modal')
      return
    }
    if(e.code==='KeyH'){setHudHidden(!hudHidden);return}
    if(!$('#map-modal').hidden||!$('#guide-modal').hidden)return
    ensureAudio()
    if(e.code==='Space')e.preventDefault()
    if(e.code==='KeyV'){setWalkMode(actor.fly);return}
    if(e.code==='KeyR'){
      actor.changeOutfit()
      syncViewUi()
      toast('人物 · '+actor.outfit)
      return
    }
    if(e.code==='KeyT'){
      if(isWinter){winter.change();syncWeatherUi();toast('降雪 · '+winter.label)}
      else{sky.change();syncWeatherUi();toast('天气 · '+sky.label)}
      return
    }
    if(isWinter){
      if(/^Digit[1-5]$/.test(e.code)){
        winter.seek(Number(e.code.slice(-1))-1)
        syncWeatherUi()
        toast('冬日 · '+winter.label)
        return
      }
      if(e.code==='KeyP'){
        winter.play()
        syncWeatherUi()
        toast(winter.playing?'冬日时段流动中':'已定格当前时段')
        return
      }
      if(e.code==='KeyL'){
        const on=winter.toggleTree()
        syncWeatherUi()
        toast(on?'操场圣诞树灯已开启':'操场圣诞树灯已关闭')
        return
      }
    }
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)){
      stopTour(false)
      closePopovers()
    }
    actor.press(e.code)
  })
  addEventListener('keyup',e=>actor.keys.delete(e.code))
  addEventListener('blur',releaseInput)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInput()})

  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{
    if(!$('#map-modal').hidden||!$('#guide-modal').hidden)return
    actor.scroll(e.deltaY)
  }
  let skipLockOnUp=false
  canvas.onpointerdown=e=>{
    ensureAudio()
    stopTour(false)
    skipLockOnUp=!!openPopover
    if(openPopover)closePopovers()
    if(document.pointerLockElement)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:0})
  }
  const pinch=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
  canvas.onpointermove=e=>{
    if(document.pointerLockElement){actor.look(e.movementX,e.movementY);return}
    const q=pointers.get(e.pointerId)
    if(!q)return
    const dx=e.clientX-q.x,dy=e.clientY-q.y
    const d=pointers.size===2?pinch():0
    q.x=e.clientX;q.y=e.clientY;q.moved+=Math.hypot(dx,dy)
    if(d)actor.scroll((d-pinch())*3)
    else actor.look(dx,dy)
  }
  canvas.onpointerup=e=>{
    const q=pointers.get(e.pointerId)
    if(!skipLockOnUp&&q?.moved<4&&e.pointerType==='mouse'&&e.button===0){
      canvas.requestPointerLock?.()?.catch(()=>{})
    }
    pointers.delete(e.pointerId)
  }
  canvas.onpointercancel=e=>pointers.delete(e.pointerId)

  // ---------- Mobile Free-Flight Joystick & Altitude Rocker ----------
  function bindJoystick(wrapEl,knobEl,onVector){
    let activeId=null
    const maxR=34
    const reset=()=>{activeId=null;wrapEl.classList.remove('active');knobEl.style.transform='translate3d(0px,0px,0px)';onVector(0,0)}
    const update=(cx,cy)=>{
      const rect=wrapEl.querySelector('.stick-base').getBoundingClientRect()
      let dx=cx-(rect.left+rect.width/2),dy=cy-(rect.top+rect.height/2)
      const dist=Math.hypot(dx,dy)
      if(dist>maxR){dx=dx/dist*maxR;dy=dy/dist*maxR}
      knobEl.style.transform=`translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0px)`
      const norm=Math.min(1,dist/maxR)
      if(norm<.08){onVector(0,0);return}
      const curved=((norm-.08)/.92)**1.35
      onVector((dx/(dist||1))*curved,(dy/(dist||1))*curved)
    }
    wrapEl.addEventListener('pointerdown',e=>{
      if(activeId!==null)return
      e.preventDefault();e.stopPropagation();ensureAudio();stopTour(false)
      activeId=e.pointerId;wrapEl.classList.add('active')
      try{wrapEl.setPointerCapture(e.pointerId)}catch{}
      update(e.clientX,e.clientY)
    })
    wrapEl.addEventListener('pointermove',e=>{if(e.pointerId===activeId){e.preventDefault();update(e.clientX,e.clientY)}})
    const end=e=>{if(e.pointerId===activeId)reset()}
    wrapEl.addEventListener('pointerup',end)
    wrapEl.addEventListener('pointercancel',end)
    wrapEl.addEventListener('lostpointercapture',end)
  }
  bindJoystick($('#stick-move'),$('#knob-move'),(x,y)=>{actor.stick.x=x;actor.stick.y=y})

  const bindAltHold=(btnEl,keyCode)=>{
    let pid=null
    const stop=()=>{if(pid===null)return;pid=null;btnEl.classList.remove('pressed');actor.keys.delete(keyCode)}
    btnEl.addEventListener('pointerdown',e=>{
      e.preventDefault();e.stopPropagation();ensureAudio();stopTour(false)
      pid=e.pointerId;btnEl.classList.add('pressed')
      try{btnEl.setPointerCapture(e.pointerId)}catch{}
      actor.keys.add(keyCode)
    })
    btnEl.addEventListener('pointerup',e=>{if(e.pointerId===pid)stop()})
    btnEl.addEventListener('pointercancel',e=>{if(e.pointerId===pid)stop()})
    btnEl.addEventListener('lostpointercapture',stop)
  }
  bindAltHold($('#btn-alt-up'),'Space')
  bindAltHold($('#btn-alt-down'),'KeyQ')

  // ---------- Mobile Cross D-Pad & Jump Button (Walk Mode) ----------
  const jumpBtn=$('#walk-jump')
  let jumpPid=null
  const endJump=e=>{if(jumpPid===null||(e&&e.pointerId!==jumpPid))return;jumpPid=null;jumpBtn.classList.remove('pressed');actor.keys.delete('Space')}
  jumpBtn.addEventListener('pointerdown',e=>{
    e.preventDefault();e.stopPropagation();ensureAudio();stopTour(false)
    if(jumpPid!==null)return
    jumpPid=e.pointerId;jumpBtn.classList.add('pressed')
    try{jumpBtn.setPointerCapture(e.pointerId)}catch{}
    actor.press('Space')
  })
  jumpBtn.addEventListener('pointerup',endJump)
  jumpBtn.addEventListener('pointercancel',endJump)
  jumpBtn.addEventListener('lostpointercapture',endJump)

  const walkGrid=$('#wp-grid')
  let wpPid=null,lastFwdTap=0,wpSprint=false
  const wpEls={fwd:$('#wp-fwd'),back:$('#wp-back'),left:$('#wp-left'),right:$('#wp-right'),core:$('#wp-core')}
  function applyWalkPad(fwd,right,sprint){
    const spr=fwd>0&&sprint
    wpEls.fwd.classList.toggle('pressed',fwd>0)
    wpEls.fwd.classList.toggle('sprinting',spr)
    wpEls.back.classList.toggle('pressed',fwd<0)
    wpEls.left.classList.toggle('pressed',right<0)
    wpEls.right.classList.toggle('pressed',right>0)
    wpEls.core.classList.toggle('sprinting',spr)
    actor.stick.x=right
    actor.stick.y=-fwd
    if(spr)actor.keys.add('Sprint')
    else actor.keys.delete('Sprint')
  }
  function readPad(cx,cy){
    const rect=walkGrid.getBoundingClientRect()
    const nx=((cx-rect.left)/rect.width)*2-1,ny=((cy-rect.top)/rect.height)*2-1
    if(Math.hypot(nx,ny)<.22)return {fwd:0,right:0}
    return {fwd:ny<-.26?1:ny>.26?-1:0,right:nx<-.26?-1:nx>.26?1:0}
  }
  walkGrid.addEventListener('pointerdown',e=>{
    if(wpPid!==null)return
    e.preventDefault();e.stopPropagation();ensureAudio();stopTour(false)
    wpPid=e.pointerId
    try{walkGrid.setPointerCapture(e.pointerId)}catch{}
    const v=readPad(e.clientX,e.clientY)
    if(v.fwd>0){
      const now=performance.now()
      if(now-lastFwdTap<340)wpSprint=true
      lastFwdTap=now
    }else wpSprint=false
    applyWalkPad(v.fwd,v.right,wpSprint)
  })
  walkGrid.addEventListener('pointermove',e=>{
    if(e.pointerId!==wpPid)return
    e.preventDefault()
    const v=readPad(e.clientX,e.clientY)
    if(v.fwd<=0)wpSprint=false
    applyWalkPad(v.fwd,v.right,wpSprint)
  })
  const endPad=e=>{if(e.pointerId===wpPid){wpPid=null;wpSprint=false;applyWalkPad(0,0,false)}}
  walkGrid.addEventListener('pointerup',endPad)
  walkGrid.addEventListener('pointercancel',endPad)
  walkGrid.addEventListener('lostpointercapture',endPad)

  // Initial UI sync
  syncViewUi()
  syncWeatherUi()
  syncBodyState()

  let elapsed=0,nextRadar=0,nextFps=0,nextPerf=0,lastPinsMoving=false,lastRadarTf='',lastAltText='',lastSprinting=false
  function update(dt,fps=60,perf=null){
    elapsed+=dt
    const modalOpen=!mapModalEl.hidden||!guideModalEl.hidden
    audio.update(sky.rain,modalOpen)
    actor.update(dt,sky.rain)

    if(fpsVisible&&!hudHidden&&elapsed>=nextFps){
      nextFps=elapsed+.35
      fpsBadge.textContent=`${Math.round(fps)} FPS · ${quality.label}`
    }
    if(perfMode&&perfPanelEl&&perf&&!hudHidden&&elapsed>=nextPerf){
      nextPerf=elapsed+.25
      perfPanelEl.textContent=
        `${quality.label} (${perf.backend})  ${perf.fps} FPS | 1%L ${perf.low1} | ${perf.frameMs.toFixed(1)}ms\n`+
        `DC ${perf.calls} (${perf.passes||0}p) | Tris ${(perf.triangles/1e6).toFixed(2)}M | DPR ${perf.dpr.toFixed(2)}\n`+
        `CPU ui ${perf.uiMs.toFixed(1)} crd ${perf.crowdMs.toFixed(1)} nat ${(perf.natureMs||0).toFixed(1)} ren ${perf.renderMs.toFixed(1)}`
    }

    // Detect camera motion for subtle 3D pin fade
    const p=camera.position
    const moved=Math.hypot(p.x-lastCamX,p.y-lastCamY,p.z-lastCamZ)+Math.abs(actor.yaw-lastYaw)*4+Math.abs(actor.pitch-lastPitch)*4
    lastCamX=p.x;lastCamY=p.y;lastCamZ=p.z;lastYaw=actor.yaw;lastPitch=actor.pitch
    if(moved>.06)movingFrames=8
    else if(movingFrames>0)movingFrames--
    const pinsMoving=movingFrames>0
    if(pinsMoving!==lastPinsMoving){labelsEl.classList.toggle('pins-moving',pinsMoving);lastPinsMoving=pinsMoving}

    updateWorldPins()

    if(elapsed>=nextRadar){
      nextRadar=elapsed+.05
      const ap=actor.pos
      const tx=Math.max(-245,Math.min(175,ap.x)),tz=Math.max(-195,Math.min(195,ap.z))
      const lookDeg=(-actor.yaw*180)/Math.PI
      const tf=`translate(${tx.toFixed(1)} ${tz.toFixed(1)}) rotate(${lookDeg.toFixed(1)})`
      if(tf!==lastRadarTf){
        lastRadarTf=tf
        radarFovEl?.setAttribute('transform',tf)
        if(!mapModalEl.hidden)fullMapFovEl?.setAttribute('transform',tf)
      }else if(!mapModalEl.hidden&&fullMapFovEl?.getAttribute('transform')!==tf){
        fullMapFovEl.setAttribute('transform',tf)
      }
      if(actor.fly&&droneAltEl){
        const altText=Math.max(0,Math.round(ap.y))+'m'
        if(altText!==lastAltText){droneAltEl.textContent=altText;lastAltText=altText}
      }
      if(actor.sprinting!==lastSprinting){
        document.body.classList.toggle('is-sprinting',actor.sprinting)
        lastSprinting=actor.sprinting
      }
      if(!isWinter&&sky.current===0)syncTheme()
    }
  }

  return {
    update,
    syncViewUi,
    syncWeatherUi,
    selectSpot,
    getState:()=>({
      fly:actor.fly,outfit:actor.outfit,season:isWinter?'winter':'daily',
      weather:sky.label,selected:currentSpot?.id??null,labels:labelsVisible,
      position:actor.pos.toArray(),
    }),
  }
}
