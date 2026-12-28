/* "The real road" for the ride page: one canvas with the drive through real street photographs, seen with the driver's own camera, in step with m.
   createFilm({track, host|canvas, signal, onCover, onCredit, mapillary}) -> film. See HOOKS.md. */
import {clamp,dist} from '../geo.mjs';
import {createStreet} from './street.mjs';
import {createDriveView} from './drive-view.mjs';
export function createFilm({track,host,canvas,signal,onCover,onCredit,mapillary=null,films,quality='auto',data='auto'}={}){
  const own=!canvas;canvas??=document.createElement('canvas');canvas.classList.add('rl-film');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','The road ahead in real photographs');canvas.hidden=true;if(own)host?.append(canvas);
  let view=null,open=false,dead=false,last=0,alpha=0,credit=null,late=0,wanted=-1e9;
  const street=createStreet(track,{signal,mapillary,...(films!==undefined?{films}:{}),onCover:c=>{if(!dead)onCover?.(c)}});
  const look=street.overview().catch(()=>[]);
  const start=()=>{if(view||dead)return view;try{view=createDriveView(canvas,track,street,{quality,data,onFrame:async o=>{const c=await street.credit(o);if(dead||view?.frame?.id!==o.id&&view?.frame)return;credit=c;onCredit?.(c,o)}})}catch(e){console.warn('street photographs',e);view=null}return view};
  let shownAlpha=-1;const film={
    canvas,street,
    /* [{from,to,quality 0..1,source,date,pano,sure}] in metres along the track; onCover tells every change. sure:false = seen at a glance, not yet read picture by picture */
    get cover(){return street.cover},get free(){return street.free},set free(v){street.free=v},get raised(){return view?.raised||null},
    /* 0..1: can the photographs lead here? How much of the next 500 m has pictures; 0 in a gap, shortly before a gap, and as long as the first pictures are still on their way.
       It also asks for what comes next, so call it while driving */
    available(m=last){
      last=m;street.ensure(m).catch(()=>{});const part=street.ahead(m);if(part<=0||dead)return 0;
      const q=street.pair(m);if(street.checked(m)){if(!q){/* a few metres before the first picture it is shown already */if(start()){wanted=performance.now();return view.lead(m)?part:0}return 0}const to=(q.next||street.after(q.run)||q.run).to;if(to<track.length-40&&to-m<6)return 0}
      if(!q||!start())return 0;wanted=performance.now();return view.lead(m)?part:0},
    /* how fast may one drive here, in metres of road for each second, when one would like to drive `want`? Infinity: as fast as one likes */
    hold(want){return open&&alpha>.5&&view&&!dead?view.hold(want):Infinity},
    /* are photographs wanted here that have not come yet? Then the land leaves them the line */
    get thirsty(){return !!view&&!dead&&performance.now()-wanted<400&&view.thirsty},
    /* are enough photographs ready to set off with them? */
    get set(){return !!view&&view.fill.links>=3},
    get buffer(){return view?{...view.fill}:null},
    /* the canvas appears; the first pictures are asked for */
    show(m=last){if(dead)return false;last=m;open=true;canvas.hidden=false;canvas.style.opacity=shownAlpha=alpha;if(!start())return false;view.resize();street.ensure(m).then(()=>{if(open&&!dead)view.prefetch(m,0)});return true},
    hide(){open=false;canvas.hidden=true;alpha=0;shownAlpha=-1;view?.reset()},
    /* each frame -> 0..1: how much of the picture is there. 0: no photograph here, show the 3D landscape; between: draw both, this canvas lies above.
       cam = {fov (degrees, upright), yaw, pitch, roll (radians, as cabin.eye), top, floor}: top and floor = the part of the height (-1..1) not hidden by roof and dashboard */
    render(m,dt=.016,cam={}){
      if(!open||dead||!view)return 0;last=m;
      if((late+=dt)>.4){late=0;street.ensure(m+400).catch(()=>{})}
      cam.dt=dt;cam.speed=undefined;alpha=view.render(m,cam);if(view.lost){film.lost=true;alpha=0}if(alpha!==shownAlpha)canvas.style.opacity=shownAlpha=alpha;return alpha},
    /* 0..1: are the pictures needed at m here already? */
    ready(m=last){return view?.ready(m)??0},
    busy(){return !!view&&!dead&&(open||performance.now()-wanted<400)&&view.busy(last)},
    /* the whole circle of the picture shown, for the mirrors: {image, kind, turn, horizon, id} or null */
    behind(){return open&&alpha>0?view?.behind()||null:null},
    get view(){return open?view?.view||null:null},
    /* wait: the ride stands until the first pictures of the new place are there */
    seek(m,wait=false){last=m;if(wait)view?.leap?.(m);street.ensure(m).then(()=>{if(open&&!dead)view?.prefetch(m,0)}).catch(()=>{})},
    resize(){view?.resize()},
    run:m=>street.run(m),next:m=>street.next(m)||street.cover.find(c=>c.from>m)||null,
    get credit(){return credit},get frame(){return view?.frame||null},
    /* for measuring from outside: where between two photographs the ride is, and how well their shape is known */
    get blend(){const p=view?.last,a=view?.at;return p&&a?{mix:a.mix,t:a.t,deep:p.deep,gap:p.gap,pano:p.A.o.pano,one:!!p.one,id:p.A.o.id,next:p.B.o.id,heading:p.A.o.heading,spin:p.A.o.spin}:null},
    /* words for the page */
    share(){const c=street.cover.reduce((s,x)=>s+x.to-x.from,0);return clamp(c/track.length,0,1)},
    reason(){const s=film.share();return s<.01?(street.share().checked>.95?'No street photographs of this road were found on Panoramax or KartaView. This is an approximate 3D simulation; the guide shows photographs of places along the way.':'No street photographs found on the part of this road checked so far.'):'There are no street photographs right here. They cover '+Math.round(s*100)+' % of this road.'},
    looked:look,stats:()=>({...view?.stats,cover:street.cover,share:film.share(),film:street.film,fail:street.fail.map(String)}),
    dispose(){dead=true;open=false;view?.dispose();if(own)canvas.remove()}
  };
  signal?.addEventListener('abort',()=>film.dispose(),{once:true});
  return film
}
