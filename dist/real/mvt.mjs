/* A small reader for map tiles (Mapbox vector tiles): points and lines with their properties. No library needed.
   readTile(bytes, z, x, y, layers) -> [{layer, type, props, lines:[[lon,lat],...][]}] */
const td=new TextDecoder(),zig=n=>n%2?-(n+1)/2:n/2;
class Reader{
  constructor(a){this.a=a;this.i=0;this.end=a.length}
  num(){let n=0,f=1;for(let k=0;k<10&&this.i<this.end;k++){const b=this.a[this.i++];n+=(b&127)*f;if(b<128)return n;f*=128}throw Error('Truncated tile')}
  block(){const n=this.num(),p=this.i;this.i+=n;if(this.i>this.end)throw Error('Bad tile');return this.a.subarray(p,p+n)}
  each(fn){while(this.i<this.end){const k=this.num(),id=Math.floor(k/8),w=k&7;
    if(w===2)fn(id,this.block());else if(w===0)fn(id,this.num());
    else if(w===1||w===5){const v=new DataView(this.a.buffer,this.a.byteOffset+this.i,w===1?8:4);fn(id,w===1?v.getFloat64(0,true):v.getFloat32(0,true));this.i+=v.byteLength}
    else throw Error('Bad tile')}}
}
const value=buf=>{let out;new Reader(buf).each((id,v)=>{out=id===1?td.decode(v):id===6?zig(v):id===7?!!v:v});return out};
export const tileOf=([lon,lat],z)=>{const n=2**z,r=lat*Math.PI/180;return [Math.floor((lon/360+.5)*n),Math.floor((.5-Math.asinh(Math.tan(r))/(2*Math.PI))*n)]};
export function readTile(bytes,z,tx,ty,want,max=20000){
  const out=[],n=2**z;
  const ll=(x,y)=>[(x/n-.5)*360,Math.atan(Math.sinh((.5-y/n)*2*Math.PI))*180/Math.PI];
  new Reader(bytes).each((tag,layer)=>{
    if(tag!==3)return;
    const keys=[],vals=[],rec=[];let name='',extent=4096;
    new Reader(layer).each((k,v)=>{if(k===1)name=td.decode(v);else if(k===2)rec.push(v);else if(k===3)keys.push(td.decode(v));else if(k===4)vals.push(v);else if(k===5)extent=v});
    if(!want.includes(name)||!extent)return;
    const V=vals.map(value);
    for(const r of rec){
      if(out.length>=max)return;
      const props=Object.create(null);let geom,type=0;
      new Reader(r).each((id,b)=>{if(id===2){const q=new Reader(b);while(q.i<q.end)props[keys[q.num()]]=V[q.num()]}else if(id===3)type=b;else if(id===4)geom=b});
      if(!geom)continue;
      const q=new Reader(geom),lines=[];let x=0,y=0,line=null;
      while(q.i<q.end){const t=q.num(),cmd=t&7,c=Math.floor(t/8);if(cmd===7)continue;if((cmd!==1&&cmd!==2)||c>200000)break;
        for(let i=0;i<c;i++){if(cmd===1||!line)lines.push(line=[]);x+=zig(q.num());y+=zig(q.num());line.push(ll(tx+x/extent,ty+y/extent))}}
      out.push({layer:name,type,props,lines})
    }
  });
  return out
}
