import {fmt} from './util.js';

/* ---------- Konfiguration ---------- */
export const BB='46.21,10.38,47.10,12.48';
export const GLYPHS='https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const BZB=[10.38,46.21,12.48,47.10];
export const BZWMS=(svc,layer,fmt)=>`https://geoservices.buergernetz.bz.it/mapproxy/${svc}/wms?LAYERS=${layer}&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&FORMAT=${fmt}&WIDTH=512&HEIGHT=512&VERSION=1.3.0&SERVICE=WMS&REQUEST=GetMap`;
export const STYLES={topo:'https://tiles.openfreemap.org/styles/liberty',
  sat:{version:8,glyphs:GLYPHS,sources:{
    esri:{type:'raster',tileSize:256,maxzoom:19,attribution:'Bilder © Esri, Maxar, Earthstar Geographics',tiles:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']},
    bzo:{type:'raster',tileSize:512,minzoom:9,maxzoom:20,bounds:BZB,attribution:'Orthofoto 2023 © Land Südtirol (CC0)',tiles:[BZWMS('p_bz-Orthoimagery','Aerial-2023-RGB','image/jpeg')]}},
    layers:[{id:'esri',type:'raster',source:'esri'},{id:'bzo',type:'raster',source:'bzo',paint:{'raster-fade-duration':200}}]}};
export const DEM_URL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'; // für Berechnungen (Sichtbarkeit, Höhen, Routen)
export const DEM=()=>({type:'raster-dem',url:'https://tiles.mapterhorn.com/tilejson.json',encoding:'terrarium',attribution:'Gelände © Mapterhorn · Grenzen: ISTAT/openpolis · Lawinen: Euregio'});
export const MIRRORS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
export const AVAL_REG='https://regions.avalanches.org/micro-regions/IT-32-BZ_micro-regions.geojson.json';
export const AVAL_BUL=['https://static.avalanche.report/bulletins/latest/IT-32-BZ_de_CAAMLv6.json','https://avalanche.report/bulletins/latest/IT-32-BZ_de_CAAMLv6.json'];

export const FALLBACK=[['Ortler',46.5086,10.5447,3905],['Königspitze',46.4775,10.5686,3851],['Weißkugel',46.7975,10.7275,3739],['Similaun',46.7656,10.8792,3599],
 ['Hochfeiler',46.9725,11.7272,3510],['Dreiherrnspitze',47.0817,12.2164,3499],['Hochwilde',46.7681,11.0175,3480],['Hochgall',46.9267,12.1381,3436],
 ['Langkofel',46.5244,11.7331,3181],['Sass Rigais',46.6036,11.7647,3025],['Kesselkogel',46.4589,11.6417,3004],['Große Zinne',46.6189,12.3036,2999],
 ['Peitlerkofel',46.6633,11.8167,2875],['Hirzer',46.7358,11.2442,2781],['Ifinger',46.7031,11.2361,2581],['Schlern (Petz)',46.5047,11.5786,2563],
 ['Laugenspitze',46.5531,11.0675,2434],['Kronplatz',46.7394,11.9561,2275],['Rittner Horn',46.6094,11.4561,2260]];
export const DIFF={1:['T1','Wandern','#e8b923'],2:['T2','Bergwandern','#e07a1f'],3:['T3','Anspruchsvolles Bergwandern','#d42a20'],4:['T4','Alpinwandern','#3b6fd1'],
  5:['T5','Anspruchsvolles Alpinwandern','#1f3f8f'],6:['T6','Schwieriges Alpinwandern','#111111'],7:['KS','Klettersteig','#8a45b0'],8:['Weg','Weg ohne Bewertung','#8fa39a'],0:['–','Kein Weg (weglos/Kletterei)','#bdb7aa']};
export const AV={1:['1 gering','#ccff66'],2:['2 mäßig','#ffff00'],3:['3 erheblich','#ff9900'],4:['4 groß','#ff0000'],5:['5 sehr groß','#6b0000'],0:['kein Schnee','#e4e1d8']};
export const AVV={low:1,moderate:2,considerable:3,high:4,very_high:5,no_snow:0};
