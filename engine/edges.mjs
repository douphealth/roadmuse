/* What is known about every piece of the road (OpenStreetMap through Valhalla): lanes, surface, limit, tunnels, bridges, slope; and the heights along it.
   roadFacts(track, signal) -> { edges:[{from,to,name,cls,lanes,surface,unpaved,limit,tunnel,bridge,grade,left}], heights:Float32Array|null, step, country:'CH' } or null.
   from/to = metres along track. The service is shared and free: one request for each part of at most 90 km, nothing is asked twice. */
const BASE='https://valhalla1.openstreetmap.de/',cache=new WeakMap();
const ATTR=['edge.names','edge.road_class','edge.lane_count','edge.surface','edge.speed_limit','edge.speed','edge.tunnel','edge.bridge','edge.unpaved','edge.weighted_grade','edge.begin_shape_index','edge.end_shape_index','edge.drive_on_right','edge.use','edge.traversability','node.admin_index','admin.country_code','shape'];
export function encode6(points){
  let out='',y=0,x=0;
  const add=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){out+=String.fromCharCode((32|v&31)+63);v>>=5}out+=String.fromCharCode(v+63)};
  for(const p of points){const b=Math.round(p[1]*1e6),a=Math.round(p[0]*1e6);add(b-y);add(a-x);y=b;x=a}
  return out
}
async function ask(what,body,signal){
  const ctrl=new AbortController(),stop=()=>ctrl.abort(),timer=setTimeout(stop,12000);signal?.addEventListener('abort',stop,{once:true});
  try{
    const r=await fetch(BASE+what,{method:'POST',headers:{'Content-Type':'application/json','X-Client-Id':globalThis.location?.hostname||'roadmuse'},body:JSON.stringify(body),signal:ctrl.signal,credentials:'omit'});
    return r.ok?await r.json():null
  }catch{return null}finally{clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
/* Heights from the relief tiles themselves (512 dots, height = R*256+G+B/256-32768): in a gorge a coarse model puts the road on top of the cliff, this one does not. */
async function relief(pts,length,signal){
  if(length>170000||typeof createImageBitmap!=='function'||typeof document==='undefined')return null;
  const z=length>70000?12:13,n=2**z,tiles=new Map(),at=pts.map(p=>{const x=(p[0]+180)/360*n,r=p[1]*Math.PI/180,y=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n,k=(x|0)+'/'+(y|0);tiles.set(k,null);return [k,(x%1)*512-.5,(y%1)*512-.5]});
  if(tiles.size>70)return null;const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d',{willReadFrequently:true}),late=new AbortController(),t=setTimeout(()=>late.abort(),6000),stop=()=>late.abort();signal?.addEventListener('abort',stop,{once:true});
  try{
    await Promise.all([...tiles.keys()].map(async k=>{const r=await fetch('https://tiles.mapterhorn.com/'+z+'/'+k+'.webp',{signal:late.signal,credentials:'omit'});if(!r.ok)throw Error(r.status);const b=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});g.clearRect(0,0,512,512);g.drawImage(b,0,0);b.close();const d=g.getImageData(0,0,512,512).data,h=new Float32Array(262144);for(let i=0;i<262144;i++)h[i]=d[i*4]*256+d[i*4+1]+d[i*4+2]/256-32768;tiles.set(k,h)}));
    return at.map(([k,x,y])=>{const h=tiles.get(k),a=Math.max(0,Math.min(510,Math.floor(x))),b=Math.max(0,Math.min(510,Math.floor(y))),u=Math.max(0,Math.min(1,x-a)),v=Math.max(0,Math.min(1,y-b)),i=b*512+a;return (h[i]*(1-u)+h[i+1]*u)*(1-v)+(h[i+512]*(1-u)+h[i+513]*u)*v})
  }catch{return null}finally{clearTimeout(t);signal?.removeEventListener('abort',stop)}
}
/* cut a long route where the service would refuse it */
function parts(track,max=90000){
  const cut=[];let a=0;
  for(let i=1;i<track.coords.length;i++)if(track.m[i]-track.m[a]>max||i-a>14000){cut.push([a,i]);a=i}
  if(a<track.coords.length-1)cut.push([a,track.coords.length-1]);
  return cut.slice(0,12)
}
export function roadFacts(track,mode='auto',signal){
  if(cache.has(track))return cache.get(track);
  const job=(async()=>{
    let country='';const cut=parts(track),edges=[],step=Math.max(20,Math.ceil(track.length/8000));
    for(const [a,b] of cut){
      const data=await ask('trace_attributes',{encoded_polyline:encode6(track.coords.slice(a,b+1)),shape_match:'walk_or_snap',costing:mode,filters:{attributes:ATTR,action:'include'}},signal);
      if(signal?.aborted)return null;
      country||=data?.admins?.find(x=>x.country_code)?.country_code||'';
      for(const e of data?.edges||[]){
        const from=track.m[Math.min(b,a+(e.begin_shape_index||0))],to=track.m[Math.min(b,a+(e.end_shape_index||0))];if(!(to>from))continue;
        const limit=e.speed_limit==='unlimited'?130:Number(e.speed_limit)||0;
        edges.push({from,to,name:e.names?.[0]||'',cls:e.road_class||'',lanes:e.lane_count||0,surface:e.surface||'',unpaved:!!e.unpaved,limit,speed:e.speed||0,tunnel:!!e.tunnel,bridge:!!e.bridge,grade:Number.isFinite(e.weighted_grade)?e.weighted_grade:0,left:e.drive_on_right===false,use:e.use||'road',both:e.traversability==='both',oneway:!!e.traversability&&e.traversability!=='both'})
      }
    }
    /* heights every `step` metres along the road */
    const pts=[];for(let m=0;m<=track.length;m+=step)pts.push(track.at(m));
    let heights=null;const all=await relief(pts,track.length,signal)||[];
    if(!all.length)for(let i=0;i<pts.length;i+=4000){
      const data=await ask('height',{encoded_polyline:encode6(pts.slice(i,i+4000)),height_precision:1},signal);
      if(!data?.height){all.length=0;break}
      all.push(...data.height)
    }
    if(all.length===pts.length){heights=new Float32Array(all.length);let last=0;all.forEach((v,i)=>{if(Number.isFinite(v))last=v;heights[i]=last});
      /* under a mountain and over a valley the relief is not the road */
      for(let i=0;i<edges.length;i++){if(!edges[i].tunnel&&!edges[i].bridge)continue;const from=edges[i].from;while(i+1<edges.length&&(edges[i+1].tunnel||edges[i+1].bridge)&&edges[i+1].from-edges[i].to<30)i++;const to=edges[i].to;if(to-from<40)continue;const a=Math.max(0,Math.floor((from-15)/step)),b=Math.min(heights.length-1,Math.ceil((to+15)/step));for(let k=a+1;k<b;k++)heights[k]=heights[a]+(heights[b]-heights[a])*(k-a)/(b-a)}}
    return edges.length||heights?{edges,heights,step,country}:null
  })();
  cache.set(track,job);return job
}
