/* The scooter: painted headset with round instruments, grips, levers, two chrome mirrors, a small clear screen.
   Everything above the steering head turns with the handlebar (group "bars"). Metres, as in car.mjs. */
import {Model,look,surf,sweep,tube,rbox,rrect,lathe,plate,stitches,curve,rounded,circle,I,T,S,RX,RY,RZ,at,apply,add,sc,mix,clamp,smooth,rad} from './model.mjs';
import {hand} from './rider.mjs';
import {needle} from './car.mjs';
const paint={...look('#d65a10',.13),c:[.68,.138,.0035]},ivory=look('#e6dcc6',.22),chrome=look('#e6e3dd',.08,1),alloy=look('#c9c6c0',.26,1),black=look('#171513',.45),rubber=look('#1b1917',.78,0,.35),dark=look('#090909',.8),
  grip=look('#4a3020',.72,0,.6),green=look('#38d07a',.25,0,0,0,.35),amber=look('#ff9a2a',.25,0,0,0,.25),blue=look('#4a8cff',.25,0,0,0,.2),matte=look('#2a2522',.95,0,.3),hide=look('#8a5936',.52,0,.9),thread=look('#e2c79a',.8),gapc=look('#2a2018',.9);
const EYE=[0,1.475,.235],HEAD=[0,1.0,-.385],RAKE=24*rad;
export const steerAt=(p,rake,a)=>at(T(...p),RX(-rake),RY(-a),RX(rake),T(-p[0],-p[1],-p[2]));
const DIAL=at(T(0,1.1255,-.3985),RX(50*rad)),SMALL=s=>at(T(s*.0865,1.1105,-.3925),RY(s*7*rad),RX(48*rad));
/* a soft closed body from cross sections along x: [x, y, z, half depth, half height, squareness] */
function pod(m,rows,surface,n=26){
  const f=curve(rows);m.add(surf((u,v)=>{const [x,y,z,d,h,q]=f(v),a=u*2*Math.PI,c=Math.cos(a),s=Math.sin(a),e=2/q;return[x,y+Math.sign(s)*Math.abs(s)**e*h,z+Math.sign(c)*Math.abs(c)**e*d]},n,rows.length*5,{wrapU:true,flip:false}),surface)
}
export function buildScooter(){
  const bars=new Model(),body=new Model(),shell=new Model();
  /* headset */
  const R=[[0,1.058,-.432,.088,.066,2.6],[.05,1.058,-.431,.087,.066,2.7],[.095,1.061,-.427,.077,.060,2.6],[.122,1.071,-.420,.050,.044,2.3],[.146,1.083,-.411,.0310,.0290,2.1],[.176,1.0935,-.401,.0245,.0235,2],[.215,1.0985,-.390,.0225,.0220,2]];
  const rows=[...R.slice(1).reverse().map(r=>[-r[0],...r.slice(1)]),...R];pod(shell,rows,paint);
  /* chrome line round the headset */
  for(const s of [-1,1])shell.add(tube(Array.from({length:15},(_,k)=>{const f=curve(R),q=f(k/14*.84);return[s*q[0],q[1]-.004,q[2]+q[3]*1.012]}),.0016,6),chrome);
  /* instruments */
  const bezel=(M,r,deep=.016)=>{bars.add(lathe([[r+.0105,-deep],[r+.0095,-.003],[r+.0090,.004],[r+.0070,.0085],[r+.0035,.0098],[r+.0008,.0082],[r,.0050]],44),chrome,M);bars.add(lathe([[r+.0002,.0056],[r-.0010,-.004],[r-.0020,-.0085]],36),dark,M)};
  bezel(DIAL,.047,.030);for(const s of [-1,1])bezel(SMALL(s),.0225,.020);
  for(const [x,c] of [[-.034,green],[0,amber],[.034,blue]]){const M=at(T(x,1.0835,-.3495),RX(62*rad));bars.add(lathe([[.0062,-.002],[.0062,.0014],[.0048,.0022]],16),chrome,M);bars.add(lathe([[.0047,.0012],[.0036,.0034],[0,.0042]],14),c,M)}
  /* bar, grips, switches, levers, cables */
  for(const s of [-1,1]){
    const X=S(s,1,1),A=[.208,1.0982,-.3910],B=[.352,1.1035,-.3490],l=t=>[mix(A[0],B[0],t),mix(A[1],B[1],t),mix(A[2],B[2],t)];
    const rib=t=>t<.03||t>.97?.0205:.0172+.0011*(Math.sin(t*2*Math.PI*13)>.2?1:0);
    bars.add(tube(Array.from({length:5},(_,k)=>l(-.12+.38*k/4)),.0122,16),chrome,X);                      // the bar itself, from inside the switch box into the grip
    bars.add(tube(Array.from({length:53},(_,k)=>l(.12+.86*k/52)),rib,14),grip,X);bars.add(lathe([[.0178,0],[.0178,.006],[.0145,.0115],[.006,.0135],[0,.0138]],20),chrome,X,T(...l(.985)),RY(16*rad),RZ(-90*rad));
    bars.add(rbox(.040,.034,.036,.009,3),black,X,T(.190,1.0985,-.392),RY(14*rad));bars.add(rbox(.013,.006,.010,.0025,2),s>0?look('#c5331d',.35):alloy,X,T(.186,1.1165,-.383),RY(14*rad));bars.add(lathe([[.006,0],[.0058,.004],[.004,.0055],[0,.006]],14),alloy,X,T(.202,1.108,-.373),RX(75*rad));
    const lev=curve([[.178,1.096,-.422],[.216,1.098,-.446],[.284,1.100,-.446],[.346,1.101,-.424],[.380,1.103,-.406]]);
    bars.add(sweep(circle(1,12),Array.from({length:23},(_,k)=>lev(k/22)),{up:[0,1,0],scale:t=>[.0078*(t<.1?1.25:.86+.18*t)*(t>.93?1.28:1),.0052*(t>.93?1.5:1)]}),alloy,X);
    bars.add(lathe([[.0105,-.007],[.0105,.007],[.008,.0085],null,[.0052,.0085],[.0048,.0105],[0,.0108]],18),chrome,X,T(.184,1.095,-.422));
    const cb=curve([[.172,1.088,-.428],[.150,1.084,-.474],[.115,1.062,-.505],[.06,1.00,-.500]]);bars.add(tube(Array.from({length:15},(_,k)=>cb(k/14)),.0031,7),black,X);
    hand(bars,at(X,T(...l(.56)),RY(16*rad),RX(-5*rad)),{grip:.0182,elbow:[.055,-.105,.34]})
  }
  bars.add(lathe([[.0185,-.006],[.0182,.0008],[.0170,.0024],[.0148,.0026]],32),chrome,T(0,1.0395,-.3440),RX(86*rad));
  /* screen holder */
  for(const s of [-1,1]){bars.add(tube([[s*.075,1.075,-.505],[s*.085,1.12,-.520],[s*.088,1.165,-.520]],.0036,8),chrome);bars.add(lathe([[.0072,0],[.0068,.003],[.004,.0045],[0,.0047]],14),chrome,T(s*.088,1.160,-.5165),RX(80*rad))}
  const screen=(u,v)=>{const w=mix(.150,.128,v)*(1-.16*Math.max(0,v-.72)/.28),a=2*u-1,edge=Math.sqrt(Math.max(0,1-Math.max(0,v-.55)**2*2.1*Math.abs(a)**4));return[a*w,mix(1.108,1.292,v)*1-(1-edge)*.09,-.524+.036*v+.055*a*a]};
  const rim=[];for(let k=0;k<=16;k++)rim.push(screen(0,k/16));for(let k=1;k<=18;k++)rim.push(screen(k/18,1));for(let k=15;k>=0;k--)rim.push(screen(1,k/16));for(let k=17;k>=1;k--)rim.push(screen(k/18,0));
  bars.add(tube(rim,.0021,5,{closed:true}),look('#cfd6d2',.12,.6));
  /* what stays with the frame: shield, its chrome edge, hook, floor, front of the seat */
  const leg=(u,v)=>{const a=2*u-1,w=mix(.105,.225,smooth(0,.55,v))*(1-.14*smooth(.75,1,v));return[a*w,mix(.985,.30,v),-.400-.10*(1-a*a)*(.4+.6*v)+.10*v+.05*Math.abs(a)**3]};
  body.add(surf(leg,22,16,{see:[0,1.2,1]}),ivory);shell.add(surf((u,v)=>add(leg(u,v),[0,0,-.006]),22,16,{see:[0,1.2,-3]}),paint);
  const edge=[];for(let k=16;k>=0;k--)edge.push(leg(0,k/16));for(let k=1;k<18;k++)edge.push(leg(k/18,0));for(let k=0;k<=16;k++)edge.push(leg(1,k/16));body.add(tube(edge.map(q=>add(q,[0,0,-.002])),.0058,8),chrome);
  /* the glove box behind the shield: painted case, stitched leather lid, lock; bag hook under it */
  const GB=at(T(0,.800,-.4205),RX(-7*rad));body.add(rbox(.300,.185,.120,.026,5),ivory,GB);const lidM=at(GB,T(0,.004,.0585));body.add(plate(rrect(.262,.146,.024,6),.010,.0040,2),hide,lidM);
  {const o=rrect(.256,.140,.022,6),K=o.length;body.add(surf((u,v)=>{const q=o[Math.round(u*K)%K],r=1-v;return[q[0]*r,q[1]*r,.0051+.0042*(1-r**4)]},K,8,{wrapU:true,see:[0,0,9],uv:(u,v)=>{const q=o[Math.round(u*K)%K];return[q[0]*(1-v),q[1]*(1-v)]}}),hide,lidM)}
  const le=rrect(.243,.127,.018,6).map(([x,y])=>[x,y,.0068]);le.push(le[0]);body.add(stitches(le.flatMap((q,i)=>i?[[0,1,2].map(c=>mix(le[i-1][c],q[c],.5)),q]:[q]),[0,0,1],{size:.0062,gap:.0042,r:.00075}),thread,lidM);
  body.add(lathe([[.0135,0],[.0135,.004],[.0115,.0065],[.0048,.007],null,[.0048,.007],[.0045,.004],[0,.004]],22),chrome,lidM,T(0,.043,.0085),RX(90*rad));
  for(const s of [-1,1])body.add(rbox(.030,.012,.008,.003,2),chrome,lidM,T(s*.085,-.071,.004));
  body.add(tube([[0,.672,-.430],[0,.668,-.385],[0,.640,-.372],[0,.622,-.385]],.0045,9),chrome);body.add(lathe([[.012,0],[.012,.003],[.007,.006],[0,.0065]],16),chrome,T(0,.672,-.434),RX(90*rad));
  /* pressed ribs left and right on the shield */
  for(const s of [-1,1])for(let k=0;k<3;k++){const L=Array.from({length:13},(_,q)=>{const v=.10+q/12*.72,p=leg(.5+s*(.33+.045*k)*(.72+.28*v),v);return add(p,[0,.001,.0022])});body.add(tube(L,t=>.0034*Math.sin(Math.PI*Math.min(1,Math.max(.12,t*1.0)))+.0012,6),ivory)}
  /* ignition lock beside the instruments, pressed line round the dials */
  bars.add(lathe([[.0125,-.004],[.0125,.0035],[.0105,.006],[.0050,.0065],null,[.0050,.0065],[.0046,.003],[0,.003]],22),chrome,T(.0565,1.0475,-.3475),RX(82*rad));bars.add(rbox(.0022,.0075,.0012,.0004,1),dark,T(.0565,1.0475,-.3405));
  body.add(surf((u,v)=>[mix(-.20,.20,u),.292+.004*Math.sin(v*9),mix(-.34,.22,v)],8,8,{see:[0,2,0]}),matte);for(let k=-3;k<=3;k++)body.add(rbox(.012,.008,.42,.003,1),rubber,T(k*.05,.299,-.05));
  body.add(surf((u,v)=>{const a=(u-.5)*Math.PI,r=mix(.10,.155,v);return[Math.sin(a)*r,.78-.05*(1-Math.cos(a))*1.4,mix(.10,.60,v)-.02*Math.cos(a)]},18,8,{see:[0,3,.3]}),look('#8f6242',.5,0,.9));
  /* front mudguard, seen past the shield when looking down */
  shell.add(surf((u,v)=>{const a=(u-.5)*2.5,t=mix(-.62,1.12,v),r=.285;return[Math.sin(a)*.078,.245+Math.cos(t)*r*(.72+.28*Math.cos(a)),-.70-Math.sin(t)*r*(.72+.28*Math.cos(a))]},14,18,{see:[0,2,-.7]}),paint);
  const place=(s,x=.300)=>[s*x,1.338,-.452],stem=s=>{const m=new Model(),p=place(s),f=curve([[s*.163,1.108,-.404],[s*.180,1.175,-.424],[s*.232,1.262,-.452],[s*.281,p[1]-.012,p[2]-.012]]);m.add(tube(Array.from({length:15},(_,k)=>f(k/14)),t=>.0052-.0009*t,9),chrome);m.add(lathe([[.0095,-.010],[.0095,.004],[.0075,.009],[.0055,.0095]],18),chrome,T(s*.163,1.108,-.404));return m};
  const outline=circle(.0535,40),box=()=>{const m=new Model(),K=40,back=curve([[0,.1],[.35,.72],[.8,.96],[1,1]]);m.add(surf((u,v)=>{const q=outline[Math.round(u*K)%K],k=back(v)[1]*1.05;return[q[0]*k,q[1]*k,-.027*(1-v**1.6)]},K,8,{wrapU:true,see:[0,.2,-9]}),chrome);m.add(sweep(rrect(.0052,.0085,.0022,2),outline.map(q=>[q[0]*1.03,q[1]*1.03,0]),{closed:true,up:[0,0,1]}),chrome);return m};
  const on=(M,y)=>at(M,T(0,y,0)),k=.047/100;
  return {bakeName:'scooter',eye:EYE,pivot:.02,lift:1.5,steered:true,dash:[0,1.14,-.36],shadow:{r:.62,at:[0,1.05,-.30]},
    parts:[{name:'body',model:body},{name:'bars',model:bars,on:'bars'},{name:'shell',model:shell,outside:true,on:'bars'},{name:'stem-l',model:stem(-1),outside:true,on:'bars',shift:[.045,0,0]},{name:'stem-r',model:stem(1),outside:true,on:'bars',shift:[-.045,0,0]}],
    faces:[{m:on(DIAL,-.0075),r:.0462,face:'speed'},{m:on(SMALL(-1),-.0070),r:.0218,face:'slope'},{m:on(SMALL(1),-.0070),r:.0218,face:'clock'},{m:at(T(0,1.0395,-.3425),RX(86*rad)),r:.0145,face:'emblem'}],
    live:[{m:on(DIAL,-.0072),z:33*k,w:49*k,h:15.4*k,uv:[2/256,0,184/256,1]}],
    hands:[{id:'speed',m:on(DIAL,-.0074),model:needle(.0375,{w:.0020,cap:.0060})},{id:'slope',m:on(SMALL(-1),-.0072),model:needle(.0165,{w:.0014,cap:.0030})},{id:'hour',m:on(SMALL(1),-.0072),model:needle(.0110,{colour:'ivory',w:.0018,cap:.0022})},{id:'minute',m:on(SMALL(1),-.0062),model:needle(.0165,{colour:'ivory',w:.0013,cap:.0020})}],
    covers:[{m:on(DIAL,.0058),r:.047},{m:on(SMALL(-1),.0058),r:.0225},{m:on(SMALL(1),.0058),r:.0225}],
    lamps:[{at:[0,1.03,-.56],dir:[0,-.05,-1],intensity:210,angle:.50,penumbra:.8,distance:50}],
    shade:{reach:4.6,rings:[],bodies:[[[0,1.50,.20],[0,1.57,.20],.125],[[0,1.27,.27],[0,.92,.42],.185],[[-.20,1.30,.24],[-.33,1.12,.02],.052],[[-.33,1.12,.02],[-.30,1.10,-.36],.045],[[.20,1.30,.24],[.33,1.12,.02],.052],[[.33,1.12,.02],[.30,1.10,-.36],.045],[[0,.92,-.42],[0,.40,-.40],.175],[[-.13,.80,.32],[-.13,.70,-.10],.085],[[.13,.80,.32],[.13,.70,-.10],.085],[[0,.60,.30],[0,.50,.80],.21],[[0,.30,-.30],[0,.30,.40],.14],[[0,.24,-.70],[0,.26,-.70],.215],[[-.35,1.36,-.45],[-.35,1.33,-.45],.05],[[.35,1.36,-.45],[.35,1.33,-.45],.05]]},
    glass:{nu:18,nv:12,fn:screen,tint:1.6,plain:true},
    mirrors:[-1,1].map(s=>({id:s<0?'left':'right',at:place(s),shift:[-s*.045,0,0],see:[s*1.55,1.22,5],wide:1.75,w:.107,h:.107,outline,box:box()})),
    animate({d,dt,hands,live,units,clock,M4,bars}){
      const u=units==='mph'?.621371:1,max=units==='mph'?80:120,go=(h,a,q=8)=>{h.a=h.a===undefined||!dt?a:h.a+(a-h.a)*(1-Math.exp(-dt*q));h.rotation.y=-h.a*rad};
      go(hands.speed,-135+Math.min(1.02,(d.kmh||0)*u/max)*270);go(hands.slope,clamp(d.grade||0,-21,21)/20*105,2.5);const c=((clock%24)+24)%24;hands.hour.rotation.y=-(c%12)*30*rad;hands.minute.rotation.y=-(c%1)*360*rad;
      live.set((d.m||0)/1000*u,'');bars.matrix.copy(M4(steerAt(HEAD,RAKE,clamp(d.wheel||0,-.6,.6))));bars.matrixWorldNeedsUpdate=true
    }}
}
