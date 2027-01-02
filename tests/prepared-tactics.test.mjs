import test from 'node:test';
import assert from 'node:assert/strict';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {personalTactic,setStatus} from '../tactics.mjs';
import {isTargetable} from '../engagement.mjs';
import {fieldUnits} from '../field-rules.mjs';
import {statusOn} from '../battle-status-rules.mjs';
import {COMMAND_RESOURCE,battleReadyTactic,stepBattle,lockDeployment,validateSave} from '../engine.mjs';
import {battleTacticDetailMarkup,commandRallyPreview,battleUnitSummary} from '../battle-info.mjs';
import {rallyCandidate,rallyUpgrades} from '../field-tactics.mjs';
import {plans,prepareLineup} from '../scripts/player-lineups.mjs';
import {playOrder} from '../scripts/audit-player-lineups.mjs';
import {benchmarkArmy,tempoObserver} from '../scripts/audit-battle-tempo.mjs';
import {resolveBranch} from '../branch-effects.mjs';
import {pursuitOpening} from '../tactic-aim.mjs';

for(const side of [0,1]){
 test('掩杀须先造破绽，再突进或夹击，列阵可截断重击 '+side,()=>{
  const {b,u,ally,target,rear}=currentBattle('pursuitCut','cavalry',{holder:'person-99',side,enemyTypes:['halberd','spear']});
  const skill=personalTactic(u,'pursuitCut');
  assert.ok(skill.upgrade);
  const strike=(flags={},link=false)=>{
   let scale;
   resolveBranch(b,u,{...skill,...flags},target,null,{eligible:()=>true,link,signal(){},hit:(t,k)=>scale=k});
   return scale;
  };
  assert.equal(strike(),1.8);
  assert.equal(strike({},true),2.75);
  setStatus(b,target,'seal',4);
  Object.assign(ally,{x:5,y:2});
  assert.equal(strike(),2.75);
  setStatus(b,target,'armorBreak',4,{potency:1});
  assert.equal(pursuitOpening(b,u,target),true);
  assert.equal(strike(),4.25);
  assert.equal(strike({reprise:true}),2.75);
  assert.equal(strike({reflected:true}),2.75);
  ally.disengage=true;
  assert.equal(strike(),2.75);
  setStatus(b,u,'rapidAdvance',4);
  assert.equal(strike(),4.25);
  Object.assign(rear,{x:3,y:3});
  setStatus(b,rear,'phalanx',4,{potency:1});
  assert.equal(strike(),2.75);
  setStatus(b,rear,'stun',4);
  assert.equal(strike(),4.25);
 });
 test('护阵单面接战才掩护正后方弓弩，优先救援贴敌者 '+side,()=>{
  const {b,u,ally,target,rear}=currentBattle('phalanx','spear',{holder:'person-396',side,allyType:'crossbow'});
  const skill=personalTactic(u,'phalanx'),dir=side?-1:1;
  assert.ok(skill.upgrade);
  target.x=u.x+dir;
  ally.x=u.x-dir;
  const guard=()=>{
   const shields=[];
   resolveBranch(b,u,skill,u,null,{eligible:()=>true,signal(){},status(){},shield:(t,n)=>shields.push([t.id,n])});
   return shields;
  };
  assert.deepEqual(guard(),[[ally.id,.08]]);
  ally.x-=dir;assert.deepEqual(guard(),[]);ally.x+=dir;
  Object.assign(rear,{x:u.x+(side?0:1),y:2});
  assert.deepEqual(guard(),[]);
  Object.assign(rear,{x:ally.x-dir,y:3});
  assert.deepEqual(guard(),[[ally.id,.12]]);
 });
}

const setup=(id,holder,side)=>{
 const x=currentBattle(id,id==='warCry'?'spear':'crossbow',{holder,side});
 const {b,u,ally,target,rear}=x;
 readyCurrent(x,id);
 if(id!=='warCry'){u.x=2;ally.x=4;}
 Object.assign(rear,{x:5,y:2});
 if(id==='wildfire')for(const t of [target,rear])setStatus(b,t,'burn',5,{amount:10});
 return {...x,skill:personalTactic(u,id)};
};
for(const side of [0,1])for(const [id,holder,n] of [
 ['warCry','person-433',28],['silencePlan','person-290',30],['wildfire','person-246',24]
])test(id+' 只对准备好的进阶战法降低门槛，预览和结算一致 '+side,()=>{
 const {b,u,ally,rear,target,skill}=setup(id,holder,side);
 const choose=()=>battleReadyTactic(b,u)?.skill.id;
 const detail=()=>battleTacticDetailMarkup(b,u,skill);
 u.intent=n-1;
 assert.equal(choose(),undefined);
 assert.match(detail(),/战意不足，还差 1/);
 u.intent=n;
 const saved=structuredClone(b);
 assert.equal(choose(),id);
 assert.ok(detail().includes(n+' / '+n+' / 0'));
 assert.deepEqual(b,saved);
 if(id==='warCry'){
  rear.x=7;assert.equal(choose(),undefined);rear.x=5;
  u.skillReady.spearThrust=0;assert.equal(choose(),id);u.skillReady.spearThrust=999;
 }else if(id==='wildfire'){
  delete rear.statuses.burn;assert.equal(choose(),undefined);
  setStatus(b,rear,'burn',5,{amount:10});
 }else{
  target.intent=rear.intent=n-9;assert.equal(choose(),undefined);
  target.intent=rear.intent=n-10;assert.equal(choose(),id);
  ally.disengage=true;assert.equal(choose(),undefined);ally.disengage=null;
 }
 assert.equal(choose(),id);
 setStatus(b,rear,'invincible',3);assert.ok(statusOn(b,rear,'invincible'));
 assert.equal(choose(),undefined);
 assert.ok(detail().includes(n+' / '+skill.threshold+' / 0'));
 u.intent=skill.threshold;assert.equal(choose(),id);
});
test('貂蝉的封谋不会借用锁谋的提前出手条件',()=>{
 const {b,u,skill}=setup('silencePlan','person-425',0);
 assert.equal(skill.name,'封谋');u.intent=30;
 assert.equal(battleReadyTactic(b,u),null);
 assert.ok(battleTacticDetailMarkup(b,u,skill).includes('30 / 36 / 0'));
});
test('东风必须保持两处可见灼烧，军略可恢复第二发，不能再恢复第三发',()=>{
 const get=k=>plans.find(p=>p.key===k),plan=get('fire-wait');
 const {player:s}=prepareLineup(plan,88103,false,get('tigers')),b=s.battle;
 const lead=b.sides[0].units.find(u=>u.name==='周瑜');
 assert.equal(lockDeployment(b),null);
 const {observe,timeline}=tempoObserver();
 observe(s,'start');
 while(b.commandProgress<COMMAND_RESOURCE.capacity&&!b.result){stepBattle(b,{aiSides:[1],pauseForReinforcements:false});observe(s,'step');}
 assert.equal(lead.tacticCasts.wildfire,1);
 const before=structuredClone(b);
 assert.ok(commandRallyPreview(b).includes('周瑜的赤壁烈焰'));
 assert.deepEqual(b,before);
 const cold=structuredClone(b),zhou=cold.sides[0].units.find(u=>u.id===lead.id);
 const lit=fieldUnits(cold,1).filter(t=>isTargetable(cold,t)&&statusOn(cold,t,'burn'));
 assert.ok(lit.length>=2);
 for(const t of lit.slice(1))delete t.statuses.burn;
 assert.equal(rallyCandidate(cold,zhou),undefined);
 assert.match(Object.fromEntries(battleUnitSummary(cold,zhou))['军略重整'],/还需点燃 1 队/);
 rallyUpgrades(cold,0);assert.ok(!zhou.tacticRestored.wildfire);
 for(const a of cold.sides[0].units)if(a!==zhou)a.withdrawing=true;
 setStatus(cold,lit[1],'burn',3,{amount:10});
 assert.equal(rallyCandidate(cold,zhou),undefined);
 playOrder(b,plan);
 assert.equal(lead.tacticRestored.wildfire,1);
 assert.equal(b.lastCommand.key,'fireSignal');
 assert.equal(lead.skillReady.wildfire,undefined);
 assert.ok(!commandRallyPreview(b).includes('周瑜的赤壁烈焰'));
 const second=validateSave(structuredClone(s)).battle;
 while(b.tick<before.tick+24&&!b.result){
  for(const battle of [b,second])stepBattle(battle,{aiSides:[1],pauseForReinforcements:false});
  observe(s,'step');
 }
 assert.deepEqual(b,second);
 assert.equal(lead.tacticCasts.wildfire,2);
 const casts=timeline.officers.周瑜.casts.filter(([,k])=>k==='赤壁烈焰').map(([t])=>t);
 assert.equal(casts.length,2);
 assert.ok(casts[0]<before.tick&&casts[1]>before.tick&&casts[1]<=b.tick);
 assert.equal(rallyCandidate(b,lead),undefined);
 validateSave(structuredClone(s));
});
test('普通阵、单核、三兄弟和全阵按同一批阵位兵种和逐队兵力比较',()=>{
 const seats=p=>p.roster.map(({type,troops,x,y})=>[type,troops,x,y]);
 for(const n of [0,1,3,6,8]){
  const army=benchmarkArmy(n);
  assert.deepEqual(seats(army),seats(benchmarkArmy(8)));
  assert.equal(new Set(army.roster.map(u=>u.id)).size,8);
 }
});
