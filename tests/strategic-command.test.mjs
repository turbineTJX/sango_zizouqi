import {trainingCost} from '../troop-training.mjs';
import {beginDomesticTurn,assignmentFor} from '../domestic.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign,assignDomestic} from './helpers/auto-domestic-campaign.mjs';
import {campaignOfficers,pickerReason} from '../strategic-roster.mjs';
import {requestStrategicOrder} from '../strategic-orders.mjs';
import {changeCommandUnit,removeCommandUnit,newCommand,prepareCommandFormation,commandCanAdvance,commandReadinessError,commandRoute,commandMarkup,commandSteps} from '../strategic-command.mjs';

test('expedition reallocates soldiers without sending the governor or dropping his post',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'expedition','xuchang');
 const home=state=>state.cities.find(c=>c.id===p.city),guard=state=>home(state).units.find(u=>u.id==='cao');
 assert.equal(home(s).governor,'cao');
 const before=serializeCampaign(s),reserves=home(s).manpower;
 changeCommandUnit(s,p,'cao','troops',1000);
 changeCommandUnit(s,p,'dun','troops',2500);
 Object.assign(p,{step:'review',selected:['dun'],leader:'dun',advisor:'dun',destination:'chenliu'});
 const preview=prepareCommandFormation(s,p);
 assert.equal(preview.error,undefined);
 assert.equal(guard(preview.state).troops,1000);
 assert.equal(home(preview.state).manpower,reserves);
 assert.equal(home(preview.state).governor,'cao');
 assert.equal(serializeCampaign(s),before);
 const command={kind:'expedition',cityId:p.city,target:p.destination,officerIds:p.selected,leader:p.leader,advisor:p.advisor,formation:preview.formation};
 assert.ok(requestStrategicOrder(s,{...command,advisor:'cao'},'now').error);
 assert.equal(serializeCampaign(s),before);
 assert.deepEqual(requestStrategicOrder(s,command,'now'),{applied:true});
 const after=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.deepEqual(after.armies[0].units.map(u=>[u.id,u.troops]),[['dun',2500]]);
 assert.equal(guard(after).troops,1000);
 assert.equal(home(after).manpower,reserves);
 assert.equal(home(after).governor,'cao');
 assert.equal(home(after).gold,home(preview.state).gold);
});
test('bandit expedition keeps its known camp name in target and final review without leaking unseen camps',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'expedition','xuchang'),u=s.cities.find(c=>c.id===p.city).units[0];
 Object.assign(p,{selected:[u.id],leader:u.id,advisor:u.id,destination:'chenliu',banditTarget:'test-camp'});
 const observation={day:s.campaign.day,data:{id:'test-camp',nodeId:'chenliu',name:'陈留贼寨',clearedDay:null,units:[]}};
 s.campaign.bandits.observations[s.campaign.playerFaction]={'test-camp':observation};
 const before=serializeCampaign(s);
 for(const step of ['target','review']){
  p.step=step;assert.match(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/陈留贼寨/);
  p.destination='luoyang';assert.doesNotMatch(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/陈留贼寨/);p.destination='chenliu';
 }
 assert.equal(serializeCampaign(s),before);
 delete s.campaign.bandits.observations[s.campaign.playerFaction]['test-camp'];
 for(const step of ['target','review']){p.step=step;assert.doesNotMatch(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/陈留贼寨/);}
});
test('Xuchang review distinguishes one edited commander from the whole garrison and can refill another unit this turn',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'draft','xuchang');
 changeCommandUnit(s,p,'cao','troops',5500);p.step='review';
 const home=s.cities.find(c=>c.id===p.city),prior=id=>home.units.find(u=>u.id===id).troops;
 const increase=5500-prior('cao'),fmt=n=>n.toLocaleString('zh-CN');
 const total=home.units.reduce((n,u)=>n+u.troops,increase);
 const review=commandMarkup(s,{officerPick:p}).body;
 assert.ok(review.includes(home.units.length+' 队 · '+fmt(total)+' 人'));
 assert.ok(review.includes('剩余预备兵</dt><dd>'+fmt(home.manpower-increase)+' 人'));
 const next=prepareCommandFormation(s,p).state,second=newCommand(next,'draft','xuchang');
 changeCommandUnit(next,second,'dun','troops',5500);
 const city=prepareCommandFormation(next,second).state.cities.find(c=>c.id==='xuchang');
 assert.equal(city.manpower,home.manpower-increase-(5500-prior('dun')));assert.equal(city.units.find(u=>u.id==='cao').troops,5500);assert.equal(city.units.find(u=>u.id==='dun').troops,5500);
});
test('inline city roster edits enlist existing units and validate the same allocation on a copy',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),u=c.units[0],p=newCommand(s,'draft',c.id),before=serializeCampaign(s);
 assert.equal(changeCommandUnit(s,p,u.id,'troops',1000),null);
 assert.equal(changeCommandUnit(s,p,u.id,'type','spear'),null);
 assert.deepEqual(p.selected,[u.id]);assert.deepEqual(p.formationPool,[u.id]);
 const result=prepareCommandFormation(s,p);assert.equal(result.error,undefined);
 const after=result.state.cities.find(c=>c.id===p.city).units.find(x=>x.id===u.id);
 assert.equal(after.troops,1000);assert.equal(after.type,'spear');assert.equal(result.state.cities.find(x=>x.id===p.city).manpower,c.manpower+u.troops-1000);
 assert.equal(serializeCampaign(s),before);assert.ok(commandCanAdvance(s,p));
 for(const troops of [999,1000.5,999999]){changeCommandUnit(s,p,u.id,'troops',troops);assert.ok(prepareCommandFormation(s,p).error);assert.ok(!commandCanAdvance(s,p));assert.equal(serializeCampaign(s),before);}
});
test('formation preview preserves source, learning and domestic appointments; final copy is a valid save',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'draft','xuchang');
 const row=campaignOfficers(s).find(r=>!pickerReason(s,r,p));p.selected=[row.unit.id];
 assert.equal(assignDomestic(s,p.city,'commerce',row.unit.id),null);
 const original=serializeCampaign(s),learning=structuredClone(row.unit.tacticLearning);
 p.types[row.unit.id]='spear';p.reinforce=true;
 const result=prepareCommandFormation(s,p);assert.equal(result.error,undefined);
 assert.equal(serializeCampaign(s),original);assert.ok(result.men>0);assert.ok(result.gold>0);
 const unit=result.state.cities.find(c=>c.id===p.city).units.find(u=>u.id===row.unit.id);
 assert.deepEqual(unit.tacticLearning,learning);
 assert.ok(result.state.campaign.domestic.assignments.some(a=>a.officerId===unit.id));
 assert.ok(validateCampaign(JSON.parse(serializeCampaign(result.state))));
 p.types[row.unit.id]='invalid';assert.ok(prepareCommandFormation(s,p).error);assert.equal(serializeCampaign(s),original);
});
test('a changed officer state blocks final formation without partial changes',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'draft','xuchang');
 p.selected=campaignOfficers(s).filter(r=>!pickerReason(s,r,p)).slice(0,2).map(r=>r.unit.id);
 s.campaign.idle.find(o=>o.unit.id===p.selected[1]).destination='chenliu';
 const original=structuredClone(s);assert.ok(prepareCommandFormation(s,p).error);assert.deepEqual(s,original);
});
test('target is an explicit decision and routes follow transfer ownership rules',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'transfer','xuchang');p.step='target';
 assert.equal(commandCanAdvance(s,p),false);p.destination='xuchang';assert.equal(commandCanAdvance(s,p),false);
 p.destination='chenliu';assert.ok(commandRoute(s,p));assert.equal(commandCanAdvance(s,p),false,'a destination cannot skip selecting an executor');p.selected=[campaignOfficers(s).find(r=>r.location===p.city&&!pickerReason(s,r,p)).unit.id];assert.equal(commandCanAdvance(s,p),true);
});

test('ordinary formation owns officer selection and army selection lists compiled units',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'expedition','xuchang');
 assert.equal(p.step,'unit-select');assert.match(commandMarkup(s,{officerPick:p,personnel:{}},'').footer,/campaign-unit-list/);p.step='formation';assert.ok(!commandSteps(p).includes('officers'));
 const row=campaignOfficers(s).find(r=>!pickerReason(s,r,p));p.selected=[row.unit.id];p.unitOfficer=row.unit.id;
 let html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.doesNotMatch(html,/data-personnel-choice/);assert.match(html,/data-command-type/);p.choosingMain=true;assert.match(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/type="radio"/);p.choosingMain=false;
 p.formationPool=[...p.selected];p.step='unit-select';html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.match(html,/data-command-army-unit/);assert.doesNotMatch(html,/data-personnel-choice|data-command-type/);
});

test('domestic appointment exposes six simple directions and keeps commerce and agriculture separate',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'domestic','xuchang');
 assert.equal(p.step,'direction');
 const html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.doesNotMatch(html,/command-steps|下令步骤/);
 for(const [id,name,stat] of [['commerce','商业','政治'],['agriculture','农业','政治'],['military','军务','统率'],['martial','武备','武力'],['technology','技术','智力'],['talent','人才','魅力']]){
  assert.equal((html.match(new RegExp('data-direction="'+id+'"','g'))||[]).length,1);
  assert.match(html,new RegExp('<b class="unit-facts"><span>'+name+'</span><span>\\d+ / \\d+ 人</span></b>'));
  assert.doesNotMatch(html,new RegExp(stat+'＋适用特性'));
 }
 assert.doesNotMatch(html,/当前重点|参考需求|成功把握|请选择具体事务/);
});

test('army composition displays current work and puts idle units first without changing their jobs',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),u=c.units[0];
 assignDomestic(s,c.id,'commerce',u.id);beginDomesticTurn(s);assert.ok(assignmentFor(s,u.id).action);
 const p=newCommand(s,'expedition',c.id);p.step='unit-select';p.selected=[];p.formationPool=[];
 const before=serializeCampaign(s),html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.match(html,/还需/);assert.match(html,/空闲/);assert.match(html,/商业负责人/);assert.doesNotMatch(html,/ · 待命/);assert.equal(serializeCampaign(s),before);
 const ids=[...html.matchAll(/data-command-army-unit="([^"]+)"/g)].map(m=>m[1]);assert.notEqual(ids[0],u.id);assert.ok(ids.includes(u.id));
});

test('disband drafts return soldiers without refund or lost appointments and remain cancellable',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),u=c.units[0];
 assert.ok(u);u.wounded=120;assert.equal(assignDomestic(s,c.id,'commerce',u.id),null);
 const p=newCommand(s,'draft',c.id),before=serializeCampaign(s),gold=s.gold,men=c.manpower;
 p.selected=[u.id];p.formationPool=[u.id];p.armySelection=[u.id];p.leader=u.id;
 assert.equal(removeCommandUnit(s,p,u.id),'');assert.deepEqual(p.selected,[]);assert.equal(p.leader,null);
 assert.equal(serializeCampaign(s),before);assert.ok(commandCanAdvance(s,p));
 const html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;assert.match(html,new RegExp('预备兵：'+men));assert.match(html,/编制金不返还/);assert.ok(html.includes(`解散返还预备兵 ${u.troops} 人`));assert.ok(html.includes(`转入城内伤兵池 ${u.wounded} 人`));
 const result=prepareCommandFormation(s,p);assert.equal(result.error,undefined);
 const preparedCity=result.state.cities.find(x=>x.id===c.id);
 assert.equal(result.state.gold,gold);assert.equal(preparedCity.manpower,men+u.troops);
 assert.equal(preparedCity.wounded,c.wounded+u.wounded);
 assert.ok(!preparedCity.units.some(x=>x.id===u.id));
 const officer=result.state.campaign.idle.find(x=>x.unit.id===u.id);assert.equal(officer.unit.troops,0);assert.equal(officer.unit.wounded,0);assert.equal(officer.location,c.id);
 assert.deepEqual(officer.unit.tacticLearning,u.tacticLearning);assert.ok(assignmentFor(result.state,u.id));
 assert.ok(validateCampaign(JSON.parse(serializeCampaign(result.state))));assert.equal(serializeCampaign(s),before);
 assert.ok(prepareCommandFormation(result.state,p).error);
});
test('a disbanded unit only lends active troops to the same city draft slider and execution',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),dun=c.units.find(u=>u.id==='dun'),receiver=c.units.find(u=>u.id==='cao');
 dun.troops-=800;dun.wounded=800;c.manpower=0;
 const p=newCommand(s,'draft',c.id),before=serializeCampaign(s);
 assert.equal(removeCommandUnit(s,p,dun.id),'');p.step='formation';p.unitOfficer=receiver.id;
 const maximum=dun.troops+receiver.troops,html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.match(html,new RegExp('type="number"[^>]+max="'+maximum+'"[^>]+data-command-troops="cao"'));assert.ok(!html.includes('含伤兵'));
 changeCommandUnit(s,p,receiver.id,'troops',maximum);
 assert.equal(commandReadinessError(s,p),'');
 const result=prepareCommandFormation(s,p),after=result.state.cities.find(x=>x.id===c.id);
 assert.equal(after.wounded,c.wounded+800);assert.equal(after.manpower,0);assert.equal(after.units.find(u=>u.id===receiver.id).troops,maximum);
 assert.equal(result.gold,trainingCost(receiver,dun.troops,c));assert.equal(serializeCampaign(s),before);
});

test('a siege-equipped unit can reduce strength but must drop unsupported equipment before refilling',()=>{
 const s=newCampaign(203,'guandu-200');
 const c=s.cities.find(c=>c.owner==='cao'&&c.units.some(u=>u.equipment.siege==='siege'&&u.troops>=1200));
 const u=c.units.find(u=>u.equipment.siege==='siege'&&u.troops>=1200),p=newCommand(s,'draft',c.id);
 const before=serializeCampaign(s);p.step='formation';p.unitOfficer=u.id;
 const form=()=>commandMarkup(s,{officerPick:p,personnel:{}}).body;
 assert.ok(form().includes('max="'+u.troops+'"'));
 changeCommandUnit(s,p,u.id,'troops',u.troops-200);assert.equal(commandReadinessError(s,p),'');
 assert.equal(prepareCommandFormation(s,p).state.cities.find(x=>x.id===c.id).manpower,c.manpower+200);
 changeCommandUnit(s,p,u.id,'troops',u.troops+1);assert.ok(commandReadinessError(s,p));
 changeCommandUnit(s,p,u.id,'siege','');changeCommandUnit(s,p,u.id,'troops',u.troops+1000);
 const preview=prepareCommandFormation(s,p);assert.equal(preview.error,undefined);
 assert.equal(preview.gold,trainingCost(u.type,1000,c));assert.equal(preview.men,1000);assert.equal(serializeCampaign(s),before);
});


test('removing an uncommitted new unit does not create a reserve refund',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'draft','xuchang');const row=campaignOfficers(s).find(r=>!pickerReason(s,r,p));
 p.selected=[row.unit.id];p.troops[row.unit.id]=1000;const before=serializeCampaign(s);
 assert.equal(removeCommandUnit(s,p,row.unit.id),'');assert.deepEqual(p.selected,[]);assert.equal(p.disbandIds,undefined);assert.equal(serializeCampaign(s),before);
});


test('readiness reports the actual missing role and selection limit without changing state',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'expedition','xuchang'),before=serializeCampaign(s);
 assert.match(commandReadinessError(s,p),/请选择出征部队/);
 p.selected=[s.cities.find(c=>c.id===p.city).units[0].id];p.step='commanders';
 assert.equal(commandReadinessError(s,p),'请选择军团长');p.leader=p.selected[0];
 assert.equal(commandReadinessError(s,p),'请选择军师');p.advisor=p.selected[0];assert.equal(commandCanAdvance(s,p),true);
 p.step='unit-select';p.selected=Array.from({length:11},(_,i)=>'candidate-'+i);assert.match(commandReadinessError(s,p),/超出 1 队/);
 assert.equal(serializeCampaign(s),before);
});


test('transport readiness identifies the missing resource before spending it',()=>{
 const s=newCampaign(203,'guandu-200'),p=newCommand(s,'transfer','luoyang'),c=s.cities.find(c=>c.id===p.city);
 p.selected=[campaignOfficers(s).find(r=>r.location===c.id&&!r.unit.mission&&!pickerReason(s,r,p)).unit.id];p.step='target';p.destination='chenliu';p.cargo.grain=c.grain+7;
 const before=serializeCampaign(s);assert.equal(commandReadinessError(s,p),'粮还差 7');assert.equal(commandCanAdvance(s,p),false);assert.equal(serializeCampaign(s),before);
 p.cargo.grain=0;assert.equal(commandCanAdvance(s,p),true);
});

 test('march rerouting discloses the unfinished leg on target and review without changing the army',async()=>{
 const {fieldCampaign}=await import('./helpers/field-campaign.mjs');
 const {orderCampaignArmy,beginExecution,advanceCampaignStep}=await import('./helpers/auto-domestic-campaign.mjs');
 const s=fieldCampaign(),a=s.armies[0];
 assert.equal(orderCampaignArmy(s,a.id,'guandu','main'),null);
 beginExecution(s);advanceCampaignStep(s);assert.ok(a.travel);
 const p=newCommand(s,'march',a.location,{armyId:a.id}),next=s.cities.find(c=>c.id===a.travel.to)||s.junctions.find(c=>c.id===a.travel.to);
 const before=serializeCampaign(s);
 assert.match(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/先到.+再改线/);
 p.destination=a.travel.from;
 for(const step of ['target','review']){
  p.step=step;const html=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
  assert.ok(html.includes('先到'+next.name+'再改线'));
  assert.match(html,/途中可能接敌/);
 }
 assert.equal(serializeCampaign(s),before);
 a.travel=null;p.step='target';
 assert.doesNotMatch(commandMarkup(s,{officerPick:p,personnel:{}},'').body,/先到.+再改线/);
 });
