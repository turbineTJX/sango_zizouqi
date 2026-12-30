import {serviceOutlook} from '../officer-reactions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {officeScenario,districtId as xun,governorId as chen,commanderId as liao} from './helpers/office-petitions.mjs';
import {newCampaign,appointGovernor,beginExecution,advanceCampaignDay,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {launchExpedition} from '../campaign-armies.mjs';
import {servingPeople} from '../serving-people.mjs';
import {officeConfirmation,respondToOffice,considerOffices} from '../office-decisions.mjs';
import {districtOptions,districtState} from '../district-governance.mjs';
import {finishDistrictDay,trackOfficeDay,reviewCareer,presentPetitions} from '../officer-career.mjs';
import {payrollDirectory} from '../payroll-view.mjs';
import {officePanel} from '../office-view.mjs';
import {superviseDay,supervisionProfile} from '../governor-supervision.mjs';
import {intelligenceWorld} from '../strategic-vision.mjs';
import {changeOfficerGrade} from '../officer-salaries.mjs';
import {plannedCombatForce} from '../ai-policy/faction-assessment.mjs';
import {rankOfficerCandidates} from '../officer-recommendation.mjs';
import {changeMerit} from '../progression.mjs';
import {CAREER_RULES as R} from '../data/design/talent-loyalty.mjs';
const town=(s,id)=>s.cities.find(c=>c.id===id);
const career=(s,id)=>s.campaign.stipends[id].career;
const reply=(s,id,choice,peer)=>{
 const confirmation=officeConfirmation(s,{id,choice,peer});
 assert.equal(confirmation.error,undefined);assert.equal(respondToOffice(s,confirmation.data),null);
};
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const delegate=s=>reply(s,xun,'district','chenliu');
const loyalty=(s,id)=>s.campaign.domestic.loyalty[id];
const profile=(s,city)=>supervisionProfile(s,town(s,city),null,{key:'fair'});
const turn=s=>{assert.equal(beginExecution(s),null);for(let i=0;i<10;i++)advanceCampaignDay(s);};

test('有资历和实绩才请命，同一方同类尚在办理时不排第二人',()=>{
 const s=newCampaign(81),o=servingPeople(s).get(liao),r=s.campaign.talent.records[liao],queue=new Map();
 changeMerit(o.unit,R.officeMerit-1);
 const check=open=>reviewCareer(s,o,r,()=>{},queue,open);
 s.campaign.day=180;check();assert.equal(queue.size,0);
 changeMerit(o.unit,1);s.campaign.day=170;check();assert.equal(queue.size,0);
 s.campaign.day=180;check(new Set(['cao:command']));assert.equal(queue.size,0);
 check();presentPetitions(s,queue,()=>{});assert.equal(career(s,liao).request.kind,'command');
});
test('军师、纸面命令、不足三千人均不计。实领两队行军十天才兑现',()=>{
 const s=officeScenario();
 assert.equal(changeOfficerGrade(s,liao,5),null);
 assert.equal(launchExpedition(s,{cityId:'xuchang',officerIds:[liao,'dun'],leader:liao,advisor:'dun',target:'ye',policy:'auto'}),null);
 const copy=reload(s),o=servingPeople(copy).get(liao),a=o.army;
 trackOfficeDay(copy,o,new Map());assert.equal(career(copy,liao).led,0);
 a.travel={};a.leader='dun';a.advisor=liao;trackOfficeDay(copy,o,new Map());assert.equal(career(copy,liao).led,0);
 a.leader=liao;for(const u of a.units)u.troops=1100;
 trackOfficeDay(copy,o,new Map());assert.equal(career(copy,liao).led,0);
 turn(s);assert.equal(career(s,liao).led,R.commandDays);assert.equal(career(s,liao).request,null);
 assert.equal(s.campaign.talent.reports.filter(p=>p.code==='career-met'&&p.personId===liao).length,1);reload(s);
});
test('调阶不替代太守任职，卸任中断，复任后重新计三旬，同一席位不再反复请命',()=>{
 const s=officeScenario();reply(s,chen,'governor');
 assert.equal(town(s,'chenliu').governor,chen);assert.equal(loyalty(s,chen),81);
 const o=servingPeople(s).get(chen),home=town(s,'chenliu'),days=n=>{
  for(let i=0;i<n;i++)trackOfficeDay(s,o,new Map([[chen,home]]));
 };
 days(29);assert.equal(career(s,chen).request.progress,29);
 assert.equal(appointGovernor(s,home.id,null),null);assert.equal(loyalty(s,chen),74);days(1);assert.equal(career(s,chen).request.progress,0);
 reply(s,chen,'governor');days(30);s.campaign.day=260;
 reviewCareer(s,o,s.campaign.talent.records[chen],()=>{},new Map());
 assert.ok(career(s,chen).governed);assert.equal(career(s,chen).request,null);assert.equal(loyalty(s,chen),74+serviceOutlook(s,chen,o.faction,'fulfilled').delta);
});
test('都督将督办分给邻城。两边各取一人，原有审批和资源不被搬走，收权后恢复',()=>{
 const s=officeScenario(),home=town(s,'xuchang'),peer=town(s,'chenliu'),gold=home.gold,grain=peer.grain,before=profile(s,home.id);
 const pre=serializeCampaign(s),panel=officePanel(s,xun);
 assert.match(panel.body,/陈留/);assert.equal(serializeCampaign(s),pre);
 assert.equal(districtOptions(s,home,xun).length,1);assert.equal(profile(s,peer.id),null);
 delegate(s);assert.equal(profile(s,home.id).points,Math.round(before.points*R.homeShare));
 assert.equal(profile(s,peer.id).points,Math.round(before.points*R.peerShare));
 assert.equal(home.gold,gold);assert.equal(peer.grain,grain);assert.equal(peer.governor,null);assert.equal(peer.domestic.approvalGovernor,null);
 const work={key:'fair'},a={officerId:'jin',action:work};
 superviseDay(s,peer,a);assert.equal(work.supervision[0].officerId,xun);
 reply(s,chen,'governor');const local=profile(s,peer.id);
 assert.equal(local.officerId,chen);superviseDay(s,peer,a);
 assert.equal(work.supervision.reduce((n,r)=>n+r.days,0),2);
 assert.ok(appointGovernor(s,home.id,null));assert.equal(home.governor,xun);
 reply(s,xun,'recall');assert.equal(loyalty(s,xun),81-R.recallLoss);
 assert.deepEqual(profile(s,home.id),before);assert.deepEqual(profile(s,peer.id),local);
 assert.equal(home.governor,xun);assert.equal(career(s,xun).request,null);
 assert.ok(officeConfirmation(s,{id:xun,choice:'recall'}).error);reload(s);
});
test('都督受围暂停，解围接续，失城解除不误扣忠诚',()=>{
 const s=officeScenario();delegate(s);const d=s.campaign.districts[0];
 const day=()=>finishDistrictDay(s,()=>{});
 s.campaign.battles.push({kind:'siege',cityId:'chenliu',settled:false});
 assert.equal(districtState(s,d),'paused');day();assert.equal(career(s,xun).request.progress,0);assert.equal(profile(s,'chenliu'),null);
 s.campaign.battles.pop();day();assert.equal(career(s,xun).request.progress,1);
 town(s,'chenliu').owner='yuan';day();assert.equal(s.campaign.districts.length,0);assert.equal(loyalty(s,xun),81);
 assert.equal(career(s,xun).request,null);
});
test('都督任满九十个有效日后归还督办，下一旬只兑现一次，存档不丢任期',()=>{
 let s=officeScenario();delegate(s);
 for(let i=1;i<=90;i++){
  s.campaign.day=200+i;s.turn=Math.ceil(s.campaign.day/10);
  finishDistrictDay(s,()=>{});
  if(i===30){s.campaign.day++;s.turn++;s.campaign.domestic.lastFinishedDay=s.campaign.talent.lastDay=230;s=reload(s);}
 }
 assert.equal(s.campaign.districts.length,0);assert.equal(profile(s,'chenliu'),null);
 const o=servingPeople(s).get(xun),expected=loyalty(s,xun)+serviceOutlook(s,xun,'cao','fulfilled').delta;s.campaign.day=300;
 for(let i=0;i<2;i++)reviewCareer(s,o,s.campaign.talent.records[xun],()=>{},new Map());
 assert.equal(loyalty(s,xun),expected);assert.ok(career(s,xun).commissioned);assert.equal(career(s,xun).request,null);
});
test('任命复核身份、阶段和原有太守。婉拒总损失封顶，不能靠重复点选扣忠诚',()=>{
 const s=officeScenario(),q=officeConfirmation(s,{id:chen,choice:'governor'});
 assert.equal(appointGovernor(s,'chenliu','jin'),null);assert.ok(respondToOffice(s,q.data));
 assert.equal(town(s,'chenliu').governor,'jin');
 assert.ok(officeConfirmation(s,{id:xun,choice:'district',peer:'ye'}).error);
 s.campaign.phase='executing';assert.ok(officeConfirmation(s,{id:xun,choice:'decline'}).error);
 s.campaign.phase='planning';s.campaign.allAI=true;
 assert.ok(officeConfirmation(s,{id:chen,choice:'decline'}).error);
 s.campaign.allAI=false;career(s,chen).request.loss=14;
 const no=officeConfirmation(s,{id:chen,choice:'decline'}).data;
 assert.equal(respondToOffice(s,no),null);assert.equal(loyalty(s,chen),79);
 assert.ok(respondToOffice(s,no));assert.equal(loyalty(s,chen),79);
});
test('自动筹划与手选共用任职入口，领军请命只给本方出征与军团长推荐加分',()=>{
 const s=officeScenario(),people=servingPeople(s),u=people.get(liao).unit,city=town(s,'chenliu'),q=career(s,liao).request;
 const score=role=>rankOfficerCandidates(s,[u],{task:'role',role,city:'xuchang'})[0].recommendation.score;
 const lead=score('leader'),advice=score('advisor');career(s,liao).request=null;
 assert.equal(lead-score('leader'),R.officeBonus);assert.equal(advice,score('advisor'));career(s,liao).request=q;
 considerOffices(s,city,[people.get(chen).unit]);assert.equal(city.governor,null);
 s.campaign.allAI=true;considerOffices(s,city,[people.get(chen).unit]);assert.equal(city.governor,chen);
});
test('同一支军团选将，实力接近时请命有用，差距大时仍由更强者统兵',()=>{
 const s=officeScenario(),home=town(s,'xuchang'),people=servingPeople(s);
 const zhang=people.get(liao).unit,cao=people.get('cao').unit,petition=career(s,liao).request;
 const forecast=()=>plannedCombatForce(s,home,[cao,zhang]);
 const score=task=>rankOfficerCandidates(s,[zhang],{task,city:home.id})[0].recommendation.score;
 // The opening lord's score is nine points higher. Narrow that lead to five
 // for both sides of the comparison while keeping the rest of the army fixed.
 assert.equal(forecast().leader,cao.id);
 cao.leadership-=4;
 const before=serializeCampaign(s),withClaim=forecast(),draft=score('draft'),expedition=score('expedition');
 assert.equal(withClaim.leader,liao);assert.equal(serializeCampaign(s),before);
 career(s,liao).request=null;
 const plain=forecast();assert.equal(plain.leader,cao.id);assert.equal(plain.advisor,withClaim.advisor);
 assert.equal(draft-score('draft'),R.officeBonus);assert.equal(expedition-score('expedition'),R.officeBonus);
 career(s,liao).request=petition;assert.equal(serializeCampaign(s),before);
});
test('请领军久候期间闲置和欠薪不重复扣，实领时免扣，仍未履职满半年撤回',()=>{
 const s=officeScenario(),o=servingPeople(s).get(liao),r=s.campaign.talent.records[liao],pay=s.campaign.stipends[liao];
 const check=day=>{s.campaign.day=day;reviewCareer(s,o,r,()=>{},new Map());};
 r.workedDays=0;check(240);assert.equal(pay.career.request.loss,0);
 r.workedDays=30;pay.arrears=45;check(250);assert.equal(pay.career.request.loss,0);
 pay.arrears=0;check(260);assert.equal(pay.career.request.loss,4);
 const field={leader:liao,units:[o.unit],travel:{}};check(270);assert.equal(pay.career.request.loss,4);
 s.campaign.day=290;reviewCareer(s,{...o,army:field},r,()=>{},new Map());
 assert.equal(pay.career.request.loss,4);check(320);assert.equal(pay.career.request.loss,8);
 check(360);assert.equal(pay.career.request,null);assert.equal(pay.career.restUntil,540);assert.equal(loyalty(s,liao),73);
});
test('电脑只在邻城有督办需求且抵得过本城损失时授予都督',()=>{
 const s=officeScenario(),home=town(s,'xuchang'),jobs=s.campaign.domestic.assignments;
 s.campaign.allAI=true;considerOffices(s,home,[]);assert.equal(s.campaign.districts.length,0);
 jobs.push({cityId:'xuchang',officerId:'dun',direction:'commerce'});
 considerOffices(s,home,[]);assert.equal(s.campaign.districts.length,0);
 jobs.push({cityId:'chenliu',officerId:'jin',direction:'commerce'});
 considerOffices(s,home,[]);assert.equal(s.campaign.districts.length,1);
 assert.equal(s.campaign.districts[0].peer,'chenliu');assert.equal(s.campaign.districts[0].id,xun);
 considerOffices(s,home,[]);assert.equal(s.campaign.districts.length,1);
});
test('名册只列本方请命，隐藏都督任命，拒绝重叠辖区、伪造进度和旧存档',()=>{
 const s=officeScenario();delegate(s);
 assert.match(payrollDirectory(s,{query:'请督两城'}),/荀彧/);
 const rival=intelligenceWorld(s,'yuan');assert.equal(rival.campaign.stipends[xun],undefined);assert.deepEqual(rival.campaign.districts,[]);
 const raw=serializeCampaign(s);assert.equal(serializeCampaign(reload(s)),raw);
 for(const damage of [v=>v.campaign.districts.push({...v.campaign.districts[0]}),v=>v.campaign.districts[0].peer='ye',v=>career(v,xun).request.progress=64,v=>career(v,liao).led=100,v=>delete v.campaign.districts]){
  const v=JSON.parse(raw);damage(v);assert.throws(()=>validateCampaign(v),/都督|任职诉求/);
 }
 const stale=JSON.parse(raw);stale.campaign.version=78;assert.throws(()=>validateCampaign(stale),/版本不兼容/);
});
