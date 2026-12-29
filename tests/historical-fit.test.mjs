import test from 'node:test';
import assert from 'node:assert/strict';
import {NATIONAL_SCENARIOS} from '../national-scenarios.mjs';
import {scenarios} from '../scripts/audit-historical-arc.mjs';
import {historicalFit,scoreMainCities} from '../scripts/audit-historical-fit.mjs';

const site=(target,actual,main=true)=>({main,name:'城',expectedHouse:target,observedHouse:actual,
 lord:target==='中立'?'neutral':target,match:target===actual});
const snapshot=(year,success)=>({year,sites:[site('曹氏',success?'曹氏':'袁绍家')]});
const arc=(start,years,seed=1)=>({start,years,seed,sourceHash:'same'});

test('补充开局不改变编年评分顺序，首十个评分起点仍含九段',()=>{
 const playable=NATIONAL_SCENARIOS.filter(s=>s.kind==='historical').sort((a,b)=>a.year-b.year);
 const list=playable.filter(s=>!s.supplemental);
 assert.deepEqual(playable.filter(s=>s.supplemental).map(s=>s.id),['liucheng-207','changban-208']);
 assert.deepEqual(playable.filter(s=>s.year===208).map(s=>s.id),['red-cliffs-208','changban-208']);
 assert.equal(scenarios[208],'red-cliffs-208');
 assert.equal(list.length,15);
 assert.deepEqual(Object.values(scenarios),list.map(s=>s.id));
 assert.deepEqual(Object.keys(scenarios).map(Number),list.map(s=>s.year));
 const report=historicalFit([arc(184,[snapshot(184,true),snapshot(222,false)])],184,222);
 assert.equal(report.runs[0].rows.length,9);
 assert.equal(report.runs[0].step,null);
 assert.equal(report.runs[0].full,0);
});

test('只看核心主家主城，排除府、中立目标与小势力，失地和偏离规模分别计入',()=>{
 const sites=[site('曹氏','曹氏'),site('曹氏','董卓'),site('董卓','董卓')];
 const score=scoreMainCities(sites);
 assert.deepEqual(score.groups.map(g=>[g.name,g.target,g.held,g.hit,g.score]),[
  ['曹氏',2,1,1,50],['董卓',1,2,1,80]]);
 assert.equal(score.value,(50*Math.sqrt(2)+80)/(Math.sqrt(2)+1));
 assert.deepEqual(scoreMainCities([...sites,site('董卓','曹氏',false),site('中立','中立'),site('张杨','张杨')]),score);
 assert.equal(scoreMainCities([site('刘备家','刘表')]).value,0);
 assert.equal(scoreMainCities([site('孙氏','孙氏')]).value,100);
});

test('步进只读邻接起点，完整只读同盘终点，首段复用，缺测与零分分开',()=>{
 const first=arc(190,[snapshot(190,true),snapshot(194,true),snapshot(197,false),snapshot(200,true)]);
 const next=arc(194,[snapshot(194,true),snapshot(197,true),snapshot(200,false)]);
 const last=arc(197,[snapshot(197,true),snapshot(200,false)]);
 const [a,b]=historicalFit([first,next,last,arc(190,[snapshot(194,false)],2)],190,200).runs;
 assert.deepEqual(a.rows.map(r=>[r.step.value,r.full.value]),[[100,100],[100,0],[0,100]]);
 assert.equal(a.step,66.7);assert.equal(a.full,100);
 assert.equal(b.rows[0].step.value,0);assert.equal(b.step,null);assert.equal(b.full,null);
 assert.throws(()=>historicalFit([first,first],190,200),/重复/);
 assert.throws(()=>historicalFit([first,{...next,sourceHash:'changed'}],190,200),/不同版本/);
 const follow={...arc(200,[snapshot(200,true)]),elapsed:359,events:[{name:'曹孙接战',status:'发生'}]};
 const [supplement]=historicalFit([first,next,last,follow],190,200).runs;
 assert.deepEqual(supplement.rows,a.rows);
 assert.equal(supplement.step,a.step);
 assert.equal(supplement.full,a.full);
 assert.deepEqual(supplement.origins.at(-1).events,follow.events);
});
