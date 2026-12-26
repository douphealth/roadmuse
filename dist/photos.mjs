import {cockpit} from './cockpit.mjs';
import {node,button} from './ui.mjs';
import {delta} from './geo.mjs';
const web=s=>{try{const u=new URL(s);return u.protocol==='https:'?u.href:null}catch{return null}};
function link(href,text){
  return node('a',{href,target:'_blank',rel:'noreferrer',textContent:text})
}
// Project equirectangular photos onto a rectilinear camera. No GPU or pixel reads needed.
function panorama(img,dir,signal,mode){
  const canvas=node('canvas',{className:'panorama',tabIndex:0});
  canvas.setAttribute('aria-label','Panoramic street photo. Drag or use left and right arrow keys to look around.');
  const c=canvas.getContext('2d',{alpha:false});
  let yaw=dir,anchor=null,driver=true;
  const toggle=button('Hide vehicle',()=>{driver=!driver;toggle.textContent=driver?'Hide vehicle':'Show vehicle';paint()},'dark photoToggle');
  function paint(){
    const W=canvas.width,H=canvas.height,f=W*.54;
    const iw=img.naturalWidth,ih=img.naturalHeight,unit=iw/(2*Math.PI);
    for(let i=0;i<W;i+=2){
      const theta=Math.atan((i-W/2)/f),d=unit*(Math.atan((i+2-W/2)/f)-theta);
      const x=((.5+yaw/360+theta/(2*Math.PI))%1+1)%1*iw;
      const scale=H/f*Math.cos(theta)*unit;
      c.drawImage(img,x,(ih-scale)*.5,Math.min(d+.1,iw-x),scale,i,0,2,H)
    }
    if(driver&&canvas.width&&canvas.height){
      const offset=H*.135;
      c.save();c.translate(0,offset);
      cockpit(c,W,H,mode,0,0,1);c.restore()
    }
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);anchor=[e.clientX,yaw]};
  canvas.onpointermove=e=>{if(anchor){yaw=anchor[1]+(anchor[0]-e.clientX)*100/canvas.clientWidth;paint()}};
  canvas.onlostpointercapture=()=>anchor=null;
  canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();yaw+=e.key==='ArrowRight'?12:-12;paint()}};
  const ob=new ResizeObserver(()=>{
    canvas.width=Math.min(1420,Math.ceil(canvas.clientWidth*devicePixelRatio));canvas.height=Math.round(canvas.width*canvas.clientHeight/Math.max(1,canvas.clientWidth));paint()
  });
  ob.observe(canvas);signal.addEventListener('abort',()=>ob.disconnect(),{once:true});
  return node('div',{className:'photoWrap'},canvas,toggle)
}
export async function showPicture(box,data,bearing,signal,mode){
  const f=data.feature,p=f.properties||{},owner=(p.providers||f.providers||[]).map(o=>o.name).filter(Boolean).join(', ')||p.artist||p['dc:creator']||'';
  const license=(f.links||[]).find(o=>o.rel==='license');
  const credit=node('p',{className:'hint'},link(data.url,'Panoramax'),owner?' · © '+owner:' · See original credits',' · ');
  credit.append(web(license?.href)?link(license.href,p.license||'License'):p.license||'See source for credits');
  const assets=Object.values(f.assets||{}).filter(a=>web(a.href)&&!a.href.includes('{'));
  const asset=assets.find(a=>a.roles?.includes('visual'))||f.assets?.hd||assets.find(a=>a.roles?.includes('thumbnail'));
  const url=web(asset?.href)||'https://api.panoramax.xyz/api/pictures/'+f.id+'/hd.jpg';
  const img=node('img',{className:'photoFrame',alt:'Street-level photograph from Panoramax',referrerPolicy:'no-referrer'});
  box.replaceChildren(credit);
  try{
    await new Promise((ok,bad)=>{
      const timer=setTimeout(()=>bad(Error()),9500);
      img.onload=()=>{clearTimeout(timer);ok()};img.onerror=()=>{clearTimeout(timer);bad(Error())};
      signal.addEventListener('abort',()=>{clearTimeout(timer);bad(Error())},{once:true});img.src=url
    });
    if(signal.aborted)return false;
    const sphere=p['pers:interior_orientation']?.field_of_view===360||Math.abs(img.naturalWidth/img.naturalHeight-2)<.01;
    if(sphere){
      const az=p['view:azimuth'];
      box.prepend(panorama(img,Number.isFinite(az)?delta(bearing-az):0,signal,mode));
      credit.append(' · Reprojected view · Drag to look around')
    }else box.prepend(img);
    return true
  }catch{if(!signal.aborted)box.prepend(node('p',{},'This photo could not load here. Open the source below.'));return false}
}
