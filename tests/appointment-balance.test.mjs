import assert from 'node:assert/strict';
import test from 'node:test';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {ACTIONS,assignDomestic,beginDomesticTurn,finishDomesticDay,setDomesticAutoApprove} from '../domestic.mjs';
import {cooperationProfile,pairFactor} from '../domestic-cooperation.mjs';
import {cityPersonnel} from '../city-personnel.mjs';
import {cityWorkRemaining} from '../economy.mjs';
import {fillFactionAppointments} from '../faction-affairs.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {createOpportunity,envoyIntroduction,validOpportunityReceipt,useOpportunity} from '../city-opportunities.mjs';

function fixture(scenario='guandu-200',faction='cao',id='xuchang',seed=203){
 const s=newCampaign(seed,scenario,faction),c=s.cities.find(t=>t.id===id);
 setDomesticAutoApprove(s,true);
 const roster=cityPersonnel(s,id).map(o=>o.unit);
 const who=name=>roster.find(u=>u.name===name);
 const post=(dir,...names)=>names.forEach(name=>assert.equal(assignDomestic(s,id,dir,who(name).id),null));
 return {s,c,who,post,roster};
}

test('实际名册按同一主属性、交情和环形相性分档，预览不写入配对',()=>{
 const {s,c,who}=fixture(),actor=who('荀彧'),helper=who('郭嘉');
 const before=serializeCampaign(s);
 const rate=(a,b)=>pairFactor(cooperationProfile(s,a,b,ACTIONS.fair));
 assert.equal(rate(actor,helper),5);
 assert.equal(rate(helper,actor),5);
 assert.equal(rate(actor,{...helper,politics:79}),3);
 assert.equal(rate(actor,{...helper,politics:59}),1);
 assert.equal(rate(actor,{...helper,compatibility:null}),1);
 assert.equal(rate(actor,who('陈群')),1);
 assert.equal(rate(actor,{...helper,force:0,charm:0,intellect:0,leadership:0}),5);
 const html=campaignRosterMarkup(s,{personnel:{city:c.id}},{city:c.id,direction:'commerce',task:'domestic',selected:[actor.id]});
 assert.match(html,/同岗协作预估/);assert.match(html,/本次按5倍计算/);
 assert.equal(serializeCampaign(s),before);
});

test('同样一级市场，实际入库三倍及五倍，额外额度只给本次且不重复计入督办',()=>{
 for(const [worker,helper,factor] of [['曹操','夏侯惇',3],['荀彧','郭嘉',5]]){
  const {s,c,post}=fixture();
  // Make operating the existing market the only commercial task in this mechanism test.
  for(const [id,def] of Object.entries(ACTIONS))if(def.direction==='commerce'&&id!=='fair')c.domestic.cooldowns[id]=10000;
  post('commerce',worker,helper);
  // Isolate this market's actual settlement from other cities' staffing
  // and their draws on the national domestic random stream.
  s.campaign.phase='executing';beginDomesticTurn(s);
  const gold=c.gold;
  for(let i=1;i<=10;i++){s.campaign.day=i;finishDomesticDay(s);}
  const r=s.campaign.domestic.cooperation[c.id+':commerce'];
  assert.equal(r.before,225);assert.equal(r.after,225*factor);
  assert.equal(r.actual,r.after-r.before);assert.equal(c.gold-gold,r.after);
  assert.equal(c.domestic.production.gold,r.after);
  assert.equal(cityWorkRemaining(s,c,'gold',factor),0);
  assert.equal(cityWorkRemaining(s,c,'gold'),0);
  const event=s.campaign.domestic.events.find(e=>e.actionId===r.actionId&&e.phase==='complete');
  assert.equal(event.result.resourceCredit.gold,r.after);assert.equal(event.result.supervision?.gain||0,0);
  const before=serializeCampaign(s);
  finishDomesticDay(s);assert.equal(serializeCampaign(s),before);
 }
});

test('吴只有严白虎和严舆，自动分管商农，合办军务不必先刷到亲爱或借名将',()=>{
 const {s,c,roster,post}=fixture('warlords-194','force-24','town-24',417);
 assert.equal(roster.length,2);
 const auto=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.equal(fillFactionAppointments(auto).count,2);
 assert.deepEqual(auto.campaign.domestic.assignments.filter(a=>a.cityId===c.id).map(a=>a.direction),['commerce','agriculture']);
 const profile=cooperationProfile(s,...roster,ACTIONS.recruit);
 assert.equal(profile.relation,50);assert.equal(pairFactor(profile),3);
 assert.equal(pairFactor(cooperationProfile(s,...roster,ACTIONS.fair)),1);
 post('military','严白虎','严舆');beginDomesticTurn(s);finishDomesticDay(s);
 const r=s.campaign.domestic.cooperation[c.id+':military'];
 assert.equal(r.actionKey,'build_barracks');assert.ok(r.actual>6&&r.actual<7);
 assert.equal(c.domestic.production.gold,0);
});

test('本城只驻一人也能统一委任，不从邻城借人或自行领用自己的机会',()=>{
 const {s}=fixture('warlords-194','force-17','town-8',417);
 const towns=s.cities.filter(t=>t.owner==='force-17');
 assert.equal(towns.length,3);assert.equal(fillFactionAppointments(s).count,3);
 beginDomesticTurn(s);finishDomesticDay(s);
 for(const c of towns){
  const [officer]=cityPersonnel(s,c.id);
  const list=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id);
  assert.equal(list.length,1);assert.equal(list[0].officerId,officer.unit.id);
  assert.equal(s.campaign.domestic.cooperation[c.id+':commerce'],undefined);
  assert.ok(list[0].action);
 }
});

test('商税法与商路按实到地点计费，三人接力可省九成接洽费，凭据有上限',()=>{
 const {s,c,who}=fixture(),scout=who('夏侯恩'),worker=who('吕虔'),envoy=who('甄氏');
 c.domestic.techs.push('taxation');
 const road=createOpportunity(s,c,'market',scout.id,{siteId:'chenliu'});
 s.campaign.day=11;
 const quote=u=>envoyIntroduction(s,c,u,30,300,1);
 assert.equal(quote(scout).fee,300);assert.equal(quote(envoy).fee,75);
 const receipt=useOpportunity(s,road,5,'days');
 const intro=createOpportunity(s,c,'merchant',worker.id,{source:receipt});
 s.campaign.day=21;
 assert.equal(quote(worker).fee,300);assert.equal(quote(scout).fee,75);
 assert.equal(quote(envoy).fee,30);assert.equal(quote(who('夏侯惇')).days,3);
 assert.equal(s.campaign.domestic.leads.length,1);
 const used=useOpportunity(s,intro,270,'gold');
 const valid=(r,u)=>validOpportunityReceipt(s,r,'envoy',u.id,c.id,c.owner);
 assert.ok(valid(used,envoy));assert.ok(!valid(used,scout));
 assert.ok(!valid({...used,amountUsed:271},envoy));assert.equal(quote(envoy).fee,300);
});
