// Follow the original polyline chords in sports-complex and east-corridor.
// The rail is only 44–52 mm wide, so an ideal circular arc misses the tube.
export function railPaths(){
  const arc=(cx,a,b,n)=>Array.from({length:n+1},(_,i)=>{
    const t=a+(b-a)*i/n
    return [cx+43.95*Math.cos(t),-84+43.95*Math.sin(t)]
  })
  const west=arc(-41.5,.62*Math.PI,1.48*Math.PI,26)
  const start=-Math.asin(38/43.95)
  const north=[west.at(-1),[-41.5,-127.95],...arc(48.5,-Math.PI/2,start,8)]
  const east=arc(48.5,start,Math.asin(35.7/43.95),31)
  return {west,north,east}
}

export function perimeter({bank,line,ring,points,base,idx},stepScale=1){
  const {sin,cos,hypot,min,max,abs,sqrt,ceil}=Math
  function bar(a,b,y,width,depth,end=y){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=hypot(dx,dz)
    bank(t=>[a[0]+t*dx,y+(end-y)*t,a[1]+t*dz,-dz/len,dx/len],len,width,depth,.29)
  }
  function rail(path,y,floor,east=false){
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      const lerp=t=>a.map((v,k)=>v+(b[k]-v)*t)
      const length=hypot(a[0]-b[0],a[1]-b[1])
      if(east)bar(lerp(.29/length),lerp(1-.29/length),y+.012,.021,.043)
      else bar(a,b,y+.012,.022,.051)
      bar(a,b,floor+(east?.352:.272),.019,.029)
      // Interrupted drifts along the sheltered side, with deeper post collars.
      const n=Math.max(1,Math.round(length/2.5))
      for(let j=0;j<n;j++){
        const [x,z]=lerp(j/n)
        ring(x,floor,z,.071,.125,.16,.36)
        if((i+j)%5!==2)bar(lerp(j/n),lerp((j+1)/n),floor,.31,.128+.046*sin(i+j))
      }
    }
  }
  const {west,north,east}=railPaths()
  rail(west,1.04,.1)
  rail(north,1.06,.1)
  rail(east,1.16,.06,true)
  rail([[-17.35,-39.5],[-17.35,-33.2]],1,.14)
  rail([[-17.35,-31.2],[-17.35,-25.4]],1,.14)

  // Rounded rectangular caps sink into their support around the whole
  // perimeter. Local coordinates keep the wind lip tangent to curved seating.
  function cap(x,y,z,w,d,h,yaw=0,step=false){
    const grid=.035*stepScale
    const nx=max(2,ceil(w/grid)),nz=max(2,ceil(d/grid)),c=cos(yaw),s=sin(yaw)
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
      const u=(i/nx-.5)*w,v=(j/nz-.5)*d
      const X=x+u*c+v*s,Z=z-u*s+v*c
      const wave=.19*sin(X*7+Z*4)+.10*cos(13*Z-4*X)+.064*sin(31*X+17*Z)
      const edge=min(w/2-abs(u),d/2-abs(v))
      const roll=min(1,max(0,edge/(h*(1.1+wave))))
      const packed=step?.38+.74*(2*u/w)**2+.32*(.5-v/d):1
      const high=h*((1+wave)*sqrt(roll*(2-roll))*packed-.09)
      const k=base.length
      base.push(y)
      points.push(X,y+high,Z)
      if(i&&j)idx.push(k-nx-2,k-1,k,k-nx-2,k,k-nx-1)
    }
  }
  for(const a of [2.18,2.30,2.43,2.57]){
    const x=-41.5+44.55*cos(a),z=-84+44.55*sin(a)
    cap(x,.51,z,1.55,.42,.115,Math.PI/2-a)
    for(const sign of [-1,1])ring(x+sign*.52*sin(a),.087,z-sign*.52*cos(a),.095,.195,.105,.38)
  }
  for(const [w,y,h] of [[4.7,.33,.084],[3.86,.52,.091],[3.04,.72,.111]])
    cap(-13.6,y,-37.2,w,w,h)
  ring(-13.6,.72,-37.2,.19,.33,.27,.34)
  line(-15.99,.14,-39.55,4.78,.29,.205,.39)
  for(const x of [-15.95,-11.25])line(x,.14,-39.55,4.7,.31,.184,.44,true)
  line(-17.30,1.53,-37.8,.9,.029,.051,.22,true)

  for(let i=0;i<6;i++){
    const y=.14+.91*(i+1)/6
    cap(-5.86,y,-31.38-.305*i,1.12,.306,.093,0,true)
    cap(18.36-(i+.5)*2.3/6,y,-34.32,1.44,2.3/6,.094,Math.PI/2,true)
  }
  cap(-5.86,1.05,-34,1.12,1.86,.086)
  cap(15.38,1.05,-34.32,1.36,1.44,.087)
  line(-6.5,1.97,-35.02,1.2,.088,.124,.22)
  line(-6.51,1.97,-35.1,2.05,.088,.13,.21,true)
  bar([-6.51,-33.08],[-6.51,-31.22],2.05,.088,.099,.63)
  line(14.7,2,-35.15,1.36,.109,.143,.22)
  bar([16.06,-35.15],[18.36,-35.15],2,.109,.109,.80)
  line(-2.84,1.05,-37.301,15.08,.104,.092,.42)
  // Wind fingers cross just the open lip of the covered stage.
  for(let i=0;i<11;i++){
    const x=-2.6+i*1.36
    line(x,1.05,-37.14,1.6,.21+.09*cos(i*2.7),.054+.023*sin(i*4),.5)
  }
  line(-5.3,.142,-37.28,20,.43,.231,.5)
  line(14.7,.14,-35.32,3.7,.37,.228,.36)
  line(20.8,1.485,-37.02,.64,.024,.04,.18,true)
  cap(20.8,.85,-36.7,.28,.48,.076)
  // Keep the centre of the 72 cm wide channel clear for meltwater.
  for(let i=0;i<37;i++){
    const x=-68.5+4*i
    line(x,.12,-40.446,4,.139,.112+.04*sin(i),.48)
    if(i%4!==1)line(x,.12,-39.84,3.84,.147,.1+.04*cos(i),.57)
  }
}
