/* Real photographs of the places along a route, from Wikimedia Commons.
   Two questions: 1. the pictures that Commons itself has judged "featured", "quality" or "valued" near the road; 2. everything with a position near the road.
   Then only true photographs of the place stay, and each gets points for beauty, sharpness, size, fame (how many wikis use it) and nearness to the road. */
import {ask,plain,safeImage,safeLink} from './net.mjs';
import {dist,delta,heading,clamp} from '../geo.mjs';
const API='https://commons.wikimedia.org/w/api.php?',BASE={action:'query',format:'json',formatversion:'2',origin:'*'};
const INFO={prop:'imageinfo|globalusage|coordinates',coprimary:'all',coprop:'type',colimit:'max',gulimit:'500',guprop:'',iiprop:'url|size|mime|extmetadata',iiurlwidth:'960',iiextmetadatalanguage:'en',
  iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|Assessments|Categories|DateTimeOriginal|ImageDescription|ObjectName|Restrictions|AttributionRequired|Attribution'};
export const WIDTHS=[330,500,960,1280,1920,3840]; /* the only thumbnail widths Wikimedia serves to other sites: mediawiki.org/wiki/Common_thumbnail_sizes */

/* what is not a photograph of the place itself */
const NOT_PHOTO=/\b(map|maps|mapa|karte|landkarte|carte g|plan of|floor ?plan|diagram|chart|logo|icon|coat of arms|stemma|wappen|blason|flag|flags|bandiera|document|manuscript|letter|book|painting|paintings|dipinto|gem[aä]lde|drawing|disegno|zeichnung|sketch|engraving|incisione|lithograph|etching|aquarell|watercolou?r|postcard|postcards|cartolina|ansichtskarte|poster|stamp|coin|scan|screenshot|3d model|render(ing)?|svg|satellite|landsat|sentinel|nasa|orthophoto|aerial photograph|swisstopo|etopo|topograph\w*|elevation profile|graph of|negatives?|glass plate|albumen|stereo(scop\w*|card|graph)?|daguerreotype|photochrom\w*|black.and.white|monochrome|schwarzwei[sß]+|noir et blanc|bianco e nero)\b/i;
const NOT_PLACE=/\b(interior|interiors|interno|interni|innenansicht|inside|int[ée]rieur|altar|altare|crypt|cripta|nave|fresco|frescoes|affresco|mosaic|organ\b|pulpit|sculpture|statue|statua|bust|busto|tomb|tomba|grave|gravestone|sarcophagus|plaque|targa|inscription|epigraph|door(way|bell)?|doorknob|detail|details|dettaglio|close.?up|macro|museum exhibit|collection of|specimen|herbarium|inaturalist|insect\w*|butterfl\w+|moth|beetle|spider|bird|birds|gull|falcon|eagle|lizard|snake|fish|jellyfish|cattle|hereford|donkeys?|bull|nadir|top.?down view|flowers?|poppy|poppies|cactus|agave|family|friends|me and|(?:our|my) (?:car|bike)|dog|dogs|cat|cats|horse|goat|goats|cow|cows|sheep|flora of|fauna of|flowers? of|fungi|mushroom|orchid\w*|plant|plants|leaf|leaves|food|dish|meal|pizza|cuisine|restaurant menu|menu|bottle|wine|limoncello|lemon|lemons|people|person|portrait|portraits|selfie|men|women|man|woman|girl|boy|children|bride|wedding|actor|politician|soldier|troops|football|concert|band|demonstration|protest|procession|festival|conference|ceremony|meeting|locomotive|railcar|train|trains|tram|bus|buses|airplane|aircraft|helicopter|car|cars|automobile|motorcycle|scooter|vespa|truck|license plate|registration|road sign|signs?|signage|street sign|manhole|mailbox|toilet|hotel room|bathroom|kitchen|bedroom|swimming pool|excavation|geolog\w+ sample|rock sample|mineral|accident|wreck|fire damage|construction site|crane|graffiti|ceramic|ceramics|pottery|majolica|tiles|shop window|souvenir\w*)\b/i;
const VIEW=/\b(view|views|viewpoint|panoram\w*|vista|vue|blick|aussicht|veduta|belvedere|overlook|landscape|paesaggio|landschaft|paysage|scenic|coast|costa|costiera|k[üu]ste|coastline|seascape|cliff|cliffs|bay|baia|cala|beach|spiaggia|playa|plage|platja|fjord|fiordo|gorge|gorges|canyon|torrent|valley|tal|vall[ée]e|valle|mountain|mountains|mount|berg|alps|pass|passo|col\b|coll\b|passh[öo]he|glacier|gletscher|lake|see|lac|lago|river|waterfall|cascata|bridge|ponte|pont|br[üu]cke|road|strada|stra[sß]+e|route|highway|carretera|serpentine\w*|hairpin|switchback|bends|curves|sunset|sunrise|tramonto|sonnenuntergang|dusk|dawn|golden hour|blue hour|skyline|village|villages|town|harbou?r|port|porto|castle|monastery|lighthouse|island|isola|rocks?|sea|mare|meer|aerial view|drone|seen from|vu de|visto da|gesehen)\b/i;
const HIDDEN=/^(all |files? |pages? |media |images? |photos? (from|by|taken)|photographs? by|pictures? by|self-published|cc-|gfdl|license|uploaded|uploads|panoramio|flickr|taken with|quality images?|featured|valued|wiki loves|supported by|20\d\d|19\d\d|january|february|march|april|may |june|july|august|september|october|november|december|nikon|canon|sony|gps|geo|extracted|location|commons|user|unidentified|with |pd|public domain|template|missing|check|items|author|derivative|artworks|cultural heritage monuments|images from|image from|remote)/i;
const words=s=>s.replace(/^File:/,'').replace(/\.\w{3,4}$/,'').replace(/_/g,' ');
export const usable=title=>/\.(jpe?g|webp)$/i.test(title)&&!NOT_PHOTO.test(words(title))&&!NOT_PLACE.test(words(title));

/* circles that cover the road: at most `max` of them, never larger than the 10 km the service allows */
function circles(track,max,min){
  const L=track.length,n=clamp(Math.ceil(L/min),1,max),step=L/n,out=[];
  for(let i=0;i<n;i++){const m=step*(i+.5),c=track.at(m);let r=0;for(const k of [-.5,-.25,0,.25,.5])r=Math.max(r,dist(c,track.at(m+step*k)));out.push({m,c,r})}
  return out
}
export async function findPhotos(track,{signal,reach=1500,onFound}={}){
  const seen=new Map(),fail=[];
  const take=(pages,judged)=>{const add=[];for(const p of pages||[]){if(seen.has(p.pageid))continue;const o=read(p,track,reach);seen.set(p.pageid,o);if(o)add.push(o)}if(add.length)onFound?.(add,judged)};
  /* 1. the judged pictures: one question for each ~25 km of road, up to eight */
  const big=circles(track,8,25000);
  await Promise.all(big.map(async({c,r})=>{
    const km=clamp(Math.ceil((r+reach)/1000),1,60);
    try{const j=await ask(API+new URLSearchParams({...BASE,...INFO,generator:'search',gsrnamespace:'6',gsrlimit:'50',gsrsort:'incoming_links_desc',gsrsearch:`nearcoord:${km}km,${c[1].toFixed(4)},${c[0].toFixed(4)} haswbstatement:P6731 filetype:bitmap`}),{signal});take(j.query?.pages,true)}catch(e){fail.push(e)}
  }));
  if(signal?.aborted)return {photos:[],fail};
  /* 2. everything with a position near the road; the list is cheap, only the promising ones are opened */
  const near=new Map();
  await Promise.all(circles(track,9,3600).map(async({c,r})=>{
    try{const j=await ask(API+new URLSearchParams({...BASE,list:'geosearch',gscoord:c[1].toFixed(5)+'|'+c[0].toFixed(5),gsradius:String(clamp(Math.round(r+450),500,10000)),gslimit:'500',gsnamespace:'6',gsprimary:'all',gsprop:'type'}),{signal});
      for(const f of j.query?.geosearch||[])if(!near.has(f.pageid))near.set(f.pageid,f)}catch(e){fail.push(e)}
  }));
  if(signal?.aborted)return {photos:[],fail};
  const bins=new Map(),bin=Math.max(400,track.length/45);
  for(const f of near.values()){
    if(seen.has(f.pageid)||!usable(f.title))continue;
    const q=[f.lon,f.lat],m=track.nearest(q),d=dist(track.at(m),q);if(d>reach)continue;
    const t=words(f.title),v=(VIEW.test(t)?2.2:0)-(/^(img|dsc|dscn|p\d|image|foto|photo)[\s_-]?\d/i.test(t)?.6:0)-Math.abs(d-40)/420;
    const b=Math.floor(m/bin);(bins.get(b)||bins.set(b,[]).get(b)).push([v,f.pageid])
  }
  for(const l of bins.values())l.sort((a,b)=>b[0]-a[0]);
  const ids=[];for(let k=0;k<12&&ids.length<200;k++)for(const b of [...bins.keys()].sort((x,y)=>x-y)){const o=bins.get(b)[k];if(o&&ids.length<200)ids.push(o[1])}
  const packs=[];for(let i=0;i<ids.length;i+=50)packs.push(ids.slice(i,i+50));
  await Promise.all(packs.map(async p=>{try{const j=await ask(API+new URLSearchParams({...BASE,...INFO,pageids:p.join('|')}),{signal});take(j.query?.pages,false)}catch(e){fail.push(e)}}));
  return {photos:[...seen.values()].filter(Boolean),fail,near:near.size}
}
const YEAR=/\b(1[89]\d\d|20\d\d)\b/;
const LICENCE=/^(cc0|cc[ -]by([ -]sa)?([ -]\d(\.\d)?)?( [a-z]{2,3})?|public domain|pd\b.*|fal|attribution|no restrictions|copyrighted free use)/i;
/* one page of the answer -> one photo, or null when it is not a true, free, colour, landscape photograph of the place */
function read(p,track,reach){
  const i=p.imageinfo?.[0],e=i?.extmetadata||{},v=k=>e[k]?.value??'';
  if(!i||!/^image\/(jpeg|webp)$/.test(i.mime)||!usable(p.title))return null;
  const cats=String(v('Categories')).split('|'),shown=cats.filter(c=>c&&!HIDDEN.test(c)),desc=plain(v('ImageDescription'),300),name=words(p.title);
  if(cats.some(c=>NOT_PHOTO.test(c)&&!/map(s)? with|with maps/i.test(c))||shown.some(c=>NOT_PLACE.test(c))||NOT_PHOTO.test(desc.slice(0,160)))return null;
  if(/personality|insignia|trademark/i.test(v('Restrictions')))return null;
  const lic=plain(v('LicenseShortName'),40);if(!LICENCE.test(lic))return null;
  const date=plain(v('DateTimeOriginal'),60),year=Number(date.match(YEAR)?.[0])||0;if((year&&year<2000)||/\b1[89]\d\d\b(?!\s*m)/.test(name)||species(name,shown))return null;
  const ratio=i.width/i.height;if(i.width<1200||i.height<700||ratio>4.2)return null;
  const at=(p.coordinates||[]).filter(c=>Number.isFinite(c.lat)&&Number.isFinite(c.lon)),cam=at.find(c=>c.type==='camera'||c.primary)||at[0],obj=at.find(c=>c.type==='object'||(!c.primary&&c!==cam));
  if(!cam)return null;
  const spot=[cam.lon,cam.lat],m=track.nearest(spot),d=dist(track.at(m),spot);if(d>reach)return null;
  const src=safeImage(i.thumburl),page=safeLink(i.descriptionurl);if(!src||!page||!/\/\d+px-/.test(src))return null;
  const credit=plain(v('Attribution'),160)||plain(v('Artist'),160),author=person(plain(v('Artist'),160))||person(credit)||'unknown author';
  const as=v('Assessments'),judged=/featured|potd/i.test(as)?3:/quality/i.test(as)?2:/valued/i.test(as)?1.4:0;
  const used=(p.globalusage||[]).length,text=name+' '+desc.slice(0,200),px=i.width*i.height/1e6;
  let side='ahead';if(d>12){const a=delta(heading(track.at(m),spot)-track.bearing(m,20));side=a<0?'left':'right'}
  let score=judged*2.1+Math.min(2.6,Math.log2(1+used)*.62)+(VIEW.test(text)?1.3:0)+clamp(Math.log2(px/3)*.35,-.8,1)
    -(ratio<1?1.9:ratio<1.2?.7:ratio>2.6?.9:0)-clamp((d-120)/520,0,2.6)-(shown.length?0:.4)-(/panoramio/i.test(p.title)?.5:0);
  const widths=WIDTHS.filter(w=>w<i.width),at2=w=>src.replace(/\/\d+px-/,'/'+w+'px-');
  return {id:'c'+p.pageid,kind:'place',source:'Wikimedia Commons',m,side,distance:Math.round(d),lon:spot[0],lat:spot[1],object:obj?[obj.lon,obj.lat]:null,
    src:at2(widths.includes(960)?960:widths.at(-1)||330),srcset:widths.map(w=>at2(w)+' '+w+'w').join(', '),small:at2(330),w:i.width,h:i.height,
    title:nice(name,desc,shown),place:'',about:desc,cats:shown.slice(0,12),author,credit:credit===author?'':credit,licence:lic,licenceUrl:safeLink(v('LicenseUrl')),page,date:year?date.replace(/\(.*?\)/g,'').slice(0,40).trim():'',year,heading:null,pano:Math.abs(ratio-2)<.012&&/360|equirect|spherical|photosphere|kugelpanorama|panoramas?\b/i.test(name+' '+cats.join(' ')),judged,used,score}
}
/* "Trametes versicolor in the gorge" with the category "Trametes versicolor": a plant, an animal or a fungus, not the place */
const species=(name,cats)=>{const w=name.match(/^([A-Z][a-z]{3,}) ([a-z]{4,})\b/);return !!w&&/(us|um|is|ens|or|ii|ae|ca|na|la|ta|ea|ia|ra|sa|yx|ax|ex|os)$/.test(w[2])&&!VIEW.test(name)&&cats.some(c=>c.startsWith(w[0]))};
/* "This photo was taken by Ann Lee. Feel free to use ..." -> "Ann Lee"; the full wording stays in credit */
function person(s){
  const by=s.match(/(?:photo(?:graph)?|picture|image|taken|foto|author)\b[^.:]{0,24}?\bby\b:?\s*([^.·|(\[;]{2,48})/i);
  let n=(by?by[1]:s).replace(/https?:\S+/g,'').replace(/\s*(?:\(at\)|@)\s*\S+/g,'').replace(/\((?:talk|disk|user|discuss)[^)]*\)/gi,'').split(/\s(?:Feel free|License|Licence|This |You |Please|Own work|under )|[·|;(]|\.\s|,\s*(?:CC|http)/i)[0].replace(/^(?:user|photo|©|copyright)\s*:?\s*/i,'').replace(/[\s.,:–-]+$/,'').trim();
  return n.length>1?n.slice(0,42):''
}
/* a short readable name: the description when it is short and clear, else the file name without numbers and camera codes */
function nice(name,desc,cats){
  const tidy=s=>s.replace(/^500px provided description:\s*/i,'').replace(/^(?:english|deutsch|italiano|fran[cç]ais|espa[nñ]ol)\s*:\s*/i,'').replace(/\s*-\s*(?:flickr|panoramio|geograph\b.*)\s*.*$/i,'').replace(/^me,\s*/i,'').replace(/\b(img|dsc|dscn|dscf|pano|p)[\s_-]?\d{2,}\b/gi,'').replace(/\(\d{5,}\)|\b\d{4}[-.]\d\d[-.]\d\d\b|\b\d\d[-.]\d\d[-.]\d\d\b|\b\d{6,}\b|\s-\s?panoramio.*$|\(\d+\)|\b(?:by|foto di|photo by|foto de|foto:?) [A-Z][\w .]+$/gi,'').replace(/\s+([.,])/g,'$1').replace(/[\s.,;:–-]+$/,'').replace(/^\W+/,'').replace(/\s+/g,' ').trim();
  const first=tidy(desc.split(/(?<=[a-zà-ÿ)]{3})[.;]\s|\n/)[0]||''),file=tidy(name);
  const ok=s=>s.length>=5&&s.length<=74&&/[a-zà-ÿα-ω]{3}/i.test(s)&&!/https?:|=|\||own work/i.test(s);
  if(ok(first)&&(first.length>=12||!ok(file)))return first;
  if(ok(file))return file;
  if(first.length>74)return first.slice(0,70).replace(/\s+\S*$/,'')+'…';
  return cats[0]||file.slice(0,70)||'Photo'
}
