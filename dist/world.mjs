import {clamp,delta,rad,meter,profiles} from './geo.mjs';
import {mercator} from './scenery.mjs';
import {cockpit} from './cockpit.mjs';

const PI=Math.PI,TAU=2*PI;
const rand=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const mix=(a,b,t)=>a+(b-a)*t;
const walls=['#f5dab0','#f6c691','#dc9a71','#ffe2c6','#d7d0ac','#f7e1b5','#ffe6c0'];
const shade=['#ba9883','#ab8068','#aa6d61','#c3a69a','#969588','#bca190','#caa386'];
// A perspective camera in a metre-scale tangent plane, with near-plane clipping.
export function makeWorld(canvas,trip,changed){
  const c=canvas.getContext('2d',{alpha:false}),track=trip.track;
  let w,h,focal,horizon,eye,center,xScale,cos,sin,zoom,land=[],ready=false,worker=null,previous=-1e9,lastCall=0,mode=trip.mode;
  let drawPoint,drawAt,ground;
  const cache=new Map();
  if(!trip.imported&&typeof Worker!=='undefined'){
    try{
      worker=new Worker(new URL('./scenery.mjs',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{land=data.obj;ready=data.ready;changed(ready)};
      worker.onerror=()=>{worker?.terminate();worker=null;ready=false;changed(false)}
    }catch{worker=null}
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio||1,1.65,Math.sqrt(2350000/(w*h)));
    canvas.width=Math.max(1,Math.floor(w*dpr));canvas.height=Math.max(1,Math.floor(h*dpr));
    c.setTransform(dpr,0,0,dpr,0,0);focal=Math.max(w*.69,h*.68)
  }
  const rel=(x,z,y=0)=>[x*cos-z*sin,x*sin+z*cos,y];
  const local=(p,y=0)=>rel(delta(p[0]-center[0])*xScale,(p[1]-center[1])*meter,y);
  const vector=(p,y=0)=>rel((p[0]-drawPoint[0])*zoom,(drawPoint[1]-p[1])*zoom,y);
  const pr=(p)=>[w/2+p[0]*focal/p[1],horizon+(eye-p[2])*focal/p[1]];
  function shape(pts,col,width=0){
    c.beginPath();for(let i=0;i<pts.length;i++){const p=pts[i];if(i)c.lineTo(p[0],p[1]);else c.moveTo(p[0],p[1])}
    if(width){c.strokeStyle=col;c.lineWidth=width;c.stroke()}else{c.closePath();c.fillStyle=col;c.fill()}
  }
  function face(p,col,seal=false){
    const near=.55;
    let out=[],a=p[p.length-1];
    if(!a)return;
    for(const b of p){
      if((b[1]>near)!==(a[1]>near)){
        const t=(near-a[1])/(b[1]-a[1]);out.push(pr([mix(a[0],b[0],t),near,mix(a[2],b[2],t)]))
      }
      if(b[1]>near)out.push(pr(b));a=b
    }
    if(out.length>=3){shape(out,col);if(seal){c.lineWidth=.85;c.strokeStyle=col;c.stroke()}}
  }
  function gradient(y0,y1,...colors){
    const g=c.createLinearGradient(0,y0,0,y1);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
  }
  function disc(x,y,r,col){
    c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()
  }
  function sky(bearing,light){
    const night=light===2,dusk=light===1;
    c.fillStyle=night?gradient(-h*.2,horizon,'#082037','#212f58','#71678a'):dusk?gradient(-h*.2,horizon,'#647fb3','#e99983','#ffdf9a'):gradient(-h*.12,horizon,'#4299c8','#9cd8e9','#ffefd2');
    c.fillRect(-w,-h,w*3,h+horizon+2);
    const pan=(bearing/360)*w*2.7;
    const sx=w*.68-Math.sin(bearing*rad-2.6)*w*.28,sy=horizon-h*.177;
    if(night)for(let i=0;i<90;i++)disc(((rand(i)*w*2-pan)%(w*2)+w*2)%(w*2)-w*.25,rand(i+132)*horizon,rand(i+39)*1.5,'#fffada');
    const g=c.createRadialGradient(sx,sy,0,sx,sy,h*.36);
    g.addColorStop(0,night?'#f8f6dd66':'#fffad4e3');g.addColorStop(1,'#ffec9900');c.fillStyle=g;c.fillRect(-w,-h,3*w,2*h);
    disc(sx,sy,h*(dusk?.052:.033),night?'#d8e6e9':'#fffbd9');
    for(let i=0;i<12&&!night;i++){
      const x=((rand(i+70)*w*2.7-pan+w*5.4)%(w*2.7))-w*.6;
      const y=horizon-h*(.09+.22*rand(i+20)),u=h*(.04+rand(i+55)*.080);
      shape([[x-u*1.1,y],[x-u*.4,y-u*.06],[x-u*.21,y-u*.16],[x+u*.36,y-u*.11],[x+u*.47,y-u*.05],[x+u*1.1,y-u*.01]],'#fff9e355')
    }
    // Horizon ridges wrap with the travel bearing.
    for(let j=0;j<4;j++){
      const pts=[[-w,horizon+3]];
      for(let x=-w*.11;x<w*1.16;x+=w*.009){
        const t=(Math.atan((x-w*.5)/focal)+bearing*rad);
        const a=.1-j*.018+.048*Math.sin(t*5+j*7)+.029*Math.sin(10*t+4*j)+.013*Math.sin(27*t+j)+.005*Math.sin(t*88+.3);
        pts.push([x,horizon-h*Math.max(.003,a)])
      }
      pts.push([w*2,horizon+3]);
      shape(pts,(night?['#484964','#343d55','#25384a','#1d343c']:dusk?['#ecb292','#c48679','#946b71','#65566a']:['#c4cfc5','#a0bdc0','#759c9f','#567f82'])[j])
    }
    ground=gradient(horizon,h,'#98a987','#839367','#7d925b');
    c.fillStyle=ground;c.fillRect(-w,horizon-1,w*3,h*3)
  }
  function mapped(){
    const buildings=[],water=[],roads=[],greens=[];
    for(const t of land){
      const x=(t.l+t.h)*.5,z=(t.b+t.t)*.5;
      const radius=.5*Math.hypot(t.h-t.l,t.b-t.t)*zoom;
      const mid=vector([x,z]);const depth=mid[1];
      if(depth< -radius||depth>270+radius||Math.abs(mid[0])>(depth*w*.56/focal+radius*2.2+3))continue;
      if(t.name==='building'){
        if(depth<.1&&radius>28)continue;
        buildings.push({t,mid,x,z,depth,rad:radius})
      }else if(t.name==='water')water.push(t);
      else if(t.name==='transportation')roads.push(t);else greens.push(t)
    }
    for(const t of greens)face(t.points.map(p=>vector(p)),t.kind==='wood'?'#638459':'#9bb374');
    const sea=gradient(horizon,horizon+h*.35,'#83cbd2','#378faa','#136c82');
    for(const t of water)face(t.points.map(p=>vector(p)),sea);
    for(const t of roads){
      const half=['path','track','service','cycleway'].includes(t.kind)?1.05:3.1;
      let a=null;
      for(const p of t.points){
        const b=vector(p);
        if(a&&Math.max(a[1],b[1])>.55&&Math.min(a[1],b[1])<220){
          const d=Math.hypot(a[0]-b[0],a[1]-b[1])||1,x=(b[1]-a[1])/d*half,z=(a[0]-b[0])/d*half;
          face([[a[0]+x,a[1]+z,0],[b[0]+x,b[1]+z,0],[b[0]-x,b[1]-z,0],[a[0]-x,a[1]-z,0]],half>2?'#838480':'#aaa58c')
        }a=b
      }
    }
    return buildings
  }
  function building({t,depth,x,z,mid}){
    const index=Math.floor(rand(Math.round(x*4451)+Math.round(z*6601))*walls.length);
    const height=t.height,foot=t.points.map(p=>vector(p)),roof=foot.map(([a,b])=>[a,b,height]);
    const faces=[];
    for(let i=0;i<foot.length;i++){
      const j=(i+1)%foot.length,a=foot[i],b=foot[j],d=(a[1]+b[1])/2;
      if(d<1||d>225)continue;
      const dx=b[0]-a[0],dz=b[1]-a[1];
      if(dx*a[1]-dz*a[0]>0)continue;
      faces.push({i,j,d,dx,dz})
    }
    if(!faces.length)return;
    c.globalAlpha=clamp(1.58-depth/178,.46,1);
    for(const {i,j,d,dx,dz} of faces.sort((a,b)=>b.d-a.d)){
      const a=foot[i],b=foot[j],len=Math.hypot(dx,dz);
      const wall=(u,y)=>[a[0]+u*dx,a[1]+u*dz,y];
      const dark=dx*.37>dz;
      const glaze=drawAt===2?'#253148':dark?'#344d59':'#557980';
      face([a,b,roof[j],roof[i]],dark?shade[index]:walls[index]);
      if(d>136||len<2.1)continue;
      face([wall(0,0),wall(1,0),wall(1,.38),wall(0,.38)],dark?'#735f56':'#b59d89');
      face([wall(0,height-.32),wall(1,height-.32),roof[j],roof[i]],dark?'#784e43':'#b96b4a');
      const nx=Math.min(9,Math.floor(len/2.65)),ny=Math.min(9,Math.max(1,Math.floor(height/3.2)));
      for(let k=0;k<nx;k++)for(let row=0;row<ny;row++){
        const l=(k+.3)/nx,r=(k+.7)/nx,lo=height*(row+.27)/ny,hi=height*(row+.74)/ny;
        face([wall(l,lo),wall(r,lo),wall(r,hi),wall(l,hi)],drawAt===2&&rand(row+k*40+index)>.54?'#fff5b0':glaze);
        if(d<52){
          face([wall(l,lo),wall(r,lo+.09),wall(r,hi),wall(l,hi*.96)],'#13253035');
          face([wall(l,hi-.22),wall(r,hi-.22),wall(r,hi),wall(l,hi)],'#09192360');
          const mid=(l+r)/2;
          face([wall(mid-.03/nx,lo),wall(mid+.03/nx,lo),wall(mid+.03/nx,hi),wall(mid-.03/nx,hi)],'#ecddbd');
          if(k%2===0&&row===0&&len>6){
            face([wall(l,.01),wall(r,.01),wall(r,lo),wall(l,lo)],'#465450');
            face([wall(l-.045,hi-.11),wall(r+.045,hi-.11),wall(r+.03,hi+.25),wall(l-.03,hi+.25)],index%2?'#306256':'#af533a')
          }
        }
        if(d<48)face([wall(l-.026,lo-.12),wall(r+.026,lo-.12),wall(r+.026,lo),wall(l-.026,lo)],'#fee7c6')
      }
    }
    if(eye>height)face(roof,'#ae694f');c.globalAlpha=1
  }
  function tree(p,seed,narrow){
    const z=p[1];if(z<1.6||z>155)return;
    const [x,y]=pr(p),s=focal/z*(.8+rand(seed)*.55);
    if(x<-s*3||x>w+s*3)return;
    c.globalAlpha=clamp(1.25-z/160,.2,1);
    c.fillStyle='#21323049';c.beginPath();c.ellipse(x+s*.5,y,s*1.47,s*.14,0,0,TAU);c.fill();
    c.fillStyle='#49372b';c.fillRect(x-s*.103,y-s*4,s*.21,s*4);
    if(narrow){
      shape([[x,y-s*7.4],[x+s*.79,y-s*3],[x+s*.58,y-s*1],[x-s*.43,y-s*.86],[x-s*.71,y-s*3.2]],'#1b493b');
      shape([[x,y-s*7.4],[x,y-s*2.2],[x-s*.65,y-s*1.7],[x-s*.71,y-s*3.2]],'#41663b')
    }else{
      const k=rand(seed+41);
      for(let n=0;n<6;n++){
        const xx=x+s*((n%3)-1)*1.28,yy=y-s*(3.52+(n>2?.7:0)+(n%3===1?.4:0)+k);
        const r=s*(1.08+rand(seed+n)*.58);
        disc(xx,yy,r,n<3?'#1e4537':k>.5?'#487240':'#547847');
        if(n>=3)disc(xx-s*.19,yy-s*.32,r*.77,k>.5?'#729344':'#809444')
      }
    }c.globalAlpha=1
  }
  function section(m){
    const cached=cache.get(m);if(cached)return cached;
    const point=track.at(m),hd=track.bearing(m,5)*rad,info={m,p:point,dx:Math.cos(hd),dz:-Math.sin(hd)};
    if(cache.size>520)cache.delete(cache.keys().next().value);
    cache.set(m,info);return info
  }
  function render(m,speed,options={}){
    const {view=0,light=0,look=0,lift=0}=options;
    if(!w||!h)return;
    center=track.at(m);drawPoint=mercator(center);drawAt=light;
    xScale=meter*Math.cos(center[1]*rad);zoom=xScale*360/16384;
    if(worker&&Math.abs(m-previous)>46&&performance.now()-lastCall>190){
      if(Math.abs(m-previous)>210){land=[];ready=false;changed(false)}
      previous=m;lastCall=performance.now();worker.postMessage({x:drawPoint[0],y:drawPoint[1],d:Math.min(.38,325/zoom)})
    }
    const turn=delta(track.bearing(m+8,6)-track.bearing(m-4,5)),steer=clamp(turn/58,-1,1);
    const angle=(track.bearing(m,6)+turn*.09+look+lift*16+360)%360;
    sin=Math.sin(angle*rad);cos=Math.cos(angle*rad);
    eye=(view===2?10.4:profiles[mode].height)+lift*56;
    horizon=h*((view===2?.29:view===1?.47:.414)-.21*lift);
    c.save();c.translate(w/2,h/2);c.rotate(-steer*(mode==='auto'?.009:.04)*(view===2?0:1));c.translate(-w/2,-h/2);
    sky(angle,light);
    const blocks=mapped();
    const urban=ready&&blocks.length>14;
    const asphalt=gradient(horizon,h,'#82868a','#4c5056','#252c35');
    for(const {t,depth} of blocks){
      if(depth<0||depth>105)continue;
      const feet=t.points.map(p=>vector(p)),s=Math.min(t.height*.6,14);
      face(feet.map(([x,z])=>[x-s,z+s*.34,0]),'#14222d36')
    }
    const half=mode==='bicycle'?2.15:3.52,offset=mode==='bicycle'?.71:1.28;
    const ring=[];
    for(let i=Math.floor((m-18)/3)*3;i<=m+268;i+=3){
      const k=section(clamp(i,0,track.length)),a=local(k.p),dx=cos*k.dx-sin*k.dz,dz=sin*k.dx+cos*k.dz;
      const back=i<0?i:i>track.length?i-track.length:0;
      if(back>18)break;
      ring.push({m:i,z:a[1],p:(x,y=0)=>[a[0]+dx*(x-offset)-dz*back,a[1]+dz*(x-offset)+dx*back,y]})
    }
    const objects=[];
    for(const b of blocks)objects.push({z:b.depth,build:b});
    for(let i=ring.length-1;i>0;i--){
      const a=ring[i],b=ring[i-1];
      if(Math.max(a.z,b.z)<-1)continue;
      const strip=(x1,x2,color,y=0)=>face([a.p(x1,y),a.p(x2,y),b.p(x2,y),b.p(x1,y)],color,color===asphalt);
      strip(-half-.55,half+.55,'#afa993');
      strip(-half,half,asphalt);
      if(a.z<100){
        strip(-half,-half+.32,'#17202b42');strip(half-.35,half,'#151e293d');
        if(urban){
          strip(half+.13,half+1.75,'#bfbaa6');strip(-half-.13,-half-1.75,'#bfbaa6');
          strip(half,half+.15,'#737366');strip(-half,-half-.15,'#737366')
        }
      }
      for(const side of [1,-1]){
        strip(side*(half-.2),side*(half-.11),'#eee6cc');
        strip(side*(half-.5),side*(half-.45),'#ffffff0d');
        if(!urban&&a.m%12===0&&a.z<144)objects.push({z:a.z,post:a.p(side*(half+.36)),side});
        if(a.m%30===0&&a.z>1&&a.z<130&&side===1&&urban)objects.push({z:a.z,light:a.p(half+1.1)});
        if(a.m%(urban?24:15)===0&&a.z<151&&a.z>2&&rand(a.m+side)>.16){
          const t=a.p(side*(half+(urban?1.52:3.1+rand(a.m+22*side)*7)));
          if(t[1]>2){
            objects.push({z:t[1],tree:t,seed:a.m+side,narrow:rand(a.m-4)>.59});
            if(t[1]<85){
              const trunk=pr(t),sz=focal/t[1];
              c.fillStyle='#182a392e';c.beginPath();c.ellipse(trunk[0]-side*sz*1.85,trunk[1]+sz*.04,sz*2.9,sz*.19,-side*.08,0,TAU);c.fill()
            }
          }
        }
      }
      if(a.m%9===0&&mode!=='bicycle')strip(-.067,.067,'#fff4d2');
      if(a.m%15===0){
        const x=offset;face([a.p(x),b.p(x-.42),b.p(x-.24),a.p(x-.1)],'#d6fc6544');face([a.p(x),b.p(x+.42),b.p(x+.24),a.p(x+.1)],'#d6fc6544')
      }
      if(a.z<115&&a.z>0&&a.m%6===0){
        for(let q=0;q<7;q++){
          const x=(rand(a.m+q)-.5)*half*1.97;
          face([a.p(x,0),b.p(x+.024,0),b.p(x-.016,0)],'#fff3dc0c')
        }
      }
    }
    objects.sort((a,b)=>b.z-a.z);
    for(const o of objects){
      if(o.build)building(o.build);
      else if(o.tree)tree(o.tree,o.seed,o.narrow);
      else if(o.light){
        const p=o.light;if(p[1]<1)continue;
        const [x,y]=pr(p),s=focal/p[1];
        c.fillStyle='#435255';c.fillRect(x,y-s*6.2,s*.09,s*6.2);
        c.fillRect(x-s*1.3,y-s*6.2,s*1.38,s*.08);c.fillRect(x-s*1.55,y-s*6.22,s*.8,s*.14);
        if(light)disc(x-s*1.2,y-s*6.1,s*.12,'#ffecaa')
      }
      else if(o.post[1]>.8){
        const [x,y]=pr(o.post),s=focal/o.post[1];if(x<-s||x>w+s)continue;
        c.fillStyle='#f9edce';c.fillRect(x,y-s*.85,s*.105,s*.85);c.fillStyle='#263637';c.fillRect(x,y-s*.77,s*.105,s*.21);c.fillStyle=o.side>0?'#ff8b43':'#f9d775';c.fillRect(x,y-s*.73,s*.1,s*.075)
      }
    }
    c.fillStyle=gradient(horizon-h*.12,horizon+h*.07,'#ffefcc00','#ffefcc21','#ffefcc00');c.fillRect(-w,horizon-h*.12,w*3,h*.19);
    if(light){c.fillStyle=light===2?'rgba(13,25,57,.63)':'rgba(255,111,39,.14)';c.fillRect(-w,-h,3*w,3*h)}
    if(light===2){
      const g=c.createRadialGradient(w/2,h*.67,0,w/2,h*.67,w*.35);g.addColorStop(0,'#ffebae55');g.addColorStop(1,'#ffe9b100');
      shape([[w*.4,horizon+9],[w*.6,horizon+9],[w,h],[0,h]],g)
    }
    c.restore();
    if(view===0&&lift<.55)cockpit(c,w,h,mode,steer,speed,1-Math.min(1,lift*2))
  }
  resize();return {render,resize,dispose(){worker?.terminate();cache.clear();land=[]}}
}
