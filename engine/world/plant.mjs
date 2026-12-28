// Trees where the aerial picture shows them: dark green spots become trees, light green ground grass, grey ground stones.
import {clamp,mix,smooth,hash,hills,STEP,warm} from './util.mjs';
import {landAt} from './town.mjs';
import {patterns,each,relit} from './synth.mjs';
import {cityAt} from './landmarks.mjs';
/* trees that were surveyed one by one (OpenStreetMap), for the drives that bring such a list: [[lon,lat],...] */
const SURVEYS={paris:new URL('./places/paris-trees.json',import.meta.url)},surveyed=new Map();
export const unpack=j=>{const out=[];let x=0,y=0;for(let i=0;i<j.trees.length;i+=2){x+=j.trees[i];y+=j.trees[i+1];out.push([x/1e6,y/1e6])}return {box:j.box,trees:out}};
const survey=city=>{if(!SURVEYS[city])return null;if(!surveyed.has(city))surveyed.set(city,fetch(SURVEYS[city]).then(r=>r.ok?r.json():null).then(j=>j?unpack(j):null).catch(()=>null));return surveyed.get(city)};
// kinds of tree, the order is that of flora.mjs
export const SPRUCE=0,PINE=1,LEAF=2,STONEPINE=3,CYPRESS=4,OLIVE=5,SHRUB=6,PALM=7;
export function region(lon,lat,alt){
  const a=Math.abs(lat),line=a<28?3800:mix(3300,650,clamp((a-30)/38,0,1));           // height where forest ends
  const med=(lat>27&&lat<44.3&&lon>-10&&lon<42)||(lat>31&&lat<41&&lon<-116&&lon>-125);
  if(a<25)return {name:'tropic',line,mix:[[PALM,.3],[LEAF,.7]],shrub:.5};
  if(med&&alt<950)return {name:'med',line:2100,mix:lon<-100?[[LEAF,.55],[PINE,.2],[SHRUB,.25]]:lon>18?[[PINE,.40],[OLIVE,.36],[LEAF,.13],[CYPRESS,.05],[SHRUB,.06]]:[[LEAF,.44],[STONEPINE,.13],[OLIVE,.21],[PINE,.12],[CYPRESS,.04],[SHRUB,.06]],shrub:1};
  if(med)return {name:'medhill',line:2100,mix:[[PINE,.35],[LEAF,.5],[SHRUB,.15]],shrub:1};
  if(a>57||alt>850&&a>43)return {name:'alp',line,mix:[[SPRUCE,.84],[PINE,.11],[LEAF,.05]],shrub:.8};
  return {name:'mild',line,mix:[[LEAF,.78],[SPRUCE,.12],[PINE,.1]],shrub:.5}
}
/* leaf colours by kind (sRGB): where only 10 m colours exist the ground's colour says little about the tree on it */
const LEAFY=[[.23,.28,.20],[.31,.355,.235],[.345,.375,.25],[.325,.375,.225],[.24,.285,.185],[.45,.47,.38],[.385,.395,.275],[.34,.40,.23]];

const pick=(list,r)=>{for(const [k,w] of list){if(r<w)return k;r-=w}return list[0][0]};
class Bag{constructor(n){this.n=n;this.a={}}add(k,...v){(this.a[k]||=[]).push(...v)}done(){const o={};for(const k in this.a)o[k]=new Float32Array(this.a[k]);return o}}
// mean colour of the picture around a point; lum and green as measures
function eye(pics,F){
  return (x,z,r,o)=>{
    const p=pics.p,d=p.p.data(),w=p.p.w,n=2**p.z,u=((x/F.S+F.x0)*n-p.x)*w,v=((z/F.S+F.y0)*n-p.y)*w,k=F.S/n/w,q=Math.max(0,Math.round(r/k));let R=0,G=0,B=0,c=0;const s=q>3?2:1;
    for(let j=-q;j<=q;j+=s)for(let i=-q;i<=q;i+=s){const a=clamp(u+i|0,0,w-1),b=clamp(v+j|0,0,w-1),t=(b*w+a)*4;R+=d[t];G+=d[t+1];B+=d[t+2];c++}
    o.r=R/c/255;o.g=G/c/255;o.b=B/c/255;o.l=(o.r*.3+o.g*.55+o.b*.15);o.green=(o.g*2-o.r-o.b)/(o.r+o.g+o.b+.02);return o
  }
}
export async function plant(env,id,far){
  const {F,C,H}=env,[z,x,y]=id.split('/').map(Number),[gx,gz,size]=F.tile(z,x,y);
  const [pic,S,land]=await Promise.all([far?env.pictureOf(z-1,x>>1,y>>1):env.pictureOf(z,x,y),env.sampler(gx,gz,gx+size,gz+size,far?14:16),landAt(env,gx+size/2,gz+size/2)]),bag=new Bag(9);
  if(!pic)return {kinds:{}};
  if(!far){const own=new Set(env.near(gx,gz,gx+size,gz+size,20).map(i=>Math.min(env.chunkOf(i),env.chunkOf(C.N-1))));await Promise.all([...own].map(env.roadChunk))}
  const fit=env.fitter(gx,gz,gx+size,gz+size,1),see=eye({p:pic},F),sat=pic.src.id==='sat',res=F.S/2**pic.z/pic.p.w;
  const lon=F.lonOf(gx+size/2),lat=F.latOf(gz+size/2),alt=S.at(gx+size/2,gz+size/2),zone=region(lon,lat,alt),road=env.near(gx,gz,gx+size,gz+size,16),o={},gain=pic.src.gain||1,city=cityAt(lon,lat),known=await survey(city);
  /* where every tree has been mapped, those stand, as broad-leaved street trees of 12 to 16 m, and none is guessed from the picture within their reach */
  const mapped=known&&lon>known.box[0]-.002&&lon<known.box[2]+.002&&lat>known.box[1]-.002&&lat<known.box[3]+.002;
  const stand=()=>{if(!mapped)return;for(const [a,b] of known.trees){const X=F.x(a),Z=F.z(b);if(X<gx||X>=gx+size||Z<gz||Z>=gz+size)continue;let clear=1e9;for(const q of road){const d=Math.hypot(C.X[q]-X,C.Z[q]-Z)-C.width[q]/2;if(d<clear&&!(C.flags[q]&1))clear=d}if(clear<1.2)continue;
    let h=S.at(X,Z);if(fit)h=fit(X,Z,h);const e=hash(a*1e6|0,b*1e6|0,4),m=mix(.86,1.12,hash(a*1e6|0,b*1e6|0,5)),c=LEAFY[LEAF];bag.add(LEAF,X,h-.12,Z,12+e*4,e*6.283,clamp(c[0]*m,0,1),clamp(c[1]*m,0,1),clamp(c[2]*m,0,1))}};
  if(pic.syn){                                                                          // our own picture knows where every crown and bush stands
    const p=pic.p,pat=patterns(),clearOf=(X,Z)=>{let c=1e9;for(const q of road){const d=Math.hypot(C.X[q]-X,C.Z[q]-Z)-C.width[q]/2;if(d<c&&!(C.flags[q]&1))c=d}return c};
    const put=(X,Z,kind,ht,k,own)=>{const clear=clearOf(X,Z);if(clear<1.4||ht>3.5&&clear<2.2)return;if(clear<4)ht*=.8;let h=S.at(X,Z);if(h<.5&&alt<30)return;const st=Math.hypot(S.at(X+2,Z)-h,S.at(X,Z+2)-h)/2;if(st>1.9||ht>3&&st>1.5)return;if(fit)h=fit(X,Z,h);
      see(X,Z,.6,o);const c=LEAFY[kind],m=mix(.84,1.16,k);bag.add(kind,X,h-.12-st*.2,Z,ht,k*6.283,clamp(mix(c[0],Math.min(o.r,.5),own)*m,0,1),clamp(mix(c[1],Math.min(o.g,.5),own)*m,0,1),clamp(mix(c[2],Math.min(o.b,.4),own)*m,0,1))};
    each(pat.crown,gx,gz,gx+size,gz+size,(X,Z,d)=>{if(d.t>=p.crown(X,Z)||p.hard(X,Z)||S.at(X,Z)>zone.line)return;const cult=p.cult(X,Z),town=p.town(X,Z),r=hash(d.x*8|0,d.z*8|0,6);let kind=pick(zone.mix,r);if(city&&kind<LEAF)kind=LEAF;
      if(cult>.4&&zone.name.startsWith('med'))kind=lon>18||r<.45?OLIVE:LEAF;else if(town>.5&&zone.name==='med')kind=r<.16?CYPRESS:r<.30?PALM:r<.45?STONEPINE:r<.7?OLIVE:LEAF;
      let ht=[13,10.5,8,8.6,9.5,4.6,1.9,7.5][kind]*(.55+(d.r-1.7)/2.7*.62);if(cult>.4)ht=Math.min(ht,3.2+d.k*1.6);put(X,Z,kind,ht,d.k,.30)});
    if(!far)each(pat.bush,gx,gz,gx+size,gz+size,(X,Z,d)=>{if(d.r<.85||d.t>=p.bush(X,Z)||p.hard(X,Z))return;const c=clearOf(X,Z);if(c>95||c>30&&d.r<1.25)return;put(X,Z,SHRUB,d.r*(.85+.5*d.k),d.k,.42)});
    stand();return {kinds:bag.done(),x:gx,z:gz,size,far:!!far}
  }
  const gap=sat?3.7:4.4,n=Math.floor(size/gap);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=hash(x*n+i,y*n+j,1),b=hash(x*n+i,y*n+j,2),c=hash(x*n+i,y*n+j,3);let X=gx+(i+.1+a*.8)*gap,Z=gz+(j+.1+b*.8)*gap;
    see(X,Z,sat?0:1.6,o);const cls=land(X,Z);if(cls==='water'||cls==='built')continue;
    let s=smooth(.44,.27,o.l*gain)*smooth(-.03,.05,o.green);                       // dark and green
    if(sat){ // scrub in clumps, trees where it is dark and green or the map says wood
      const g=hills(X,Z,46,7)*.6+hills(X,Z,15,8)*.4,q=smooth(.34,.72,g),blue=smooth(.88,1.02,o.b/(o.g+.01)),dk=smooth(.42,.15,o.l)*(o.l<.17?1:Math.max(blue*.9,smooth(-.03,.05,o.green)));
      const tp=(cls==='wood'?.40:cls==='town'?.07:cls==='grass'||cls==='farm'?.03:.008+.27*dk*dk)*(.25+1.4*q),sp=(cls==='wood'?.34:cls==='town'?.05:cls==='farm'?.04:.12+.50*dk)*(.12+1.7*q);
      s=c<tp?1:c<tp+sp?.4:0}
    else if(cls==='wood')s=Math.min(1,s*1.35+.12*smooth(-.03,.04,o.green));
    if(!sat&&o.l<.075&&o.green<.03)s*=.3;                                                // deep shadow is no tree
    const small=s>.2&&s<=.5;
    if(sat?!s:s<.5&&!(small&&c<.35*zone.shrub))continue;
    let clear=1e9;for(const q of road){const d=Math.hypot(C.X[q]-X,C.Z[q]-Z)-C.width[q]/2;if(d<clear&&!(C.flags[q]&1))clear=d}
    if(clear<1.5||mapped&&clear<64)continue;
    let h=S.at(X,Z);const h2=S.at(X+2,Z),h3=S.at(X,Z+2),steep=Math.hypot(h2-h,h3-h)/2;if(steep>1.7||h<.6&&alt<30)continue;
    if(fit)h=fit(X,Z,h);
    const line=zone.line+(hash(i>>2,j>>2,5)-.5)*120;let kind,ht;const e=hash(x*n+i,y*n+j,4);
    if(small||h>line||steep>1.15){kind=SHRUB;ht=sat?.45+e*e*1.5:.7+e*1.3;if(h>line&&c>.72)continue}
    else{kind=pick(zone.mix,hash(x*n+i,y*n+j,6));if(city&&kind<LEAF)kind=LEAF;ht=[13,11,8.5,8,9.5,4.6,1.8,7.5][kind]*(.62+e*.66)*(h>line-260?.62:1)}
    if(clear<3.2){if(ht>3.5&&clear<2.4)continue;ht*=.8}
    const m=mix(.82,1.16,hash(i,j,x+y));let r,g,bl;
    if(sat){relit(o);const p=LEAFY[kind],k=kind===SHRUB?.34:.16;r=mix(p[0],Math.min(o.r,.52),k)*m;g=mix(p[1],Math.min(o.g,.50),k)*m;bl=mix(p[2],Math.min(o.b,.42),k)*m}
    else{const L=o.l*gain*1.2+.02,k=clamp(clamp(L,.17,.40)/L,.4,2.4)*1.2*gain*m;r=o.r*k+.01;g=o.g*k+.025;bl=Math.min(o.b*k*.90,g*.80)}
    bag.add(kind,X,h-.12,Z,ht,e*6.283,clamp(r,0,1),clamp(g,0,1),clamp(bl,0,1))
  }
  stand();return {kinds:bag.done(),x:gx,z:gz,size,far:!!far}
}
/* What grows and lies right beside the road: grass, flowers, small bushes, stones, coloured from the picture under them. */
export async function tufts(env,id){
  const {F,C,H}=env,[z,x,y]=id.split('/').map(Number),[gx,gz,size]=F.tile(z,x,y),bag=new Bag(8);
  const own=new Set(env.near(gx,gz,gx+size,gz+size,20).map(i=>Math.min(env.chunkOf(i),env.chunkOf(C.N-1))));await Promise.all([...own].map(env.roadChunk));
  const [pic,S,land]=await Promise.all([env.pictureOf(z,x,y),env.sampler(gx,gz,gx+size,gz+size,16),landAt(env,gx+size/2,gz+size/2)]);if(!pic)return {kinds:{}};
  const fit=env.fitter(gx,gz,gx+size,gz+size,1),see=eye({p:pic},F),road=env.near(gx,gz,gx+size,gz+size,8),o={},sat=pic.src.id==='sat',gain=pic.src.gain||1;
  const zone=region(F.lonOf(gx),F.latOf(gz),S.at(gx,gz)),many=env.quality==='low'?.35:env.quality==='mid'?.6:1,gap=.42/Math.sqrt(many),n=Math.floor(size/gap);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=hash(x*n+i,y*n+j,11),b=hash(x*n+i,y*n+j,12),c=hash(x*n+i,y*n+j,13),X=gx+(i+a)*gap,Z=gz+(j+b)*gap;
    let clear=1e9,I=0;for(const q of road){const d=Math.hypot(C.X[q]-X,C.Z[q]-Z)-C.width[q]/2;if(d<clear){clear=d;I=q}}
    if(clear<.25||C.flags[I]&3&&clear<8||pic.syn&&pic.p.hard(X,Z))continue;
    if(clear>9&&c>1-.6*smooth(34,9,clear))continue;
    see(X,Z,.25,o);if(sat&&!pic.syn)relit(o);else warm(o);const cls=land(X,Z);if(cls==='water'||cls==='built')continue;
    let h=S.at(X,Z),steep=Math.hypot(S.at(X+1,Z)-h,S.at(X,Z+1)-h);if(fit)h=fit(X,Z,h);if(clear<9)steep=Math.max(steep,Math.abs(h-C.Y[I])/(clear+.8));      // the bank cut for the roadif(h<.4&&S.at(gx,gz)<20)continue;
    const l=o.l*gain,green=sat?o.green+.03:o.green,grass=smooth(-.02,.07,green)*smooth(.8,.55,l)*smooth(.86,.55,steep),e=hash(x*n+i,y*n+j,14),lift=1.02*gain;
    const r=clamp(o.r*lift,0,1),g=clamp(o.g*lift+.006,0,1),bl=clamp(o.b*lift*.92,0,1);
    if(c<grass*.93){
      const dry=zone.name==='med'?.3:0;bag.add(e>.965&&zone.shrub>.4?2:0,X,h-.03,Z,(clear<1?.055:.075)+e*(clear<1?.06:.115)*(1+hash(i>>4,j>>4,9)*.8),e*6.283,mix(r,.50,dry*e),mix(g,.44,dry*e),mix(bl,.27,dry*e))
    }else if((e>.93&&c>.4&&steep>.12||e>.985)&&clear>1.1){bag.add(1,X,h-.04,Z,.07+Math.pow(hash(i,j,15),5)*.6,e*40,clamp(o.r*.72+.10,0,.62),clamp(o.g*.70+.10,0,.60),clamp(o.b*.70+.09,0,.57))}
    else if(clear<2&&e<.12&&steep<.7)bag.add(0,X,h-.03,Z,.06+e,e*50,mix(r,.42,.3),mix(g,.41,.3),mix(bl,.27,.3))
  }
  return {kinds:bag.done(),x:gx,z:gz,size}
}
