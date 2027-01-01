import assert from 'node:assert/strict';
import test from 'node:test';
import {afterGanNingDefects} from './helpers/guandu-defection.mjs';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {balanceOfPower,levyPartner,balanceOutlook,recentTruce} from '../diplomatic-balance.mjs';
import {diplomaticCandidates,diplomaticOpening,clauseError,reviewFinalProposal,
 diplomaticOfficerCandidates,setDiplomaticGoal,approveDiplomaticProposal,evaluateDiplomaticProposal} from '../diplomatic-proposals.mjs';
import {advanceDiplomacy,validateDiplomacy,signProposal} from '../diplomacy.mjs';
import {diplomaticProtection,militaryAidRestricted,factionsHostile} from '../diplomacy-relations.mjs';
import {servingPeople} from '../serving-people.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {payrollDirectory,officerPayrollMarkup} from '../payroll-view.mjs';
import {changeOfficerGrade,settleStipends,setHireGrade,gradeSalary} from '../officer-salaries.mjs';
import {reviewCareer,presentPetitions} from '../officer-career.mjs';
import {retainPaidStaff} from '../personnel-budget.mjs';
import {CAREER_RULES as R} from '../data/design/talent-loyalty.mjs';
import {changeMerit} from '../progression.mjs';
import {talentRandom} from '../talent-search.mjs';
import {factionLord,persuasionEligibility,talentEligibility} from '../talent-core.mjs';
import {setRelationshipType} from '../relationships.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';

const red=()=>newCampaign(417,'red-cliffs-208','sunquan');
const changban=()=>newCampaign(417,'changban-208','sunquan');
function draft(s,goal,other){
 const faction=s.campaign.playerFaction,direction='negotiation';
 assert.equal(setDiplomaticGoal(s,goal,other),null);
 for(const o of diplomaticOfficerCandidates(s,faction,direction)){
  const a={faction,officerId:o.unit.id,homeCity:o.location,direction};
  const option=diplomaticCandidates(s,a).find(c=>c.goal===goal&&c.other===other);
  if(!option)continue;
  const r=diplomaticOpening(s,a,option);
  if(!r.error&&r.proposal)return r.proposal;
 }
}
function sign(s,p){
 assert.ok(p);
 const d=s.campaign.diplomacy;d.nextId++;d.proposals.push(p);reviewFinalProposal(s,p);
 assert.equal(approveDiplomaticProposal(s,p.id,p.version,{faction:p.factions[1],automatic:true}),null);
 assert.equal(p.status,'pending');
 assert.equal(approveDiplomaticProposal(s,p.id,p.version),null);
 signProposal(s,p);assert.equal(p.status,'signed');validateDiplomacy(s);
}
function settle(s,day){
 s.campaign.day=day;s.campaign.phase='executing';s.turn=Math.ceil(day/10);
 advanceDiplomacy(s);validateDiplomacy(s);
}

test('赤壁年初曹操不足四成主城，长坂后合纵按已知主城与共同边境判断',()=>{
 const early=balanceOfPower(red(),'sunquan');
 assert.equal(early.counts.get('cao'),19);
 assert.equal(early.total,49);
 assert.equal(early.leader,null);
 const s=changban(),before=serializeCampaign(s);
 assert.equal(balanceOfPower(s,'sunquan').leader,'cao');
 assert.equal(levyPartner(s,'cao','sunquan'),null);
 assert.equal(levyPartner(s,'force-2','force-32'),null,'相同主城数不分摊助饷');
 assert.equal(balanceOfPower(newCampaign(519,'guandu-200'),'cao').leader,null);
 assert.match(balanceOutlook(s,'sunquan','force-2','balance'),/曹操占22座主城.*刘备.*我方出400金/);
 assert.equal(serializeCampaign(s),before);
 const preview=balanceOutlook(s,'sunquan','force-2','balance');
 const hidden=s.cities.find(c=>c.owner==='cao'&&!intelligenceWorld(s,'sunquan').cities.find(x=>x.id===c.id).units.length);
 hidden.gold+=100000;hidden.manpower+=10000;
 assert.equal(balanceOutlook(s,'sunquan','force-2','balance'),preview);
});
test('合纵先冻结真金，支付后双方限援，90天后解约，180天内不能再领一笔',()=>{
 const s=changban(),p=draft(s,'balance','force-2'),start=s.campaign.day;
 assert.ok(p);assert.ok(p.factions.every(f=>evaluateDiplomaticProposal(s,p,f).approve));
 const [from,to]=p.factions.map(f=>s.cities.find(c=>c.id===p.sites[f]));
 const a=from.gold,b=to.gold;
 const wrong=structuredClone(p);wrong.clauses[0].amount=5;
 assert.match(clauseError(s,wrong),/助饷/);
 from.gold=1400;assert.match(clauseError(s,p),/助饷|不足/);from.gold=a;
 sign(s,p);assert.equal(from.gold,a-400);assert.equal(to.gold,b);
 assert.ok(!diplomaticProtection(s,...p.factions));
 settle(s,start+1);assert.equal(to.gold,b+400);
 for(const f of p.factions)assert.ok(militaryAidRestricted(s,f,'cao'));
 assert.ok(diplomaticProtection(s,...p.factions));
 settle(s,start+90);assert.ok(militaryAidRestricted(s,'sunquan','cao'));
 settle(s,start+91);assert.equal(p.status,'completed');assert.equal(to.gold,b+400);
 assert.equal(levyPartner(s,...p.factions),null);
 s.campaign.day=start+179;assert.equal(levyPartner(s,...p.factions),null);
 s.campaign.day=start+180;assert.ok(levyPartner(s,...p.factions));
});
test('合纵未成的两家暂缓再谈，其他伙伴可以接洽，第三方看不到这轮交涉',()=>{
 const s=changban(),p=draft(s,'balance','force-2');
 const partner=levyPartner(s,'sunquan','force-32');assert.ok(partner);
 p.status='rejected';s.campaign.diplomacy.proposals.push(p);
 s.campaign.day=p.createdDay+89;
 assert.equal(levyPartner(s,...p.factions),null);
 assert.equal(levyPartner(s,p.factions[1],p.factions[0]),null);
 assert.deepEqual(levyPartner(s,'sunquan','force-32'),partner);
 s.campaign.day++;assert.ok(levyPartner(s,...p.factions));
});
test('两强对峙，300金买30天，不能续成永久休战',()=>{
 const s=newCampaign(81),p=draft(s,'peace','yuan');
 assert.ok(balanceOfPower(s,'cao').duel);assert.match(balanceOutlook(s,'cao','yuan','peace'),/300金.*30天/);
 assert.equal(p.clauses[0].amount,300);assert.equal(p.clauses[1].duration,30);
 assert.equal(evaluateDiplomaticProposal(s,p,'cao').approve,false,'无压力不主动花钱');
 const receiver=s.cities.find(c=>c.id===p.sites.yuan),gold=receiver.gold;
 sign(s,p);assert.ok(factionsHostile(s,'cao','yuan'));
 settle(s,2);assert.equal(receiver.gold,gold+300);assert.ok(diplomaticProtection(s,'cao','yuan'));
 s.campaign.phase='planning';assert.equal(draft(s,'renew','yuan'),undefined);
 settle(s,32);assert.ok(!diplomaticProtection(s,'cao','yuan'));assert.ok(recentTruce(s,'cao','yuan'));
 s.campaign.diplomacy.wars['cao:yuan'].active=true;s.campaign.phase='planning';
 assert.equal(draft(s,'peace','yuan'),undefined);
 s.campaign.day=121;assert.ok(draft(s,'peace','yuan'));
});

function fixture(){
 const s=newCampaign(81),id='liao',o=servingPeople(s).get(id),city=s.cities.find(c=>c.id===o.location);
 const pay=s.campaign.stipends[id],work=s.campaign.talent.records[id],notes=[];
 s.campaign.domestic.loyalty[id]=77;work.workedDays=90;
 const review=day=>{
  s.campaign.day=day;s.turn=Math.ceil(day/10);const q=new Map();
  const post=(_s,code)=>notes.push(code);
  reviewCareer(s,o,work,post,q);presentPetitions(s,q,post);
 };
 return {s,o,id,city,pay,work,review,notes};
}
test('一旬每方只受理一份新诉求，闲置求任不能靠放进名单或升阶满足',()=>{
 const {s,o,id,pay,work,review}=fixture();
 s.campaign.day=180;work.workedDays=0;work.idleDays=90;
 const q=new Map(),messages=[];
 for(const who of [o,servingPeople(s).get('jia')]){
  const w=s.campaign.talent.records[who.unit.id];w.workedDays=0;w.idleDays=90;
  reviewCareer(s,who,w,()=>assert.fail(),q);
 }
 presentPetitions(s,q,(_s,code)=>messages.push(code));
 assert.deepEqual(messages,['career-request']);assert.equal(pay.career.request.kind,'post');
 assert.equal(changeOfficerGrade(s,id,5),null);review(240);
 assert.equal(s.campaign.domestic.loyalty[id],77,'不重复扣闲置忠诚');
 work.workedDays=29;review(270);assert.ok(pay.career.request);
 work.workedDays=30;review(280);assert.equal(pay.career.request,null);assert.equal(s.campaign.domestic.loyalty[id],84);
});
test('长期无功求历练，立新功才满足。怨气有上限，欠俸不重复惩罚',()=>{
 const {s,o,id,pay,review}=fixture();
 review(100);assert.equal(pay.career.request.kind,'growth');
 review(140);assert.equal(s.campaign.domestic.loyalty[id],77);
 review(160);assert.equal(s.campaign.domestic.loyalty[id],73);
 pay.arrears=90;review(180);assert.equal(s.campaign.domestic.loyalty[id],73);pay.arrears=0;
 for(let d=210;d<=390;d+=30)review(d);
 assert.equal(s.campaign.domestic.loyalty[id],77-R.maximumLoss);
 changeMerit(o.unit,29);review(400);assert.equal(pay.career.request.progress,29);
 changeMerit(o.unit,1);review(410);assert.equal(pay.career.request,null);
 review(420);assert.equal(pay.career.request,null);
});
test('请功核对实发新俸，调阶不立即加忠诚，履约不重复奖励，换主重算',()=>{
 const {s,o,id,city,pay,review}=fixture();
 changeMerit(o.unit,R.firstMerit);review(90);assert.equal(pay.career.request,null);
 review(100);assert.equal(pay.career.request.target,4);assert.equal(changeOfficerGrade(s,id,4),null);
 review(110);assert.equal(s.campaign.domestic.loyalty[id],77);assert.ok(pay.career.request);
 review(120);settleStipends(s,city,100000);
 review(130);assert.equal(pay.career.request,null);assert.equal(s.campaign.domestic.loyalty[id],85);
 review(140);assert.equal(s.campaign.domestic.loyalty[id],85);
 const earned=pay.career.peak;
 setHireGrade(s,id,'yuan',4);assert.equal(s.campaign.stipends[id].career.base,earned);
});
test('玩家与电脑守同一薪册，电脑须在旬初且有余金才替本方晋阶',()=>{
 const {s,o,id,city,pay,review}=fixture();changeMerit(o.unit,R.firstMerit);review(100);
 s.campaign.day=101;s.turn=11;city.gold=9000;
 retainPaidStaff(s);assert.equal(pay.grade,3);
 s.campaign.allAI=true;s.campaign.phase='executing';retainPaidStaff(s);assert.equal(pay.grade,3);
 s.campaign.phase='planning';city.gold=1;retainPaidStaff(s);assert.equal(pay.grade,3);
 city.gold=9000;retainPaidStaff(s);assert.equal(pay.grade,4);assert.ok(gradeSalary(pay.grade)>gradeSalary(3));
});
test('苏飞久候时二阶待遇影响劝说，预览看不到对方诉求，也不能绕过忠诚门槛',()=>{
 const s=afterGanNingDefects(),id='person-355',city='town-27',f='sunce';
 // Match full staffing so that the improved grade is the deciding factor.
 s.campaign.talent.demands[f].demand=[...servingPeople(s).values()].filter(o=>o.faction===f).length;
 s.campaign.day=160;s.campaign.domestic.loyalty[id]=67;
 observeFixtureCity(s,'town-28',f,100);
 assert.equal(setRelationshipType(s,id,factionLord(s,'force-7'),'friendly',69),null);
 const check=()=>talentEligibility(s,id,f,city,'persuade'),preview=()=>persuasionEligibility(s,id,f,city);
 const before=preview();assert.equal(before.ok,true);assert.equal(check().reason,'difference');
 const q=s.campaign.stipends[id].career.request={kind:'rank',opened:110,target:2};
 assert.equal(check().reason,'difference','仍在宽限期内');
 q.opened=100;q.target=3;assert.equal(check().reason,'difference','二阶低于诉求');
 q.target=2;assert.deepEqual(preview(),before);assert.equal(check().transferPath,'friend');
 s.campaign.domestic.loyalty[id]=70;assert.equal(check().reason,'loyal');
});
test('个人诉求只进本方薪册。当前存档可续行，缺失履历的旧档与损坏诉求被拒绝',()=>{
 const s=red(),id='person-246',pay=s.campaign.stipends[id];
 const o=servingPeople(s).get(id),queue=new Map();
 s.campaign.day=100;changeMerit(o.unit,R.firstMerit);
 reviewCareer(s,o,s.campaign.talent.records[id],()=>{},queue);presentPetitions(s,queue,()=>{});
 const q=pay.career.request;assert.equal(q.target,5);
 s.campaign.day=101;s.turn=11;s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=100;
 const raw=serializeCampaign(s);
 assert.match(payrollDirectory(s,{query:'求晋阶'}),/周瑜/);
 assert.match(officerPayrollMarkup(s,id),/求晋阶/);
 assert.equal(intelligenceWorld(s,'cao').campaign.stipends[id],undefined);
 assert.equal(serializeCampaign(s),raw);
 const copy=JSON.parse(raw);validateCampaign(copy);assert.equal(serializeCampaign(copy),raw);
 assert.equal(talentRandom(copy),talentRandom(s));
 q.target=4;assert.throws(()=>validateCampaign(JSON.parse(serializeCampaign(s))),/任职诉求/);q.target=5;
 q.loss=50;assert.throws(()=>validateCampaign(JSON.parse(serializeCampaign(s))),/任职诉求/);
 delete pay.career;assert.throws(()=>validateCampaign(JSON.parse(serializeCampaign(s))),/任职诉求/);
 copy.campaign.version=76;assert.throws(()=>validateCampaign(copy),/版本不兼容/);
});
