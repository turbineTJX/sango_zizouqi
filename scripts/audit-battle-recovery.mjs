// node scripts/audit-battle-recovery.mjs [--source=.] [--scenario=warlords-194] [--days=120] [--seed=417] [--out=...]
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';

const args=Object.fromEntries(process.argv.slice(2).map(a=>a.slice(2).split('=')));
const load=name=>import(pathToFileURL(resolve(args.source||'.',name+'.mjs')));
const {newCampaign,advanceCampaignDay,serializeCampaign,validateCampaign}=await load('strategic-campaign');
const {RULES_VERSION}=await load('combat-rules');
const {cityPersonnel}=await load('city-personnel');
const {cityRecurringIncome,cityMaintenance,supportedSoldiers}=await load('economy');
const {cityWoundedRecovery}=await load('city-wounded');
const {trainingCost}=await load('troop-training');
const {NATIONAL_FACTIONS}=await load('national-scenarios');
const {foodConsumption}=await load('army-supply');
const scenario=args.scenario||'warlords-194',days=Number(args.days||120),seed=Number(args.seed||417);
const s=newCampaign(seed,scenario,undefined,{allAI:true});
const sum=(list,fn)=>list.reduce((n,u)=>n+fn(u),0);
const start=Object.groupBy(s.cities.filter(c=>c.owner!=='neutral'),c=>c.owner);
const output={scenario,days,seed,rules:RULES_VERSION,opening:[],turns:[],battles:[]};
const seen=new Set();
for(const [f,list] of Object.entries(start)){
 for(const c of list){
  const {troops,wounded}=supportedSoldiers(s,c),income=cityRecurringIncome(s,c);
  output.opening.push({f,name:NATIONAL_FACTIONS[f].name,id:c.id,city:c.name,people:cityPersonnel(s,c.id).length,
   troops,wounded,gold:c.gold,grain:c.grain,reserve:c.manpower,income,netGold:income.gold-cityMaintenance(s,c).gold,
   rations:10*foodConsumption(troops,wounded),beds:cityWoundedRecovery(c,s),units:c.units.map(u=>[u.id,u.type,u.troops,trainingCost(u,u.troops,c)])});
 }
}
function sample(day){
 for(const f of Object.keys(start)){
  const list=s.cities.filter(c=>c.owner===f);
  const men=list.map(c=>supportedSoldiers(s,c));
  const armies=s.armies.filter(a=>!a.disbanded&&a.faction===f);
  output.turns.push({day,f,cityCount:list.length,originalLost:start[f].filter(c=>c.owner!==f).map(c=>c.name),
   troops:sum(men,x=>x.troops),wounded:sum(men,x=>x.wounded),reserve:sum(list,c=>c.manpower),gold:sum(list,c=>c.gold),
   grain:sum(list,c=>c.grain),carried:sum(armies,a=>a.supply),arrears:sum(list,c=>c.payroll.arrears),
   cities:list.map((c,i)=>[c.id,men[i].troops,men[i].wounded,c.manpower,c.gold,c.grain])});
 }
}
if(Object.hasOwn(args,'local')){
 assert.equal(scenario,'warlords-194','The paired opening garrisons are specific to 194.');
 // Isolate the ability of the opening town to absorb a field loss. The main
 // campaign is untouched. No extra recruits, allies, territory or free training.
 const {generateBattle}=await load('battle-generator');
 const {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave,battleWounded}=await load('engine');
 const {settleCapturedWounded}=await load('battle-aftermath');
 const {admitCityWounded,recoverCityWounded}=await load('city-wounded');
 const {recruitLocalUnits,settleCityEconomy}=await load('strategic-campaign');
 const {canRefill}=await load('domestic');
 const {ECONOMY_RULES}=await load('data/design/economy-rules');
 const rows=[];
 for(const pair of [['吴','金城'],['北海','临淄'],['许昌','江夏'],['邺','宛'],['汉中','南皮'],['小沛','濮阳']])for(const swap of [false,true]){
  const cities=pair.map(name=>s.cities.find(c=>c.name===name));
  assert.ok(cities.every(c=>c?.units.length>0),'Missing opening garrison for '+pair.join('/'));
  if(swap)cities.reverse();
  const teams=cities.map(c=>c.units.map(({id,type,level,troops,equipment})=>({id,type,level,troops,equipment,retreatAt:null})));
  const battleState=generateBattle({seed,terrain:'land',mapId:'plain-open',battleKind:'field',limit:720,ownTeam:teams[0],enemyTeam:teams[1]});
  const b=battleState.battle;
  planBattleCouncilsAI(b,[0,1]);assert.equal(lockDeployment(b),null);
  while(!b.result)stepBattle(b,{aiSides:[0,1]});
  validateSave(battleState);
  for(const a of battleState.armies)for(const u of a.units){
   const live=b.sides.flatMap(x=>x.units).find(t=>t.id===u.id);
   u.troops=live.hp;u.wounded=battleWounded(live);
  }
  settleCapturedWounded(battleState,{battle:b,kind:'field'});
  for(const [i,city] of cities.entries()){
   const world=structuredClone(s),town=world.cities.find(c=>c.id===city.id),source=battleState.armies[i];
   const initial=new Map(town.units.map(u=>[u.id,u.troops]));
   const gap=()=>sum(town.units,u=>initial.get(u.id)-u.troops);
   for(const u of town.units){
    const live=source.units.find(v=>v.id===u.id);u.troops=live.troops;u.wounded=live.wounded;
   }
   const wounds=admitCityWounded(town,town.units);
   const demand=gap(),cost=sum(town.units,u=>trainingCost(u,initial.get(u.id)-u.troops,town));
   const income=cityRecurringIncome(world,town),netGold=income.gold-cityMaintenance(world,town).gold;
   const r={city:town.name,enemy:cities[1-i].name,side:i,won:b.result.winner===i,input:teams[i],troops:sum(teams[i],u=>u.troops),
    demand,wounds,newMen:Math.max(0,demand-wounds),cost,netGold,manpower:income.manpower,
    goldTurns:netGold>0?Math.ceil(cost/netGold):null,menTurns:Math.ceil(Math.max(0,demand-wounds)/income.manpower),
    recovered:0,paid:0,unlocked:town.units.every(u=>canRefill(town,u)),filled:null,restocked:null,grainShort:false};
   for(let t=0;t<=12;t++){
    if(t>0){
     for(let day=1;day<=10;day++){
      world.campaign.day=(t-1)*10+day;
      const need=foodConsumption(sum(town.units,u=>u.troops),town.wounded);
      if(need>town.grain){r.grainShort=true;break;}
      town.grain-=need;
      r.recovered+=recoverCityWounded(town,cityWoundedRecovery(town,world));
     }
     if(r.grainShort)break;
     settleCityEconomy(world,town);
    }
    world.campaign.day=t*10+1;
    for(const u of town.units){
     if(u.troops===initial.get(u.id)||!canRefill(town,u))continue;
     const cash=town.gold,reserve=town.manpower,active=u.troops;
     recruitLocalUnits(world,town,[u.id],{faction:town.owner,goldReserve:ECONOMY_RULES.budget.goldReserve,cap:initial.get(u.id)});
     assert.equal(reserve-town.manpower,u.troops-active);
     assert.equal(cash-town.gold,trainingCost(u,u.troops-active,town));
     r.paid+=cash-town.gold;
    }
    if(t===0)r.immediate=gap();
    if(!gap())r.filled??=t;
    if(!gap()&&town.manpower>=city.manpower&&town.wounded===0)r.restocked??=t;
    if(r.restocked!==null)break;
   }
   rows.push({...r,remaining:gap()});
  }
 }
 if(args.out){mkdirSync(dirname(args.out),{recursive:true});writeFileSync(args.out,JSON.stringify({rules:RULES_VERSION,seed,scenario,rows}));}
 console.table(rows.filter(r=>r.side===0).map(({input,...r})=>r));
 process.exit(0);
}
sample(0);
const shortages=output.shortages=Object.fromEntries(Object.keys(start).map(f=>[f,{cities:0,armies:0,siege:0,arrears:0}]));
for(let i=1;i<=days&&!s.finished;i++){
 const {dayEnded}=advanceCampaignDay(s);
 assert.ok(dayEnded||s.finished);
 const sieges=new Set();
 for(const r of s.campaign.battles){
  if(!r.settled&&r.kind==='siege')sieges.add(r.cityId);
  if(!r.settled||seen.has(r.id))continue;
  seen.add(r.id);
  const {stats,winner,reason}=r.report;
  const bySide=r.battle.sides.map((side,j)=>{
   const t=stats[j];
   assert.equal(t.initial,t.remaining+t.wounded+t.killed+t.escaped);
   return {...t,armyIds:[...new Set(side.units.map(u=>u.armyId))],
    refillGold:sum(side.units,u=>trainingCost(u,u.initial-u.hp)),netLoss:t.initial-t.remaining-t.retainedWounded};
  });
  output.battles.push({day:r.endedDay,id:r.id,name:r.name,kind:r.kind,winner,reason,attackSide:r.attackSide,bySide});
 }
 for(const c of s.cities)if(shortages[c.owner]){
  const t=shortages[c.owner];t.cities+=Number(c.hunger>0);t.arrears+=Number(c.payroll.arrears>0);t.siege+=Number(sieges.has(c.id));
 }
 for(const a of s.armies)if(!a.disbanded&&shortages[a.faction]&&a.hunger>0)shortages[a.faction].armies++;
 if(i%10===0||i===days||s.finished){
  sample(i);
  console.log({day:i,battles:seen.size});
  if(args.out){mkdirSync(dirname(args.out),{recursive:true});writeFileSync(args.out,JSON.stringify(output));}
 }
}
const save=serializeCampaign(s);
assert.ok(serializeCampaign(validateCampaign(JSON.parse(save)))===save);
output.validated=true;
if(args.out)writeFileSync(args.out,JSON.stringify(output));
console.table(output.turns.slice(-Object.keys(start).length).map(({cities,...r})=>({...r,...shortages[r.f]})));
