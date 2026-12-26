/* The faces of the instruments, drawn once into one picture of 1024 x 1024, and the small live windows (km, gear). */
import {CanvasTexture,SRGBColorSpace,LinearMipmapLinearFilter} from '../lib/three.mjs';
const W='#f1ead9',OR='#ff6a2a',DIM='#b9b19d',FONT='DM,"DM Sans","Helvetica Neue",Arial,sans-serif';
export const SPAN=270;                                   // degrees from the first to the last figure
export const PLACE={speed:[256,256,252],revs:[704,192,188],slope:[192,704,188],compass:[576,576,176],clock:[880,512,140],small:[880,800,140],radio:[512,900,0],emblem:[704,836,60],scooter:[256,256,252]};
export function drawFaces({units='km/h',max=200,mode='auto'}={}){
  const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d');g.textAlign='center';g.textBaseline='middle';
  const D=Math.PI/180,face=(id,fn)=>{const [x,y,r]=PLACE[id];g.save();g.beginPath();g.arc(x,y,r+3,0,7);g.clip();g.translate(x,y);g.scale(r/100,r/100);
    const q=g.createRadialGradient(0,-20,10,0,0,102);q.addColorStop(0,'#1b1a19');q.addColorStop(.75,'#121110');q.addColorStop(1,'#080807');g.fillStyle=q;g.fillRect(-110,-110,220,220);
    /* very fine turning marks */
    g.globalAlpha=.05;g.strokeStyle='#fff';g.lineWidth=.25;for(let k=8;k<100;k+=1.7){g.beginPath();g.arc(0,0,k,0,7);g.stroke()}g.globalAlpha=1;fn();g.restore()};
  const tick=(a,r0,r1,w,col=W)=>{g.save();g.rotate(a*D);g.fillStyle=col;g.fillRect(-w/2,-r1,w,r1-r0);g.restore()};
  const text=(s,x,y,size,col=W,weight=700,sp=0)=>{g.font=weight+' '+size+'px '+FONT;g.fillStyle=col;try{g.letterSpacing=sp+'px'}catch{}g.fillText(s,x,y)};
  const num=(s,a,r,size,col=W)=>text(s,Math.sin(a*D)*r,-Math.cos(a*D)*r+.5,size,col);
  const speed=()=>face('speed',()=>{
    const big=max>120?20:max>70?20:10,small=big/(big===20?4:5),A=v=>-SPAN/2+v/max*SPAN;
    for(let v=0;v<=max+.01;v+=small){const b=Math.abs(v/big-Math.round(v/big))<.01,h=Math.abs(v/(big/2)-Math.round(v/(big/2)))<.01;tick(A(v),b?80:h?84:87,95,b?2.7:1.3)}
    for(let v=0;v<=max;v+=big)num(String(v),A(v),66,max>150?13:15);
    text(units,0,-30,10.5,DIM,400);
    g.strokeStyle='#4a4742';g.lineWidth=1;g.beginPath();g.roundRect(-25.5,24.5,51,17,3);g.stroke();text('km',0,51,7.5,DIM,400)
  });
  speed();
  if(mode==='auto'){
    face('revs',()=>{const A=v=>-SPAN/2+v/8*SPAN;g.strokeStyle='#e2402a';g.lineWidth=5;g.beginPath();g.arc(0,0,92,(A(6.5)-90)*D,(A(8)-90)*D);g.stroke();
      for(let v=0;v<=8.01;v+=.25){const b=Math.abs(v-Math.round(v))<.01;tick(A(v),b?80:86,95,b?3:1.4,v>=6.5?'#ff5a3c':W)}for(let v=0;v<=8;v++)num(String(v),A(v),65,17,v>=7?'#ff7a5c':W);
      text('x 1000 /min',0,-28,9.5,DIM,400);g.strokeStyle='#4a4742';g.lineWidth=1.2;g.beginPath();g.roundRect(-13,24,26,28,4);g.stroke();text('gear',0,62,9,DIM,400)})
  }
  face('slope',()=>{const A=v=>v/20*105;
    for(let v=-20;v<=20;v+=2.5){const b=v%5===0;tick(A(v),b?80:86,95,b?3:1.5,v>0?OR:v<0?'#8fc3d8':W)}
    for(let v=-20;v<=20;v+=10)num(String(Math.abs(v)),A(v),63,17);for(const v of [-15,-5,5,15])num(String(Math.abs(v)),A(v),64,11,DIM);
    text('slope %',0,30,11,DIM,400);
    g.lineWidth=2.6;g.lineCap='round';g.lineJoin='round';for(const s of [-1,1]){g.strokeStyle=s>0?OR:'#8fc3d8';g.beginPath();g.moveTo(s*50-9,62+4*s);g.lineTo(s*50+9,62-4*s);g.stroke();g.beginPath();const ex=s*50+9,ey=62-4*s;g.moveTo(ex-6,ey-(s>0?1.5:4.4));g.lineTo(ex,ey);g.lineTo(ex-4.4,ey+(s>0?4.6:1.4));g.stroke()}
  });
  face('compass',()=>{for(let a=0;a<360;a+=10)tick(a,a%30?88:83,95,a%30?1.6:3);
    ['N','30','60','E','120','150','S','210','240','W','300','330'].forEach((s,k)=>{g.save();g.rotate(k*30*D);text(s,0,-66,/\d/.test(s)?14:27,s==='N'?OR:/\d/.test(s)?DIM:W);g.restore()});
    g.strokeStyle='#57534c';g.lineWidth=1;g.beginPath();g.arc(0,0,44,0,7);g.stroke()});
  face('clock',()=>{for(let k=0;k<60;k++)tick(k*6,k%5?89:80,95,k%5?1.4:4);for(let k=1;k<=12;k++)if(k%3===0)num(String(k),k*30,62,24);text('local time',0,30,10,DIM,400)});
  /* emblem in the middle of the wheel: the Roadmuse mark */
  {const [x,y,r]=PLACE.emblem;g.save();g.translate(x,y);g.fillStyle='#0d1210';g.beginPath();g.arc(0,0,r+3,0,7);g.fill();g.scale(r/30,r/30);g.fillStyle='#d6fc65';g.fill(new Path2D('M-13 12L-3 -12H7Q19 -12 12 0L6 4L12 12H3L-2 2L5 -4L1 -5L-6 12Z'));g.restore()}
  /* radio scale */
  g.fillStyle='#17140f';g.fillRect(512,880,300,58);for(let k=0;k<=30;k++){g.fillStyle=k%5?'#9b8f78':'#f1ead9';g.fillRect(526+k*9,k%5?904:898,1.6,k%5?9:15)}
  g.font='700 13px '+FONT;g.fillStyle='#e9dcc0';['88','92','96','100','104','108'].forEach((s,k)=>g.fillText(s,538+k*49,926));g.fillStyle='#e8542a';g.fillRect(694,884,3,46);
  const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.anisotropy=8;t.minFilter=LinearMipmapLinearFilter;t.flipY=false;return t
}
/* live windows: kilometres on rollers and the gear, 256 x 64 */
export function liveWindow(){
  const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d'),t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.flipY=false;t.anisotropy=4;let key='';
  return {texture:t,set(km,gear){
    const whole=Math.floor(km*10),k=whole+'|'+gear;if(k===key)return;key=k;
    g.fillStyle='#050505';g.fillRect(0,0,256,64);g.textAlign='center';g.textBaseline='middle';
    const s=String(whole%100000).padStart(5,'0');
    for(let i=0;i<5;i++){const last=i===4,x=4+i*36,q=g.createLinearGradient(0,0,0,64);const a=last?['#b9b2a4','#f4eee0','#a8a191']:['#050505','#26241f','#050505'];q.addColorStop(0,a[0]);q.addColorStop(.5,a[1]);q.addColorStop(1,a[2]);g.fillStyle=q;g.fillRect(x,2,34,60);g.font='700 42px '+FONT;g.fillStyle=last?'#b22d12':'#f1ead9';g.fillText(s[i],x+17,34)}
    g.fillStyle='#0b0a09';g.fillRect(192,0,64,64);g.font='700 52px '+FONT;g.fillStyle='#ffb27a';g.fillText(gear,224,35);t.needsUpdate=true}}
}
/* bicycle computer: four fields on a grey display */
export function bikeComputer(){
  const c=document.createElement('canvas');c.width=256;c.height=352;const g=c.getContext('2d'),t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.flipY=false;t.anisotropy=8;let key='';
  return {texture:t,set({speed,grade,km,cadence,climb,units='km/h'},night){
    const k=[Math.round(speed*2),Math.round(grade*2),Math.floor(km*10),cadence,Math.round(climb/2),night].join();if(k===key)return;key=k;
    const ink=night?'#e9efdf':'#141a15',bg=night?'#10150f':'#c9d2bf',soft=night?'#93a08c':'#4b574b';
    g.fillStyle=bg;g.fillRect(0,0,256,352);g.textBaseline='alphabetic';g.fillStyle=soft;g.textAlign='left';g.font='400 21px '+FONT;
    g.fillText(units,16,32);g.fillText('slope',16,178);g.fillText('km',16,280);g.fillText('rpm',140,280);
    g.fillStyle=ink;g.font='700 108px '+FONT;g.textAlign='right';g.fillText(speed.toFixed(speed<100?1:0),244,128);
    g.font='700 62px '+FONT;const up=grade>1?'#c8471a':grade<-1?'#1d6d86':ink;g.fillStyle=night?ink:up;g.fillText((grade>0?'+':grade<0?'\u2212':'')+Math.abs(grade).toFixed(0)+' %',244,232);
    g.fillStyle=ink;g.font='700 46px '+FONT;g.fillText(km.toFixed(1),124,334);g.fillText(cadence?String(cadence):'\u2013',244,334);
    g.fillStyle=soft;g.fillRect(12,148,232,2);g.fillRect(12,248,232,2);g.fillRect(130,258,2,84);t.needsUpdate=true}}
}
