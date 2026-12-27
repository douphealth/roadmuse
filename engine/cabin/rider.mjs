/* The rider's gloved hands and sleeves for scooter and bicycle: a right hand round a bar that runs along x (thumb at the inner end).
   Frame: origin in the middle of the grip, x to the outer end, y up, z towards the rider. Mirror it with S(-1,1,1) for the left hand. */
import {look,sweep,tube,stitches,curve,circle,lathe,surf,T,RX,RY,RZ,at,add,sc,norm,mix,rad,smooth,rrect} from './model.mjs';
export const glove=look('#8c5b38',.50,0,.75),gloveDark=look('#5e3b24',.58,0,.75),sleeve=look('#2f3a3c',.94,0,.10),knit=look('#23292a',.98,0,.25),thread=look('#d8bd92',.8),snap=look('#d9d4ca',.2,1);
const pol=(a,r)=>[-Math.cos(a*rad)*-1*r,Math.sin(a*rad)*r];            // angle from the rider's side over the top to the front
export function hand(m,M,{grip=.0175,elbow=[.07,-.115,.30],jacket=sleeve}={}){
  const put=(s,l,...q)=>m.add(s,l,M,...q);
  /* four fingers: over the top, down the front, tips under the grip */
  const F=[[-.0315,.0098,1],[-.0105,.0102,1.05],[.0105,.0099,1],[.0305,.0088,.9]];
  F.forEach(([x,r,k],i)=>{
    const R=grip+r,p=[[70,R+.020],[98,R+.0155],[128,R+.010],[160,R+.0035],[196,R+.0012],[234,R+.0004],[270,R],[300,R]].map(([a,q])=>{const [z,y]=pol(a,q);return[x*(1+(a-70)*-.0002)+(i-1.5)*.0008,y,z]}),f=curve(p);
    const w=t=>r*(1.05-.16*t+.07*Math.exp(-(((t-.40)/.07)**2))+.06*Math.exp(-(((t-.70)/.06)**2)))*(t>.93?Math.sqrt(Math.max(.05,1-((t-.93)/.075)**2)):1);
    put(tube(Array.from({length:19},(_,q)=>f(q/18)),w,9),glove);
    /* seam between the fingers and folds at the joints */
    for(const t of [.40,.70]){const c=f(t),d=f(t+.03),n=norm(add(d,sc(c,-1)));put(tube(Array.from({length:7},(_,q)=>{const a=(q/6-.5)*2.2,up=norm([0,c[1],c[2]]);return add(c,add(sc(up,Math.cos(a)*w(t)*1.0),[Math.sin(a)*w(t)*1.0,0,0]))}),.0006,4),gloveDark)}
  });
  /* back of the hand to the wrist, then cuff and sleeve */
  const [kz,ky]=pol(84,grip+.024),W=[.002,.026,.092],back=curve([[-.001,ky-.006,kz-.012],[-.001,ky-.0015,kz+.012],[0,ky+.0015,kz+.040],W,[.004,.020,.118]]);
  const wide=t=>[mix(.0425,.0290,smooth(.25,.95,t))*(t<.06?.86+t*2.3:1),mix(.0125,.0205,smooth(0,.9,t))*(t<.06?.7+t*5:1)];
  put(sweep(circle(1,18),Array.from({length:15},(_,k)=>back(k/14)),{up:[0,1,0],scale:wide}),glove);
  /* three raised seams on the back, as on driving gloves */
  for(const x of [-.021,0,.021]){const L=Array.from({length:12},(_,k)=>{const t=.10+k/11*.52,c=back(t),w=wide(t);return[c[0]+x*w[0]/.0425,c[1]+w[1]*Math.sqrt(1-(x/.0425)**2)*1.0+.0002,c[2]]});put(tube(L,.0010,5),gloveDark);put(stitches(L.map(q=>add(q,[.0024,0,0])),[0,1,0],{size:.0036,gap:.0024,r:.0005}),thread)}
  /* thumb along the inside, under the bar */
  const th=curve([[-.026,.030,.062],[-.044,.021,.040],[-.0515,.007,.018],[-.050,-.008,.000],[-.045,-.019,-.012]]);
  put(tube(Array.from({length:14},(_,k)=>th(k/13)),t=>.0128*(1-.22*t)*(t>.9?Math.sqrt(Math.max(.06,1-((t-.9)/.105)**2)):t<.1?.7+3*t:1),10),glove);
  /* strap with a press stud, cuff, sleeve with folds */
  const c0=[.003,.0225,.103];put(sweep(circle(1,20),[[.002,.0245,.094],[.003,.0225,.103],[.0036,.021,.112]],{up:[0,1,0],scale:t=>[.0318+.001*Math.sin(t*3),.0232+.001*Math.sin(t*3)]}),gloveDark);
  put(lathe([[.0052,0],[.0050,.0012],[.0035,.0022],[0,.0025]],14),snap,T(.012,.0452,.102),RX(-8*rad));
  const E=elbow,arm=curve([[.0036,.021,.108],[mix(.004,E[0],.18),mix(.021,E[1],.16),mix(.108,E[2],.2)],[mix(.004,E[0],.55),mix(.021,E[1],.5),mix(.108,E[2],.58)],E]);
  put(sweep(circle(1,20),Array.from({length:4},(_,k)=>arm(k*.045)),{up:[0,1,0],scale:t=>[.0345+.002*Math.sin(t*9),.027+.002*Math.sin(t*9)]}),knit);
  const S=surf((u,v)=>{const t=.10+.9*v,c=arm(t),d=norm(add(arm(Math.min(1,t+.02)),sc(arm(t-.02),-1))),s=norm([d[2],0,-d[0]]),n=norm([d[1]*s[2]-d[2]*s[1],d[2]*s[0]-d[0]*s[2],d[0]*s[1]-d[1]*s[0]]),a=u*2*Math.PI;
    const fold=1+.045*Math.sin(v*34+Math.sin(a*2)*1.7)*(1-v*.45)+.03*Math.sin(v*13+a),r=mix(.0375,.058,smooth(0,1,v))*fold;return add(c,add(sc(s,Math.cos(a)*r),sc(n,Math.sin(a)*r*.86)))},24,26,{wrapU:true,see:null});
  /* outwards */
  const p=S.p,q=S.n,mid=arm(.55);let g=0;for(let k=0;k<p.length;k+=3)g+=(p[k]-mid[0])*q[k]+(p[k+1]-mid[1])*q[k+1];if(g<0){for(let k=0;k<q.length;k++)q[k]=-q[k];for(let k=0;k<S.i.length;k+=3){const w=S.i[k+1];S.i[k+1]=S.i[k+2];S.i[k+2]=w}}
  put(S,jacket)
}
