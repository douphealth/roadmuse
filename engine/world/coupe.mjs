// The orange coupe of the first page, seen from outside. One smooth skin; windows, grille and joints lie on that same skin.
// Metres, x right, y up from the road, z back; the driver of the seat view sits at x -0.35, z 0.15.
import {Group,Mesh,BufferGeometry,BufferAttribute,MeshPhysicalMaterial,MeshStandardMaterial,MeshBasicMaterial,TorusGeometry,SphereGeometry,CylinderGeometry,LatheGeometry,ExtrudeGeometry,Shape,PlaneGeometry,Vector2,Vector3,CanvasTexture,DoubleSide,Color} from '../lib/three.mjs';
import {clamp,mix} from './util.mjs';
// stations along the car: z, then across from the sill to the middle: 9 points (x,y)
const ST=[
 [-2.035,.42,.33,.47,.38,.49,.46,.48,.535,.43,.57,.36,.59,.27,.60,.14,.607,.61],
 [-1.95,.56,.25,.64,.33,.665,.44,.655,.575,.59,.64,.50,.65,.37,.647,.19,.647,.647],
 [-1.76,.66,.19,.735,.29,.752,.44,.742,.63,.675,.725,.54,.712,.39,.692,.20,.688,.688],
 [-1.45,.70,.17,.775,.28,.787,.45,.777,.68,.695,.795,.54,.765,.39,.735,.20,.73,.73],
 [-1.10,.71,.165,.785,.28,.795,.46,.785,.71,.70,.832,.555,.81,.41,.782,.21,.777,.777],
 [-.82,.71,.165,.785,.28,.795,.47,.785,.73,.705,.852,.61,.852,.47,.845,.24,.848,.85],
 [-.64,.71,.165,.785,.28,.795,.47,.785,.74,.71,.864,.665,.878,.545,.90,.29,.925,.932],
 [-.44,.71,.165,.785,.28,.796,.47,.786,.75,.715,.872,.675,.892,.558,1.065,.30,1.105,1.115],
 [-.22,.71,.165,.785,.28,.797,.47,.787,.755,.72,.878,.68,.90,.545,1.205,.30,1.25,1.262],
 [.12,.71,.165,.785,.28,.798,.47,.79,.76,.725,.884,.682,.908,.535,1.262,.29,1.305,1.318],
 [.50,.71,.165,.788,.28,.80,.47,.795,.768,.73,.89,.684,.913,.53,1.243,.29,1.288,1.302],
 [.84,.71,.17,.795,.28,.81,.47,.808,.778,.745,.893,.68,.913,.522,1.158,.285,1.207,1.222],
 [1.16,.71,.18,.80,.29,.822,.47,.822,.782,.755,.884,.655,.905,.505,1.035,.275,1.083,1.097],
 [1.46,.70,.20,.79,.30,.815,.46,.812,.752,.745,.848,.615,.872,.47,.925,.255,.957,.967],
 [1.74,.66,.25,.755,.32,.782,.45,.775,.695,.71,.775,.575,.80,.42,.823,.22,.840,.845],
 [1.93,.60,.31,.69,.36,.722,.45,.715,.62,.66,.69,.535,.71,.39,.722,.20,.732,.735],
 [2.035,.52,.37,.61,.40,.645,.46,.64,.565,.60,.61,.49,.625,.36,.632,.19,.638,.64]
];
const cr=(p,q,r,s,f)=>q+.5*f*(r-p+f*(2*p-5*q+4*r-s+f*(3*(q-r)+s-p)));
/* point of the skin: z along the car, s = 0 (sill) .. 8 (middle line) .. 16 (sill on the other side) */
const cache=new Map();
function row(z){
  const k=Math.round(z*2000);let R=cache.get(k);if(R)return R;let i=0;while(i<ST.length-2&&ST[i+1][0]<z)i++;const a=ST[Math.max(0,i-1)],b=ST[i],c=ST[i+1],d=ST[Math.min(ST.length-1,i+2)],f=clamp((z-b[0])/(c[0]-b[0]),0,1);
  R=[];for(let q=0;q<9;q++){const x=q<8?1+q*2:-1,y=q<8?2+q*2:17,g=(u)=>u<0?0:cr(a[u],b[u],c[u],d[u],f);R.push([x<0?0:g(x),g(y)])}cache.set(k,R);return R
}
export function skin(z,s){
  const side=s>8?-1:1,t=s>8?16-s:s,R=row(z),i=Math.min(7,t|0),f=t-i,m=j=>j<0?R[0]:j>8?[-R[16-j][0],R[16-j][1]]:R[j],a=m(i-1),b=m(i),c=m(i+1),d=m(i+2);
  return [side*-1*-cr(a[0],b[0],c[0],d[0],f),cr(a[1],b[1],c[1],d[1],f),z]
}
function mesh(P,w,mat,flip){
  const n=P.length/3/w,I=[];for(let k=0;k<n-1;k++)for(let q=0;q<w-1;q++){const a=k*w+q,b=a+1,c=a+w,d=c+1;flip?I.push(a,b,c,b,d,c):I.push(a,c,b,b,c,d)}
  const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(P),3));g.setIndex(I);g.computeVertexNormals();const m=new Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m
}
const nrm=(z,s)=>{const e=.004,a=skin(z-e,s),b=skin(z+e,s),c=skin(z,Math.max(0,s-.02)),d=skin(z,Math.min(16,s+.02)),u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-c[0],d[1]-c[1],d[2]-c[2]];let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=Math.hypot(...n)||1;n=n.map(q=>q/l);const o=[skin(z,s)[0],skin(z,s)[1]-.6];if(n[0]*o[0]+n[1]*o[1]<0)n=n.map(q=>-q);return n};
const lifted=(z,s,h)=>{const p=skin(z,s),n=nrm(z,s);return [p[0]+n[0]*h,p[1]+n[1]*h,p[2]+n[2]*h]};
/* a piece of the skin, a little above it; f(u,v) -> [z,s] */
function patch(f,nu,nv,h,mat){const P=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)P.push(...lifted(...f(i/nu,j/nv),h));return mesh(P,nu+1,mat)}
/* a thin round rod along points */
export function rod(L,r,mat,seg=6,closed=false){
  const n=L.length,P=[],T=new Vector3(),A=new Vector3(),B=new Vector3(),ref=new Vector3(0,1,0);
  for(let k=0;k<n;k++){const a=L[closed?(k+n-1)%n:Math.max(0,k-1)],b=L[closed?(k+1)%n:Math.min(n-1,k+1)];T.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();ref.set(0,1,0);if(Math.abs(T.y)>.9)ref.set(1,0,0);A.crossVectors(T,ref).normalize();B.crossVectors(T,A);for(let q=0;q<=seg;q++){const g=q/seg*6.2832,c=Math.cos(g)*r,s=Math.sin(g)*r;P.push(L[k][0]+A.x*c+B.x*s,L[k][1]+A.y*c+B.y*s,L[k][2]+A.z*c+B.z*s)}}
  if(closed)P.push(...P.slice(0,(seg+1)*3));return mesh(P,seg+1,mat,true)
}
/* a bar bent round the end of the car: way in plan (x,z), section (out,y) */
function bar(way,sec,mat){
  const P=[],n=way.length;for(let k=0;k<n;k++){const a=way[Math.max(0,k-1)],b=way[Math.min(n-1,k+1)];let nx=b[1]-a[1],nz=-(b[0]-a[0]);const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l;if(nx*way[k][0]+nz*way[k][1]<0){nx=-nx;nz=-nz}for(const [o,y] of sec)P.push(way[k][0]+nx*o,y,way[k][1]+nz*o)}
  return mesh(P,sec.length,mat)
}
const bend=(half,n=6)=>{const p=[...half,...half.slice(0,-1).reverse().map(([x,z])=>[-x,z])],o=[];for(let i=0;i<p.length-1;i++){const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(p.length-1,i+2)];for(let k=0;k<n;k++)o.push([cr(a[0],b[0],c[0],d[0],k/n),cr(a[1],b[1],c[1],d[1],k/n)])}o.push(p.at(-1));return o};
const slab=(w,h,r,d,b=.008)=>{const s=new Shape(),x=w/2-r,y=h/2-r;s.absarc(x,y,r,0,Math.PI/2);s.absarc(-x,y,r,Math.PI/2,Math.PI);s.absarc(-x,-y,r,Math.PI,Math.PI*1.5);s.absarc(x,-y,r,Math.PI*1.5,Math.PI*2);const g=new ExtrudeGeometry(s,{depth:d,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:6});g.translate(0,0,-d/2);return g};
export const AXLE=[-1.17,1.10],R0=.318;
/* H gives a material the haze of the world */
export function coupe(H){
  const car=new Group(),body=new Group(),wheels=[],front=[];car.add(body);
  const cut=`if(vO.y<.70&&abs(vO.x)>.52){float w=min(distance(vO.zy,vec2(${AXLE[0].toFixed(3)},.325)),distance(vO.zy,vec2(${AXLE[1].toFixed(3)},.325)));if(w<.358)discard;}`;
  const paint=H(new MeshPhysicalMaterial({color:new Color().setRGB(.62,.105,.006),roughness:.38,metalness:0,clearcoat:.9,clearcoatRoughness:.04,envMapIntensity:.8,specularIntensity:.3,side:DoubleSide}),{vert:'varying vec3 vO;',begin:'vO=position;',pars:'varying vec3 vO;',map:cut}),
    plain=H(new MeshPhysicalMaterial({color:new Color().setRGB(.62,.105,.006),roughness:.38,clearcoat:.9,clearcoatRoughness:.04,envMapIntensity:.8,specularIntensity:.3,side:DoubleSide})),
    chrome=H(new MeshStandardMaterial({color:0xd6d4d0,roughness:.09,metalness:1,envMapIntensity:1.0,side:DoubleSide})),
    glass=H(new MeshPhysicalMaterial({color:0x0a0f10,roughness:.03,metalness:0,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.5,side:DoubleSide})),
    dark=H(new MeshStandardMaterial({color:0x0c0d0e,roughness:.7,side:DoubleSide})),rubber=H(new MeshStandardMaterial({color:0x111214,roughness:.95})),
    alloy=H(new MeshStandardMaterial({color:0xc9cbcc,roughness:.24,metalness:.95,side:DoubleSide})),
    red=H(new MeshPhysicalMaterial({color:0x7a0303,emissive:0xff1006,emissiveIntensity:.10,roughness:.3,specularIntensity:.4,clearcoat:.5})),amber=H(new MeshPhysicalMaterial({color:0x9a3a02,emissive:0xff8a10,emissiveIntensity:.10,roughness:.3,specularIntensity:.4,clearcoat:.5})),
    head=H(new MeshPhysicalMaterial({color:0xdfe3e2,emissive:0xfff0d0,emissiveIntensity:.05,roughness:.08,clearcoat:1})),plate=H(new MeshStandardMaterial({color:0xe4e2d8,roughness:.5}));
  const put=(g,m,x,y,z,rx=0,ry=0,rz=0,to=body)=>{const e=new Mesh(g,m);e.position.set(x,y,z);e.rotation.set(rx,ry,rz);e.castShadow=e.receiveShadow=true;to.add(e);return e};
  /* the skin */
  {const P=[],NZ=92,NS=64;for(let k=0;k<=NZ;k++){const z=mix(-2.035,2.035,k/NZ);for(let q=0;q<=NS;q++)P.push(...skin(z,q/NS*16))}body.add(mesh(P,NS+1,paint,true));
   for(const [z,d] of [[-2.035,-.03],[2.035,.02]]){const Q=[];for(const f of [1,.72,.36,0])for(let q=0;q<=NS;q++){const p=skin(z,q/NS*16);Q.push(p[0]*f,mix(.49,p[1],f),z+d*(1-f))}body.add(mesh(Q,NS+1,plain,z<0))}}
  /* glass with bright frames */
  const frame=(f,r=.0075,n=60,m=chrome)=>{const L=[];for(let k=0;k<n;k++){const t=k/n*4,e=t|0,g=t-e;L.push(lifted(...(e===0?f(g,0):e===1?f(1,g):e===2?f(1-g,1):f(0,1-g)),.009))}body.add(rod(L,r,m,6,true))};
  const soft=(u,v,k=.12)=>{const a=u*2-1,b=v*2-1;return [(a*Math.sqrt(1-k*b*b*b*b)+1)/2,(b*Math.sqrt(1-k*a*a*a*a)+1)/2]};
  const screen=(u,v)=>{const [a,b]=soft(u,v,.10);return [mix(-.655+.10*Math.abs(a*2-1)**2.4,-.265+.02*Math.abs(a*2-1)**2,b),mix(6.02,9.98,a)]},
    rear=(u,v)=>{const [a,b]=soft(u,v,.16);return [mix(.735,1.325-.05*Math.abs(a*2-1)**3,b),mix(6.12+.12*b,9.88-.12*b,a)]};
  body.add(patch(screen,28,12,.006,glass),patch(rear,28,14,.006,glass));frame(screen);frame(rear,.0095);
  for(const m of [0,1]){const S=s=>m?16-s:s,win=(u,v)=>{const [a,b]=soft(u,v,.10);return [mix(mix(-.505,-.215,b),mix(1.13,.76,b),a),S(mix(5.13,5.90,b))]};
    body.add(patch(win,30,8,.005,glass));frame(win,.0065);
    body.add(rod([0,.25,.5,.75,1].map(v=>lifted(...win(.665-.05*v,v),.010)),.0085,chrome),rod([0,.5,1].map(v=>lifted(...win(.235+.03*v,v),.009)),.0045,chrome));
    // joints of door, bonnet and lid
    const seam=(L,r=.0032)=>body.add(rod(L.map(([z,s])=>lifted(z,S(s),.0006)),r,dark,4));
    const arc=(n,f)=>Array.from({length:n+1},(_,k)=>f(k/n));
    seam(arc(16,t=>[-.60+.03*Math.sin(t*3.1),mix(1.0,5.0,t)]));seam(arc(16,t=>[.545+.05*t*t,mix(1.0,5.0,t)]));seam(arc(24,t=>[mix(-.60,.545,t),1.0]));
    seam(arc(20,t=>[mix(-1.93,-.76,t),mix(6.35,5.55,t)]));seam([[-1.93,6.35],[-1.945,7.2],[-1.95,8]]);seam([[-.76,5.55],[-.735,6.7],[-.725,8]]);
    seam(arc(18,t=>[mix(1.37,1.965,t),mix(6.10,6.0,t)]));seam([[1.965,6.0],[1.975,7],[1.98,8]]);seam([[1.37,6.10],[1.362,7],[1.36,8]]);
    const sx=m?-1:1,h=lifted(.44,S(3.72),.022);body.add(rod([lifted(.34,S(3.7),.004),lifted(.36,S(3.7),.022),h,lifted(.475,S(3.72),.006)],.0085,chrome));
    body.add(rod(arc(20,t=>lifted(mix(-.80,.72,t),S(.92),.006)),.011,chrome));
    // lamps in front
    const L=put(new SphereGeometry(.088,24,16),head,.612*sx,.618,-1.905,0,0,0);L.scale.set(1,1,.45);L.rotation.set(.42,-.18*sx,0);const ring=put(new TorusGeometry(.090,.013,10,32),chrome,.612*sx,.62,-1.898,.42,-.18*sx,0);ring.rotation.copy(L.rotation);
    put(slab(.15,.055,.02,.03),amber,.60*sx,.455,-2.045,0,.30*sx,0);
    // lamps behind: red, amber outside, in a bright frame, bent round the corner
    const lz=2.012;put(slab(.262,.112,.022,.05,.006),chrome,.585*sx,.572,lz-.012,-.10,.30*sx,0);put(slab(.140,.088,.012,.062,.006),red,.535*sx,.572,lz+.005,-.10,.30*sx,0);put(slab(.092,.088,.012,.062,.006),amber,.655*sx,.572,lz-.030,-.10,.30*sx,0);
    // bumper horns, exhaust
    put(slab(.052,.185,.024,.05,.014),chrome,.305*sx,.455,2.145,-.06,0,0);put(slab(.05,.15,.022,.04,.012),chrome,.30*sx,.41,-2.135,.06,0,0)
  }
  for(const x of [-.475,-.395]){put(new CylinderGeometry(.034,.034,.16,18,1,true),chrome,x,.275,2.075,Math.PI/2);put(new CylinderGeometry(.029,.029,.15,14),dark,x,.275,2.074,Math.PI/2)}
  /* grille on the engine lid: dark bed, bright slats */
  const gr=(u,v)=>[mix(1.405,1.555,v),mix(6.22,9.78,u)];body.add(patch(gr,20,4,.004,dark));frame(gr,.006,60);
  for(let k=1;k<8;k++)body.add(rod(Array.from({length:15},(_,i)=>lifted(...gr(.02+.96*i/14,k/8),.010)),.0042,H(new MeshStandardMaterial({color:0x4a4c4e,roughness:.35,metalness:.8})),4));
  /* bumpers in the colour of the car with a bright strip */
  const back=bend([[.808,1.52],[.805,1.72],[.765,1.93],[.66,2.045],[.40,2.10],[0,2.115]]),nose=bend([[.795,-1.60],[.785,-1.78],[.71,-1.96],[.56,-2.055],[.32,-2.105],[0,-2.12]]);
  const sec=(a,b,o)=>[[-.06,a-.01],[-.012,a],[o*.75,a+.022],[o,a+(b-a)*.45],[o*.86,b-.018],[0,b],[-.07,b+.004]];
  body.add(bar(back,sec(.355,.488,.030),plain),bar(nose,sec(.315,.445,.030),plain));
  const strip=y=>[[.018,y-.017],[.040,y-.014],[.044,y],[.040,y+.014],[.018,y+.017]];body.add(bar(back,strip(.448),chrome),bar(nose,strip(.405),chrome));
  body.add(bar(back,[[-.05,.345],[-.04,.27],[-.16,.235]],dark),bar(nose,[[-.05,.305],[-.06,.22],[-.2,.19]],dark));
  put(slab(.44,.105,.008,.012,.002),plate,0,.548,2.052,-.05);put(slab(.40,.088,.008,.012,.002),plate,0,.375,-2.155,.05);
  // floor and wheel houses, so that nothing shines through
  put(slab(1.25,.20,.03,3.7,0),dark,0,.33,0);put(slab(1.0,.42,.03,1.7,0),dark,0,.60,.28);
  for(const z of AXLE)for(const s of [1,-1]){put(new CylinderGeometry(.372,.372,.26,28,1,true,-.35,Math.PI+.7),dark,.66*s,.325,z,0,0,Math.PI/2);put(new CylinderGeometry(.372,.372,.01,28,1,false,-.35,Math.PI+.7),dark,.53*s,.325,z,0,0,Math.PI/2);const lip=[];for(let k=0;k<=26;k++){const a=-.32+k/26*(Math.PI+.64),y=.325+Math.sin(a)*.358,zz=z+Math.cos(a)*.358;let best=.8;for(let t=0;t<=5;t+=.05){const p=skin(zz,t);if(Math.abs(p[1]-y)<.02)best=p[0]}lip.push([(best+.001)*s,y,zz])}body.add(rod(lip.filter(p=>p[1]>.20),.010,plain,6))}
  // mirror on the driver's door
  body.add(rod([[-.735,.885,-.40],[-.80,.93,-.41],[-.835,.965,-.41]],.007,chrome));const mi=put(new SphereGeometry(.058,18,12),chrome,-.845,.985,-.405);mi.scale.set(1,1,.42);
  body.add(rod([[-.16,.905,-.715],[-.30,.93,-.60],[-.44,.965,-.545]],.004,dark),rod([[.22,.905,-.715],[.06,.94,-.60],[-.10,.985,-.52]],.004,dark));
  /* wheels: tyre, bright dish, five petals */
  const tyreG=new LatheGeometry([[.205,-.070],[.262,-.082],[.298,-.078],[.314,-.060],[R0,-.03],[R0,.03],[.314,.060],[.298,.078],[.262,.082],[.205,.070]].map(p=>new Vector2(...p)),40),dish=new LatheGeometry([[.0,.018],[.10,.020],[.165,.012],[.19,.030],[.203,.060],[.213,.074],[.216,.070],[.206,.05]].map(p=>new Vector2(...p)),36),pet=new Shape();
  pet.moveTo(-.020,.045);pet.bezierCurveTo(-.03,.09,-.058,.12,-.050,.165);pet.quadraticCurveTo(0,.196,.050,.165);pet.bezierCurveTo(.058,.12,.03,.09,.020,.045);const petG=new ExtrudeGeometry(pet,{depth:.012,bevelEnabled:true,bevelSize:.005,bevelThickness:.006,bevelSegments:2,curveSegments:8});
  for(const z of AXLE)for(const s of [1,-1]){
    const hub=new Group(),turn=new Group(),face=new Group();hub.position.set(.705*s,R0,z);hub.add(turn);turn.add(face);face.rotation.y=s*Math.PI/2;car.add(hub);const t=put(tyreG,rubber,0,0,0,0,0,Math.PI/2,turn),d=put(dish,dark,0,0,0,Math.PI/2,0,0,face);
    put(new TorusGeometry(.208,.009,8,40),alloy,0,0,.074,0,0,0,face);for(let k=0;k<5;k++)put(petG,alloy,0,0,.026,0,0,k/5*6.2832,face);put(new CylinderGeometry(.036,.046,.05,18),alloy,0,0,.045,Math.PI/2,0,0,face);
    wheels.push([turn,R0]);if(z<0)front.push(hub)}
  return {car,body,wheels,front,red,amber,head}
}
/* soft shadow where the vehicle stands on the road */
export function underShadow(w,l,strength=.62){
  const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d'),im=g.createImageData(64,128);
  for(let y=0;y<128;y++)for(let x=0;x<64;x++){const a=Math.abs(x-31.5)/32,b=Math.abs(y-63.5)/64,d=Math.pow(Math.pow(a,3)+Math.pow(b,3.6),1/3),v=clamp((1-d)/.46,0,1);im.data[(y*64+x)*4+3]=255*strength*v*v*(3-2*v)}
  g.putImageData(im,0,0);const t=new CanvasTexture(c),m=new Mesh(new PlaneGeometry(w,l),new MeshBasicMaterial({map:t,color:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));m.rotation.x=-Math.PI/2;m.position.y=.025;m.renderOrder=4;return m
}
