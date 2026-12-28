// Every texture that is not a real picture is drawn here in code: ground grain, asphalt, leaves, needles.
import {DataTexture,CanvasTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,RGBAFormat,UnsignedByteType,SRGBColorSpace,NoColorSpace} from '../lib/three.mjs';
import {rng,clamp,smooth} from './util.mjs';
const canvas=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d',{willReadFrequently:true})]};
/* soft noise that repeats without a seam */
function noise(n,cells,seed){
  const r=rng(seed),g=new Float32Array(cells*cells);for(let i=0;i<g.length;i++)g[i]=r();
  const out=new Float32Array(n*n),q=cells/n;
  for(let y=0;y<n;y++){const v=y*q,j=v|0,f=v-j,b=f*f*(3-2*f),j1=(j+1)%cells;
    for(let x=0;x<n;x++){const u=x*q,i=u|0,e=u-i,a=e*e*(3-2*e),i1=(i+1)%cells;out[y*n+x]=(g[j*cells+i]*(1-a)+g[j*cells+i1]*a)*(1-b)+(g[j1*cells+i]*(1-a)+g[j1*cells+i1]*a)*b}}
  return out
}
function fbm(n,cells,oct,seed,gain=.5,ridge=false){
  const out=new Float32Array(n*n);let a=1,s=0;for(let o=0;o<oct;o++){const k=noise(n,Math.min(n,cells<<o),seed+o*17);for(let i=0;i<out.length;i++)out[i]+=a*(ridge?1-Math.abs(k[i]*2-1):k[i]);s+=a;a*=gain}
  for(let i=0;i<out.length;i++)out[i]/=s;return out
}
/* cells like gravel or cracked rock: nearest and second nearest point */
function cellsOf(n,c,seed){
  const r=rng(seed),px=new Float32Array(c*c),py=new Float32Array(c*c),v=new Float32Array(c*c);for(let i=0;i<c*c;i++){px[i]=r();py[i]=r();v[i]=r()}
  const A=new Float32Array(n*n),E=new Float32Array(n*n),V=new Float32Array(n*n),q=c/n;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x*q,w=y*q,i=u|0,j=w|0;let a=9,b=9,k=0;
    for(let m=-1;m<=1;m++)for(let l=-1;l<=1;l++){const ii=(i+l+c)%c,jj=(j+m+c)%c,t=jj*c+ii,dx=i+l+px[t]-u,dy=j+m+py[t]-w,d=dx*dx+dy*dy;if(d<a){b=a;a=d;k=v[t]}else if(d<b)b=d}
    const o=y*n+x;A[o]=Math.sqrt(a);E[o]=Math.sqrt(b)-Math.sqrt(a);V[o]=k}
  return {A,E,V}
}
const level=(a,mean=.5,sd=.16)=>{let m=0,s=0;for(const v of a)m+=v;m/=a.length;for(const v of a)s+=(v-m)**2;s=Math.sqrt(s/a.length)||1;const o=new Float32Array(a.length);for(let i=0;i<a.length;i++)o[i]=clamp(mean+(a[i]-m)/s*sd,0,1);return o};
function pack(n,r,g,b,a,mips=true,aniso=8){
  const d=new Uint8Array(n*n*4);for(let i=0;i<n*n;i++){d[i*4]=r[i]*255;d[i*4+1]=g[i]*255;d[i*4+2]=b[i]*255;d[i*4+3]=a[i]*255}
  const t=new DataTexture(d,n,n,RGBAFormat,UnsignedByteType);t.wrapS=t.wrapT=RepeatWrapping;t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=aniso;t.colorSpace=NoColorSpace;t.needsUpdate=true;return t
}
const slopes=(h,n,k)=>{const x=new Float32Array(n*n),y=new Float32Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=j*n+i;x[o]=clamp(.5+(h[j*n+(i+n-1)%n]-h[j*n+(i+1)%n])*k,0,1);y[o]=clamp(.5+(h[((j+n-1)%n)*n+i]-h[((j+1)%n)*n+i])*k,0,1)}return [x,y]};
/* detail: r grass, g rock, b gravel and soil, a soft noise - all with mean one half, so that 2 x value leaves the picture's brightness alone */
export function groundTextures(n=512){
  const [c,g]=canvas(n),r=rng(5);g.fillStyle='#5a5a5a';g.fillRect(0,0,n,n);
  for(let i=0;i<n*22;i++){
    const x=r()*n,y=r()*n,a=r()*6.283,l=(4+r()*13)*n/512,v=30+r()*175|0,bend=(r()-.5)*7;g.strokeStyle=`rgba(${v},${v},${v},.7)`;g.lineWidth=(.7+r()*1.3)*n/512;
    for(const ox of x<20?[0,n]:x>n-20?[0,-n]:[0])for(const oy of y<20?[0,n]:y>n-20?[0,-n]:[0]){g.beginPath();g.moveTo(x+ox,y+oy);g.quadraticCurveTo(x+ox+Math.cos(a)*l*.5+bend,y+oy+Math.sin(a)*l*.5,x+ox+Math.cos(a)*l,y+oy+Math.sin(a)*l);g.stroke()}
  }
  const im=g.getImageData(0,0,n,n).data,grass=new Float32Array(n*n);for(let i=0;i<grass.length;i++)grass[i]=im[i*4]/255;
  const rid0=fbm(n,4,7,11,.6,true),soft=fbm(n,4,6,31,.55),wx=fbm(n,5,3,71),wy=fbm(n,5,3,72),rock=new Float32Array(n*n),rid=new Float32Array(n*n),lay=fbm(n,3,5,81,.62,true);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=((x+(wx[y*n+x]-.5)*n*.16)%n+n)%n|0,b=((y+(wy[y*n+x]-.5)*n*.16)%n+n)%n|0;rid[y*n+x]=Math.pow(rid0[b*n+a],1.6)*.7+lay[((b*3)%n)*n+(a>>1)]*.5}
  // plates with edges, and thin winding cracks
  const p1=fbm(n,6,5,91,.55),p2=fbm(n,11,4,92,.55),k1=fbm(n,7,4,93,.5),k2=fbm(n,15,3,94,.5),stp=(v,s)=>{const u=v*s,f=u-Math.floor(u);return (Math.floor(u)+smooth(.0,.22,f))/s};
  for(let i=0;i<rock.length;i++)rock[i]=rid[i]*.55+soft[i]*.25+stp(p1[i],11)*1.1+stp(p2[i],9)*.65-smooth(.016,.002,Math.abs(k1[i]-.5))*.30-smooth(.016,.003,Math.abs(k2[i]-.5))*.17;
  const s1=cellsOf(n,26,3),s2=cellsOf(n,61,4),fine=noise(n,n/2,9),grav=new Float32Array(n*n);
  const rough=fbm(n,24,4,57,.72);for(let i=0;i<grav.length;i++){const big=s1.V[i]>.80?smooth(.40,.16,s1.A[i])*(.35+(s1.V[i]-.8)*2):0,sm=s2.V[i]>.6?smooth(.46,.12,s2.A[i])*(s2.V[i]-.42):0;grav[i]=rough[i]*1.1+big*.42+sm*.5+fine[i]*.16+soft[i]*.3}
  const G=level(grass,.5,.17),R=level(rock,.5,.19),B=level(grav,.5,.17),A=level(soft,.5,.2);
  const det=pack(n,G,R,B,A),[rx,ry]=slopes(rock,n,1.9),[gx,gy]=slopes(grav,n,1.0),nor=pack(n,rx,ry,gx,gy);
  return {det,nor}
}
/* asphalt: r grain, g cracks and tar joints, b patches and stains, a small stones that shine */
export function asphaltTexture(n=512){
  const a=noise(n,n/2,41),b=noise(n,n/4,42),c=cellsOf(n,120,43),big=fbm(n,4,5,44,.55),[cv,g]=canvas(n),r=rng(77);
  g.fillStyle='#000';g.fillRect(0,0,n,n);g.lineCap='round';
  for(let k=0;k<9;k++){let x=r()*n,y=r()*n,d=r()*6.28;for(let i=0;i<46;i++){const x2=x+Math.cos(d)*n/70,y2=y+Math.sin(d)*n/70;g.strokeStyle=`rgba(255,255,255,${.35+r()*.5})`;g.lineWidth=(.7+r()*1.1)*n/512;for(const ox of [-n,0,n])for(const oy of [-n,0,n]){g.beginPath();g.moveTo(x+ox,y+oy);g.lineTo(x2+ox,y2+oy);g.stroke()}x=x2;y=y2;d+=(r()-.5)*1.5}}
  const im=g.getImageData(0,0,n,n).data,R=new Float32Array(n*n),C=new Float32Array(n*n),A=new Float32Array(n*n);
  for(let i=0;i<R.length;i++){R[i]=a[i]*.5+b[i]*.35+c.V[i]*.4-smooth(.18,0,c.E[i])*.25;C[i]=im[i*4]/255;A[i]=c.V[i]>.82?smooth(.5,.1,c.A[i]):0}
  return pack(n,level(R,.5,.16),C,level(big,.5,.2),A,true,16)
}
/* a cluster of leaves / a branch with needles / a palm leaf, white with shading, tinted later */
export function leafAtlas(n=1024){
  const [c,g]=canvas(n),r=rng(12),h=n/2,leaf=(x,y,a,l,w,v)=>{g.save();g.translate(x,y);g.rotate(a);const q=g.createLinearGradient(0,-w,0,w);q.addColorStop(0,`rgb(${v*1.12|0},${v*1.12|0},${v|0})`);q.addColorStop(1,`rgb(${v*.72|0},${v*.74|0},${v*.62|0})`);g.fillStyle=q;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(l*.3,-w,l*.75,-w*.9,l,0);g.bezierCurveTo(l*.75,w*.9,l*.3,w,0,0);g.fill();g.restore()};
  g.clearRect(0,0,n,n);
  // 0,0: broad leaves
  g.save();g.beginPath();g.rect(0,0,h,h);g.clip();
  for(let i=0;i<820;i++){const a=r()*6.283,d=Math.sqrt(r())*h*.43,v=85+i/820*125+r()*35;leaf(h/2+Math.cos(a)*d,h/2+Math.sin(a)*d,a+(r()-.5)*2.4,h*(.030+r()*.032),h*(.009+r()*.009),v)}g.restore();
  // 1,0: a spray of needles (spruce): twig along x, needles both sides, hanging a little
  g.save();g.beginPath();g.rect(h,0,h,h);g.clip();g.translate(h,h/2);
  const twig=(x0,y0,ang,len,dep)=>{const sx=Math.cos(ang),sy=Math.sin(ang);g.strokeStyle='rgb(92,74,58)';g.lineWidth=h*.008*(dep?1:1.7);g.beginPath();g.moveTo(x0,y0);g.lineTo(x0+sx*len,y0+sy*len);g.stroke();
    for(let t=.04;t<1;t+=.011/(len/h)){const x=x0+sx*len*t,y=y0+sy*len*t,ln=h*.042*(1-t*.45)*(dep?.85:1);for(const s of [-1,1]){const v=95+r()*120|0;g.strokeStyle=`rgb(${v*.95|0},${v},${v*.82|0})`;g.lineWidth=h*.0062;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(ang+s*(.75+r()*.4))*ln,y+Math.sin(ang+s*(.75+r()*.4))*ln);g.stroke()}}};
  for(let i=0;i<11;i++){const t=.1+i*.078;for(const s of [-1,1])twig(h*t,0,s*(.72-t*.25),h*(.43*(1-t)+.05),1)}twig(h*.01,0,0,h*.94,0);g.restore();
  // 0,1: small grey-green leaves (olive, holm oak, shrub)
  g.save();g.beginPath();g.rect(0,h,h,h);g.clip();for(let i=0;i<620;i++){const a=r()*6.283,d=Math.sqrt(r())*h*.42,v=95+i/620*110+r()*40;leaf(h/2+Math.cos(a)*d,h*1.5+Math.sin(a)*d,r()*6.283,h*(.03+r()*.035),h*(.006+r()*.008),v)}g.restore();
  // 1,1: pine tufts, needles in stars; a palm leaf reads well from it too
  g.save();g.beginPath();g.rect(h,h,h,h);g.clip();for(let i=0;i<70;i++){const a=r()*6.283,d=Math.sqrt(r())*h*.36,x=h*1.5+Math.cos(a)*d,y=h*1.5+Math.sin(a)*d,b=80+i/70*100;for(let k=0;k<34;k++){const q=r()*6.283,l=h*(.045+r()*.05),v=b+r()*60|0;g.strokeStyle=`rgb(${v*.93|0},${v},${v*.76|0})`;g.lineWidth=h*.0055;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(q)*l,y+Math.sin(q)*l*.8);g.stroke()}}g.restore();
  // colour under the transparent parts, or edges turn black in the small versions
  const im=g.getImageData(0,0,n,n),d=im.data;for(let i=0;i<d.length;i+=4)if(d[i+3]<8){d[i]=118;d[i+1]=124;d[i+2]=100;d[i+3]=0}
  const t=new DataTexture(new Uint8Array(d.buffer),n,n,RGBAFormat,UnsignedByteType);t.magFilter=LinearFilter;t.minFilter=LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.colorSpace=SRGBColorSpace;t.needsUpdate=true;return t
}
export {canvas,noise,fbm};
