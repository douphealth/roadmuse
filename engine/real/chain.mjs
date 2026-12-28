/* Which photographs carry the ride, when the next one takes over, and how fast one may drive. Pure sums: no page, no network, tests/smooth.test.mjs runs them.
   The rules that keep the ride going forward:
   1. a chain of photographs is chosen once, far ahead, and never changed where one is driving; what is late or bad is left out before one gets there;
   2. every photograph is seen from the true place of the eye, and the next takes over so slowly that the way driven meanwhile is always more than what the hand-over takes back;
   3. when the pictures run short the ride slows down gently; when they do not come at all, the 3D landscape takes over. Nothing stands still and then leaps. */
export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const smooth=(x,a,b)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
export const FAR=48;

/* metres between two photographs: close together where one drives slowly; farther apart when one drives fast, when the line is slow or the device needs long for one.
   speed = metres of road for each second, rate = kB for each second, size = kB of a picture, work = seconds the device needs for one pair */
export function spacing({speed=10,rate=0,size=250,work=.25,thrifty=false,least=9}={}){
  let most=2.1;if(rate>0)most=Math.min(most,.62*rate/size);most=Math.min(most,.8/Math.max(.05,work));
  return clamp(Math.max(thrifty?20:least,speed/Math.max(.35,most)),least,FAR)}

/* how far ahead photographs are asked for, in metres, and how many are held at most: about a quarter of a minute of road,
   so that a line that stalls for some seconds does not slow the ride, also at four times the speed. A phone holds fewer: its memory is small */
export const reach=pace=>clamp(pace*16,220,1700);
export const held=phone=>phone?11:18;
/* how many strips of a coming photograph are handed to the graphics card in this frame. Each takes a moment in which no frame can be drawn,
   and that moment is seen most while one photograph passes into the next. So: two while the photographs do not lead yet and little is there,
   none during a hand-over as long as six seconds of road are ready ahead, and one otherwise. ready = metres, pace = metres of road for each second */
export const strips=({ready=0,pace=0,lead=false,blending=false}={})=>!lead&&ready<pace*1.2?2:blending&&lead&&ready>Math.max(40,pace*6)?0:1;
/* the width of the small picture that stands in the mirrors, in picture points: a phone shows it small, and a quarter of the points is a quarter of the wait when it changes */
export const mirror=phone=>phone?512:1024;

/* the next photograph after place i in a list sorted by metre: the first that is far enough, never farther than FAR if there is one before that. -1 = the list ends */
export function follow(items,i,gap,skip=()=>false){
  const from=items[i].m;let pick=-1;for(let k=i+1;k<items.length;k++){const d=items[k].m-from;if(skip(items[k]))continue;if(d<3)continue;if(d>FAR&&pick>=0)break;pick=k;if(d>=gap*.96)break}
  return pick}

/* the hand-over between two photographs `gap` metres apart. back = metres by which the next one seems to stand farther back (from depth.mjs).
   During the hand-over the eye sees: metres driven - back * share already handed over. The steepest place of the curve is 1.5 / width, so the width follows from back:
   what one sees never moves with less than a third of the true speed, and never backwards. -> [begin, end] as parts of the gap */
export function handover(gap,back=0,pano=true,least=0){
  const need=1.5*Math.max(0,back)/.66,w=clamp(Math.max(need/gap,pano?.24:.3,least),.2,.96),mid=clamp((pano?.5:.56),w/2+.01,.99-w/2);return [mid-w/2,mid+w/2]}
/* the least part of the gap a hand-over takes where the shape of the roadside is known (trust 0..1). Both photographs then show every wall in the same place,
   so one may pass into the other slowly: half a second at least and never less than four tenths of the way. A short hand-over is seen as a beat, once for every picture;
   a long one is not seen at all. Where the shape is not sure it stays short, or one would see double. pace = metres of road for each second */
export const dwell=(gap,pace,trust=1)=>clamp(Math.max(.42,pace*.5/gap),.24,.72)*clamp(trust,0,1);
/* metres one seems to have driven at part t of the gap: for the tests, and for the log */
export const seen=(gap,back,t,[a,b])=>t*gap-back*smooth(t,a,b);

/* how fast may one drive with `ready` metres of photographs ahead? Infinity = as fast as one likes. want = the planned speed (metres of road for each second).
   Slows down softly to little more than half; below that the 3D landscape is the better picture */
export function limit(ready,want,{keep=2.6,least=.55}={}){
  if(!(want>0))return Infinity;const t=ready/want;return t>=keep?Infinity:want*clamp(.25+.75*t/keep,least,1)}

/* may the photographs lead now? They let go when nothing is ready ahead, and come back only when enough is there for a while, so that the view does not flicker */
export function leader({need=3,rest=3.2}={}){
  let on=false,since=1e9;return {get on(){return on},get since(){return since},reset(){on=false;since=1e9},
    /* eager: someone has leapt here and is waiting, so two pictures are enough to set off slowly */
    step(dt,{ready,links,speed,end=false,eager=false}){since+=dt;
      if(on){if(ready<Math.max(1.5,speed*.35)&&!end){on=false;since=0}}
      else if(since>rest&&(links>=need&&ready>=Math.max(12,speed*2.2)||eager&&links>=2&&ready>=6||end&&links>0&&ready>4))on=true;
      return on}}}

/* the turn of a wheel as a camera shows it. More than a third of the distance between two spokes from one frame to the next, and the wheel seems to run backwards */
export const shownTurn=(turn,period)=>{const most=period*.31,a=Math.abs(turn);return a<=most?turn:Math.sign(turn)*most*(1-.16*Math.min(1,(a-most)/period))};

/* metres the eye travels while the shutter of a film camera is open, at `pace` metres a second: the motion blur of what stands near the road.
   Nothing at walking pace, a sixtieth of a second from there on, and never more than 38 cm however fast the ride is played */
export const shutter=pace=>pace>2.5?clamp((pace-2.5)/60,0,.38):0;

/* May what stands near the road be blurred by motion? It costs several looks for each picture point, so it has to be earned.
   A computer has it from the start, with 4 looks. A phone first has to show six seconds of smooth frames while it drives; then it tries the blur with 2 looks,
   and if frames drop during that trial it goes without, on this device for good (verdict 'no', which the caller keeps; known = what was kept).
   Whoever falls behind later gives the blur up before giving up sharpness. frame(dt, moving) once per picture, moving = the blur would show now. */
export function sweeper({phone=false,allowed=true,known=null}={}){
  let on=allowed&&known!=='no'&&(!phone||known==='yes'),trial=allowed&&phone&&known==null,good=0,probe=0,drops=0,slow=0;
  const s={looks:phone?2:4,verdict:null,get on(){return on},get trying(){return probe>0},
    frame(dt,moving=true){
      if(!(dt>0)||dt>.4||!moving)return on;
      if(on){
        if(dt>1/36)slow++;else slow=Math.max(0,slow-.4);
        if(probe>0){probe--;if(dt>1/45)drops++;if(drops>=5){on=false;probe=0;s.verdict='no'}else if(!probe)s.verdict='yes'}
        if(on&&slow>26){on=false;slow=0;probe=0;if(phone)s.verdict='no'}
      }else if(trial){good=dt<1/55?good+1:Math.max(0,good-40);if(good>=360){trial=false;on=true;probe=150;drops=0;slow=0}}
      return on}};
  return s
}
