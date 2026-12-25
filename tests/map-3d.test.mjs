import test from 'node:test';
import assert from 'node:assert/strict';
import {mockMapModels} from './map-3d-fixture.mjs';
import {validateMapModels,settlementMesh} from '../map-3d-geometry.mjs';
import {reliefField,terrainField,gridMesh,FIELD_SIDE} from '../map-3d-terrain.mjs';
import {atlasPoint} from '../data/design/ancient-atlas.mjs';
import {mergeOfficerFaces} from '../map-art-delivery.mjs';
import {catalogAssetURLs} from '../asset-catalog.mjs';
import {assetURL} from '../art-assets.mjs';
import {townLayout} from '../town-layout.mjs';
import {townPoint,townBasis} from '../town-geometry.mjs';
import {townBearing} from '../map-gpu-city.mjs';
import {buildRoadNetwork} from '../road-network.mjs';
import {NATIONAL_ROAD_DESIGNS} from '../data/design/roads.mjs';
import {roadCurve,curvedRoadPoint} from '../road-geometry.mjs';
import {CITY_DESIGNS} from '../data/design/cities.mjs';
import {ATLAS_PORT_WATERS} from '../data/design/atlas-cities.mjs';
import {nearestWaterPoint} from '../national-geography.mjs';

test('seasonal panorama samples the inked Han, Wei and Fen at the revised river beds',()=>{
 const field=terrainField(),height=reliefField();
 assert.equal(field.length,4*height.length);
 for(const [now,ink] of [[[630,729],[630,693]],[[875,752],[875,785]],[[722,610],[722,650]],[[899,406],[863,406]],[[1000,850],[1000,850]]]){
  const [x,y]=atlasPoint(now),[u,v]=atlasPoint(ink);
  const i=Math.round(y/2)*FIELD_SIDE+Math.round(x/2);
  assert.equal(field[4*i],height[i]);
  assert.ok(Math.hypot(x+(field[4*i+1]-128)/4-u,y+(field[4*i+2]-128)/4-v)<1.5,now.join(','));
 }
});

test('seasonal registration preserves sample order on both axes and covers every harbour approach',()=>{
 const field=terrainField(),n=FIELD_SIDE;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=4*(y*n+x);
  // Two world units between vertices, with offsets encoded in quarters.
  if(x&&field[i+1]+8<=field[i-4+1])assert.fail('reversed longitude at '+x+','+y);
  if(y&&field[i+2]+8<=field[i-4*n+2])assert.fail('reversed latitude at '+x+','+y);
 }
 const weight=({x,y})=>field[4*(Math.round(y/2)*n+Math.round(x/2))+3];
 for(const p of CITY_DESIGNS.filter(p=>p.kind==='port')){
  const bank=nearestWaterPoint(p,ATLAS_PORT_WATERS[p.id]);
  assert.equal(weight(p),255,p.name);
  assert.equal(weight(bank),255,p.name);
 }
 for(const id of ['luoyang','xuchang'])assert.equal(weight(CITY_DESIGNS.find(c=>c.id===id)),0,id);
});

test('Passes follow the two through roads regardless of road order and mirroring',()=>{
 const {roads,junctions}=buildRoadNetwork(CITY_DESIGNS,NATIONAL_ROAD_DESIGNS);
 const places=new Map([...CITY_DESIGNS,...junctions].map(p=>[p.id,p]));
 for(const g of CITY_DESIGNS.filter(p=>p.kind==='gate')){
  const layout=townLayout(g),neighbors=roads.filter(pair=>pair.includes(g.id)).map(pair=>places.get(pair.find(id=>id!==g.id)));
  const angle=townBearing(g,layout,neighbors);
  assert.equal(angle,townBearing(g,{...layout,flip:!layout.flip},[...neighbors].reverse()));
  const axis=townPoint(townBasis(angle),0,1);
  const cosines=neighbors.map(p=>{
   const curve=roadCurve(g,p),at=curvedRoadPoint(g,p,Math.min(.5,210*layout.mapScale/curve.length));
   const x=at.x-g.x,y=at.y-g.y;
   return (x*axis.x+y*axis.y)/(Math.hypot(x,y)*Math.hypot(axis.x,axis.y));
  });
  assert.ok(Math.max(...cosines)>.7&&Math.min(...cosines)<-.7,g.name);
  if(g.name==='虎牢关')assert.ok(Math.abs(axis.x)>5*Math.abs(axis.y));
 }
 const port=CITY_DESIGNS.find(p=>p.kind==='port');
 assert.equal(townBearing(port,townLayout(port),CITY_DESIGNS),0);
});

test('Ground, walls and district bases rotate together, retaining verticals across detail levels',()=>{
 const kit=mockMapModels(),city=CITY_DESIGNS.find(c=>c.id==='xuchang'),layout=townLayout(city);
 const model={layout,districts:[{key:'hall',level:3,condition:1}],gateCondition:1};
 const {junctions}=buildRoadNetwork(CITY_DESIGNS,NATIONAL_ROAD_DESIGNS);
 const angle=townBearing(city,layout,[junctions.find(p=>p.id==='junction:wan:xuchang')]);
 assert.ok(angle>0);
 for(const lod of [0,1,2]){
  const before=settlementMesh(kit,model,lod);
  const after=settlementMesh(kit,{...model,layout:{...layout,angle}},lod);
  assert.deepEqual(after.indices,before.indices);
  for(let i=0;i<before.vertices.length;i+=7){
   const p=townPoint(townBasis(angle),before.vertices[i],before.vertices[i+1]);
   assert.ok(Math.abs(after.vertices[i]-p.x)<.001&&Math.abs(after.vertices[i+1]-p.y)<.001);
   assert.equal(after.vertices[i+2],before.vertices[i+2]);
  }
 }
});
test('Shared elevation samples are continuous, stable and independent of campaign data',()=>{
 const field=reliefField();assert.equal(field.length,FIELD_SIDE**2);
 assert.ok(field.some(h=>h>130));assert.equal(reliefField(),field);
 const grid=gridMesh(48);assert.equal(grid.indices.length,48**2*6);
 assert.ok(grid.indices.every(i=>i*2<grid.vertices.length));
});
test('A 3D settlement uses only saved or public districts, with stable anchors and correctly sized LODs',()=>{
 const kit=validateMapModels(mockMapModels());
 for(const c of CITY_DESIGNS){
  const layout=townLayout(c),model={layout,kind:c.kind,gateCondition:1,districts:[]};
  const empty=settlementMesh(kit,model);
  model.districts=[{key:'hall',level:0}];
  assert.deepEqual(settlementMesh(kit,model),empty);
  model.districts[0].project={progress:.7,paused:true};
  assert.ok(settlementMesh(kit,model).indices.length>empty.indices.length);
  model.districts=[{key:'hall',level:5,condition:.6}];
  const before=JSON.stringify(model),m=settlementMesh(kit,model);
  assert.ok(m.indices.length>empty.indices.length*3);
  assert.ok(m.indices.every(i=>i*7<m.vertices.length)&&m.vertices.every(Number.isFinite));
  assert.ok(m.indices.length>settlementMesh(kit,model,0).indices.length);
  assert.equal(JSON.stringify(model),before);
 }
});
test('soft dirt washes have a centre and a feathered rim outside the solid shadow draw',()=>{
 const library=mockMapModels();
 library.materials.dust=['b49a75',0];
 library.parts.large.unshift(['yard','dust',0,0,0,48,54,.31],['box','dust',0,0,.4,18,60,.14]);
 const model={layout:{kind:'large'},gateCondition:1,districts:[]};
 const {indices,vertices,solidCount}=settlementMesh(validateMapModels(library),model);
 const material=i=>vertices[7*indices[i]+6];
 assert.ok(solidCount>0&&solidCount<indices.length);
 for(let i=0;i<solidCount;i++)assert.ok(material(i)>=0&&material(i)<=10);
 for(let i=solidCount;i<indices.length;i+=3){
  assert.ok([11,12].includes(-material(i)));
  assert.equal(material(i+1),-material(i));assert.equal(material(i+2),-material(i));
 }
});
test('Reject corrupt references, cyclic parts, unsafe material and excessive repeats',()=>{
 for(const part of [['@','large',0,0,0,1],['@','missing',0,0,0,1],['box','tile',0,0,0,-2,3,4],['*','hall',0,0,0,1,0,900,1,1]]){
  const kit=mockMapModels();kit.parts.large=[part];assert.throws(()=>validateMapModels(kit));
 }
});
test('Private delivery only fills missing face slots and is included by the public catalog',()=>{
 const urls=['./assets/models/a.json','./assets/officers/faces/0123456789abcdef/index.json'];
 assert.deepEqual(catalogAssetURLs({version:1,id:'pack',mapModels:urls[0],portraitSet:urls[1]}),urls);
 const files=['cao','person-111'].map(id=>({id,url:'./assets/officers/faces/0123456789abcdef/'+id+'.webp',sha256:'a'.repeat(64),width:384,height:384}));
 const master={neutral:{url:'kept'}},faces={version:1,id:'officer-faces',files};
 const merged=mergeOfficerFaces({cao:master},faces);
 assert.equal(merged.cao,master);assert.equal(assetURL(merged['person-111'].portrait.url),files[1].url);
 assert.ok(!merged['person-111'].neutral);
 files[0].url=files[1].url;assert.throws(()=>mergeOfficerFaces({},faces));
});
