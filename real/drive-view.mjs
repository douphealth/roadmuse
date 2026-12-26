/* "The real road": the street photographs of a road as a continuous drive, seen from the driver's own eye.
   Two neighbouring photographs give the true shape of what stands along the road (depth.mjs). The eye moves through that shape; the near photograph
   is laid on it and the next one takes over late and quickly, already in the right place. So walls and trees pass by as they do in a car. No slideshow.
   createDriveView(canvas, track, street, {onFrame}) -> { render(m, {dt, speed, fov, yaw, pitch, roll}), ready(m), prefetch(m), resize(), dispose(), lost }
   fov = degrees, upright; yaw right +, pitch up +, roll clockwise +, in radians: the same as cabin.eye. Without fov the view chooses its own frame. */
import {delta,rad,clamp} from '../geo.mjs';
import {GW,GH,directions,modelInverse,solve,add} from './depth.mjs';
const SEE=`precision highp float;uniform float early;
uniform sampler2D ta,tb,ha,hb;uniform vec4 fa,fb;uniform vec4 ra,rb;uniform vec4 wa,wb;uniform vec2 pt;uniform vec3 ga,gb;uniform float mixv,fade,up,apart; /* apart: the two pictures stand too far from each other (or turn too much) for one to show the road which the car of the other hides. Then the road just in front of that car is drawn out over the place */
uniform vec2 fov;uniform mat3 cam;
const float PI=3.14159265;
/* a place, seen from the eye -> the same place in the frame of a camera. r = [right, ahead, turn, has sharp middle], p = looks up by */
vec3 own(vec4 r,float p,vec3 X){vec3 d=X-vec3(r.x,up,r.y);float c=cos(r.z),s=sin(r.z);d=vec3(c*d.x+s*d.z,d.y,-s*d.x+c*d.z);c=cos(p);s=sin(p);return vec3(d.x,c*d.y-s*d.z,s*d.y+c*d.z);}
/* the grain of asphalt, fixed to the ground: it runs under the wheels as one rides */
float dot1(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x*13.7);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dot1(i),dot1(i+vec2(1.,0.)),f.x),mix(dot1(i+vec2(0.,1.)),dot1(i+1.),f.x),f.y);}
float grain(vec2 p){p+=400.;float far=smoothstep(4.,11.,length(p-400.));return 1.+mix(.2,.05,far)*(soft(p*16.)-.5)+.1*(soft(p*3.1)-.5)+.05*(soft(p*.7)-.5);}
/* colour there, and how much of it there is. f = [0 full circle / 1 flat, half width, half height, horizon] as tangents */
vec4 see(sampler2D t,sampler2D h,vec4 f,vec4 r,vec4 w,float p,vec3 X){
  vec3 d=own(r,p,X);
  if(f.x<.5){
    float a=atan(d.x,d.z),e=atan(d.y,length(d.xz)),edge=mix(f.y,f.w,smoothstep(1.7,2.5,abs(a))),free=smoothstep(edge,edge+.09,e);vec2 u=vec2(fract(.5+f.z+a/(2.*PI)),.5-max(e,edge+.03)/PI);vec4 col=vec4(texture2D(t,u).rgb,.012+.988*free);if(e<edge){/* under the car lies road: its own edge goes on for a hand's breadth and then passes into the plain colour of the road ahead */float q=edge-e,k=.03+.2*smoothstep(0.,.3,q),side=abs(sin(a))*length(d.xz),c0=fract(.5+f.z);vec3 far=vec3(0.);float g=grain(d.xz);for(int i=-3;i<4;i++){float o=float(i)/3.;far+=texture2D(t,vec2(fract(c0+o*.028),u.y-.012*abs(o))).rgb;if(i!=0)col.rgb+=texture2D(t,vec2(fract(u.x+k*o),u.y)).rgb;}col.rgb=mix(col.rgb,far*g,smoothstep(-.01,.06,q)*(1.-smoothstep(1.8,3.6,side)))/7.;} /* f.y ahead, f.w behind: below that stands the camera car itself: there the other picture is used, and where that one is blind too, the road farther out goes on */
    if(r.w>.5){vec2 q=vec2(fract(u.x-w.x),u.y-w.y)/w.zw;float rim=.022/w.z,k=smoothstep(0.,rim,q.x)*(1.-smoothstep(1.-rim,1.,q.x))*smoothstep(0.,.02,q.y)*(1.-smoothstep(.98,1.,q.y));if(k>0.)col.rgb=mix(col.rgb,texture2D(h,q).rgb,k*(r.w-.5)*2.);}
    return col;}
  if(d.z<.25)return vec4(0.);
  vec2 q=vec2(d.x/d.z/f.y,(d.y/d.z-f.w)/f.z);float k=(1.-smoothstep(.93,.995,abs(q.x)))*(1.-smoothstep(.93,.995,abs(q.y)));
  return vec4(texture2D(t,vec2(q.x*.5+.5,.5-q.y*.5)).rgb,k);
}
uniform sampler2D tc;uniform vec4 fc,rc;uniform vec3 gc;uniform float third;
vec4 both(vec3 X,float seenA){vec4 a=see(ta,ha,fa,ra,wa,pt.x,X),b=see(tb,hb,fb,rb,wb,pt.y,X);if(fa.x<.5&&fb.x<.5){/* near the one camera its own picture shows the hidden road well enough, unless a wall stands there */float wall=smoothstep(-1.5,-.6,X.y);a.a=mix(a.a,1.,apart*max(wall,smoothstep(12.,16.,length(X.xz-rb.xy))));b.a=mix(b.a,1.,apart*max(wall,smoothstep(12.,16.,length(X.xz-ra.xy))));}a.rgb*=ga;b.rgb*=gb;float kb=mix(1.,mixv,seenA*(fa.x<.5?a.a:1.))*b.a,ka=mix(1.,1.-mixv,fa.x<.5?b.a:1.)*a.a*seenA;float hole=1.-smoothstep(.05,.5,ka+kb);if(hole>0.&&third>.5&&X.y<-.4){vec4 c=see(tc,ha,fc,vec4(rc.xyz,0.),wa,0.,X);float qa=ka+a.a*.3*hole,qb=kb+b.a*.3*hole;return vec4(mix((a.rgb*qa+b.rgb*qb)/max(qa+qb,1e-4),c.rgb*gc,hole*smoothstep(.02,.9,c.a)),1.);}
  if(ka+kb<.05){ka+=a.a*.3;kb+=b.a*.3;}return vec4((a.rgb*ka+b.rgb*kb)/max(ka+kb,1e-4),ka+kb);}
vec4 out4(vec3 col,vec2 v){vec2 q=v*vec2(.82,.9);return vec4(col*(1.-.13*dot(q,q))*fade,1.);}
`;
const VS1='attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
const FS1=SEE+`varying vec2 v;uniform float high;
/* a windscreen photograph ends somewhere: above and below it its own edge goes on, softly */
vec3 beyond(sampler2D t,vec4 f,vec4 r,float p,vec3 X){vec3 d=own(r,p,X);float z=max(d.z,.05);vec2 q=vec2(d.x/z/f.y,(d.y/z-f.w)/f.z),e=clamp(q,vec2(-.96),vec2(.96));float o=length(q-e);vec3 g=vec3(0.);float n=0.;
  for(int i=-4;i<5;i++){float k=float(i),w=1.-abs(k)*.16;vec2 s=clamp(e+vec2(k*(.01+.05*o),-sign(q.y)*(abs(k)*.008+.2*(1.-exp(-o*4.)))),vec2(-.97),vec2(.97));g+=texture2D(t,s*vec2(.5,-.5)+.5).rgb*w;n+=w;}return g/n;}
void main(){
  vec3 d=normalize(cam*vec3(v*fov,1.));
  float u=clamp((d.y-.2)/.35,0.,1.),s=abs(d.x)/13.*(1.-u),f=(1.-u*.8)/90.,g=d.y<-.001?-d.y/high:0.;vec3 X=d/max(g,sqrt(s*s+f*f)); /* the same as modelInverse in depth.mjs */
  vec4 c=both(X,1.);if(fa.x>.5){float hole=1.-smoothstep(0.,.35,c.a);if(hole>0.)c.rgb=mix(c.rgb,beyond(ta,fa,ra,pt.x,X),hole);}
  gl_FragColor=out4(c.rgb,v);
}`;
const VS2=SEE+`attribute vec3 d;attribute vec3 w;uniform float deep;varying vec3 X;varying float air;
void main(){air=w.z;vec3 q=d/mix(w.y,w.x,deep);float c=cos(pt.x),s=sin(pt.x);q=vec3(q.x,c*q.y+s*q.z,-s*q.y+c*q.z);c=cos(ra.z);s=sin(ra.z);X=vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z)+vec3(ra.x,up,ra.y);
  vec3 e=X*cam;gl_Position=vec4(e.x/fov.x,e.y/fov.y,e.z*1.0006-.6002,e.z);}`;
const FS2='#extension GL_OES_standard_derivatives : enable\n'+SEE+`varying vec3 X;varying float air;void main(){
  /* between something near and what lies behind it the first picture shows nothing: there the second one is used at once */
  vec3 n=normalize(cross(dFdx(X),dFdy(X))+1e-9),a=normalize(X-vec3(ra.x,up,ra.y)),o=normalize(X);
  /* a surface that the first picture saw much smaller than we see it now would smear: the second picture has it better */
  vec3 ax=dFdx(a),ay=dFdy(a),ox=dFdx(o),oy=dFdy(o);float E=dot(ax,ax),F=dot(ax,ay),G=dot(ay,ay),low=.5*(E+G-sqrt((E-G)*(E-G)+4.*F*F)),here=sqrt(max(dot(ox,ox)*dot(oy,oy)-dot(ox,oy)*dot(ox,oy),0.));
  float fine=smoothstep(.24,.42,sqrt(max(low,0.)/max(here,1e-12)));
  float open=smoothstep(.6,.95,air);fine=max(fine,open); /* the empty sky may be stretched as one likes: nobody sees it */
  vec4 c=both(X,mix(1.,fine,early));
  /* a skin between something near and what lies far behind it is not a surface: there one sees the distance, as the second picture shows it */
  float skin=(1.-smoothstep(.008,.03,abs(dot(n,a))))*early*(1.-open);if(skin>0.){vec4 b=see(tb,hb,fb,rb,wb,pt.y,o*150.);c.rgb=mix(c.rgb,b.rgb*gb,skin*smoothstep(.1,.5,b.a));}
  vec3 e=X*cam;vec2 v=e.xy/fov/max(e.z,.01);if(c.a<.02||fa.x>.5&&c.a<.3)discard;gl_FragColor=out4(c.rgb,v);}`;
const ONE=[1,1,1];
const smooth=(x,a,b)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const NAMES=['ta','tb','ha','hb','fa','fb','ra','rb','wa','wb','pt','mixv','fade','up','fov','cam','high','deep','early','ga','gb','tc','fc','rc','gc','third','apart'];
export function createDriveView(canvas,track,street,{onFrame,quality='auto',ahead,drop=0,data='auto'}={}){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!gl)return null;
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE),phone=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<800;
  gl.getExtension('OES_standard_derivatives');const build=(vs,fs)=>{const p=gl.createProgram();for(const [k,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const h=gl.createShader(k);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);const u=Object.fromEntries(NAMES.map(n=>[n,gl.getUniformLocation(p,n)]));['ta','tb','ha','hb','tc'].forEach((n,i)=>gl.uniform1i(u[n],i));return {p,u}};
  const flatP=build(VS1,FS1),deepP=build(VS2,FS2),aP=gl.getAttribLocation(flatP.p,'p'),aD=gl.getAttribLocation(deepP.p,'d'),aW=gl.getAttribLocation(deepP.p,'w');
  const buffer=(kind,data,use)=>{const b=gl.createBuffer();gl.bindBuffer(kind,b);gl.bufferData(kind,data,use);return b};
  const tri=buffer(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW),dirs=buffer(gl.ARRAY_BUFFER,new Float32Array(GW*GH*3),gl.DYNAMIC_DRAW),invs=buffer(gl.ARRAY_BUFFER,new Float32Array(GW*GH*3),gl.DYNAMIC_DRAW);
  const idx=new Uint16Array((GW-1)*(GH-1)*6);{let i=0;for(let r=0;r<GH-1;r++)for(let c=0;c<GW-1;c++){const a=r*GW+c,b=a+GW;idx.set([a,b,a+1,a+1,b,b+1],i);i+=6}}const tris=buffer(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
  const blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([20,30,30]));
  const store=new Map(),shapes=new Map(),mounts=new Map();let dead=false,lost=false,W=0,H=0,shown=null,held=null,fade=0,tempo=0,tick=0,cost=[],laid=null,laidDirs='';
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
  const stats={loaded:0,failed:0,kb:0,hdKb:0,ms:0,hd:0,shapes:0,solveMs:0,late:0,bad:0,quality:[]};

  /* ---- the shape of the roadside, worked out beside the picture ---- */
  let worker=null;try{worker=new Worker(new URL('./depth.mjs',import.meta.url),{type:'module'});worker.onmessage=e=>solved(e.data);worker.onerror=()=>{worker?.terminate();worker=null}}catch{}
  const pad=Object.assign(document.createElement('canvas'),{width:512,height:256}),pen=pad.getContext('2d',{willReadFrequently:true}),slip=document.createElement('canvas');
  function grey(e,img){const w=e.o.pano?512:256,h=Math.round(w*img.height/img.width);pen.imageSmoothingQuality='medium';const spin=e.o.pano?(e.o.spin||0)/360:0,dx=-Math.round(spin*w);for(const k of spin?[0,spin>0?w:-w]:[0])pen.drawImage(img,dx+k,0,w,h);const a=pen.getImageData(0,0,w,h).data,L=new Uint8Array(w*h);for(let i=0;i<L.length;i++)L[i]=(a[i*4]*77+a[i*4+1]*150+a[i*4+2]*29)>>8;
    /* the sky: from the top of the picture down, as long as it is blue, or bright */
    const S=new Uint8Array(w*h),end=Math.round(h*(e.o.pano?.56:.8));for(let x=0;x<w;x++){let gap=0;for(let y=0;y<end;y++){const i=y*w+x,r=a[i*4],g=a[i*4+1],b=a[i*4+2],l=L[i];if((b>r+3&&b>g-7&&l>62&&(b>r+14||l>125))||(l>212&&b>r-12)){S[i]=1;gap=0}else if(++gap>2||y<2)break}}
    {let r=0,g=0,b=0,n=0;const y1=Math.round(h*(e.o.pano?.60:.85));for(let y=Math.round(h*(e.o.pano?.3:.05));y<y1;y+=2)for(let x=0;x<w;x+=2){const i=(y*w+x)*4;r+=a[i];g+=a[i+1];b+=a[i+2];n++}e.mean=[r/n+4,g/n+4,b/n+4]}
    const pic={id:e.o.id,w,h,pano:e.o.pano,L,S};
    if(e.o.pano){/* the road ahead, sharper: 100 degrees across, from just below the horizon to the car */const W=img.width,H=img.height,sw=Math.round(W*100/360),sh=Math.round(H*21/180),x0=Math.round((W-sw)/2),y0=Math.round(H*(.5+2/180));slip.width=sw;slip.height=sh;const c=slip.getContext('2d',{willReadFrequently:true});const off=Math.round(spin*W);for(const k of [-W,0,W]){const a=Math.max(0,x0+off+k),z=Math.min(W,x0+off+k+sw);if(z>a)c.drawImage(img,a,y0,z-a,sh,a-(x0+off+k),0,z-a,sh)}const b=c.getImageData(0,0,sw,sh).data,G=new Uint8Array(sw*sh);for(let i=0;i<G.length;i++)G[i]=(b[i*4]*77+b[i*4+1]*150+b[i*4+2]*29)>>8;pic.R={L:G,w:sw,h:sh,x0,y0,W,H}}
    worker?worker.postMessage({pic},[L.buffer,S.buffer].concat(pic.R?[pic.R.L.buffer]:[])):add(pic);e.ratio=img.width/img.height}
  const mount=o=>o.pano?{h:0,yaw0:0}:mounts.get(o.seq)||{h:.09,yaw0:0};
  const HALF=.6; /* half width of a phone camera, as a tangent: about 62 degrees across */
  const lens=e=>({pano:e.o.pano,tw:HALF,th:HALF/(e.ratio||1.6),h:mount(e.o).h});
  function solved(r){const s=shapes.get(r.key);if(!s)return;s.busy=false;if(r.bad){s.bad=true;stats.bad++;return}
    s.W=r.W;s.sky=r.sky;s.yaw=r.yaw;s.pitch=r.pitch;s.drift=r.drift;s.side=r.side;s.shape=r.shape;s.quality=r.quality;s.rail=r.rail;s.slope=r.slope;(stats.rail??=[]).push([+r.rail.toFixed(2),+r.yaw.toFixed(3),+r.drift.toFixed(3),+r.pitch.toFixed(3),+r.slope.toFixed(3)]);if(stats.rail.length>40)stats.rail.shift();s.late=laid===s;if(s.late)stats.late++;stats.shapes++;stats.solveMs+=r.ms||0;s.trust=clamp((17-r.quality)/4,0,1);stats.quality.push(+r.quality.toFixed(1));if(stats.quality.length>40)stats.quality.shift();
    if(!s.pano&&r.mounted){const m=mounts.get(s.seq)||mounts.set(s.seq,{h:r.shape.h,yaw0:r.shape.yaw0,to:null}).get(s.seq);m.to=r.shape;m.n=r.mounted;m.spots=r.spots;m.miss=r.miss}}
  function shapeOf(A,B){
    if(A===B||!A?.ready||!B?.ready)return null;const gap=B.o.m-A.o.m;if(gap<2||gap>44)return null;
    const key=A.o.id+'|'+B.o.id;let s=shapes.get(key);if(s)return s;
    s={key,busy:true,deep:0,pano:A.o.pano,seq:A.o.seq,yaw:0,pitch:0};shapes.set(key,s);while(shapes.size>30)shapes.delete(shapes.keys().next().value);
    const w=way(A.o,B.o),job={key,a:A.o.id,b:B.o.id,seq:A.o.seq,shape:lens(A),bx:w.x,bz:w.z,yaw:w.turn,high:A.o.pano?2.3:1.45};
    if(worker)worker.postMessage(job);else setTimeout(()=>{if(!dead)try{solved(solve(job))}catch(x){solved({key,bad:String(x)})}},0);return s}

  /* ---- pictures ---- */
  function texture(img){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);edges();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);return t}
  const edges=()=>{for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)};
  /* never more than six requests at a time (four on a phone); the picture that is needed next comes first */
  const most=phone?4:6,wait=[],flow={kb:0,n:0,ms:0};let open=0;
  const pull=async(url,ctrl,rank=0)=>{if(open>=most)await new Promise(ok=>wait.push({ok,rank}));else open++;
    try{if(ctrl.signal.aborted)throw Error('stopped');const t=performance.now(),q=await pull1(url,ctrl);flow.n++;flow.ms+=performance.now()-t;if(flow.n>24){flow.n/=2;flow.ms/=2}return q}
    finally{let k=0;for(let i=1;i<wait.length;i++)if(wait[i].rank<wait[k].rank)k=i;const w=wait.splice(k,1)[0];if(w)w.ok();else open--}};
  const pull1=async(url,ctrl)=>{const r=await fetch(url,{signal:ctrl.signal,credentials:'omit',mode:'cors',referrerPolicy:'strict-origin-when-cross-origin'});if(!r.ok)throw Error('picture '+r.status);const b=await r.blob();stats.kb+=b.size/1024;return {blob:b,img:await createImageBitmap(b)}};
  const line=[];let running=0;
  function pump(){while(running<(phone?4:6)&&line.length){line.sort((a,b)=>a.rank()-b.rank());const j=line.shift();if(j.e.gone)continue;running++;j.run().finally(()=>{running--;pump()})}}
  function load(o,rank){
    let e=store.get(o.id);if(e){e.used=++tick;e.rank=rank;return e}
    e={o,used:++tick,rank,ready:false,gone:false,ctrl:new AbortController()};store.set(o.id,e);
    line.push({e,rank:()=>e.rank,run:async()=>{const t0=performance.now();try{
      const c=street.credit(o),cut=street.crop(o),got=await pull(street.picture(o),e.ctrl,e.rank),blob=got.blob;let img=got.img;if(cut){const z=await createImageBitmap(img,0,0,img.width,Math.round(img.height*(1-cut)));img.close();img=z}if(o.pano)e.blob=blob;e.credit=await c;if(e.gone||dead){img.close();return}
      grey(e,img);e.tex=texture(img);img.close();e.ready=true;stats.loaded++;stats.ms+=performance.now()-t0;cost.push(performance.now()-t0);if(cost.length>8)cost.shift()
    }catch(x){if(!e.gone){e.bad=true;stats.failed++}}}});pump();return e}
  /* the sharp middle of a full-circle picture. The servers keep every picture also in 8 x 4 tiles; the two or four tiles in the direction of travel are laid over it:
     one column when the road lies in the middle of it, two when it lies near the edge between two */
  function sharpen(e,still){
    const host=street.host(e.o);if(!host||!e.o.pano||!e.ready||max<2048||e.hdBusy==='busy')return;
    const u=4+delta(e.want||0)/45,off=u-Math.floor(u)-.5,wide=still||Math.abs(off)>.22,first=wide?Math.floor(u-.5):Math.floor(u),cols=wide?2:1;if(e.hd&&e.hdCols>=cols||e.hdBusy==='tried')return;e.hdBusy='busy';
    line.push({e,rank:()=>e.rank+(still?.5:1.6),run:async()=>{let ok=false;try{
      const parts=await Promise.all(Array.from({length:cols},(_,i)=>i).flatMap(i=>[1,2].map(async y=>[i,y-1,await pull(`https://${host}/api/pictures/${e.o.id}/tiled/${((first+i)%8+8)%8}_${y}.jpg`,e.ctrl,e.rank+1.5).then(q=>{stats.hdKb+=q.blob.size/1024;return q.img})])));if(e.gone||dead)return;
      const s=parts[0][2].width;if(parts.some(q=>q[2].width!==s||q[2].height!==s)||s*2>max)return;const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);edges();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,s*cols,s*2,0,gl.RGB,gl.UNSIGNED_BYTE,null);for(const [i,y,b] of parts){gl.texSubImage2D(gl.TEXTURE_2D,0,i*s,y*s,gl.RGB,gl.UNSIGNED_BYTE,b);b.close()}
      if(e.hd)gl.deleteTexture(e.hd);else e.hdIn=0;e.hd=t;e.hdCols=cols;e.hdBox=[(((first%8)+8)%8)/8,.25,cols/8,.5];stats.hd++;ok=true
    }catch{}finally{e.hdBusy=ok?false:'tried'}}});pump()}
  function drop1(m){const keep=phone?9:16;for(const e of store.values())if(e.hd&&(e.o.m<m-30||e.o.m>m+160)&&e!==shown&&e!==held){gl.deleteTexture(e.hd);e.hd=null;e.hdBusy=false}
    if(store.size<=keep)return;const L=[...store.values()].sort((a,b)=>a.used-b.used);
    for(const e of L){if(store.size<=keep)break;if(e===shown||e===held||e.used>tick-10)continue;e.gone=true;e.ctrl.abort();if(e.tex)gl.deleteTexture(e.tex);if(e.hd)gl.deleteTexture(e.hd);store.delete(e.o.id)}}
  /* from the camera of one picture to that of another, in the frame of the first: metres to the right and ahead, and how much farther to the right the second looks.
     The surveying cars of IGN know their place to a few centimetres. A phone does not: there the metres along the road and its bearing are better */
  const axis=o=>o.pano&&o.heading!=null?o.heading+(o.spin||0):o.axis??=track.bearing(o.m,7);
  function way(a,b){const h=axis(a),turn=delta(axis(b)-h)*rad,k=111195;let x,z;
    if(a.pano){const X=delta(b.lon-a.lon)*k*Math.cos(a.lat*rad),Y=(b.lat-a.lat)*k,s=Math.sin(h*rad),c=Math.cos(h*rad);x=X*c-Y*s;z=X*s+Y*c;const l=Math.hypot(x,z),gap=Math.abs(b.m-a.m);if(l>.4*gap&&l<2.5*gap+3)return {x,z,turn}}
    const gap=b.m-a.m;return {x:Math.sin(turn/2)*gap,z:Math.cos(turn/2)*gap,turn}}
  /* metres between two pictures. One picture has about 250 KB, so this decides how much is loaded for each kilometre: every 12 m = 21 MB, every 24 m = 10 MB.
     Walls close to the road need the near ones: with 24 m between them they smear. So all are used at normal speed, fewer when the drive runs fast or the net is slow */
  const net=navigator.connection,thrifty=()=>data==='save'||(data==='auto'&&(!!net?.saveData||net?.type==='cellular'||/2g|3g/.test(net?.effectiveType||''))),HDMOST=data==='fine'?1e9:150*1024;
  const every=speed=>speed>45?48:speed>25?30:speed>17?18:thrifty()?20:9;
  /* the sharp tiles cost another 200 to 800 KB for each picture: only where one sees the difference and where the net carries it easily */
  const dense=()=>W>=1100||H>=1500;
  const quick=speed=>{if(quality==='low'||thrifty()||data==='plain'||!dense())return false;const mean=flow.n?flow.ms/flow.n:0;return speed<18&&stats.hdKb<HDMOST&&flow.n>3&&mean<(data==='fine'?1600:Math.min(1100,12/Math.max(6,speed)*1000))};
  function pair(m,speed){
    const q=street.pair(m);if(!q||q.cross)return q;const gap=every(speed);if(!gap)return q;const I=q.run.items;
    if(q.run.thin!==gap){q.run.thin=gap;const L=q.run.sparse=[];let last=-1e9;for(let i=0;i<I.length;i++)if(I[i].m-last>=gap){L.push(i);last=I[i].m}if(L.at(-1)!==I.length-1)L.push(I.length-1)}
    const L=q.run.sparse;let a=0,b=L.length-1;while(b-a>1){const c=(a+b)>>1;if(I[L[c]].m<=m)a=c;else b=c}
    return {run:q.run,i:L[a],idx:L,k:a,a:I[L[a]],b:I[L[b]],t:clamp((m-I[L[a]].m)/(I[L[b]].m-I[L[a]].m||1),0,1)}}
  function prefetch(m,speed=0){
    const q=pair(m,speed);if(!q)return;const I=q.run.items,ix=q.idx,k=q.cross?0:ix?q.k:q.i,n=ahead||(phone?5:7),after=street.after(q.run),
      own=q.cross?1:ix?ix.length:I.length,at=n=>q.cross&&!n?q.a:n<own?(ix?I[ix[n]]:I[n]):after?.items[n-own];
    const still=speed<.3,fine=quick(speed);let before=null,behind=0;
    for(let i=0;i<n;i++){const o=at(k+i);if(!o)break;const e=load(o,i);if(e.ready&&e.want==null)e.want=delta(track.bearing(o.m,14)-(o.heading??0));
      if(!e.ready)behind++;if(e.ready&&o.pano&&(still?i<1&&!thrifty():fine&&!behind&&i>0&&i<4))sharpen(e,still);
      if(before&&i<5)shapeOf(before,e);before=e}
    drop1(m)}

  function set(u,n,e,base,at){
    const o=e.o,m=mount(o),L=lens(e);gl.activeTexture(gl.TEXTURE0+base);gl.bindTexture(gl.TEXTURE_2D,e.tex||blank);gl.activeTexture(gl.TEXTURE2+base);gl.bindTexture(gl.TEXTURE_2D,e.hd||blank);
    gl.uniform4f(u['f'+n],o.pano?0:1,o.pano?street.hood(o):L.tw,o.pano?(o.spin||0)/360:L.th,o.pano?street.hood(o,true):L.h);gl.uniform3fv(u['g'+n],e.gain||ONE);gl.uniform4f(u['r'+n],at[0],at[1],at[2]-m.yaw0,e.hd?.5+Math.max(.001,e.hdIn)*.5:0);gl.uniform4fv(u['w'+n],e.hdBox||[0,0,1,1])}
  const mat=(yaw,pitch,roll)=>{const c=Math.cos(yaw),s=Math.sin(yaw),q=Math.cos(pitch),p=Math.sin(pitch),r=Math.cos(roll),t=Math.sin(roll);
    /* columns: where right, up and ahead of the picture point to. Clockwise roll: the head leans to the right */
    const X=[c,0,-s],Y=[-s*p,q,-c*p],Z=[s*q,p,c*q];return [0,1,2].map(i=>X[i]*r-Y[i]*t).concat([0,1,2].map(i=>X[i]*t+Y[i]*r),Z)};
  /* the frame of the picture. A full circle takes exactly the driver's camera. A windscreen photograph shows only about 60 degrees: it is brought nearer
     until it fills the glass, with its horizon at the driver's horizon and the road straight ahead */
  const raised={pitch:0,near:1};
  function frame(A,cam,aspect){
    const pano=A.o.pano,L=lens(A);let {fov,yaw=0,pitch=0,roll=0,top=1,floor=-1,step=0}=cam;
    /* a camera that looks aside: the frame goes with it for the most part, the rest is cut away */
    const aside=pano?0:mount(A.o).yaw0,go=aside*.72,room=L.tw*.95-Math.abs(aside-go);
    if(!fov){pitch+=pano?(aspect<1?.2:.09):0;const fy=pano?(aspect<1?Math.tan(33*rad):Math.tan(clamp(27-(aspect-1.6)*4,20,29)*rad)):L.th*.94;let fx=fy*aspect,k=pano?1.15:room;yaw+=go;if(fx>k)return {fx:k,fy:k/aspect,yaw,pitch:pitch+(pano?0:Math.atan(L.h)),roll};return {fx,fy,yaw,pitch:pitch+(pano?0:Math.atan(L.h)),roll}}
    let fy=Math.tan(fov*rad/2),fx=fy*aspect;if(pano){raised.pitch=0;raised.near=1;if(step>0){const low=street.hood(A.o)-.02,reach=k=>Math.atan(fy*k*-floor),want=low-pitch,near=clamp(Math.tan(Math.max(.05,-want))/(fy*-floor),.8,1),up=clamp(low+reach(near)-pitch,0,.34);raised.near=1+(near-1)*step;raised.pitch=up*step}return {fx:fx*raised.near,fy:fy*raised.near,yaw,pitch:pitch+raised.pitch,roll}}
    const t=Math.tan(pitch),line=-t/fy,wide=room/(fx*(1+Math.min(.5,Math.abs(Math.tan(clamp(yaw,-.5,.5)))/fx*.5))),high=(L.h+L.th)*.96/Math.max(.05,(top-line)*fy),low=(L.th-L.h)*.96/Math.max(.05,(line-floor)*fy);
    let s=Math.min(1,wide);s=Math.max(Math.min(s,high,low),s*.68);return {fx:fx*s,fy:fy*s,yaw:go+Math.atan(Math.tan(clamp(yaw,-.6,.6))*s),pitch:Math.atan(t*s),roll}}

  /* where one photographer ends and another begins, the light would jump. Over 60 m before and after, both meet in the middle: brightness and white balance */
  function light(A,B,dt){
    for(const e of new Set([A,B])){let g=ONE;const r=street.run(e.o.m);if(r){const n=street.after(r),p=street.before(r);
        for(const [x,y,d] of [[r.items.at(-1),n?.items[0],r.to-e.o.m],[r.items[0],p?.items.at(-1),e.o.m-r.from]]){if(!y||d>60)continue;const a=store.get(x.id)?.mean||edge.get(x.id),b=store.get(y.id)?.mean||edge.get(y.id);if(!a||!b)continue;edge.set(x.id,a);edge.set(y.id,b);if(edge.size>40)edge.delete(edge.keys().next().value);
          const k=.5*(1-d/60);g=g.map((v,i)=>v*Math.pow(clamp(b[i]/a[i],.45,2.2),k))}}
      if(!e.gain)e.gain=g.slice();else for(let i=0;i<3;i++)e.gain[i]+=(g[i]-e.gain[i])*Math.min(1,dt*3)}}
  const edge=new Map();
  /* the picture shown, as a whole circle, for the mirrors: made ready once for each picture, from what is loaded already */
  let back=null,backFor='';
  function lookBack(){const e=shown;if(!e||e.o.id===backFor)return;backFor=e.o.id;if(!e.blob){back=null;return}
    createImageBitmap(e.blob).then(image=>{if(dead||backFor!==e.o.id){image.close();return}const was=back?.image;back={image,kind:'round',turn:delta(track.bearing(e.o.m,14)-(e.o.heading??0)),horizon:.5,id:e.o.id};if(was)setTimeout(()=>was.close(),1500)}).catch(()=>{})}
  const api={canvas,stats,raised,behind(){lookBack();return back},mounts,get lost(){return lost},get credit(){return shown?.credit||null},get frame(){return shown?.o||null},flat(m){const r=street.run(m);return !!r&&!r.pano},
    resize(){const d=Math.min(devicePixelRatio||1,phone?1.7:2),w=Math.max(2,Math.round(canvas.clientWidth*d)),h=Math.max(2,Math.round(canvas.clientHeight*d)),k=Math.min(1,Math.sqrt((phone?1.5e6:2.6e6)/(w*h)));W=Math.round(w*k);H=Math.round(h*k);canvas.width=W;canvas.height=H;gl.viewport(0,0,W,H)},
    prefetch,
    /* 0..1: how much of what is needed at m is there */
    pair:m=>pair(m,tempo),ready(m){const q=pair(m,tempo);if(!q)return 0;const a=store.get(q.a.id),b=store.get(q.b.id);return ((a?.ready?1:0)+(b?.ready?1:0))/2},
    render(m,{dt=.016,speed=0,...cam}={}){
      if(dead||lost)return 0;if(!W)api.resize();tempo=speed;prefetch(m,speed);const q=pair(m,speed);
      let A=q&&store.get(q.a.id),B=q&&store.get(q.b.id),t=q?q.t:0;if(A&&!A.ready)A=null;if(B&&!B.ready)B=null;
      if(q&&!A&&!B){/* not there yet: stay on the nearest picture we have, never black */let best=null;for(const e of store.values())if(e.ready&&Math.abs(e.o.m-m)<120&&(!best||Math.abs(e.o.m-m)<Math.abs(best.o.m-m)))best=e;A=best;t=0}
      const has=!!(A||B);const last=q?(q.cross?q.next:street.after(q.run)||q.run).to:0,stay=has&&q&&(last-m>Math.max(5,speed*.45)||last>track.length-40);fade=clamp(fade+(stay?dt*2.6:-dt*2.6),0,1);
      if(!has){if(!held||fade<=0)return 0;A=held;t=0}
      if(!A){A=B;t=0}if(!B){B=A;t=0}
      A.used=++tick;B.used=++tick;const turnAB=A===B?0:Math.abs(delta(axis(B.o)-axis(A.o)))*rad,calm=A===B?0:A.o.seq!==B.o.seq||street.quiet(A.o)?1:A.o.pano?smooth(turnAB,.26,.42):smooth(turnAB,.07,.15),s=calm<.99?shapeOf(A,B):null,deep=!!s?.W,wide=B.o.m-A.o.m;
      if(s!==laid){laid=s;if(s)s.deep=deep?s.trust*(1-calm):0}if(deep)s.deep=Math.min(s.trust*(1-calm),s.deep+dt*5); /* where the two pictures do not explain each other, the simple road takes over and one picture fades into the other */
      /* sharp beats smooth: the near picture carries the way, the next one takes over late and quickly */
      const mix=A===B?0:calm>.5?smooth(t,.4,.62):deep?(A.o.pano?smooth(t,.36,.58):smooth(t,.42,.66)):A.o.pano?smooth(t,.4,.7):smooth(t,wide>22?.76:.6,wide>22?.94:.9);
      shown=mix>.5?B:A;held=shown;if(shown.o!==api.last){api.last=shown.o;onFrame?.(shown.o,shown.credit)}
      for(const e of [A,B])if(e.hd)e.hdIn=Math.min(1,(e.hdIn||0)+dt*5);
      for(const k of mounts.values())if(k.to){const e=1-Math.exp(-dt*1.4);k.h+=(k.to.h-k.h)*e;k.yaw0+=(k.to.yaw0-k.yaw0)*e}
      let f=frame(A,cam,W/H);if(A!==B&&(A.o.seq!==B.o.seq)){const g=frame(B,cam,W/H);f=Object.fromEntries(Object.keys(f).map(k=>[k,f[k]+(g[k]-f[k])*mix]))}light(A,B,dt);const C=mat(f.yaw,f.pitch,f.roll),lean=s?s.pitch*s.deep:0,high=(A.o.pano?2.3:1.45)-drop;
      const g=A===B?{x:0,z:Math.max(1,q?q.b.m-q.a.m:10),turn:0}:way(A.o,B.o);if(A===B)t=clamp((m-A.o.m)/g.z,-.6,1.2);
      const psi=g.turn+(s?s.yaw*s.deep:0),dr=s?s.drift*s.deep:0,X=g.x*Math.cos(dr)+g.z*Math.sin(dr),Z=g.z*Math.cos(dr)-g.x*Math.sin(dr),L0=Math.hypot(X,Z);
      /* the head turns without a jerk from one picture to the next: the pace of turning at each picture is the mean of what comes before and after */
      const I=q&&!q.cross?q.run.items:null,ix=q?.idx,k0=ix?q.k:q?.i,near=n=>I?(ix?I[ix[k0+n]]:I[k0+n]):null,P=near(-1),N=near(2),pace=(a,b,c)=>a&&c?delta(axis(c)-axis(a))*rad/Math.max(4,c.m-a.m)*L0:psi;
      const m0=A===B?0:pace(P,A.o,B.o),m1=A===B?0:pace(A.o,B.o,N),t2=t*t,t3=t2*t,e=A===B?0:(t3-2*t2+t)*clamp(m0,-1,1)+(3*t2-2*t3)*psi+(t3-t2)*clamp(m1,-1,1);
      const bulge=-L0*psi*.5*t*(1-t),ex=X*t+bulge*Z/(L0||1),ez=Z*t-bulge*X/(L0||1),ce=Math.cos(e),se=Math.sin(e),seen=(x,z,turn)=>{const a=x-ex,b=z-ez;return [a*ce-b*se,a*se+b*ce,turn]};
      const quiet=(p,z,turn)=>calm?[p[0]*(1-calm),p[1]*(1-calm)+z*calm,p[2]*(1-calm)+turn*calm]:p,ahead1=Math.min(L0,12)*.45,atA=quiet(seen(0,0,e),-t*ahead1,0),atB=A===B?atA:quiet(seen(X,Z,e-psi),(1-t)*ahead1,0);api.last3={psi,e,X,Z,drift:dr,q:s?.quality,side:s?.side};
      /* where the picture before stood, seen from here */
      let C3=null,at3=null;if(A!==B&&A.o.pano&&!calm){const c=near(-1),e3=c&&store.get(c.id);if(e3?.ready&&c.pano&&A.o.m-c.m<30){const g3=way(c,A.o),s3=shapes.get(c.id+'|'+A.o.id),p3=g3.turn+(s3?.yaw||0),d3=s3?.drift||0,x3=g3.x*Math.cos(d3)+g3.z*Math.sin(d3),z3=g3.z*Math.cos(d3)-g3.x*Math.sin(d3);C3=e3;e3.used=tick;at3=seen(-x3*Math.cos(p3)+z3*Math.sin(p3),-x3*Math.sin(p3)-z3*Math.cos(p3),e+p3)}}
      const common=u=>{gl.uniform1f(u.third,0);if(C3){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,C3.tex);gl.uniform4f(u.fc,0,street.hood(C3.o),(C3.o.spin||0)/360,street.hood(C3.o,true));gl.uniform4f(u.rc,at3[0],at3[1],at3[2],0);gl.uniform3fv(u.gc,C3.gain||A.gain||ONE)}gl.uniform2f(u.fov,f.fx,f.fy);gl.uniformMatrix3fv(u.cam,false,C);gl.uniform1f(u.mixv,mix);gl.uniform1f(u.apart,Math.max(smooth(calm,0,.3),smooth(wide,12,17)));gl.uniform1f(u.fade,1);gl.uniform1f(u.up,drop);
        /* what the compass did not know is shared: at A picture A stands as it was taken, at B picture B */
        gl.uniform2f(u.pt,-lean*t,lean*(1-t));gl.uniform1f(u.early,Math.min(1,Math.max(0,t)*5));set(u,'a',A,0,atA);set(u,'b',B,1,atB)};
      gl.useProgram(flatP.p);common(flatP.u);gl.uniform1f(flatP.u.high,high);gl.disable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER,tri);for(const a of [aD,aW])if(a!==aP)gl.disableVertexAttribArray(a);gl.enableVertexAttribArray(aP);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
      if(deep){
        const L={...lens(A),h:s.shape.h},kind=L.pano?'o':L.h.toFixed(3)+L.th.toFixed(3);
        gl.bindBuffer(gl.ARRAY_BUFFER,dirs);if(laidDirs!==kind){laidDirs=kind;api.D=directions(L);gl.bufferData(gl.ARRAY_BUFFER,api.D,gl.DYNAMIC_DRAW);api.on=null}
        gl.disableVertexAttribArray(aP);gl.enableVertexAttribArray(aD);gl.vertexAttribPointer(aD,3,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ARRAY_BUFFER,invs);if(api.on!==s){api.on=s;const D=api.D,w=new Float32Array(GW*GH*3);for(let i=0;i<GW*GH;i++){w[i*3]=s.W[i];w[i*3+1]=modelInverse(D[i*3],D[i*3+1],D[i*3+2],A.o.pano?2.3:1.45);w[i*3+2]=s.sky[i]}gl.bufferData(gl.ARRAY_BUFFER,w,gl.DYNAMIC_DRAW)}
        gl.enableVertexAttribArray(aW);gl.vertexAttribPointer(aW,3,gl.FLOAT,false,0,0);
        gl.useProgram(deepP.p);common(deepP.u);gl.uniform1f(deepP.u.deep,s.deep);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.DEPTH_BUFFER_BIT);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tris);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0)
      }
      return smooth(fade,0,1)},
    reset(){fade=0;held=null;shown=null},
    busy(m){const q=pair(m,tempo);if(!q)return false;const a=store.get(q.a.id),b=store.get(q.b.id);return !(a?.ready||a?.bad)||!(b?.ready||b?.bad)||fade<1||running>0},
    dispose(){dead=true;worker?.terminate();for(const e of store.values()){e.gone=true;e.ctrl.abort();if(e.tex)gl.deleteTexture(e.tex);if(e.hd)gl.deleteTexture(e.hd)}store.clear();shapes.clear();gl.getExtension('WEBGL_lose_context')?.loseContext()}
  };
  return api
}
