import {RIVERS,MOUNTAINS,nearestWaterPoint,isLandPoint,isWaterPoint} from './national-geography.mjs';
import {ATLAS_PORT_WATERS} from './data/design/atlas-cities.mjs';
import {TOWN_SITES,TOWN_FRAME} from './town-art.mjs';
import {CITY_DESIGNS} from './data/design/cities.mjs';
import {POST_SITES} from './data/design/road-prefectures.mjs';
import {crossingNodes} from './road-crossings.mjs';
import {cityMapSize} from './city-classification.mjs';

export const TOWN_MAP_SCALE=.06;
const footprint=place=>place.kind==='junction'||place.citySize==='small'?.31:place.kind==='gate'?.44:place.kind==='port'?.46:.67*cityMapSize(place);
const settlements=[...CITY_DESIGNS,...POST_SITES,...crossingNodes.filter(n=>!POST_SITES.some(p=>p.id===n.id))];
const scaleCache=new Map();
// Keep atlas anchors fixed and reserve countryside between all settlement footprints.
// Authored neighbors make this stable across ownership, construction and saves.
function mapScale(place){
 const key=[place.id,place.kind,place.citySize,place.x,place.y].join(':');
 if(scaleCache.has(key))return scaleCache.get(key);
 const base=TOWN_MAP_SCALE*footprint(place);
 let density=1;
 const height=2*Math.max(Math.abs(TOWN_FRAME.y),Math.abs(TOWN_FRAME.y+TOWN_FRAME.height));
 for(const other of settlements){
  if(other.id===place.id)continue;
  // New posts fit the available space around the established city footprint.
  if(other.id.startsWith('post-')&&place.citySize==='large')continue;
  const separation=Math.max(Math.abs(place.x-other.x)/TOWN_FRAME.width,Math.abs(place.y-other.y)/height);
  // Share the available span proportionally and leave at least a third open.
  density=Math.min(density,(2/3)*separation/((base+TOWN_MAP_SCALE*footprint(other))/2));
 }
 let scale=base*density;
 // Moving a neighboring port must not let a coastal city expand into the sea.
 // Ports retain their waterfront footprint; only city foundations need dry land.
 if(place.kind==='city'&&isLandPoint(place.x,place.y)){
  const nearWater=isWaterPoint(place,Math.hypot(TOWN_FRAME.width/2,Math.abs(TOWN_FRAME.y))*scale);
  const fits=()=>{for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){
   const x=place.x+(TOWN_FRAME.x+TOWN_FRAME.width*i/8)*scale,y=place.y+TOWN_FRAME.y*(1-j/4)*scale;
   if(x<=0||x>=1024||y<=0||y>=1024||nearWater&&isWaterPoint({x,y}))return false;
  }return true;};
  while(scale>.0001&&!fits())scale*=.95;
 }
 const result=Math.floor(scale*10000)/10000;scaleCache.set(key,result);return result;
}

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const round=n=>Math.round(n*100)/100;
const hash=text=>[...text].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
// Art-space anchors: supplies lie beside the road at passes and on land at ports.
const SPACE_SITES={
 large:{commerce:[-78,2,88],farm:[188,158,110],granary:[97,7,82],workshop:[91,76,76],barracks:[5,83,84],clinic:[-88,77,72],drill:[125,127,72],walls:[0,141,98],hall:[6,-53,92]},
 small:{commerce:[-66,4,76],farm:[186,146,106],granary:[74,8,76],workshop:[84,68,66],barracks:[9,63,72],clinic:[-69,63,63],drill:[126,112,63],walls:[-9,136,88],hall:[3,-48,79]},
 gate:{commerce:[-80,36,72],farm:[173,155,100],granary:[103,19,80],workshop:[96,88,72],barracks:[-90,104,77],clinic:[-93,-16,65],drill:[121,145,70],walls:[0,-73,128],hall:[88,-40,68]},
 port:{commerce:[73,-6,86],farm:[184,139,105],granary:[121,39,86],workshop:[109,99,70],barracks:[41,111,70],clinic:[-18,22,64],drill:[157,150,68],walls:[25,156,80],hall:[24,-47,78]}
};
function nearestLine(point,lines){
 let best={distance:Infinity,x:0,y:0};
 for(const line of lines)for(let i=1;i<line.points.length;i++){
  const [ax,ay]=line.points[i-1],[bx,by]=line.points[i],dx=bx-ax,dy=by-ay;
  const t=clamp(((point.x-ax)*dx+(point.y-ay)*dy)/(dx*dx+dy*dy||1),0,1),x=ax+dx*t,y=ay+dy*t,distance=Math.hypot(point.x-x,point.y-y);
  if(distance<best.distance)best={distance,x,y};
 }
 return best;
}
// Geometry and identity only: ownership, simulation RNG and building levels cannot move a city.
export function townLayout(place){
 const seed=hash(place.id),river=place.kind==='port'?nearestWaterPoint(place,ATLAS_PORT_WATERS[place.id]):nearestLine(place,RIVERS),mountain=nearestLine(place,MOUNTAINS);
 const region=place.kind==='gate'?(place.province==='益州'?'pineGorge':'gorge'):
  place.kind==='port'?'river':place.province==='凉州'?'frontier':mountain.distance<20||['益州','南中'].includes(place.province)?'mountain':river.distance<22||['扬州','荆南','交州'].includes(place.province)?'river':'plain';
 const kind=place.kind==='junction'||place.citySize==='small'?'prefecture':['gate','port'].includes(place.kind)?place.kind:place.citySize==='large'?'large':'small',spaceKind=kind==='prefecture'?'small':kind;
 const flip=region==='river'?river.x>place.x:!!(seed&1),spreadX=.88+(seed%5)*.025,spreadY=.84+((seed>>>4)%5)*.035;
 const sites=Object.fromEntries(Object.entries(TOWN_SITES).map(([key,site])=>{
  const local=hash(place.id+':'+key),jitterX=(local%17)-8,jitterY=((local>>>8)%13)-6;
  const extras={large:{arrowTower:[-167,9,65],musicStage:[132,-14,64],aidCamp:[-142,128,65]},small:{arrowTower:[-137,5,58],musicStage:[111,-11,56],aidCamp:[-122,116,55]},gate:{arrowTower:[-148,16,64],musicStage:[67,-9,60],aidCamp:[-135,144,57]},port:{arrowTower:[-83,-3,62],musicStage:[169,71,57],aidCamp:[-31,111,58]}};
  const [baseX,baseY,width]=SPACE_SITES[spaceKind][key]||extras[spaceKind][key];
  const x=baseX*(flip?-1:1)*spreadX+jitterX*.6,y=baseY*spreadY+jitterY*.6;
  return [key,{...site,x:round(x),y:round(y),width:round(width*(.96+(local%5)*.012))}];
 }));
 const layout={kind,region,flip,mapScale:mapScale(place),sites};
 // Leave the mouth of the painted basin open towards its source water.
 if(kind==='port'&&Math.abs(river.y-place.y)>1.2*Math.abs(river.x-place.x))layout.inlet=river.y<place.y?'north':'south';
 return layout;
}
