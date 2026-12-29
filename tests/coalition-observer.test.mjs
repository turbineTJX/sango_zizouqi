import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyObserver} from '../scripts/audit-historical-arc.mjs';
import {coalitionEvidence} from '../scripts/coalition-events.mjs';
import {historicalEvents} from '../scripts/historical-events.mjs';
const jointEvent=events=>events.find(e=>e.name==='孙刘共同对曹作战');
const parallelEvent=events=>events.find(e=>e.name==='孙刘同期协同抗曹');

const names={cao:'曹操','person-636':'刘备','person-368':'孙权','person-366':'孙坚',
 'person-371':'孙策','person-630':'刘禅','person-348':'曹丕',other:'孙权'};
const start={north:'cao',west:'person-636',east:'person-368'};
const treaty=(kind='alliance')=>({id:9,signedDay:1,status:'signed',factions:['east','west'],clauses:[
 {id:1,kind,from:'west',to:'east',enemy:'north',status:'active',effectiveDay:1,untilDay:180,...(kind==='deploy'?{armyId:'west-army'}:{})}
]});
const dispatch={contractId:9,clauseId:1,recipient:'east',enemy:'north',untilDay:180};
const army=f=>({id:f+'-army',faction:f});
const unit=f=>({id:f+'-soldier',armyId:f+'-army'});
const row=(f,side=1,status='active',hp=50)=>[unit(f).id,side,3,4,hp,50,0,status,''];
function fight(id,day,forces,cityId='jiangxia'){
 const armies=['north',...forces].map(army);
 return {id,name:(cityId==='jiangxia'?'江夏':cityId==='chaisang'?'柴桑':'许昌')+'攻守战',cityId,startedDay:day,attackSide:0,
  kind:'siege',armies,armyIds:armies.map(a=>a.id),battle:{tick:1,terrain:'land',
   sides:[{faction:'north',units:[unit('north')]},{faction:forces[0],units:forces.map(unit)}]},
  replay:{version:2,frames:[{tick:0,units:[row('north',0),...forces.map(f=>row(f))]},{tick:1,units:[]}]}};
}
function fixture(pacts=[],startDay=1){
 const cities=[['jiangxia','江夏','荆北','west'],['chaisang','柴桑','扬州','east'],['xuchang','许昌','兖予','north']]
  .map(([id,name,province,owner])=>({id,name,province,owner}));
 const rulers={...start},s={cities,armies:[],campaign:{battles:[],diplomacy:{contracts:pacts}}};
 const factions=Object.entries(rulers).map(([id,lord])=>({id,lord,name:names[lord]}));
 const report={start:208,startDay,elapsed:0,changes:[],snapshots:[{elapsed:0,cities:{},factions}],battles:[]};
 const open=()=>dailyObserver(s,report,(_,f)=>rulers[f],id=>names[id]);
 let observer=open();
 function day(n,...fights){
  report.elapsed=n;s.campaign.battles=fights;
  const before=structuredClone(s);
  observer.inspectDay();
  assert.deepEqual(s,before);
 }
 const events=()=>historicalEvents(report,new Map([[208,{cities,campaign:{day:startDay}}]]));
 return {day,s,rulers,report,events,resume(){observer=open();}};
}

test('十月开局按战役日记录外交、同战、易主与继位，续行时保持相同日期',()=>{
 const pact=treaty();
 pact.signedDay=271;
 Object.assign(pact.clauses[0],{effectiveDay:271,untilDay:360});
 const {day,report,events,resume,rulers,s}=fixture([pact],271);
 day(1,fight('a',271,['east','west']));
 assert.equal(report.fronts[0].day,271);
 assert.equal(report.coalitions[0].day,271);
 assert.equal(report.battles[0].day,271);
 assert.match(jointEvent(events()).detail,/208年10月1日江夏攻守战/);
 resume();
 s.cities[0].owner='east';rulers.east='person-371';
 day(2,fight('b',272,['east']));
 assert.equal(report.changes[0].day,272);
 assert.equal(report.rulerChanges[0].day,273);
 assert.equal(report.battles[1].lords[1],'孙权');
 assert.equal(report.fronts.at(-1).day,272);
 assert.match(jointEvent(events()).detail,/孙权与刘备/);
});

test('援军实际入场才按原势力算合战，回放增量与续行不把一场拆成多场',()=>{
 const {day,report,events,resume}=fixture([treaty()]);
 const b=fight('a',1,['east','west']);
 b.armies[2].diplomaticTask=dispatch;
 b.replay.frames[0].units[2]=row('west',1,'reserve');
 day(1,b);assert.equal(report.coalitions.length,0);
 resume();
 // The previous frame is complete except for the soldier joining at tick 1.
 b.replay.frames[1].units=[row('west')];
 b.replay.frames.push({tick:2,units:[]});b.battle.tick=2;
 day(2,b);
 b.replay.frames.push({tick:3,units:[row('east',1,'defeated',0)]});b.battle.tick=3;
 day(3,b);
 assert.equal(report.coalitions.length,1);
 const [entry]=report.coalitions;
 assert.equal(entry.day,2);assert.equal(entry.tick,1);
 assert.deepEqual(entry.sides[1].map(x=>x.ruler),['孙权','刘备']);
 assert.equal(report.battles.length,1);assert.equal(report.battles[0].pair,'曹孙');
 assert.match(jointEvent(events()).detail,/208年1月2日江夏攻守战.*孙权与刘备.*刘备出援孙权/);
 assert.equal(parallelEvent(events()).status,'未观测');
});

test('未入阵、已撤走、假兵、空营、未开打、不同时间在场与代理阵营都不计孙刘合战',()=>{
 for(const change of [
  b=>{b.battle.sides[1].units[1].arrivalTick=1;},b=>{b.battle.sides[1].units[1].arrivalConfirmed=false;},
  b=>{b.battle.sides[1].units[1].isDecoy=true;},b=>{b.battle.sides[1].units[1].cityGuard=true;},
  b=>{b.replay.frames[0].units[1]=row('east',1,'withdrawn');},
  b=>{b.replay.frames[0].units[0]=row('north',0,'active',0);},b=>{b.battle.tick=0;},
  b=>{b.armies[1].faction='west';},
  b=>{b.replay.frames[0].units[2]=row('west',1,'reserve');b.replay.frames[1].units=[row('west'),row('east',1,'withdrawn')];b.battle.tick=2;},
  b=>{b.replay.frames[0].units[2]=row('west',0);},b=>{b.banditCampId='bandit';}
 ]){
  const f=fixture(),b=fight('x',1,['east','west']);change(b);f.day(1,b);
  assert.equal(coalitionEvidence(f.report).joint.length,0,change.toString());
 }
});

test('按双方投入当天的主君身份认定，孙氏三人分别记名，曹丕与刘禅不会倒算先主',()=>{
 for(const [side,lord,observed] of [['east','person-366',true],['east','person-371',true],['east','person-368',true],
  ['west','person-630',false],['north','person-348',false],['east','other',false],['west',null,false]]){
  const f=fixture();f.rulers[side]=lord;f.day(1);
  f.day(2,fight('x',2,['east','west']));
  assert.equal(coalitionEvidence(f.report).joint.length,Number(observed));
  if(observed)assert.ok(jointEvent(f.events()).detail.includes(names[lord]));
 }
});

test('同期分战要求生效的共同对曹条款、实际战区与不超过九十天的间隔',()=>{
 function run({when=91,site='chaisang',p=treaty(),between=()=>{},first=fight('a',1,['west'])}={}){
  const f=fixture([p]);f.day(1,first);between(p);f.resume();
  f.day(when,fight('b',when,['east'],site));
  return parallelEvent(f.events());
 }
 assert.match(run().detail,/江夏攻守战.*柴桑攻守战.*相隔90天/);
 for(const sample of [{when:92},{site:'xuchang'},{p:treaty('nonaggression')},
  {p:{...treaty(),status:'pending'}},{between:p=>{p.clauses[0].enemy='other';}},
  {between:p=>{p.clauses[0].untilDay=90;}},{between:p=>{p.id=8;}},
  {first:fight('a',1,['west','east'])}])assert.equal(run(sample).status,'未观测');
});

test('以军援作同期证据需要已出发军团，只有签约或出援方其他军团参战不足为证',()=>{
 for(const mode of ['pledge','other','dispatched']){
  const f=fixture([treaty('deploy')]);
  const first=fight('a',2,['west']);
  if(mode!=='pledge')f.s.armies.push({...army('west'),diplomaticTask:dispatch});
  if(mode==='other'){
   first.armies[1].id='spare';
   first.battle.sides[1].units[0].armyId='spare';
  }
  f.day(2,first);f.day(3,fight('b',3,['east'],'chaisang'));
  assert.equal(parallelEvent(f.events()).status,mode==='dispatched'?'发生':'未观测');
 }
});
