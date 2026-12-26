// Compare legal changes to the player's setup or orders. Keep the opponent,
// events and reinforcement budgets of the swapped template intact.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {historicalBattleDraft} from '../historical-battle-library.mjs';
import {swapCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {newScenarioSetup,newBattleSetup,applyBattleSetup,changeScenarioSetup,scenarioSetupDraft} from '../scenario-setup.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {chooseBattleFormation} from '../battle-formations.mjs';
import {chooseStratagemPoint} from '../stratagem-area.mjs';
import {battleStratagems,issueCommand,commandUnavailableReason,COMMAND_RESOURCE,STRATAGEMS,
 deployUnit,reserveDeploymentUnit,lockDeployment,stepBattle,validateSave,settleBattle} from '../engine.mjs';

const plans={
 guandu:{
  types:'baier tigerCavalry tigerCavalry whiteHorse crossbow crossbow crossbow crossbow crossbow baier',
  roles:[1,0],form:'wedge',queue:[0,1,2,4,5,6,7,8,9,3],cells:'43 40 41 42 33 32',
  orders:['reinforce','fortify'],focus:'沮授'
 },
 chibi:{
  troops:[9000,3000,9000,3000,3000,7000,3000,1000,1000,1000],
  types:Array(10).fill('longbow').join(' '),form:'circle',cells:'02 03 04 05 12 13 14',
  orders:['fortify','heal'],focus:'张辽'
 },
 hefei:{
  troops:[1000,1000,10800,1000,1000,1000,1000,1000,1000,1000],
  types:'crossbow crossbow tigerCavalry greatHalberd longbow greatHalberd baier baier crossbow baier',
  ship:'fightingShip',form:'wedge',cells:'33 34 43 44 35 45',
  orders:['fortify','disrupt','swift'],focus:'甘宁'
 },
};
export function prepareDecision({key,seed,variant}){
 const draft=swapCustomBattle(historicalBattleDraft(key));
 if(seed!==undefined)draft.seed=seed;
 const team=draft.ownTeam,plan=plans[key],setup=newScenarioSetup(draft,'ownTeam');
 const total=units=>units.reduce((n,u)=>n+u.troops,0);
 const types=plan.types.split(' ');
 for(const [i,u] of team.entries()){
  if(key==='hefei')changeScenarioSetup(setup,'type',u.id,types[i]);
  if(plan.troops&&variant!=='original')changeScenarioSetup(setup,'troops',u.id,plan.troops[i]);
  if(plan.ship&&variant!=='land')changeScenarioSetup(setup,'ship',u.id,plan.ship);
 }
 // Do not re-save an unchanged template. The editor would fill missing formation defaults.
 const edited=plan.troops?scenarioSetupDraft(setup):draft;
 assert.equal(total(team),total(edited.ownTeam));
 assert.deepEqual(edited.reinforcements,draft.reinforcements);
 let s=generateBattle(edited);
 if(key!=='hefei'){
  const council=newBattleSetup(s,'a1');
  for(const [i,u] of team.entries())changeScenarioSetup(council,'type',u.id,types[i]);
  s=applyBattleSetup(s,council);
 }
 const b=s.battle;
 const id=i=>team[i].id;
 if(plan.roles)assert.equal(appointBattleRoles(b,'a1',{leader:id(plan.roles[0]),advisor:id(plan.roles[1])}),null);
 assert.equal(chooseBattleFormation(b,'a1',plan.form),null);
 if(plan.queue)for(const i of plan.queue)assert.equal(reserveDeploymentUnit(b,id(i)),null);
 const cells=variant==='compact'?'40 41 42 30 31 32':plan.cells;
 for(const [i,c] of cells.split(' ').entries()){
  assert.equal(deployUnit(b,id(plan.queue?.[i]??i),+c[0],+c[1]),null);
 }
 assert.deepEqual(b.sides[1],generateBattle(draft).battle.sides[1]);
 return s;
}
export function orderDecision(b,{key,variant}){
 if(b.result||variant==='hold'||b.commandProgress<COMMAND_RESOURCE.capacity)return;
 const {orders,focus}=plans[key];
 const keys=variant==='reverse'&&b.commandSerial===0?[orders[1],...orders]:orders;
 for(const k of keys){
  if(!battleStratagems(b).includes(k)||commandUnavailableReason(b,k))continue;
  const t=k==='fortify'&&variant==='focus'&&b.sides[0].units.find(u=>u.name===focus&&u.status==='active'&&u.hp>0);
  const point=t?{x:t.x,y:t.y,rotation:0}:chooseStratagemPoint(b,STRATAGEMS[k],0);
  if(!issueCommand(b,k,point))return [b.tick,k,point?.x,point?.y];
 }
}
export function runDecision(p,observe=()=>{}){
 const s=prepareDecision(p),b=s.battle,orders=[];
 observe(s,'setup');
 assert.equal(lockDeployment(b),null);
 observe(s,'start');
 while(!b.result){
  stepBattle(b,{pauseForReinforcements:false});
  observe(s,'step');
  const order=orderDecision(b,p);
  if(order){orders.push(order);observe(s,'order');}
 }
 validateSave(structuredClone(s));
 const top=b.sides[0].units.map(u=>[u.name,u.contribution.damage]).sort((a,c)=>c[1]-a[1])[0];
 settleBattle(s);observe(s,'report');
 const stats=s.report.stats.map(r=>({loss:r.initial-r.remaining,wounded:r.wounded,remaining:r.remaining}));
 return {...p,win:b.result.winner===0,tick:b.tick,top,orders,stats};
}
export function decisionCases(seeds=[undefined]){
 return seeds.flatMap(seed=>Object.keys(plans).flatMap(key=>
  ['focus','area','hold','reverse',...(key==='guandu'?['compact']:['original']),...(key==='hefei'?['land']:[])]
   .map(variant=>({key,variant,seed}))));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const seeds=process.argv.includes('--validation')?[617113,937181,567301,38011]:[undefined];
 for(const p of decisionCases(seeds))console.log(JSON.stringify(runDecision(p)));
}
