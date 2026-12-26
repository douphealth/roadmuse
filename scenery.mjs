// Decode just the 2D layers needed by the small perspective renderer.
// OpenMapTiles schema, OSM data. Decoding happens off the animation thread.
const td=new TextDecoder();
class Reader{
  constructor(a){this.a=a;this.i=0;this.end=a.length}
  read(){
    let n=0,f=1;for(let i=0;i<10&&this.i<this.end;i++){
      const b=this.a[this.i++];n+=(b&127)*f;if(b<128)return n;f*=128
    }throw Error('Truncated tile')
  }
  block(){
    const n=this.read(),p=this.i;this.i+=n;
    if(this.i>this.end)throw Error('Bad block');
    return this.a.subarray(p,p+n)
  }
  fields(fn){
    while(this.i<this.end){
      const k=this.read(),id=k>>3,w=k&7;
      if(w===2)fn(id,this.block());
      else if(w===0)fn(id,this.read());
      else if(w===1||w===5){
        const view=new DataView(this.a.buffer,this.a.byteOffset+this.i,w===1?8:4);
        fn(id,w===1?view.getFloat64(0,true):view.getFloat32(0,true));this.i+=view.byteLength
      }else throw Error('Unsupported tile')
    }
  }
}
function unpack(buf){let out;new Reader(buf).fields((id,v)=>{out=id===1?td.decode(v):id===6?zig(v):v});return out}
const zig=n=>(n>>>1)^-(n&1);
const N=16384;
export function mercator([lon,lat]){
  const y=Math.min(85.051128,Math.max(-85.051128,lat))*Math.PI/180;
  return [(lon/360+.5)*N,(.5-Math.asinh(Math.tan(y))/(2*Math.PI))*N]
}
export function decodeTile(bytes,tx,ty){
  const features=[];
  new Reader(bytes).fields((tag,layer)=>{
    if(tag!==3)return;
    const keys=[],values=[],records=[];let name,extent=4096;
    new Reader(layer).fields((k,v)=>{
      if(k===1)name=td.decode(v);else if(k===2)records.push(v);
      else if(k===3)keys.push(td.decode(v));else if(k===4)values.push(v);else if(k===5)extent=v
    });
    if(!['building','water','transportation','landcover','park'].includes(name)||!extent)return;
    const vals=values.map(unpack);
    for(const record of records){
      const props=Object.create(null);let geom,type;
      new Reader(record).fields((id,b)=>{
        if(id===2){const r=new Reader(b);while(r.i<r.end)props[keys[r.read()]]=vals[r.read()]}
        else if(id===3)type=b;else if(id===4)geom=b
      });
      if(!geom||type<2||features.length>18000)continue;
      if(name==='transportation'&&(['rail','aerialway','ferry','transit'].includes(props.class)||props.brunnel==='tunnel'))continue;
      if(name==='building'&&props.hide_3d)continue;
      const r=new Reader(geom);let x=0,y=0,points=[];
      const add=()=>{
        if(points.length<(type===3?3:2))return;
        let l=Infinity,b=Infinity,h=-Infinity,t=-Infinity;
        for(const [a,c] of points){l=Math.min(a,l);h=Math.max(a,h);b=Math.min(c,b);t=Math.max(c,t)}
        features.push({name,kind:props.class,l,b,h,t,points,height:Math.max(3,Math.min(+props.render_height||+props.height||7,150))})
      };
      while(r.i<r.end){
        const token=r.read(),cmd=token&7,count=token>>>3;
        if(cmd===7)continue;
        if((cmd!==1&&cmd!==2)||count>100000)throw Error('Bad vector tile');
        for(let i=0;i<count;i++){
          if(cmd===1){add();points=[]}
          x+=zig(r.read());y+=zig(r.read());points.push([tx+x/extent,ty+y/extent])
        }
      }add()
    }
  });
  return features
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  const tiles=new Map(),pending=new Map(),queue=[],retry=new Map();
  let active,last='';let fetches=0;
  function refresh(){
    if(!active)return;
    const {x,y,d}=active;
    let obj=[],ready=false;
    for(const [id,features] of tiles){
      if(!active.ids.includes(id))continue;
      if(id===active.center)ready=true;
      for(const f of features)if(f.l<x+d&&f.h>x-d&&f.b<y+d&&f.t>y-d)obj.push(f);
    }
    const key=[x,y,ready,obj.length].join();
    if(key!==last){last=key;postMessage({obj,ready,x,y})}
  }
  async function pump(){
    while(queue.length&&pending.size<2&&fetches<80){
      const id=queue.shift();
      if(!active.ids.includes(id)||pending.has(id)||tiles.has(id)||(retry.get(id)||0)>Date.now())continue;
      const [x,y]=id.split('/').map(Number);
      const ctrl=new AbortController();pending.set(id,ctrl);fetches++;
      const timer=setTimeout(()=>ctrl.abort(),9000);
      fetch('https://tiles.openfreemap.org/planet/latest/14/'+((x+N)%N)+'/'+y+'.pbf',{signal:ctrl.signal,credentials:'omit'})
      .then(async r=>{
        if(!r.ok)throw Error('Tile unavailable');
        const buf=await r.arrayBuffer();
        if(buf.byteLength>5000000)throw Error('Large tile');
        const decoded=decodeTile(new Uint8Array(buf),x,y);
        tiles.set(id,decoded);if(tiles.size>5)tiles.delete(tiles.keys().next().value);
        refresh()
      }).catch(()=>{retry.set(id,Date.now()+60000)}).finally(()=>{pending.delete(id);clearTimeout(timer);pump()})
    }
  }
  self.onmessage=({data:{x,y,d}})=>{
    queue.length=0;const center=Math.floor(x)+'/'+Math.floor(y),ids=[center];
    for(let i=Math.floor(x-d);i<=Math.floor(x+d);i++)for(let j=Math.floor(y-d);j<=Math.floor(y+d);j++)if(i+'/'+j!==center)ids.push(i+'/'+j);
    active={x,y,d,ids,center};queue.push(...ids);refresh();pump()
  }
}
