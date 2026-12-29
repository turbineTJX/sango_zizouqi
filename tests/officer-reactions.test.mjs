import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_BY_ID,withOfficerLibrary} from '../officer-catalog.mjs';
import {emptyOfficerLibrary,officerEdit} from '../officer-library-data.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {setRelationshipType,relationshipScore,relationshipKey} from '../relationships.mjs';
import {loyaltyAction,serviceOutlook,settleService,relationshipOutlook,relationshipDelta,socialGain} from '../officer-reactions.mjs';
import {actionChance} from '../domestic-candidates.mjs';
import {growCooperationRelationship} from '../domestic-cooperation.mjs';
import {officerPayrollMarkup} from '../payroll-view.mjs';
import {ACTIONS} from '../domestic-designs.mjs';
import {reviewCareer} from '../officer-career.mjs';
import {servingPeople} from '../serving-people.mjs';

function officers(settings,run){
 const rows=Object.entries(settings).map(([id,traits])=>({...officerEdit(OFFICER_BY_ID[id]),strategyTraits:{initiative:50,han:50,attachment:50,...traits}}));
 return withOfficerLibrary({...emptyOfficerLibrary(),officers:rows},run);
}
const restored=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function outlook(person,ruler={},score=50){
 return officers({liao:person,cao:ruler},()=>{
  const s=newCampaign(417),city=s.cities.find(c=>c.id==='xuchang');
  assert.equal(setRelationshipType(s,'liao','cao',score>59?'liked':'ordinary',score),null);
  return {
   idle:serviceOutlook(s,'liao','cao','idle'),
   reward:serviceOutlook(s,'liao','cao','fulfilled').delta,
   comfort:loyaltyAction(s,'liao','cao','reassure',15),
   chance:actionChance(s,city,OFFICER_BY_ID.jia,ACTIONS.reassure,OFFICER_BY_ID.liao),
   plot:loyaltyAction(s,'liao','cao','disaffect',12)
  };
 });
}
test('进取使闲置更易失忠、损失更大。给实职更有回报，安抚较难打动',()=>{
 const low=outlook({initiative:0}),high=outlook({initiative:100});
 assert.deepEqual(low.idle,{chance:70,delta:-4});
 assert.deepEqual(high.idle,{chance:90,delta:-6});
 assert.ok(high.reward>low.reward);
 assert.ok(high.chance<low.chance&&high.comfort.amount<low.comfort.amount);
});
test('尊汉比较现任主君，任一方中立即无加成。重情和深交使离间更难、减幅更小',()=>{
 const loyal={han:100},opposed={han:0};
 const same=outlook(loyal,loyal),other=outlook(loyal,opposed);
 assert.deepEqual(outlook(loyal),outlook(opposed));
 assert.deepEqual(outlook(opposed,opposed),same);
 assert.ok(same.plot.chanceBonus<other.plot.chanceBonus&&same.plot.amount<other.plot.amount);
 assert.ok(same.comfort.amount>other.comfort.amount);
 const cold=outlook({attachment:0},{},79),warm=outlook({attachment:100},{},79);
 assert.ok(warm.plot.chanceBonus<cold.plot.chanceBonus&&warm.plot.amount<cold.plot.amount);
 assert.ok(warm.idle.chance<cold.idle.chance&&warm.idle.delta>cold.idle.delta);
});
test('交情双向对称。志趣相投有利合作，立场冲突加深嫌隙，重情放大恩怨',()=>{
 const compare=(a,b)=>officers({jia:a,dun:b},()=>{
  const result=(x,y)=>[relationshipOutlook(x,y,'cooperation',3),relationshipDelta({seed:9},x,y,'cooperation',3,1)];
  assert.deepEqual(result('jia','dun'),result('dun','jia'));
  return {gain:relationshipOutlook('jia','dun','incident',10),loss:relationshipOutlook('jia','dun','incident',-10)};
 });
 for(const key of ['initiative','han']){
  const same=compare({[key]:100},{[key]:100}),different=compare({[key]:100},{[key]:0});
  assert.ok(same.gain.chance>different.gain.chance&&same.gain.delta>different.gain.delta);
  assert.ok(same.loss.chance<different.loss.chance&&same.loss.delta>different.loss.delta);
 }
 const warm=compare({attachment:100},{attachment:100}),cold=compare({attachment:0},{attachment:0});
 assert.ok(warm.loss.chance>cold.loss.chance&&warm.loss.delta<cold.loss.delta);
 assert.ok(warm.gain.chance>cold.gain.chance&&warm.gain.delta>cold.gain.delta);
});
test('协作未增交情也占用本旬机会，接洽最多到65，日常接触不能和解或自行结义',()=>{
 const s=newCampaign(12),a=OFFICER_BY_ID.jia,b=OFFICER_BY_ID.dun;
 const reset=(type,value)=>assert.equal(setRelationshipType(s,a.id,b.id,type,value),null);
 const score=()=>relationshipScore(a.id,b.id,s.relationshipScores,s.relationshipTypes);
 let misses=0,gains=0;
 for(let i=1;i<=100;i++){
  reset('ordinary',50);
  const n=growCooperationRelationship(s,a,b,i);
  if(n)gains++;else misses++;
  assert.equal(s.campaign.domestic.cooperationGrowth[relationshipKey(a.id,b.id)],i);
  assert.equal(growCooperationRelationship(s,b,a,i),0);assert.equal(score(),50+n);
 }
 assert.ok(misses>0&&gains>0);
 reset('friendly',64);
 for(let i=0;i<20;i++)socialGain(s,a.id,b.id,'contact',1,i);
 assert.equal(score(),65);
 reset('liked',78);
 for(let i=101;i<=120;i++)growCooperationRelationship(s,a,b,i);
 assert.equal(score(),79);
 reset('disliked',20);
 assert.equal(growCooperationRelationship(s,a,b,121),0);
 assert.equal(socialGain(s,a.id,b.id,'contact',1,1),0);assert.equal(score(),20);
});
test('本方能预估，读档沿用编辑后的三维和同一结果，不推进其他随机序列',()=>{
 officers({liao:{initiative:100,han:0,attachment:0},cao:{han:100}},()=>{
  const s=newCampaign(137),id='liao',before=serializeCampaign(s);
  const {chance,delta}=serviceOutlook(s,id,'cao','idle');
  assert.ok(officerPayrollMarkup(s,id).includes('闲置满90天</td><td class="numeric">'+chance+'%</td><td class="numeric">'+delta));
  for(const lord of ['cao','shao'])assert.doesNotMatch(officerPayrollMarkup(s,lord),/忠诚变化/);
  assert.equal(serializeCampaign(s),before);
  const copy=restored(s);
  for(const state of [s,copy]){
   const d=state.campaign.domestic,seed=d.seed;
   for(let i=1;i<=12;i++){
    state.campaign.day=i*30;
    settleService(state,id,'cao','idle');
   }
   assert.ok(d.loyalty[id]<85);assert.equal(d.seed,seed);
  }
  assert.equal(serializeCampaign(s),serializeCampaign(copy));
 });
});
test('久候未扣也要等下个月，不能每旬重抽。足额领俸最多到95，兑现不能超过100',()=>{
 const s=newCampaign(81),id='liao',d=s.campaign.domestic,work=s.campaign.talent.records[id];
 const o=servingPeople(s).get(id),pay=s.campaign.stipends[id];
 work.workedDays=90;
 const check=day=>{s.campaign.day=day;s.turn=day/10;reviewCareer(s,o,work,()=>{},new Map());};
 const q=pay.career.request={kind:'growth',opened:100,start:pay.career.peak,target:0,progress:0,loss:0,lastLoss:100};
 for(let seed=1;seed<100;seed++){
  s.seed=seed;d.loyalty[id]=85;q.loss=0;q.lastLoss=100;check(160);
  if(!q.loss)break;
 }
 assert.equal(q.loss,0);assert.equal(q.lastLoss,160);
 check(170);check(180);assert.equal(q.lastLoss,160);assert.equal(d.loyalty[id],85);
 s.campaign.day=181;s.turn=19;s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=180;
 assert.equal(restored(s).campaign.stipends[id].career.request.lastLoss,160);
 check(190);assert.equal(q.lastLoss,190);
 d.loyalty[id]=94;
 for(let day=210;day<=480;day+=30){s.campaign.day=day;settleService(s,id,o.faction,'duty');}
 assert.equal(d.loyalty[id],95);
 d.loyalty[id]=99;assert.equal(settleService(s,id,o.faction,'fulfilled'),1);
 assert.equal(settleService(s,id,o.faction,'duty'),0);assert.equal(d.loyalty[id],100);
});
