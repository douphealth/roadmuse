// Scooter and road bicycle with their riders, seen from outside. Built from the cabin's modelling kit (model.mjs), metres,
// forward = -z, origin on the road under the middle. Legs of the cyclist are bent by two-bone geometry and pedal with the cadence.
import {BufferGeometry,BufferAttribute,Mesh,Group,MeshPhysicalMaterial,MeshStandardMaterial,DoubleSide,Matrix4,Vector3} from '../lib/three.mjs';
import {Model,look,surf,sweep,tube,rbox,lathe,curve,rounded,circle,T,S,RX,RY,RZ,mix,clamp,smooth} from './model.mjs';
const orange={...look('#d65a10',.2),c:[.62,.115,.006]},chrome=look('#dcdad4',.12,1),alloy=look('#b9b7b2',.3,1),steel=look('#8c8d8e',.4,1),black=look('#16171a',.6),rubber=look('#151517',.9),cream=look('#e4dac2',.5),skin=look('#b07c5e',.62),
  jacket=look('#34434a',.9),jacketD=look('#273339',.92),jeans=look('#3b5068',.92),glove=look('#6f4629',.62),leather=look('#6e4526',.55),shoe=look('#5a3a24',.6),teal=look('#23666c',.8),short=look('#15171a',.72),sock=look('#e9e5da',.88),white=look('#e6e2d8',.45),mirror=look('#9fb2bd',.06,1),hair=look('#2b1d14',.8),bottle=look('#d9d6cc',.4);
const geo=m=>{const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(m.p),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(m.n),3));g.setAttribute('color',new BufferAttribute(new Float32Array(m.c),3));g.setIndex(m.i);return g};
const ball=([x,y,z],[a,b,c],nu=20,nv=13)=>surf((u,v)=>{const p=u*2*Math.PI,q=v*Math.PI;return [x+a*Math.sin(q)*Math.cos(p),y+b*Math.cos(q),z+c*Math.sin(q)*Math.sin(p)]},nu,nv,{wrapU:true});
/* rows [x,y,z,half width,half depth] along the body */
const loft=(rows,up,n=26,k=20,fold=0)=>{const f=curve(rows),N=n;return sweep(circle(1,k),Array.from({length:N},(_,i)=>f(i/(N-1)).slice(0,3)),{up,scale:t=>{const q=f(t),w=1+fold*Math.sin(t*46)*Math.sin(t*7+1);return [q[3]*w,q[4]*w]}})};
/* rows [x,y,z,radius] along a limb */
const limb=(rows,n=16,k=12,fold=0)=>{const f=curve(rows);return tube(Array.from({length:n},(_,i)=>f(i/(n-1)).slice(0,3)),t=>f(t)[3]*(1+fold*Math.sin(t*38+rows[0][1]*9)),k)};
const flip=(rows,s)=>rows.map(r=>[r[0]*s,...r.slice(1)]);
/* a soft body along z: rows [z, half width, bottom, top, squareness] */
const hull=(rows,nu=30,nv=36)=>{const f=curve(rows);return surf((u,v)=>{const [z,w,a,b,q]=f(v),p=u*2*Math.PI,c=Math.cos(p),s=Math.sin(p),e=2/q;return [Math.sign(c)*Math.abs(c)**e*w,(a+b)/2+Math.sign(s)*Math.abs(s)**e*(b-a)/2,z]},nu,nv,{wrapU:true})};
function kit(H){
  const v={vertexColors:true,side:DoubleSide},M={paint:H(new MeshPhysicalMaterial({...v,roughness:.36,metalness:0,clearcoat:.9,clearcoatRoughness:.07,envMapIntensity:.5})),metal:H(new MeshStandardMaterial({...v,roughness:.22,metalness:.95,envMapIntensity:1})),cloth:H(new MeshStandardMaterial({...v,roughness:.86,metalness:0,envMapIntensity:.55})),
    red:H(new MeshStandardMaterial({color:0x7c0d08,emissive:0xb30f06,emissiveIntensity:.3,roughness:.25})),head:H(new MeshStandardMaterial({color:0xf2f0e8,emissive:0xfff2d8,emissiveIntensity:.1,roughness:.15})),amber:H(new MeshStandardMaterial({color:0xc46a10,roughness:.25}))};
  const set=()=>({paint:new Model(),metal:new Model(),cloth:new Model(),red:new Model(),head:new Model(),amber:new Model()});
  const flush=(s,to)=>{for(const k in s)if(s[k].vertices){const e=new Mesh(geo(s[k]),M[k]);e.castShadow=e.receiveShadow=true;to.add(e)}return to};
  return {M,set,flush}
}
const ring=(R,n)=>Array.from({length:n},(_,k)=>{const a=k/n*2*Math.PI;return [0,Math.cos(a)*R,Math.sin(a)*R]}),round=t=>[0,Math.cos(t*2*Math.PI),Math.sin(t*2*Math.PI)];
/* a helmet: v runs from the crown to the rim; low(sin of the angle, +1 = behind) = how far down the rim goes */
const shell=([x,y,z],[a,b,c],low,nu=44,nv=18)=>surf((u,v)=>{const p=u*2*Math.PI,q=v*low(Math.sin(p));return [x+a*Math.sin(q)*Math.cos(p),y+b*Math.cos(q),z+c*Math.sin(q)*Math.sin(p)]},nu,nv,{wrapU:true});

/* a band laid over a helmet from front to back, x0 beside the middle, w wide, from angle p0 to p1 (0 = crown, minus = front) */
const stripe=([x,y,z],[a,b,c],x0,w,p0,p1)=>surf((u,v)=>{const X=x0+(u-.5)*w,r=Math.sqrt(Math.max(.02,1-(X/a)**2))*1.012,p=mix(p0,p1,v);return [x+X,y+b*r*Math.cos(p),z+c*r*Math.sin(p)]},3,26,{see:[0,3,0]});

export function cyclist(H){
  const {M,set,flush}=kit(H),group=new Group(),wheels=[],s=set(),f=set(),BB=[0,.275,.07];
  /* frame */
  const P=(pts,r)=>s.paint.add(tube(pts,r,12),orange);
  P([[0,.80,-.332],[0,.948,-.287]],.0195);P([[0,.915,-.297],[0,.872,.187]],.0155);P([[0,.825,-.325],[0,.285,.062]],.0195);P([BB,[0,.885,.192]],.0158);
  for(const q of [1,-1]){P([[.030*q,.275,.09],[.058*q,.336,.49]],.0085);P([[.014*q,.868,.188],[.056*q,.336,.49]],.0068);f.paint.add(tube(rounded([[.028*q,.79,-.336],[.049*q,.58,-.405],[.052*q,.336,-.50]],.1,4),t=>.0125-.0035*t,10),orange)}
  f.paint.add(tube([[-.034,.792,-.335],[.034,.792,-.335]],.016,10),orange);
  s.metal.add(tube([[0,.88,.19],[0,.968,.217]],.0132,12),alloy);s.cloth.add(loft([[0,.988,.345,.050,.012],[0,.990,.315,.070,.020],[0,.990,.24,.062,.022],[0,.986,.13,.026,.019],[0,.980,.055,.017,.012]],[0,1,0]),leather);
  s.cloth.add(tube([[0,.62,-.142],[0,.455,-.022]],.0365,16),bottle,T(0,.045,.032));
  /* bar, stem, hoods, levers */
  f.metal.add(tube([[0,.955,-.285],[0,.985,-.383]],.0165,12),alloy);
  for(const q of [1,-1]){f.cloth.add(tube(rounded([[0,.985,-.385],[.165,.985,-.385],[.208,.983,-.43],[.211,.955,-.492],[.214,.885,-.486],[.216,.858,-.42],[.217,.861,-.355]].map(p=>[p[0]*q,p[1],p[2]]),[0,.04,.04,.05,.05,.05,0],5),.0148,10),leather);
    f.cloth.add(limb(flip([[.209,.985,-.44,.0165],[.210,1.005,-.475,.0175],[.2105,1.035,-.505,.0135]],q),10,10),black);f.metal.add(limb(flip([[.2105,1.01,-.512,.006],[.213,.93,-.528,.0055],[.22,.862,-.495,.005]],q),8,8),alloy)}
  /* chain set */
  s.metal.add(lathe([[.098,-.0015],[.098,.0015],[.082,.0015],[.082,-.0015],[.098,-.0015]],40),steel,T(.046,BB[1],BB[2]),RZ(Math.PI/2));s.metal.add(lathe([[.050,-.012],[.052,.0],[.030,.012]],26),steel,T(.036,.336,.49),RZ(Math.PI/2));
  for(const e of [1,-1])s.metal.add(tube([[.046,BB[1]+.095*e,BB[2]],[.040,.336+.046*e-(e<0?.03:0),.485]],.0038,6),black);s.metal.add(tube([[.045,.30,.50],[.043,.235,.515]],.010,8),black);
  /* wheels */
  const wheel=(z,to)=>{const w=set(),g=new Group();w.cloth.add(sweep(circle(1,10),ring(.3235,56),{closed:true,up:round,scale:()=>[.0138,.0135]}),rubber);w.metal.add(sweep(circle(1,8),ring(.300,56),{closed:true,up:round,scale:()=>[.0105,.0155]}),black);
    for(let k=0;k<20;k++){const a=k/20*2*Math.PI,e=k%2?1:-1,b=a+(k%4<2?.4:-.4);w.metal.add(tube([[e*.028,Math.cos(b)*.019,Math.sin(b)*.019],[0,Math.cos(a)*.290,Math.sin(a)*.290]],.0011,3,{caps:false}),alloy)}
    w.metal.add(lathe([[.009,-.05],[.020,-.033],[.011,-.02],[.011,.02],[.020,.033],[.009,.05]],16),steel,RZ(Math.PI/2));flush(w,g);g.position.set(0,.336,z);to.add(g);wheels.push([g,.336])};
  const front=new Group();flush(f,front);wheel(-.50,front);wheel(.49,group);group.add(front);
  /* rider: back bent forward, arms to the hoods */
  const band=p=>{const d=p[1]*.72-p[2]*.69;return d>.95&&d<1.0?cream.c:teal.c};
  s.cloth.add(loft([[0,.965,.300,.120,.070],[0,.990,.262,.158,.110],[0,1.055,.205,.166,.121],[0,1.12,.150,.150,.112]],[0,.6,.8]),short);
  s.cloth.add(loft([[0,1.075,.190,.160,.117],[0,1.15,.128,.146,.107],[0,1.26,.035,.156,.113],[0,1.352,-.055,.178,.118],[0,1.412,-.120,.166,.094],[0,1.452,-.160,.096,.068],[0,1.472,-.180,.062,.058]],[0,.7,.7],34,24,.008),{...teal,c:band});
  for(const e of [-.075,0,.075])s.cloth.add(rbox(.062,.018,.075,.008,2),teal,T(e,1.19,.215),RX(-.72));
  for(const q of [1,-1]){
    s.cloth.add(limb(flip([[.118,1.402,-.108,.062],[.170,1.392,-.125,.064],[.208,1.315,-.168,.052],[.222,1.250,-.198,.0465]],q),16,14,.012),teal);
    s.cloth.add(limb(flip([[.212,1.30,-.175,.040],[.234,1.195,-.225,.0385],[.232,1.150,-.275,.037],[.222,1.090,-.375,.030],[.213,1.052,-.432,.025]],q),18,12),skin);
    s.cloth.add(ball([.211*q,1.036,-.462],[.034,.026,.052],14,9),glove);s.cloth.add(limb(flip([[.196,1.040,-.450,.012],[.186,1.022,-.485,.011],[.193,1.008,-.505,.009]],q),7,7),glove)
  }
  flush(s,group);
  const h=set(),head=new Group();                                                     // head round the neck joint
  h.cloth.add(limb([[0,-.05,.05,.060],[0,.02,.01,.055],[0,.07,-.03,.055]],8,14),skin);h.cloth.add(ball([0,.098,-.070],[.073,.100,.090]),skin);h.cloth.add(ball([0,.058,-.108],[.052,.054,.056]),skin);h.cloth.add(ball([0,.085,-.158],[.012,.020,.016],8,6),skin);for(const q of [1,-1])h.cloth.add(ball([.074*q,.088,-.055],[.010,.026,.018],8,6),skin);
  h.cloth.add(ball([0,.095,-.040],[.076,.085,.074]),hair);
  h.paint.add(shell([0,.118,-.066],[.100,.098,.142],k=>1.33+.52*smooth(-.4,.9,k)),cream);
  for(const [x0,w,p0,p1] of [[0,.013,-1.0,-.15],[0,.013,.1,1.1],[.031,.015,-1.05,-.1],[.031,.014,.12,1.05],[.060,.013,-.9,.0],[.060,.012,.2,.95]])for(const q of x0?[1,-1]:[1])h.cloth.add(stripe([0,.118,-.066],[.100,.098,.142],x0*q,w,p0,p1),black);
  h.metal.add(tube(Array.from({length:15},(_,k)=>{const a=(k/14-.5)*2.7;return [Math.sin(a)*.080,.103,-.066-Math.cos(a)*.100]}),.004,8,{scale:()=>[.0045,.0165]}),look('#1a2126',.08,.3));
  flush(h,head);head.position.set(0,1.462,-.172);head.rotation.x=-.05;group.add(head);
  /* legs */
  const crank=new Group(),c=set();for(const q of [1,-1]){c.metal.add(tube([[.062*q,0,0],[.072*q,.172*q,0]],.0095,8),steel);c.metal.add(rbox(.085,.014,.055,.005,2),black,T(.115*q,.172*q,0))}flush(c,crank);crank.position.set(...BB);group.add(crank);
  const A=.435,B=.42,legs=[1,-1].map(q=>{
    const t=set(),k=set(),b=set(),g=[new Group(),new Group(),new Group()];
    t.cloth.add(limb([[0,.03,.01,.080],[0,-.06,.004,.091],[0,-.18,.0,.083],[0,-.31,-.004,.066],[0,-.40,-.002,.057],[0,-.45,.0,.052]],18,16),{...short,c:p=>p[1]>-.29?short.c:skin.c});
    k.cloth.add(limb([[0,.03,-.004,.052],[0,-.03,.002,.053],[0,-.12,.014,.057],[0,-.22,.010,.047],[0,-.33,.002,.034],[0,-.43,.0,.033]],18,14),{...skin,c:p=>p[1]<-.29?sock.c:skin.c});
    b.cloth.add(loft([[0,-.050,.072,.024,.030],[0,-.045,.040,.036,.050],[0,-.055,-.020,.039,.046],[0,-.072,-.10,.045,.030],[0,-.080,-.165,.038,.019],[0,-.082,-.19,.018,.010]],[0,1,0],16,14),white);b.cloth.add(rbox(.070,.012,.235,.005,2),black,T(0,-.099,-.055));
    [t,k,b].forEach((x,i)=>{flush(x,g[i]);g[i].matrixAutoUpdate=false;group.add(g[i])});return {q,g}});
  const X=new Vector3(1,0,0),Y=new Vector3(),Z=new Vector3(),m=new Matrix4();
  const along=(g,x,y,z,dx,dy,dz)=>{const l=Math.hypot(dx,dy,dz);Y.set(-dx/l,-dy/l,-dz/l);X.set(1,0,0);Z.crossVectors(X,Y).normalize();X.crossVectors(Y,Z);m.makeBasis(X,Y,Z).setPosition(x,y,z);g.matrix.copy(m);g.matrixWorldNeedsUpdate=true};
  function pedal(ph){
    crank.rotation.x=-ph;
    for(const {q,g} of legs){const a=ph+(q>0?0:Math.PI),py=BB[1]+Math.cos(a)*.172,pz=BB[2]-Math.sin(a)*.172,tip=.10+.22*Math.sin(a+.4),ay=py+.112,az=pz+.052,hx=.088*q,hy=1.0,hz=.215,dy=ay-hy,dz=az-hz,D=Math.min(A+B-.004,Math.hypot(dy,dz)),uy=dy/Math.hypot(dy,dz),uz=dz/Math.hypot(dy,dz),e=(A*A-B*B+D*D)/(2*D),h2=Math.sqrt(Math.max(0,A*A-e*e)),ky=hy+uy*e-uz*h2,kz=hz+uz*e+uy*h2,kx=.105*q,ax=.112*q;
      along(g[0],hx,hy,hz,kx-hx,ky-hy,kz-hz);along(g[1],kx,ky,kz,ax-kx,ay-ky,az-kz);m.makeRotationX(-tip).setPosition(ax,ay,az);g[2].matrix.copy(m);g[2].matrixWorldNeedsUpdate=true}
  }
  const lamp=new Model();lamp.add(ball([0,.905,.222],[.016,.022,.014],10,8),black);group.add(new Mesh(geo(lamp),M.red));pedal(0);
  return {group,wheels,front:[front],pedal,head,red:M.red,white:null}
}

export function scooterist(H){
  const {M,set,flush}=kit(H),group=new Group(),wheels=[],s=set(),f=set();
  /* body, side covers, seat */
  s.paint.add(hull([[.055,.01,.50,.56,2],[.085,.095,.41,.655,2.2],[.22,.155,.345,.735,2.4],[.42,.192,.325,.765,2.5],[.62,.203,.330,.775,2.5],[.80,.182,.365,.765,2.4],[.925,.122,.435,.735,2.2],[.980,.055,.515,.695,2],[.990,.008,.59,.62,2]]),orange);
  for(const q of [1,-1]){s.paint.add(ball([.160*q,.505,.60],[.098,.158,.275],26,16),orange);s.metal.add(tube(Array.from({length:13},(_,k)=>{const a=(k/12-.5)*2.2;return [(.160+.098*Math.cos(a)*.985+.003)*q,.545,.60+.275*Math.sin(a)*.985]}),.0045,6),chrome);
    s.amber.add(ball([.150*q,.655,.885],[.022,.022,.022],10,8),orange);s.metal.add(lathe([[.026,-.004],[.026,.006],[.021,.010]],16),chrome,T(.150*q,.655,.882),RX(Math.PI/2))}
  s.cloth.add(hull([[.055,.01,.79,.80,2],[.075,.070,.765,.822,2.1],[.14,.125,.750,.838,2.4],[.32,.146,.752,.846,2.6],[.42,.147,.757,.846,2.6],[.50,.148,.765,.862,2.6],[.68,.124,.775,.875,2.4],[.745,.060,.795,.868,2.1],[.755,.01,.82,.84,2]]),leather);
  s.metal.add(tube([[-.13,.775,.70],[-.10,.80,.80],[0,.806,.835],[.10,.80,.80],[.13,.775,.70]],.008,8),chrome);
  s.red.add(ball([0,.655,.972],[.058,.034,.028],18,10),orange);s.metal.add(lathe([[1,-.02],[1.06,0],[1,.02]],26),chrome,T(0,.655,.965),S(.060,.036,.4),RX(Math.PI/2));
  s.cloth.add(rbox(.185,.130,.006,.003,2),white,T(0,.475,1.0),RX(-.10));s.cloth.add(rbox(.200,.150,.010,.004,2),black,T(0,.475,.992),RX(-.10));s.metal.add(tube([[-.16,.36,.86],[-.10,.355,.965],[.10,.355,.965],[.16,.36,.86]],.0095,8),chrome);
  s.metal.add(limb([[.14,.235,.34,.020],[.150,.225,.50,.038],[.152,.228,.74,.040],[.152,.232,.80,.014],[.152,.232,.90,.013]],16,12),steel);
  /* floor, shield */
  s.paint.add(rbox(.40,.040,.54,.016,3),orange,T(0,.272,-.08));s.cloth.add(rbox(.36,.010,.48,.004,2),rubber,T(0,.296,-.07));
  const leg=(u,v)=>{const a=2*u-1,w=mix(.105,.225,smooth(0,.55,v))*(1-.14*smooth(.75,1,v));return [a*w,mix(.985,.27,v),-.400-.10*(1-a*a)*(.4+.6*v)+.10*v+.05*Math.abs(a)**3]};s.paint.add(surf(leg,22,16,{see:[0,1.2,1]}),cream);s.paint.add(surf((u,v)=>{const p=leg(u,v);return [p[0],p[1],p[2]-.007]},22,16,{see:[0,1.2,-3]}),orange);
  const edge=[];for(let k=16;k>=0;k--)edge.push(leg(0,k/16));for(let k=1;k<18;k++)edge.push(leg(k/18,0));for(let k=0;k<=16;k++)edge.push(leg(1,k/16));s.metal.add(tube(edge,.0065,8),chrome);
  /* everything that turns: headset, mirrors, mudguard, wheel */
  const R=[[0,1.058,-.432,.088,.066],[.05,1.058,-.431,.087,.066],[.095,1.061,-.427,.077,.060],[.122,1.071,-.420,.050,.044],[.146,1.083,-.411,.031,.029],[.176,1.0935,-.401,.0245,.0235],[.215,1.0985,-.390,.0225,.022]],rows=[...R.slice(1).reverse().map(r=>[-r[0],...r.slice(1)]),...R];
  f.paint.add(sweep(circle(1,20),Array.from({length:45},(_,k)=>curve(rows)(k/44).slice(0,3)),{up:[0,1,0],scale:t=>curve(rows)(t).slice(3)}),orange);f.head.add(ball([0,1.052,-.512],[.056,.056,.026],20,10),cream);f.metal.add(lathe([[.060,-.010],[.063,.0],[.058,.010]],28),chrome,T(0,1.052,-.512),RX(Math.PI/2));
  for(const q of [1,-1]){f.cloth.add(tube([[.215*q,1.0985,-.389],[.352*q,1.1035,-.349]],.0172,12),rubber);f.metal.add(limb(flip([[.180,1.096,-.424,.006],[.284,1.100,-.447,.0065],[.378,1.103,-.408,.008]],q),12,8),alloy);
    f.metal.add(limb(flip([[.163,1.108,-.404,.0055],[.180,1.175,-.424,.005],[.232,1.262,-.452,.0048],[.283,1.325,-.462,.0045]],q),14,8),chrome);f.metal.add(ball([.300*q,1.338,-.458],[.057,.057,.020],22,10),chrome);f.metal.add(lathe([[0,.0],[.050,.0]],24),mirror,T(.300*q,1.338,-.4372),RX(Math.PI/2))}
  f.paint.add(surf((u,v)=>{const a=(u-.5)*2.5,t=mix(-.75,1.2,v),r=.268;return [Math.sin(a)*.080,.225+Math.cos(t)*r*(.72+.28*Math.cos(a)),-.70-Math.sin(t)*r*(.72+.28*Math.cos(a))]},14,22,{see:[0,3,-.7]}),orange);f.metal.add(limb([[0,.62,-.485,.024],[0,.45,-.575,.022],[.05,.30,-.67,.020],[.05,.225,-.70,.016]],12,10),steel);
  const wheel=(z,to)=>{const w=set(),g=new Group();w.cloth.add(sweep(circle(1,14),ring(.178,44),{closed:true,up:round,scale:()=>[.050,.045]}),rubber);w.metal.add(lathe([[.140,-.036],[.128,-.030],[.095,-.020],[.045,-.026],[.030,-.034],[0,-.035]],30),alloy,RZ(Math.PI/2));w.metal.add(lathe([[0,.035],[.030,.034],[.045,.026],[.095,.020],[.128,.030],[.140,.036]],30),alloy,RZ(Math.PI/2));for(let k=0;k<5;k++){const a=k/5*6.283;for(const e of [1,-1])w.metal.add(ball([.026*e,Math.cos(a)*.062,Math.sin(a)*.062],[.006,.008,.008],8,5),chrome)}flush(w,g);g.position.set(0,.223,z);to.add(g);wheels.push([g,.223])};
  const front=new Group();flush(f,front);wheel(-.70,front);wheel(.62,group);
  // the bar turns round the steering head
  const steer=new Group();steer.position.set(0,1,-.385);front.position.set(0,-1,.385);steer.add(front);group.add(steer);
  /* rider: sits upright, a little round in the back */
  s.cloth.add(loft([[0,.800,.410,.150,.100],[0,.850,.400,.176,.128],[0,.930,.385,.174,.128],[0,1.020,.362,.168,.120],[0,1.130,.332,.182,.124],[0,1.235,.300,.199,.126],[0,1.305,.278,.190,.108],[0,1.352,.262,.130,.082],[0,1.386,.250,.074,.066]],[0,.2,1],40,28,.013),{...jacket,c:p=>p[1]<.875?jacketD.c:Math.abs(p[1]-1.215)<.012&&p[2]>.3?cream.c:jacket.c});
  s.cloth.add(tube(ring(.066,24).map(p=>[p[1],1.388,.248+p[2]*.95]),.016,8,{closed:true}),jacketD);
  for(const q of [1,-1]){
    s.cloth.add(limb(flip([[.128,1.318,.272,.066],[.190,1.302,.262,.071],[.248,1.215,.200,.062],[.300,1.125,.095,.055],[.322,1.092,-.010,.051],[.318,1.092,-.120,.046],[.303,1.100,-.250,.038],[.297,1.103,-.290,.037]],q),30,14,.018),jacket);
    s.cloth.add(limb(flip([[.299,1.102,-.275,.041],[.294,1.106,-.325,.036]],q),6,12),glove);s.cloth.add(ball([.286*q,1.112,-.362],[.048,.030,.040],16,10),glove);for(let k=0;k<4;k++)s.cloth.add(limb(flip([[.256+.021*k,1.128,-.375+.005*k,.0105],[.257+.021*k,1.112,-.402+.005*k,.010],[.257+.021*k,1.090,-.396+.005*k,.009]],q),7,7),glove);
    s.cloth.add(limb(flip([[.080,.845,.385,.094],[.100,.852,.270,.092],[.132,.848,.120,.081],[.158,.834,-.020,.071],[.170,.812,-.085,.067],[.170,.760,-.118,.063],[.160,.620,-.145,.060],[.150,.470,-.155,.058],[.146,.375,-.150,.060]],q),34,16,.016),jeans);
    s.cloth.add(loft(flip([[.146,.345,-.075,.024,.028],[.146,.350,-.110,.040,.046],[.147,.345,-.170,.043,.044],[.150,.328,-.255,.048,.028],[.154,.322,-.320,.040,.019],[.155,.320,-.345,.018,.010]],q),[0,1,0],16,14),shoe);s.cloth.add(rbox(.088,.016,.285,.007,2),cream,T(.150*q,.310,-.21))
  }
  flush(s,group);
  const h=set(),head=new Group();
  h.cloth.add(limb([[0,-.05,.02,.056],[0,.04,.0,.055],[0,.09,-.02,.055]],8,14),skin);h.cloth.add(ball([0,.135,-.052],[.076,.104,.090]),skin);h.cloth.add(ball([0,.092,-.090],[.054,.054,.054]),skin);h.cloth.add(ball([0,.125,-.142],[.012,.020,.016],8,6),skin);
  h.paint.add(shell([0,.168,-.022],[.130,.137,.152],k=>mix(1.22,2.12,smooth(-.62,-.15,k)),52,22),cream);
  h.paint.add(stripe([0,.168,-.022],[.130,.137,.152],0,.042,-1.15,1.75),orange);for(const q of [1,-1])h.cloth.add(stripe([0,.168,-.022],[.130,.137,.152],.030*q,.007,-1.15,1.75),black);
  h.paint.add(surf((u,v)=>{const a=(u-.5)*2.0,r=.150+.058*v*(1-.35*(2*u-1)**2);return [Math.sin(a)*r*.90,.222-.012*v-.018*(2*u-1)**2,-.022-Math.cos(a)*r]},16,5,{see:[0,2,0]}),black);
  h.metal.add(tube(Array.from({length:15},(_,k)=>{const a=(k/14-.5)*2.5;return [Math.sin(a)*.090,.150,-.040-Math.cos(a)*.105]}),.004,8,{scale:()=>[.005,.021]}),look('#1a2126',.08,.3));
  flush(h,head);head.position.set(0,1.385,.248);group.add(head);
  return {group,wheels,front:[steer],pedal:null,head,red:M.red,white:M.head}
}
