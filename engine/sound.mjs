/* The sound of the journey, all made in code: engine, tyres, wind, freewheel and chain, tunnel echo, birds, crickets and sea.
   Off until asked: call createSound from a click. -> {update(state,dt), place({sea,birds,crickets}), volume(0..1), inside(bool), close()}
   update takes drive.state. test/sound.html draws the spectrum and measures the loudness. */
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

/* one long loop of dry combustion pulses; the pipes are filters behind it, so that the tone stays that of the same car at every speed */
function engineLoop(ctx,{cylinders,rpm,cycles,uneven}){
  const sr=ctx.sampleRate,cycle=120/rpm,n=Math.round(cycle*cycles*sr),b=ctx.createBuffer(1,n,sr),a=b.getChannelData(0),amp=Array.from({length:cylinders},()=>1-uneven*rnd()),lag=Array.from({length:cylinders},()=>(rnd()-.5)*uneven*.10);
  for(let c=0;c<cycles;c++)for(let k=0;k<cylinders;k++){
    const t0=(c+(k+lag[k])/cylinders)*cycle,g=amp[k]*(.93+rnd()*.14),w=cycle/cylinders,i0=Math.round(t0*sr),len=Math.round(w*1.5*sr);let last=0;
    for(let i=0;i<len;i++){const t=i/sr,p=Math.exp(-t/(w*.16))*(1-Math.exp(-t/(w*.018)));last+=(rnd()*2-1-last)*.55;const s=g*(p*1.35-.42*Math.exp(-t/(w*.42))*(1-Math.exp(-t/(w*.05))))+last*.20*Math.exp(-t/(w*.10));a[((i0+i)%n+n)%n]+=s}
  }
  let m=0,top=0;for(const v of a)m+=v/n;for(let i=0;i<n;i++){a[i]-=m;top=Math.max(top,Math.abs(a[i]))}for(let i=0;i<n;i++)a[i]/=top;return b
}
function noise(ctx,seconds,kind){
  const n=Math.round(ctx.sampleRate*seconds),b=ctx.createBuffer(1,n,ctx.sampleRate),a=b.getChannelData(0);let p=[0,0,0],q=0;
  for(let i=0;i<n;i++){const w=rnd()*2-1;if(kind==='pink'){p[0]=.997*p[0]+w*.029;p[1]=.985*p[1]+w*.032;p[2]=.95*p[2]+w*.048;a[i]=(p[0]+p[1]+p[2]+w*.015)*2.2}else if(kind==='brown'){q=(q+w*.02)/1.02;a[i]=q*3.4}else a[i]=w}
  const f=Math.round(ctx.sampleRate*.08);for(let i=0;i<f;i++){const t=i/f;a[i]=a[i]*Math.sqrt(t)+a[n-f+i]*Math.sqrt(1-t)}   // no seam in the loop
  return {b,end:(n-f)/ctx.sampleRate}
}
/* short ticks: gravel under the tyre, pawls of a freewheel */
function ticks(ctx,seconds,count,{even=false,tone=2600,decay=.0016}={}){
  const sr=ctx.sampleRate,n=Math.round(seconds*sr),b=ctx.createBuffer(1,n,sr),a=b.getChannelData(0);
  for(let k=0;k<count;k++){const t=even?(k+(rnd()-.5)*.03)/count*seconds:rnd()*seconds,g=even?.75+rnd()*.25:rnd()**3,f=tone*(even?.97+rnd()*.06:.45+rnd()),d=decay*(even?1:.6+rnd()*1.6),o=Math.round(t*sr);for(let i=0;i<d*7*sr;i++){const q=i/sr;a[(o+i+n)%n]+=g*Math.exp(-q/d)*(Math.sin(2*Math.PI*f*q)*.7+(rnd()*2-1)*.5)}}
  return b
}
export async function createSound({mode='auto',context=null,volume=.8}={}){
  const ctx=context||new (globalThis.AudioContext||globalThis.webkitAudioContext)();if(ctx.state==='suspended'&&!context)await ctx.resume().catch(()=>{});
  const G=(v=0,to)=>{const g=ctx.createGain();g.gain.value=v;if(to)g.connect(to);return g},F=(type,f,q,to,gain)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;if(q!=null)b.Q.value=q;if(gain!=null)b.gain.value=gain;if(to)b.connect(to);return b};
  const loop=(b,to,end)=>{const s=ctx.createBufferSource();s.buffer=b;s.loop=true;if(end){s.loopEnd=end}s.connect(to);s.start(0,rnd()*b.duration*.5);return s};
  const limit=ctx.createDynamicsCompressor();limit.threshold.value=-10;limit.ratio.value=8;limit.attack.value=.004;limit.release.value=.18;limit.connect(ctx.destination);
  const master=G(0,limit),dry=G(1,master),wet=G(0,master),car=mode==='auto',bike=mode==='bicycle',open=!car;
  /* tunnel: an echo made of dying noise with early slaps from the walls */
  const room=ctx.createConvolver(),L=Math.round(ctx.sampleRate*1.9),ir=ctx.createBuffer(2,L,ctx.sampleRate);for(let c=0;c<2;c++){const a=ir.getChannelData(c);let l=0;for(let i=0;i<L;i++){const t=i/ctx.sampleRate;l+=((rnd()*2-1)-l)*(.75-.6*Math.min(1,t/1.2));a[i]=l*Math.exp(-t*3.1)*.55}for(const d of [.013,.021,.034,.055]){a[Math.round((d+c*.0017)*ctx.sampleRate)]+=.7*Math.exp(-d*14)}}room.buffer=ir;room.connect(wet);
  const bus=G(1,dry);bus.connect(room);
  /* cabin wall: what comes from outside is dull when the car is closed */
  const wall=F('lowpass',car?1500:9000,.4,bus);
  const pink=noise(ctx,4.3,'pink'),brown=noise(ctx,5.1,'brown'),N={};
  if(!bike){
    const E=car?{cylinders:4,rpm:3000,cycles:26,uneven:.34}:{cylinders:1,rpm:5200,cycles:60,uneven:.18};N.base=E.rpm;
    N.eg=G(0,wall);const shape=ctx.createWaveShaper(),k=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/511.5-1;k[i]=Math.tanh(x*2.1)/Math.tanh(2.1)}shape.curve=k;N.drive=G(.5,shape);
    const tone=N.tone=F('lowpass',900,.7,N.eg);
    for(const [f,q,g] of car?[[78,1.1,1.15],[142,2.2,.95],[236,2.6,.62],[410,2.4,.40],[760,2,.22],[1500,1.2,.10]]:[[96,1.3,.8],[210,2.2,.9],[430,2.6,.75],[880,2.4,.42],[1750,1.6,.22],[3100,1,.09]])shape.connect(F('bandpass',f,q,G(g,tone)));
    N.engine=loop(engineLoop(ctx,E),N.drive);
    /* fan and belt: a quiet high tone that follows the engine */
    N.whine=ctx.createOscillator();N.whine.type='triangle';N.wg=G(0,wall);N.whine.connect(N.wg);N.whine.start();
    N.rumble=G(0,bus);loop(brown.b,F('lowpass',95,.6,N.rumble),brown.end)
  }else{
    /* freewheel: 24 clicks a turn; chain: soft rustle in the rhythm of the pedals */
    N.fg=G(0,F('highpass',900,.5,bus));N.free=loop(ticks(ctx,1,24,{even:true}),N.fg);N.cg=G(0,bus);N.chain=loop(pink.b,F('bandpass',2300,1.1,N.cg),pink.end);
    N.trem=ctx.createOscillator();N.trem.frequency.value=9;const td=G(.0,N.cg.gain);N.trem.connect(td);N.td=td;N.trem.start()
  }
  N.tb=F('bandpass',320,.55,G(0,wall));N.tg=N.tb;N.tyre=G(0,wall);N.tb.disconnect();N.tb.connect(N.tyre);loop(pink.b,N.tb,pink.end);
  N.gravel=G(0,wall);N.gr=loop(ticks(ctx,2.7,900,{tone:1900,decay:.0011}),N.gravel);
  N.wf=F('bandpass',700,.45,null);N.wind=G(0,bus);N.wf.connect(N.wind);loop(pink.b,N.wf,pink.end).playbackRate.value=.83;
  N.gust=F('bandpass',1900,1.4,null);N.gustG=G(0,bus);N.gust.connect(N.gustG);loop(pink.b,N.gust,pink.end).playbackRate.value=1.21;
  /* the place: surf, crickets, birds */
  const world=G(0,dry),nature={sea:.0,birds:.6,crickets:0};N.sea=G(0,world);loop(brown.b,F('lowpass',620,.3,N.sea),brown.end);N.foam=G(0,world);loop(pink.b,F('highpass',1700,.3,N.foam),pink.end);
  const cr=ctx.createOscillator(),cm=ctx.createOscillator(),cd=G(.5),cg=G(0),cs=G(.0,world);cr.type='sine';cr.frequency.value=4650;cm.type='square';cm.frequency.value=17;cm.connect(cd);cd.connect(cg.gain);cr.connect(cg);cg.connect(cs);cr.start();cm.start();
  let next=ctx.currentTime+1.2,past=ctx.currentTime,closed=false,in_=car,rev=0,gust=0,t=0,vol=volume;
  function bird(at){ // a short phrase of sliding whistles
    const o=ctx.createOscillator(),g=G(0),p=ctx.createStereoPanner?ctx.createStereoPanner():G(1),f0=2300+rnd()*2300,n=2+Math.floor(rnd()*5),kind=rnd();if(p.pan)p.pan.value=rnd()*1.6-.8;o.connect(g);g.connect(p);p.connect(world);let q=at;const loud=(.010+rnd()*.022)*nature.birds;
    for(let i=0;i<n;i++){const d=.05+rnd()*.09,f=f0*(1+(rnd()-.5)*.28);o.frequency.setValueAtTime(f,q);o.frequency.exponentialRampToValueAtTime(f*(kind<.5?1.28:.80),q+d*.55);o.frequency.exponentialRampToValueAtTime(f*(kind<.5?.95:1.06),q+d);g.gain.setValueAtTime(0,q);g.gain.linearRampToValueAtTime(loud,q+d*.25);g.gain.linearRampToValueAtTime(0,q+d);q+=d+.03+rnd()*.07}
    o.start(at);o.stop(q+.05)
  }
  const api={context:ctx,
    place(p){Object.assign(nature,p)},volume(v){vol=clamp(v)},inside(on){in_=on&&car},
    update(s,dt=null,when=ctx.currentTime){
      if(closed)return;if(typeof dt!=='number')dt=Math.min(.1,Math.max(0,when-past));past=when;const to=(p,v,c=.09)=>p.setTargetAtTime(v,when,c),v=s.v,k=v*3.6,th=clamp(s.throttle),run=s.playing?1:0,rough=s.ground||1;t+=dt;
      to(master.gain,vol,.15);to(wall.frequency,car?(in_?mix(780,1500,clamp(k/110)):7000):9000,.2);
      const tn=s.tunnel?1:0;to(wet.gain,tn*(car&&in_?.42:.75),.25);to(dry.gain,1-.12*tn,.25);
      if(N.engine){
        rev+=(s.rpm-rev)*(1-Math.exp(-dt*22));const r=clamp(rev/N.base,.12,2.4);to(N.engine.playbackRate,r,.03);to(N.drive.gain,.26+.62*th,.07);to(N.tone.frequency,(car?420:900)+(car?1500:2600)*th*clamp(rev/4000,.3,1.2)+rev*.10,.08);
        const idle=run?1:.0;to(N.eg.gain,(run?(car?.30:.24)+(car?.34:.30)*th+.05*clamp(rev/5000):v>.1?.2:.17)*(s.finished?.0:1)*(idle||.55),.12);
        to(N.whine.frequency,rev/60*(car?11.3:7.7),.04);to(N.wg.gain,run*(car?.0045:.006)*clamp(rev/5000),.1);to(N.rumble.gain,run*(.10+.22*th)*(car?1:.4),.12)
      }else{
        const rps=v/2.111;to(N.free.playbackRate,Math.max(.02,rps),.06);to(N.fg.gain,run&&!s.pedalling&&v>.6?.17*clamp(.4+v/12):0,.07);const cad=s.cadence||0;to(N.cg.gain,run&&s.pedalling?.034+.00022*cad:0,.12);to(N.td.gain,run&&s.pedalling?.019:0,.12);to(N.trem.frequency,Math.max(2,cad/60*8),.1)
      }
      const x=clamp(k/110,0,1.4);to(N.tb.frequency,mix(190,620,clamp(k/100))*(rough>2?1.25:1),.15);to(N.tyre.gain,(bike?.17:car?.30:.17)*x**1.15*(.75+.28*Math.min(4,rough)),.12);
      const loose=/gravel|dirt|compacted|path/.test(s.surface||'');to(N.gravel.gain,loose?.55*clamp(k/30):rough>2.2?.10*clamp(k/40):0,.12);to(N.gr.playbackRate,clamp(.35+k/45,.3,2.2),.12);
      gust+=(rnd()*2-1-gust*.9)*Math.min(1,dt*1.7);const w=(open?.34:.11)*x**1.7*(1+.35*gust);to(N.wind.gain,w,.2);to(N.wf.frequency,mix(320,1150,clamp(x))*(1+.12*gust),.2);to(N.gustG.gain,open?.11*x**2*clamp(.6+gust):.012*x**2,.25);
      const quiet=1-clamp(k/45);to(world.gain,(1-tn)*(car&&in_?.45:.9)*(.10+.90*quiet),.4);
      const sw=.5+.5*Math.sin(t*2*Math.PI/8.3+Math.sin(t*.31)*1.3);to(N.sea.gain,nature.sea*(.10+.20*sw),.5);to(N.foam.gain,nature.sea*.045*sw*sw,.4);to(cs.gain,nature.crickets*.010,.4);
      if(when>next&&!context){next=when+1.2+rnd()*6;if(nature.birds>.02&&quiet>.15&&!tn)bird(when+.05)}
    },
    close(){closed=true;if(!context){to0(master.gain,ctx);setTimeout(()=>ctx.close().catch(()=>{}),180)}}
  };
  function to0(p,c){p.cancelScheduledValues(c.currentTime);p.setTargetAtTime(0,c.currentTime,.04)}
  return api
}
