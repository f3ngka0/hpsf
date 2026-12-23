import * as T from 'three/webgpu'

// Each board owns its text and chalk outline in a 320 × 260 drawing space.
export const editions=[
  '东坡湖畔|把晚霞折成一只纸船|放进教学楼的倒影里|M25 161L289 157L218 212H102ZM153 15L151 145H54ZM171 32L259 143H171ZM26 229Q90 218 168 231T300 227',
  '冬日观星|先找三颗排成一线的亮星|再沿着猎户的腰带去找天狼星|M37 23L132 48L223 25L201 112L168 124L135 136L76 229L247 214L201 112M135 136L132 48M223 25L270 64L292 13',
  '风从海上来|翻开合浦的旧海图|听一听帆影里的故事|M17 176Q186 211 301 162L254 222H71ZM152 13V187M147 23Q46 46 58 157L147 151ZM147 67L72 81M147 109L60 119M170 49Q258 61 262 155H171ZM173 99L246 106',
  '操场来信|最后一圈，听见有人喊我的名字|风把加油声送过了弯道|M22 242Q240 228 173 119T137 11M98 241Q259 209 186 117T150 11M183 242Q294 205 206 112T165 11M25 211L288 180M54 188L268 161',
  '榕树日记|气根从枝头垂下，慢慢扎进泥土|许多年后，一棵树也能长成一片林|M143 234L150 135L91 83L161 123L214 62L173 145L188 234M141 153C-22 194 8 68 69 78Q68 20 135 38Q207 -15 244 62C337 79 300 190 176 158M73 169V212M93 164V231M227 168V225',
  '小小电路|合上开关之前，先画一张电路图|电流能绕一圈回到电源吗？|M141 194H39V60H120A40 40 0 1 1 200 60A40 40 0 1 1 120 60M200 60H280V194H177M141 151V235M176 174V216M131 31L189 89M131 89L189 31',
  '课间十分钟|从窗边望出去，找一找远处的绿|下节课见，先让眼睛歇一歇|M4 207L109 52L189 176L240 82L316 211ZM75 103L109 90L135 94M40 223H260M199 41Q212 27 225 41Q238 28 251 39',
  '校刊征稿|写一写你最熟悉的那条校道|诗歌、速写和小小说都欢迎|M37 218L74 141L227 15L270 64L117 190ZM75 143L116 189M61 173L85 201M209 32L251 80M104 229H289',
  '月亮值班表|从新月到满月，再回到新月|画下同一时刻，不同夜晚的月亮|M152 23C23 54 57 239 190 233Q253 222 273 153C177 212 88 105 152 23ZM217 41L224 69L253 77L226 84L218 112L211 83L184 76L211 69Z',
  '掌心的海|螺旋的贝壳，细密的生长纹|一圈一圈，留下潮汐的记忆|M162 124C199 71 239 150 185 175C92 218 61 63 161 43C298 13 322 211 180 230Q87 240 27 188L81 119',
  '三分线外|球在空中画出弧线|落进篮网，也落进放学的铃声|M52 126A108 108 0 1 0 268 126A108 108 0 1 0 52 126M71 188L244 57M88 44L229 209M52 109Q134 99 173 18M143 233Q175 160 268 150',
  '叶脉书签|捡一枚完整的落叶，夹在旧报纸里|压平晾干，记下日期与树名|M52 209Q7 67 285 22Q266 254 52 209ZM18 236L264 41M92 178L81 97M147 136L143 71M89 180L195 179M164 123L232 124',
  '书页之间|和同桌交换一本读完的书|在扉页夹一张手写的推荐卡|M159 70Q102 26 22 49V206Q97 186 159 223Q211 186 302 206V49Q210 26 159 70V223M46 86L128 98M46 112L128 124M46 138L128 150M187 96L275 82M187 123L275 109',
  '校园气象站|看云朵往哪里走，听旗绳怎样响|今天的风，从哪个方向来？|M77 164C-12 162 17 66 79 80C86 -7 235 9 228 84C320 57 332 171 245 165ZM87 187L64 220M160 185L135 225M228 185L198 230',
  '白鹭停在哪儿|浅水边，一只白鹭收起翅膀|我们在岸上轻轻放慢脚步|M24 161Q149 65 231 146C195 104 119 24 229 31L301 51L223 54Q171 51 248 140Q231 209 24 161ZM140 181L112 233M158 184L151 232M76 236H203',
  '黑白之间|先唱一遍旋律，再试着用左手伴奏|音乐教室的门，留了一条小缝|M18 55H302V214H18ZM58 56V213M98 56V213M138 56V213M178 56V213M218 56V213M258 56V213',
  '海上明珠|一层又一层的珍珠质|在贝壳里，藏住柔和的光|M16 154Q164 300 305 154Q177 190 16 154C-6 72 123 -16 240 46Q316 84 305 154M74 146L37 92M238 147L277 92M159 69V31M119 76L95 40M205 77L224 42',
  '尺规作图|圆规两脚的间距保持不变|试一试，把圆周分成相等的六段|M160 18L254 72V180L160 234L66 180V72ZM66 72L254 180M66 180L254 72M160 18V234',
  '单车慢行|下课人多，推车走过校门|把车停进白线，留出一条通道|M68 168L121 81L161 168H68M110 58L161 168L228 81H121M93 57H133M255 168L214 35H257',
  '橙黄橘绿|剥开一颗砂糖橘|冬天就有了清甜的气味|M158 66C13 -12 16 262 157 222C298 259 314 -13 158 66ZM156 63Q158 24 117 9M155 56Q188 -1 245 14Q227 63 155 56M94 115Q79 136 92 162',
  '我们的合唱|第一声从后排响起|第二声，整个班都跟上了|M76 179V64L236 22V152M78 91L236 50M13 121H302M13 149H302M13 177H302M13 205H302M13 233H302',
  '借一束光|一支铅笔，半杯清水|从侧面看，笔杆为什么弯了？|M65 36L89 232H232L257 36M76 108H246M94 9L161 108L186 204M109 6L177 108L201 205H186',
  '写给明年|把今天想做的事装进信封|等木棉再开，一起拆开读|M17 48H302V222H17ZM18 49L159 159L302 48M17 222L120 134M302 222L197 134',
  '潮起北部湾|退潮后的沙滩上，谁留下了脚印？|带走观察笔记，留下小小的家|M81 123C74 238 247 237 242 123Q168 85 81 123ZM80 142L32 127L10 170M239 142L285 129L313 171M97 180L48 177L29 216M223 179L270 177L291 217M92 121Q13 104 40 23L63 60L97 39Q112 81 76 107M225 121Q309 104 280 23L257 60L226 39Q208 81 245 107',
  '早读时光|天色一点点亮起来|走廊里，书声一间接着一间|M12 178H309M62 179A98 98 0 0 1 258 179M159 53V10M64 88L38 54M256 89L291 48M57 199H264M98 221H215',
  '春芽实验|棉花铺底，每天记录绿豆芽的高度|第一片叶子，是哪天展开的？|M160 230Q176 114 120 76M158 136Q40 147 24 44Q138 22 158 136ZM163 155Q158 21 294 26Q298 128 163 155ZM76 234Q163 193 250 234',
  '看见声音|拨一拨伸出桌沿的直尺|伸出的部分越短，音调怎样变？|M10 124H310M11 126Q30 -73 68 125T125 125T182 125T239 125T296 125M10 226H306',
  '绳彩飞扬|双脚轻轻点地，手腕带动跳绳|一分钟，看看自己能跳多少下|M34 127C-7 328 314 237 285 91C264 -11 68 21 90 121M22 75L44 71L51 126L26 130ZM78 121H101V178H78Z',
  '镜头里的校园|同一个角落，清晨和傍晚各拍一张|对照照片，找一找影子的变化|M19 73H87L112 37H211L236 73H301V220H19ZM43 95H75V117H43ZM129 146Q134 115 161 115',
  '灯下猜谜|一面是水，一面是山|山水相逢，猜一个字|M160 2V38M89 39H231V59H89ZM90 59C-8 94 54 176 91 180H230C274 176 320 90 230 59ZM91 180V199H230V180M160 200V243M143 201V239M177 201V239M120 60Q75 119 120 180M200 60Q245 118 200 180',
  '折纸社|沿虚线对折|让纸飞机从指尖起航|M14 123L304 21L222 230L144 170L103 206V146ZM104 146L304 21L143 170L103 206',
  '一方荷塘|雨珠滚过荷叶|一颗也没有留下|M159 181Q75 110 158 22Q240 110 159 181ZM154 177Q43 186 46 63L114 113M164 177Q277 189 275 63L204 113M158 198Q90 174 13 202Q108 254 299 202Q240 175 158 198',
  '晚风筝|线轴转呀转|云边多了一条长尾巴|M84 63L164 12L241 65L162 181ZM84 63L241 65M164 12L162 181Q129 242 222 224T295 252',
  '南方的雪|如果合浦下了雪|第一枚脚印会在哪里？|M160 12V248M58 71L262 189M58 189L262 71'
].map(row=>row.split('|'))

const grainPatterns=new Map()
function grainPattern(c,bg,body){
  const key=bg+'|'+body
  let tile=grainPatterns.get(key)
  if(!tile){
    tile=document.createElement('canvas')
    tile.width=tile.height=128
    const g=tile.getContext('2d')
    let s=273
    const r=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
    for(let i=0;i<900;i++){
      g.fillStyle=i%4?bg:body
      g.globalAlpha=.08+r()*.22
      g.fillRect(r()*128,r()*128,r()*3,r()*2)
    }
    grainPatterns.set(key,tile)
  }
  return c.createPattern(tile,'repeat')
}
export function edition(name){
  const match=/^(ave-gal|gal-n|gal-w)-art-(\d+)$/.exec(name)
  if(!match)return
  const [,wall,index]=match
  const [offset,count]={'ave-gal':[0,23],'gal-n':[23,7],'gal-w':[30,4]}[wall]
  if(+index<count)return offset+Number(index)
}

function draw(c,id,w){
  let seed=id+273
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const [title,a,b,shape]=editions[id]
  const [bg,head,line,body]=[
    '203d3c ffe7a1 97daca f6efe0','242e46 c1def7 ffda85 f8f0df','28444d f4a996 a8dadb f5f2db',
    '274139 b7e493 f6ce82 ece7d5','ede3c9 a54632 32746c 233f42','30363e f3c1d7 fdce86 ebe8d7'
  ][[7,13,20,24,28].includes(id)?4:[0,1,2,5,3,0,3,2,1,0,5,3,2][id%13]].split(' ').map(x=>'#'+x)
  c.fillStyle=bg;c.fillRect(0,0,w,512)
  const compact=id>=30,style=[0,1,2,3,1,0,3,2,1,3,0][id%11]
  // The two return walls have no central post. Let some titles span the bay.
  const banner=[23,25,27,28,31,33].includes(id)
  const reverse=style%2,tx=w*(reverse?.74:.26),ix=w-tx
  c.lineJoin=c.lineCap='round'
  function stroke(path,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(path))
  }
  c.globalAlpha=.27
  for(let layer=0;layer<2;layer++){
    let d='M-10 525'
    for(let x=0;x<=w+100;x+=50){
      const h=457+layer*28
      d+='L'+x+' '+(h+Math.sin(x/(70+id*3)+id+layer)*29+rand()*12)
    }
    c.fillStyle=layer?head:line;c.fill(new Path2D(d+'V530Z'))
  }
  c.globalAlpha=.75
  if(style===0||style===3){
    c.strokeStyle=line;c.lineWidth=3;c.strokeRect(25,24,w-50,464)
    for(const x of [19,w-89])for(const y of [18,424])stroke('M'+x+' '+y+'h70v70h-70Z',head,3)
  }else for(let i=0;i<16;i++){
    const x=42+rand()*(w-84),y=35+rand()*49
    stroke('M'+x+' '+y+'l5 -12l4 12l12 5l-12 4l-4 12l-5 -12l-12 -4Z',i%2?head:line,2)
  }
  c.globalAlpha=1
  c.save()
  c.translate(banner?w*.23:ix,banner?316:260)
  const scale=banner?1.04:compact?1.19:1.43
  c.scale(scale,scale);c.translate(-160,-130)
  c.fillStyle=line;c.globalAlpha=.105;c.fill(new Path2D(shape));c.globalAlpha=1
  stroke(shape,line,4)
  c.translate(1.8,-1.3);stroke(shape,body,1.2)
  function dot(x,y,r,fill=true){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=head;c.strokeStyle=head;c.lineWidth=3
    if(fill)c.fill();else c.stroke()
  }
  if(id===1)for(const p of [[37,23],[132,48],[223,25],[201,112],[168,124],[135,136],[76,229],[247,214],[270,64],[292,13]])dot(...p,5)
  if(id===15)for(const x of [58,98,178,218,258]){c.fillStyle=head;c.fillRect(x-10,56,20,96)}
  if(id===16)dot(160,115,44)
  if(id===17)dot(160,126,108,false)
  if(id===18){dot(68,168,58,false);dot(255,168,58,false)}
  if(id===20){dot(61,179,16);dot(221,152,16)}
  if(id===23){dot(132,99,8);dot(171,99,8)}
  if(id===28)dot(160,146,56,false)
  if(id===33){
    c.translate(160,130)
    for(let i=0;i<6;i++){c.rotate(Math.PI/3);stroke('M-30 -95L0 -66L30 -95M-16 -48L0 -32L16 -48',body,4)}
  }
  c.restore()
  c.textAlign='center';c.textBaseline='middle'
  const max=w*(banner?.529:.423)
  const size=Math.min(compact?101:143,max/title.length)
  c.font='bold '+size+'px '+(style===2?'SimSun':'KaiTi')+',serif'
  for(let i=0;i<title.length;i++){
    c.save();c.translate((banner?w*.5:tx)+(i-(title.length-1)/2)*size,(banner?140:181)+(style===1?Math.sin(i*1.5)*15:rand()*9))
    c.rotate((rand()-.5)*.13)
    c.fillStyle=line;c.globalAlpha=.37;c.fillText(title[i],4,5)
    c.globalAlpha=1;c.fillStyle=head;c.fillText(title[i],0,0);c.restore()
  }
  if(banner)stroke('M'+w*.26+' 223q'+w*.22+' 14 '+w*.48+' 0',line,4)
  else if(style!==3)stroke('M'+(tx-max*.4)+' 268q'+max*.4+' '+(style===2?25:-9)+' '+max*.8+' 0',line,3)
  c.fillStyle=body;c.font=(compact?39:44)+'px KaiTi,serif'
  const textX=banner?w*.68:tx
  c.fillText(a,textX,banner?302:326,max);c.fillText(b,textX,banner?370:390,max)
  // Dry pigment breaks up the contours via a cached tileable speckle pattern.
  c.save()
  c.translate(-(id*37%128),-(id*53%128))
  c.fillStyle=grainPattern(c,bg,body)
  c.fillRect(id*37%128,id*53%128,w,512)
  c.restore()
}

export function illustrate(mesh,quality){
  const id=edition(mesh.name)
  if(id===undefined)return
  const logicalW=id>=30?1056:1664
  const scale=quality?.shaderTier==='lite'?.25:.5
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(logicalW*scale);canvas.height=Math.round(512*scale)
  const ctx=canvas.getContext('2d')
  ctx.scale(scale,scale)
  draw(ctx,id,logicalW)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.flipY=false
  mesh.material=new T.MeshStandardMaterial({name:'mural-'+id,map,roughness:.95,side:T.FrontSide})
}
