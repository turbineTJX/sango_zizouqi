import test from 'node:test';
import assert from 'node:assert/strict';
import {observationDays,observationOpening,scenarios} from '../scripts/audit-historical-arc.mjs';
import {historicalFit} from '../scripts/audit-historical-fit.mjs';
import {historicalEvents} from '../scripts/historical-events.mjs';

test('补充开局独立观测，赤壁仍是 208 年默认开局，步进和全程评分排除补充开局',()=>{
 assert.deepEqual(observationOpening(207),{scenario:'liucheng-207',startDay:1});
 assert.deepEqual(observationOpening(208),{scenario:'red-cliffs-208',startDay:1});
 assert.deepEqual(observationOpening(208,'changban-208'),{scenario:'changban-208',startDay:271});
 assert.throws(()=>observationOpening(207,'red-cliffs-208'),/不符/);
 assert.throws(()=>observationOpening(208,'liucheng-207'),/不符/);
 assert.equal(Object.keys(scenarios).length,15);
 assert.equal(scenarios[207],undefined);
 assert.equal(scenarios[208],'red-cliffs-208');
 assert.equal(observationDays(208,271,208),0);
 assert.equal(observationDays(208,271,209),90);
 assert.equal(observationDays(208,271,211),810);
 assert.equal(observationDays(208,271,211,30),840);
 assert.equal(observationDays(208,1,211),1080);
 assert.equal(observationDays(207,1,211),1440);
 const arc={sourceHash:'test',seed:417,start:208,startDay:271,years:[{year:208,scenario:'changban-208'}]};
 assert.throws(()=>historicalFit([arc],208,211),/补充开局/);
 assert.throws(()=>historicalFit([{...arc,startDay:1}],208,211),/补充开局/);
 assert.throws(()=>historicalFit([{...arc,start:207}],200,211),/不在评估区间/);
});

test('长坂从十月起计，次年正月检查江东，跨年易主、军约及入蜀日期使用同一日历',()=>{
 const factions=[{id:'c',lord:'cao',name:'曹操'},{id:'l',lord:'person-636',name:'刘备'},
  {id:'s',lord:'person-368',name:'孙权'}];
 const snapshots=[0,90,810].map(elapsed=>({elapsed,factions,cities:{}}));
 const cities=[['新野','l'],['江陵','c'],['建业','s'],['吴','c'],['永安','c']].map(([name,owner])=>({name,owner}));
 const changes=[{day:360,city:'吴',from:'c',to:'s',previous:'曹操',owner:'孙权'},
  {day:1080,city:'永安',from:'c',to:'l',previous:'曹操',owner:'刘备'}];
 const contracts=[{status:'signed',signedDay:271,initial:true,factions:['l','s'],clauses:[
  {kind:'alliance',from:'l',to:'s',status:'active',enemy:'c',effectiveDay:271,untilDay:360}]}];
 const saves=new Map([[208,{cities,campaign:{day:271,diplomacy:{contracts}}}]]);
 const report={start:208,startDay:271,elapsed:810,snapshots,changes,battles:[]};
 const events=historicalEvents(report,saves);
 const event=name=>events.find(e=>e.name===name);
 for(const label of ['刘备据新野','曹军南下荆州','孙刘军事合作']){
  assert.equal(event(label).status,'开局已有');
  assert.match(event(label).detail,/208年10月1日/);
 }
 assert.equal(event('孙氏据江东').status,'发生');
 assert.match(event('孙氏据江东').detail,/209年1月1日/);
 assert.match(event('刘备入益州').detail,/210年12月30日.*永安.*截至211年1月1日/);
 assert.match(event('曹刘接战').detail,/截至211年1月1日/);
});
