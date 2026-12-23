import * as T from 'three/webgpu'

// Local print artwork for the game's east entrance, drawn once during loading.
function print(w,h,base,quality){
  const scale=quality?.shaderTier==='lite'?.5:.75
  const paper=document.createElement('canvas')
  paper.width=Math.round(w*scale)
  paper.height=Math.round(h*scale)
  const c=paper.getContext('2d')
  c.scale(scale,scale)
  const rect=(x,y,w,h,color)=>{
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  const text=(s,x,y,size,color,weight=500)=>{
    c.fillStyle=color
    c.font=weight+' '+size+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
    c.fillText(s,x,y)
  }
  const circle=(x,y,r,color)=>{
    c.fillStyle=color
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fill()
  }
  function finish(){
    const map=new T.CanvasTexture(paper)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=quality?.anisotropy??8
    return map
  }
  rect(0,0,w,h,base)
  return {c,rect,text,circle,finish}
}

export function sign(quality){
  const {c,rect,text,finish}=print(2080,288,'#25454e',quality)
  c.strokeStyle='#b8c0b1'
  c.lineWidth=6
  c.strokeRect(18,18,2044,252)
  c.textAlign='center'
  text('校  园  监  控  室',1040,182,132,'#f3ead2',700)
  rect(139,140,310,4,'#ccb989')
  rect(1631,140,310,4,'#ccb989')
  return finish()
}

export function noticeBoard(quality){
  const {c,rect,text,circle,finish}=print(2760,1120,'#244640',quality)
  const cream='#fff3d3',red='#a2392c',ink='#233831',teal='#125853'
  text('校 园 公 告 栏',90,147,88,cream,700)
  text('合浦师范学校     /     东门',2190,144,37,cream)
  rect(95,187,2565,5,'#dcb06e')
  function sheet(x,y,width,angle,color,paint){
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    rect(8,14,width,770,'rgba(0,0,0,.34)')
    rect(0,0,width,770,color)
    paint()
    for(const u of [26,width-26]){
      circle(u+2,25,10,'#403f35')
      circle(u,22,9,'#bd4d35')
      circle(u-2,19,3,'#fdad73')
    }
    c.restore()
  }
  sheet(96,247,550,-.021,'#f2bb64',()=>{
    circle(375,341,116,'#ffdf99')
    for(let i=0;i<3;i++){
      c.fillStyle=['#90ab91','#56867e','#32655b'][i]
      c.beginPath()
      c.moveTo(0,518)
      for(let x=0;x<=550;x+=5)c.lineTo(x,369+i*47+Math.sin(x*.014+i*3)*41)
      c.lineTo(550,570)
      c.lineTo(0,570)
      c.fill()
    }
    rect(0,561,550,209,'#175556')
    text('湖畔写生',48,132,93,ink,800)
    text('美术社   ·   周末户外课',52,199,36,teal)
    text('周六清晨   07:30',48,650,43,cream,700)
    text('东坡湖畔集合    请自备画具',48,708,30,cream)
  })
  sheet(720,244,624,.012,'#efe9d9',()=>{
    text('雨季出行提示',106,124,67,red,700)
    rect(42,163,540,5,red)
    const rows=[
      ['出门前请留意天气变化，','随身带好雨具。'],
      ['湖畔石阶湿滑，请慢行，','不要在水边追逐打闹。'],
      ['遇到雷雨请尽快进楼避雨，','远离树木和金属围栏。'],
      ['进教室前请收好雨伞，','保持走廊干燥。']
    ]
    rows.forEach(([a,b],i)=>{
      circle(66,228+i*119,9,red)
      text(a,97,242+i*119,34,ink)
      text(b,97,291+i*119,34,ink)
    })
    rect(43,686,540,3,red)
    text('校园广播站',403,734,29,red)
  })
  sheet(1410,247,580,-.01,'#b4352c',()=>{
    text('书页之间',53,164,109,cream,800)
    text('校 园 读 书 交 流 会',61,248,41,cream)
    for(let i=0;i<7;i++){
      c.fillStyle=i%2?'#b4352c':cream
      const y=335+i*18
      c.beginPath()
      c.moveTo(290,551)
      c.quadraticCurveTo(207,532,64,y)
      c.quadraticCurveTo(217,y-17,290,y+50)
      c.quadraticCurveTo(363,y-17,516,y)
      c.quadraticCurveTo(373,532,290,551)
      c.fill()
    }
    rect(61,609,450,3,cream)
    text('周五  16:30    中山图书馆',59,683,37,cream,700)
    text('带上一本你想分享的书',59,730,29,cream)
  })
  sheet(2064,232,582,.019,'#d9ebdf',()=>{
    text('校园活动一览',88,121,65,teal,700)
    rect(53,161,476,57,teal)
    text('时间',72,202,31,cream)
    text('活动',233,202,31,cream)
    text('地点',398,202,31,cream)
    const schedule=[['周一','合唱排练','音乐室'],['周二','晨跑','田径场'],['周三','书法交流','实训楼'],['周四','摄影课','东坡湖'],['周五','读书会','图书馆'],['周六','写生课','东坡湖']]
    schedule.forEach((row,i)=>{
      row.forEach((s,j)=>text(s,72+j*161,278+i*75,31,ink))
      rect(52,302+i*75,476,2,'#628071')
    })
    text('下雨时户外活动顺延',64,735,28,teal)
  })
  return finish()
}
