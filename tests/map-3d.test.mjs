import test from 'node:test';
import assert from 'node:assert/strict';
import {mockMapModels} from './map-3d-fixture.mjs';
import {validateMapModels,settlementMesh} from '../map-3d-geometry.mjs';
import {landscapeLayout,SIDE,roadStrips} from '../map-3d-country.mjs';
import {townBuffer,program,linkPrograms} from '../map-3d-gl.mjs';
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
import {nearestWaterPoint,RIVERS} from '../national-geography.mjs';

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

test('Rounded bends keep the surveyed course of every river below water before city grading',()=>{
 const {field}=landscapeLayout([],[]);
 for(const {name,points} of RIVERS){
  for(let i=1;i<points.length;i++){
   const [ax,ay]=points[i-1],[bx,by]=points[i];
   const count=Math.ceil(Math.hypot(ax-bx,ay-by)*2);
   for(let j=0;j<=count;j++){
    const x=Math.round(ax+(bx-ax)*j/count),y=Math.round(ay+(by-ay)*j/count);
    assert.ok(field[(y*SIDE+x)*4+1]<128,`${name} at ${x},${y}`);
   }
  }
 }
});
test('Mesh constraints reserve real harbour basins, dry city sites, and clear the roads for every season',()=>{
 const paths=['M468 397L480 402L486 403','M30 50L60 90'];
 const {field,woods,roads}=landscapeLayout(CITY_DESIGNS,paths);
 assert.equal(field.length,4*SIDE*SIDE);
 const at=(x,y)=>4*(Math.round(y)*SIDE+Math.round(x));
 for(const c of CITY_DESIGNS){
  const i=at(c.x,c.y);
  assert.equal(field[i+3],255,c.name);
  if(c.kind==='city')assert.ok(field[i+1]>128,c.name);
  if(c.kind==='port'){
   const {mapScale:s,flip}=townLayout(c);
   assert.ok(field[at(c.x-192*s*(flip?-1:1),c.y+12*s)+1]<128,c.name);
  }
 }
 assert.ok(roads.indices.length===18&&roads.indices.every(i=>4*i<roads.vertices.length));
 assert.equal(field[at(480,402)+2],0);
 assert.deepEqual(landscapeLayout(CITY_DESIGNS,paths).woods,woods);
 for(const instances of Object.values(woods)){
  assert.ok(instances.length>0&&instances.length%4===0);
  for(let i=0;i<instances.length;i+=4){
   const k=at(instances[i],instances[i+1]);
   assert.ok(field[k+1]>128&&field[k+2]>58&&field[k+3]<=90);
  }
 }
});
test('Vegetation and crest masks reuse registration without altering the painted fallback',()=>{
 const before=terrainField().slice(),layout=landscapeLayout(CITY_DESIGNS,[]);
 const {details,woods}=layout;
 assert.notEqual(details,terrainField());
 assert.deepEqual(terrainField(),before);
 assert.equal(details.length,before.length);
 let registrationChanges=0;
 for(let j=0;j<details.length;j+=4)if(details[j+1]!==before[j+1]||details[j+2]!==before[j+2])registrationChanges++;
 assert.equal(registrationChanges,0);
 const at=(x,y)=>(Math.round(y*.5)*FIELD_SIDE+Math.round(x*.5))*4;
 for(const k of ['elm','cedar']){
  const trees=woods[k];
  for(let i=0;i<trees.length;i+=4)assert.ok(details[at(trees[i],trees[i+1])]>0);
 }
 assert.ok(details[at(678,290)+3]>170,'Taihang crest');
 assert.equal(details[at(704,442)+3],0,'Xuchang plain');
});
test('Distinct rear wards keep the same district anchors and work on a reduced kit',()=>{
 const kit=mockMapModels();
 // Reuse the fixture components so this also runs before an art delivery.
 kit.parts.large=[['@','ridgeWard',0,0,0,1]];
 kit.parts.ridgeWard=[['@','terrace',0,-110,0,1]];
 kit.parts.terrace=kit.parts.small;
 kit.parts.galleryHall=kit.parts.gate;
 validateMapModels(kit);
 const layout=townLayout(CITY_DESIGNS.find(c=>c.id==='luoyang'));
 const model=(id,districts=[])=>({layout,id,districts,gateCondition:1});
 const hall=[{key:'hall',level:1,condition:1}];
 for(const lod of [0,1,2]){
  const mesh=(id,ds)=>settlementMesh(kit,model(id,ds),lod).vertices;
  const a=mesh('luoyang'),b=mesh('town-18');
  assert.ok(a.length>b.length);
  assert.ok(b.every(Number.isFinite));
  assert.deepEqual(mesh('luoyang',hall).slice(a.length),mesh('town-18',hall).slice(b.length));
  assert.deepEqual(mesh('luoyang',[{key:'hall',level:0}]),a);
 }
});
test('Road ribbon keeps the centreline used for map hits and never connects separate paths',()=>{
 const distances=new Float32Array(SIDE*SIDE).fill(8);
 const {vertices,indices}=roadStrips(['M1 1L4 5','M9 10L10 11','M2 3Lbad'],distances);
 assert.deepEqual(Array.from(indices),[0,1,2,2,1,3,4,5,6,6,5,7]);
 for(const [i,[x,y]] of [[1,1],[4,5],[9,10],[10,11]].entries()){
  assert.ok(Math.abs((vertices[8*i]+vertices[8*i+4])*.5-x)<.00001);
  assert.ok(Math.abs((vertices[8*i+1]+vertices[8*i+5])*.5-y)<.00001);
 }
});
test('Gate grading follows the wall footprint without moving its centre, a port or a river',()=>{
 const gates=CITY_DESIGNS.filter(p=>p.kind==='gate');
 const {roads,junctions}=buildRoadNetwork(CITY_DESIGNS,NATIONAL_ROAD_DESIGNS);
 const places=new Map([...CITY_DESIGNS,...junctions].map(p=>[p.id,p]));
 const oriented=gates.map(p=>{
  const neighbors=roads.filter(pair=>pair.includes(p.id)).map(pair=>places.get(pair.find(id=>id!==p.id)));
  return {...p,angle:townBearing(p,townLayout(p),neighbors)};
 });
 const {forms,field}=landscapeLayout(oriented,[]);
 const original=landscapeLayout([],[]).field;
 const at=(x,y)=>4*(Math.round(y)*SIDE+Math.round(x));
 for(const p of oriented){
  const k=at(p.x,p.y);
  assert.equal(field[k+3],255,p.name);
  assert.ok(forms[k]>0&&forms[k+1]===255,p.name);
  for(const dir of [-1,1]){
   const local=townPoint(townBasis(p.angle),dir*256*townLayout(p).mapScale,0);
   const j=at(p.x+local.x,p.y+local.y);
   assert.ok(field[j+3]<128,p.name);
   assert.ok(forms[j]>15||field[j+1]<128,p.name);
  }
 }
 for(let k=1;k<field.length;k+=4)if(field[k]!==original[k])assert.fail('changed bank at '+k);
});
test('Long roads conform to the ground, preserve corners and classify only mountain corridors',()=>{
 const paths=[{d:'M60 54L70 54L70 70',mountain:true},{d:'M125 55L148 55',mountain:false}];
 const {roads,forms,field}=landscapeLayout([],paths);
 const at=(x,y)=>4*(y*SIDE+x);
 for(const [x,y] of [[67,54],[70,54],[70,70],[145,55]])assert.equal(field[at(x,y)+2],0);
 assert.equal(forms[at(70,65)+2],255);
 assert.equal(forms[at(135,55)+2],0);
 let corners=0;
 for(let i=0;i<roads.vertices.length;i+=8){
  const v=roads.vertices,x=(v[i]+v[i+4])/2,y=(v[i+1]+v[i+5])/2;
  if(x===70&&y===54)corners++;
  if(v[i+3])assert.ok(v[i+3]-v[i-5]<=1.151);
 }
 assert.equal(corners,1);
});
test('Distant buffers retain the rendered silhouette, material codes and translucent draw sections',()=>{
 const mesh=settlementMesh(mockMapModels(),{layout:{kind:'large'},gateCondition:1},0);
 const packed=townBuffer(mesh);
 assert.equal(packed.indices,mesh.indices);assert.equal(packed.solidCount,mesh.solidCount);
 if(packed===mesh){assert.equal(typeof Float16Array,'undefined');return;}
 assert.ok(packed.vertices.byteLength<mesh.vertices.byteLength);
 for(let i=0,j=0;i<mesh.vertices.length;i+=7,j+=8){
  for(let k=0;k<3;k++)assert.ok(Math.abs(packed.vertices[j+k]-mesh.vertices[i+k])<.17);
  assert.equal(packed.vertices[j+7],mesh.vertices[i+6]);
 }
});

test('shader passes link together and only unused handles are released, even on fallback',async()=>{
 for(const parallel of [true,false]){
  const linked=[],deleted=[];
  const gl={
   getExtension:()=>parallel?{COMPLETION_STATUS_KHR:1}:null,
   VERTEX_SHADER:2,FRAGMENT_SHADER:3,LINK_STATUS:4,ACTIVE_UNIFORMS:5,
   createProgram:()=>({}),createShader:()=>({}),shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},
   linkProgram:p=>linked.push(p),deleteProgram:p=>deleted.push(p),
   getProgramParameter(p,key){assert.equal(linked.length,2);return key===5?0:true;}
  };
  const pairs=[['v1','f'],['v2','f']];
  const used=await linkPrograms(gl,pairs,async pending=>{
   await Promise.resolve();
   return program(gl,'v2','f',pending);
  });
  assert.strictEqual(used.handle,linked[1]);assert.equal(deleted.length,1);assert.strictEqual(deleted[0],linked[0]);
 }
});
