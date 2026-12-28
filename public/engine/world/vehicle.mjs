// The vehicle seen from outside (chase and drone view): the orange coupe of the first page, a scooter, a road bicycle, with riders.
import {Group} from '../lib/three.mjs';
import {hazed} from './road.mjs';
import {clamp} from './util.mjs';
import {shownTurn} from '../real/chain.mjs';
import {coupe,underShadow} from './coupe.mjs';
import {cyclist,scooterist} from './people.mjs';
export function makeVehicle(mode,shared){
  const group=new Group(),bin=[],H=(m,o)=>{hazed(m,shared,o);bin.push(m);return m},car=mode==='auto'?coupe(H):null,two=car?null:mode==='bicycle'?cyclist(H):scooterist(H),wheels=(car||two).wheels,front=(car||two).front;
  group.add(car?underShadow(2.25,4.75):mode==='bicycle'?underShadow(.7,1.9,.4):underShadow(.95,2.1,.5),car?car.car:two.group);
  let ph=0,last=null,turn=0;const pitch=6.28319/(car?5:mode==='bicycle'?28:5); /* angle from one spoke to the next */
  return {group,update(m,at,o,dt,sky){
    let d=last==null?0:m-last;last=m;if(Math.abs(d)>30)d=0;for(const [w,r] of wheels)w.rotation.x=(w.rotation.x-shownTurn(d/r,pitch))%6.28319;
    const D=o.drive,brake=D?clamp(D.brake||0,0,1):0,acc=D?clamp(D.a||0,-6,4):0,v=D?.v??o.speed??0,k=1-Math.exp(-Math.min(dt||0,.1)*6);
    turn+=(clamp(-at.curve*(car?2.6:1.3),car?-.55:-.3,car?.55:.3)-turn)*(dt?k:1);for(const h of front)h.rotation.y=turn;
    if(car){const side=clamp(v*v*at.curve,-6,6);car.body.rotation.set(clamp(acc*.0045,-.028,.02),0,clamp(side*.0045,-.028,.028));car.body.position.y=-.004+Math.sin(m*1.7)*.0012*Math.min(1,v/8)}
    else{
      const a=clamp(D?.lean!=null&&Math.abs(D.lean)<1?Math.atan(v*v*at.curve/9.81):Math.atan(v*v*at.curve/9.81),-.62,.62);group.rotateZ(-a+at.bank);
      two.head.rotation.y=clamp(-at.curve*14,-.5,.5);two.head.rotation.z=a*.55;                    // looks into the bend, keeps the eyes level
      if(two.pedal){const c=D?.cadence;ph+=c!=null?c/60*6.28319*Math.min(dt||0,.1):clamp(d,-3,3)*(at.grade<-.03?0:1.25);two.pedal(ph)}
    }
    const n=Math.max(sky.night,at.tunnel?.8:0),stop=brake>.04?1:0,red=car?car.red:two.red,white=car?car.head:two.white;
    red.emissiveIntensity=.12+n*1.1+stop*3.2;if(white)white.emissiveIntensity=.05+n*6
  },dispose(){group.traverse(o=>o.geometry?.dispose());for(const m of bin)m.dispose()}}
}
