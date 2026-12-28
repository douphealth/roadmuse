// Houses from the map: real outline and height; windows, shutters, doors and balconies are drawn in the shader, bay by bay.
import {BufferGeometry,BufferAttribute,Mesh,ShaderMaterial,ShaderLib,UniformsUtils,DoubleSide,FrontSide} from '../lib/three.mjs';
import {HAZE_PARS} from './sky.mjs';
import {LANDMARKS} from './landmarks.mjs';
export class Houses{
  constructor({root,shared,tex,ask,frame,reach}){
    Object.assign(this,{root,ask,frame,reach});this.cells=new Map();
    /* a monument is seen from much farther than a house: its piece of town is fetched from 2.6 km away and kept */
    this.marks=LANDMARKS.map(l=>{const x=frame.x(l.lon),z=frame.z(l.lat),[a,b]=frame.tileAt(16,x,z);return {x,z,id:'16/'+a+'/'+b}}).filter(l=>Math.hypot(l.x,l.z)<80000);const L=ShaderLib.lambert;
    this.mat=new ShaderMaterial({lights:true,side:DoubleSide,uniforms:{...UniformsUtils.clone(L.uniforms),...shared,tDet:{value:tex.det},uShut:{value:1},uMed:{value:1}},
      vertexShader:L.vertexShader.replace('#include <common>',`#include <common>
        attribute vec4 aN;attribute vec4 aC;varying vec2 vF;varying vec3 vC;varying float vS;varying vec3 vRel;varying vec3 vWN;varying vec3 vP;`)
        .replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(aN.xyz);')
        .replace('#include <begin_vertex>','vec3 transformed=position;vF=uv;vC=aC.rgb;vS=aN.w;vWN=aN.xyz;vP=position;vRel=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;'),
      fragmentShader:L.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 vF;varying vec3 vC;varying float vS;varying vec3 vRel;varying vec3 vWN;varying vec3 vP;uniform sampler2D tDet;uniform float uShut;uniform float uMed;uniform float uNight;uniform vec3 uSunC;uniform vec3 uAmb;
        ${HAZE_PARS}
        float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float box(vec2 p,vec2 c,vec2 r,float a){vec2 d=abs(p-c)-r;return 1.-smoothstep(-a,a,max(d.x,d.y));}
        float gGlass,gLit;vec3 gBack;`)
        .replace('#include <map_fragment>',`
        gGlass=0.;gLit=0.;vec3 c=vC*vC;float dist=length(vRel);
        if(vF.y<-.99){ // roof: rows of tiles
          vec2 p=vec2(vF.x,-vF.y);float n=texture2D(tDet,vP.xz*.09).a,g=texture2D(tDet,vP.xz*.37).b;c*=(.62+.76*n)*(.75+.5*g);
          if(vWN.y<.985){float f=1.-smoothstep(10.,55.,dist);float r=fract(p.y*3.2),q=abs(fract(p.x*4.6)-.5);c*=mix(1.,(.62+.5*smoothstep(0.,.35,r))*(.70+.62*smoothstep(.5,.12,q)),f);c*=.9+.2*h1(floor(vec2(p.x*4.6,p.y*3.2)));}
        }else{
          float fl=3.0,bay=3.1;vec2 g=vec2(vF.x/bay,(vF.y)/fl);vec2 id=floor(g),q=vec2(fract(g.x)*bay,fract(g.y)*fl);float r=h1(id+floor(vS*91.));
          float a=max(fwidth(vF.x),fwidth(vF.y))*.7;float fade=1.-smoothstep(.35,1.1,a);
          c*=(.80+.40*texture2D(tDet,vec2(vF.x*.09+vS*7.,vF.y*.05)).a)*(.93+.14*texture2D(tDet,vF*.41).b);c*=mix(.72,1.,smoothstep(-.6,1.5,vF.y));   // weather, damp at the foot
          if(vF.y>.05&&abs(vWN.y)<.3){
            float has=step(.14,r);float ww=mix(.46,.62,h1(vec2(floor(vS*37.),2.))),wh=mix(.62,.82,h1(vec2(floor(vS*53.),3.)));vec2 m=vec2(bay*.5,1.62);
            bool door=id.y<.5&&h1(vec2(id.x,floor(vS*71.)))>.66,balc=id.y>.5&&uMed>.5&&h1(vec2(floor(vS*17.),id.x))>.55;
            if(door||balc){wh=1.08;m.y=1.09;has=1.;}
            float frame=box(q,m,vec2(ww+.11,wh+.11),a)*has,win=box(q,m,vec2(ww,wh),a)*has;
            // the pane sits 16 cm deep in the wall: look past the edge of the opening
            vec3 vd=normalize(vRel),wn0=normalize(vWN);vec2 q0=q;float back=1.;
            if(win*fade>.01){vec2 of=vec2(dot(vd,vec3(-wn0.z,0.,wn0.x)),vd.y)/max(.16,abs(dot(vd,wn0)))*.16;q=q+of*fade;back=mix(1.,box(q,m,vec2(ww,wh),a),fade);}
            vec3 trim=mix(c*1.25,vec3(.80,.78,.72),.6);c=mix(c,trim,frame*fade*(1.-win)*.85);
            float reveal=smoothstep(m.y+wh,m.y+wh-.22,q.y)*.75+.25;                     // the lintel's shadow in the opening
            vec3 glass=vec3(.028,.036,.045)*reveal;float mull=max(box(q,vec2(m.x,m.y),vec2(.028,wh),a),box(q,vec2(m.x,m.y+wh*.28),vec2(ww,.026),a));glass=mix(glass,vec3(.55,.53,.48)*reveal,mull*.8*step(a,.09));
            if(door&&!balc)glass=mix(vec3(.10,.065,.045),vec3(.06,.10,.09),step(.5,fract(vS*13.)))*(.7+.5*step(.5,fract(q.y*2.2)))*reveal;else gGlass=win*(1.-mull)*fade;
            glass=mix(c*mix(.42,.80,smoothstep(m.y+.2,m.y-wh,q0.y)),glass,back);gGlass*=back;q=q0;
            c=mix(c,glass,win*fade);c=mix(c,c*.80,(1.-fade)*has*.6);c*=1.-.30*(1.-win)*fade*has*box(q,vec2(m.x+.05,m.y-wh-.16),vec2(ww+.08,.05),.05);
            if(uShut>.05&&!door&&h1(vec2(floor(vS*29.),5.))<uShut){vec3 sc=vS<.35?vec3(.06,.13,.09):vS<.6?vec3(.20,.105,.06):vS<.8?vec3(.10,.17,.19):vec3(.33,.31,.27);float cl=step(.80,h1(id*1.7+vS));
              float s=mix(max(box(q,vec2(m.x-ww-.27,m.y),vec2(.24,wh+.03),a),box(q,vec2(m.x+ww+.27,m.y),vec2(.24,wh+.03),a)),box(q,m,vec2(ww,wh),a),cl)*has;sc*=.72+.5*smoothstep(.2,.8,fract(q.y*11.))*step(a,.05)+.25*step(.05,a);c=mix(c,sc,s*fade);gGlass*=1.-s*cl;}
            if(balc){float rail=box(q,vec2(bay*.5,.52),vec2(1.25,.5),a);float bars=max(step(.78,fract(q.x*8.5)),step(.93,q.y));c=mix(c,vec3(.05),rail*mix(bars,.35,smoothstep(.02,.09,a))*fade);c=mix(c,vC*vC*.55,box(q,vec2(bay*.5,.0),vec2(1.3,.09),a)*fade);c*=1.-.35*box(q,vec2(bay*.5,2.75),vec2(1.3,.25),.12)*step(id.y+1.5,99.);}
            gLit=win*step(.58,h1(id*2.3+vS*5.))*(1.-.55*mull);
          }else if(vF.y<=.05)c*=.72+.4*texture2D(tDet,vF*.5).g;
        }
        diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_begin>','vec3 wn=normalize(vWN);vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz);vec3 nonPerturbedNormal=normal;')
        .replace('#include <opaque_fragment>',`
        if(gGlass>0.){vec3 r=reflect(normalize(vRel),normalize(vWN));float f=.10+.9*pow(1.-abs(dot(normalize(vRel),normalize(vWN))),4.);vec3 e=r.y>0.?skyBase(normalize(r)):uAmb*.12;outgoingLight=mix(outgoingLight,e,gGlass*f*.85);}
        outgoingLight+=gLit*uNight*vec3(1.5,.92,.42)*.9;outgoingLight=haze(outgoingLight,vRel);
        #include <opaque_fragment>`)});
  }
  update(x,z){
    const Z=16,n=2**Z,s=this.frame.S/n,[a,b]=this.frame.tileAt(Z,x,z),k=Math.ceil(this.reach/s),want=[];let run=0;for(const c of this.cells.values())if(!c.done)run++;
    for(let j=-k;j<=k;j++)for(let i=-k;i<=k;i++){const gx=(a+i)*s-this.frame.x0*this.frame.S,gz=(b+j)*s-this.frame.y0*this.frame.S,d=Math.hypot(Math.max(gx-x,0,x-gx-s),Math.max(gz-z,0,z-gz-s));if(d>this.reach)continue;const id=Z+'/'+(a+i)+'/'+(b+j),c=this.cells.get(id);if(c)c.seen=performance.now();else want.push([id,d])}
    for(const l of this.marks){if(Math.hypot(l.x-x,l.z-z)>2600)continue;const c=this.cells.get(l.id);if(c)c.seen=performance.now();else if(!want.some(w=>w[0]===l.id))want.push([l.id,0])}
    want.sort((p,q)=>p[1]-q[1]);for(const [id] of want){if(run>=this.slots)break;run++;this.cells.set(id,{seen:performance.now()});this.ask({t:'town',id})}
    this.open=want.length+run;
    if(this.cells.size>90)for(const [id,c] of this.cells)if(c.done&&performance.now()-c.seen>20000){this.drop(id)}
  }
  slots=3;
  /* are the houses within r metres there? */
  there(x,z,r){const n=2**16,s=this.frame.S/n,[a,b]=this.frame.tileAt(16,x,z);let all=0,ok=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const gx=(a+i)*s-this.frame.x0*this.frame.S,gz=(b+j)*s-this.frame.y0*this.frame.S;if(Math.hypot(Math.max(gx-x,0,x-gx-s),Math.max(gz-z,0,z-gz-s))>r)continue;all++;if(this.cells.get('16/'+(a+i)+'/'+(b+j))?.done)ok++}return all?ok/all:1}
  receive(m){
    const c=this.cells.get(m.id);if(!c)return;c.done=true;if(!m.n)return;c.box=m.box;c.x=m.x;c.z=m.z;c.size=m.size;
    const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(m.P,3));g.setAttribute('uv',new BufferAttribute(m.U,2));g.setAttribute('aN',new BufferAttribute(m.N,4,true));g.setAttribute('aC',new BufferAttribute(m.K,4,true));g.setIndex(new BufferAttribute(m.I,1));g.computeBoundingSphere();
    this.mat.uniforms.uShut.value=m.shutter;this.mat.uniforms.uMed.value=m.med;
    const e=new Mesh(g,this.mat);e.position.set(m.x,0,m.z);e.castShadow=e.receiveShadow=true;e.matrixAutoUpdate=false;e.updateMatrix();this.root.add(e);c.mesh=e;this.count=(this.count||0)+m.n
  }
  fail(id){const c=this.cells.get(id);if(c)c.done=true}
  /* does a house stand between this place and the sun? */
  hides(x,y,z,d){
    if(d.y>.97)return false;for(const c of this.cells.values()){const b=c.box;if(!b||Math.hypot(Math.max(c.x-x,0,x-c.x-c.size),Math.max(c.z-z,0,z-c.z-c.size))>90)continue;
      for(let i=0;i<b.length;i+=5){if(b[i]>x+90||b[i+2]<x-90||b[i+1]>z+90||b[i+3]<z-90||b[i+4]<y)continue;
        // the ray against the four sides of the box
        let a=0,e=90;for(const [p,q,o,v] of [[b[i],b[i+2],x,d.x],[b[i+1],b[i+3],z,d.z]]){if(Math.abs(v)<1e-4){if(o<p||o>q)e=-1;continue}const s=(p-o)/v,t=(q-o)/v;a=Math.max(a,Math.min(s,t));e=Math.min(e,Math.max(s,t))}
        if(e>a&&y+d.y*a<b[i+4])return true}}
    return false
  }
  drop(id){const c=this.cells.get(id);if(c?.mesh){this.root.remove(c.mesh);c.mesh.geometry.dispose()}this.cells.delete(id)}
  dispose(){for(const id of [...this.cells.keys()])this.drop(id);this.mat.dispose()}
}
