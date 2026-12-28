import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalEvents} from '../scripts/historical-events.mjs';

const rulers={cao:'曹操',shao:'袁绍',shu:'袁术',sun:'孙坚',ce:'孙策',liu:'刘备',biao:'刘表',han:'韩馥',neutral:'中立'};
const factions=Object.entries(rulers).map(([id,name])=>({id,name}));
const initial={陈留:'曹操',许昌:'中立',濮阳:'刘表',邺:'韩馥',南皮:'袁绍',建业:'孙坚',吴:'孙策',会稽:'中立',宛:'曹操',新野:'刘表'};
const snap=(elapsed,cities)=>({elapsed,cities,factions});
const report=()=>({start:190,elapsed:360,snapshots:[snap(0,initial)],changes:[],battles:[]});
const change=(day,city,from,to)=>({day,city,from,to,previous:rulers[from],owner:rulers[to]});
const game=(day,contracts=[])=>({
 cities:[{id:'wu',name:'吴',owner:'ce'},{id:'xinye',name:'新野',owner:'biao'}],
 campaign:{day,diplomacy:{contracts,relations:{'liu|sun':100},wars:{'cao|shao':{active:true}}}}
});
const saves=(...contracts)=>new Map([[190,game(1)],[191,game(361,contracts)]]);
const byName=(rows,name)=>rows.find(r=>r.name===name);
const pact=(kind='alliance',from='sun',to='liu',extra={})=>({
 status:'signed',signedDay:301,factions:[from,to],sites:{sun:'wu',liu:'xinye'},
 clauses:[{kind,from,to,status:'active',effectiveDay:302,untilDay:420,...extra}]
});
const cooperation=(...contracts)=>byName(historicalEvents(report(),saves(...contracts)),'孙刘军事合作');

test('曹袁同盟区分签约、到期、互不侵犯、未决提案和袁术',()=>{
 const event=(...contracts)=>byName(historicalEvents(report(),saves(...contracts)),'曹袁同盟');
 assert.equal(event(pact('nonaggression','cao','shao'),pact('alliance','cao','shu'),
  {...pact('alliance','cao','shao'),status:'pending'}).status,'未观测');
 const expired={...pact('alliance','shao','cao',{enemy:'han',status:'expired',untilDay:331}),status:'completed'};
 const row=event(expired);
 assert.equal(row.status,'发生');
 assert.match(row.detail,/190年11月1日曹操与袁绍签订同盟，约定共同应对韩馥，约期至190年12月1日/);
 assert.equal(event({...expired,signedDay:1,initial:true}).status,'开局已有');
});

test('只读观测区分易主当日和次日快照，立足与接战各自举证',()=>{
 const r=report(),states=saves();
 r.changes.push(change(30,'邺','han','shao'),change(81,'谯','neutral','cao'),
  change(180,'会稽','neutral','ce'),change(191,'新野','biao','cao'),change(360,'新野','cao','biao'));
 const later={...initial,邺:'袁绍',会稽:'孙策'};
 r.snapshots.push(snap(180,later),snap(360,later));
 const copy=structuredClone([r,states]),rows=historicalEvents(r,states);
 assert.deepEqual([r,states],copy);
 assert.deepEqual(rows.map(x=>x.status),['发生','发生','发生','未观测','发生','发生','未观测','未观测','未观测',...Array(7).fill('未观测')]);
 assert.match(byName(rows,'曹操立足中原').detail,/190年7月1日.*陈留、谯/);
 assert.match(byName(rows,'袁绍取邺').detail,/190年1月30日邺由韩馥转归袁绍/);
 assert.match(byName(rows,'曹袁分据中原河北').detail,/曹操.*袁绍据邺、南皮/);
 assert.match(byName(rows,'孙氏据江东').detail,/孙策据吴、会稽/);
 assert.match(byName(rows,'曹军南下荆州').detail,/190年7月11日新野由刘表转归曹操.*190年12月30日新野由曹操转归刘表/);
});

test('开局势力不算后来扩张，同姓分家、错期占城、只据宛及宣战均不能充数',()=>{
 const r=report();
 r.snapshots=[snap(0,{...initial,许昌:'曹操',邺:'袁绍',南皮:'袁术'}),
  snap(180,{...initial,陈留:'刘备',邺:'袁绍'}),snap(360,{...initial,许昌:'曹操',邺:'袁术'})];
 const rows=historicalEvents(r,saves());
 assert.deepEqual(rows.map(x=>x.status),['开局已有','开局已有','未观测','未观测','未观测','未观测','未观测','未观测','未观测',...Array(7).fill('未观测')]);
});

test('接战取双方主君、真实日期、战场与战果，不以历史战役名代替',()=>{
 const r=report();
 const b={day:1,pair:'曹袁',lords:['曹操','袁绍'],attacker:'曹操',name:'小沛攻守战',end:2,winner:'袁绍',reason:'击溃'};
 r.battles=[{...b,lords:['曹操','袁术']},b,
  {day:359,pair:'曹孙',lords:['孙策','曹操'],name:'庐江攻守战',attacker:'孙策'}];
 const rows=historicalEvents(r,saves());
 assert.match(byName(rows,'曹袁接战').detail,/共 1 场。190年1月1日小沛攻守战.*190年1月2日袁绍胜/);
 assert.match(byName(rows,'曹孙接战').detail,/庐江攻守战.*孙策主攻，交战中/);
 assert.doesNotMatch(JSON.stringify(rows),/官渡|赤壁/);
});

test('孙刘只承认留档实约，排除友好、互不侵犯、拟议、失败与刘表',()=>{
 const states=saves(pact('nonaggression'),pact('alliance','sun','biao'),
  {...pact(),status:'failed'},{...pact(),signedDay:undefined},{...pact(),status:'approved'});
 states.get(191).campaign.diplomacy.proposals=[pact()];
 const row=byName(historicalEvents(report(),states),'孙刘军事合作');
 assert.equal(row.status,'未观测');
 assert.match(row.detail,/190年、191年存档时点及留档契约/);
 const opening={...pact('alliance','sun','liu',{effectiveDay:1}),signedDay:1,initial:true};
 const first=byName(historicalEvents(report(),new Map([[190,game(1,[opening])]])),'孙刘军事合作');
 assert.equal(first.status,'开局已有');
 assert.match(first.detail,/孙坚与刘备签订同盟/);
 const expired={...pact('alliance','ce','liu',{status:'expired',untilDay:355}),status:'completed'};
 assert.equal(cooperation(expired).status,'发生');
 assert.match(cooperation(expired).detail,/190年11月1日孙策与刘备签订同盟/);
 const aid=pact('deploy','liu','sun',{targetId:'xinye',arrivedDay:333});
 assert.match(cooperation(aid).detail,/刘备支援孙坚，目标为新野，190年12月3日援军抵达/);
});

test('孙刘同盟对曹须有指定敌手，分别接战须核对双方开战日与实际阵营',()=>{
 const r=report(),s=saves(pact('alliance','sun','liu',{enemy:'cao',untilDay:350,status:'expired'}));
 const evidence=()=>byName(historicalEvents(r,s),'孙刘军事合作').detail;
 const fight=(id,day,name)=>({sides:[id,'cao'],lords:[rulers[id],'曹操'],day,name});
 r.battles=[fight('sun',330,'曲阿港口战'),fight('liu',301,'盟前战'),fight('liu',351,'盟后战'),fight('biao',312,'他军之战')];
 assert.match(evidence(),/约定共同应对曹操/);
 assert.doesNotMatch(evidence(),/分别对曹接战/);
 r.battles.push(fight('liu',350,'汝南攻守战'));
 assert.match(evidence(),/分别对曹接战.*孙坚参加曲阿港口战.*刘备参加汝南攻守战.*不能据此认定联军会战/);
});

test('共同军援要求存档见双方已经抵达，同期援同一方且敌手相同',()=>{
 const help=(from,extra={},to='biao')=>pact('deploy',from,to,{enemy:'cao',targetId:'xinye',arrivedDay:312,...extra});
 const a=help('sun');
 for(const b of [help('ce'),help('liu',{enemy:'shao'}),help('liu',{untilDay:356}),
  help('liu',{arrivedDay:undefined}),help('liu',{status:'waiting'}),help('liu',{},'han')])
  assert.equal(cooperation(a,b).status,'未观测');
 const together=cooperation(a,help('liu'));
 assert.equal(together.status,'发生');
 assert.match(together.detail,/191年1月1日孙坚（新野）与刘备（新野）均在援助刘表，共同应对曹操/);
});
