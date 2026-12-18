// Rows run top to bottom in the commander's frame, columns from home to enemy.
// attack/defense are percentage points, intent is granted once upon actual entry.
export const BATTLE_FORMATIONS={
 line:{name:'散阵',description:'自由接敌，无额外属性。',rows:[
  'RRMMF','RRMMF','RRMMF','RRMMF','RRMMF','RRMMF','RRMMF','RRMMF'
 ],cells:{F:{role:'前锋'},M:{role:'中军'},R:{role:'殿后'}}},
 wedge:{name:'锋矢阵',description:'中路前锋强攻，两翼接应。',rows:[
  'RRRMM','RRRMM','RRMMF','RMMFF','RMMFF','RRMMF','RRRMM','RRRMM'
 ],cells:{F:{role:'前锋',attack:7,defense:-4},M:{role:'中军',intent:3},R:{role:'殿后',defense:4}}},
 wings:{name:'雁行阵',description:'两翼突击，中军增攻减防。',rows:[
  'RMMFF','RMMFF','RRMMF','RRRMM','RRRMM','RRMMF','RMMFF','RMMFF'
 ],cells:{F:{role:'前锋',attack:5},M:{role:'中军',attack:4,defense:-2},R:{role:'殿后',intent:3}}},
 circle:{name:'方圆阵',description:'前锋减攻固守，殿后护军。',rows:[
  'RRRMF','RRMMF','RMMFF','RMMFF','RMMFF','RMMFF','RRMMF','RRRMF'
 ],cells:{F:{role:'前锋',defense:8,attack:-4},M:{role:'中军',defense:4},R:{role:'殿后',defense:5,intent:2}}}
};

