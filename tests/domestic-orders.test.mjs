import {expeditionFrom,invadeFromGuandu,fieldFromCity} from './helpers/field-campaign.mjs';
import {busyFixture} from './helpers/domestic-orders.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,advanceCampaignStep,activeBattles,chooseEncounter,serializeCampaign,validateCampaign,splitCampaignArmy,mergeCampaignArmies,setObserverFaction} from './helpers/auto-domestic-campaign.mjs';
import {issueCommand} from '../engine.mjs';
import {ACTIONS,assignDomestic,assignmentFor,cancelDomestic,removeDomesticOrder,beginDomesticTurn} from '../domestic.mjs';
import {cancelPlayerOrder,executePendingOrder,requestStrategicOrder,requestFactionOrder,resolveStrategicOrders,strategicOrderLabel} from '../strategic-orders.mjs';
import {pendingOrdersMarkup} from '../strategic-order-view.mjs';
import {domesticDirectionMarkup} from '../domestic-direction-view.mjs';
import {projectFactionTasks} from '../ai-policy/task-ledger.mjs';
import {chronicleError} from '../ai-policy/chronicle.mjs';
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function advance(s,target){for(let i=0;i<500&&s.campaign.day<target;i++){if(s.campaign.phase==='planning')beginExecution(s);for(const r of activeBattles(s).filter(r=>r.awaiting))chooseEncounter(s,r.id,false);advanceCampaignDay(s);}assert.equal(s.campaign.day,target);}
test('a resident army waiting for a paid project can begin the turn, reload and march once after completion',()=>{
 const s=newCampaign(203,'guandu-200'),home='xuchang',id='dun',city=()=>s.cities.find(c=>c.id===home);
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='build_commerce')city().domestic.cooldowns[key]=10000;
 assert.equal(assignDomestic(s,home,'commerce',id),null);s.campaign.ai.lastPlanDay=s.campaign.day;advance(s,11);
 const level=city().commerce,project=assignmentFor(s,id).action;
 const neighbor=s.cities.find(c=>c.id==='chenliu'),companion=neighbor.units.find(u=>u.id!==neighbor.governor&&u.troops>0);
 neighbor.units.splice(neighbor.units.indexOf(companion),1);city().units.push(companion);
 const army=fieldFromCity(s,home,{ids:[id,companion.id]});
 const command={kind:'march',armyId:army.id,target:'chenliu'};
 const before=serializeCampaign(s),gold=city().gold,timing=requestStrategicOrder(s,command);
 assert.ok(timing.confirmation.work.some(w=>w.actionId===project.id));assert.equal(serializeCampaign(s),before);
 assert.ok(requestStrategicOrder(s,command,'after').queued);
 assert.equal(city().gold,gold);assert.equal(assignmentFor(s,id).action.cost,project.cost);
 const order=s.campaign.domestic.orders.find(q=>q.armyId===army.id),ledger=projectFactionTasks(s),parent=ledger.tasks.find(t=>t.id==='army:'+army.id);
 assert.equal(chronicleError(ledger.tasks,ledger.capacities),null);
 assert.deepEqual(ledger.steps.find(t=>t.id==='order:'+order.id).parents,[parent.id]);
 assert.ok(parent.conditions.some(c=>c.key==='work-complete:'+id&&parent.after.includes(c.source)));
 assert.equal(ledger.tasks.filter(t=>t.id==='order:'+order.id).length,0);
 // A different army, crew, faction, or second command cannot borrow this reservation.
 for(const edit of [
  q=>{q.armyId='wrong-army';},q=>{q.officerIds.pop();},q=>{q.faction='yuan';},
  (q,w)=>{w.campaign.domestic.orders.push({...q,id:w.campaign.domestic.nextId++,target:'luoyang'});},
 ]){
  const bad=structuredClone(s),q=bad.campaign.domestic.orders.find(q=>q.id===order.id);edit(q,bad);
  const projected=projectFactionTasks(bad);assert.match(chronicleError(projected.tasks,projected.capacities),/resource-conflict:officer:/);assert.throws(()=>restore(bad));
 }
 const diverted=structuredClone(s);diverted.campaign.ai.supports.push({id:4242,faction:'cao',target:'luoyang',officerIds:[id]});
 const competing=projectFactionTasks(diverted);assert.match(chronicleError(competing.tasks,competing.capacities),/resource-conflict:officer:/);
 let copy=restore(s),moved=false;
 // Several paid setbacks may extend the work. Check the order every day.
 for(let day=0;day<100&&!moved;day++){
  for(const world of [s,copy]){
   // Keep unrelated faction planning from assigning a second task during this march.
   world.campaign.ai.lastPlanDay=world.campaign.day;
   if(world.campaign.phase==='planning')assert.equal(beginExecution(world),null);
   for(const b of activeBattles(world).filter(b=>b.awaiting))chooseEncounter(world,b.id,false);
   assert.ok(advanceCampaignDay(world).dayEnded);
   const current=world.armies.find(a=>a.id===army.id);
   if(world.campaign.domestic.orders.some(q=>q.id===order.id)){assert.equal(current.travel,null);assert.deepEqual(current.route,[]);}
  }
  assert.equal(serializeCampaign(copy),serializeCampaign(s));copy=restore(s);
  moved=!!s.armies.find(a=>a.id===army.id)?.travel?.progress;
 }
 assert.ok(moved);assert.equal(city().commerce,level+1);assert.ok(!s.campaign.domestic.orders.some(q=>q.id===order.id));
 assert.equal(s.campaign.domestic.events.filter(e=>e.phase==='order-done'&&e.text.includes('陈留')).length,1);
});
test('interruption prompt has no side effects; immediate reassignment archives the interrupted work',()=>{
 const {s,id}=busyFixture(),command={kind:'assign',cityId:'xuchang',officerIds:[id],direction:'commerce'},before=serializeCampaign(s),action=assignmentFor(s,id).action;
 const result=requestStrategicOrder(s,command);assert.equal(result.confirmation.work[0].actionId,action.id);assert.equal(serializeCampaign(s),before);
 assert.equal(requestStrategicOrder(s,command,'now').applied,true);assert.equal(assignmentFor(s,id).direction,'commerce');assert.equal(s.campaign.domestic.workHistory[id][0].status,'interrupted');assert.equal(s.campaign.domestic.workHistory[id][0].actionId,action.id);restore(s);
});
test('deferred reassignment persists and switches after real completion with deterministic continuation',()=>{
 const {s,id,c}=busyFixture(),actionId=assignmentFor(s,id).action.id,oldSeed=s.campaign.domestic.seed,gold=s.gold;
 assert.equal(requestStrategicOrder(s,{kind:'assign',cityId:c.id,officerIds:[id],direction:'commerce'},'after').queued,true);
 assert.equal(s.gold,gold);assert.equal(s.campaign.domestic.seed,oldSeed);assert.equal(assignmentFor(s,id).direction,'technology');
 const copy=restore(s);advance(s,61);advance(copy,61);assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.equal(s.campaign.domestic.orders.length,0);assert.equal(assignmentFor(s,id).direction,'commerce');
 assert.ok(!s.campaign.domestic.workHistory[id]?.some(r=>r.actionId===actionId));assert.ok(c.workshop>0);restore(s);
});
test('queued departure reserves the exact garrison and leaves only after its action completes',()=>{
 const {s,army,id}=busyFixture(),count=army.units.length;
 assert.equal(requestFactionOrder(s,s.campaign.playerFaction,{...expeditionFrom(army),target:'chenliu',policy:'main'},'after').queued,true);
 assert.equal(army.route.length,0);assert.ok(splitCampaignArmy(s,army.id,[id]));assert.equal(s.armies.filter(a=>a.faction==='cao').length,0);
 beginDomesticTurn(s);assert.equal(army.units.length,count);restore(s);
 const copy=restore(s);advance(s,61);advance(copy,61);assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.equal(s.campaign.domestic.orders.length,0);assert.equal(assignmentFor(s,id),undefined);assert.ok(s.armies.some(a=>a.units.some(u=>u.id===id)&&a.target==='chenliu'));
 assert.ok(!s.campaign.domestic.events.some(e=>e.phase==='order-done'&&e.day<51));restore(s);
});
function waitingPair(){
 const s=newCampaign(203,'guandu-200'),ids=['cao','dun'];
 assert.equal(assignDomestic(s,'xuchang','commerce','cao'),null);
 assert.equal(assignDomestic(s,'xuchang','technology','dun'),null);
 beginDomesticTurn(s);
 assert.ok(requestFactionOrder(s,'cao',{kind:'expedition',cityId:'xuchang',officerIds:ids,leader:'cao',advisor:'dun',target:'chenliu'},'after').queued);
 return {s,q:s.campaign.domestic.orders[0]};
}
test('单独停办保留同行编制，存读后点最后一个人或整条立即执行都只出发一次',()=>{
 for(const mode of ['all','individual','mixed']){
  let {s,q}=waitingPair();
  const [cao,dun]=q.waits,other=structuredClone(assignmentFor(s,'dun').action);
  if(mode!=='all'){
   assert.ok(executePendingOrder(s,q.id,cao).queued);
   s=restore(s);
   assert.deepEqual(s.campaign.domestic.orders[0],{...q,waits:[dun]});
   assert.equal(assignmentFor(s,'cao').action,null);
   assert.equal(s.cities.find(c=>c.id==='xuchang').domestic.suspended.id,cao.actionId);
   assert.deepEqual(assignmentFor(s,'dun').action,other);
   assert.ok(executePendingOrder(s,q.id,cao).error);
   resolveStrategicOrders(s);assert.equal(s.armies.length,0);
  }
  assert.ok(executePendingOrder(s,q.id,mode==='individual'?dun:null).applied);
  assert.ok(executePendingOrder(s,q.id).error);
  s=restore(s);
  assert.equal(s.campaign.domestic.orders.length,0);
  assert.deepEqual(s.armies.map(a=>[a.target,a.units.map(u=>u.id)]),[['chenliu',q.officerIds]]);
  for(const id of q.officerIds)assert.equal(s.campaign.domestic.workHistory[id][0].status,'interrupted');
  assert.deepEqual(s.campaign.domestic.events.filter(e=>e.result.orderId===q.id).map(e=>e.phase),['order-done','order-wait']);
 }
});
test('单人停办后其余人按原工期结算，全员自动出发',()=>{
 const {s,q}=waitingPair();
 assert.ok(executePendingOrder(s,q.id,q.waits[0]).queued);
 const copy=restore(s);copy.campaign.ai.lastPlanDay=copy.campaign.day;
 // Research can finish before day ten. Check every day up to the actual
 // settlement, including that neither member leaves while work is ongoing.
 const deadline=copy.campaign.day+Math.ceil(assignmentFor(copy,'dun').action.remaining);
 while(assignmentFor(copy,'dun')?.action){
  assert.ok(copy.campaign.day<deadline);
  assert.equal(assignmentFor(copy,'cao').action,null);
  assert.equal(assignmentFor(copy,'dun').action.id,q.waits[1].actionId);
  assert.equal(copy.campaign.domestic.orders.find(order=>order.id===q.id).waits.length,1);
  advance(copy,copy.campaign.day+1);
 }
 const result=copy.campaign.domestic.workHistory.dun[0];
 assert.equal(result.actionId,q.waits[1].actionId);
 assert.ok(['completed','failed'].includes(result.status));
 assert.ok(copy.armies.some(a=>a.target==='chenliu'&&q.officerIds.every(id=>a.units.some(u=>u.id===id))));
 assert.equal(copy.campaign.domestic.events.filter(e=>e.result.orderId===q.id&&e.phase==='order-done').length,1);
 restore(copy);
});
test('等待改任可随时立即执行，已付工坊保留进度',()=>{
 const {s,c,id}=busyFixture(),action=structuredClone(assignmentFor(s,id).action);
 assert.ok(requestStrategicOrder(s,{kind:'assign',cityId:c.id,officerIds:[id],direction:'commerce'},'after').queued);
 assert.ok(executePendingOrder(s,s.campaign.domestic.orders[0].id).applied);
 const copy=restore(s);
 assert.equal(assignmentFor(copy,id).direction,'commerce');
 assert.deepEqual(copy.cities.find(city=>city.id===c.id).domestic.suspended,action);
 assert.equal(copy.campaign.domestic.orders.length,0);
});
test('过期、观战、执行阶段和无效军令不能中止任何事务',()=>{
 const {s,q}=waitingPair();
 for(const change of [world=>world.campaign.allAI=true,world=>world.campaign.phase='executing',world=>world.campaign.domestic.orders[0].faction='yuan',world=>world.campaign.domestic.orders[0].target='missing']){
  const world=structuredClone(s);change(world);const old=structuredClone(world);
  assert.ok(executePendingOrder(world,q.id).error);
  assert.ok(executePendingOrder(world,q.id,q.waits[0]).error);
  assert.deepEqual(world,old);
 }
 const before=serializeCampaign(s);
 assert.ok(executePendingOrder(s,q.id,{...q.waits[0],actionId:q.waits[1].actionId}).error);
 assert.equal(serializeCampaign(s),before);
});
test('waiting departure prevents idle members from picking new work across turns',()=>{
 const {s,army,id}=busyFixture(),other=army.units.find(u=>u.id!==id).id;
 assert.equal(assignDomestic(s,'xuchang','agriculture',other),null);
 requestFactionOrder(s,s.campaign.playerFaction,{...expeditionFrom(army),target:'chenliu'},'after');beginExecution(s);
 assert.equal(assignmentFor(s,other).action,null);assert.ok(assignmentFor(s,id).action);restore(s);
});
test('cancelling or replacing a queued order leaves active work unchanged until explicitly interrupted',()=>{
 const {s,id}=busyFixture(),command={kind:'assign',cityId:'xuchang',officerIds:[id],direction:'commerce'},action=assignmentFor(s,id).action;
 assert.equal(requestStrategicOrder(s,command,'after').queued,true);
 const orderId=s.campaign.domestic.orders[0].id;
 assert.match(pendingOrdersMarkup(s),/data-action="campaign-cancel-order"/);
 assert.equal(cancelPlayerOrder(s,orderId),true);
 assert.equal(cancelPlayerOrder(s,orderId),false);
 const saved=restore(s);
 assert.equal(saved.campaign.domestic.orders.length,0);
 const events=saved.campaign.domestic.events.filter(e=>e.phase==='order-cancel'&&e.result.orderId===orderId);
 assert.equal(events.length,1);assert.match(events[0].text,/玩家取消等待/);
 assert.strictEqual(assignmentFor(s,id).action,action);
 requestStrategicOrder(s,command,'after');const next={...command,direction:'agriculture'};assert.equal(requestStrategicOrder(s,next).confirmation.replacing.length,1);requestStrategicOrder(s,next,'after');assert.equal(s.campaign.domestic.orders.length,1);assert.equal(s.campaign.domestic.orders[0].direction,'agriculture');
 cancelDomestic(s,id,'测试离岗');assert.equal(s.campaign.domestic.orders.length,0);restore(s);
});
function queueYuanExpedition(s){
 const command={kind:'expedition',cityId:'ye',officerIds:['yan'],leader:'yan',advisor:'yan',target:'baima',notBeforeDay:2};
 assert.equal(requestFactionOrder(s,'yuan',command,'after').queued,true);
 return s.campaign.domestic.orders.find(q=>q.faction==='yuan');
}
test('all-AI observation can read a pending order after switching perspectives without gaining control',()=>{
 const s=newCampaign(73,'guandu-200','cao',{allAI:true}),order=queueYuanExpedition(s);
 assert.equal(s.campaign.phase,'planning');
 for(const viewer of ['cao','yuan','cao','yuan']){
  assert.equal(setObserverFaction(s,viewer),null);
  const before=serializeCampaign(s),ledger=pendingOrdersMarkup(s);
  assert.equal(ledger.includes(strategicOrderLabel(s,order)),viewer==='yuan');
  assert.doesNotMatch(ledger,/data-action="campaign-cancel-order"/);
  assert.equal(cancelPlayerOrder(s,order.id),false);
  assert.equal(removeDomesticOrder(s,order.id),false);
  assert.equal(serializeCampaign(s),before);
 }
 assert.deepEqual(restore(s).campaign.domestic.orders,[order]);
});
test('a human cannot cancel a foreign order in planning, or their own during execution or after game over',()=>{
 const player=newCampaign(73,'guandu-200','cao'),foreign=queueYuanExpedition(player);
 const original=serializeCampaign(player);
 assert.equal(cancelPlayerOrder(player,foreign.id),false);
 assert.equal(serializeCampaign(player),original);

 const {s,c,id}=busyFixture();
 assert.equal(requestStrategicOrder(s,{kind:'assign',cityId:c.id,officerIds:[id],direction:'commerce'},'after').queued,true);
 const order=s.campaign.domestic.orders[0],finished=restore(s);
 finished.finished='victory';
 beginExecution(s);assert.equal(s.campaign.phase,'executing');
 for(const world of [s,finished]){
  const before=serializeCampaign(world),ledger=pendingOrdersMarkup(world);
  assert.ok(ledger.includes(strategicOrderLabel(world,order)));
  assert.doesNotMatch(ledger,/data-action="campaign-cancel-order"/);
  const slot=domesticDirectionMarkup(world,c.id,'commerce');
  assert.match(slot,/data-action="campaign-cancel-order"[^>]*disabled/);
  assert.equal(cancelPlayerOrder(world,order.id),false);
  assert.equal(serializeCampaign(world),before);
 }
});
test('the execution resolver cancels an invalid AI order with its actual cause while observing',()=>{
 const s=newCampaign(73,'guandu-200','yuan',{allAI:true}),order=queueYuanExpedition(s);
 s.campaign.phase='executing';s.campaign.day=order.notBeforeDay;
 s.cities.find(c=>c.id===order.cityId).units.find(u=>u.id===order.leader).troops=0;
 resolveStrategicOrders(s);
 assert.equal(s.campaign.domestic.orders.some(q=>q.id===order.id),false);
 const events=s.campaign.domestic.events.filter(e=>e.phase==='order-cancel'&&e.result.orderId===order.id);
 assert.equal(events.length,1);assert.match(events[0].text,/有兵力的部队/);
});
test('forged pending action references and duplicate officers are rejected',()=>{
 const {s,id}=busyFixture();requestStrategicOrder(s,{kind:'assign',cityId:'xuchang',officerIds:[id],direction:'commerce'},'after');
 for(const edit of [x=>x.campaign.domestic.orders[0].waits[0].actionId=1,x=>x.campaign.domestic.orders.push(structuredClone(x.campaign.domestic.orders[0])),x=>x.campaign.domestic.orders[0].officerIds.push(id)]){const bad=structuredClone(s);edit(bad);assert.throws(()=>restore(bad));}
 restore(s);
});
test('extended construction keeps its waiting order until the actual project succeeds',()=>{
 const {s,id}=busyFixture(5);requestStrategicOrder(s,{kind:'assign',cityId:'xuchang',officerIds:[id],direction:'commerce'},'after');
 const actionId=assignmentFor(s,id).action.id;advance(s,21);
 assert.equal(assignmentFor(s,id).direction,'technology');assert.equal(assignmentFor(s,id).action.id,actionId);assert.equal(s.campaign.domestic.orders.length,1);assert.equal(s.campaign.domestic.workHistory[id]?.some(x=>x.actionId===actionId),undefined);restore(s);
 advance(s,61);assert.equal(assignmentFor(s,id).direction,'commerce');assert.equal(s.campaign.domestic.orders.length,0);restore(s);
});
test('a failed ordinary attempt is finished work and releases a deferred dismissal',()=>{
 let verified=false;
 for(let seed=1;seed<=50&&!verified;seed++){
  const s=newCampaign(seed);s.armies.forEach(a=>a.stationary=true);const c=s.cities.find(c=>c.id==='xuchang'),id=s.campaign.idle.find(o=>o.location===c.id).unit.id;
  for(const [key,def]of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='fair')c.domestic.cooldowns[key]=1000;
  assignDomestic(s,c.id,'commerce',id);beginDomesticTurn(s);const actionId=assignmentFor(s,id).action.id;
  assert.equal(requestStrategicOrder(s,{kind:'dismiss',cityId:c.id,officerIds:[id]},'after').queued,true);advance(s,11);
  if(s.campaign.domestic.workHistory[id].find(x=>x.actionId===actionId).status!=='failed')continue;
  assert.equal(assignmentFor(s,id),undefined);assert.equal(s.campaign.domestic.orders.length,0);restore(s);verified=true;
 }
 assert.equal(verified,true);
});
test('a queued garrison defends an actual siege and interrupts work and cancels its deferred departure',()=>{
 const {s,id,army}=busyFixture(19),enemy=invadeFromGuandu(s);
 requestFactionOrder(s,s.campaign.playerFaction,{...expeditionFrom(army),target:'chenliu'},'after');enemy.route=['xuchang'];enemy.target='xuchang';beginExecution(s);
 for(let i=0;i<10&&!activeBattles(s).some(r=>r.cityId==='xuchang');i++)advanceCampaignDay(s);
 const battle=activeBattles(s).find(r=>r.cityId==='xuchang');assert.ok(battle);chooseEncounter(s,battle.id,false);assert.equal(assignmentFor(s,id).action,null);
 advanceCampaignDay(s);assert.equal(assignmentFor(s,id).action,null);assert.equal(s.campaign.domestic.orders.length,0);assert.equal(army.route.length,0);restore(s);
 const copy=restore(s);
 for(const game of [s,copy]){const r=game.campaign.battles.find(r=>r.id===battle.id);assert.equal(issueCommand(r.battle,'retreat',null,r.attackSide),null);for(let i=0;i<1000&&!r.settled;i++){if(game.campaign.phase==='planning')beginExecution(game);advanceCampaignStep(game);}assert.ok(r.settled);advance(game,61);}
 assert.equal(serializeCampaign(s),serializeCampaign(copy));assert.equal(s.campaign.domestic.orders.length,0);assert.ok(s.cities.find(c=>c.id==='xuchang').units.some(u=>u.id===id));restore(s);
});
