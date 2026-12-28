import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyObserver} from '../scripts/audit-historical-arc.mjs';
import {observedLord} from '../scripts/compare-historical-arc.mjs';
import {historicalEvents} from '../scripts/historical-events.mjs';

const names={cao:'曹操',shao:'袁绍','person-348':'曹丕','person-636':'刘备','person-630':'刘禅','person-366':'孙坚','person-371':'孙策'};
const opening={wei:'cao',hebei:'shao',wu:'person-366',shu:'person-636'};
const lord=(s,f)=>Object.hasOwn(s.campaign.court.rulers,f)?s.campaign.court.rulers[f]:opening[f];
const label=id=>names[id];
function fixture(){
 const cities=[['陈留','wei'],['谯','wei'],['南皮','hebei'],['建业','wu'],['新野','shu'],['成都','shu']].map(([name,owner])=>({id:name,name,owner}));
 const court={rulers:{},losses:{}},battles=[];
 const s={cities,campaign:{day:1,court,battles}};
 const first=structuredClone(s);
 const report={start:190,elapsed:0,changes:[],snapshots:[],battles:[]};
 let observer=dailyObserver(s,report,lord,label);
 const snapshot=()=>report.snapshots.push({elapsed:report.elapsed,cities:{},factions:Object.keys(opening).map(id=>({id,name:observer.label(id)}))});
 snapshot();
 const observe=day=>{s.campaign.day=day+1;report.elapsed=day;observer.inspectDay();};
 const resume=()=>{observer=dailyObserver(s,report,lord,label);};
 const fight=(id,startedDay)=>({id,startedDay,name:'陈留攻守战',battle:{sides:[{faction:'wei'},{faction:'hebei'}]},attackSide:0});
 const events=()=>historicalEvents(report,new Map([[190,first],['期末',s]])).reduce((all,r)=>({...all,[r.name]:r}),{});
 return {report,s,court,battles,observe,resume,snapshot,fight,events};
}

test('按开战日初主君记名，战中换主不补算非本人战斗，续行后战果仍归原阵营',()=>{
 const {s,report,court,battles,observe,resume,fight,events}=fixture();
 battles.push(fight('a',1));
 court.rulers.wei='person-348';
 s.cities[1].owner='hebei';
 observe(1);
 assert.equal(report.changes[0].previous,'曹操');
 assert.equal(report.rulerChanges[0].name,'曹丕');
 assert.equal(report.rulerChanges[0].day,2);
 assert.deepEqual(report.battles[0].lordIds,['cao','shao']);
 resume();
 battles.push(fight('b',2));
 observe(2);
 assert.equal(report.battles.length,1);
 court.rulers.wei='cao';
 Object.assign(battles[0],{endedDay:3,settled:true,report:{winner:0,reason:'击溃'}});
 observe(3);
 assert.deepEqual(report.battles.map(b=>[b.id,b.winner]),[['a','曹操']]);
 assert.equal(report.changes.length,1);
 assert.match(events().曹袁接战.detail,/共 1 场。.*曹操胜/);
});

test('待立势力仍持城，人主身份、家族与中立分开，补位不伪造易主',()=>{
 const {s,court,report,observe}=fixture(),labels=new Map();
 court.rulers.wei=null;
 court.losses.wei={id:'cao'};
 observe(1);
 const resolve=f=>observedLord(s,f,lord,{cao:{name:'曹操'}},labels);
 const key=resolve('wei');
 assert.equal(labels.get(key),'曹操旧部（君主待立）');
 assert.equal(resolve('neutral'),'neutral');
 court.rulers.wei='person-348';
 observe(2);
 assert.equal(resolve('wei'),'person-348');
 assert.deepEqual(report.rulerChanges.map(r=>[r.previous,r.name]),[['曹操','君主待立'],['君主待立','曹丕']]);
 assert.deepEqual(report.changes,[]);
});

test('签约沿用签署当日主君，继任者不能替先主缔约，后期人名不倒填开局',()=>{
 const {s,court,observe,snapshot,events}=fixture();
 // A newly acquired city and a change of ruler in the same interval.
 s.cities[4].owner='wei';
 observe(30);
 court.rulers.wu='person-371';
 court.rulers.wei='person-348';
 observe(90);
 court.rulers.shu='person-630';
 observe(120);
 observe(180);snapshot();
 const pact={status:'signed',signedDay:60,factions:['wu','shu'],clauses:[{kind:'alliance',from:'wu',to:'shu',status:'active'}]};
 s.campaign.diplomacy={contracts:[pact]};
 assert.equal(events().曹操立足中原.status,'开局已有');
 assert.match(events().主君更替.detail,/孙坚 → 孙策.*刘备 → 刘禅/);
 assert.match(events().孙刘军事合作.detail,/孙坚与刘备签订同盟/);
 pact.signedDay=100;
 assert.match(events().孙刘军事合作.detail,/孙策与刘备签订同盟/);
 pact.signedDay=150;
 assert.equal(events().孙刘军事合作.status,'未观测');
});
