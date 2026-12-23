import * as T from 'three/webgpu'

// Orthogonal to the modelled needles, each curved shoot carries a second
// fine layer. Draw tapered needles into an alpha atlas, with an opaque
// corner for the bark, powder and individually modelled needles.
export function needleTexture(rng){
  const n=512,data=new Uint8Array(4*n*n)
  data.fill(255)
  for(let i=3;i<data.length;i+=4)data[i]=0
  function line(x,y,u,v,r,level){
    const count=Math.ceil(Math.hypot(u-x,v-y))
    for(let k=0;k<count;k++){
      const t=k/count,w=r*(1-.89*t*t)
      const cx=x+(u-x)*t,cy=y+(v-y)*t
      for(let j=Math.round(cy-w);j<=cy+w;j++)for(let i=Math.round(cx-w);i<=cx+w;i++){
        if(j<0||j>=n||i<0||i>=n)continue
        const d=Math.hypot(cx-i,cy-j)
        if(d>w)continue
        const a=4*(i+j*n)
        data[a]=data[a+1]=data[a+2]=level*(.63+.37*t)*(.76+.24*(1-d/w))
        data[a+3]=255
      }
    }
  }
  line(256,0,256,511,13,114)
  for(let i=0;i<180;i++){
    const t=rng(),x=(i%2?1:-1)*(.52+.47*rng())*(1-t**1.6)
    line(256,418*t,256+x*250,Math.min(510,418*t+54+132*rng()),2.5+4*rng(),161+94*rng())
  }
  for(let y=0;y<48;y++)for(let x=0;x<48;x++)data.fill(255,4*(y*n+x),4*(y*n+x+1))
  const tex=new T.DataTexture(data,n,n)
  tex.generateMipmaps=true
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}

// One whorl is made of individual curved boughs, with +Z pointing out
// from the trunk. The outer shoots carry the most snow and bend furthest.
export function bough(length,load,rng,seasonal=false,detail=1){
  const expansion=[]
  const pos=[],rgb=[],idx=[],uv=[]
  const green=[0x164635,0x235a41,0x417654,0x386545,0x5f8553].map(c=>new T.Color(c))
  const white=new T.Color(0xe7f2ff),bark=new T.Color(0x553a27)
  function v(x,y,z,color,light=1,u=.034,t=.034){
    uv.push(u,t)
    if(seasonal)expansion.push(0,0,0,0)
    pos.push(x,y,z)
    rgb.push(color.r*light,color.g*light,color.b*light)
    return pos.length/3-1
  }
  const d=Math.max(.25,Math.min(1,detail))
  const drop=(.079+load*.104)*length
  const spine=t=>.12*Math.sin(t*5)-drop*t**1.66+Math.max(0,t-.78)**2*length*1.02
  const count=Math.max(3,Math.ceil((Math.ceil(length*1.45)+4)*(.45+.55*d)))
  const stemSides=d<.8?5:7
  for(let j=0;j<=count;j++){
    const u=j/count,r=(.014+length*.011)*(1-u*.91)
    for(let i=0;i<stemSides;i++){
      const a=i*Math.PI*2/(stemSides-1)
      const k=v(Math.cos(a)*r,spine(u)+Math.sin(a)*r,length*u,bark)
      if(i&&j)idx.push(k-stemSides-1,k-stemSides,k,k-stemSides-1,k,k-1)
    }
  }

  // Each side branch has a central ridge of snow, drooping side shoots,
  // and individual radiating needles. Interrupt the ridge before the tips.
  function spray(start,side,run,bend,width,cover){
    const shade=green[Math.floor(rng()*3)+1]
    const phase=rng()*6.28,fall=rng()*.18
    const steps=Math.max(4,Math.round((seasonal?16:11)*(.35+.65*d))),angle=Math.atan2(side,run)
    const ux=Math.cos(angle),uz=-Math.sin(angle)
    for(let j=0;j<=steps;j++){
      const u=j/steps
      const x=side*u,y=spine(start)+bend*u-fall*Math.sin(Math.PI*u)+.16*u**4,z=length*start+run*u
      const w=width*(.44+Math.sin(u*3.4)*.55)*(1-u**5)
      const cap=cover*Math.max(0,Math.sin((u-.04)*3.5))**.57
      const powder=cap*(1+.17*Math.sin(phase+13*u)+(seasonal?.052:.16)*(rng()-.5))*(seasonal?.68:1)
      // A continuous, rounded roll of snow sits over a narrow woody core.
      // Both ends taper into the greenery, leaving the new tips exposed.
      const sides=Math.max(4,Math.round((seasonal?14:8)*(.4+.6*d)))
      for(let k=0;k<=sides;k++){
        const a=k*Math.PI*2/sides
        const reach=Math.cos(a)*(.024+powder*(w+.062)*1.24)
        const h=Math.sin(a)*(.022+.155*powder)+powder*.085
        const snowy=cover>0&&j>0&&j<steps-1&&k<sides*.75
        const i=v(x+ux*reach,y+h,z+uz*reach,snowy&&!seasonal?white:shade,snowy?.83+.14*rng():.45)
        if(seasonal){
          // Store a bare twig plus the exact offset to the loaded silhouette.
          const dr=reach-.024*Math.cos(a),dy=h-.022*Math.sin(a)
          pos[i*3]-=ux*dr
          pos[i*3+1]-=dy
          pos[i*3+2]-=uz*dr
          expansion[i*4]=ux*dr
          expansion[i*4+1]=dy
          expansion[i*4+2]=uz*dr
          expansion[i*4+3]=snowy?Math.min(1,powder*2):0
        }
        if(j&&k)idx.push(i-sides-2,i-1,i,i-sides-2,i,i-sides-1)
      }
      if(j===steps)continue
      const needles=d>=.95?7:Math.max(1,Math.round(7*d*d))
      for(const sign of [-1,1]){
        const len=(w+.074)*(.74+rng()*.73)
        const dx=ux*sign*len-uz*.164,dz=uz*sign*len+ux*.164
        const dy=.042-rng()*.28+(start>.82?.056:0)
        const tint=green[Math.floor(rng()*green.length)]
        const cos=dz/Math.hypot(dx,dz),sin=-dx/Math.hypot(dx,dz)
        const lean=(rng()-.5)*1.77
        const segs=d<.75?1:2
        for(let m=0;m<=segs;m++){
          const t=m/segs
          for(const s of [-1,1]){
            const q=s*(.095+.06*Math.sin(t*3))*(seasonal?.68:1)*(d<.75?1.18:1)
            const i=v(x+dx*t+cos*q,y+dy*t+.044*Math.sin(t*3)+q*lean,z+dz*t+sin*q,
              tint,1.05+t*.63,s<0?.097:1,t)
            if(m&&s===1)idx.push(i-3,i-1,i,i-3,i,i-2)
          }
        }
        for(let m=0;m<needles;m++){
          const f=.11+rng()*.89,rx=x+dx*f,ry=y+dy*f+.044*Math.sin(f*3),rz=z+dz*f
          const a=m*2.4+phase,l=.046+rng()*.082
          const c=!seasonal&&cap>.61&&m%4===0?white:tint
          const b=v(rx,ry,rz,c,.68)
          v(rx+cos*.009,ry+.006,rz+sin*.009,c)
          v(rx+dx*.22+cos*Math.cos(a)*l,ry+Math.sin(a)*l+.032,rz+dz*.22+sin*Math.cos(a)*l,c,1.37)
          idx.push(b,b+1,b+2)
        }
      }
    }
  }
  const pairs=Math.max(2,Math.round((Math.ceil(length*1.53)+2)*(.55+.45*d)))
  for(let i=0;i<pairs;i++)for(const sign of [-1,1]){
    const t=(i+.21+.42*rng())/pairs*.91
    const size=Math.min(1,length*.37)*(.75+.49*rng())*(1-.46*t**2)
    const reach=size*(1-t**4)
    const snowy=rng()<load+.08?(.72+rng()*.55):0
    spray(t,sign*reach*(.71+rng()*.54),Math.min((1-t)*length,size*(.5+.59*rng())),
      .27-rng()*.53-.22*snowy,.315*size,snowy)
  }
  spray(.72,0,length*.29,spine(1)-spine(.72)+.06,.33,load)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  if(seasonal)g.setAttribute('mantle',new T.Float32BufferAttribute(expansion,4))
  return {geometry:g,spine,length}
}

// Small, overlapping scales build the silhouette instead of a solid cone.
export function pineCone(){
  const pos=[],colors=[],idx=[]
  for(let i=0;i<73;i++){
    const a=i*2.4,t=i/73,r=.38*Math.sin(Math.PI*(.08+t*.89))**.68
    const k=pos.length/3
    for(const [x,y,z] of [[0,0,-.1],[-.098,-.12,.014],[0,-.14,.084],[.098,-.12,.014],[0,-.217,.088]]){
      pos.push((r+z)*Math.sin(a)+x*Math.cos(a),.49-.86*t+y,(r+z)*Math.cos(a)-x*Math.sin(a))
      const c=new T.Color(z>.08?0xcca475:0x62402a)
      colors.push(c.r,c.g,c.b)
    }
    idx.push(k,k+1,k+2,k,k+2,k+3,k+1,k+4,k+2,k+2,k+4,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// Folded satin with a raised spine and split tails. The knot is added by
// the caller, allowing the same ribbon to sit on presents and branches.
export function bow(){
  const xyz=[],idx=[]
  for(const s of [-1,1])for(const tail of [false,true]){
    for(let j=0;j<=24;j++){
      const t=j/24,a=t*2*Math.PI
      for(let k=0;k<=4;k++){
        const q=k/2-1
        const x=tail?s*(.09+t*.53+.14*Math.sin(t*5)+q*.144):s*(.46*(1-Math.cos(a))+.055)
        const y=tail?-1.18*t+.14*(1-Math.abs(q))*t**10:
          .26*Math.sin(a)+.21*x*s+q*(.056+.15*Math.abs(x))
        const z=tail?.17*Math.sin(t*6)-.05*q*q:.215*Math.sin(a)+.057*(1-q*q)
        const i=xyz.length/3
        xyz.push(x,y,z)
        if(j&&k)idx.push(i-6,i-1,i,i-6,i,i-5)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
