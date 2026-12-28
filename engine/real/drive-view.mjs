/* "The real road": the street photographs of a road as a continuous drive, seen from the driver's own eye.
   Two neighbouring photographs give the true shape of what stands along the road, and how the camera really moved (depth.mjs). The eye moves through that shape; the near photograph
   is laid on it and the next one takes over, already in the right place. So walls and trees pass by as they do in a car. No slideshow, and never a step back.
   Which pictures are used, when one follows the other and how fast one may drive: chain.mjs. Loading and unpacking: pictures.mjs, a worker. Here one frame costs one frame: at most one strip
   of a picture goes to the graphics card, nothing is unpacked, nothing is worked out.
   createDriveView(canvas, track, street, {onFrame}) -> { step(m), lead(m), hold(want), render(m, {dt, speed, fov, yaw, pitch, roll}), ready(m), prefetch(m), resize(), dispose(), lost }
   fov = degrees, upright; yaw right +, pitch up +, roll clockwise +, in radians: the same as cabin.eye. Without fov the view chooses its own frame. */
import {delta,rad,clamp} from '../geo.mjs';
import {GW,GH,directions} from './shape.mjs';
import {spacing,follow,handover,limit,leader,smooth,FAR,reach,held,dwell,shutter,sweeper,strips,mirror} from './chain.mjs';
import {createPictures} from './pictures.mjs';
const SEE=`precision highp float;uniform float early;
uniform sampler2D ta,tb,ha,hb;uniform vec4 fa,fb,wa,wb;uniform vec2 fine2,rim2;uniform vec3 ga,gb,pa,pb;uniform mat3 ma,mb;uniform float mixv,fade,apart; /* apart: the two pictures stand too far from each other (or turn too much) for one to show the road which the car of the other hides. Then the road just in front of that car is drawn out over the place */
uniform vec2 fov;uniform mat3 cam;
const float PI=3.14159265;
/* the grain of asphalt, fixed to the ground: it runs under the wheels as one rides */
float dot1(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x*13.7);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(dot1(i),dot1(i+vec2(1.,0.)),f.x),mix(dot1(i+vec2(0.,1.)),dot1(i+1.),f.x),f.y);}
uniform vec3 rough; /* how much of each size of grain the eye can still follow at this speed: what moves on by half its own size from one frame to the next would seem to run backwards */
float grain(vec2 p){p+=400.;float far=smoothstep(4.,11.,length(p-400.));return 1.+rough.x*mix(.2,.05,far)*(soft(p*16.)-.5)+rough.y*.1*(soft(p*3.1)-.5)+rough.z*.05*(soft(p*.7)-.5);}
/* colour there, and how much of it there is. M, P = turn and place of the camera, f = [0 full circle / 1 flat, half width, half height, horizon] as tangents,
   s = how much of the sharper copy h is shown, w = where that lies, o = flat pictures: from where on they fade towards their edge */
vec4 see(sampler2D t,sampler2D h,vec4 f,vec4 w,float s,float o,mat3 M,vec3 P,vec3 X){
  vec3 d=M*(X-P);
  if(f.x<.5){
    float a=atan(d.x,d.z),e=atan(d.y,length(d.xz)),edge=mix(f.y,f.w,smoothstep(1.7,2.5,abs(a))),free=smoothstep(edge,edge+.09,e);vec2 u=vec2(fract(.5+f.z+a/(2.*PI)),.5-max(e,edge+.03)/PI);vec4 col=vec4(texture2D(t,u).rgb,.012+.988*free);if(e<edge){/* under the car lies road: its own edge goes on for a hand's breadth and then passes into the plain colour of the road ahead */float q=edge-e,k=.03+.2*smoothstep(0.,.3,q),side=abs(sin(a))*length(d.xz),c0=fract(.5+f.z);vec3 far=vec3(0.);float g=grain(d.xz);for(int i=-3;i<4;i++){float o1=float(i)/3.;far+=texture2D(t,vec2(fract(c0+o1*.028),u.y-.012*abs(o1))).rgb;if(i!=0)col.rgb+=texture2D(t,vec2(fract(u.x+k*o1),u.y)).rgb;}col.rgb=mix(col.rgb,far*g,smoothstep(-.01,.06,q)*(1.-smoothstep(1.8,3.6,side)))/7.;} /* f.y ahead, f.w behind: below that stands the camera car itself: there the other picture is used, and where that one is blind too, the road farther out goes on */
    if(s>0.){vec2 q=vec2(fract(u.x-w.x),u.y-w.y)/w.zw;float rim=.022/w.z,k=w.z>.99?1.:smoothstep(0.,rim,q.x)*(1.-smoothstep(1.-rim,1.,q.x))*smoothstep(0.,.02,q.y)*(1.-smoothstep(.98,1.,q.y));if(k>0.)col.rgb=mix(col.rgb,texture2D(h,q).rgb,k*s*step(edge,e));}
    return col;}
  if(d.z<.25)return vec4(0.);
  vec2 q=vec2(d.x/d.z/f.y,(d.y/d.z-f.w)/f.z);float k=(1.-smoothstep(o,.995,abs(q.x)))*(1.-smoothstep(o,.995,abs(q.y)));
  return vec4(texture2D(t,vec2(q.x*.5+.5,.5-q.y*.5)).rgb,k);
}
uniform sampler2D tc;uniform vec4 fc;uniform mat3 mc;uniform vec3 gc,pc;uniform float third;
uniform float looks;uniform vec3 rush; /* the way the eye travels while the shutter of a film camera is open, in metres: what stands near the road is drawn out along it, what is far stays sharp. Up to four looks, each picture point at its own place on that way, so there is fine grain and no double edge. Zero: one look */
vec4 both(vec3 X,float seenA){vec4 a,b;if(dot(rush,rush)>1e-6){vec3 n=normalize(X);float j=fract(sin(dot(n.xy*1200.+n.z*311.,vec2(12.9898,78.233)))*43758.5453);a=vec4(0.);b=vec4(0.);for(int i=0;i<4;i++){if(float(i)>=looks)break;vec3 Y=X+rush*((float(i)+j)/looks-.5);a+=see(ta,ha,fa,wa,fine2.x,rim2.x,ma,pa,Y);b+=see(tb,hb,fb,wb,fine2.y,rim2.y,mb,pb,Y);}a/=looks;b/=looks;}else{a=see(ta,ha,fa,wa,fine2.x,rim2.x,ma,pa,X);b=see(tb,hb,fb,wb,fine2.y,rim2.y,mb,pb,X);}if(fa.x<.5&&fb.x<.5){/* near the one camera its own picture shows the hidden road well enough, unless a wall stands there */float wall=smoothstep(-1.5,-.6,X.y);a.a=mix(a.a,1.,apart*max(wall,smoothstep(12.,16.,length(X.xz-pb.xz))));b.a=mix(b.a,1.,apart*max(wall,smoothstep(12.,16.,length(X.xz-pa.xz))));}a.rgb*=ga;b.rgb*=gb;float kb=mix(1.,mixv,seenA*(fa.x<.5?a.a:1.))*b.a,ka=(1.-mixv*b.a)*a.a*seenA;float hole=1.-smoothstep(.05,.5,ka+kb);if(hole>0.&&third>.5&&X.y<-.4){vec4 c=see(tc,ha,fc,wa,0.,.93,mc,pc,X);float qa=ka+a.a*.3*hole,qb=kb+b.a*.3*hole;return vec4(mix((a.rgb*qa+b.rgb*qb)/max(qa+qb,1e-4),c.rgb*gc,hole*smoothstep(.02,.9,c.a)),1.);}
  if(ka+kb<.05){ka+=a.a*.3;kb+=b.a*.3;}return vec4((a.rgb*ka+b.rgb*kb)/max(ka+kb,1e-4),ka+kb);}
vec4 out4(vec3 col,vec2 v){vec2 q=v*vec2(.82,.9);return vec4(col*(1.-.13*dot(q,q))*fade,1.);}
`;
const VS1='attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
const FS1=SEE+`varying vec2 v;uniform float high;uniform vec2 wide;
/* a windscreen photograph ends somewhere: above and below it its own edge goes on, softly */
vec3 beyond(sampler2D t,vec4 f,mat3 M,vec3 P,vec3 X){vec3 d=M*(X-P);float z=max(d.z,.05);vec2 q=vec2(d.x/z/f.y,(d.y/z-f.w)/f.z),e=clamp(q,vec2(-.96),vec2(.96));float o=length(q-e);vec3 g=vec3(0.);float n=0.;
  for(int i=-4;i<5;i++){float k=float(i),w=1.-abs(k)*.16;vec2 s=clamp(e+vec2(k*(.01+.05*o),-sign(q.y)*(abs(k)*.008+.2*(1.-exp(-o*4.)))),vec2(-.97),vec2(.97));g+=texture2D(t,s*vec2(.5,-.5)+.5).rgb*w;n+=w;}return g/n;}
void main(){
  vec3 d=normalize(cam*vec3(v*fov,1.));
  float u=clamp((d.y-.2)/.35,0.,1.),s=abs(d.x)/wide.x*(1.-u),f=(1.-u*.8)/wide.y,g=d.y<-.001?-d.y/high:0.;vec3 X=d/max(g,sqrt(s*s+f*f)); /* the same as modelInverse in shape.mjs */
  vec4 c=both(X,1.);if(fa.x>.5){float hole=1.-smoothstep(0.,.35,c.a);if(hole>0.)c.rgb=mix(c.rgb,beyond(ta,fa,ma,pa,X),hole);}
  gl_FragColor=out4(c.rgb,v);
}`;
const VS2=SEE+`attribute vec3 d;attribute vec2 w;varying vec3 X;varying float air;
void main(){air=w.y;X=(d/w.x)*ma+pa;vec3 e=X*cam;gl_Position=vec4(e.x/fov.x,e.y/fov.y,e.z*1.0006-.6002,e.z);}`;
const FS2='#extension GL_OES_standard_derivatives : enable\n'+SEE+`varying vec3 X;varying float air;void main(){
  /* between something near and what lies behind it the first picture shows nothing: there the second one is used at once */
  vec3 n=normalize(cross(dFdx(X),dFdy(X))+1e-9),a=normalize(X-pa),o=normalize(X);
  /* a surface that the first picture saw much smaller than we see it now would smear: the second picture has it better */
  vec3 ax=dFdx(a),ay=dFdy(a),ox=dFdx(o),oy=dFdy(o);float E=dot(ax,ax),F=dot(ax,ay),G=dot(ay,ay),low=.5*(E+G-sqrt((E-G)*(E-G)+4.*F*F)),here=sqrt(max(dot(ox,ox)*dot(oy,oy)-dot(ox,oy)*dot(ox,oy),0.));
  float fine=smoothstep(.24,.42,sqrt(max(low,0.)/max(here,1e-12)));
  float open=smoothstep(.6,.95,air);fine=max(fine,open); /* the empty sky may be stretched as one likes: nobody sees it */
  vec4 c=both(X,mix(1.,fine,early));
  /* a skin between something near and what lies far behind it is not a surface: there one sees the distance, as the second picture shows it */
  float skin=(1.-smoothstep(.008,.03,abs(dot(n,a))))*early*(1.-open);if(skin>0.){vec4 b=see(tb,hb,fb,wb,fine2.y,rim2.y,mb,pb,o*150.);c.rgb=mix(c.rgb,b.rgb*gb,skin*smoothstep(.1,.5,b.a));}
  vec3 e=X*cam;vec2 v=e.xy/fov/max(e.z,.01);if(c.a<.02||fa.x>.5&&c.a<.3)discard;gl_FragColor=out4(c.rgb,v);}`;
const ONE=[1,1,1],NOX=[0,0,1,1];
const NAMES=['ta','tb','ha','hb','fa','fb','wa','wb','pa','pb','ma','mb','fine2','rim2','mixv','fade','fov','cam','high','wide','early','ga','gb','tc','fc','mc','pc','gc','third','apart','rough','rush','looks'];
/* small matrix sums without new arrays: rows first */
const turnTo=(o,yaw,pitch,roll)=>{const c=Math.cos(yaw),s=Math.sin(yaw),q=Math.cos(pitch),p=Math.sin(pitch),r=Math.cos(roll),t=Math.sin(roll),a=-p*s,b=-p*c;o[0]=c*r-a*t;o[1]=-q*t;o[2]=-s*r-b*t;o[3]=c*t+a*r;o[4]=q*r;o[5]=-s*t+b*r;o[6]=q*s;o[7]=p;o[8]=q*c;return o};
const mul=(o,A,B)=>{for(let i=0;i<9;i+=3)for(let j=0;j<3;j++)o[i+j]=A[i]*B[j]+A[i+1]*B[j+3]+A[i+2]*B[j+6];return o},mulT=(o,A,B)=>{for(let i=0;i<3;i++)for(let j=0;j<3;j++)o[i*3+j]=A[i]*B[j]+A[i+3]*B[j+3]+A[i+6]*B[j+6];return o}; /* mulT: the first one turned back */
const flip=(o,A)=>{o[0]=A[0];o[1]=A[3];o[2]=A[6];o[3]=A[1];o[4]=A[4];o[5]=A[7];o[6]=A[2];o[7]=A[5];o[8]=A[8];return o};
const back3=(o,M,x,y,z)=>{o[0]=M[0]*x+M[3]*y+M[6]*z;o[1]=M[1]*x+M[4]*y+M[7]*z;o[2]=M[2]*x+M[5]*y+M[8]*z;return o};
const F9=()=>new Float32Array(9),F3=()=>new Float32Array(3);
export function createDriveView(canvas,track,street,{onFrame,quality='auto',ahead,drop=0,data='auto'}={}){
  const wish={alpha:false,antialias:false,depth:true,powerPreference:'high-performance',preserveDrawingBuffer:false},gl2=canvas.getContext('webgl2',wish),gl=gl2||canvas.getContext('webgl',wish);if(!gl)return null;
  /* the shaders are written for the old WebGL; the new one (whose textures get their room at once, without a halt) wants a few words changed */
  const words=(k,s)=>!gl2?s:'#version 300 es\n'+s.replace(/^#extension.*\n/,'').replace(/\battribute\b/g,'in').replace(/\bvarying\b/g,k===gl.VERTEX_SHADER?'out':'in').replace(/\btexture2D\b/g,'texture').replace(/^precision highp float;/,k===gl.VERTEX_SHADER?'precision highp float;':'precision highp float;out vec4 shownColour;').replace(/\bgl_FragColor\b/g,'shownColour');
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE),phone=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<800;
  gl.getExtension('OES_standard_derivatives');const beside=gl.getExtension('KHR_parallel_shader_compile');
  const build=(vs,fs)=>{const p=gl.createProgram(),hs=[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].map(([k,s])=>{const h=gl.createShader(k);gl.shaderSource(h,words(k,s));gl.compileShader(h);gl.attachShader(p,h);return h});gl.linkProgram(p);return {p,hs,u:null}};
  const flatP=build(VS1,FS1),deepP=build(VS2,FS2);let aP=-1,aD=-1,aW=-1,built=0;
  /* the graphics card gets both programs ready beside the page, and each has drawn one point before it is needed: so neither holds up the ride. true = ready */
  function programs(){if(built===3)return true;try{const g=[flatP,deepP][built];
      if(g){if(beside&&!gl.getProgramParameter(g.p,beside.COMPLETION_STATUS_KHR))return false;if(!gl.getProgramParameter(g.p,gl.LINK_STATUS))throw Error(g.hs.map(h=>gl.getShaderInfoLog(h)).join(' ')+gl.getProgramInfoLog(g.p));
        gl.useProgram(g.p);g.u=Object.fromEntries(NAMES.map(n=>[n,gl.getUniformLocation(g.p,n)]));['ta','tb','ha','hb','tc'].forEach((n,i)=>{gl.uniform1i(g.u[n],i);gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,blank)});gl.viewport(0,0,1,1);
        if(built){aD=gl.getAttribLocation(g.p,'d');aW=gl.getAttribLocation(g.p,'w');gl.disableVertexAttribArray(aP);gl.bindBuffer(gl.ARRAY_BUFFER,dirs);gl.enableVertexAttribArray(aD);gl.vertexAttribPointer(aD,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,invs);gl.enableVertexAttribArray(aW);gl.vertexAttribPointer(aW,2,gl.FLOAT,false,0,0);gl.enable(gl.DEPTH_TEST);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tris);gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0)}
        else{aP=gl.getAttribLocation(g.p,'p');gl.bindBuffer(gl.ARRAY_BUFFER,tri);gl.enableVertexAttribArray(aP);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3)}
        gl.viewport(0,0,W||1,H||1)}
      built++}catch(e){console.warn('street photographs',e);lost=true}return built===3}
  const buffer=(kind,data,use)=>{const b=gl.createBuffer();gl.bindBuffer(kind,b);gl.bufferData(kind,data,use);return b};
  const tri=buffer(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW),dirs=buffer(gl.ARRAY_BUFFER,new Float32Array(GW*GH*3),gl.DYNAMIC_DRAW),invs=buffer(gl.ARRAY_BUFFER,new Float32Array(GW*GH*2),gl.DYNAMIC_DRAW),sheet=new Float32Array(GW*GH*2);
  const idx=new Uint16Array((GW-1)*(GH-1)*6);{let i=0;for(let r=0;r<GH-1;r++)for(let c=0;c<GW-1;c++){const a=r*GW+c,b=a+GW;idx.set([a,b,a+1,a+1,b,b+1],i);i+=6}}const tris=buffer(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
  const edges=()=>{for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)};
  const blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([20,30,30]));edges();
  const shapes=new Map(),mounts=new Map();let dead=false,lost=false,W=0,H=0,shown=null,fade=0,laid=null,laidDirs='';
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
  const stats={loaded:0,failed:0,kb:0,hdKb:0,hd:0,shapes:0,solveMs:0,late:0,bad:0,skipped:0,rate:0,quality:[],trust:[],back:[],ready:0};

  /* ---- the workers: one fetches and unpacks, one works out the shape; the pictures go from the one to the other without passing here ---- */
  let depth=null,fetcher=null,asks=null;
  try{depth=new Worker(new URL('./depth.mjs',import.meta.url),{type:'module'});depth.onmessage=e=>solved(e.data);depth.onerror=()=>{depth?.terminate();depth=null;for(const s of shapes.values())s.busy=false}}catch{}
  const here=()=>{const hear=createPictures(m=>{if(m.pic)depth?.postMessage(m,[m.pic.L.buffer,m.pic.S.buffer]);else got(m)},(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}));fetcher=null;asks=hear;hear({most:phone?5:8});for(const e of links)if(!e.ready)request(e);order()};
  const links=[];let before=null; /* the chain: links[0] is the picture one is leaving, links[1] the next. before = the one before that */
  if(typeof OffscreenCanvas!=='undefined')try{fetcher=new Worker(new URL('./pictures.mjs',import.meta.url),{type:'module'});fetcher.onmessage=e=>got(e.data);fetcher.onerror=()=>{if(fetcher){fetcher.terminate();if(!dead)here()}};asks=m=>fetcher.postMessage(m);asks({most:phone?5:8});if(depth){const c=new MessageChannel();fetcher.postMessage({port:c.port1},[c.port1]);depth.postMessage({port:c.port2},[c.port2])}}catch{fetcher=null}
  if(!fetcher)here();

  const mount=o=>o.pano?ZERO:mounts.get(o.seq)||START,ZERO={h:0,yaw0:0},START={h:.09,yaw0:0};
  const HALF=.6; /* half width of a phone camera, as a tangent: about 62 degrees across */
  const lens=e=>({pano:e.o.pano,tw:HALF,th:HALF/(e.ratio||1.6),h:mount(e.o).h});
  function solved(r){const s=shapes.get(r.key);if(!s)return;s.busy=false;if(r.bad){s.bad=true;stats.bad++;return}
    s.W=r.W;s.sky=r.sky;s.R=r.R;s.T=r.T;s.turn=r.turn;s.psi=s.way.turn+r.turn[0];s.shape=r.shape;s.back=r.back;s.trust=r.trust;s.L=Math.hypot(r.T[0],r.T[1],r.T[2]);
    stats.shapes++;stats.solveMs+=r.ms||0;work+=((r.ms||0)/1000-work)*.2;for(const [k,v] of [['quality',r.quality],['trust',r.trust],['back',r.back]]){stats[k].push(+v.toFixed(2));if(stats[k].length>40)stats[k].shift()}
    if(!s.pano&&r.mounted>2){const m=mounts.get(s.seq)||mounts.set(s.seq,{h:r.shape.h,yaw0:r.shape.yaw0,to:null}).get(s.seq);m.to=r.to}}
  let work=.25; /* seconds for one shape */
  const calmly=(A,B)=>A.o.seq!==B.o.seq||B.m-A.m>38||street.quiet(A.o)||hairpin(A,B); /* two photographers, a series whose directions are not known well, or places so far apart that the pictures cannot explain each other: one picture passes into the other */
  /* a windscreen photograph shows about 60 degrees. In a hairpin the next one looks where this one shows nothing: each is then driven into straight ahead, and they change places in the middle of the bend */
  const hairpin=(A,B)=>!A.o.pano&&!B.o.pano&&Math.abs(delta(axis(B.o)-axis(A.o)))>32;
  function shapeOf(A,B){const key=A.o.id+'|'+B.o.id,s=shapes.get(key);if(s||!depth||calmly(A,B)||!A.ratio||!B.ratio)return s||null;const gap=B.m-A.m;if(gap<2||gap>FAR+6)return null;
    const w=way(A.o,B.o),n={key,busy:true,at:performance.now(),pano:A.o.pano,seq:A.o.seq,way:w};shapes.set(key,n);while(shapes.size>30)shapes.delete(shapes.keys().next().value);
    depth.postMessage({key,a:A.o.id,b:B.o.id,seq:A.o.seq,shape:lens(A),bx:w.x,bz:w.z,yaw:w.turn,high:A.o.pano?2.3:1.45,at:A.m});return n}
  /* is all that is needed for the way from A to B there? */
  const settled=(A,B)=>{if(!A.tex||!B.tex)return false;if(!depth||calmly(A,B))return true;const s=shapes.get(A.o.id+'|'+B.o.id);return s?!s.busy||performance.now()-s.at>6000:!A.ready||!B.ready?B.m-lastM<pace*1.6:B.m-A.m>FAR+6};

  /* ---- pictures ---- */
  const pool=[];
  const texture=(w,h)=>{const k=pool.findIndex(p=>p.w===w&&p.h===h);if(k>=0)return pool.splice(k,1)[0];const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);edges();if(gl2)gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);return {t,w,h}};
  const release=t=>{if(!t)return;if(pool.length>3)gl.deleteTexture(pool.shift().t);pool.push(t)};
  const free=e=>{e.gone=true;release(e.tex);release(e.hd);release(e.coming?.to);e.coming?.strips.forEach(s=>s.close());e.tex=e.hd=e.coming=null;e.back?.close();e.back=null;e.view?.close();e.view=null};
  const byId=id=>{for(const e of links)if(e.o.id===id)return e;return before?.o.id===id?before:null};
  function request(e){const o=e.o,small=!e.tex&&o.by==='Panoramax'&&e.hurry?street.picture(o).replace(/sd\.jpg$/,'thumb.jpg'):null;asks({ask:{id:o.id,url:street.picture(o),small,crop:street.crop(o),pano:o.pano,spin:o.spin||0,rank:links.indexOf(e),back:mirror(phone),deep:!!depth&&!street.quiet(o)}})}
  const order=()=>asks({ranks:links.map((e,i)=>[e.o.id,i])});
  function got(m){if(dead)return;if(m.kb!=null){stats.kb+=m.kb;return}if(m.flow){stats.rate=m.flow;return}const e=byId(m.id);
    if(m.bad){if(e&&!e.gone){e.bad=true;stats.failed++;leave(e)}return}
    if(m.noTiles){if(e)e.hdBusy='tried';return}
    if(m.tiles){if(!e||e.small||e.hd||m.side*2>max){m.tiles.forEach(t=>t.close());if(e)e.hdBusy='tried';return}e.coming={part:'tiles',strips:m.tiles,at:0,w:m.side*m.cols,h:m.side*2,side:m.side};return}
    if(!e||e.gone||e.ready){m.strips.forEach(s=>s.close());m.back?.close();m.view?.close();return}
    if(e.coming){e.coming.strips.forEach(s=>s.close());release(e.coming.to);e.coming=null}
    e.ratio=m.ratio;if(m.mean)e.mean=m.mean;if(m.back)e.back=m.back;if(m.view)e.view=m.view;e.coming={part:m.part,strips:m.strips,at:0,w:m.w,h:m.h,high:m.high};
    if(m.part==='full'){const i=links.indexOf(e);if(i>0)shapeOf(links[i-1],e);if(i>=0&&links[i+1])shapeOf(e,links[i+1])}}
  /* one strip of one picture for each frame, the picture needed next first */
  function upload(n){for(;n>0;n--){let e=null;for(const x of links)if(x.coming){e=x;break}if(!e)return;const c=e.coming;if(!c.to){c.to=texture(c.w,c.h);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)}const s=c.strips[c.at];
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.to.t);gl.texSubImage2D(gl.TEXTURE_2D,0,c.side?(c.at>>1)*c.side:0,c.side?(c.at&1)*c.side:c.at*c.high,gl.RGBA,gl.UNSIGNED_BYTE,s);s.close();
      if(++c.at<c.strips.length)continue;e.coming=null;
      if(c.part==='tiles'){e.hd=c.to;e.hdIn=0;e.hdBusy=false;stats.hd++}
      else if(c.part==='small'){e.tex=c.to;e.small=true}
      else{e.ready=true;stats.loaded++;if(e.small&&pair&&(pair.A===e||pair.B===e)){e.hd=c.to;e.hdBox=NOX;e.hdIn=0}else{release(e.tex);e.tex=c.to;e.small=false}}}}
  /* from the camera of one picture to that of another, in the frame of the first: metres to the right and ahead, and how much farther to the right the second looks.
     The surveying cars of IGN know their place to a few centimetres. A phone does not: there the metres along the road and its bearing are better */
  const axis=o=>o.pano&&o.heading!=null?o.heading+(o.spin||0):o.axis??=track.bearing(o.m,7);
  function way(a,b){const h=axis(a),turn=delta(axis(b)-h)*rad,k=111195;let x,z;
    if(a.pano){const X=delta(b.lon-a.lon)*k*Math.cos(a.lat*rad),Y=(b.lat-a.lat)*k,s=Math.sin(h*rad),c=Math.cos(h*rad);x=X*c-Y*s;z=X*s+Y*c;const l=Math.hypot(x,z),gap=Math.abs(b.m-a.m);if(l>.4*gap&&l<2.5*gap+3)return {x,z,turn}}
    const gap=b.m-a.m;return {x:Math.sin(turn/2)*gap,z:Math.cos(turn/2)*gap,turn}}
  const net=navigator.connection,thrifty=()=>data==='save'||(data==='auto'&&(!!net?.saveData||net?.type==='cellular'||/2g|3g/.test(net?.effectiveType||''))),HDMOST=data==='fine'?1e9:150*1024;
  /* the sharp tiles cost another 200 to 800 KB for each picture: only where one sees the difference and where the net carries it easily */
  const quick=()=>quality!=='low'&&data!=='plain'&&!thrifty()&&(W>=1100||H>=1500)&&scale>.9&&pace<18&&stats.hdKb<HDMOST&&stats.rate>(data==='fine'?500:1800);
  function sharpen(e,still){const host=street.host(e.o);if(!host||!e.o.pano||!e.ready||e.small||e.hd||e.coming||e.hdBusy||max<2048)return;
    const u=4+delta(delta(track.bearing(e.m,14)-(e.o.heading??0)))/45,off=u-Math.floor(u)-.5,wide=still||Math.abs(off)>.22,first=wide?Math.floor(u-.5):Math.floor(u),cols=wide?2:1,urls=[];e.hdBusy='busy';e.hdBox=[(((first%8)+8)%8)/8,.25,cols/8,.5];
    for(let i=0;i<cols;i++)for(const y of [1,2])urls.push(`https://${host}/api/pictures/${e.o.id}/tiled/${((first+i)%8+8)%8}_${y}.jpg`);stats.hdKb+=urls.length*60;asks({tiles:{id:e.o.id,urls,cols}})}

  /* ---- the chain ---- */
  let rows=[],rowsOf=-1,row=null; /* the series that follow each other without a gap, as one list each */
  function lists(){if(rowsOf===street.version)return;rowsOf=street.version;rows=[];let l=null;for(const r of street.runs){if(l&&r.from-l.to<FAR&&r.from>=l.to){l.items=l.items.concat(r.items);l.to=r.to}else rows.push(l={items:r.items,from:r.from,to:r.to})}
    if(!links.length)return;row=null;const m=links[0].m,q=rows.find(r=>r.from<=m+1&&r.to>=m-1);if(!q){clear();return}row=q;for(let i=0;i<links.length;i++){const k=q.items.findIndex(o=>o.id===links[i].o.id);if(k<0||i&&k<=links[i-1].i){trim(i);break}links[i].i=k}if(!links.length)clear()}
  const trim=i=>{while(links.length>i)free(links.pop())};
  function clear(){trim(0);if(before)free(before);before=null;row=null;pair=null;shown=null;order()} /* what is still on its way is given up */
  const make=(o,i)=>({o,i,m:o.m,tex:null,ready:false,gone:false,hurry:false,gain:null});
  const skip=o=>bad.has(o.id),bad=new Set();
  /* is there a picture from before m, although the chain begins after it? (someone has jumped back) */
  const earlier=m=>{if(!row)return false;for(let k=links[0].i-1;k>=0&&row.items[k].m>m-FAR;k--)if(row.items[k].m<=m)return !skip(row.items[k]);return false};
  /* a picture that does not come or comes too late leaves the chain; its neighbours close the gap. The pair one is driving in is never touched */
  function leave(e){bad.add(e.o.id);const i=links.indexOf(e);if(i<0||pair&&(pair.A===e||pair.B===e))return;stats.skipped++;links.splice(i,1);free(e);if(i>0&&links[i]){if(links[i].m-links[i-1].m>FAR+6)trim(i);else shapeOf(links[i-1],links[i])}order()}
  let blending=false,leapt=-1e9,pace=0,lastM=-1,lastT=0,begun=0,most=ahead||held(phone),wide=9;
  function extend(m){
    if(performance.now()-leapt<160)return; /* a finger that is still pulling along the line: ask for nothing until it rests */
    lists();let changed=false;
    const near=Math.max(60,pace*8);if(links.length&&(m<links[0].m-near-30||m>links.at(-1).m+30||m<Math.min(links[0].m,begun)-2&&links[0].i>0&&earlier(m))){clear();leads.reset();changed=true}
    if(!row){row=rows.find(r=>m<=r.to&&m>=r.from-near);if(!row)return}
    if(!links.length){const I=row.items;let k=0;while(k<I.length-1&&I[k+1].m<=m)k++;/* one is driving already and has no picture yet: begin where one will be when the first ones have come */const lag=leads.on||pace<1?0:pace*clamp(.8+3*(I[k].pano?260:130)/(stats.rate||500),1,4.5);while(k<I.length-1&&(I[k].m<m+lag&&lag>0||skip(I[k])))k++;if(I[k].m<m-FAR)return;const e=make(I[k],k);e.hurry=true;links.push(e);begun=m;request(e);changed=true}
    while(links.length>1&&links[1].m<=m){if(before)free(before);before=links.shift();begun=links[0].m;changed=true}
    /* how far apart: decided at the far end only, so nothing changes where one is */
    const goal=spacing({speed:pace,rate:stats.rate||500,size:links[0].o.pano?260:130,work:work,thrifty:thrifty()});wide+=clamp(goal-wide,-.5,2);
    const far=m+reach(pace);while(links.length<most&&links.at(-1).m<far){const l=links.at(-1),k=follow(row.items,l.i,wide,skip);if(k<0)break;const e=make(row.items[k],k);e.hurry=!leads.on&&links.length<3;links.push(e);request(e);changed=true}
    if(thin(m))changed=true;if(changed)order()}
  /* driving has become much faster than when the chain was chosen: every other picture far ahead goes */
  let thinned=0;
  function thin(m){if(links.length<most||links.at(-1).m-m>pace*2.6||performance.now()-thinned<400)return false;thinned=performance.now();let any=false;for(let i=3;i<links.length-1;i++){const a=links[i-1],b=links[i+1];if(b.m-a.m<=Math.min(FAR,Math.max(wide*1.25,18))){free(links[i]);links.splice(i,1);shapeOf(a,b);any=true}}return any}
  /* metres of ready pictures ahead, how many, and whether the series simply ends there */
  const fill={metres:0,links:0,end:false};
  function measure(m){let k=0;const A=links[0];if(A?.tex){k=1;while(k<links.length&&settled(links[k-1],links[k]))k++}fill.links=k;fill.metres=k?Math.max(0,links[k-1].m-m):0;const l=links.at(-1);fill.end=!!l&&k===links.length&&!!row&&l.i>=row.items.length-1;stats.ready=fill.metres;return fill}
  const leads=leader();
  let stepped=0;
  function step(m,speed){
    const now=performance.now();if(dead||lost)return;if(!(W>2)&&(canvas.clientWidth||canvas.parentElement?.clientWidth))api.resize(); /* a new size takes 50 ms: before anything moves, never when the photographs appear */if(now-stepped<3&&m===lastM)return;const dt=lastT?Math.min(.25,(now-lastT)/1000):0;stepped=lastT=now;
    if(speed!=null)pace=speed;else if(dt>0){const d=m-lastM;if(lastM>=0&&d>=0&&d<8+dt*90)pace+=(d/dt-pace)*Math.min(1,dt*3)}lastM=m;
    extend(m);upload(strips({ready:fill.metres,pace,lead:leads.on,blending}));blending=false;measure(m);
    const fine=quick(),still=pace<.3;for(let i=0;i<links.length&&i<4;i++){const e=links[i];if(!e.ready)break;if(still?i<1&&!thrifty()&&quality!=='low'&&data!=='plain':fine&&i>0)sharpen(e,still)}
    const last=fill.end&&row.to>=track.length-40,off=!programs()||!links.length||m<links[0].m-(links[0].i||!links[0].o.pano?3:14);leads.step(dt,{ready:off?0:!links[0].i&&m<links[0].m?Math.max(fill.metres,fill.links>=3?30:0):fill.end&&!last?fill.metres-pace*.5:fill.metres,links:fill.links,speed:pace,end:last&&!off,eager:!off&&now-leapt>1100&&now-leapt<4000})}

  /* ---- the frame ---- */
  const mat=(o,yaw,pitch,roll)=>{const c=Math.cos(yaw),s=Math.sin(yaw),q=Math.cos(pitch),p=Math.sin(pitch),r=Math.cos(roll),t=Math.sin(roll);
    /* columns: where right, up and ahead of the picture point to. Clockwise roll: the head leans to the right */
    const X0=c,X2=-s,Y0=-s*p,Y1=q,Y2=-c*p;o[0]=X0*r-Y0*t;o[1]=-Y1*t;o[2]=X2*r-Y2*t;o[3]=X0*t+Y0*r;o[4]=Y1*r;o[5]=X2*t+Y2*r;o[6]=s*q;o[7]=p;o[8]=c*q;return o};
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
  const edge=new Map(),meanOf=o=>{const e=byId(o.id);if(e?.mean){edge.set(o.id,e.mean);if(edge.size>40)edge.delete(edge.keys().next().value);return e.mean}return edge.get(o.id)||null};
  function light(e,dt){let g=ONE;const r=street.run(e.m);if(r){const n=street.after(r),p=street.before(r);
      if(n&&r.to-e.m<60||p&&e.m-r.from<60)for(const [x,y,d] of [[r.items.at(-1),n?.items[0],r.to-e.m],[r.items[0],p?.items.at(-1),e.m-r.from]]){if(!y||d>60)continue;const a=meanOf(x),b=meanOf(y);if(!a||!b)continue;const k=.5*(1-d/60);g=g.map((v,i)=>v*Math.pow(clamp(b[i]/a[i],.45,2.2),k))}}
    if(!e.gain)e.gain=[g[0],g[1],g[2]];else for(let i=0;i<3;i++)e.gain[i]+=(g[i]-e.gain[i])*Math.min(1,dt*3)}

  /* what stays the same while one drives from A to B is made ready once */
  let pair=null;
  function begin(A,B,m){const s=shapes.get(A.o.id+'|'+B.o.id),deep=!!s?.W,w=s?.way||way(A.o,B.o),mA=mount(A.o),mB=mount(B.o),gap=B.m-A.m,p={A,B,s:deep?s:null,deep,gap,h:deep?s.shape.h:mA.h,yaw0:deep?s.shape.yaw0:mA.yaw0,Y:F9(),R:F9(),T:F3(),psi:deep?s.psi:w.turn,tilt:deep?s.turn[1]:0,lean:deep?s.turn[2]:0,L:0,m0:0,m1:0,hand:null,far:!deep,cut:!deep&&hairpin(A,B)};
    turnTo(p.Y,p.yaw0,0,0);if(deep){p.R.set(s.R);p.T.set(s.T)}else{const c=Math.cos(p.yaw0),q=Math.sin(p.yaw0);turnTo(p.R,w.turn+mB.yaw0-mA.yaw0,0,0);p.T[0]=c*w.x-q*w.z;p.T[2]=q*w.x+c*w.z}
    p.L=Math.hypot(p.T[0],p.T[1],p.T[2])||1;if(s&&s.busy)stats.late++;
    /* the head turns without a jerk from one picture to the next: the pace of turning at each picture is the mean of what comes before and after */
    const rate=(x,y)=>{if(!x||!y||calmly(x,y))return null;const q=shapes.get(x.o.id+'|'+y.o.id);return q?.W?q.psi/q.L:way(x.o,y.o).turn/Math.max(4,y.m-x.m)},own=p.psi/p.L,r0=rate(before,A),r1=rate(B,links[2]);
    p.m0=clamp((r0==null?own:(r0+own)/2)*p.L,-1,1);p.m1=clamp((r1==null?own:(r1+own)/2)*p.L,-1,1);
    const [a,b]=handover(gap,Math.min(gap*.5,deep?s.back:gap*.12),A.o.pano&&B.o.pano,deep?dwell(gap,pace,s.trust??0):0),t=(m-A.m)/gap;p.a=Math.max(a,Math.min(.6,t+.02));p.b=Math.max(b,Math.min(.99,p.a+(b-a)*.8));return p}
  /* a picture alone, while the next one is on its way: it is driven into as far as it carries */
  const alone=A=>{const p={A,B:A,s:null,deep:false,gap:1,h:mount(A.o).h,yaw0:mount(A.o).yaw0,Y:F9(),R:F9(),T:F3(),psi:0,tilt:0,lean:0,L:1,m0:0,m1:0,a:2,b:3,far:true,one:true};turnTo(p.Y,p.yaw0,0,0);turnTo(p.R,0,0,0);return p};
  const E9=F9(),MA=F9(),MB=F9(),MC=F9(),PA=F3(),PB=F3(),PC=F3(),RU=F3(),C9=F9(),G9=F9(),GA=F3(),GB=F3();
  const rough=v=>{/* metres for each frame against the size of the grain: 6, 32 and 140 cm */const d=v*tact;return [1-smooth(d,.018,.05),1-smooth(d,.09,.26),1-smooth(d,.4,1.1)]};
  /* the size of the picture inside follows from how long a frame takes: motion comes before sharpness */
  let scale=1,slow=0,fast=0,tact=1/60,lifts=0,told=null;const sweep=sweeper({phone,allowed:quality!=='low'&&!matchMedia('(prefers-reduced-motion: reduce)').matches,known:(()=>{try{return localStorage.getItem('rm.sweep')}catch{return null}})()}); /* the blur of motion has to be earned, see chain.mjs; what a phone found out about itself is kept for the next ride */
  function adapt(dt){if(!(dt>0)||dt>.4||document.hidden)return;tact+=(Math.min(dt,.05)-tact)*.05;if(dt>1/36)slow++;else slow=Math.max(0,slow-.4);if(dt<1/52)fast++;else fast=Math.max(0,fast-8);
    if(scale>=1){const was=sweep.on;sweep.frame(dt,pace>4&&fade>=1);if(was&&!sweep.on){slow=0;fast=0}if(sweep.verdict!==told){told=sweep.verdict;try{localStorage.setItem('rm.sweep',told)}catch{}}}
    if(slow>26&&scale>.55){scale=Math.max(.5,scale*.84);slow=0;fast=0;api.resize()}else if(fast>900&&scale<1&&lifts<3){scale=Math.min(1,scale*1.1);lifts++;fast=0;api.resize()}}
  const api={canvas,stats,raised,mounts,links,get scale(){return scale},get lost(){return lost},get credit(){return shown?.credit||null},get frame(){return shown?.o||null},flat(m){const r=street.run(m);return !!r&&!r.pano},
    behind(){const e=shown;return e?.back?(e.mirror??={image:e.back,kind:'round',turn:delta(track.bearing(e.m,14)-(e.o.heading??0)),horizon:.5,id:e.o.id}):null},
    /* a small copy of the view ahead, for the light in the vehicle */
    get view(){return shown?.view||null},
    resize(){const box=canvas.clientWidth?canvas:canvas.parentElement||canvas,d=Math.min(devicePixelRatio||1,phone?1.7:2),w=Math.max(2,Math.round(box.clientWidth*d)),h=Math.max(2,Math.round(box.clientHeight*d)),k=Math.min(1,Math.sqrt((phone?1.5e6:2.6e6)/(w*h)))*scale;W=Math.round(w*k);H=Math.round(h*k);if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;gl.viewport(0,0,W,H)},
    /* someone has leapt to m: everything begins anew there, from standing */
    leap(m){pace=0;leapt=performance.now();leads.reset();if(links.length&&!(m>=links[0].m&&m<=links.at(-1).m))clear();lastM=-1},
    step,prefetch(m,speed){if(!links.length)step(m,speed)},
    /* may the photographs lead at m? */
    lead(m){step(m);return leads.on&&!lost},
    /* the most metres of road for each second that the pictures carry, when one would like to drive `want` */
    hold(want){return !leads.on||fill.end?Infinity:limit(fill.metres,want)},
    get fill(){return fill},
    /* the pictures ahead are few: whoever else uses the line should step back */
    get thirsty(){return links.length>0&&!fill.end&&(!leads.on||fill.metres<Math.max(20,pace*2.6))},
    /* 0..1: how much of what is needed at m is there */
    ready(m){extend(m);const A=links[0],B=links[1];if(!A)return 0;if(!B)return A.ready?1:0;return A.ready&&B.ready&&settled(A,B)?1:((A.tex?1:0)+(B.tex?1:0))/2.5},
    render(m,{dt=.016,speed,...cam}={}){
      if(dead||lost||!programs())return 0;if(!(W>2))api.resize();step(m,speed);adapt(dt);
      let A=links[0],B=links[1];if(A&&!A.tex)A=null;if(B&&!B.tex)B=null;
      if(!pair||pair.A.gone||pair.B.gone||(A&&pair.A!==A)||pair.one&&A&&B&&m>=A.m){ /* a new pair begins, or the picture that was missing has come */
        if(A&&B&&m>=A.m){const t=(m-A.m)/(B.m-A.m);if(!pair?.one||pair.A!==A||t<.6)pair=begin(A,B,m);else if(links.length>2&&links[2].tex)leave(B)}
        else if(A)pair=pair&&!pair.A.gone&&pair.A===A?pair:alone(A);
        else if(before?.tex)pair=pair&&pair.one&&pair.A===before?pair:alone(before);
        else if(B)pair=alone(B);else pair=null}
      const has=!!pair;fade=cam.cut&&has?1:clamp(fade+(has?dt*4:-dt*4),0,1);if(!has)return 0;
      const p=pair;A=p.A;B=p.B;const s=p.s,deep=p.deep,one=!!p.one;let t=one?0:clamp((m-A.m)/p.gap,-.3,1.35);const mix=one?0:smooth(t,p.a,p.b);blending=mix>.02&&mix<.98;
      const top=mix>.5?B:A;if(top!==shown){shown=top;if(!top.credit)street.credit(top.o).then(c=>{top.credit=c;if(shown===top)onFrame?.(top.o,c)});else onFrame?.(top.o,top.credit)}
      for(const e of one?[A]:[A,B])if(e.hd){e.hdIn=Math.min(1,(e.hdIn||0)+dt*4);if(e.small&&e.hdIn>=1){release(e.tex);e.tex=e.hd;e.hd=null;e.small=false}}
      for(const k of mounts.values())if(k.to){const e=1-Math.exp(-dt*.7);k.h+=(k.to.h-k.h)*e;k.yaw0+=(k.to.yaw0-k.yaw0)*e}
      const f=frame(A,cam,W/H);if(A.o.seq!==B.o.seq){const g=frame(B,cam,W/H);for(const k in f)f[k]+=(g[k]-f[k])*mix}light(A,dt);if(!one)light(B,dt);
      if(!A.o.pano){f.pitch+=p.h-mount(A.o).h;f.yaw+=p.yaw0-mount(A.o).yaw0}mat(C9,f.yaw,f.pitch,f.roll);
      /* where the eye is on the way from A to B, and how it is turned: at A exactly as A was taken, at B exactly as B */
      const L=p.L,T=p.T;let ex,ey,ez,e;
      if(one){const z=clamp(m-A.m,-20,34);e=clamp(delta(track.bearing(m,7)-track.bearing(A.m,7))*rad,-.6,.6);ex=z*Math.sin(p.yaw0*-1+e*.5);ey=0;ez=z*Math.cos(p.yaw0*-1+e*.5)}
      else{const t2=t*t,t3=t2*t;e=(t3-2*t2+t)*p.m0+(3*t2-2*t3)*p.psi+(t3-t2)*p.m1;const bulge=-L*p.psi*.5*t*(1-t);ex=T[0]*t+bulge*T[2]/L;ey=T[1]*t;ez=T[2]*t-bulge*T[0]/L}
      turnTo(E9,e,p.tilt*t,p.lean*t);mulT(MA,E9,p.Y);mul(MB,p.R,MA);
      if(p.cut){const k=.17,on=L*.85;turnTo(E9,k*Math.tanh(e/k),0,0);mulT(MA,E9,p.Y);turnTo(E9,k*Math.tanh((e-p.psi)/k),0,0);mulT(MB,E9,p.Y);const c=Math.cos(p.yaw0),q=Math.sin(-p.yaw0);back3(PA,MA,-q*on*t,0,-c*on*t);back3(PB,MB,q*on*(1-t),0,c*on*(1-t))}
      else{back3(PA,MA,-ex,-ey,-ez);back3(PB,MA,T[0]-ex,T[1]-ey,T[2]-ez)}
      /* which way the eye travels, as the picture sees it, and how far while the shutter is open */
      {const far=sweep.on&&!cam.calm&&scale>=1?shutter(pace):0;if(far>0){if(one){const a=e*.5-p.yaw0;back3(RU,MA,Math.sin(a),0,Math.cos(a))}else{RU[0]=PB[0]-PA[0];RU[1]=PB[1]-PA[1];RU[2]=PB[2]-PA[2]}const l=Math.hypot(RU[0],RU[1],RU[2]);if(l>1e-4){RU[0]*=far/l;RU[1]*=far/l;RU[2]*=far/l}else RU[0]=RU[1]=RU[2]=0}else RU[0]=RU[1]=RU[2]=0}
      PA[1]+=drop;PB[1]+=drop;
      api.last=p;api.at={t,mix,ex,ez,e};
      /* each camera sets its own brightness. On the way from A to B both are shown with the brightness that lies between them, so nothing flickers when they change places */
      for(let i=0;i<3;i++){const x=A.gain[i],y=(B.gain||A.gain)[i],r=one||!A.mean||!B.mean?1:clamp(B.mean[i]/A.mean[i],.7,1.43),k=clamp(t,0,1);GA[i]=x*Math.pow(r,k*.85);GB[i]=y*Math.pow(r,(k-1)*.85)}
      /* where the picture before stood, seen from here: it shows the road that the car of A hides */
      let C3=null;if(!one&&A.o.pano&&before?.ready&&before.o.pano&&before.o.seq===A.o.seq&&A.m-before.m<30){const q=shapes.get(before.o.id+'|'+A.o.id);if(q?.W){C3=before;mulT(MC,q.R,MA);const x=q.T[0],y=q.T[1],z=q.T[2],R=q.R;back3(PC,MA,-(R[0]*x+R[1]*y+R[2]*z)-ex,-(R[3]*x+R[4]*y+R[5]*z)-ey,-(R[6]*x+R[7]*y+R[8]*z)-ez);PC[1]+=drop}}
      const high=(A.o.pano?2.3:1.45)-drop,grit=rough(pace),bend=Math.max(smooth(Math.abs(p.psi),.26,.42),deep?0:1),dist=one?10:p.gap;
      for(const g of deep?[flatP,deepP]:[flatP]){const u=g.u;gl.useProgram(g.p);
        gl.uniform1f(u.third,C3?1:0);if(C3){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,C3.tex.t);gl.uniform4f(u.fc,0,street.hood(C3.o),(C3.o.spin||0)/360,street.hood(C3.o,true));gl.uniformMatrix3fv(u.mc,false,flip(G9,MC));gl.uniform3fv(u.pc,PC);gl.uniform3fv(u.gc,C3.gain||A.gain||ONE)}
        gl.uniform2f(u.fov,f.fx,f.fy);gl.uniformMatrix3fv(u.cam,false,C9);gl.uniform1f(u.mixv,mix);gl.uniform1f(u.apart,Math.max(bend,smooth(dist,12,17)));gl.uniform1f(u.fade,1);gl.uniform3f(u.rough,grit[0],grit[1],grit[2]);gl.uniform3fv(u.rush,RU);gl.uniform1f(u.looks,sweep.looks);gl.uniform1f(u.early,Math.min(1,Math.max(0,t)*5));
        gl.uniform2f(u.fine2,A.hd?A.hdIn:0,B.hd?B.hdIn:0);gl.uniform2f(u.rim2,.93,B===A?.93:.35+.58*smooth(t,.45,1)); /* a windscreen picture seen from behind its own camera covers only the middle: it comes in without an edge */
        for(const [n,q,base,M,P,G] of [['a',A,0,MA,PA,GA],['b',B,1,MB,PB,GB]]){const o=q.o,l=lens(q);gl.activeTexture(gl.TEXTURE0+base);gl.bindTexture(gl.TEXTURE_2D,q.tex?.t||blank);gl.activeTexture(gl.TEXTURE2+base);gl.bindTexture(gl.TEXTURE_2D,q.hd?.t||blank);
          gl.uniform4f(u['f'+n],o.pano?0:1,o.pano?street.hood(o):l.tw,o.pano?(o.spin||0)/360:l.th,o.pano?street.hood(o,true):n==='a'||q.o.seq===A.o.seq?p.h:l.h);gl.uniform3fv(u['g'+n],G);gl.uniform4fv(u['w'+n],q.hdBox||NOX);gl.uniformMatrix3fv(u['m'+n],false,flip(G9,M));gl.uniform3fv(u['p'+n],P)}
        if(g===flatP){gl.uniform1f(u.high,high);if(deep)gl.uniform2f(u.wide,13,90);else gl.uniform2f(u.wide,17,240);gl.disable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,tri);for(const a of [aD,aW])if(a!==aP)gl.disableVertexAttribArray(a);gl.enableVertexAttribArray(aP);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3)}
        else{const l=lens(A),kind=A.o.pano?'o':p.h.toFixed(4)+l.th.toFixed(3);gl.bindBuffer(gl.ARRAY_BUFFER,dirs);if(laidDirs!==kind){laidDirs=kind;gl.bufferData(gl.ARRAY_BUFFER,directions({...l,h:p.h}),gl.DYNAMIC_DRAW)}
          gl.disableVertexAttribArray(aP);gl.enableVertexAttribArray(aD);gl.vertexAttribPointer(aD,3,gl.FLOAT,false,0,0);
          gl.bindBuffer(gl.ARRAY_BUFFER,invs);if(laid!==s){laid=s;for(let i=0,k=0;i<GW*GH;i++){sheet[k++]=s.W[i];sheet[k++]=s.sky[i]}gl.bufferData(gl.ARRAY_BUFFER,sheet,gl.DYNAMIC_DRAW)}gl.enableVertexAttribArray(aW);gl.vertexAttribPointer(aW,2,gl.FLOAT,false,0,0);
          gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.DEPTH_BUFFER_BIT);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,tris);gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0)}}
      return smooth(fade,0,1)},
    reset(){fade=0;pair=null;shown=null},
    /* is there still something to do while nothing moves? */
    busy(){if(built<3&&!lost)return true;for(let i=0;i<links.length;i++){const e=links[i];if(e.coming||i<4&&!e.ready&&!e.bad||e.hd&&e.hdIn<1&&i<2)return true}return fill.links>0&&(!leads.on&&fill.links>=3||fade>0&&fade<1)},
    dispose(){dead=true;depth?.terminate();fetcher?.terminate();if(!fetcher)asks({ranks:[]});clear();shapes.clear();gl.getExtension('WEBGL_lose_context')?.loseContext()}
  };
  return api
}
