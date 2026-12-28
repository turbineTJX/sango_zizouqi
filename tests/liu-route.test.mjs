import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalEvents} from '../scripts/historical-events.mjs';

const court={
 liu:['person-636','刘备'],biao:['person-637','刘表'],zhang:['person-625','刘璋'],
 cao:['cao','曹操'],lu:['person-443','张鲁'],son:['person-630','刘禅'],other:['double','刘备']
};
const titles=['刘备据新野','刘备立足荆州','刘备据荆南','刘备入益州','刘备据益州主城','刘备取成都'];
const initial={新野:'liu',江夏:'biao',襄阳:'biao',江陵:'biao',长沙:'biao',武陵:'biao',桂阳:'biao',零陵:'biao',
 巴陵:'biao',永安:'zhang',涪陵:'zhang',梓潼:'zhang',江州:'zhang',成都:'zhang',汉中:'lu'};
function fixture(start=208,sites={}){
 const cities=Object.entries({...initial,...sites}).map(([name,owner])=>({id:name,name,owner}));
 const factions=Object.entries(court).map(([id,[lord,name]])=>({id,lord,name}));
 const report={start,elapsed:360,snapshots:[{elapsed:0,cities:{},factions}],changes:[],battles:[],rulerChanges:[]};
 const saves=new Map([[start,{cities,campaign:{day:1}}]]);
 function change(day,city,from,to,owner=court[to][1]){
  report.changes.push({day,city,from,to,previous:court[from][1],owner});
 }
 function rows(){
  const copy=structuredClone([report,saves]),events=historicalEvents(report,saves);
  assert.deepEqual([report,saves],copy);
  return titles.map(name=>events.find(r=>r.name===name));
 }
 return {report,change,rows,statuses:()=>rows().map(r=>r.status)};
}

test('新野起步，荆州要求同时两城，荆南和入蜀各记首次取得，失守与收复不重复计功',()=>{
 const {change,rows,statuses}=fixture();
 assert.deepEqual(statuses(),['开局已有','未观测','未观测','未观测','未观测','未观测']);
 change(1,'新野','liu','cao');
 change(30,'襄阳','biao','liu');
 change(31,'江陵','biao','liu');
 change(31,'襄阳','liu','cao');
 change(31,'江陵','biao','liu');
 assert.equal(rows()[1].status,'未观测','同日一得一失或重复记录都不是两城');
 change(90,'长沙','biao','liu');
 change(120,'汉中','lu','liu');
 assert.equal(rows()[3].status,'未观测');
 assert.match(rows()[3].detail,/208年4月30日刘备据汉中/);
 change(180,'永安','zhang','liu');
 assert.equal(rows()[4].status,'未观测');
 change(191,'成都','zhang','liu');
 change(199,'成都','liu','cao');
 change(360,'成都','cao','liu');
 const [base,jing,south,yi,main,capital]=rows();
 assert.match(main.detail,/208年7月11日刘备首次据有成都/);
 assert.match(base.detail,/开局刘备已据新野.*208年1月1日新野失守/);
 assert.match(jing.detail,/208年1月30日刘备已据襄阳.*208年3月30日刘备首次据有江陵、长沙/);
 assert.match(south.detail,/208年3月30日刘备首次据有长沙/);
 assert.match(yi.detail,/208年6月30日刘备首次据有永安/);
 assert.match(capital.detail,/208年7月11日刘备首次据有成都.*208年7月19日成都失守.*208年12月30日该势力重据成都.*209年1月1日.*仍据成都/);
});

test('211 已据荆州、215 已据成都，后主和重名君主的开局与扩张都不算刘备',()=>{
 const jing={新野:'cao',江陵:'liu',长沙:'liu',武陵:'liu',桂阳:'liu',零陵:'liu'};
 assert.deepEqual(fixture(211,jing).statuses(),['未观测','开局已有','开局已有','未观测','未观测','未观测']);
 assert.deepEqual(fixture(215,{...jing,成都:'liu',江州:'liu'}).statuses(),['未观测','开局已有','开局已有','开局已有','开局已有','开局已有']);
 for(const ruler of ['son','other']){
  const f=fixture(225,{新野:ruler,江陵:ruler,武陵:ruler,永安:ruler});
  f.change(35,'成都','zhang',ruler);
  assert.deepEqual(f.statuses(),Array(6).fill('未观测'));
 }
});

test('原势力尚存时更换主君不伪造失守，继位后扩张或同日继位不能归功刘备',()=>{
 const {report,change,rows}=fixture();
 change(35,'长沙','biao','liu');
 report.rulerChanges.push({day:71,faction:'liu',previousId:'person-636',previous:'刘备',lord:'person-630',name:'刘禅'});
 change(70,'永安','zhang','liu','刘禅');
 change(90,'成都','zhang','liu','刘禅');
 const [base,jing,south,yi,main,capital]=rows();
 assert.match(base.detail,/刘禅继位.*仍据新野/);
 assert.match(south.detail,/刘禅继位.*仍据长沙/);
 assert.deepEqual([jing.status,yi.status,main.status,capital.status],Array(4).fill('未观测'));
});

test('184 年新立势力凭当日实录认主，第一日新占不算开局已有',()=>{
 const {change,rows}=fixture(184,{新野:'cao'});
 change(1,'新野','cao','rise-2','刘备');
 change(61,'江夏','biao','rise-2','刘备');
 change(62,'武陵','biao','rise-2','刘备');
 assert.deepEqual(rows().map(r=>r.status),['发生','发生','发生','未观测','未观测','未观测']);
});

test('继位接掌旧城不等同攻取',()=>{
 const {report,change,rows}=fixture(190,{新野:'cao'});
 report.rulerChanges.push({day:80,faction:'zhang',previousId:'person-625',previous:'刘璋',lord:'person-636',name:'刘备'});
 change(85,'长沙','biao','zhang','刘备');
 assert.deepEqual(rows().map(r=>r.status),['未观测','未观测','发生','未观测','未观测','未观测']);
});

test('只有江夏和巴陵两府，不算立足荆州或取得荆南主城',()=>{
 const f=fixture(208,{江夏:'liu',巴陵:'liu'});
 assert.deepEqual(f.statuses().slice(1,3),['未观测','未观测']);
});
