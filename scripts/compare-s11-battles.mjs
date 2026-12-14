// Fixed paired SP11 encounters. Only the snapshot edition changes. Each
// matchup is played on both sides with the same seeds and unmodified rules.
import assert from 'node:assert/strict';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {emptyRelations,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';

const actors=new Map(SP11_PEOPLE.map(o=>[o.name,o]));
const samples=[
 ['韩信','张良','灌婴','周勃'],['白起','王翦','蒙恬','王贲'],
 ['孙武','伍员','吴阖闾','吴夫差'],['项籍','范增','英布','项燕'],
 ['卫青','霍去病','李广','赵充国'],['李世民','李靖','李绩','秦琼'],
 ['岳飞','韩世忠','杨再兴','岳云'],['戚继光','俞大猷','李如松','谭纶']
];
// Both opponent groups already have their original Three Kingdoms kits.
const opponents={wei:['曹操','郭嘉','张辽','许褚'],shu:['刘备','诸葛亮','关羽','张飞']};
const fixed=opponents[process.argv[2]||'wei'];assert.ok(fixed,'请选择 wei 或 shu');
console.log('Opponents',fixed);
function fight(names,side,seed,edition){
 const teams=side?[fixed,names]:[names,fixed];
 const officers=teams.flat().map(name=>{
  const actor=actors.get(name);assert.ok(actor,name);
  return {...actor,relations:emptyRelations(),s11Edition:edition};
 });
 return withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const entries=team=>team.map(name=>{
   const {id,type}=actors.get(name);return {id,type,troops:3000,level:5,retreatAt:null};
  });
  const roles=team=>({leader:actors.get(team[0]).id,advisor:actors.get(team[1]).id});
  const state=generateBattle({terrain:'land',seed,ownTeam:entries(teams[0]),enemyTeam:entries(teams[1]),
   ownTeamRoles:roles(teams[0]),enemyTeamRoles:roles(teams[1])});
  const b=state.battle;
  assert.equal(lockDeployment(b),null);
  while(!b.result)stepBattle(b,{aiSides:[0,1]});
  validateSave(structuredClone(state));
  const hp=i=>b.sides[i].units.reduce((n,u)=>n+u.hp,0);
  const casts=b.sides[side].units.flatMap(u=>Object.entries(u.tacticCasts)).reduce((n,[id,count])=>n+(id.startsWith('sp11-art-')?count:0),0);
  return {win:Number(b.result.winner===side),draw:Number(b.result.winner===null),margin:hp(side)-hp(1-side),casts};
 });
}
const total=rows=>rows.reduce((s,x)=>({win:s.win+x.win,draw:s.draw+x.draw,margin:s.margin+x.margin,casts:s.casts+x.casts}),{win:0,draw:0,margin:0,casts:0});
const all=[[],[]];
for(const names of samples){
 const runs=[[],[]];
 for(const seed of [11211,11231])for(const side of [0,1])for(const e of [1,2]){
  const result=fight(names,side,seed,e);runs[e-1].push(result);all[e-1].push(result);
 }
 console.log(names[0],JSON.stringify(runs.map(total)));
}
console.log('Each edition',all[0].length,JSON.stringify(all.map(total)));
