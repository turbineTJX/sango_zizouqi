import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign,serializeCampaign,validateCampaign,appointGovernor,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {ACTIONS,assignDomestic,assignmentFor,beginDomesticTurn,finishDomesticDay,domesticOutlook} from '../domestic.mjs';
import {dispatchScout,advanceScouting,scoutingDurationRange,scoutSightRange} from '../scouting.mjs';
import {assignmentPickerMarkup} from '../assignment-picker.mjs';
import {scoutingMarkup} from '../scouting-view.mjs';
import {talentKey,contactProgress,projectNeed} from '../talent-core.mjs';
import {completeTalentProject,talentSummary} from '../talent-lifecycle.mjs';
import {localTalentLink} from '../talent-view.mjs';
import {envoyOutlook,setDiplomaticGoal,assignDiplomat,approveDiplomaticProposal} from '../diplomacy.mjs';
import {diplomaticRate} from '../diplomatic-traits.mjs';
import {opportunityPanel} from '../city-opportunities-view.mjs';
import {availableOpportunity,createOpportunity,envoyReturns,localOpportunities,validOpportunityReceipt} from '../city-opportunities.mjs';
import {TRAIT_IDS,TRAIT_GROUPS,OFFICER_ASSIGNMENTS} from '../data/design/assignments.mjs';
import {TRAIT_DESIGNS} from '../data/design/traits.mjs';
import {abilityReference} from '../ability-reference.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';

const state=()=>newCampaign(42,'guandu-200');
const town=(s,id)=>s.cities.find(c=>c.id===id);
const officer=(s,city,name)=>cityPersonnel(s,city).find(r=>r.unit.name===name).unit;
const turn=s=>{
 assert.equal(beginExecution(s),null);
 for(let i=0;i<10;i++)assert.ok(advanceCampaignDay(s).dayEnded);
 validateCampaign(JSON.parse(serializeCampaign(s)));
};
const kinds=(s,city)=>localOpportunities(s,town(s,city)).map(x=>x.kind).sort();
function probe(s,name,target){
 const id=officer(s,'xuchang',name).id;
 assert.equal(dispatchScout(s,'xuchang',id,target),null);
 const task=s.campaign.scouting.tasks.find(t=>t.officerId===id);
 for(let i=1;i<=task.plannedDays;i++){s.campaign.day=i;advanceScouting(s);}
 assert.ok(!s.campaign.scouting.tasks.some(t=>t.officerId===id));
 return task;
}

test('特性按实际用途归类，正式分配、说明与一人一项的限制一致',()=>{
 const ids=TRAIT_GROUPS.flatMap(g=>g.ids);
 assert.deepEqual([...ids].sort(),[...TRAIT_IDS].sort());
 for(const key of ['recommendTalent','acuteHealing'])assert.equal(abilityReference('trait',key),null);
 for(const {traits} of Object.values(OFFICER_ASSIGNMENTS))assert.ok(traits.length<=1);
 for(const id of ids){
  assert.equal(abilityReference('trait',id).groups[0].name,TRAIT_DESIGNS[id].name);
  assert.ok(Object.values(OFFICER_ASSIGNMENTS).some(a=>a.traits.includes(id)));
 }
});

test('官渡许昌，同一路线曹纯带回商路和图志，陈群访得两人，普通驻点只访一人',()=>{
 for(const [name,expected,visits] of [['曹纯',['market','survey'],0],['陈群',['survey'],2],['郭嘉',['survey'],1]]){
  const s=state(),u=officer(s,'xuchang',name),before=serializeCampaign(s);
  const table=assignmentPickerMarkup(s,{kind:'scout-officer',city:'xuchang'}).body;
  assert.match(table,/踏勘/);assert.match(table,/识才/);
  const row=table.split('<tr ').find(v=>v.includes('data-assignment-choice="'+u.id+'"'));
  assert.deepEqual([...row.matchAll(/<td>(.*?)<\/td>/g)].slice(4,7).map(m=>m[1]),[expected.includes('market')?'✓':'—','✓',visits?visits+'人':'—']);
  const view=scoutingMarkup(s,{city:'xuchang',officer:u.id,target:'luoyang'});
  assert.doesNotMatch(view,/蔡琰|张承/);
  if(name==='曹纯'){assert.match(view,/沿途商路/);assert.match(view,/地方图志/);}
  assert.equal(before,serializeCampaign(s));
  const task=probe(s,name,'luoyang');
  assert.deepEqual(kinds(s,'xuchang'),expected);
  const rows=talentSummary(s).people;
  assert.equal(rows.length,visits);
  assert.ok(rows.every(r=>r.lastKnownCityId==='luoyang'&&r.sponsor.id===u.id));
  if(name==='陈群')assert.ok(rows.every(r=>r.sponsor.bonus===30));
  if(name==='曹纯'){
   const marks=s.campaign.vision.factions.cao.scouted.filter(v=>v.officerId===u.id);
   assert.ok(marks.some(v=>v.travel?.progress)&&marks.some(v=>!v.travel?.progress));
   assert.ok(marks.every(v=>v.expiresDay-v.seenDay===scoutingDurationRange(100).max));
   assert.equal(scoutSightRange({...u,intellect:50}).min,scoutingDurationRange(100).max);
  }
  assert.equal(task.plannedDays,43);
  assert.equal(Object.keys(intelligenceWorld(s,'sunce').campaign.talent.knowledge).includes('cao'),false);
 }
});

test('营造太守当天调配图志用于下属施工，换人不追溯，工匠优先，不能把一份用两次',()=>{
 const s=state(),c=town(s,'wan'),g=officer(s,c.id,'娄圭'),u=officer(s,c.id,'张绣'),by=officer(s,c.id,'满宠');
 const survey=createOpportunity(s,c,'survey',by.id,{siteId:'xuchang'});
 s.campaign.day=11;
 assert.equal(domesticOutlook(s,c,u,'commerce').opportunity,undefined);
 assert.equal(domesticOutlook(s,c,g,'commerce').opportunity.adaptedBy,g.id);
 assert.equal(appointGovernor(s,c.id,g.id),null);
 assert.match(opportunityPanel(s),/技术研制或设施建设/);
 assert.match(opportunityPanel(s),/娄圭营造，额外施工最多10天/);
 const plan=domesticOutlook(s,c,u,'commerce');
 assert.equal(plan.opportunity.adaptedBy,g.id);assert.equal(survey.adaptedBy,undefined);
 assert.equal(availableOpportunity(s,c,by.id,'build'),undefined);
 const alt=structuredClone(s),home=town(alt,c.id);
 const crafts=createOpportunity(alt,home,'artisan',by.id);alt.campaign.day=21;
 assert.equal(availableOpportunity(alt,home,u.id,'build'),crafts);
 assert.equal(availableOpportunity(alt,home,u.id,'research').kind,'survey');
 alt.campaign.domestic.leads=[crafts];
 assert.equal(availableOpportunity(alt,home,u.id,'research').adaptedBy,g.id);
 assert.equal(assignDomestic(s,c.id,'commerce',u.id),null);beginDomesticTurn(s);
 const x=assignmentFor(s,u.id).action;
 assert.equal(x.key,'build_commerce');
 const baseline=structuredClone(s);delete baseline.campaign.domestic.leads;
 finishDomesticDay(s);finishDomesticDay(baseline);
 const used=x.assistance;
 assert.equal(used.adaptedBy,g.id);assert.equal(used.amountUsed,10);
 assert.equal(assignmentFor(baseline,u.id).action.remaining-x.remaining,10);
 assert.equal(c.gold,town(baseline,c.id).gold);
 assert.ok(validOpportunityReceipt(s,used,'build',u.id,c.id,c.owner));
 assert.ok(!validOpportunityReceipt(s,{...used,amountUsed:11},'build',u.id,c.id,c.owner));
 assert.ok(!validOpportunityReceipt(s,{...used,adaptedBy:by.id},'build',u.id,c.id,c.owner));
 assert.deepEqual(kinds(s,c.id),[]);
 c.governor=by.id;s.campaign.day++;finishDomesticDay(s);
 assert.equal(x.assistance,used);
});

test('陈群寻到蔡琰后，司马朗与司马懿的接洽进度不同，延揽不重复举荐、不绕过费用、失败或上限',()=>{
 const s=state();probe(s,'陈群','luoyang');s.campaign.day=51;
 const c=town(s,'luoyang'),u=officer(s,c.id,'司马朗'),other=officer(s,c.id,'司马懿');
 const before=serializeCampaign(s),plan=domesticOutlook(s,c,u,'talent'),normal=domesticOutlook(s,c,other,'talent');
 assert.equal(plan.work.targetId,normal.work.targetId);
 assert.equal(plan.label,'登用蔡琰');assert.equal(normal.label,plan.label);
 assert.deepEqual([plan.progress,normal.progress],[37,30]);
 assert.match(localTalentLink(s,c),/陈群&quot;,&quot;\+30/);
 assert.equal(before,serializeCampaign(s));
 const id=plan.work.targetId,key=talentKey(id,c.owner),gold=c.gold;
 assert.equal(OFFICER_BY_ID[id].name,'蔡琰');
 assert.equal(assignDomestic(s,c.id,'talent',u.id),null);
 beginDomesticTurn(s);
 assert.equal(assignmentFor(s,u.id).action.targetId,id);
 assert.equal(gold-c.gold,180);
 for(const [factor,expected] of [[0,0],[.45,12],[1,37],[1.5,53]]){
  const branch=structuredClone(s),p=branch.campaign.talent.projects[key];
  const effect=completeTalentProject(branch,assignmentFor(branch,u.id),town(branch,c.id),factor);
  assert.equal(effect.actual,expected);assert.equal(p.progress,expected);
  assert.equal(p.attempts,1);assert.equal(p.spent,180);
  if(factor<1)assert.equal(p.nextAttemptDay,branch.campaign.day+21);
  if(factor===1)assert.match(effect.details,/延揽多推进12点/);
 }
 const p=s.campaign.talent.projects[key];p.progress=projectNeed(id)-4;
 assert.equal(completeTalentProject(s,assignmentFor(s,u.id),c,1).actual,4);
 assert.equal(contactProgress(u,1).extra,12);assert.equal(contactProgress(other,1).extra,0);
});

test('折冲的两种回礼只在真实履约后进入派出城，不能靠查看、反复日结或商贸出使获取',()=>{
 const s=state(),city='luoyang',u=officer(s,city,'董昭'),other=officer(s,city,'司马朗');
 assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
 const a={officerId:u.id,faction:'cao',homeCity:city,direction:'friendship'};
 assert.deepEqual(envoyReturns(u,'friendship'),['letter','artisan']);
 assert.equal(envoyReturns(u,'commerce').length,1);
 assert.equal(diplomaticRate({...u,charm:50},'friendship'),diplomaticRate({...other,charm:100},'friendship'));
 assert.ok(diplomaticRate({...u,charm:100},'friendship')>diplomaticRate({...other,charm:100},'friendship'));
 const before=serializeCampaign(s);
 assert.equal(envoyOutlook(s,a,u).promise,'名士荐书、工匠来投');
 assert.equal(serializeCampaign(s),before);
 assert.ok(assignDiplomat(s,u.id,a.direction).applied);
 turn(s);
 const p=s.campaign.diplomacy.proposals.find(p=>p.officerId===u.id);
 assert.equal(p.status,'pending');assert.deepEqual(kinds(s,city),[]);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);assert.deepEqual(kinds(s,city),[]);
 turn(s);
 assert.deepEqual(kinds(s,city),['artisan','letter']);
 const receipts=s.campaign.activity.nodes.filter(n=>n.phase==='homecoming'&&n.result.proposalId===p.id);
 assert.equal(receipts.length,1);
 assert.deepEqual(receipts[0].result.opportunities,['letter','artisan']);
 assert.ok(localOpportunities(s,town(s,city)).every(l=>l.people.at(-1)===u.id));
});

test('通商让招徕商旅本身也产生引荐，仍须本人实际办成',()=>{
 const s=state(),city='atlas-pengcheng',c=town(s,city),u=officer(s,city,'梁习');
 const plan=domesticOutlook(s,c,u,'commerce');
 assert.equal(plan.label,'招徕商旅');assert.match(plan.benefit,/商人引荐/);
 assert.equal(assignDomestic(s,city,'commerce',u.id),null);
 // Settle this appointment in isolation. Other cities' planning and
 // cooperation draws must not decide which outcome is under test.
 for(const [key,def] of Object.entries(ACTIONS))if(def.direction==='commerce'&&key!=='merchants')c.domestic.cooldowns[key]=11;
 s.campaign.phase='executing';
 beginDomesticTurn(s);assert.deepEqual(kinds(s,city),[]);
 assert.equal(assignmentFor(s,u.id).action.key,'merchants');
 for(let i=1;i<=9;i++){s.campaign.day=i;finishDomesticDay(s);}
 assert.deepEqual(kinds(s,city),[]);
 // The isolated completion rolls are 0.015, 0.236, 0.934 and 0.992.
 for(const [seed,expected] of [[2010,1.2],[1,1],[1800,.45],[1950,0]]){
  const branch=structuredClone(s);branch.campaign.day=10;branch.campaign.domestic.seed=seed;
  finishDomesticDay(branch);
  const done=branch.campaign.activity.nodes.find(n=>n.officerId===u.id&&n.key==='merchants'&&['complete','failure'].includes(n.phase));
  assert.equal(done.result.factor,expected);
  const home=town(branch,city),effect=home.domestic.effects.find(e=>e.key==='gold'&&e.amount>0);
  assert.equal(!!effect,expected>0);
  if(effect)assert.equal(effect.untilTurn,5);
  assert.deepEqual(kinds(branch,city),expected>=1?['merchant']:[]);
  if(expected>=1)assert.deepEqual(localOpportunities(branch,home)[0].people,[u.id]);
 }
});
