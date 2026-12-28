/* The ride never goes backwards: neither the place on the road nor what the eye sees when one photograph follows another. No network, no page. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {Path} from '../public/engine/geo.mjs';
import {createDrive} from '../public/engine/drive.mjs';
import {spacing,follow,handover,seen,limit,leader,shownTurn,FAR,reach,held,dwell,strips,mirror} from '../public/engine/real/chain.mjs';
import {straight,even} from '../public/engine/real/street.mjs';
import {solve,add} from '../public/engine/real/depth.mjs';
import {createPictures} from '../public/engine/real/pictures.mjs';
/* the same chance numbers in every run */
const chance=(s=7)=>()=>(s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0,((s^s>>>13)>>>0)/4294967296);
const bends=new Path(Array.from({length:240},(_,i)=>[6.3+i*.00011,43.8+Math.sin(i/9)*.0009]));

test('The place on the road never goes back, however late the pictures are',()=>{
  for(const mode of ['auto','motor_scooter','bicycle']){
    const r=chance(mode.length),d=createDrive({mode,track:bends});d.play();let m=0,v=0,stood=0;
    for(let i=0;i<60*70&&!d.state.finished;i++){
      /* pictures come in bursts: sometimes plenty, sometimes nothing for seconds; frames of 8 to 60 ms */
      const dry=(i>>8)%3===1,ready=dry?r()*6:20+r()*80,dt=.008+r()*.052;d.hold(limit(ready,d.wish));const s=d.step(dt);
      assert.ok(s.m>=m-1e-9,`${mode} went back at ${m}`);
      if(i>300&&!s.finished){assert.ok(Math.abs(s.v-v)<6*dt+.02,`${mode} jerked from ${v} to ${s.v}`);if(s.v<.5&&s.m<bends.length-20)stood++}
      m=s.m;v=s.v}
    assert.ok(m>500,`${mode} got only ${m} m far`);assert.equal(stood,0,`${mode} stood still while pictures were late`)}
});

test('When the next photograph takes over, the eye still moves forward',()=>{
  for(const pano of [true,false])for(let gap=5;gap<=FAR;gap+=1.5)for(let k=0;k<=.5;k+=.05){
    const back=gap*k,span=handover(gap,back,pano);assert.ok(span[0]>=0&&span[1]<=1&&span[1]>span[0]);
    let last=-1e9;for(let i=0;i<=400;i++){const x=seen(gap,back,i/400,span);assert.ok(x>last,`gap ${gap}, back ${back.toFixed(1)}: a step back at ${i/400}`);last=x}}
});

test('Photographs follow in order, close enough, and closer when one drives slowly',()=>{
  const r=chance(3),items=[];for(let m=0;m<4000;)items.push({m:m+=3+r()*14});
  for(const speed of [4,9,17,30]){const gap=spacing({speed,rate:900,size:240,work:.2});let i=0,n=0;for(;;){const k=follow(items,i,gap);if(k<0)break;assert.ok(k>i&&items[k].m>items[i].m);assert.ok(items[k].m-items[i].m<=FAR+17);i=k;n++}assert.ok(items[i].m>3900&&n>50)}
  assert.ok(spacing({speed:5,rate:2000,size:200})<=spacing({speed:25,rate:2000,size:200}));
  assert.ok(spacing({speed:15,rate:150,size:250})>spacing({speed:15,rate:2000,size:250}),'a slow line asks for fewer pictures');
  /* bad ones are left out, the ride goes on behind them */
  assert.equal(follow([{m:0},{m:9,bad:1},{m:19}],0,9,o=>o.bad),2);assert.equal(follow([{m:0}],0,9),-1);
});

test('Few pictures ahead: slower, never a stop; none ahead: the 3D landscape leads',()=>{
  assert.equal(limit(200,14),Infinity);let last=0;for(let x=0;x<36;x+=.5){const v=limit(x,14);assert.ok(v>=14*.5&&v>=last);last=v}
  const l=leader();for(let i=0;i<60;i++)l.step(.1,{ready:5,links:1,speed:14});assert.equal(l.on,false);
  for(let i=0;i<60;i++)l.step(.1,{ready:60,links:5,speed:14});assert.equal(l.on,true);
  l.step(.1,{ready:0,links:0,speed:14});assert.equal(l.on,false);l.step(.1,{ready:60,links:5,speed:14});assert.equal(l.on,false,'no flicker: it waits before it comes back');
});

test('Spokes never seem to turn backwards',()=>{
  const period=2*Math.PI/20;let last=0;for(let v=0;v<30;v+=.1){const turn=v/60/.336,s=shownTurn(turn,period);assert.ok(s>=0&&s<period*.34);if(turn<period*.3)assert.ok(s>=last);last=s}
  assert.ok(shownTurn(-1,period)<0);
});

test('A picture that looks the wrong way is left out; one that looks into a tight bend stays',()=>{
  const track={bearing:m=>m<100?90:m<140?90+(m-100)*2:170},look=(m,heading)=>({m,heading,spin:0});
  const items=[look(0,91),look(10,88),look(20,271),look(30,92),look(40,150),look(50,89),look(100,125),look(110,148),look(120,166),look(130,170),look(140,171)];
  assert.deepEqual(straight({pano:true,items},track).map(o=>o.m),[0,10,30,50,100,110,120,130,140]);
});

test('Uneven places of a phone are put right without changing the order',()=>{
  const r=chance(11),raw=Array.from({length:60},(_,i)=>({m:i*12+(r()-.5)*11})).sort((a,b)=>a.m-b.m),out=even(raw),rough=I=>I.slice(1).reduce((s,o,i)=>s+Math.abs(o.m-I[i].m-12),0);
  for(let i=1;i<out.length;i++)assert.ok(out[i].m>out[i-1].m);assert.ok(rough(out)<rough(raw)*.6);assert.equal(out[0].m,raw[0].m);
});

/* a road between two walls, painted by sums: what a 360-degree camera sees from place z, turned by yaw */
const W=1024,H=512,high=2.2,mix=(a,b,t)=>a+(b-a)*t;
const dot=(x,y)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},
  noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return mix(mix(dot(i,j),dot(i+1,j),u),mix(dot(i,j+1),dot(i+1,j+1),u),v)};
function photo(id,place,yaw){const L=new Uint8Array(W*H),S=new Uint8Array(W*H);
  for(let r=0;r<H;r++)for(let c=0;c<W;c++){const a=((c+.5)/W-.5)*2*Math.PI+yaw,e=(.5-(r+.5)/H)*Math.PI,x=Math.sin(a)*Math.cos(e),y=Math.sin(e),z=Math.cos(a)*Math.cos(e);
    const side=x>0?6:-5,t=Math.abs(x)>1e-6?side/x:1e9,g=y<0?-high/y:1e9;let v;
    if(g<t&&g<400){const X=x*g,Z=z*g+place;v=70+60*noise(X*1.7,Z*1.7)+50*noise(X*.6+9,Z*.6)}
    else if(t<400&&y*t+high<9){const Y=y*t+high,Z=z*t+place;v=60+90*noise(Y*1.3+(x>0?50:0),Z*1.3)+70*noise(Y*.45,Z*.45+(x>0?80:0))}
    else{v=215;S[r*W+c]=1}
    L[r*W+c]=v}
  return {id,pano:true,L,S,w:W,h:H}}

test('From two photographs follows how the camera moved, even if its compass was wrong',()=>{
  const gap=10,wrong=2.5*Math.PI/180;add(photo('a',0,0));add(photo('b',gap,wrong));
  const r=solve({key:'x',a:'a',b:'b',bx:0,bz:gap,yaw:0,high,shape:{h:0,th:1,tw:1}});
  assert.ok(Math.abs(r.yaw-wrong)<.006,`turn found: ${(r.yaw*57.3).toFixed(2)} degrees`);
  assert.ok(r.trust>.8&&r.good>40,`trust ${r.trust}, spots ${r.good}`);
  assert.ok(r.back<gap*.12,`the next picture seems ${r.back.toFixed(2)} m farther back`);
  const span=handover(gap,r.back,true);let last=-1;for(let i=0;i<=200;i++){const x=seen(gap,r.back,i/200,span);assert.ok(x>last);last=x}
  assert.ok(r.W.every(w=>w>0&&w<.5&&Number.isFinite(w)));
});

test('Someone who leaps waits for two pictures, not for three, and sets off slowly',()=>{
  const wait=leader();for(let i=0;i<60;i++)assert.equal(wait.step(.016,{ready:9,links:2,speed:0}),false);
  assert.equal(wait.step(.016,{ready:9,links:2,speed:0,eager:true}),true);assert.equal(leader().step(.016,{ready:3,links:1,speed:0,eager:true}),false);
  const d=createDrive({mode:'auto',track:bends});d.play();d.seek(900,true);const v=d.step(.016).v;assert.ok(v<=3.4,'sets off with '+v);d.seek(900);assert.ok(d.step(.016).m>=900);
});

test('A picture that is wanted a second time comes a second time',async()=>{
  const old={fetch:globalThis.fetch,cut:globalThis.createImageBitmap};let asked=0;const got=[];
  globalThis.fetch=async()=>{asked++;return {ok:true,blob:async()=>({size:1000})}};globalThis.createImageBitmap=async()=>({width:64,height:32,close(){}});
  const surface=(width,height)=>({width,height,getContext(){return {drawImage(){},getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})}}});
  try{const hear=createPictures(m=>{if(m.part==='full')got.push(m.id)},surface),ask={ask:{id:'a',url:'https://pictures.test/a.jpg',pano:true,rank:0}},rest=()=>new Promise(r=>setTimeout(r,40));
    hear(ask);hear(ask);await rest();assert.deepEqual(got,['a'],'asked twice at once: comes once');hear(ask);await rest();assert.deepEqual(got,['a','a']);assert.equal(asked,2);
    hear(ask);hear({ranks:[]});await rest();assert.equal(got.length,2,'given up in time: does not come')
  }finally{globalThis.fetch=old.fetch;globalThis.createImageBitmap=old.cut}
});

test('A quarter of a minute of road is kept ready, so a line that stalls for ten seconds never slows the ride',()=>{
  for(const want of [3,6,13.5,27,54]){const ahead=reach(want);assert.ok(ahead>=want*15||ahead===1700,`${want} m/s: only ${ahead} m`);
    /* after ten seconds without a single new picture there is still more left than the ride needs to keep its speed */
    if(ahead<1700)assert.equal(limit(ahead-want*10,want),Infinity,`${want} m/s slows after a stall`)}
  /* enough pictures can be held to fill that reach at the widest spacing */
  assert.ok(held(false)*FAR>=reach(27)&&held(true)>=10&&held(true)<held(false));
});

test('Where the roadside is known, one photograph passes into the next over at least half a second; where it is not, the hand-over stays short',()=>{
  for(const pace of [4,9,14,25])for(let gap=9;gap<=FAR;gap+=3){
    const [a,b]=handover(gap,gap*.12,true,dwell(gap,pace,1)),secs=(b-a)*gap/pace;
    assert.ok(secs>=.5-1e-9||b-a>=.72-1e-9,`gap ${gap} at ${pace} m/s: only ${secs.toFixed(2)} s`);assert.ok(b-a>=.42-1e-9&&a>=0&&b<=1);
    /* and the eye still never steps back */
    let last=-1e9;for(let i=0;i<=200;i++){const x=seen(gap,gap*.12,i/200,[a,b]);assert.ok(x>last);last=x}
    assert.deepEqual(handover(gap,gap*.12,true,dwell(gap,pace,0)),handover(gap,gap*.12,true),'no trust: as short as before')}
});

test('motion blur: none at walking pace, a sixtieth of a second on the road, never more than 38 cm', async () => {
  const {shutter} = await import('../public/engine/real/chain.mjs');
  assert.equal(shutter(0), 0);
  assert.equal(shutter(2), 0);
  assert.ok(Math.abs(shutter(14.5) - .2) < 1e-9, '52 km/h: 20 cm');
  assert.equal(shutter(120), .38);
  let was = 0; for (let v = 0; v < 60; v += .5) { const s = shutter(v); assert.ok(s >= was); was = s }
});

test('motion blur on a phone has to be earned: smooth frames first, then a trial, and never again once frames dropped', async () => {
  const {sweeper} = await import('../public/engine/real/chain.mjs');
  const run = (s, n, dt) => { for (let i = 0; i < n; i++) s.frame(dt) };
  const desk = sweeper({}); assert.equal(desk.on, true); assert.equal(desk.looks, 4);
  run(desk, 40, 1/25); assert.equal(desk.on, false, 'a computer that falls behind gives it up'); assert.equal(desk.verdict, null);
  const phone = sweeper({phone: true}); assert.equal(phone.on, false); assert.equal(phone.looks, 2);
  run(phone, 359, 1/60); assert.equal(phone.on, false, 'not before six seconds of smooth driving');
  phone.frame(1/60, false); assert.equal(phone.on, false, 'standing still proves nothing');
  run(phone, 1, 1/60); assert.equal(phone.on, true); assert.equal(phone.trying, true);
  run(phone, 150, 1/60); assert.equal(phone.on, true); assert.equal(phone.verdict, 'yes');
  const weak = sweeper({phone: true}); run(weak, 360, 1/60); assert.equal(weak.on, true);
  run(weak, 5, 1/30); assert.equal(weak.on, false, 'five dropped frames in the trial end it'); assert.equal(weak.verdict, 'no');
  run(weak, 2000, 1/60); assert.equal(weak.on, false, 'and it is not tried again');
  assert.equal(sweeper({phone: true, known: 'no'}).on, false);
  assert.equal(sweeper({phone: true, known: 'yes'}).on, true);
  assert.equal(sweeper({phone: true, allowed: false, known: 'yes'}).on, false, 'never against reduced motion or low quality');
  const jerky = sweeper({phone: true}); for (let i = 0; i < 3000; i++) jerky.frame(i % 20 ? 1/60 : 1/30); assert.equal(jerky.on, false, 'a phone that stumbles every third of a second is never asked');
});

test('no photograph is handed to the graphics card while one passes into the next, unless the road ahead runs short', () => {
  assert.equal(strips({ready:200,pace:12,lead:true,blending:true}),0);
  assert.equal(strips({ready:200,pace:12,lead:true,blending:false}),1);
  /* less than six seconds of road ready: loading goes on through the hand-over */
  assert.equal(strips({ready:60,pace:12,lead:true,blending:true}),1);
  assert.equal(strips({ready:30,pace:3,lead:true,blending:true}),1);
  /* before the photographs lead, with little there: as fast as it goes */
  assert.equal(strips({ready:5,pace:12,lead:false,blending:false}),2);
  assert.equal(strips({ready:500,pace:12,lead:false,blending:true}),1);
  assert.ok(mirror(true)*4<=mirror(false)*2&&mirror(true)>=512);
});


test('Faithful photo mode skips pixel analysis and depth preparation altogether',async t=>{
  let done;const received=new Promise(r=>done=r);let inspected=false;
  t.mock.method(globalThis,'fetch',async()=>({ok:true,blob:async()=>({size:1000})}));
  const old=globalThis.createImageBitmap;t.after(()=>{if(old)globalThis.createImageBitmap=old;else delete globalThis.createImageBitmap});
  globalThis.createImageBitmap=async()=>({width:64,height:32,close(){}});
  const hear=createPictures(m=>{if(m.part==='full')done(m)},()=>{inspected=true;throw Error('No analysis canvas should be allocated')});
  hear({ask:{id:'faithful',url:'https://pictures.test/a.jpg',pano:true,analyse:false,mirror:false,deep:false}});
  const m=await received;assert.equal(m.id,'faithful');assert.equal(inspected,false);assert.equal(m.mean,null);assert.equal(m.back,null);assert.equal(m.ratio,2);
});
