// Deliberately tiny, nonproduction geometry for offline and broken-pack tests.
export function mockMapModels(){
 const materials=Object.fromEntries(['stone','cap','beam','trim','gold','tile','char','pine'].map(name=>[name,['aba181',1]]));
 materials.tile=['36515c',2];
 const parts=Object.fromEntries(['large','small','gate','port','prefecture','works','annex','rubble','hall','commerce','farm','granary','workshop','barracks','clinic','drill','walls','arrowTower','musicStage','aidCamp'].map(name=>[name,[['box','stone',0,-10,0,30,18,20],['roof','tile',0,-10,20,36,22,12],['+','trimTest',0,0,0,1]]]));
 parts.trimTest=[['pin','trim',0,0,0,2,2,24]];
 return {version:1,materials,parts};
}
