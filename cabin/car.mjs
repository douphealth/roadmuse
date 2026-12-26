/* The car: a small coupe of the late sixties, seen from the driver's seat. Metres; x right, y up, z back;
   origin on the road under the middle of the car. Modelled left-hand drive; mirrored for countries that drive on the left. */
import {Model,look,surf,sweep,tube,rbox,rrect,lathe,plate,stitches,curve,rounded,circle,I,T,S,RX,RY,RZ,at,apply,add,sc,sub,norm,mix,clamp,smooth,rad,lerp} from './model.mjs';

export const D=-.35;                       // the driver sits here
export const EYE=[D,1.15,.15];
const black=look('#322b27',.56,0,1),pad=look('#2f2825',.60,0,1),hide=look('#9d6d49',.50,0,.9),hideDark=look('#84583a',.54,0,.9),
  thread=look('#e2c79a',.8),threadDark=look('#5c3a22',.8),chrome=look('#e6e3dd',.09,1),satin=look('#c4c0b8',.3,1),brushed=look('#d2cdc4',.24,1),
  dark=look('#0b0b0b',.75),plastic=look('#141312',.36),rubber=look('#0c0c0c',.82),cream=look('#d9cfbd',.82,0,.55),carpet=look('#2c2119',1,0,.3),
  cloth=look('#cfc3ad',.95,0,.12,1),paint={...look('#d65a10',.13),c:[.68,.138,.0035]},gapc=look('#160803',.9),knob=look('#1a1716',.2),steel=look('#8d8a85',.4,1);

/* where the windscreen meets the dashboard */
const glassZ=x=>-.70+.25*Math.abs(x/.68)**2.5,glassY=x=>.868+.012*Math.abs(x/.68)**2;
const hood=x=>1/(1+Math.abs((x-D)/.272)**8);                       // 1 over the instruments, 0 elsewhere
const lipZ=x=>-.432+.034*hood(x)+.02*Math.abs(x/.68)**6,lipY=x=>.897+.047*hood(x)-.012*Math.abs(x/.68)**6;
const panelZ=y=>-.4415-(y-.77)*.19;                                // the face leans back a little, towards the eye

export const DIALS=[
  {id:'speed',x:D,y:.8275,r:.0575},{id:'revs',x:D-.1140,y:.8250,r:.049},{id:'slope',x:D+.1140,y:.8250,r:.049},
  {id:'clock',x:D-.2045,y:.8205,r:.0375},{id:'compass',x:D+.2045,y:.8205,r:.0375}
].map(d=>({...d,m:at(T(d.x,d.y,panelZ(d.y)+.0135),RX(80*rad))}));   // local y = towards the driver, -z = up on the dial

export const WHEEL={m:at(T(D,.812,-.276),RX(-19*rad)),R:.178,ratio:14};

function dashboard(m){
  const X=(u)=>mix(-.685,.685,u);
  const prof=x=>{const zb=glassZ(x),yb=glassY(x),lz=lipZ(x),ly=lipY(x),h=hood(x);
    return curve([[zb-.012,yb-.012],[zb+.008,yb+.004],[zb+.05,yb+.013],[mix(zb,lz,.5),mix(yb+.018,ly,.42+.1*h)],[lz-.085,ly-.006],[lz-.035,ly],[lz-.011,ly-.005],[lz,ly-.016],[lz-.006,ly-.029],[lz-.024,ly-.036],[lz-.060,ly-.038]])};
  m.add(surf((u,v)=>{const x=X(u),q=prof(x)(v);return[x,q[1],q[0]]},72,22,{see:[0,1.6,.3]}),pad);
  /* seam with two rows of thread along the edge of the pad */
  const seam=(t,off)=>{const L=[];for(let k=0;k<=150;k++){const x=mix(-.665,.665,k/150),q=prof(x)(t),r=prof(x)(t+.012),n=norm([0,r[0]-q[0],-(r[1]-q[1])]);L.push(add([x,q[1],q[0]],sc(n,off)))}return L};
  const nrm=t=>(f)=>{const x=mix(-.665,.665,f),q=prof(x)(t-.01),r=prof(x)(t+.01);return norm([0,r[0]-q[0],-(r[1]-q[1])])};
  m.add(tube(seam(.485,-.0004),.0011,5,{caps:false}),dark);
  for(const t of [.462,.508])m.add(stitches(seam(t,.0001),nrm(t),{size:.0058,gap:.0036,r:.00075}),thread);
  /* face: leather band, chrome lines, padded roll, lower part */
  const face=(y0,y1,z0,z1,surface,x0=-.68,x1=.68,n=40)=>m.add(surf((u,v)=>{const x=mix(x0,x1,u);return[x,mix(y0(x),y1,v),mix(z0(x),z1,v)]},n,3,{see:[0,1,1]}),surface);
  face(x=>lipY(x)-.036,.775,x=>panelZ(lipY(x)-.036),panelZ(.775),hide,-.058,.68);
  face(x=>lipY(x)-.036,.765,x=>panelZ(lipY(x)-.036),panelZ(.765),pad,-.68,-.052,46);
  const strip=(y,z,x0,x1)=>m.add(sweep(rrect(.0042,.0055,.0016,2),[[x0,y,z],[mix(x0,x1,.5),y,z],[x1,y,z]],{up:[0,1,0]}),chrome);
  strip(.7755,panelZ(.7755)+.001,-.05,.672);strip(.8555,panelZ(.8555)+.001,-.05,.672);
  m.add(sweep(rrect(.005,.105,.002,2),[[-.054,.8125,panelZ(.81)+.0005],[-.054,.8125,panelZ(.81)+.004]],{up:[0,1,0]}),chrome);
  const roll=[[-.4495,.772],[-.434,.7705],[-.4205,.760],[-.4165,.742],[-.4215,.724],[-.437,.713],[-.455,.711]];
  m.add(surf((u,v)=>{const q=curve(roll)(v),x=mix(-.685,.685,u);return[x,q[1],q[0]]},24,14,{see:[0,1,1]}),pad);
  const rollLine=(t,o)=>Array.from({length:120},(_,k)=>{const q=curve(roll)(t);return[mix(-.67,.67,k/119),q[1],q[0]+o]});
  m.add(stitches(rollLine(.44,.0002),[0,.25,1],{size:.006,gap:.004,r:.0007}),thread);
  m.add(surf((u,v)=>[mix(-.685,.685,u),mix(.713,.52,v),mix(-.452,-.50,v)-.03*Math.sin(v*3)],20,8,{see:[0,.8,1]}),black);
  /* glove box */
  const lid=at(T(.36,.645,-.4715),RX(-9*rad));
  m.add(plate(rrect(.43,.112,.018,5),.012,.004,3),hideDark,lid);
  const edge=rrect(.412,.094,.012,5).map(([x,y])=>[x,y,.0061]);edge.push(edge[0]);
  m.add(stitches(edge.flatMap((p,i)=>i?[lerp(edge[i-1],p,.5),p]:[p]),[0,0,1],{size:.006,gap:.004,r:.0007}),thread,lid);
  m.add(lathe([[.013,0],[.013,.006],[.011,.009],[.0045,.0095],null,[.0045,.0095],[.0045,.006],[0,.006]],20),chrome,lid,T(0,.03,.006),RX(90*rad));
  /* the grab handle in front of the passenger */
  const g=[[.42,.8145,-.448],[.424,.8145,-.419],[.445,.8145,-.411],[.555,.8145,-.411],[.576,.8145,-.419],[.58,.8145,-.448]];
  m.add(tube(rounded(g,.02,4),.0068,10),black);for(const x of [.42,.58])m.add(lathe([[.012,0],[.012,.004],[.009,.007],[.006,.0075]],16),chrome,T(x,.8145,-.4495),RX(90*rad));
  /* defroster slots under the glass */
  for(const [x,w] of [[-.36,.30],[.05,.26],[.42,.24]]){
    const z=glassZ(x)+.036,y=glassY(x)+.0085,ang=Math.atan2(glassZ(x+.05)-glassZ(x-.05),.1);
    const M=at(T(x,y,z),RY(-ang),RX(-82*rad));
    m.add(plate(rrect(w,.017,.006,4),.004,.0014,2),plastic,M);m.add(plate(rrect(w-.012,.0085,.004,3),.0046,.0005,1),dark,M);
    for(let k=1;k<12;k++)m.add(rbox(.0022,.009,.002,.0006,1),plastic,M,T(-w/2+k*w/12,0,.0022))
  }
}
function vents(m){
  for(const [x,r] of [[.222,.029],[.297,.029],[-.637,.0245]]){
    const M=at(T(x,.8155,panelZ(.8155)),RX(84*rad));
    m.add(lathe([[r+.005,0],[r+.005,.006],[r+.003,.0095],[r-.001,.0085],[r-.002,.004]],32),chrome,M);
    m.add(lathe([[r-.001,.0065],[r-.004,-.006],[r-.006,-.013],[0,-.014]],24),dark,M);
    for(let k=-2;k<=2;k++){const w=Math.sqrt(Math.max(0,(r-.003)**2-(k*.0098)**2));m.add(rbox(w*2,.0062,.0016,.0007,1),plastic,M,T(0,.0005,k*.0098),RX(-32*rad))}
    m.add(rbox(.004,.007,r*1.86,.0015,1),plastic,M,T(0,-.004,0));m.add(rbox(.007,.006,.011,.0025,2),satin,M,T(0,.005,0))
  }
}
function radio(m){
  const M=at(T(.065,.8155,panelZ(.8155)+.001),RX(-5*rad));
  m.add(plate(rrect(.186,.062,.007,4),.009,.0022,3),chrome,M);m.add(plate(rrect(.178,.054,.005,4),.0105,.001,2),plastic,M);
  m.add(plate(rrect(.098,.019,.003,3),.0125,.0008,2),satin,M,T(0,.0105,0));
  for(let k=0;k<5;k++)m.add(rbox(.0162,.0125,.009,.0022,2),look('#e8dcc2',.35),M,T(-.0388+k*.0194,-.0125,.0072));
  for(const s of [-1,1]){m.add(lathe([[.0155,0],[.0155,.003],[.0135,.0045],null,[.0118,.004],[.0122,.012],[.0112,.016],[.0095,.0168],[0,.0172]],28),satin,M,T(s*.071,0,.005),RX(90*rad));m.add(lathe([[.0062,.017],[.006,.0195],[0,.0198]],16),knob,M,T(s*.071,0,.005),RX(90*rad))}
}
function gauges(m){
  for(const d of DIALS){const r=d.r;
    m.add(lathe([[r+.0085,-.016],[r+.0074,-.006],[r+.0072,.0035],[r+.0062,.0072],[r+.0038,.0088],[r+.0012,.0078],[r,.0052]],56),chrome,d.m);
    m.add(lathe([[r+.0002,.0056],[r-.0012,-.004],[r-.0025,-.0112]],48),dark,d.m)
  }
  /* key and switches left of the wheel */
  for(const [x,y] of [[-.625,.782],[-.595,.779]])m.add(lathe([[.0085,0],[.0085,.002],null,[.0065,.002],[.0062,.013],[.005,.0155],[0,.016]],18),knob,T(x,y-.004,panelZ(y)+.001),RX(88*rad))
}
function wheel(m){
  const R=WHEEL.R,r=.0124,ring=(rr,z,n)=>Array.from({length:n},(_,k)=>{const a=k/n*2*Math.PI;return[Math.cos(a)*rr,Math.sin(a)*rr,z]});
  const N=84,oval=circle(1,14).map(([x,y])=>[x*.0118,y*.0134]);
  m.add(sweep(oval,ring(R,0,N),{closed:true,up:[0,0,1]}),black);
  const a0=42*rad,rs=R-Math.cos(a0)*r,zs=Math.sin(a0)*r,line=ring(rs,zs,180);line.push(line[0]);
  m.add(stitches(line,(f)=>{const a=f*2*Math.PI;return[-Math.cos(a)*Math.cos(a0),-Math.sin(a)*Math.cos(a0),Math.sin(a0)]},{size:.0068,gap:.0028,r:.00085,slant:.55,lift:.0004}),thread);
  const seam=ring(R-r*.98*Math.cos(20*rad),r*.98*Math.sin(20*rad),120);m.add(tube(seam,.0006,4,{closed:true,up:[0,0,1]}),dark);
  /* three drilled spokes, a little dished */
  for(const a of [0,180,270]){
    const M=RZ(a*rad),z=t=>-.034*(1-t)**1.6*1.0,L=.034,E=R-.006,path=[];for(let k=0;k<=14;k++){const t=k/14;path.push([mix(L,E,t),0,z(t)])}
    const w=t=>.0205+.011*(1-t)**3+.013*t**6;
    m.add(sweep(rrect(2,.0036,.0014,2).map(([x,y])=>[x/2,y]),path,{up:[0,0,1],scale:t=>[w(t),1]}),brushed,M);
    for(const [t,q] of [[.27,.0098],[.5,.0083],[.71,.0069]]){const x=mix(L,E,t),dz=(z(t+.01)-z(t-.01))/((E-L)*.02);
      const H=at(M,T(x,0,z(t)+.0019),RY(-Math.atan(dz)),RX(90*rad));
      m.add(lathe([[q+.0017,0],[q+.0012,.0007],[q,.0002],[q-.0009,-.0004]],24),chrome,H);m.add(lathe([[q,.0004],[0,.0004]],20),dark,H)}
  }
  m.add(lathe([[.046,-.012],[.046,-.003],[.0445,-.0005],[.034,.0012],null,[.034,.0012],[.0335,.006],[.032,.0085],[.0295,.0092]],48),brushed,T(0,0,-.034),RX(90*rad));
  m.add(lathe([[.0298,.0085],[.0285,.0112],[.024,.0126],[.0225,.0126]],40),knob,T(0,0,-.034),RX(90*rad));
  for(let k=0;k<6;k++){const a=(k*60+30)*rad;m.add(lathe([[.0034,0],[.0034,.0018],[.0026,.0026],null,[.0016,.0026],[.0014,.0012],[0,.0012]],10),steel,T(Math.cos(a)*.0398,Math.sin(a)*.0398,-.0335),RX(90*rad))}
  m.add(lathe([[.036,-.075],[.0355,-.012],[.04,-.01]],28),plastic,T(0,0,-.034),RX(90*rad))
}
function column(m){
  const W=WHEEL.m,c=[[0,0,-.075],[0,0,-.17],[0,0,-.27]].map(p=>apply(W,p));
  m.add(tube(c,t=>.034+.006*t,20),plastic);
  for(const [s,l,dy] of [[-1,.125,.012],[1,.105,.006]]){
    const p=[[s*.03,0,-.085],[s*.07,dy*.6,-.082],[s*(.03+l),dy*2,-.066]].map(q=>apply(W,q));
    m.add(tube(Array.from({length:9},(_,k)=>curve(p)(k/8)),t=>.0036-.0006*t,8),chrome);const e=p[2];
    m.add(lathe([[0,-.008],[.0052,-.006],[.0068,0],[.0062,.012],[.004,.0165],[0,.0175]],14),knob,T(...e),RZ(-s*80*rad))
  }
}
function frame(m){
  /* pillars, header, seals */
  for(const s of [-1,1]){
    const p=[[s*.690,.862,-.468],[s*.668,.985,-.366],[s*.632,1.135,-.247],[s*.588,1.292,-.132],[s*.560,1.345,-.085]],f=curve(p),path=Array.from({length:19},(_,k)=>f(k/18));
    m.add(sweep(rrect(.024,.040,.011,4),path,{up:[-s*.35,0,.95]}),black);
    m.add(tube(path.map(q=>add(q,[-s*.004,.005,-.020])),.0050,8),rubber);
    /* front quarter light: a slim chrome post, chrome frame along the window */
    const post=[[s*.692,.892,-.205],[s*.664,1.035,-.178],[s*.611,1.215,-.122],[s*.583,1.30,-.09]],pf=curve(post);
    m.add(sweep(rrect(.0072,.010,.0028,2),Array.from({length:11},(_,k)=>pf(k/10)),{up:[-s,0,0]}),chrome);
    const rail=curve([[s*.575,1.328,-.09],[s*.572,1.352,.12],[s*.572,1.352,.40],[s*.572,1.325,.72],[s*.582,1.262,.98]]);
    m.add(sweep(rrect(.034,.026,.010,3),Array.from({length:23},(_,k)=>rail(k/22)),{up:[0,1,0]}),black);
    m.add(sweep(rrect(.006,.006,.002,2),Array.from({length:23},(_,k)=>add(rail(k/22),[s*.012,-.015,0])),{up:[0,1,0]}),chrome);
    /* pillar behind the door and the one at the rear window */
    const b=curve([[s*.705,.87,.46],[s*.668,1.08,.45],[s*.594,1.335,.43]]);m.add(sweep(rrect(.03,.062,.011,3),Array.from({length:9},(_,k)=>b(k/8)),{up:[0,0,1]}),black);
    const cp=curve([[s*.575,1.29,.86],[s*.592,1.255,.99],[s*.640,1.10,1.17],[s*.676,.93,1.33],[s*.69,.84,1.42]]);
    m.add(sweep(rrect(.030,.17,.013,3),Array.from({length:15},(_,k)=>cp(k/14)),{up:[0,.62,.78],scale:t=>[1,mix(.55,1.1,Math.sin(t*Math.PI*.7+.2))]}),cream);
    /* side of the footwell */
    m.add(surf((u,v)=>[s*(.704-.012*Math.sin(v*3)),mix(.74,.24,v),mix(-1.06,-.44,u)],8,6,{see:[0,.6,.2]}),carpet)
  }
  m.add(sweep(rrect(.05,.03,.011,3),Array.from({length:17},(_,k)=>{const x=mix(-.585,.585,k/16);return[x,1.302-.045*Math.abs(x/.585)**2.4,.985+.02*(1-(x/.585)**2)]}),{up:[0,1,0]}),cream);
  m.add(tube(Array.from({length:49},(_,k)=>{const x=mix(-.685,.685,k/48);return[x,glassY(x)+.004,glassZ(x)-.006]}),.0062,8),rubber)
}
/* the front edge of the roof: a padded beam with a seam, rubber at the glass. On upright pictures it sits a little higher (shift) */
function header(m){
  const head=x=>[x,1.3345-.05*Math.abs(x/.56)**2.4,-.222+.12*Math.abs(x/.56)**2.6],H=Array.from({length:31},(_,k)=>head(mix(-.572,.572,k/30)));
  m.add(sweep(rrect(.042,.056,.013,4),H,{up:[0,1,0]}),black);m.add(tube(H.map(q=>add(q,[0,-.021,-.021])),.0058,8),rubber);
  m.add(stitches(H.slice(1,-1).flatMap((q,k,a)=>k?[lerp(a[k-1],q,.5),q]:[q]).map(q=>add(q,[0,-.0135,.0212])),[0,-.2,1],{size:.0062,gap:.0042,r:.0007}),threadDark)
}
function roof(m){
  const lid=(u,v)=>{const x=mix(-.565,.565,u),z=mix(-.215+.11*Math.abs(x/.56)**2.6,.98,v),k=1-Math.abs(x/.565)**2.6;return[x,mix(1.335,1.268,smooth(.35,1,v))-.030*(1-smooth(0,.25,v))+(.052+.02*Math.sin(v*Math.PI))*k,z]};
  m.add(surf(lid,20,22,{see:[0,.6,.3]}),cream);
  for(const v of [.3,.55,.8])m.add(tube(Array.from({length:21},(_,k)=>add(lid(mix(.02,.98,k/20),v),[0,-.001,0])),.0022,5),look('#bdb29e',.85,0,.4));
  /* sun visors */
  for(const s of [-1,1]){const M=at(T(s*.285,1.366,-.108),RX(-10*rad),RZ(-s*2.5*rad),RX(90*rad));
    m.add(plate(rrect(.40,.115,.032,6),.017,.007,4),cream,M);const e=rrect(.376,.092,.024,6).map(([x,y])=>[x,y,.0086]);e.push(e[0]);
    m.add(stitches(e.flatMap((p,i)=>i?[lerp(e[i-1],p,.5),p]:[p]),[0,0,1],{size:.005,gap:.0035,r:.0006}),look('#a99d88',.8),M);
    m.add(tube([[s*.082,1.372,-.17],[s*.10,1.373,-.165],[s*.49,1.355,-.155]],.0036,8),chrome)}
}
function doors(m){
  for(const s of [-1,1]){
    const f=[0,1,.2];
    /* rolled sill, panel, seams, strip, armrest, handles */
    m.add(sweep(rrect(.052,.046,.02,5),Array.from({length:19},(_,k)=>{const z=mix(-.475,.445,k/18);return[s*(.705-.018*smooth(.1,-.47,z)),.868,z]}),{up:[0,1,0]}),pad);
    m.add(stitches(Array.from({length:40},(_,k)=>{const z=mix(-.44,.43,k/39);return[s*(.6825-.018*smooth(.1,-.47,z)),.8775,z]}),[-s,.8,0],{size:.006,gap:.004,r:.0007}),thread);
    m.add(sweep(rrect(.006,.004,.0015,2),[[s*.716,.893,-.46],[s*.722,.893,0],[s*.722,.893,.44]],{up:[0,1,0]}),rubber);
    m.add(surf((u,v)=>{const y=mix(.855,.27,v),z=mix(-.56,.47,u);return[s*(.700-.016*Math.sin(v*Math.PI)),y,z]},16,12,{see:f}),hide);
    m.add(surf((u,v)=>[s*(.7015-.016*Math.sin(v*Math.PI)),mix(.855,.27,v),mix(.46,1.35,u)],10,6,{see:f}),hideDark);
    for(const y of [.79,.735])m.add(stitches(Array.from({length:40},(_,k)=>[s*(.6985-.016*Math.sin((.855-y)/.585*Math.PI)),y,mix(-.50,.43,k/39)]),[-s,0,0],{size:.0085,gap:.0065,r:.0008}),thread);
    m.add(sweep(rrect(.005,.009,.002,2),[[s*.690,.640,-.52],[s*.688,.640,0],[s*.690,.640,.44]],{up:[0,1,0]}),chrome);
    const arm=curve([[s*.672,.655,-.14],[s*.648,.672,-.09],[s*.640,.676,.05],[s*.642,.672,.22],[s*.672,.65,.31]]);
    m.add(sweep(rrect(.052,.046,.018,4),Array.from({length:17},(_,k)=>arm(k/16)),{up:[0,1,0],scale:t=>.55+.45*Math.sin(clamp(t*1.25+.05,0,1)*Math.PI*.5)}),black);
    m.add(tube(rounded([[s*.69,.775,-.235],[s*.668,.775,-.235],[s*.664,.775,-.22],[s*.662,.779,-.13]],.008,3),.0048,8),chrome);m.add(lathe([[.017,0],[.017,.003],[.014,.006],[.006,.008],[0,.008]],20),chrome,T(s*.690,.775,-.235),RZ(s*90*rad));
    m.add(lathe([[.013,0],[.013,.006],[.010,.010],[0,.012]],18),chrome,T(s*.689,.70,-.30),RZ(s*90*rad));m.add(tube([[s*.674,.70,-.30],[s*.668,.683,-.33],[s*.664,.666,-.362]],t=>.0055-.0012*t,8),chrome);
    m.add(lathe([[.009,-.012],[.0105,-.004],[.0105,.006],[.008,.012],[0,.014]],16),knob,T(s*.655,.664,-.365),RZ(s*90*rad))
  }
}
/* soft upholstered body: superellipse outline, puffed */
function cushion(m,M,w,h,d,surface,{n=3.2,puff=.5,pipe=null}={}){
  const e=(a,k)=>Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**k,g=(a,k)=>Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**k;
  m.add(surf((u,v)=>{const a=u*2*Math.PI,b=(v-.5)*Math.PI,k=Math.abs(Math.cos(b))**puff;return[e(a,2/n)*w/2*k,g(a,2/n)*h/2*k,Math.sin(b)*d/2]},28,9,{wrapU:true,uv:(u,v)=>{const a=u*2*Math.PI,k=Math.abs(Math.cos((v-.5)*Math.PI))**puff;return[e(a,2/n)*w/2*k*1.1,g(a,2/n)*h/2*k*1.1]}}),surface,M);
  if(pipe){const P=Array.from({length:32},(_,q)=>{const a=q/32*2*Math.PI;return[e(a,2/n)*w/2*.93,g(a,2/n)*h/2*.93,d*.37]});m.add(tube(P,.0036,4,{closed:true,up:[0,0,1]}),pipe,M)}
}
function seats(m){
  for(const s of [-1,1]){
    const x=s*.355,B=at(T(x,.80,.435),RX(-17*rad)),C=at(T(x,.465,.16),RX(-97*rad));
    cushion(m,B,.47,.66,.135,hide,{pipe:thread});cushion(m,at(B,T(0,-.01,.027)),.30,.50,.102,cloth,{n:4});
    cushion(m,at(B,T(0,.365,.004)),.27,.145,.085,hide,{pipe:thread});
    for(const q of [-.05,.05])m.add(tube([[q,.27,0],[q,.34,0]],.006,8),chrome,B);
    cushion(m,C,.48,.50,.15,hide,{pipe:thread});cushion(m,at(C,T(0,.0,.030)),.31,.40,.115,cloth,{n:4})
  }
  /* rear bench and shelf, floor, tunnel, bulkhead: simple, seen only when looking round */
  cushion(m,at(T(0,.62,1.02),RX(-24*rad)),1.16,.50,.12,hideDark,{n:5});cushion(m,at(T(0,.44,.85),RX(-95*rad)),1.16,.34,.12,hideDark,{n:5});
  m.add(surf((u,v)=>[mix(-.62,.62,u),.845+.01*Math.sin(v*3),mix(1.03,1.50,v)],8,4,{see:[0,2,1]}),carpet);
  m.add(surf((u,v)=>{const x=mix(-.735,.735,u);return[x,.26+.15*Math.exp(-((x/.11)**4)),mix(-.98,1.1,v)]},40,10,{see:[0,1,0]}),carpet);
  m.add(surf((u,v)=>[mix(-.71,.71,u),mix(.27,.60,v),mix(-1.0,-.60,v*v)],8,6,{see:[0,.6,.5]}),carpet);
  m.add(surf((u,v)=>[mix(-.71,.71,u),mix(.27,.85,v),mix(1.16,1.05,v)],6,4,{see:[0,.8,0]}),carpet);
  /* gear lever */
  const gl=curve([[-.01,.40,-.20],[-.012,.50,-.185],[-.02,.612,-.135]]);m.add(tube(Array.from({length:9},(_,k)=>gl(k/8)),t=>.0062-.0012*t,10),chrome);
  m.add(lathe([[0,-.022],[.012,-.0195],[.0215,-.008],[.0235,.004],[.019,.0165],[.009,.0225],[0,.0235]],24),knob,T(-.021,.622,-.13),RX(20*rad));
  m.add(lathe([[.062,.0],[.050,.012],[.030,.045],[.012,.075]],24),black,T(-.01,.405,-.20))
}
/* outside: bonnet between two wings, wipers, mirror on the door */
const ridge=z=>curve([[.795],[.806],[.808],[.800],[.775],[.700],[.52]])((-.74-z)/1.10)[0],mid=z=>curve([[.800],[.776],[.745],[.708],[.662],[.605],[.52]])((-.74-z)/1.10)[0];
export function bonnetY(x,z){const a=Math.abs(x),c=mid(z)+.006*(1-(a/.4)**2),r=ridge(z);if(a<=.612)return mix(c,r,smooth(.37,.612,a)**1.1);const o=clamp((a-.612)/.198);return mix(r,r-.27,1-Math.sqrt(Math.max(0,1-o*o)))}
function outside(m){
  m.add(surf((u,v)=>{const t=2*u-1,x=.808*Math.sign(t)*(1-(1-Math.abs(t))**1.12),z=mix(-.70,-1.84,v);return[x,bonnetY(x,z),z+(v<.02?0:.06*(1-Math.abs(x/.81)**3)*-smooth(.6,1,v))]},60,26,{see:[0,4,0]}),paint);
  for(const s of [-1,1])m.add(tube(Array.from({length:40},(_,k)=>{const z=mix(-.76,-1.80,k/39),x=s*(.395-.03*k/39);return[x,bonnetY(x,z)+.0006,z]}),.0019,5),gapc);
  /* the filler lid on the left wing */
  m.add(tube(Array.from({length:36},(_,k)=>{const a=k/36*2*Math.PI,x=-.585+Math.cos(a)*.074,z=-1.165+Math.sin(a)*.082;return[x,bonnetY(x,z)+.0002,z]}),.0011,5,{closed:true}),look('#4a1c06',.8));
  /* panel under the glass, with the wipers at rest */
  m.add(surf((u,v)=>{const x=mix(-.70,.70,u);return[x,mix(glassY(x)-.004,bonnetY(x,-.80)-.004,v),mix(glassZ(x)-.008,Math.min(-.80,glassZ(x)-.05),v)]},40,5,{see:[0,3,-2]}),paint);
  for(const [px,l] of [[-.47,.42],[.02,.42]]){
    const A=k=>{const x=px+k*l;return[x,glassY(x)+.011+.013*k,glassZ(x)-.022+.004*k]},P=Array.from({length:15},(_,k)=>A(k/14));
    m.add(sweep(rrect(.004,.007,.0014,2),P,{up:[0,1,0]}),satin);m.add(tube(P.map((q,k)=>add(q,[0,-.006,.006])),.0022,5),rubber);
    m.add(tube([add(A(-.05),[0,-.012,-.028]),add(A(.18),[0,.008,-.012]),add(A(.5),[0,.007,-.006])],.003,6),satin)
  }
}
/* the mirrors: housing here, glass (a flat outline) for the picture */
export const MIRRORS={
  inside:{at:[-.048,1.262,-.395],see:[0,1.215,1.15],wide:1.5,w:.212,h:.062,outline:rrect(.212,.062,.025,6)},
  door:{at:[-.822,.992,-.505],see:[-1.45,1.0,4],wide:1.7,w:.112,h:.112,outline:circle(.056,36)}
};
/* a housing round the glass, in its own frame: z towards the driver */
function housing(outline,d,surface,rim,arm=null){
  const m=new Model(),K=outline.length,back=curve([[0,.1],[.35,.72],[.8,.96],[1,1]]);
  m.add(surf((u,v)=>{const q=outline[Math.round(u*K)%K],k=back(v)[1]*1.055;return[q[0]*k,q[1]*k,-d*(1-v**1.6)]},K,9,{wrapU:true,see:[0,.2,-9]}),surface);
  m.add(sweep(rrect(.0045,.007,.0018,2),outline.map(q=>[q[0]*1.03,q[1]*1.05,0]),{closed:true,up:[0,0,1]}),rim);
  /* arm to the roof beam, in the frame of the glass so that it always holds it */
  if(arm){m.add(tube([[0,outline.reduce((a,q)=>Math.max(a,q[1]),0)*.6,-d*.86],[0,.046,.012],[0,.058,.085],[0,.071,.172]],t=>.0047-.0004*t,9),chrome);m.add(lathe([[0,-.006],[.0082,-.004],[.0095,.002],[.007,.008],[0,.009]],14),chrome,T(0,.030,-d*.80),RX(-20*rad))}
  return m
}
function stems(m,out){
  out.add(tube([[-.80,.955,-.535],[-.775,.905,-.50],[-.748,.872,-.47]],t=>.0085+.003*t,12),chrome);
  /* the flanks of the car, seen past the sill and in the mirror */
  for(const s of [-1,1])out.add(surf((u,v)=>{const z=mix(-.62,1.75,u),b=smooth(.55,1.15,z)*(1-smooth(1.45,1.8,z));return[s*(mix(.742,.800,Math.sin(v*1.5))+.035*b*Math.sin(v*2.2)-.10*smooth(1.2,1.8,z)),mix(.878-.03*smooth(.6,1.7,z),.52,v),z]},40,9,{see:[s*4,1.2,0]}),paint)
}
export function buildCar(hand='left'){
  const F=hand==='right'?S(-1,1,1):I,M=()=>{const m=new Model();m.tf=F;return m},flip=m=>at(F,m,F),fx=p=>apply(F,p);
  const body=M(),outer=M(),top=M(),w=M(),beam=M();header(beam);
  dashboard(body);vents(body);radio(body);gauges(body);column(body);frame(body);doors(body);seats(body);stems(body,outer);outside(outer);roof(top);wheel(w);
  const box=(o,d,a,b,c)=>{const m=M(),h=housing(o,d,a,b,c);m.p=h.p;m.n=h.n;m.uv=h.uv;m.c=h.c;m.m=h.m;m.e=h.e;m.i=h.i;return m};
  const dial=Object.fromEntries(DIALS.map(d=>[d.id,{...d,m:flip(d.m)}])),wm=flip(WHEEL.m),k=q=>q.r/100,on=(id,y)=>at(dial[id].m,T(0,y,0));
  const s=dial.speed,rv=dial.revs;
  return {bakeName:'car',eye:fx(EYE),pivot:.42,dash:fx([D,.84,-.385]),
    parts:[{name:'body',model:body},{name:'outer',model:outer,outside:true},{name:'top',model:top},{name:'wheel',model:w,m:wm},{name:'header',model:beam,shift:[0,.028,.015]}],
    lamps:[-1,1].map(s=>({at:[s*.62,.62,-1.86],dir:[s*.02,-.045,-1],intensity:260,angle:.52,penumbra:.75,distance:70})),
    shade:{reach:5.2,bodies:[[[-.46,.50,-1.55],[-.46,.52,1.75],.33],[[.46,.50,-1.55],[.46,.52,1.75],.33],[[0,.52,-1.55],[0,.56,1.75],.33],[[-.24,.98,-.10],[-.24,1.0,.95],.34],[[.24,.98,-.10],[.24,1.0,.95],.34]]},
    faces:[...DIALS.filter(q=>q.id!=='compass').map(q=>({m:on(q.id,-.0100),r:q.r-.0008,face:q.id})),{m:at(wm,T(0,0,-.0214),RX(90*rad)),r:.0232,face:'emblem'},
      {m:flip(at(T(.065,.8155,panelZ(.8155)+.001),RX(-5*rad),T(0,.0105,.0069),RX(90*rad))),w:.094,h:.0158,uv:[516/1024,882/1024,808/1024,936/1024]}],
    live:[{m:on('speed',-.0097),z:33*k(s),w:49*k(s),h:15.4*k(s),uv:[2/256,0,184/256,1]},{m:on('revs',-.0097),z:38*k(rv),w:23*k(rv),h:25*k(rv),uv:[194/256,0,254/256,1]}],
    hands:[{id:'speed',m:on('speed',-.0098),model:needle(s.r*.80)},{id:'revs',m:on('revs',-.0098),model:needle(rv.r*.80)},{id:'slope',m:on('slope',-.0098),model:needle(dial.slope.r*.78)},
      {id:'hour',m:on('clock',-.0100),model:needle(dial.clock.r*.50,{colour:'ivory',w:.0030,cap:.0040})},{id:'minute',m:on('clock',-.0086),model:needle(dial.clock.r*.76,{colour:'ivory',w:.0022,cap:.0036})},
      {id:'compass',m:on('compass',-.0095),face:{r:dial.compass.r-.0012,face:'compass'}},{id:'lubber',m:on('compass',-.0092),model:lubber(dial.compass.r)}],
    covers:DIALS.map(q=>({m:at(dial[q.id].m,T(0,.0046,0)),r:q.r})),
    animate({d,dt,hands,meshes,live,units,clock,M4}){
      const u=units==='mph'?.621371:1,max=units==='mph'?120:200,v=(d.kmh||0)*u,go=(h,a,k=9)=>{h.a=h.a===undefined||!dt?a:h.a+(a-h.a)*(1-Math.exp(-dt*k));h.rotation.y=-h.a*rad};
      go(hands.speed,-135+Math.min(1.02,v/max)*270);go(hands.revs,-135+clamp((d.rpm||0)/8000)*270,12);go(hands.slope,clamp(d.grade||0,-21,21)/20*105,2.5);
      const c=((clock%24)+24)%24;hands.hour.rotation.y=-(c%12)*30*rad;hands.minute.rotation.y=-(c%1)*360*rad;
      const h=d.heading||0,f=hands.compass;f.h=f.h===undefined||!dt?h:f.h+(((h-f.h+540)%360)-180)*(1-Math.exp(-dt*3));f.rotation.y=f.h*rad;
      live.set((d.m||0)/1000*u,d.gearName||(d.gear?String(d.gear):'N'));
      meshes.wheel.matrix.copy(M4(at(wm,RZ(-(d.wheel||0)))));meshes.wheel.matrixWorldNeedsUpdate=true;
      if(meshes.emblemWheel)meshes.emblemWheel.rotation.z=0
    },
    mirrors:[{id:'inside',...MIRRORS.inside,at:fx(MIRRORS.inside.at),see:fx(MIRRORS.inside.see),box:box(MIRRORS.inside.outline,.026,plastic,chrome,true)},
             {id:'door',...MIRRORS.door,at:fx(MIRRORS.door.at),see:fx(MIRRORS.door.see),box:box(MIRRORS.door.outline,.040,chrome,chrome)}],
    glass:{nu:24,nv:10,fn:(u,v)=>{const x=mix(-.67,.67,u),hx=x*.84,b=[x,glassY(x)+.004,glassZ(x)-.004],t=[hx,1.352-.05*Math.abs(hx/.56)**2.4,-.222+.12*Math.abs(hx/.56)**2.6],q=lerp(b,t,v);q[2]-=.018*Math.sin(v*Math.PI);q[1]+=.010*Math.sin(v*Math.PI);return fx(q)}}}
}
const lubber=r=>{const m=new Model();m.add(plate([[-.0016,r*.99],[.0016,r*.99],[0,r*.70]],.0008,.0002,1),orange,T(0,.0012,0),RX(-90*rad));return m};
/* hands of the instruments: lying on the dial, pointing up (-z) */
const orange=look('#ff5a1f',.4,0,0,0,1),ivory=look('#f1ead9',.4,0,0,0,.8);
export function needle(r,{colour='orange',tail=.24,w=.0021,cap=.0072}={}){
  const m=new Model(),c=colour==='orange'?orange:ivory;
  m.add(plate([[-w*.55,-r*tail],[w*.55,-r*tail],[w*.62,0],[w*.18,r],[-w*.18,r],[-w*.62,0]],.0011,.0003,1),c,T(0,.0030,0),RX(-90*rad));
  m.add(lathe([[cap,.0008],[cap,.0042],[cap*.88,.0058],[cap*.5,.0064],[0,.0065]],22),plastic);return m
}