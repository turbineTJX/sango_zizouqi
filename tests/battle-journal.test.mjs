import './helpers/library-traits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {recordBattleEffects,recordRoutIntent} from '../battle-journal.mjs';
import {appendBattleLog,BATTLE_LOG_LIMIT} from '../battle-log.mjs';
import {battleJournalMarkup} from '../report-presentation.mjs';
import {unitTactics,setStatus} from '../tactics.mjs';
import {createDecoy,decoyTargets,hitDecoy} from '../battle-status-rules.mjs';

test('a report matches overlapping and literal names on every row and escapes untrusted text',()=>{
 const b={tick:2,sides:[{units:[{name:'曹'},{name:'曹操'}]},{units:[{name:'甲(乙)'}]}]};
 for(const kind of ['attack','tactic'])appendBattleLog(b,'曹操 甲(乙) 「鼓舞」 12% <tag>',kind,0);
 const html=battleJournalMarkup(b);
 assert.equal(html.match(/class="report-person">曹操<\/em>/g).length,2);
 assert.equal(html.match(/class="report-person">甲\(乙\)<\/em>/g).length,2);
 assert.match(html,/class="report-value">12%<\/strong> &lt;tag&gt;/);
 assert.equal(battleJournalMarkup(b,'attack').match(/report-ability/g).length,1);
 assert.doesNotMatch(battleJournalMarkup(b,'trait'),/曹操/);
});
function scene(){
 const entry=(id,type)=>({id,type,troops:3000,level:1,retreatAt:null});
 const s=createScenario('custom-battle',14,20,null,{seed:14,terrain:'land',ownTeam:[entry('person-668','crossbow')],enemyTeam:[entry('shao','spear')]});
 const b=s.battle;lockDeployment(b);const a=b.sides[0].units[0],d=b.sides[1].units[0];
 for(const u of [a,d]){u.cooldown=999;u.intent=0;u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));setStatus(b,u,'root',999);}
 Object.assign(a,{x:4,y:3,cooldown:0});Object.assign(d,{x:6,y:3});return {s,b,a,d};
}
test('real ordinary attack and trait results enter saved journal once and retain sources',()=>{
 const {s,b,a,d}=scene(),hp=d.hp;setStatus(b,a,'despair',20);stepBattle(b);
 assert.ok(b.logs.some(l=>l.kind==='attack'&&l.text.includes(a.name+'「普攻」')&&l.text.includes(String(hp-d.hp))));
 assert.ok(b.logs.some(l=>l.kind==='trait'&&l.text.includes('济军')));
 const prior=structuredClone(b.logs);recordBattleEffects(b);assert.deepEqual(b.logs,prior);
 const copy=validateSave(structuredClone(s));assert.deepEqual(copy.battle.logs,b.logs);
 for(let i=0;i<12&&!b.result;i++){stepBattle(b);stepBattle(copy.battle);}assert.deepEqual(b,copy.battle);
});
test('纪灵怒喝 states the net intent change and drain together for both targets',()=>{
 const entry=id=>({id,type:'spear',troops:3000,level:1});
 const {battle:b}=createScenario('custom-battle',713,20,null,{seed:713,terrain:'land',ownTeam:[entry('person-147')],enemyTeam:[entry('person-70'),entry('dun')]});
 const [u]=b.sides[0].units,[first,second]=b.sides[1].units;
 Object.assign(u,{x:4,y:3,intent:34});Object.assign(first,{x:5,y:3,intent:40});Object.assign(second,{x:5,y:2,intent:40});
 for(const a of [u,first,second]){a.cooldown=999;a.skillReady=Object.fromEntries(a.tactics.map(key=>[key,999]));}
 u.skillReady.warCry=0;assert.equal(lockDeployment(b),null);
 for(let i=0;i<5&&!b.logs.some(e=>e.kind==='tactic');i++)stepBattle(b);
 const lines=b.logs.filter(e=>e.kind==='tactic');
 assert.equal(lines.length,2);
 for(const target of [first,second]){
  const {text}=lines.find(e=>e.text.includes(target.name+'：'));
  assert.equal(target.intent,33);
  assert.match(text,/战意净减 7（战法扣减 9）/);
  assert.match(text,/混乱/);
  assert.doesNotMatch(text,/；扣减战意|战意 −/);
 }
 assert.equal(b.moments.find(e=>e.moment==='officer').text.match(/战意净减 7（战法扣减 9）/g)?.length,2);
});
test('journal bounds are shared by routine battle messages and structured results',()=>{
 const b={tick:9,logs:[]};for(let i=0;i<400;i++)appendBattleLog(b,'记录 '+i,i%2?'attack':'event');
 assert.equal(b.logs.length,BATTLE_LOG_LIMIT);assert.equal(b.logs[0].text,'记录 399');
});
test('hidden enemy trait is not disclosed in persistent journal',()=>{
 const {b,d}=scene();setStatus(b,d,'stealth',20);b.effects=[{from:d.id,to:d.id,side:1,skill:true,abilityKind:'trait',traitEffective:true,name:d.name,label:'锦帆',damage:0}];
 const before=b.logs.length;recordBattleEffects(b);assert.equal(b.logs.length,before);
});
test('a visible decoy taking durability damage is identified independently of its hidden owner',()=>{
 const {b,a,d}=scene();assert.ok(createDecoy(b,d));setStatus(b,d,'stealth',20);
 hitDecoy(b,a,decoyTargets(b,1)[0],12);
 const packet=b.effects.at(-1);recordBattleEffects(b);
 const row=b.logs.find(l=>l.kind==='attack'&&l.text.includes('疑兵承伤 '+packet.decoyDamage));
 assert.ok(row.text.includes('→ 疑兵'));assert.ok(!row.text.includes(d.name));
});
test('an unobserved defeat source remains anonymous and fully hidden losses add no report',()=>{
 const {b,d}=scene(),peer={...d,id:'ally',name:'同袍',statuses:{},intent:12};
 setStatus(b,d,'stealth',20);
 recordRoutIntent(b,d,[{unit:d,amount:20},{unit:peer,amount:8}]);
 assert.equal(b.logs[0].text,'敌军一队溃败 · 战意下降 同袍 −8（20→12）');
 const before=structuredClone(b.logs);recordRoutIntent(b,d,[{unit:d,amount:7}]);assert.deepEqual(b.logs,before);
});
