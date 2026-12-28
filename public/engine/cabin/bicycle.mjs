/* The road bicycle: drop bar in stitched leather tape, hoods and levers, cables, stem, bell, computer, fork and a front wheel that turns.
   Hands on the tops of the bar. Metres, as in car.mjs. */
import {Model,look,surf,sweep,tube,rbox,rrect,lathe,plate,stitches,curve,rounded,circle,I,T,S,RX,RY,RZ,at,add,sc,sub,cross,norm,len,mix,clamp,rad} from './model.mjs';
import {hand} from './rider.mjs';
import {steerAt} from './scooter.mjs';
import {shownTurn} from '../real/chain.mjs';
const paint={...look('#d65a10',.13),c:[.68,.138,.0035]},chrome=look('#e6e3dd',.09,1),alloy=look('#cbc8c2',.24,1),satin=look('#a9a6a0',.36,1),black=look('#161514',.42),rubber=look('#211e1c',.74,0,.5),tape=look('#8a5836',.58,0,.8),tapeDark=look('#3f2616',.8),thread=look('#e0c69a',.8),
  tyre=look('#191817',.86,0,.2),wall=look('#a9824f',.8,0,.2),steel=look('#d7d5d0',.16,1),brass=look('#c79a4a',.18,1),dark=look('#0a0a0a',.8);
const EYE=[0,1.475,.075],HEAD=[0,.96,-.385],RAKE=17*rad,WHEEL=[0,.336,-.835],SCREEN=at(T(0,1.0855,-.5205),RX(-62*rad));
export function buildBicycle(){
  const bars=new Model(),body=new Model(),shell=new Model(),wheel=new Model();
  /* half of the bar: tops, bend, hood place, drop */
  const line=rounded([[.0,1.050,-.462],[.165,1.050,-.462],[.209,1.047,-.515],[.211,1.022,-.572],[.214,.944,-.566],[.216,.912,-.500],[.217,.914,-.420]],[0,.045,.045,.05,.05,.05,0],7),L=[0];for(let k=1;k<line.length;k++)L.push(L[k-1]+len(sub(line[k],line[k-1])));
  const pos=s=>{s=clamp(s,0,L.at(-1)-1e-6);let k=0;while(L[k+1]<s)k++;const t=(s-L[k])/(L[k+1]-L[k]);return[0,1,2].map(q=>mix(line[k][q],line[k+1][q],t))},all=L.at(-1);
  for(const s of [-1,1]){
    const X=S(s,1,1),p=(a,b,n)=>Array.from({length:n},(_,k)=>pos(mix(a,b,k/(n-1))));
    bars.add(tube(p(0,.05,6),t=>.0159-.0020*t,14),alloy,X);bars.add(tube(p(.045,all,54),.0157,12),tape,X);
    /* turns of the tape */
    const N=560,h=Array.from({length:N},(_,k)=>{const q=.052+(all-.057)*k/(N-1),c=pos(q),d=norm(sub(pos(q+.004),pos(q-.004))),u=norm(cross(d,[0,.3,1])),w=cross(d,u),a=k/N*2*Math.PI*30;return add(c,add(sc(u,Math.cos(a)*.0158),sc(w,Math.sin(a)*.0158)))});bars.add(tube(h,.00055,3,{caps:false}),tapeDark,X);
    bars.add(tube(p(.043,.055,4),.0166,14),black,X);bars.add(lathe([[.0165,0],[.0165,.003],[.012,.007],[0,.008]],18),black,X,T(...pos(all)),RX(95*rad));
    /* hood, lever, cable */
    const hd=curve([[.2085,1.043,-.522],[.2095,1.056,-.556],[.210,1.072,-.590],[.2105,1.096,-.622],[.2105,1.113,-.634]]);
    bars.add(sweep(circle(1,16),Array.from({length:19},(_,k)=>hd(k/18)),{up:[0,1,.4],scale:t=>{const e=t>.9?Math.sqrt(Math.max(.03,1-((t-.9)/.104)**2)):1;return[(.0178-.0035*Math.sin(t*3)+.001*t)*e,(.0215-.006*t+.003*Math.sin(t*6))*e]}}),rubber,X);
    const lv=curve([[.2105,1.082,-.634],[.2115,1.048,-.655],[.2135,.998,-.652],[.218,.945,-.625],[.224,.912,-.600]]);
    bars.add(sweep(rrect(2,2,.9,4).map(([x,y])=>[x*.5,y*.5]),Array.from({length:19},(_,k)=>lv(k/18)),{up:[0,.2,1],scale:t=>[.0125+.005*Math.sin(t*3.1),.0072]}),alloy,X);bars.add(lathe([[.0052,-.0145],[.0052,.0145],[.0035,.0155]],12),chrome,X,T(.2105,1.077,-.622),RZ(90*rad));
    const cb=curve([[.203,1.070,-.606],[.150,1.092,-.628],[.075,1.060,-.622],[.026,.985,-.560],[.012,.905,-.505]]);bars.add(tube(Array.from({length:23},(_,k)=>cb(k/22)),.0025,7),black,X);
    hand(bars,at(X,T(.112,1.050,-.462),RY(-5*rad),RX(6*rad)),{grip:.0165,elbow:[.115,-.075,.33]})
  }
  /* stem, bolts, spacer, computer mount and case, bell */
  bars.add(sweep(rrect(.036,.040,.014,4),[[0,1.020,-.360],[0,1.031,-.400],[0,1.046,-.448]],{up:[0,1,0],scale:t=>1-.10*Math.sin(t*3.1)}),alloy);bars.add(lathe([[.0235,-.023],[.0235,.023]].map(q=>q),28),alloy,T(0,1.050,-.462),RZ(90*rad));
  bars.add(plate(rrect(.046,.046,.012,4),.012,.003,2),alloy,T(0,1.049,-.4845),RX(4*rad));for(const [x,y] of [[-.016,.016],[.016,.016],[-.016,-.016],[.016,-.016]])bars.add(lathe([[.0042,0],[.0042,.003],[.0032,.004],null,[.002,.004],[.002,.002],[0,.002]],10),steel,T(x,1.049+y,-.4905),RX(-90*rad));
  bars.add(lathe([[.0205,-.055],[.0205,-.012],null,[.0195,-.012],[.0195,.0],null,[.0205,0],[.0205,.018],[.0185,.0215],[.0150,.0226],[0,.0226]],26),satin,T(0,1.022,-.352),RX(-RAKE));
  bars.add(tube(rounded([[.026,1.050,-.470],[.026,1.066,-.500],[.012,1.072,-.520],[0,1.0735,-.522]],.012,3),.0048,8),black);
  bars.add(plate(rrect(.0555,.0835,.010,5),.0145,.0038,3),black,SCREEN,T(0,0,-.0010));bars.add(plate(rrect(.0505,.0705,.004,3),.0016,.0005,1),dark,SCREEN,T(0,.003,.0062));
  for(const s of [-1,1])bars.add(rbox(.0035,.014,.006,.0014,2),satin,SCREEN,T(s*.0285,-.012,-.001));
  const B=at(T(-.052,1.0785,-.462),RX(12*rad));bars.add(lathe([[.0215,.000],[.0208,.0058],[.0178,.0115],[.0125,.0158],[.0055,.0180],[0,.0184]],30),brass,B);bars.add(lathe([[.0035,.018],[.0033,.0205],[0,.021]],12),chrome,B);bars.add(rbox(.012,.016,.012,.003,2),black,T(-.052,1.070,-.462));bars.add(tube([[-.071,1.080,-.455],[-.078,1.081,-.447],[-.082,1.083,-.437]],.0019,6),chrome);
  /* a small lamp under the computer */
  bars.add(lathe([[0,-.030],[.0105,-.028],[.0125,-.020],[.0125,.012],[.0155,.022],[.0155,.028]],22),black,T(0,1.0475,-.545),RX(-86*rad));bars.add(lathe([[.0140,.0275],[.009,.0305],[0,.0315]],18),look('#e8eef0',.08,.4),T(0,1.0475,-.545),RX(-86*rad));bars.add(tube([[.018,1.052,-.482],[.012,1.052,-.505],[0,1.051,-.525]],.0042,8),black);
  /* fork, brake, frame */
  for(const s of [-1,1]){const f=curve([[s*.030,.735,-.605],[s*.047,.62,-.665],[s*.051,.45,-.745],[s*.050,.336,-.835]]);shell.add(sweep(circle(1,14),Array.from({length:17},(_,k)=>f(k/16)),{up:[0,.3,1],scale:t=>[.0105-.002*t,.0165-.007*t]}),paint)}
  shell.add(tube([[-.036,.728,-.606],[0,.742,-.600],[.036,.728,-.606]],.0185,14),paint);
  bars.add(tube(rounded([[-.030,.685,-.655],[-.040,.735,-.652],[0,.765,-.640],[.040,.735,-.652],[.030,.685,-.655]],.03,5),.0072,8),alloy);bars.add(lathe([[.0075,0],[.0075,.008],[.005,.010],[0,.0105]],14),steel,T(0,.752,-.648),RX(-90*rad));
  const FR=new Model();FR.add(tube([[0,.985,-.366],[0,.80,-.4225]],.0205,18),paint);FR.add(tube([[0,.955,-.372],[0,.945,-.10],[0,.932,.24]],t=>.0172,16),paint);FR.add(tube([[0,.835,-.405],[0,.62,-.20],[0,.36,.06]],.0195,16),paint);FR.add(lathe([[.0225,-.006],[.0232,0],[.0225,.006]],22),chrome,T(0,.982,-.367),RX(-RAKE));
  const c=curve([[.012,.905,-.505],[.010,.86,-.45],[.016,.94,-.36],[.012,.962,-.30],[.010,.963,.1]]);FR.add(tube(Array.from({length:21},(_,k)=>c(k/20)),.0024,6),black);
  /* front wheel, in its own frame round the axle (x) */
  const ring=(R,n)=>Array.from({length:n},(_,k)=>{const a=k/n*2*Math.PI;return[0,Math.cos(a)*R,Math.sin(a)*R]});
  wheel.add(sweep(circle(1,12),ring(.3235,64),{closed:true,up:t=>[0,Math.cos(t*2*Math.PI),Math.sin(t*2*Math.PI)],scale:()=>[.0128,.0125]}),tyre);
  for(const s of [-1,1])wheel.add(sweep(circle(1,8),ring(.3180,64).map(q=>[s*.0072,q[1],q[2]]),{closed:true,up:t=>[0,Math.cos(t*2*Math.PI),Math.sin(t*2*Math.PI)],scale:()=>[.0056,.0060]}),wall);
  wheel.add(sweep(rrect(.0205,.017,.004,2),ring(.3035,64),{closed:true,up:t=>[0,Math.cos(t*2*Math.PI),Math.sin(t*2*Math.PI)]}),alloy);
  for(let k=0;k<28;k++){const a=k/28*2*Math.PI,s=k%2?1:-1,b=a+(k%4<2?.42:-.42);wheel.add(tube([[s*.030,Math.cos(b)*.019,Math.sin(b)*.019],[s*.001,Math.cos(a)*.297,Math.sin(a)*.297]],.00095,4,{caps:false}),steel);wheel.add(tube([[s*.0024,Math.cos(a)*.283,Math.sin(a)*.283],[s*.001,Math.cos(a)*.297,Math.sin(a)*.297]],.0021,5),alloy)}
  wheel.add(lathe([[.009,-.048],[.012,-.044],[.012,-.034],[.0215,-.033],[.0215,-.029],[.010,-.026],[.0092,0],[.010,.026],[.0215,.029],[.0215,.033],[.012,.034],[.012,.044],[.009,.048]],22),alloy,RZ(90*rad));wheel.add(tube([[0,.297,.006],[0,.268,.006]],.0032,7),black);
  const wm=T(...WHEEL);let rolled=null,rolling=0;
  return {bakeName:'bicycle',eye:EYE,pivot:.01,lift:1.45,steered:true,dash:[0,1.12,-.49],shadow:{r:.62,at:[0,.98,-.42]},
    parts:[{name:'body',model:body},{name:'frame',model:FR,outside:true},{name:'bars',model:bars,on:'bars'},{name:'shell',model:shell,outside:true,on:'bars'},{name:'wheel',model:wheel,m:wm,on:'bars'}].filter(p=>p.model.vertices),
    lamps:[{at:[0,1.045,-.58],dir:[0,-.085,-1],intensity:70,angle:.42,penumbra:.9,distance:28}],
    shade:{reach:4.4,rings:[[0,.336,-.835],[0,.336,.165]],bodies:[[[0,1.50,.04],[0,1.57,.09],.115],[[0,1.27,.14],[0,1.02,.42],.165],[[-.19,1.27,.12],[-.13,1.07,-.42],.045],[[.19,1.27,.12],[.13,1.07,-.42],.045],[[-.10,.98,.42],[-.10,.72,.02],.075],[[-.10,.72,.02],[-.10,.26,.10],.050],[[.10,.98,.42],[.10,.60,.12],.075],[[.10,.60,.12],[.10,.12,.08],.050],[[0,.94,-.38],[0,.92,.24],.022],[[0,.86,-.40],[0,.28,.02],.026],[[0,.90,.22],[0,.28,.02],.022],[[0,1.0,-.36],[0,.34,-.83],.022],[[-.21,1.0,-.52],[.21,1.0,-.52],.040]]},
    faces:[{m:at(T(0,1.022,-.352),RX(-RAKE),T(0,.0229,0)),r:.0142,face:'emblem'}],live:[{m:at(SCREEN,T(0,.003,.0072),RX(90*rad)),w:.0478,h:.0660,uv:[0,0,1,1]}],hands:[],covers:[{m:at(SCREEN,T(0,.003,.0078),RX(90*rad)),w:.0500,h:.0700,uv:[0,0,1,1]}],mirrors:[],
    animate({d,meshes,live,night,M4,bars,units}){
      const u=units==='mph'?.621371:1;live.set({speed:(d.kmh||0)*u,grade:Math.round(d.grade||0),km:(d.m||0)/1000*u,cadence:Math.round((d.cadence||0)/2)*2,climb:0,units},night);
      bars.matrix.copy(M4(steerAt(HEAD,RAKE,clamp(d.wheel||0,-.6,.6))));bars.matrixWorldNeedsUpdate=true;
      const now=d.spin||0;if(rolled!=null)rolling=(rolling+shownTurn(now-rolled,2*Math.PI/28))%(2*Math.PI);rolled=now;meshes.wheel.matrix.copy(M4(at(wm,RX(-rolling))));meshes.wheel.matrixWorldNeedsUpdate=true
    }}
}
