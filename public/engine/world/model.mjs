/* A small modelling kit: every part of the three vehicles is built from these shapes, in metres.
   No library needed, so the ambient light can also be baked in Node (test/bake.mjs).
   A shape is {p,n,uv,i}: flat arrays. Model collects shapes with a surface each and gives one mesh. */
export const rad=Math.PI/180;
export const mix=(a,b,t)=>a+(b-a)*t;
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};

/* affine 3x4, row by row */
export const I=[1,0,0,0,0,1,0,0,0,0,1,0];
export const T=(x,y,z)=>[1,0,0,x,0,1,0,y,0,0,1,z];
export const S=(x,y=x,z=x)=>[x,0,0,0,0,y,0,0,0,0,z,0];
export const RX=a=>{const c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,0,c,-s,0,0,s,c,0]};
export const RY=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,0,s,0,0,1,0,0,-s,0,c,0]};
export const RZ=a=>{const c=Math.cos(a),s=Math.sin(a);return[c,-s,0,0,s,c,0,0,0,0,1,0]};
export function mul(a,b){
  const o=new Array(12);
  for(let r=0;r<3;r++)for(let c=0;c<4;c++)o[r*4+c]=a[r*4]*b[c]+a[r*4+1]*b[4+c]+a[r*4+2]*b[8+c]+(c===3?a[r*4+3]:0);
  return o
}
export const at=(...m)=>m.reduce(mul);
export const apply=(m,p)=>[m[0]*p[0]+m[1]*p[1]+m[2]*p[2]+m[3],m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]];

/* vectors */
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const sc=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const len=a=>Math.hypot(a[0],a[1],a[2]);
export const norm=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
export const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];

/* a smooth curve through points (2 or 3 numbers each); closed or open; centripetal enough for our use */
export function curve(pts,{closed=false,tension=.5}={}){
  const n=pts.length,d=pts[0].length;
  return t=>{
    const s=closed?((t%1)+1)%1*n:clamp(t)*(n-1),i=Math.min(Math.floor(s),closed?n-1:n-2),f=s-i;
    const g=k=>closed?pts[(k+n*2)%n]:pts[Math.min(n-1,Math.max(0,k))];
    const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2),o=[];
    for(let k=0;k<d;k++){
      const m0=(c[k]-a[k])*tension,m1=(e[k]-b[k])*tension,f2=f*f,f3=f2*f;
      o.push((2*f3-3*f2+1)*b[k]+(f3-2*f2+f)*m0+(-2*f3+3*f2)*c[k]+(f3-f2)*m1)
    }
    return o
  }
}
/* a line with rounded corners: straight between the points, radius r at each */
export function rounded(pts,r,steps=4,closed=false){
  const out=[],n=pts.length;
  for(let i=0;i<n;i++){
    if(!closed&&(i===0||i===n-1)){out.push(pts[i]);continue}
    const p=pts[i],a=pts[(i-1+n)%n],b=pts[(i+1)%n],R=Array.isArray(r)?r[i]:r;
    const la=Math.hypot(...a.map((v,k)=>v-p[k])),lb=Math.hypot(...b.map((v,k)=>v-p[k])),q=Math.min(R,la*.49,lb*.49);
    const A=p.map((v,k)=>v+(a[k]-v)*q/la),B=p.map((v,k)=>v+(b[k]-v)*q/lb);
    for(let s=0;s<=steps;s++){const t=s/steps;out.push(p.map((v,k)=>(1-t)*(1-t)*A[k]+2*t*(1-t)*v+t*t*B[k]))}
  }
  return out
}

/* a grid of points fn(u,v), normals from the neighbours, uv in metres. see = a point on the visible side. */
export function surf(fn,nu,nv,{wrapU=false,wrapV=false,see=null,flip=false,uv=null}={}){
  const U=nu+1,V=nv+1,P=[];
  for(let j=0;j<V;j++)for(let i=0;i<U;i++)P.push(fn(i/nu,j/nv));
  const g=(i,j)=>P[j*U+i],p=[],n=[],t=[],ix=[];
  const lu=[0],lv=[0];
  for(let i=1;i<U;i++){let s=0;for(let j=0;j<V;j++)s+=len(sub(g(i,j),g(i-1,j)));lu.push(lu[i-1]+s/V)}
  for(let j=1;j<V;j++){let s=0;for(let i=0;i<U;i++)s+=len(sub(g(i,j),g(i,j-1)));lv.push(lv[j-1]+s/U)}
  let facing=0;
  for(let j=0;j<V;j++)for(let i=0;i<U;i++){
    const i0=i>0?i-1:wrapU?nu-1:0,i1=i<nu?i+1:wrapU?1:nu,j0=j>0?j-1:wrapV?nv-1:0,j1=j<nv?j+1:wrapV?1:nv;
    let N=cross(sub(g(i1,j),g(i0,j)),sub(g(i,j1),g(i,j0)));
    if(len(N)<1e-12){const jj=j<V/2?Math.min(nv,j+1):Math.max(0,j-1),k=j<V/2?Math.min(nv,j+2):Math.max(0,j-2);N=cross(sub(g(i1,jj),g(i0,jj)),j<V/2?sub(g(i,k),g(i,j)):sub(g(i,j),g(i,k)))}
    N=norm(N);const q=g(i,j);
    if(see)facing+=dot(N,norm(sub(see,q)));
    p.push(...q);n.push(...N);if(uv)t.push(...uv(i/nu,j/nv));else t.push(lu[i],lv[j])
  }
  if(see&&facing<0)flip=!flip;
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*U+i,b=a+1,c=a+U,d=c+1;flip?ix.push(a,c,b,b,c,d):ix.push(a,b,c,b,d,c)}
  if(flip)for(let k=0;k<n.length;k++)n[k]=-n[k];
  return {p,n,uv:t,i:ix}
}
/* frames along a line of points; up given = fixed, else carried along */
function frames(path,closed,up){
  const N=path.length,out=[];let u=null;
  for(let k=0;k<N;k++){
    const a=path[closed?(k-1+N)%N:Math.max(0,k-1)],b=path[closed?(k+1)%N:Math.min(N-1,k+1)],t=norm(sub(b,a));
    let w=up?(typeof up==='function'?up(k/(closed?N:N-1)):up):u||(Math.abs(t[1])<.9?[0,1,0]:[1,0,0]);
    const s=norm(cross(t,w));w=norm(cross(s,t));u=w;out.push({o:path[k],t,s,w})
  }
  return out
}
/* a flat outline [[x,y]..] (closed) carried along a path; scale(t) may change it on the way */
export function sweep(outline,path,{closed=false,up=null,scale=null,caps=true,twist=0}={}){
  const F=frames(path,closed,up),K=outline.length,N=F.length,rows=closed?N:N-1;
  const pt=(i,j)=>{
    const f=F[j%N],k=scale?scale(closed?j/N:j/(N-1)):1,kx=Array.isArray(k)?k[0]:k,ky=Array.isArray(k)?k[1]:k,o=outline[i%K];
    const a=twist*j/rows,c=Math.cos(a),s=Math.sin(a),x=(o[0]*c-o[1]*s)*kx,y=(o[0]*s+o[1]*c)*ky;
    return add(f.o,add(sc(f.s,x),sc(f.w,y)))
  };
  let area=0;for(let i=0;i<K;i++){const a=outline[i],b=outline[(i+1)%K];area+=a[0]*b[1]-b[0]*a[1]}
  const m=surf((u,v)=>pt(Math.round(u*K),Math.round(v*rows)),K,rows,{wrapU:true,wrapV:closed,flip:area>0});
  if(!closed&&caps)for(const e of [0,rows]){
    const f=F[e],nrm=sc(f.t,e?1:-1),b=m.p.length/3;let c=[0,0,0];
    for(let i=0;i<K;i++){const q=pt(i,e);c=add(c,sc(q,1/K));m.p.push(...q);m.n.push(...nrm);m.uv.push(outline[i][0],outline[i][1])}
    m.p.push(...c);m.n.push(...nrm);m.uv.push(0,0);
    for(let i=0;i<K;i++){const j=(i+1)%K;(e?area<0:area>0)?m.i.push(b+K,b+i,b+j):m.i.push(b+K,b+j,b+i)}
  }
  return m
}
export const circle=(r,n=12,ry=r)=>Array.from({length:n},(_,k)=>[Math.cos(k/n*2*Math.PI)*r,Math.sin(k/n*2*Math.PI)*ry]);
export const tube=(path,r,n=10,o={})=>sweep(circle(1,n),path,{...o,scale:typeof r==='function'?r:()=>r});
/* rounded rectangle outline */
export function rrect(w,h,r,s=3){
  const o=[],R=Array.isArray(r)?r:[r,r,r,r],c=[[w/2,h/2,0],[-w/2,h/2,90],[-w/2,-h/2,180],[w/2,-h/2,270]];
  c.forEach(([x,y,a],k)=>{const q=Math.min(R[k],w/2,h/2);for(let i=0;i<=s;i++){const t=(a+90*i/s)*rad;o.push([x-Math.sign(x)*q+Math.cos(t)*q,y-Math.sign(y)*q+Math.sin(t)*q])}});
  return o
}
/* box with round edges */
export function rbox(w,h,d,r=.004,s=2){
  const q=Math.min(r,w/2,h/2,d/2),m={p:[],n:[],uv:[],i:[]},st=[];
  for(let k=0;k<=s;k++)st.push([-1,Math.tan((-45+45*k/s)*rad)]);
  for(let k=0;k<=s;k++)st.push([1,Math.tan(45*k/s*rad)]);
  const H=[w/2-q,h/2-q,d/2-q];
  for(let ax=0;ax<3;ax++)for(const sg of [1,-1]){
    const a=(ax+1)%3,b=(ax+2)%3,base=m.p.length/3,N=st.length;
    for(const [sb,tb] of st)for(const [sa,ta] of st){
      const D=[0,0,0];D[ax]=sg;D[a]=ta;D[b]=tb;const n=norm(D),c=[0,0,0];c[ax]=sg*H[ax];c[a]=sa*H[a];c[b]=sb*H[b];
      const p=add(c,sc(n,q));m.p.push(...p);m.n.push(...n);m.uv.push(p[a],p[b])
    }
    for(let j=0;j<N-1;j++)for(let i=0;i<N-1;i++){const e=base+j*N+i,f=e+1,g=e+N,k=g+1;sg>0?m.i.push(e,f,g,f,k,g):m.i.push(e,g,f,f,g,k)}
  }
  return m
}
/* turned part around the y axis; profile [[r,y]..] going up or from the outside inwards = visible from outside or above; a null cuts it into hard edges */
export function lathe(profile,n=32,{arc=1,from=0}={}){
  const out={p:[],n:[],uv:[],i:[]};let part=[];
  const flush=()=>{
    if(part.length>1){const q=part;
      const g=(u,v)=>{const s=v*(q.length-1),i=Math.min(q.length-2,Math.floor(s)),f=s-i,r=mix(q[i][0],q[i+1][0],f),y=mix(q[i][1],q[i+1][1],f),a=(from+u*arc)*2*Math.PI;return[Math.cos(a)*r,y,Math.sin(a)*r]};
      join(out,surf(g,n,q.length-1,{wrapU:arc===1,flip:true}))}
    part=[]
  };
  for(const q of [...profile,null]){if(q)part.push(q);else flush()}
  return out
}
export function join(a,b){const o=a.p.length/3;for(const v of b.p)a.p.push(v);for(const v of b.n)a.n.push(v);for(const v of b.uv)a.uv.push(v);for(const v of b.i)a.i.push(v+o);return a}
/* filled star-shaped outline (seen from +z) with a rounded edge and a thickness */
export function plate(outline,thick,bevel=.0015,steps=2){
  const K=outline.length,c=[0,0];for(const o of outline){c[0]+=o[0]/K;c[1]+=o[1]/K}
  let area=0;for(let i=0;i<K;i++){const a=outline[i],b=outline[(i+1)%K];area+=a[0]*b[1]-b[0]*a[1]}
  const O=area>0?outline:[...outline].reverse();
  const nrm=O.map((o,i)=>{const a=O[(i-1+K)%K],b=O[(i+1)%K],x=b[1]-a[1],y=-(b[0]-a[0]),l=Math.hypot(x,y)||1;return[x/l,y/l]});
  const row=[];for(let s=0;s<=steps;s++){const t=s/steps*90*rad;row.push([bevel*(1-Math.sin(t)),thick/2-bevel*(1-Math.cos(t)) ])}
  const prof=[...row.map(([i,z])=>[i,z]),...row.slice().reverse().map(([i,z])=>[i,-z])];
  const m=surf((u,v)=>{const i=Math.round(u*K)%K,[ins,z]=prof[Math.round(v*(prof.length-1))];return[O[i][0]-nrm[i][0]*ins,O[i][1]-nrm[i][1]*ins,z]},K,prof.length-1,{wrapU:true,flip:true});
  for(const e of [1,-1]){
    const b=m.p.length/3;
    for(let i=0;i<K;i++){m.p.push(O[i][0]-nrm[i][0]*bevel,O[i][1]-nrm[i][1]*bevel,e*thick/2);m.n.push(0,0,e);m.uv.push(O[i][0],O[i][1])}
    m.p.push(c[0],c[1],e*thick/2);m.n.push(0,0,e);m.uv.push(c[0],c[1]);
    for(let i=0;i<K;i++){const j=(i+1)%K;e>0?m.i.push(b+K,b+i,b+j):m.i.push(b+K,b+j,b+i)}
  }
  return m
}
/* thread: small rounded stitches lying on a line of points with given surface normals */
export function stitches(path,normal,{size=.0062,gap=.0034,r=.0008,slant=0,lift=.0003}={}){
  const m={p:[],n:[],uv:[],i:[]},L=[0];for(let k=1;k<path.length;k++)L.push(L[k-1]+len(sub(path[k],path[k-1])));
  const total=L.at(-1),step=size+gap,N=Math.floor(total/step);let k=0;
  const pos=s=>{while(k<L.length-2&&L[k+1]<s)k++;while(k>0&&L[k]>s)k--;return[lerp(path[k],path[k+1],(s-L[k])/(L[k+1]-L[k]||1)),(k+(s-L[k])/(L[k+1]-L[k]||1))/(path.length-1)]};
  for(let q=0;q<N;q++){
    const s=(q+.5)*step+(total-N*step)/2,[a,ta]=pos(s-size/2),[b]=pos(s+size/2),n=norm(typeof normal==='function'?normal(ta,a):normal);
    let t=norm(sub(b,a)),w=norm(cross(t,n));
    if(slant){t=norm(add(t,sc(w,slant)));w=norm(cross(t,n))}
    const o=add(lerp(a,b,.5),sc(n,lift)),h=size/2,base=m.p.length/3;
    /* five points across, three along, low in the ends */
    for(const [x,y] of [[-1,0],[0,1],[1,0]]){
      const e=.35+.65*(1-Math.abs(x)),yy=y*r*1.5;
      for(const z of [-1,0,1]){const v=add(o,add(sc(t,x*h),add(sc(w,z*r*e*1.25),sc(n,(z?0:1)*yy))));m.p.push(...v);m.n.push(...norm(add(n,add(sc(w,z*.9),sc(t,x*.35)))));m.uv.push(0,0)}
    }
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){const e=base+i*3+j;m.i.push(e,e+3,e+1,e+1,e+3,e+4)}
  }
  /* face them towards the normal */
  for(let i=0;i<m.i.length;i+=3){const [a,b,c]=[m.i[i],m.i[i+1],m.i[i+2]],g=v=>m.p.slice(v*3,v*3+3),N2=cross(sub(g(b),g(a)),sub(g(c),g(a)));if(dot(N2,m.n.slice(a*3,a*3+3))<0){m.i[i+1]=c;m.i[i+2]=b}}
  return m
}

/* colours: #hex to linear */
export const lin=h=>{const v=parseInt(h.slice(1),16);return[v>>16,v>>8&255,v&255].map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4})};
/* a surface: colour, roughness, metal, leather grain, woven pattern, light of its own */
export const look=(hex,rough,metal=0,grain=0,weave=0,glow=0)=>({c:lin(hex),rough,metal,grain,weave,glow});

export class Model{
  constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];this.m=[];this.e=[];this.i=[];this.tf=I}
  add(shape,surface,...m){
    const M=m.length?at(this.tf,...m):this.tf,o=this.p.length/3;
    const [a,b,c,,d,e,f,,g,h,k]=M,C=[e*k-f*h,f*g-d*k,d*h-e*g,c*h-b*k,a*k-c*g,b*g-a*h,b*f-c*e,c*d-a*f,a*e-b*d];
    const det=a*C[0]+b*C[1]+c*C[2],s=det<0?-1:1;
    for(let q=0;q<shape.p.length;q+=3){
      this.p.push(...apply(M,[shape.p[q],shape.p[q+1],shape.p[q+2]]));
      const x=shape.n[q],y=shape.n[q+1],z=shape.n[q+2],N=norm([C[0]*x+C[1]*y+C[2]*z,C[3]*x+C[4]*y+C[5]*z,C[6]*x+C[7]*y+C[8]*z]);
      this.n.push(N[0]*s,N[1]*s,N[2]*s);
      const col=typeof surface.c==='function'?surface.c(this.p.slice(-3)):surface.c;
      this.c.push(...col);this.m.push(surface.rough,surface.metal,surface.grain,surface.weave);this.e.push(surface.glow)
    }
    for(const v of shape.uv)this.uv.push(v);
    for(let q=0;q<shape.i.length;q+=3)s>0?this.i.push(shape.i[q]+o,shape.i[q+1]+o,shape.i[q+2]+o):this.i.push(shape.i[q]+o,shape.i[q+2]+o,shape.i[q+1]+o);
    return this
  }
  get triangles(){return this.i.length/3}
  get vertices(){return this.p.length/3}
}
