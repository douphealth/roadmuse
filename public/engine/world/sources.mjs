// Free aerial pictures by country, no key, all with open cross-origin access. `on:false` switches one off.
// The first one whose box holds the place and that really has a picture there is used; elsewhere the satellite picture of the whole world.
const R=20037508.342789244;
const bbox=(z,x,y)=>{const s=2*R/2**z;return [-R+x*s,R-(y+1)*s,-R+(x+1)*s,R-y*s].map(v=>v.toFixed(3)).join(',')};
const wms=(base,layer)=>(z,x,y)=>`${base}LAYERS=${layer}&STYLES=&FORMAT=image/jpeg&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX=${bbox(z,x,y)}&VERSION=1.3.0&SERVICE=WMS&REQUEST=GetMap`;
export const SOURCES=[
  /* South Tyrol 2023: the service says fees "none", access "none"; only its older layers (2008-2015) name CC BY 4.0, this one names no licence.
     OFF until somebody has the yes; {allow:['bz']} turns it on. */
  {id:'bz',country:'IT',on:false,box:[10.38,46.21,12.48,47.10],max:20,url:wms('https://geoservices.buergernetz.bz.it/mapproxy/p_bz-Orthoimagery/wms?','Aerial-2023-RGB'),
    credit:['© Autonome Provinz Bozen / Provincia Autonoma di Bolzano, CC BY 4.0','https://geoportal.buergernetz.bz.it/']},
  {id:'ch',country:'CH',box:[5.95,45.81,10.50,47.81],max:20,url:(z,x,y)=>`https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`,
    credit:['©swisstopo, lakes with material © (2016-2018) Planet','https://www.swisstopo.admin.ch'],gain:1.06},
  {id:'at',country:'AT',box:[9.52,46.37,17.17,49.03],max:19,url:(z,x,y)=>`https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`,
    credit:['basemap.at','https://basemap.at']},
  {id:'by',country:'DE',box:[8.97,47.27,13.84,50.57],max:19,url:wms('https://geoservices.bayern.de/od/wms/dop/v1/dop20?','by_dop20c'),
    credit:['Bayerische Vermessungsverwaltung – www.geodaten.bayern.de, CC BY 4.0, adapted','https://creativecommons.org/licenses/by/4.0/']},
  {id:'fr',country:'FR',box:[-5.2,41.3,9.6,51.15],max:19,url:(z,x,y)=>`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`,
    credit:['IGN France, BD ORTHO, Licence Ouverte 2.0','https://www.data.gouv.fr/pages/legal/licences/etalab-2.0/'],gain:1.12},
  {id:'es',country:'ES',box:[-18.3,27.5,4.4,43.9],max:19,url:(z,x,y)=>`https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`,
    credit:['Obra derivada de PNOA CC-BY 4.0 scne.es','https://www.scne.es']},
  {id:'nl',country:'NL',box:[3.3,50.74,7.25,53.6],max:19,url:(z,x,y)=>`https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/${z}/${x}/${y}.jpeg`,
    credit:['PDOK / Beeldmateriaal.nl CC BY 4.0','https://www.pdok.nl/']},
  {id:'jp',country:'JP',box:[122.9,24.0,146.0,45.6],max:18,url:(z,x,y)=>`https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`,
    credit:['地理院タイル (GSI)','https://maps.gsi.go.jp/development/ichiran.html']},
  // coast of California, Oregon, Washington: 2023 flight, public domain; only a strip along the sea, so it is asked first and USGS fills the rest
  {id:'noaa',country:'US',box:[-124.9,32.4,-117.0,48.5],max:19,url:(z,x,y)=>`https://stormscdn.ngs.noaa.gov/wc2301a-ob-n/${z}/${x}/${y}`,
    credit:['NOAA National Geodetic Survey','https://www.fisheries.noaa.gov/inport/item/39807']},
  {id:'us',country:'US',box:[-170,18,-64,72],max:16,url:(z,x,y)=>`https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
    credit:['USGS The National Map','https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits']},
  /* Italy 2012, 0.5 m. The service itself says: fees "Nessuna condizione applicata", access "Nessuno", use "Questo servizio è ad accesso pubblico.
     Citare sempre la fonte del servizio." It names no open licence, so the coordinator must say yes before it goes live: OFF until then.
     A page that has the yes passes {allow:['it']} to createWorld. */
  {id:'it',country:'IT',on:false,box:[6.6,35.4,18.6,47.1],max:18,url:wms('https://wms.pcn.minambiente.it/ogc?MAP=/ms_ogc/WMS_v1.3/raster/ortofoto_colore_12.map&','OI.ORTOIMMAGINI.2012.32,OI.ORTOIMMAGINI.2012.33'),
    credit:['Geoportale Nazionale – MASE, Ortofoto AGEA 2009-2012','https://gn.mase.gov.it/'],gain:1.15},
];
export const SAT={id:'sat',country:'',max:13,size:512,url:(z,x,y)=>`https://tiles.mapterhorn.com/imagery/${z}/${x}/${y}.webp`,
  credit:['Satellite colours, details added: contains modified Copernicus Sentinel data, Mapterhorn','https://mapterhorn.com/attribution'],gain:1};
export const BASE_CREDITS=[
  {text:'Relief: Mapterhorn',url:'https://mapterhorn.com/attribution'},
  {text:'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',url:'https://openfreemap.org/'},
  {text:'Where that relief does not answer: Terrain Tiles by Mapzen and its sources',url:'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',now:false}
];
export const byId=id=>id==='sat'?SAT:SOURCES.find(s=>s.id===id);
export function candidates(lon,lat,allow=[]){return SOURCES.filter(s=>(s.on!==false||allow.includes(s.id))&&lon>=s.box[0]&&lon<=s.box[2]&&lat>=s.box[1]&&lat<=s.box[3])}
export const RELIEF=(z,x,y)=>`https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;
export const RELIEF2=(z,x,y)=>`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
