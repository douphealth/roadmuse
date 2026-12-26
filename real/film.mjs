/* "The real road" for the ride page: one canvas with the drive through real street photographs, seen with the driver's own camera, in step with m.
   createFilm({track, host|canvas, signal, onCover, onCredit, mapillary}) -> film. See HOOKS.md. */
import {clamp,dist} from '../geo.mjs';
import {createStreet} from './street.mjs';
import {createDriveView} from './drive-view.mjs';
export function createFilm({track,host,canvas,signal,onCover,onCredit,mapillary=null,films,quality='auto',data='auto'}={}){
  const own=!canvas;canvas??=document.createElement('canvas');canvas.classList.add('rl-film');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','The road ahead in real photographs');canvas.hidden=true;if(own)host?.append(canvas);
  let view=null,open=false,dead=false,last=0,alpha=0,speed=0,before=null,credit=null,late=0;
  const street=createStreet(track,{signal,mapillary,...(films!==undefined?{films}:{}),onCover:c=>{if(!dead)onCover?.(c)}});
  const look=street.overview().catch(()=>[]);
  const start=()=>{if(view||dead)return view;try{view=createDriveView(canvas,track,street,{quality,data,onFrame:async o=>{const c=await street.credit(o);if(dead||view?.frame?.id!==o.id&&view?.frame)return;credit=c;onCredit?.(c,o)}})}catch(e){console.warn('street photographs',e);view=null}return view};
  const film={
    canvas,street,
    /* [{from,to,quality 0..1,source,date,pano,sure}] in metres along the track; onCover tells every change. sure:false = seen at a glance, not yet read picture by picture */
    get cover(){return street.cover},get free(){return street.free},set free(v){street.free=v},get raised(){return view?.raised||null},
    /* 0..1: can the photographs lead here? How much of the next 500 m has pictures; 0 in a gap, shortly before a gap, and as long as the first pictures are still on their way.
       It also asks for what comes next, so call it while driving */
    available(m=last){
      last=m;street.ensure(m).catch(()=>{});const part=street.ahead(m);if(part<=0||dead)return 0;
      const q=street.pair(m);if(street.checked(m)){if(!q)return 0;const to=(q.next||street.after(q.run)||q.run).to;if(to<track.length-40&&to-m<Math.max(6,speed*.9))return 0}
      if(!q||!start())return 0;view.prefetch(m,speed);if(open&&alpha>.5){const f=view.frame;return f&&Math.abs(f.m-m)>90?0:part}
      return view.ready(m)>=1?part:0},
    /* the canvas appears; the first pictures are asked for */
    show(m=last){if(dead)return false;last=m;open=true;canvas.hidden=false;canvas.style.opacity=alpha;if(!start())return false;view.resize();street.ensure(m).then(()=>{if(open&&!dead)view.prefetch(m,0)});return true},
    hide(){open=false;canvas.hidden=true;alpha=0;view?.reset()},
    /* each frame -> 0..1: how much of the picture is there. 0: no photograph here, show the 3D landscape; between: draw both, this canvas lies above.
       cam = {fov (degrees, upright), yaw, pitch, roll (radians, as cabin.eye), top, floor}: top and floor = the part of the height (-1..1) not hidden by roof and dashboard */
    render(m,dt=.016,cam={}){
      if(!open||dead||!view)return 0;const gone=before==null?0:m-before;before=m;if(dt>0&&gone>=0&&gone<60)speed+=(gone/dt-speed)*Math.min(1,dt*3);else speed=0;last=m;
      if((late+=dt)>.4){late=0;street.ensure(m+speed*2).catch(()=>{});const n=street.run(m)?null:street.next(m);if(n&&n.from-m<Math.max(150,speed*7))view.prefetch(n.from+1,0)}
      alpha=view.render(m,{...cam,dt,speed});if(view.lost){film.lost=true;alpha=0}canvas.style.opacity=alpha;return alpha},
    /* 0..1: are the pictures needed at m here already? */
    ready(m=last){return view?.ready(m)??0},
    busy(){return open&&!!view&&!dead&&view.busy(last)},
    /* the whole circle of the picture shown, for the mirrors: {image, kind, turn, horizon, id} or null */
    behind(){return open&&alpha>0?view?.behind()||null:null},
    seek(m){last=m;before=null;speed=0;street.ensure(m).then(()=>{if(open&&!dead)view?.prefetch(m,0)}).catch(()=>{})},
    resize(){view?.resize()},
    run:m=>street.run(m),next:m=>street.next(m)||street.cover.find(c=>c.from>m)||null,
    get credit(){return credit},get frame(){return view?.frame||null},
    /* words for the page */
    share(){const c=street.cover.reduce((s,x)=>s+x.to-x.from,0);return clamp(c/track.length,0,1)},
    reason(){const s=film.share();return s<.01?'Nobody has shared street photographs of this road yet.':'There are no street photographs right here. They cover '+Math.round(s*100)+' % of this road.'},
    looked:look,stats:()=>({...view?.stats,cover:street.cover,share:film.share(),film:street.film,fail:street.fail.map(String)}),
    dispose(){dead=true;open=false;view?.dispose();if(own)canvas.remove()}
  };
  signal?.addEventListener('abort',()=>film.dispose(),{once:true});
  return film
}
