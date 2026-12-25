import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MAP_GPU_PROFILE,mapBudgetedTileLevel,mapVisibleTiles,validateMapGPUManifest} from '../map-gpu-assets.mjs';
import {mapCityDrawCommands} from '../map-gpu-city.mjs';
import {assetFile,ASSET_ROOT} from '../asset-workspace.mjs';
import {catalogAssetURLs,sanitizeAssetCatalog} from '../asset-catalog.mjs';
import {townLayout} from '../town-layout.mjs';
import {CITY_DESIGNS} from '../data/design/cities.mjs';
import {ATLAS_PORT_WATERS} from '../data/design/atlas-cities.mjs';
import {nearestWaterPoint} from '../national-geography.mjs';
import {passLandforms,portBasins} from '../scripts/map-relief.mjs';
import {approachWorkers} from '../town-workers.mjs';
import {mapSeasonForDay} from '../national-map-view.mjs';
import {mapLandscapeBlend} from '../map-detail-level.mjs';

test('landscape detail, roads and territorial tint remain continuous at every zoom boundary',()=>{
 const sample=size=>mapLandscapeBlend({width:size*1.6,height:size});
 for(const size of [32,48,85,110,150,170,240,320,330,340,350,420,490,530,590,690,720,900,1024]){
  const before=sample(size-.001),after=sample(size+.001);
  assert.deepEqual(sample(size),mapLandscapeBlend({width:size,height:size*1.6}));
  for(const key of ['roads','territory','detail']){
   assert.ok(before[key]>=0&&before[key]<=1,key);
   assert.ok(Math.abs(before[key]-after[key])<.0001,key+' at '+size);
  }
 }
 assert.equal(sample(330).detail,0);
 assert.equal(sample(48).detail,1);
 assert.ok(sample(48).roads<sample(170).roads);
 assert.ok(sample(170).territory<sample(900).territory);
});

test('national scenery follows the campaign quarter and honours an explicit preview',()=>{
 for(const [day,season] of [[1,'spring'],[90,'spring'],[91,'summer'],[180,'summer'],[181,'autumn'],[270,'autumn'],[271,'winter'],[360,'winter'],[361,'spring']]){
  assert.equal(mapSeasonForDay(day),season);
  assert.equal(mapSeasonForDay(day,'winter'),'winter');
 }
});

test('GPU texture plan covers the view with a bounded working set at every zoom and aspect',()=>{
 for(const view of [{x:0,y:0,width:1024,height:1024},{x:298,y:391,width:806,height:560},{x:501,y:412,width:259,height:180},{x:711,y:437,width:32,height:32}])for(const scale of [1,2,8,32,100])for(const layers of [2,3,5]){
  const level=mapBudgetedTileLevel(view,scale,layers),tiles=mapVisibleTiles(view,level,12/scale);
  assert.ok((tiles.length+1)*layers*516**2*4<=MAP_GPU_PROFILE.terrainBudget);
  for(const t of tiles)assert.ok(t.x>=0&&t.y>=0&&t.index<4**level);
 }
});
test('compiled pack declares every atlas frame and parent tile and rejects malformed references',async()=>{
 const catalog=JSON.parse(await readFile(assetFile('./assets/manifest.json'),'utf8')),manifest=JSON.parse(await readFile(assetFile(catalog.mapGPU),'utf8'));
 assert.equal(validateMapGPUManifest(manifest),manifest);assert.ok(catalogAssetURLs(catalog).includes(catalog.mapGPU));assert.equal(sanitizeAssetCatalog(catalog).mapGPU,catalog.mapGPU);
 const broken=structuredClone(manifest);broken.terrain.roads[0]=[];assert.throws(()=>validateMapGPUManifest(broken),/pyramid/);
 const escaped=structuredClone(manifest),id=Object.keys(escaped.frames.high)[0];escaped.frames.high[id].url='./assets/../private.webp';assert.throws(()=>validateMapGPUManifest(escaped),/frame/);
 for(const e of Object.values(manifest.files))assert.ok(e.width<=1024&&e.height<=1024,'raw high resolution art never becomes an unbounded runtime texture');
});
test('GPU town art uses legal saved levels, real construction and stable shared world anchors',()=>{
 const layout=townLayout({id:'xuchang',kind:'city',citySize:'large',x:711,y:436.8}),district={key:'commerce',level:5,condition:.5,project:{paused:true}};
 const model={kind:'city',layout,gateCondition:1,districts:[district]},before=JSON.stringify(model),commands=mapCityDrawCommands(model);
 assert.equal(JSON.stringify(model),before);assert.equal(commands.filter(c=>c.id.startsWith('building/')).length,3);assert.ok(commands.some(c=>c.id==='building/commerce/damaged'));assert.ok(commands.some(c=>c.id==='construction'&&c.alpha===.7));
 assert.equal(mapCityDrawCommands({...model,districts:[]}).length,2,'public unknown cities cannot reveal facilities');
 const main=commands.find(c=>c.id==='building/commerce/damaged'),site=layout.sites.commerce,width=site.width*(.82+5*.085);assert.equal(main.x,site.x-width/2);assert.equal(main.y,site.y-width*.83);
});

test('every quay faces its assigned water and both atlas resolutions keep the setting registered',async()=>{
 const catalog=JSON.parse(await readFile(assetFile('./assets/manifest.json'),'utf8'));
 const {frames}=JSON.parse(await readFile(assetFile(catalog.mapGPU),'utf8'));
 const basins=portBasins();
 for(const place of CITY_DESIGNS.filter(c=>c.kind==='port'||c.kind==='gate')){
  const layout=townLayout(place),flip=layout.flip?-1:1;
  if(place.kind==='port'){
   const water=nearestWaterPoint(place,ATLAS_PORT_WATERS[place.id]);
   const channel=basins.find(b=>b.points.length===2&&b.points[1][0]===water.x&&b.points[1][1]===water.y);
   assert.ok(channel,place.name);
   const [x,y]=channel.points[0];
   assert.ok((x-place.x)*flip<0,place.name);
   if(layout.inlet)assert.equal(layout.inlet,y<place.y?'north':'south');
  }
  for(const season of ['spring','summer','autumn','winter']){
   const commands=mapCityDrawCommands({layout,kind:place.kind,gateCondition:.5,districts:[]},season);
   assert.equal(commands.length,2);
   assert.match(commands[0].id,new RegExp('^ground/'+season+'/'+place.kind));
   for(const c of commands){
    assert.equal(c.flip,flip);
    assert.ok(frames.low[c.id]&&frames.high[c.id],c.id);
   }
  }
 }
});

test('porters stay on the public wharves when facilities occupy a yard route',()=>{
 const layout=townLayout(CITY_DESIGNS.find(c=>c.kind==='port'));
 const empty=approachWorkers(layout,[]);
 assert.match(empty,/data-town-worker="pole"/);
 assert.match(empty,/data-town-worker="lift"/);
 const occupied=approachWorkers({...layout,sites:{granary:{x:0,y:55,width:80}}},[{key:'granary',level:1}]);
 assert.doesNotMatch(occupied,/data-town-worker="pole"/);
 assert.match(occupied,/data-town-worker="lift"/);
});

test('gate ridges match the atlas anchor, handedness and footprint of the gorge in every season',async()=>{
 const catalog=JSON.parse(await readFile(assetFile('./assets/manifest.json'),'utf8'));
 const {frames}=JSON.parse(await readFile(assetFile(catalog.mapGPU),'utf8'));
 const ridges=passLandforms(),variants=new Set();
 for(const gate of CITY_DESIGNS.filter(c=>c.kind==='gate')){
  const layout=townLayout(gate);
  assert.deepEqual(ridges.find(r=>r.x===gate.x&&r.y===gate.y),{x:gate.x,y:gate.y,sign:layout.flip?-1:1,scale:layout.mapScale});
  assert.equal(layout.region,gate.province==='益州'?'pineGorge':'gorge');
  assert.ok(catalogAssetURLs(catalog).includes(catalog.town.terrains[layout.region]));
  for(const season of ['spring','summer','autumn','winter']){
   const [ground,wall]=mapCityDrawCommands({kind:'gate',layout,gateCondition:1},season);
   assert.equal(ground.x+ground.width/2,0);
   assert.equal(ground.y+ground.height/2,0);
   assert.ok(ground.width>wall.width&&ground.height>wall.height);
   if(season==='summer')variants.add(frames.high[ground.id].url);
   for(const lod of ['low','high'])assert.notDeepEqual(frames[lod][ground.id],frames[lod]['ground/'+season+'/mountain']);
  }
 }
 assert.equal(variants.size,2);
});
