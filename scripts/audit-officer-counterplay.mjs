// Swap the draft BEFORE generating the battle. Only change the player's army.
// Usage: node scripts/audit-officer-counterplay.mjs [--validation | --history | --spears]
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {generateBattle} from '../battle-generator.mjs';
import {HISTORICAL_BATTLES,historicalBattleDraft} from '../historical-battle-library.mjs';
import {swapCustomBattle} from '../custom-battle.mjs';
import {planBattleCouncilsAI,planBattleCouncilAI,deployUnit,lockDeployment,stepBattle,validateSave,settleBattle,
 battleStratagems,commandUnavailableReason,issueCommand,STRATAGEMS,COMMAND_RESOURCE} from '../engine.mjs';
import {chooseStratagemPoint} from '../stratagem-area.mjs';
import {appointBattleRoles} from '../battle-appointments.mjs';
import {chooseBattleFormation} from '../battle-formations.mjs';
import {newBattleSetup,changeScenarioSetup,applyBattleSetup} from '../scenario-setup.mjs';
import {hidden} from '../battle-status-rules.mjs';
import {momentField,caoXingOrders} from './officer-moments-lab.mjs';
import {xiapiCompany} from './xiapi-player-lab.mjs';

const wei=[3000,5000,4000,8000,6000,4000],shu=[8000,7000,4000,4000,3000,4000];
// Array order follows the opposing rosters in officer-moments-lab.
// Each pair is a zero-based column and row, always on the player's half.
export const counters={
 melee:{cells:'41 42 43 40 31 32',roles:[0,5],form:'circle',troops:shu,order:'disrupt'},
 support:{cells:'40 41 45 46 30 31',types:'tigerCavalry baier spear baier longbow crossbow',roles:[0,5],form:'circle',troops:shu,order:'disrupt'},
 fire:{cells:'43 44 33 40 41 31',types:'baier baier crossbow tigerCavalry tigerCavalry crossbow',roles:[1,5],form:'wedge',troops:wei,order:'heal'},
 control:{cells:'42 43 41 40 44 32',types:'baier baier greatHalberd tigerCavalry baier crossbow',roles:[0,4],form:'circle',troops:wei,order:'fortify'},
 charge:{cells:'44 46 35 45 47 43',types:'greatHalberd baier crossbow baier greatHalberd baier',roles:[3,0],form:'circle',troops:[2000,4000,2000,2000,6000,2000],order:'zhou-redcliffs'},
};
const spearLine={cells:'43 41 45 42 32 31',types:'baier baier baier baier longbow crossbow',roles:[0,5],form:'circle',troops:shu,order:'disrupt'};
const history=new Set(HISTORICAL_BATTLES.map(h=>h.id));
const plans={
 xiapi:[null,{types:'baier baier longbow greatHalberd crossbow crossbow spear baier tigerCavalry crossbow',form:'wedge',order:'heal'}],
 guandu:[{types:'baier crossbow crossbow baier tigerCavalry baier',form:'circle',order:'fortify'},{types:'baier baier greatHalberd tigerCavalry crossbow',form:'wedge',order:'disrupt'}],
 chibi:[{roles:[0,2],order:'zhou-redcliffs'},{order:'heal'}],
 hefei:[{types:'tigerCavalry greatHalberd baier',form:'circle',order:'fortify'},{types:'baier crossbow greatHalberd tigerCavalry longbow baier',form:'wedge',order:'disrupt'}],
 yiling:[{types:'crossbow crossbow baier greatHalberd baier crossbow',order:'zhou-redcliffs'},{types:'baier baier greatHalberd longbow tigerCavalry crossbow',order:'disrupt'}],
 wuzhang:[{types:'crossbow baier tigerCavalry baier longbow tigerCavalry',order:'disrupt'},{types:'crossbow baier greatHalberd tigerCavalry greatHalberd baier tigerCavalry crossbow baier baier',form:'wings',order:'holdFirm'}],
};
const seeds={dev:[8913,11721],validation:[617113,937181,567301,38011],additional:[27689,75199,170071,387767]};
const directOrders={melee:'disrupt',support:'disrupt',fire:'fireSignal',control:'disrupt',charge:'swift'};
const initial=(key,swapped,field)=>history.has(key)?plans[key][Number(swapped)]:
 swapped?counters[key]:{cells:field.positions[0].join(' ')};
export function sideGame({key,swapped=true,heavy=false,seed,mode='play'}){
 const historical=history.has(key);
 const field=historical?null:momentField(key,{seed,concentrate:false,leadTroops:heavy?8000:undefined});
 const original=historical?historicalBattleDraft(key):field.draft;
 if(seed!==undefined)original.seed=seed;
 const draft=swapped?swapCustomBattle(original):original;
 const plan=mode==='spears'?spearLine:initial(key,swapped,field);
 if(['play','hold','spears'].includes(mode)&&swapped&&heavy&&plan?.troops){
  assert.equal(plan.troops.reduce((a,c)=>a+c,0),draft.ownTeam.reduce((a,c)=>a+c.troops,0));
  draft.ownTeam.forEach((u,i)=>u.troops=plan.troops[i]);
 }
 if(mode==='play'&&key==='xiapi'&&!swapped)return xiapiCompany(seed,{sixth:'cao'});
 let state=generateBattle(draft);
 const b=state.battle;
 if(mode==='auto'){planBattleCouncilsAI(b,[0,1]);return state;}
 // Same CPU preview for all matched player runs. Its order of battle is
 // generated once by the game, with no player formation supplied to it.
 if(mode==='placement'||mode==='default')planBattleCouncilAI(b,0);
 if(mode==='default')return state;
 const enemy=structuredClone(b.sides[1]);
 if(plan.types&&mode!=='placement'){
  const setup=newBattleSetup(state,'a1');
  for(const [i,t] of plan.types.split(' ').entries())changeScenarioSetup(setup,'type',draft.ownTeam[i].id,t);
  state=applyBattleSetup(state,setup);
 }
 const battle=state.battle;
 if(historical)planBattleCouncilAI(battle,0);
 const ids=draft.ownTeam.map(u=>u.id);
 if(plan.roles&&mode!=='placement'){
  const [leader,advisor]=plan.roles.map(i=>ids[i]);
  assert.equal(appointBattleRoles(battle,'a1',{leader,advisor}),null);
 }
 if(plan.form)assert.equal(chooseBattleFormation(battle,'a1',plan.form),null);
 if(plan.cells)for(const [i,cell] of plan.cells.split(' ').entries()){
  const [x,y]=Array.from(cell,Number);
  assert.equal(deployUnit(battle,ids[i],x,y),null);
 }
 assert.deepEqual(battle.sides[1],enemy);
 return state;
}

export function playerOrder(b,{key,swapped=true}){
 if(b.result||b.commandProgress<COMMAND_RESOURCE.capacity)return;
 if(key==='xiapi'&&!swapped){
  // A different seed can rout the provider or move the target out of range.
  // Keep the attempt on its scheduled turn. Only successful orders count.
  const order=caoXingOrders.find(([tick])=>tick===b.tick);
  if(!order)return false;
  const [,command,x,y]=order;
  return !issueCommand(b,command,{x,y,rotation:0});
 }
 const order=history.has(key)?plans[key][Number(swapped)]?.order:swapped?counters[key].order:
  directOrders[key];
 const choices=battleStratagems(b);
 // The player can wait for a wind-up or save wounded allies already on fire.
 // All choices are made with public information after the last step.
 const visible=b.sides[1].units.filter(u=>u.status==='active'&&u.hp>0&&!hidden(b,u));
 const cast=visible.find(u=>u.tacticAim);
 const burning=b.sides[0].units.some(u=>u.hp>0&&u.status==='active'&&u.statuses.burn?.until>b.tick);
 for(const k of new Set([order,...choices])){
  if(!choices.includes(k)||commandUnavailableReason(b,k))continue;
  if(k==='heal'&&key==='fire'&&swapped&&!burning&&visible.some(u=>u.tacticAim?.skillId==='wildfire'))return;
  const point=k==='disrupt'&&cast?{x:cast.x,y:cast.y,rotation:0}:chooseStratagemPoint(b,STRATAGEMS[k],0);
  if(!issueCommand(b,k,point))return true;
 }
}

// generateBattle supplies a preview for the player. The two-AI council
// proposes both armies independently, and may choose different starters.
// Reuse that exact opposing proposal before locking the player's setup.
export function matchAIOpponent(player,auto){
 const {sides:[ours,enemy],...board}=player;
 const {sides:[base,opponent],...reference}=auto;
 assert.deepEqual(board,reference);
 assert.equal(player.deploymentLocked,false);
 const roster=a=>a.units.map(u=>[u.id,u.armyId,u.level,u.arrivalTick]).sort(([a],[b])=>a.localeCompare(b));
 const troops=a=>a.units.reduce((n,u)=>n+u.initial,0);
 for(const [a,b] of [[ours,base],[enemy,opponent]]){
  assert.deepEqual(roster(a),roster(b));
  assert.equal(troops(a),troops(b));
 }
 player.sides[1]=structuredClone(opponent);
}

export function runDuel(p,watch){
 const s=sideGame(p),b=s.battle;
 if(p.mode!=='auto')matchAIOpponent(b,sideGame({...p,mode:'auto'}).battle);
 const ai=p.mode==='auto'||p.mode==='default'||p.mode==='placement'||p.mode==='formation';
 const army=b.sides.map(a=>a.units.map(u=>[u.id,u.type,u.initial,u.x,u.y]));
 const orders=[],peak=[null,null],who=new Map(b.sides.flatMap(a=>a.units).map(u=>[u.id,u]));
 assert.equal(lockDeployment(b),null);
 while(!b.result){
  const before=b.commandSerial;
  stepBattle(b,{aiSides:ai?[0,1]:[1],pauseForReinforcements:false});
  watch?.(s);
  if(!ai&&!b.result&&p.mode!=='hold')playerOrder(b,p);
  if(before!==b.commandSerial)orders.push([b.tick,b.lastCommand.key,b.lastCommand.target]);
  // Sum only real direct enemy losses caused by a single officer in a
  // single step. Do not count DOT, shield absorption or allied casualties.
  const damage=new Map();
  for(const e of b.effects){
   const a=who.get(e.from),t=who.get(e.to);
   if(!a||!t||a.side===t.side||e.phase!=='impact'||!(e.damage>0)||e.damageKind==='dot'||e.ongoing)continue;
   damage.set(a,(damage.get(a)||0)+e.damage);
  }
  for(const [a,n] of damage)if(n>(peak[a.side]?.amount||0))peak[a.side]={name:a.name,amount:n,tick:b.tick};
 }
 validateSave(structuredClone(s));
 settleBattle(s);
 const stats=s.report.stats.map(r=>({loss:r.initial-r.remaining,wounded:r.wounded,killed:r.killed}));
 return {...p,win:b.result.winner===0,winner:b.result.winner,tick:b.tick,army,orders,peak,stats};
}
export function cases({validation=false,historical=false,additional=false}={}){
 const batch=historical?[undefined]:additional?seeds.additional:validation?seeds.validation:seeds.dev;
 const result=[];
 for(const key of historical?history:Object.keys(counters))for(const seed of batch)
  for(const heavy of historical?[false]:[false,true])for(const swapped of [false,true]){
   if(additional){
    if(swapped&&['melee','support'].includes(key))for(const mode of ['default','play','spears'])
     result.push({key,seed,heavy,swapped,mode});
    continue;
   }
   const modes=['auto','play'];
   if(swapped&&!historical)modes.push('default','placement','formation','hold');
   if(swapped&&heavy&&!historical)modes.push('even');
   for(const mode of modes)result.push({key,seed,heavy,swapped,mode});
  }
 return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 for(const p of cases({validation:process.argv.includes('--validation'),historical:process.argv.includes('--history'),additional:process.argv.includes('--spears')})){
  console.log(JSON.stringify(runDuel(p)));
 }
}
