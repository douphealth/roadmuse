/* Fetches the street photographs and makes them ready, away from the page: loading, unpacking, the grey copy for the shape of the roadside, and the cut into strips
   that the page can hand to the graphics card one by one, so that no single frame has to wait for a whole picture. Runs as a worker; where the browser has none that can draw, in the page itself.
   in:  {ask:{id,url,small,crop,pano,spin,rank,deep}}   deep: the grey copy goes to the depth worker     {ranks:[[id,rank],...]}  the order has changed; ids not named are given up
        {tiles:{id,urls,cols,rank}}  the sharp middle of a full circle      {port}  the way to the depth worker      {most:n}  requests at a time
   out: {id,part:'small'|'full',w,h,strips,high,mean,back}   {id,tiles,cols}   {id,bad}   {flow: kB for each second, kb} */
const HIGH=256; /* height of a strip */
export function createPictures(post,surface){
  let port=null,most=6,open=0,working=false;const jobs=new Map(),flow={kb:0,from:0,busy:0,rate:0};
  const line=[]; /* what waits for the net: {id,url,kind,rank} */
  const rank=j=>(j.job.rank??0)+(j.kind==='full'?.4:j.kind==='tiles'?1.7:0)-(j.kind==='small'?.5:0);
  function next(){while(open<most&&line.length){let k=0;for(let i=1;i<line.length;i++)if(rank(line[i])<rank(line[k]))k=i;const j=line.splice(k,1)[0];if(j.job.gone){j.no?.(Error('stopped'));continue}open++;take(j).finally(()=>{open--;next()})}}
  /* how many kB the line brings each second, while something is being fetched */
  const count=(kb,t0,t1)=>{const a=Math.max(t0,flow.from);if(t1>a){flow.busy+=t1-a;flow.from=t1}flow.kb+=kb;if(flow.busy>250){const r=flow.kb/flow.busy*1000;flow.rate=flow.rate?flow.rate*.6+r*.4:r;flow.kb=flow.busy=0;post({flow:flow.rate})}post({kb})};
  async function take(j){const t0=performance.now();try{
      const r=await fetch(j.url,{signal:j.job.stop.signal,credentials:'omit',mode:'cors',referrerPolicy:'strict-origin-when-cross-origin',priority:(j.job.rank??0)<4&&j.kind!=='tiles'?'high':'auto'});if(!r.ok)throw Error('picture '+r.status);const b=await r.blob();count(b.size/1024,t0,performance.now());j.ok(b)
    }catch(e){j.no(e)}}
  const get=(job,url,kind)=>new Promise((ok,no)=>{line.push({job,url,kind,ok,no});next()});
  const plain=async(b,...a)=>{try{return await createImageBitmap(b,...a,{premultiplyAlpha:'none'})}catch{return createImageBitmap(b,...a)}};
  /* one picture is made ready at a time, the one needed next first */
  const desk=[];const make=(job,kind,fn)=>new Promise((ok,no)=>{desk.push({job,kind,fn,ok,no});work()});
  async function work(){if(working)return;working=true;while(desk.length){let k=0;for(let i=1;i<desk.length;i++)if(rank(desk[i])<rank(desk[k]))k=i;const d=desk.splice(k,1)[0];if(d.job.gone){d.no(Error('stopped'));continue}try{d.ok(await d.fn())}catch(e){d.no(e)}}working=false}
  let mid=null,low=null;
  const pen=(c,w,h)=>{c??=surface(w,h);if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;return c};
  const lay=(c,img,w,h,spin)=>{const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='medium';const dx=-Math.round(spin*w);for(const k of spin?[0,spin>0?w:-w]:[0])g.drawImage(img,dx+k,0,w,h);return g.getImageData(0,0,w,h).data};
  /* the grey copy, and the sky: from the top of the picture down, as long as it is blue, or bright */
  function look(job,img){
    const {pano}=job,spin=pano?(job.spin||0)/360:0,W=pano?1024:512,H=Math.round(W*img.height/img.width),w=pano?512:256,h=Math.round(w*img.height/img.width);mid=pen(mid,W,H);const A=lay(mid,img,W,H,spin),L=new Uint8Array(W*H);for(let i=0,q=0;i<L.length;i++,q+=4)L[i]=(A[q]*77+A[q+1]*150+A[q+2]*29)>>8;
    low=pen(low,w,h);const a=lay(low,mid,w,h,0),S=new Uint8Array(w*h),end=Math.round(h*(pano?.56:.8));
    for(let x=0;x<w;x++){let gap=0;for(let y=0;y<end;y++){const i=y*w+x,r=a[i*4],g=a[i*4+1],b=a[i*4+2],l=(r*77+g*150+b*29)>>8;if((b>r+3&&b>g-7&&l>62&&(b>r+14||l>125))||(l>212&&b>r-12)){S[i]=1;gap=0}else if(++gap>2||y<2)break}}
    let r=0,g=0,b=0,n=0;const y1=Math.round(h*(pano?.60:.85));for(let y=Math.round(h*(pano?.3:.05));y<y1;y+=2)for(let x=0;x<w;x+=2){const i=(y*w+x)*4;r+=a[i];g+=a[i+1];b+=a[i+2];n++}
    return {mean:[r/n+4,g/n+4,b/n+4],pic:{id:job.id,w:W,h:H,pano,L,S,sk:{w,h}}}}
  async function cut(img,w,h){const strips=[];for(let y=0;y<h;y+=HIGH)strips.push(await plain(img,0,y,w,Math.min(HIGH,h-y)));return strips}
  async function ask(o){
    const old=jobs.get(o.id);if(old&&!old.over){old.rank=o.rank;return}/* handed over once already and wanted again: made ready anew */const job={...o,stop:new AbortController(),gone:false,over:false};jobs.set(o.id,job);let done=false;
    const show=async(blob,part)=>make(job,part,async()=>{
      if(done||job.gone)return;let img=await plain(blob);const h=Math.round(img.height*(1-(job.crop||0))),w=img.width;if(part==='full')done=true;
      if(h<img.height){const z=await plain(img,0,0,w,h);img.close();img=z}
      let seen=null,back=null,view=null;if(job.analyse!==false&&(part==='full'||!job.small)){seen=look(job,img);if(job.pano&&job.mirror!==false)try{back=await createImageBitmap(img,{resizeWidth:job.back||1024,resizeHeight:(job.back||1024)/2,resizeQuality:'low',imageOrientation:'flipY'})}catch{}
        /* what lies ahead, very small: the light in the vehicle follows it */try{const W=mid.width,H=mid.height;view=job.pano?await createImageBitmap(mid,Math.round(W*.36),Math.round(H*.34),Math.round(W*.28),Math.round(H*.3)):await createImageBitmap(mid)}catch{}}
      const strips=await cut(img,w,h);img.close();if(job.gone){strips.forEach(s=>s.close());back?.close();view?.close();return}
      if(seen&&job.deep){const p=seen.pic,m={pic:p};if(port)port.postMessage(m,[p.L.buffer,p.S.buffer]);else post(m,[p.L.buffer,p.S.buffer])}
      post({id:o.id,part,w,h,high:HIGH,strips,mean:seen?.mean||null,back,view,ratio:w/h},[...strips,...(back?[back]:[]),...(view?[view]:[])])});
    try{if(o.small)get(job,o.small,'small').then(b=>done?0:show(b,'small')).catch(()=>{});await show(await get(job,o.url,'full'),'full');job.over=true}catch(e){job.over=true;if(!job.gone)post({id:o.id,bad:String(e)})}}
  async function tiles(o){const job=jobs.get(o.id);if(!job)return;try{const B=await Promise.all(o.urls.map(u=>get(job,u,'tiles')));if(job.gone)return;await make(job,'tiles',async()=>{const T=[];for(const b of B)T.push(await plain(b));const s=T[0].width;if(T.some(t=>t.width!==s||t.height!==s)){T.forEach(t=>t.close());throw Error('tiles')}post({id:o.id,tiles:T,cols:o.cols,side:s},T)})}catch(e){post({id:o.id,noTiles:true})}}
  return d=>{
    if(d.port){port=d.port;return}if(d.most){most=d.most;next()}if(d.ask)ask(d.ask);if(d.tiles)tiles(d.tiles);
    if(d.ranks){const R=new Map(d.ranks);for(const [id,j] of jobs){if(R.has(id))j.rank=R.get(id);else{j.gone=true;j.stop.abort();jobs.delete(id)}}for(let i=line.length;i--;)if(line[i].job.gone)line.splice(i,1)[0].no(Error('stopped'));next()}}
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){const hear=createPictures((m,t)=>self.postMessage(m,t||[]),(w,h)=>new OffscreenCanvas(w,h));self.onmessage=e=>hear(e.data)}
