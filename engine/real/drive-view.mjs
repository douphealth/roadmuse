/* Street photography without synthetic depth: original capture viewpoints, correct panorama projection,
   uniform cropping of flat photos, and short cross-dissolves. Uploads stay strip-based and off-thread.
   This is a photo journey, not reconstructed video: different captures can contain different traffic. */
import {delta,rad,clamp} from '../geo.mjs';
import {spacing,follow,limit,leader,smooth,FAR,reach,held,strips} from './chain.mjs';
import {crop,photoMix,photoZoom,field} from './projection.mjs';
import {createPictures} from './pictures.mjs';
const VS='attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
const FS=`precision highp float;varying vec2 v;
uniform sampler2D ta,tb,ha,hb;uniform vec4 fa,fb,wa,wb;
uniform vec2 fov,fine2,angles,ca,cb,zoom,levelA,levelB;uniform vec3 look,ga,gb;uniform float mixv;
const float PI=3.14159265359;
vec3 photo(sampler2D t,sampler2D h,vec4 f,vec4 w,float detail,vec2 cover,float angle,float z,vec2 level){
  vec2 uv;
  if(f.x<.5){
    vec3 d=normalize(vec3(v*fov,1.));
    float a=angle+look.x,c=cos(a),s=sin(a),p=look.y,cp=cos(p),sp=sin(p);
    d=vec3(d.x,d.y*cp+d.z*sp,d.z*cp-d.y*sp);
    d=vec3(c*d.x+s*d.z,d.y,-s*d.x+c*d.z);
    cp=cos(level.x);sp=sin(level.x);d=vec3(d.x,d.y*cp+d.z*sp,d.z*cp-d.y*sp);
    c=cos(level.y);s=sin(level.y);d=vec3(c*d.x+s*d.y,c*d.y-s*d.x,d.z);
    uv=vec2(fract(.5+atan(d.x,d.z)/(2.*PI)),.5-atan(d.y,length(d.xz))/PI);
  }else uv=vec2(.5)+v*vec2(.5,-.5)*cover/z;
  vec3 colour=texture2D(t,uv).rgb;
  if(detail>0.){vec2 q=vec2(fract(uv.x-w.x),uv.y-w.y)/w.zw;
    float rim=.02;float edge=smoothstep(0.,rim,q.x)*(1.-smoothstep(1.-rim,1.,q.x))*smoothstep(0.,rim,q.y)*(1.-smoothstep(1.-rim,1.,q.y));
    colour=mix(colour,texture2D(h,clamp(q,0.,1.)).rgb,edge*detail);}
  return colour;
}
void main(){vec3 a=photo(ta,ha,fa,wa,fine2.x,ca,angles.x,zoom.x,levelA)*ga;
 vec3 b=photo(tb,hb,fb,wb,fine2.y,cb,angles.y,zoom.y,levelB)*gb;
 gl_FragColor=vec4(mix(a,b,mixv),1.);}`;
const NOX=[0,0,1,1];
const NAMES=['ta','tb','ha','hb','fa','fb','wa','wb','fov','fine2','angles','ca','cb','zoom','look','ga','gb','mixv','levelA','levelB'];
export function createDriveView(canvas,track,street,{onFrame,quality='auto',ahead,drop=0,data='auto'}={}){
  const wish={alpha:false,antialias:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:false},gl2=canvas.getContext('webgl2',wish),gl=gl2||canvas.getContext('webgl',wish);if(!gl)return null;
  /* the shaders are written for the old WebGL; the new one (whose textures get their room at once, without a halt) wants a few words changed */
  const words=(k,s)=>!gl2?s:'#version 300 es\n'+s.replace(/^#extension.*\n/,'').replace(/\battribute\b/g,'in').replace(/\bvarying\b/g,k===gl.VERTEX_SHADER?'out':'in').replace(/\btexture2D\b/g,'texture').replace(/^precision highp float;/,k===gl.VERTEX_SHADER?'precision highp float;':'precision highp float;out vec4 shownColour;').replace(/\bgl_FragColor\b/g,'shownColour');
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE),phone=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<800;
  gl.getExtension('OES_standard_derivatives');const beside=gl.getExtension('KHR_parallel_shader_compile');
  const build=(vs,fs)=>{const p=gl.createProgram(),hs=[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].map(([k,s])=>{const h=gl.createShader(k);gl.shaderSource(h,words(k,s));gl.compileShader(h);gl.attachShader(p,h);return h});gl.linkProgram(p);return {p,hs,u:null}};
  const flatP=build(VS,FS);let aP=-1,built=0;
  function programs(){if(built)return true;try{const g=flatP;
    if(beside&&!gl.getProgramParameter(g.p,beside.COMPLETION_STATUS_KHR))return false;
    if(!gl.getProgramParameter(g.p,gl.LINK_STATUS))throw Error(g.hs.map(h=>gl.getShaderInfoLog(h)).join(' ')+gl.getProgramInfoLog(g.p));
    gl.useProgram(g.p);g.u=Object.fromEntries(NAMES.map(n=>[n,gl.getUniformLocation(g.p,n)]));
    ['ta','tb','ha','hb'].forEach((n,i)=>gl.uniform1i(g.u[n],i));aP=gl.getAttribLocation(g.p,'p');built=1;
  }catch(e){console.warn('street photographs',e);lost=true}return !!built}
  const tri=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,tri);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const edges=()=>{for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v)};
  const blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([20,30,30]));edges();
  const mounts=new Map();let dead=false,lost=false,W=0,H=0,shown=null,fade=0;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
  const stats={loaded:0,failed:0,kb:0,hdKb:0,hd:0,shapes:0,solveMs:0,late:0,bad:0,skipped:0,rate:0,quality:[],trust:[],back:[],ready:0};

  /* ---- fetch and decode off-thread; no depth worker or pixel readback ---- */
  let fetcher=null,asks=null;
  const links=[];let before=null;
  const here=()=>{const hear=createPictures(m=>got(m),(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}));fetcher=null;asks=hear;hear({most:phone?5:8});for(const e of links)if(!e.ready)request(e);order()};
  if(typeof OffscreenCanvas!=='undefined')try{fetcher=new Worker(new URL('./pictures.mjs',import.meta.url),{type:'module'});fetcher.onmessage=e=>got(e.data);fetcher.onerror=()=>{if(fetcher){fetcher.terminate();if(!dead)here()}};asks=m=>fetcher.postMessage(m);asks({most:phone?5:8})}catch{fetcher=null}
  if(!fetcher)here();
  const settled=(A,B)=>!!A.tex&&!!B.tex&&A.oriented&&B.oriented;
  const raised={pitch:0,near:1};
  /* ---- pictures ---- */
  const pool=[];
  const texture=(w,h)=>{const k=pool.findIndex(p=>p.w===w&&p.h===h);if(k>=0)return pool.splice(k,1)[0];const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);edges();if(gl2)gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);return {t,w,h}};
  const release=t=>{if(!t)return;if(pool.length>3)gl.deleteTexture(pool.shift().t);pool.push(t)};
  const free=e=>{e.gone=true;release(e.tex);release(e.hd);release(e.coming?.to);e.coming?.strips.forEach(s=>s.close());e.tex=e.hd=e.coming=null;e.back?.close();e.back=null;e.view?.close();e.view=null};
  const byId=id=>{for(const e of links)if(e.o.id===id)return e;return before?.o.id===id?before:null};
  function request(e){const o=e.o,small=!e.tex&&o.by==='Panoramax'&&e.hurry?street.picture(o).replace(/sd\.jpg$/,'thumb.jpg'):null;
    if(!e.poseAsked){e.poseAsked=true;street.orientation(o).then(p=>{e.pose=p;e.oriented=true})}
    asks({ask:{id:o.id,url:street.picture(o),small,crop:o.pano?0:street.crop(o),pano:o.pano,spin:o.spin||0,rank:links.indexOf(e),mirror:false,analyse:false,deep:false}})}
  const order=()=>asks({ranks:links.map((e,i)=>[e.o.id,i])});
  function got(m){if(dead)return;if(m.kb!=null){stats.kb+=m.kb;return}if(m.flow){stats.rate=m.flow;return}const e=byId(m.id);
    if(m.bad){if(e&&!e.gone){e.bad=true;stats.failed++;stats.lastFailure=m.bad;leave(e)}return}
    if(m.noTiles){if(e)e.hdBusy='tried';return}
    if(m.tiles){if(!e||e.small||e.hd||m.side*2>max){m.tiles.forEach(t=>t.close());if(e)e.hdBusy='tried';return}e.coming={part:'tiles',strips:m.tiles,at:0,w:m.side*m.cols,h:m.side*2,side:m.side};return}
    if(!e||e.gone||e.ready){m.strips.forEach(s=>s.close());m.back?.close();m.view?.close();return}
    if(e.coming){e.coming.strips.forEach(s=>s.close());release(e.coming.to);e.coming=null}
    e.ratio=m.ratio;if(m.mean)e.mean=m.mean;if(m.back)e.back=m.back;if(m.view)e.view=m.view;e.coming={part:m.part,strips:m.strips,at:0,w:m.w,h:m.h,high:m.high};
}
  /* one strip of one picture for each frame, the picture needed next first */
  function upload(n){for(;n>0;n--){let e=null;for(const x of links)if(x.coming){e=x;break}if(!e)return;const c=e.coming;if(!c.to){c.to=texture(c.w,c.h);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)}const s=c.strips[c.at];
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.to.t);gl.texSubImage2D(gl.TEXTURE_2D,0,c.side?(c.at>>1)*c.side:0,c.side?(c.at&1)*c.side:c.at*c.high,gl.RGBA,gl.UNSIGNED_BYTE,s);s.close();
      if(++c.at<c.strips.length)continue;e.coming=null;
      if(c.part==='tiles'){e.hd=c.to;e.hdIn=0;e.hdBusy=false;stats.hd++}
      else if(c.part==='small'){e.tex=c.to;e.small=true}
      else{e.ready=true;stats.loaded++;if(e.small&&pair&&(pair.A===e||pair.B===e)){e.hd=c.to;e.hdBox=NOX;e.hdIn=0}else{release(e.tex);e.tex=c.to;e.small=false}}}}
  const net=navigator.connection,thrifty=()=>data==='save'||(data==='auto'&&(!!net?.saveData||net?.type==='cellular'||/2g|3g/.test(net?.effectiveType||''))),HDMOST=data==='fine'?1e9:150*1024;
  /* the sharp tiles cost another 200 to 800 KB for each picture: only where one sees the difference and where the net carries it easily */
  const quick=()=>quality!=='low'&&data!=='plain'&&!thrifty()&&(W>=360||H>=600)&&scale>.75&&pace<18&&stats.hdKb<HDMOST&&(!stats.rate||stats.rate>500);
  function sharpen(e,still){const host=street.host(e.o);if(!host||!e.o.pano||!e.ready||e.small||e.hd||e.coming||e.hdBusy||max<2048)return;
    const u=4+delta(delta(track.bearing(e.m,14)-(e.o.heading??0)))/45,off=u-Math.floor(u)-.5,wide=still||Math.abs(off)>.22,first=wide?Math.floor(u-.5):Math.floor(u),cols=wide?2:1,urls=[];e.hdBusy='busy';e.hdBox=[(((first%8)+8)%8)/8,.25,cols/8,.5];
    for(let i=0;i<cols;i++)for(const y of [1,2])urls.push(`https://${host}/api/pictures/${e.o.id}/tiled/${((first+i)%8+8)%8}_${y}.jpg`);stats.hdKb+=urls.length*60;asks({tiles:{id:e.o.id,urls,cols}})}

  /* ---- the chain ---- */
  let rows=[],rowsOf=-1,row=null; /* the series that follow each other without a gap, as one list each */
  function lists(){if(rowsOf===street.version)return;rowsOf=street.version;rows=[];let l=null;for(const r of street.runs){if(l&&r.from-l.to<FAR&&r.from>=l.to){l.items=l.items.concat(r.items);l.to=r.to}else rows.push(l={items:r.items,from:r.from,to:r.to})}
    if(!links.length)return;row=null;const m=links[0].m,q=rows.find(r=>r.from<=m+1&&r.to>=m-1);if(!q){clear();return}row=q;for(let i=0;i<links.length;i++){const k=q.items.findIndex(o=>o.id===links[i].o.id);if(k<0||i&&k<=links[i-1].i){trim(i);break}links[i].i=k}if(!links.length)clear()}
  const trim=i=>{while(links.length>i)free(links.pop())};
  function clear(){trim(0);if(before)free(before);before=null;row=null;pair=null;shown=null;order()} /* what is still on its way is given up */
  const make=(o,i)=>({o,i,m:o.m,tex:null,ready:false,gone:false,hurry:false,gain:null,pose:[0,0],oriented:false});
  const skip=o=>bad.has(o.id),bad=new Set();
  /* is there a picture from before m, although the chain begins after it? (someone has jumped back) */
  const earlier=m=>{if(!row)return false;for(let k=links[0].i-1;k>=0&&row.items[k].m>m-FAR;k--)if(row.items[k].m<=m)return !skip(row.items[k]);return false};
  /* a picture that does not come or comes too late leaves the chain; its neighbours close the gap. The pair one is driving in is never touched */
  function leave(e){bad.add(e.o.id);const i=links.indexOf(e);if(i<0||pair&&(pair.A===e||pair.B===e))return;stats.skipped++;links.splice(i,1);free(e);if(i>0&&links[i]){if(links[i].m-links[i-1].m>FAR+6)trim(i);}order()}
  let blending=false,leapt=-1e9,pace=0,lastM=-1,lastT=0,begun=0,most=ahead||held(phone),wide=9;
  function extend(m){
    if(performance.now()-leapt<160)return; /* a finger that is still pulling along the line: ask for nothing until it rests */
    lists();let changed=false;
    const near=Math.max(60,pace*8);if(links.length&&(m<links[0].m-near-30||m>links.at(-1).m+30||m<Math.min(links[0].m,begun)-2&&links[0].i>0&&earlier(m))){clear();leads.reset();changed=true}
    if(!row){row=rows.find(r=>m<=r.to&&m>=r.from-near);if(!row)return}
    if(!links.length){const I=row.items;let k=0;while(k<I.length-1&&I[k+1].m<=m)k++;/* one is driving already and has no picture yet: begin where one will be when the first ones have come */const lag=leads.on||pace<1?0:pace*clamp(.8+3*(I[k].pano?260:130)/(stats.rate||500),1,4.5);while(k<I.length-1&&(I[k].m<m+lag&&lag>0||skip(I[k])))k++;if(I[k].m<m-FAR)return;const e=make(I[k],k);e.hurry=true;links.push(e);begun=m;request(e);changed=true}
    while(links.length>1&&links[1].m<=m){if(before)free(before);before=links.shift();begun=links[0].m;changed=true}
    /* how far apart: decided at the far end only, so nothing changes where one is */
    const goal=spacing({speed:pace,rate:stats.rate||500,size:links[0].o.pano?260:130,work:.01,thrifty:thrifty()});wide+=clamp(goal-wide,-.5,2);
    const far=m+reach(pace);while(links.length<most&&links.at(-1).m<far){const l=links.at(-1),k=follow(row.items,l.i,wide,skip);if(k<0)break;const e=make(row.items[k],k);e.hurry=!leads.on&&links.length<3;links.push(e);request(e);changed=true}
    if(thin(m))changed=true;if(changed)order()}
  /* driving has become much faster than when the chain was chosen: every other picture far ahead goes */
  let thinned=0;
  function thin(m){if(links.length<most||links.at(-1).m-m>pace*2.6||performance.now()-thinned<400)return false;thinned=performance.now();let any=false;for(let i=3;i<links.length-1;i++){const a=links[i-1],b=links[i+1];if(b.m-a.m<=Math.min(FAR,Math.max(wide*1.25,18))){free(links[i]);links.splice(i,1);any=true}}return any}
  /* metres of ready pictures ahead, how many, and whether the series simply ends there */
  const fill={metres:0,links:0,end:false};
  function measure(m){let k=0;const A=links[0];if(A?.tex&&A.oriented){k=1;while(k<links.length&&settled(links[k-1],links[k]))k++}fill.links=k;fill.metres=k?Math.max(0,links[k-1].m-m):0;const l=links.at(-1);fill.end=!!l&&k===links.length&&!!row&&l.i>=row.items.length-1;stats.ready=fill.metres;return fill}
  const leads=leader();
  let stepped=0;
  function step(m,speed){
    const now=performance.now();if(dead||lost)return;if(!(W>2)&&(canvas.clientWidth||canvas.parentElement?.clientWidth))api.resize(); /* a new size takes 50 ms: before anything moves, never when the photographs appear */if(now-stepped<3&&m===lastM)return;const dt=lastT?Math.min(.25,(now-lastT)/1000):0;stepped=lastT=now;
    if(speed!=null)pace=speed;else if(dt>0){const d=m-lastM;if(lastM>=0&&d>=0&&d<8+dt*90)pace+=(d/dt-pace)*Math.min(1,dt*3)}lastM=m;
    extend(m);upload(strips({ready:fill.metres,pace,lead:leads.on,blending}));blending=false;measure(m);
    const fine=quick(),still=pace<.3;for(let i=0;i<links.length&&i<3;i++){const e=links[i];if(!e.ready)break;if(still?i<1&&!thrifty()&&quality!=='low'&&data!=='plain':fine&&i===1)sharpen(e,still)}
    const last=fill.end&&row.to>=track.length-40,off=!programs()||!links.length||m<links[0].m-(links[0].i||!links[0].o.pano?3:14);leads.step(dt,{ready:off?0:!links[0].i&&m<links[0].m?Math.max(fill.metres,fill.links>=3?30:0):fill.end&&!last?fill.metres-pace*.5:fill.metres,links:fill.links,speed:pace,end:last&&!off,eager:!off&&now-leapt>1100&&now-leapt<4000})}

  /* Uniformly scaled photos and rotation-only panoramas; no inferred mesh, fake road or synthetic camera travel. */
  let pair=null,scale=1,slow=0,fast=0,lifts=0;
  function adapt(dt){if(!(dt>0)||dt>.4||document.hidden)return;
    if(dt>1/36)slow++;else slow=Math.max(0,slow-.4);if(dt<1/52)fast++;else fast=Math.max(0,fast-8);
    if(slow>26&&scale>.55){scale=Math.max(.5,scale*.84);slow=0;fast=0;api.resize()}else if(fast>900&&scale<1&&lifts<3){scale=Math.min(1,scale*1.1);lifts++;fast=0;api.resize()}}
  const api={canvas,stats,raised,mounts,links,get scale(){return scale},get lost(){return lost},get credit(){return shown?.credit||null},get frame(){return shown?.o||null},flat(m){const r=street.run(m);return !!r&&!r.pano},
    behind(){return null},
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
    ready(m){extend(m);const A=links[0],B=links[1];if(!A)return 0;if(!B)return A.ready&&A.oriented?1:0;return A.ready&&B.ready&&settled(A,B)?1:((A.tex?1:0)+(B.tex?1:0))/2.5},
    render(m,{dt=.016,speed,...cam}={}){
      if(dead||lost||!programs())return 0;if(!(W>2))api.resize();step(m,speed);adapt(dt);
      let A=links[0],B=links[1];if(!A?.tex||!A.oriented)A=before?.tex&&before.oriented?before:null;if(!A)return 0;if(!B?.tex||!B.oriented||B===A)B=A;
      const one=A===B,gap=one?1:B.m-A.m,t=one?0:clamp((m-A.m)/gap,0,1);
      if(!pair||pair.A!==A||pair.B!==B)pair={A,B,one,deep:false,gap,pace};
      const mix=one?0:photoMix(t,gap,pair.pace);api.last=pair;api.at={t,mix};blending=mix>.02&&mix<.98;
      fade=cam.cut?1:Math.min(1,fade+dt*4);
      const top=mix>.5?B:A;if(top!==shown){shown=top;if(!top.credit)street.credit(top.o).then(c=>{top.credit=c;if(shown===top)onFrame?.(top.o,c)});else onFrame?.(top.o,top.credit)}
      for(const e of one?[A]:[A,B])if(e.hd){e.hdIn=Math.min(1,(e.hdIn||0)+dt*4);if(e.small&&e.hdIn>=1){release(e.tex);e.tex=e.hd;e.hd=null;e.small=false}}
      const g=flatP,u=g.u,aspect=W/H,[fx,fy]=field(aspect),heading=track.bearing(m,14);
      gl.useProgram(g.p);gl.uniform2f(u.fov,fx,fy);gl.uniform1f(u.mixv,mix);
      gl.uniform3f(u.look,clamp(cam.yaw||0,-1.5,1.5),clamp(cam.pitch||0,-.5,.5),0);
      gl.uniform2f(u.angles,delta(heading-(A.o.heading??heading))*rad,delta(heading-(B.o.heading??heading))*rad);
      gl.uniform2fv(u.levelA,A.pose);gl.uniform2fv(u.levelB,B.pose);
      gl.uniform2fv(u.ca,crop(A.ratio||1.6,aspect));gl.uniform2fv(u.cb,crop(B.ratio||1.6,aspect));
      gl.uniform2f(u.zoom,photoZoom(t,cam.calm),photoZoom(t-1,cam.calm));
      gl.uniform2f(u.fine2,A.hd?A.hdIn:0,B.hd?B.hdIn:0);
      // Small, bounded exposure matching; no white balance or scenery is invented.
      const gains=[[],[]];for(let i=0;i<3;i++){const r=A.mean&&B.mean?clamp(B.mean[i]/Math.max(1,A.mean[i]),.85,1.18):1;gains[0][i]=Math.pow(r,t*.5);gains[1][i]=Math.pow(r,(t-1)*.5)}
      for(const [n,q,base,G] of [['a',A,0,gains[0]],['b',B,1,gains[1]]]){gl.activeTexture(gl.TEXTURE0+base);gl.bindTexture(gl.TEXTURE_2D,q.tex?.t||blank);gl.activeTexture(gl.TEXTURE2+base);gl.bindTexture(gl.TEXTURE_2D,q.hd?.t||blank);
        gl.uniform4f(u['f'+n],q.o.pano?0:1,0,0,0);gl.uniform3fv(u['g'+n],G);gl.uniform4fv(u['w'+n],q.hdBox||NOX)}
      gl.disable(gl.DEPTH_TEST);gl.bindBuffer(gl.ARRAY_BUFFER,tri);gl.enableVertexAttribArray(aP);gl.vertexAttribPointer(aP,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,3);
      return smooth(fade,0,1)},
    reset(){fade=0;pair=null;shown=null},
    /* is there still something to do while nothing moves? */
    busy(){if(!built&&!lost)return true;for(let i=0;i<links.length;i++){const e=links[i];if(e.coming||i<4&&(!e.ready||!e.oriented)&&!e.bad||e.hd&&e.hdIn<1&&i<2)return true}return fill.links>0&&(!leads.on&&fill.links>=3||fade>0&&fade<1)},
    dispose(){dead=true;fetcher?.terminate();if(!fetcher)asks({ranks:[]});clear();gl.getExtension('WEBGL_lose_context')?.loseContext()}
  };
  return api
}
