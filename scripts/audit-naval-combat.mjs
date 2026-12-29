// Compare the same embarked rosters on land, in port and on water. No target
// win rate. Both sides use real councils, tactics, commands and loss accounting.
import assert from 'node:assert/strict';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {BATTLE_MAPS,WATERWAY_MAP_IDS} from '../data/design/battle-maps.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {swapCustomBattle} from '../custom-battle-rules.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave} from '../engine.mjs';

const cases=[
 ['周瑜 吕蒙','曹操 曹仁'],
 ['蒋钦 韩当 徐盛','于禁 乐进 李典'],
 ['蒋钦 韩当 徐盛','蔡瑁 张允 文聘'],
 ['周瑜 吕蒙','曹操 曹仁 蔡瑁 张允'],
];
const maps=['plain-open','river-twin-bridges','river-harbor',...WATERWAY_MAP_IDS];
const seeds=process.argv.slice(2).map(Number);
if(!seeds.length)seeds.push(208,708);
function team(names,weighted){
 return names.split(' ').map((name,i)=>{
  const matches=OFFICER_CATALOG.filter(o=>o.name===name);
  assert.equal(matches.length,1,name);
  const {id,type}=matches[0];
  return {id,type,level:6,equipment:{siege:null,ship:'ship'},troops:weighted?(i%2?2400:3600):3000};
 });
}
function play([wu,cao],mapId,weighted,seed,side){
 const d={seed,terrain:BATTLE_MAPS[mapId].terrain,mapId,ownTeam:team(wu,weighted),enemyTeam:team(cao,weighted)};
 const s=generateBattle(side?swapCustomBattle(d):d),b=s.battle;
 planBattleCouncilsAI(b,[0,1]);
 assert.equal(lockDeployment(b),null);
 const units=b.sides.flatMap(s=>s.units);
 let active=0,aboard=0;
 while(!b.result){
  for(const u of units)if(u.status==='active'){active++;if(u.formType)aboard++;}
  stepBattle(b,{aiSides:[0,1],pauseForReinforcements:false});
 }
 if(WATERWAY_MAP_IDS.includes(mapId))assert.equal(active,aboard);
 validateSave(s);
 const losses=side=>b.sides[side].units.reduce((n,u)=>n+u.initial-u.hp,0);
 return {win:b.result.winner===side,draw:b.result.winner===null,aboard:aboard/active,wu:losses(side),cao:losses(1-side)};
}
let games=0;
for(const pair of cases){
 console.log(pair.join(' 对 '));
 const rows=[];
 for(const map of maps)for(const weighted of [false,true]){
  const samples=seeds.flatMap(seed=>[0,1].map(side=>play(pair,map,weighted,seed,side)));
  games+=samples.length;
  const mean=k=>samples.reduce((n,r)=>n+r[k],0)/samples.length;
  rows.push({地图:BATTLE_MAPS[map].name,分兵:weighted?'偏重':'均分',场次:samples.length,
   吴胜:samples.filter(r=>r.win).length,平局:samples.filter(r=>r.draw).length,
   乘船回合占比:Math.round(100*mean('aboard'))+'%',吴军平均战损:Math.round(mean('wu')),曹军平均战损:Math.round(mean('cao'))});
 }
 console.table(rows);
}
console.log(`共 ${games/2} 组换边对照，${games} 场。`);
