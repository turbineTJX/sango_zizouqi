// Run on each revision with the same seed group, formations, roles and sides.
// Both import editions share the current roster. Count casts of actual learned upgrades.
import assert from 'node:assert/strict';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {emptyRelations,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {unitTactics} from '../unit-tactics.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';

const actors=new Map(SP11_PEOPLE.map(o=>[o.name,o]));
const samples=[
 ['韩信','张良','灌婴','周勃','彭越','樊哙','曹参'],['白起','王翦','蒙恬','王贲'],
 ['孙武','伍员','吴阖闾','吴夫差'],['项籍','范增','英布','项燕'],
 ['卫青','霍去病','李广','赵充国'],['李世民','李靖','李绩','秦琼'],
 ['岳飞','韩世忠','杨再兴','岳云'],['戚继光','俞大猷','李如松','谭纶']
];
// Seven-officer teams start with a reserve so a reinforcement order has a legal target.
const opponents={
 wei:['曹操','郭嘉','张辽','许褚','典韦','夏侯渊','张郃'],
 shu:['刘备','诸葛亮','关羽','张飞','马超','黄忠','赵云'],
 wu:['孙坚','周瑜','孙策','陆逊','吕蒙','陆抗','鲁肃']
};
const fixed=opponents[process.argv[2]||'wei'];assert.ok(fixed,'请选择 wei、shu 或 wu');
console.log('Opponents',fixed);
function fight(names,side,seed,types){
 const rival=fixed.slice(0,names.length),teams=side?[rival,names]:[names,rival];
 const officers=teams.flat().map(name=>{
  const actor=actors.get(name);assert.ok(actor,name);
  return {...actor,relations:emptyRelations()};
 });
 return withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const entries=team=>team.map(name=>{
   const {id,type}=actors.get(name);return {id,type:types[name]??type,troops:3000,level:5,retreatAt:null};
  });
  const roles=team=>({leader:actors.get(team[0]).id,advisor:actors.get(team[1]).id});
  const state=generateBattle({terrain:'land',seed,ownTeam:entries(teams[0]),enemyTeam:entries(teams[1]),
   ownTeamRoles:roles(teams[0]),enemyTeamRoles:roles(teams[1])});
  const b=state.battle;
  assert.equal(lockDeployment(b),null);
  const resource=side?b.enemyCommand:b;
  let orders=0;
  while(!b.result){
   const previous=resource.commandSerial;
   stepBattle(b,{aiSides:[0,1]});
   if(resource.commandSerial!==previous&&resource.lastCommand?.source)orders++;
  }
  validateSave(structuredClone(state));
  const hp=i=>b.sides[i].units.reduce((n,u)=>n+u.hp,0);
  const own=b.sides[side];
  const signatures=own.units.reduce((n,u)=>n+unitTactics(u).filter(t=>t.special).reduce((m,t)=>m+(u.tacticCasts[t.id]||0),0),0);
  const upgrades=own.units.flatMap(u=>unitTactics(u).filter(t=>t.upgrade).map(t=>u.tacticCasts[t.id]||0));
  return {win:Number(b.result.winner===side),draw:Number(b.result.winner===null),margin:hp(side)-hp(1-side),
   upgrades:upgrades.reduce((n,v)=>n+v,0),signatures,orders};
 });
}
const total=rows=>Object.fromEntries(Object.keys(rows[0]).map(k=>[k,rows.reduce((sum,row)=>sum+row[k],0)]));
const all=[],seeds=process.argv.includes('--check')?[30509,32429,34039,35593]:[11211,11231];
// Compare Hanzhong on its own or after arranging transfers from the other
// two Han cities. Within each roster only change troop types.
const hanzhong=['韩信','周亚夫','曹参','灌婴'];
const westernHan=['韩信','张良','曹参','周亚夫','樊哙','灌婴','霍去病'];
const roster=process.argv.includes('--hanzhong')?hanzhong:process.argv.includes('--western-han')?westernHan:null;
const lineups=roster?[
 ['原兵种',roster,{}],['韩信改戟',roster,{韩信:'halberd'}],['韩信灌婴改戟',roster,{韩信:'halberd',灌婴:'halberd'}]
]:samples.map(names=>[names[0],names,{}]);
for(const [label,names,types] of lineups){
 const runs=[];
 for(const seed of seeds)for(const side of [0,1]){
  const result=fight(names,side,seed,types);runs.push(result);all.push(result);
  if(process.argv.includes('--details'))console.log(label,seed,side,JSON.stringify(result));
 }
 console.log(label,JSON.stringify(total(runs)));
}
console.log(all.length,'场',JSON.stringify(total(all)));
