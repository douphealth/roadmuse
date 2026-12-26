/* The motion of a real journey. createDrive(trip,{facts,road,...}) -> drive; drive.step(dt) once per picture; drive.state for everybody else.
   Speed: limit, bends, slope and vehicle; braking is planned ahead, every change of force is gradual (limited jerk).
   Body: springs for roll, pitch and up-down; the head keeps the horizon calm and looks a little into the bend. See HOOKS.md.
   No DOM and no library here: test/drive.test.mjs runs it in Node. */
const rad=Math.PI/180,G=9.81,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,wrap=a=>((a+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
/* a value that follows its aim without overshoot; w = how quickly (1/s) */
class Follow{constructor(w,v=0){this.w=w;this.v=v;this.s=0}to(aim,dt){const e=Math.exp(-this.w*dt),d=this.v-aim,t=(this.s+this.w*d)*dt;this.s=(this.s-this.w*t)*e;this.v=aim+(d+t)*e;return this.v}set(v){this.v=v;this.s=0}}
/* a sprung mass: frequency in Hz, damping 0..1 */
class Spring{constructor(f,z){this.k=(2*Math.PI*f)**2;this.c=2*z*2*Math.PI*f;this.v=0;this.s=0}to(aim,dt){for(let n=Math.max(1,Math.ceil(dt/.008)),h=dt/n;n--;){this.s+=(this.k*(aim-this.v)-this.c*this.s)*h;this.v+=this.s*h}return this.v}set(v){this.v=v;this.s=0}}
/* smooth noise of a distance: the same bump at the same place */
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)},noise=x=>{const i=Math.floor(x),f=x-i,u=f*f*f*(f*(f*6-15)+10);return mix(hash(i),hash(i+1),u)*2-1};

export const VEHICLES={
  auto:{name:'Car',base:62,top:150,side:3.1,brake:2.3,gain:2.3,jerk:1.7,length:2.27,ratio:14,minimum:3.4},
  motor_scooter:{name:'Scooter',base:46,top:88,side:2.7,brake:2.1,gain:1.9,jerk:1.8,length:1.31,ratio:1,minimum:2.8},
  bicycle:{name:'Bicycle',base:27,top:52,side:2.0,brake:1.7,gain:.75,jerk:1.1,length:1.0,ratio:1,minimum:2.2,watt:165,mass:83}
};
/* how the ground shakes: height in m, waves per metre, sound */
const GROUND={paved_smooth:[.0011,.7],paved:[.0016,.8],paved_rough:[.0042,1.3],compacted:[.0046,1.2],dirt:[.0068,1.0],gravel:[.0062,1.7],path:[.0072,1.1],cobbles:[.0056,3.1]};
const GEARS=[0,3.18,1.89,1.31,1.03,.81],FINAL=4.3,TYRE=.305,rpmOf=(v,g)=>v/(2*Math.PI*TYRE)*60*GEARS[g]*FINAL;

/* flat speed of a cyclist for a slope: power against air, tyres and hill */
function cyclist(grade,P,V){let lo=.8,hi=22;for(let i=0;i<26;i++){const v=(lo+hi)/2,s=grade/100,F=V.mass*G*(s+.0055)+.5*1.2*.37*v*v;(F*v<P)?lo=v:hi=v}return lo}

export function plan(track,mode,{facts=null,left=false}={}){
  const V=VEHICLES[mode]||VEHICLES.auto,L=track.length,step=Math.max(4,L/30000),n=Math.max(8,Math.ceil(L/step)),h=L/n;
  const X=new Float64Array(n+1),Y=new Float64Array(n+1),R=6371008.8*rad,p0=track.coords[0];let lat0=p0[1],lon0=p0[0],ox=0,oy=0,last=p0,kx=Math.cos(lat0*rad);
  for(let i=0;i<=n;i++){const p=track.at(i*h);kx=Math.cos((p[1]+last[1])/2*rad);ox+=(((p[0]-last[0]+540)%360)-180)*R*kx;oy+=(p[1]-last[1])*R;last=p;X[i]=ox;Y[i]=oy}
  const blur=(A,r,times)=>{for(let q=0;q<times;q++){const B=Float64Array.from(A);let s=0,c=0;const w=Math.max(1,Math.round(r/h));for(let i=-w;i<=n;i++){if(i+w<=n){s+=B[i+w];c++}if(i-w-1>=0){s-=B[i-w-1];c--}if(i>=0)A[i]=s/c}}};
  blur(X,6,3);blur(Y,6,3);
  const curve=new Float64Array(n+1),limit=new Float64Array(n+1),grade=new Float64Array(n+1),speed=new Float64Array(n+1),edge=new Int32Array(n+1).fill(-1);
  for(let i=1;i<n;i++){const ax=X[i]-X[i-1],ay=Y[i]-Y[i-1],bx=X[i+1]-X[i],by=Y[i+1]-Y[i],l=(Math.hypot(ax,ay)+Math.hypot(bx,by))/2||1;curve[i]=-Math.atan2(ax*by-ay*bx,ax*bx+ay*by)/l}   // + = to the right
  blur(curve,7,2);
  if(facts?.heights?.length>1){const H=facts.heights,s=facts.step,hh=new Float64Array(n+1);for(let i=0;i<=n;i++){const q=Math.min(H.length-1.001,i*h/s),k=Math.floor(q);hh[i]=mix(H[k],H[k+1],q-k)}blur(hh,30,3);for(let i=0;i<=n;i++){const a=Math.max(0,i-2),b=Math.min(n,i+2);grade[i]=clamp((hh[b]-hh[a])/((b-a)*h)*100,-24,24)}}
  if(facts?.edges)facts.edges.forEach((e,k)=>{for(let i=Math.max(0,Math.ceil(e.from/h));i<=Math.min(n,e.to/h);i++)edge[i]=k});
  for(let i=0;i<=n;i++){
    const e=facts?.edges?.[edge[i]],known=e?.limit||0;let v=known?known*(mode==='auto'?.97:.94):Math.min(V.base,e?.speed?Math.max(24,e.speed*1.05):V.base);
    if(known>V.base*1.35)v=V.base*1.35+(known-V.base*1.35)*.55;
    if(mode==='motor_scooter')v=Math.min(v,known?known:V.base,72-Math.max(0,grade[i])*2.2);
    if(e&&/gravel|dirt|path|compacted/.test(e.surface||''))v=Math.min(v,mode==='auto'?34:mode==='bicycle'?19:27);
    v=Math.min(v,V.top)/3.6;
    if(mode==='bicycle'){const g=grade[i],P=V.watt*(1+clamp(g/10,-.2,.45));v=g<-1?Math.min(46/3.6,cyclist(g,60,V)):cyclist(g,P,V);v=Math.min(v,V.top/3.6)}
    limit[i]=v;v=Math.min(v,Math.sqrt(V.side/Math.max(1e-6,Math.abs(curve[i]))));speed[i]=Math.max(V.minimum,v)
  }
  blur(speed,10,1);speed[n]=0;speed[0]=0;
  for(let i=0;i<=n;i++)speed[i]=Math.min(speed[i],Math.max(V.minimum,Math.sqrt(V.side*1.12/Math.max(1e-6,Math.abs(curve[i])))));
  for(let i=n-1;i>=0;i--)speed[i]=Math.min(speed[i],Math.sqrt(speed[i+1]**2+2*V.brake*(.62+.38*clamp(speed[i+1]/9))*h));
  for(let i=1;i<=n;i++){const v=speed[i-1],a=V.gain*(1-.72*clamp(v*3.6/(V.base*1.7)))*(1-clamp(grade[i],-6,14)*.030);speed[i]=Math.min(speed[i],Math.sqrt(v*v+2*Math.max(.18,a)*h))}
  /* time at each metre, for the clock and "minutes left" */
  const clock=new Float64Array(n+1);for(let i=1;i<=n;i++)clock[i]=clock[i-1]+h/Math.max(.9,(speed[i]+speed[i-1])/2);
  const get=(A,m)=>{const q=clamp(m/h,0,n-1e-6),k=Math.floor(q);return mix(A[k],A[k+1],q-k)};
  return {V,h,n,curve,grade,limit,speed,clock,edge,facts,at:(A,m)=>get(A,m),edgeAt:m=>facts?.edges?.[edge[clamp(Math.round(m/h),0,n)]]||null,
    heading:m=>{const q=clamp(m,h,L-h)/h,k=Math.floor(q);return Math.atan2(X[k+1]-X[k],Y[k+1]-Y[k])},seconds:clock[n]}
}

export function createDrive(trip,{facts=null,road=null,calm=false,left=false,start=0,onArrive=null}={}){
  const mode=trip.mode in VEHICLES?trip.mode:'auto',track=trip.track,L=track.length;let P=plan(track,mode,{facts,left}),V=P.V;
  const bike=mode!=='auto',cycle=mode==='bicycle';
  const roll=new Spring(bike?.9:1.25,bike?1:.62),pitch=new Spring(1.35,.55),heave=new Spring(1.6,.45),yaw=new Follow(2.6),tilt=new Follow(2.2),side=new Follow(3.2),steady=new Follow(1.5),wheel=new Follow(7),flow=new Follow(7),swing=new Follow(3),grade=new Follow(1.6),fast=new Follow(3);
  let cap=Infinity,a=0,phase=0,shift=0,gear=1,rpm=850,manual=false,input={gas:0,brake:0,steer:0},t=0,spin=0,crank=0,bump=0,vel=0;                                 // vel = the speed kept in mind while paused; state.v = the speed one sees
  const s={m:clamp(start,0,L),v:0,kmh:0,a:0,ay:0,wheel:0,steer:0,gear:1,gearName:'1',rpm:850,throttle:0,brake:0,grade:0,heading:0,rate:1,playing:false,manual:false,calm,finished:false,cut:true,surface:'paved',ground:1,tunnel:false,bridge:false,limit:0,seconds:0,left:P.seconds,lean:0,spin:0,crank:0,cadence:0,pedalling:false,street:'',
    pose:{heading:0,pitch:0,bank:0},body:{roll:0,pitch:0,heave:0},head:{x:0,y:0,z:0,yaw:0,pitch:0,roll:0}};
  const settle=()=>{roll.set(0);pitch.set(0);heave.set(0);yaw.set(0);tilt.set(0);side.set(0);steady.set(0);a=0;grade.set(P.at(P.grade,s.m))};
  function here(m){ // the road under the wheels: from the world if it is there, else from the route itself
    if(road){const r=road.at(m);return {x:r.x,y:r.y,z:r.z,heading:r.heading||0,pitch:r.pitch||0,bank:r.bank||0,curve:r.curve??P.at(P.curve,m),tunnel:!!r.tunnel,bridge:!!r.bridge}}
    return {heading:P.heading(m),pitch:Math.atan(P.at(P.grade,m)/100),bank:0,curve:P.at(P.curve,m),tunnel:!!P.edgeAt(m)?.tunnel,bridge:!!P.edgeAt(m)?.bridge}
  }
  settle();
  const api={state:s,plan:P,vehicle:V,
    play(){if(s.finished)api.seek(0);s.playing=true},pause(){s.playing=false},toggle(){s.playing?api.pause():api.play();return s.playing},
    rate(r){s.rate=clamp(r,.25,8);return s.rate},
    /* metres of road for each second one would drive here if nothing held one up */
    get wish(){return P.at(P.speed,s.m)*s.rate},
    /* no faster than x metres of road for each second, because what one sees is not there yet. It is reached gently, as with the foot off the pedal */
    hold(x){cap=x>0?x:Infinity},calm(on){s.calm=!!on},
    /* "you drive": gas and brake 0..1 from keys or touch; steering follows the road */
    drive(on){manual=s.manual=!!on;input={gas:0,brake:0}},input(i){Object.assign(input,i)},
    /* soft: it sets off slowly at the new place */
    seek(m,soft=false){s.m=clamp(m,0,L);s.finished=false;s.cut=true;vel=s.m<2?0:P.at(P.speed,s.m)*.92;if(soft)vel=Math.min(vel,3.2);s.v=s.playing?vel:0;s.kmh=s.v*3.6;s.seconds=P.at(P.clock,s.m);settle();here(s.m)},
    facts(f){P=api.plan=plan(track,mode,{facts:f,left});V=P.V},
    step(dt){
      dt=clamp(dt,0,.1);s.cut=false;const run=flow.to(s.playing?1:0,dt),calmK=s.calm?.28:1,live=run>.02?run:0;t+=dt*live;
      const E=P.edgeAt(s.m);
      if(live){
        const v=vel,g=P.at(P.grade,s.m);let aim,want;
        if(manual&&!s.finished){
          const top=V.top/3.6,safe=Math.sqrt(V.side*1.55/Math.max(1e-5,Math.max(...[0,.5,1,1.6].map(q=>Math.abs(P.at(P.curve,s.m+v*q+2)))))),drag=.05+.0011*v*v+g/100*G*(mode==='auto'?.5:.8);
          want=input.gas*V.gain*1.25*(1-.8*clamp(v/top))-input.brake*V.brake*2.1-(input.gas?0:drag);if(v>safe)want=Math.min(want,-(v-safe)*1.6);
          const stop=v*v/(2*Math.max(1,L-s.m-1));if(stop>1.2)want=Math.min(want,-stop);aim=v+want
        }else{
          aim=P.at(P.speed,s.m+v*.55+.9);want=(aim-v)*1.35;
          const far=P.at(P.speed,s.m+v*1.6+2);if(far<v-1)want=Math.min(want,(far-v)*.62);              // foot off early, long before the bend
        }
        if(cap<Infinity){const slow=Math.max(V.minimum*.8,cap/s.rate);want=Math.min(want,clamp((slow-v)*.7,-V.brake*.55,V.gain))}
        want=clamp(want,-V.brake*(manual?2.2:1.45),V.gain*1.3);
        const J=V.jerk*(manual?2.6:1)*(want<a?1.45:1)*dt;a+=clamp(want-a,-J,J);
        if(v<1.2&&!manual&&s.m<L-3&&a<.35)a=mix(a,.35+V.gain*.3,.05);
        vel=Math.max(0,v+a*dt*live);if(vel===0&&a<0)a=0;
        const dm=(v+vel)/2*dt*live;s.m+=dm*s.rate;phase+=dm;s.seconds+=dt*live*s.rate;spin+=dm/(cycle?.336:mode==='auto'?TYRE:.23);
        if(s.m>=L-.6||(s.m>L-4&&vel<.25)){s.m=Math.min(L,Math.max(s.m,L-.6));s.finished=true;s.playing=false;vel=0;a=0;onArrive?.()}
      }
      /* the road and what it does to the vehicle */
      const r=here(s.m),v=s.v=vel*live,k=r.curve,ay=v*v*k;                                                  // + = pushed to the left in a right bend
      const slope=grade.to(P.facts?.heights?.length?P.at(P.grade,s.m):Math.tan(r.pitch)*100,dt);          // the slope shown is that of the map heights, not of a dent in the 3D road
      const sf=GROUND[E?.surface]||GROUND.paved,amp=sf[0]*(cycle?1.5:bike?1.25:1)*clamp(v/7,0,1.25)*(s.calm?.25:1);
      bump=(noise(phase*sf[1])*.62+noise(phase*sf[1]*2.7+40)*.38)*amp;const slow=noise(phase*.085+9)*.0055*clamp(v/12)*calmK;
      let R=0,Pt=0,sway=0;
      if(!bike){R=roll.to(clamp(-ay*.42*rad,-2.6*rad,2.6*rad)*(s.calm?.35:1)+noise(phase*.11+70)*.16*rad*clamp(v/10)*calmK,dt||1e-4);Pt=pitch.to(clamp(a*live*.42*rad,-1.6*rad,1.4*rad)*(s.calm?.35:1)-(noise((phase+1.2)*sf[1]*.5)-noise((phase-1.2)*sf[1]*.5))*amp*.22,dt||1e-4)}
      else{
        const lean=clamp(Math.atan(ay/G),-34*rad,34*rad);
        /* standing up and rocking on a climb; the frame moves under a quiet head */
        const push=cycle&&s.pedalling?clamp((slope-3.5)/6)*clamp(v/1.6):0;
        const rock=swing.to(cycle&&s.pedalling&&live?(.35+2.3*push)*(s.calm?.3:1):0,dt)*Math.sin(crank)*rad;
        sway=rock;R=roll.to(lean*(s.calm?.45:1),dt||1e-4)+rock+noise(phase*.16+70)*.35*rad*clamp(3/(v+1.5))*clamp(v)*calmK;
        Pt=pitch.to(clamp(a*live*.35*rad,-1*rad,.8*rad)*(s.calm?.3:1),dt||1e-4)
      }
      const H=heave.to(bump+slow,dt||1e-4);
      s.body.roll=R;s.body.pitch=Pt;s.body.heave=H;s.lean=bike?R:0;
      /* the head: keeps level, looks where the road goes, leans against the push */
      const far=clamp(v*1.55,9,46),f=here(Math.min(L,s.m+far));let turn=wrap(f.heading-r.heading)*.5,rise=(f.pitch-r.pitch)*.42;
      if(f.x!==undefined){const dx=f.x-r.x,dz=f.z-r.z,d=Math.hypot(dx,dz);if(d>1){turn=wrap(Math.atan2(dx,-dz)-r.heading);rise=(Math.atan2(f.y-r.y,d)-r.pitch)*.42}}
      const most=(s.calm?7:17)*rad;yaw.to(most*Math.tanh(turn*.62/most),dt);tilt.to(clamp(rise,-5*rad,5*rad)*(s.calm?.6:1),dt);
      side.to(clamp(-ay*.0052,-.03,.03)*(bike?.2:1)*calmK,dt);
      const hold=s.calm?.92:bike?.58:.72;
      s.head.yaw=yaw.v;s.head.roll=-(R-sway+r.bank*.55)*hold-sway*.93+clamp(ay*.12*rad,-.7*rad,.7*rad)*(bike?0:calmK);
      s.head.pitch=tilt.v-Pt*.7;s.head.x=side.v;s.head.y=-H*.55+(cycle&&s.pedalling?Math.abs(Math.sin(crank))*.006*calmK*clamp(slope/5,.25,1):0);s.head.z=steady.to(clamp(-a*live*.010,-.022,.022)*calmK,dt);
      /* wheel: the angle the bend needs, with the small corrections of a hand */
      const steer=Math.atan(V.length*k*(1+(bike?0:.0016*v*v)));wheel.to(steer*V.ratio+(bike?noise(phase*.21)*.008:noise(phase*.045+20)*.035+noise(phase*.17)*.012)*clamp(v/5),dt);
      s.wheel=wheel.v;s.steer=wheel.v/V.ratio;
      /* engine, gears, pedals */
      s.throttle=live?clamp((a+.07+.0009*v*v+slope/100*G*.55)/(V.gain*.85)):0;s.brake=live?clamp((-a-.35)/V.brake):s.v<.1?1:0;
      if(mode==='auto'){
        shift=Math.max(0,shift-dt);
        if(!shift&&live){const up=mix(2500,4300,s.throttle),down=mix(1250,2150,s.throttle);let q=gear;if(rpmOf(v,gear)>up&&gear<5)q++;else if(gear>1&&rpmOf(v,gear)<down&&rpmOf(v,gear-1)<mix(3000,4700,s.throttle))q--;if(q!==gear){gear=q;shift=.34}}
        const true_=Math.max(v<.6?830+Math.sin(t*3)*14:Math.max(950,rpmOf(v,gear)*(v<3?1.12:1)),0);rpm+=(true_*(shift>.1?.985:1)-rpm)*(1-Math.exp(-dt*(shift?9:14)));
        s.gear=gear;s.gearName=v<.25&&!s.playing?'N':String(gear);if(shift>.08)s.throttle*=.12
      }else if(mode==='motor_scooter'){const true_=v<.8?1650+Math.sin(t*4)*25:mix(3900,6900,clamp(s.throttle*.75+v/42));rpm+=(true_-rpm)*(1-Math.exp(-dt*3.2));s.gear=1;s.gearName=''}
      else{
        const want=live&&(manual?input.gas>0:slope>-2.2&&a>-.25&&v*3.6<43);s.pedalling=want;const cad=want?clamp(v/(2*Math.PI*.336)*60/clamp(v*3.6/ (slope>5?17:9.5),.62,4.3),46,96):0;
        s.cadence+=(cad-s.cadence)*(1-Math.exp(-dt*(want?2:5)));crank+=s.cadence/60*2*Math.PI*dt*live;s.crank=crank;rpm=0
      }
      s.rpm=rpm;s.spin=spin;s.a=a*live;s.ay=ay;s.kmh=v*3.6;s.grade=slope;s.heading=((r.heading/rad)%360+360)%360;s.pose=r;s.tunnel=r.tunnel;s.bridge=r.bridge;s.surface=E?.surface||'paved';s.ground=sf[0]/.0016;s.limit=E?.limit||0;s.street=E?.name||'';s.left=Math.max(0,P.seconds-P.at(P.clock,s.m));
      return s
    }
  };
  return api
}
