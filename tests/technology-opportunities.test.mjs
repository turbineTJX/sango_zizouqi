import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,beginExecution,advanceCampaignDay,validateCampaign,serializeCampaign} from '../strategic-campaign.mjs';
import {ACTIONS,assignDomestic,assignmentFor,domesticOutlook,beginDomesticTurn,finishDomesticDay,reconcileDomestic} from '../domestic.mjs';
import {completeTechnologyBuilding,gateDurability,buildingDurability} from '../building-durability.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {dispatchScout} from '../scouting.mjs';
import {assignDiplomat,setDiplomaticGoal,diplomaticCandidates,prepareDiplomaticProposal,envoyOutlook} from '../diplomacy.mjs';
import {localOpportunities,createOpportunity,availableOpportunity,validOpportunityReceipt,useWorkOpportunity,opportunityReceipt} from '../city-opportunities.mjs';
import {technologyMarkup} from '../technology-view.mjs';
import {opportunityPanel} from '../city-opportunities-view.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {setBuildingLevel} from './building-fixtures.mjs';

const town=(s,id='xuchang')=>s.cities.find(c=>c.id===id);
const who=(s,name)=>cityPersonnel(s,'xuchang').find(o=>o.unit.name===name).unit;
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const turn=(s,afterStart)=>{
 assert.equal(beginExecution(s),null);
 afterStart?.();
 for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(s).dayEnded);
 assert.equal(s.campaign.phase,'planning');
};
const setup=(seed=37)=>{
 const s=newCampaign(seed,'guandu-200'),c=town(s);
 return {s,c,u:who(s,'郭嘉'),source:who(s,'夏侯恩')};
};

test('鄢陵商路促成许昌商税法，出使与开市只能用一回，陈留仍需自行研究',()=>{
 // Compare the unrestricted outlook with and without the same market lead.
 const {s,c,u,source}=setup(9);
 assert.equal(dispatchScout(s,c.id,source.id,'junction:atlas-qiao:xuchang'),null);
 turn(s);
 const road=localOpportunities(s,c).find(o=>o.kind==='market');
 assert.equal(road.day,5);
 assert.equal(availableOpportunity(s,c,u.id,'envoy'),undefined);
 const before=serializeCampaign(s);
 const plan=domesticOutlook(s,c,u,'technology');
 assert.equal(plan.label,'商税法');assert.equal(plan.research.cause.days,20);assert.equal(plan.work.targetId,'taxation');assert.equal(plan.cost,200);
 assert.equal(domesticOutlook(s,c,source,'technology').work?.demand,undefined);
 assert.match(technologyMarkup(s,c),/沿途商路/);
 assert.equal(serializeCampaign(s),before);
 const without=structuredClone(s);delete without.campaign.domestic.leads;
 assert.notEqual(domesticOutlook(without,town(without),who(without,'郭嘉'),'technology').work?.targetId,'taxation');
 // Isolate ordinary research only on the day the paid appointment starts.
 // The national stream also selects unrelated work in other cities.
 for(const [key,d]of Object.entries(ACTIONS))if(d.direction==='technology'&&key!=='research')c.domestic.cooldowns[key]=12;
 assert.equal(assignDomestic(s,c.id,'technology',u.id),null);
 let actionId;
 turn(s,()=>{
  const job=assignmentFor(s,u.id).action;
  assert.equal(job.key,'research');assert.equal(job.targetId,'taxation');
  assert.equal(job.startedDay,11);assert.equal(job.cost,200);
  actionId=job.id;
  job.researchRoll=.55;
 });
 const result=s.campaign.domestic.events.find(e=>e.cityId===c.id&&e.actionId===actionId&&e.result.reward?.technologyId==='taxation');
 assert.equal(result.phase,'complete');assert.equal(result.result.factor,1);
 assert.equal(result.day,17);assert.equal(result.officerId,u.id);assert.match(result.text,/商路/);
 assert.ok(c.domestic.techs.includes('taxation'));assert.ok(!town(s,'chenliu').domestic.techs.includes('taxation'));
 assert.equal(localOpportunities(s,c).find(o=>o.kind==='market'),road);
 assert.equal(availableOpportunity(s,c,source.id,'envoy'),undefined);
 assert.ok(!intelligenceWorld(s,'sunce').campaign.domestic.leads?.some(o=>o.cityId===c.id));
 const other=restore(s),neighbor=town(other,'chenliu');
 createOpportunity(other,neighbor,'market','jin',{siteId:'xuchang'});other.campaign.day=31;
 assert.equal(availableOpportunity(other,neighbor,'yuanxia','envoy'),undefined);
 const fair=restore(s);
 // Exercise the market branch and compare it with using the same lead on a mission.
 for(const [id,d]of Object.entries(ACTIONS))if(d.direction==='commerce'&&id!=='fair')town(fair).domestic.cooldowns[id]=31;
 assert.equal(assignDomestic(fair,c.id,'commerce',who(fair,'吕虔').id),null);
 assert.equal(beginExecution(fair),null);assert.ok(advanceCampaignDay(fair).dayEnded);
 assert.equal(assignmentFor(fair,who(fair,'吕虔').id).action.assistance.kind,'market');
 assert.equal(availableOpportunity(fair,town(fair),u.id,'envoy'),undefined);restore(fair);
 assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
 const actor=name=>({officerId:who(s,name).id,direction:'friendship',homeCity:c.id,faction:c.owner});
 const peek=name=>envoyOutlook(s,actor(name),who(s,name));
 const snapshot=serializeCampaign(s);
 assert.equal(peek('荀攸').date,31);assert.equal(peek('夏侯惇').date,31);
 assert.equal(peek('荀攸').fee,25);assert.equal(peek('夏侯惇').days,2);
 assert.match(peek('夏侯惇').introEffect,/商税法/);assert.match(opportunityPanel(s,{envoys:true}),/沿途商路/);
 assert.equal(serializeCampaign(s),snapshot);
 const env=actor('荀攸'),pick=diplomaticCandidates(s,env)[0],policy=s.campaign.diplomacy.policies.cao;
 policy.feeBudget=0;assert.equal(prepareDiplomaticProposal(s,env,pick),null);
 assert.ok(availableOpportunity(s,c,u.id,'cash'));policy.feeBudget=600;
 assert.ok(assignDiplomat(s,env.officerId,env.direction).applied);
 turn(s);
 const copy=restore(s),p=copy.campaign.diplomacy.proposals.find(p=>p.officerId===env.officerId);
 assert.equal(p.status,'pending');assert.equal(p.introduction.viaTech,'taxation');
 assert.equal(p.introduction.amountUsed,75);assert.equal(p.introduction.kind,'market');
 assert.equal(availableOpportunity(copy,town(copy),u.id,'cash'),undefined);
});

function work(key,type,kind,prepare=()=>{}){
 const {s,c,u,source}=setup();
 prepare(c);c.domestic.techs.push(type);
 if(type==='watchtower')completeTechnologyBuilding(c,type,s);
 createOpportunity(s,c,kind,source.id,kind==='survey'?{siteId:'chenliu'}:{});
 s.campaign.day=11;
 const direction=ACTIONS[key].direction;
 for(const [id,d] of Object.entries(ACTIONS))if(d.direction===direction&&id!==key)c.domestic.cooldowns[id]=1000;
 assert.equal(assignDomestic(s,c.id,direction,u.id),null);
 beginDomesticTurn(s);const a=assignmentFor(s,u.id);
 assert.equal(a.action?.key,key,a.waiting);
 return {s,c,u,a,x:a.action};
}

test('本城农垦供给医馆，使原本赶不上自然恢复的治疗有时间办完',()=>{
 const {s,c,x}=work('heal','cultivation','grain',c=>{
  setBuildingLevel(c,'barracks',1);setBuildingLevel(c,'clinic',1);c.wounded=800;
 });
 assert.equal(x.remaining,5);
 finishDomesticDay(s);assert.equal(x.remaining,1);assert.equal(x.assistance.amountUsed,3);
 assert.equal(x.assistance.viaTech,'cultivation');assert.equal(localOpportunities(s,c).length,0);
 const once=structuredClone(x);finishDomesticDay(s);assert.deepEqual(x,once);
});

test('军籍法使荐书能支援征兵，已有军粮优先，不挤占两份机会',()=>{
 for(const direct of [true,false]){
  const {s,c,u,x,a}=work('recruit','militaryRegistry','letter',c=>{c.manpower=0;});
  if(direct){s.campaign.day=1;createOpportunity(s,c,'grain',who(s,'杨修').id);s.campaign.day=11;}
  const old=x.remaining;finishDomesticDay(s);
  assert.equal(x.remaining,old-1-(direct?3:5));
  assert.equal(x.assistance.kind,direct?'grain':'letter');
  assert.equal(localOpportunities(s,c).length,Number(direct));
  assert.ok(validOpportunityReceipt(s,x.assistance,'recruit',u.id,c.id,c.owner));
  assert.equal(a.action,x);
  if(!direct){
   assert.match(opportunityReceipt(x.assistance),/军籍法/);
   assert.equal(validOpportunityReceipt(s,{...x.assistance,viaTech:'cultivation'},'recruit',u.id,c.id,c.owner),false);
   assert.equal(validOpportunityReceipt(s,{...x.assistance,amountUsed:6},'recruit',u.id,c.id,c.owner),false);
  }
 }
});

test('省工法让外交工匠在军务修缮实际推进后补耐久，失败或没有缺口不消耗',()=>{
 for(const [missing,roll] of [[2000,.25],[480,.25],[1,.25],[2000,1]]){
  const {s,c,x}=work('repair','efficientConstruction','artisan',c=>{gateDurability(c).hp-=missing;});
  x.repairRoll=roll;
  const baseline=structuredClone(s);delete baseline.campaign.domestic.leads;
  finishDomesticDay(baseline);finishDomesticDay(s);
  const base=gateDurability(town(baseline)),gate=gateDurability(c),gain=gate.hp-base.hp;
  assert.equal(gain,roll===1?0:Math.min(1000,base.maxHp-base.hp));
  assert.equal(x.assistance?.amountUsed||0,gain);assert.equal(localOpportunities(s,c).length,Number(!gain));
  assert.equal(x.repairActual,missing-(gate.maxHp-gate.hp));
 }
});

test('烽堠法必须有运作中的本城塔。图志只能用于守备、研究或营造其中一次',()=>{
 const {s,c,u,a,x}=work('fortify','watchtower','survey');
 const tower=buildingDurability(c,'watchtower'),lead=availableOpportunity(s,c,u.id,'prepare');
 assert.equal(lead.viaTech,'watchtower');
 tower.hp=0;assert.equal(availableOpportunity(s,c,u.id,'prepare'),undefined);
 assert.equal(useWorkOpportunity(s,a,lead,8,'days'),0);
 assert.equal(availableOpportunity(s,c,u.id,'research').kind,'survey');
 tower.hp=tower.maxHp;finishDomesticDay(s);
 assert.equal(x.remaining,4);assert.equal(x.assistance.amountUsed,5);
 assert.equal(availableOpportunity(s,c,u.id,'research'),undefined);
 tower.hp=0;assert.ok(validOpportunityReceipt(s,x.assistance,'prepare',u.id,c.id,c.owner));
});

test('易主保留本地技术，原城机会作废。新城主须用自己的机会',()=>{
 const {s,c,source,u}=setup();c.domestic.techs.push('taxation');
 createOpportunity(s,c,'market',source.id,{siteId:'chenliu'});s.campaign.day=11;
 const lead=availableOpportunity(s,c,u.id,'envoy');assert.ok(lead);
 c.owner='sunce';reconcileDomestic(s);
 assert.ok(c.domestic.techs.includes('taxation'));assert.equal(localOpportunities(s,c).length,0);
 createOpportunity(s,c,'market','person-368',{siteId:'chenliu'});s.campaign.day=21;
 assert.equal(availableOpportunity(s,c,'person-123','envoy').faction,c.owner);
});
