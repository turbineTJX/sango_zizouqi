import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {factionStrategicProfile} from '../strategic-ai.mjs';
import {strategicContext} from '../strategic-context.mjs';
import {frontierProfile,hanFront} from '../ai-policy/han-fronts.mjs';
import {diplomaticProtection} from '../diplomacy-relations.mjs';
import {chooseFactionStrategy,newFactionStrategy} from '../strategic-policy.mjs';

const opening=()=>newCampaign(417,'coalition-190','cao',{allAI:true});

test('讨董开局的临时约定双向生效，期限过后可重新选敌',()=>{
 const s=validateCampaign(JSON.parse(serializeCampaign(opening())));
 for(const [a,b,days] of [['yuan','force-2',360],['force-12','yuan',180],['force-3','force-7',240]]){
  s.campaign.day=days;
  assert.ok(diplomaticProtection(s,a,b)&&diplomaticProtection(s,b,a));
  s.campaign.day++;
  assert.ok(!diplomaticProtection(s,a,b)&&!diplomaticProtection(s,b,a));
 }
});

test('不同君主使用同一个地理判断，须有本方立足点和通路',()=>{
 const s=opening(),f='force-3',ctx=strategicContext(s,f);
 const profile=frontierProfile(s,ctx,factionStrategicProfile(s,f));
 const score=(context,p)=>hanFront(context,p)('town-32','town-27')?.score??0;
 assert.ok(score(ctx,profile)>0);
 assert.equal(score(ctx,{...profile,lordId:'other'}),score(ctx,profile));
 assert.equal(score({...ctx,ownCities:[]},profile),0);
 assert.equal(score({...ctx,territory:{...ctx.territory,edges:[]}},profile),0);
 assert.equal(score(ctx,{...profile,scenarioId:'custom'}),0);
});

test('陈留定策时，编年方向不能压过明显更好的战机、守备、救粮和在途军令',()=>{
 const s=opening(),ctx=strategicContext(s,'cao'),algorithms=s.campaign.ai.algorithms;
 // 固定君主性格和候选，单独比较编年方向对选策的影响。
 const profile={...factionStrategicProfile(s,'cao'),traits:{initiative:50,temperament:50,attachment:50}};
 const offer=(targetCity,score,ready=true)=>({kind:'capture',staging:'chenliu',targetCity,
  targetFaction:ctx.territory.cities.find(c=>c.id===targetCity).owner,score,assaultDays:10,ready,reason:'比较前线'});
 function choose({context=ctx,scenarioId=profile.scenarioId,score=48,ready=true,activePlan=null}={}){
  const candidates=[offer('xuchang',score,ready),offer('town-12',50)];
  return chooseFactionStrategy(context,{...profile,scenarioId},newFactionStrategy(),candidates,{algorithms,activePlan}).goal;
 }
 assert.equal(choose({scenarioId:'custom'}).targetCity,'town-12');
 assert.equal(choose().targetCity,'xuchang');
 assert.equal(choose({score:30}).targetCity,'town-12');
 assert.equal(choose({score:60,ready:false}).targetCity,'town-12');
 const running=choose({activePlan:{id:1,target:'town-12',staging:'chenliu',reason:'在途'}});
 assert.deepEqual([running.targetCity,running.planId],['town-12',1]);
 const defense=choose({context:{...ctx,defenseShortfalls:['chenliu']}});
 assert.deepEqual([defense.kind,defense.targetCity],['defend','chenliu']);
 const ownCities=ctx.ownCities.map(c=>c.id==='chenliu'?{...c,shortages:{...c.shortages,grain:500}}:c);
 const relief=choose({context:{...ctx,ownCities,critical:true}});
 assert.deepEqual([relief.kind,relief.targetCity],['recover','chenliu']);
});

test('同一条长短行军、对手志向、交情分歧由单项数值决定，负收益与已下达军令受保护',()=>{
 const s=opening(),ctx=strategicContext(s,'cao'),profile=factionStrategicProfile(s,'cao');
 const decide=({initiative=50,temperament=50,attachment=50,score=48,days=10,rivalDrive=50,tie=50,plan=null})=>{
  const p={...profile,traits:{initiative,temperament,attachment},ties:{west:tie},rivals:{west:{initiative:rivalDrive,attachment:50}}};
  const context={...ctx,faction:'home',ownCities:[{id:'base',troops:8000,shortages:{grain:0,gold:0}}],
   enemies:[],neighbors:['west','east'],hostile:{west:true,east:true},critical:false,
   territory:{cities:[{id:'base',owner:'home'},{id:'a',owner:'west'},{id:'b',owner:'east'}],edges:[['base','a'],['base','b']]}};
  const offer=(targetFaction,targetCity,score,assaultDays)=>({kind:'capture',staging:'base',targetFaction,targetCity,
   score,assaultDays,ready:true,reason:'可出兵'});
  return chooseFactionStrategy(context,p,newFactionStrategy(),[offer('west','a',score,days),offer('east','b',50,5)],
   {algorithms:s.campaign.ai.algorithms,activePlan:plan}).goal.targetCity;
 };
 for(const n of [0,100]){
  assert.equal(decide({initiative:n,days:30}),n?'a':'b');
  assert.equal(decide({initiative:100,rivalDrive:n}),n?'a':'b');
  assert.equal(decide({attachment:n,tie:90,score:52}),n?'b':'a');
 }
 assert.equal(decide({initiative:100,days:30,temperament:100,rivalDrive:95,score:-1}),'b');
 assert.equal(decide({initiative:100,days:30,plan:{id:1,target:'b',staging:'base',reason:'在途'}}),'b');
});
