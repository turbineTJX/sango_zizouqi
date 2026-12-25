import test from 'node:test';
import assert from 'node:assert/strict';
import {momentGame,playXiapiOrder} from '../scripts/officer-moments-lab.mjs';
import {deployUnit,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {MOMENTS,momentText} from '../data/design/officer-moments.mjs';
import {UPGRADES} from '../data/design/battle-branches.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import {abilityReference} from '../ability-reference.mjs';
import {statusDescription} from '../status-display.mjs';
import {personalTactic} from '../tactics.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {rank} from '../field-rules.mjs';
import {officerMoment} from '../officer-moments.mjs';
import {setStatus} from '../battle-status-effects.mjs';
import {officerHighlights} from '../battle-report-view.mjs';

const copy=s=>validateSave(JSON.parse(JSON.stringify(s)));
const unit=(b,name)=>b.sides.flatMap(a=>a.units).find(u=>u.name===name);
const specials=b=>(b.moments||[]).filter(m=>m.moment==='officer');
function advance(b,tick,key,side=0){
 while(b.tick<tick&&!b.result){
  stepBattle(b,{aiSides:[1-side],pauseForReinforcements:false});
  if(key==='fury')playXiapiOrder(b);
 }
}
function opening(key,options){
 const s=momentGame(key,options);
 assert.equal(lockDeployment(s.battle),null);
 return s;
}
test('名将战法与羁绊说明列出本人、兵种和条件，其他人的同名进阶不能借用',()=>{
 for(const m of MOMENTS)for(const id of m.officers){
  assert.equal(UPGRADES[id],m.move);
  const u={id,type:m.kind==='fury'?'tigerCavalry':'archer'};
  assert.ok(personalTactic(u,m.move).description.includes(momentText(m)));
  const reference=abilityReference('tactic',m.move).groups[0].rows;
  assert.ok(reference.some(([who,,text])=>who.includes(OFFICER_DESIGNS[id].name)&&text===momentText(m)));
 }
 assert.doesNotMatch(personalTactic({id:'jia',type:'archer'},'wildfire').description,/1200%/);
 const diao=personalTactic({id:'person-425',type:'crossbow'},'silencePlan');
 assert.equal(diao.name,'连环计');assert.doesNotMatch(diao.description,/混乱 10 回合/);
});
test('东风满档的燎原在实际落点引爆多队，蓄力中失去同伴则退回两队',()=>{
 const s=opening('fire'),b=s.battle;
 assert.equal(rank(b,0,'bondWind'),5);advance(b,29);
 const z=unit(b,'周瑜');assert.equal(z.tacticAim.skillId,'wildfire');
 const other=copy(s).battle;
 for(const n of ['陆逊','程普'])unit(other,n).withdrawing=true;
 assert.ok(rank(other,0,'bondWind')<5);
 stepBattle(other);assert.equal(specials(other).length,0);
 stepBattle(b);assert.equal(z.field.momentAt,b.tick);
 const hits=b.effects.filter(e=>e.from===z.id&&e.damage>0&&e.label==='燎原');
 assert.ok(new Set(hits.map(e=>e.to)).size>=3);
 assert.ok(hits.reduce((n,e)=>n+e.damage,0)>5000);
 assert.equal(specials(b).length,1);copy(s);
});
test('锁谋混乱两队十回合，坚定挡住单个目标，免控后不补发',()=>{
 const s=opening('control'),b=s.battle;
 advance(b,32);
 const m=unit(b,'陈宫');assert.equal(m.tacticAim.skillId,'silencePlan');
 const guarded=copy(s).battle;
 setStatus(guarded,unit(guarded,'于禁'),'resolve',4);
 stepBattle(guarded);assert.ok(!unit(guarded,'于禁').statuses.confuse);
 assert.equal(unit(guarded,'曹彰').statuses.confuse.sourceId,m.id);
 stepBattle(b);const victims=b.sides[1].units.filter(t=>t.statuses.confuse?.sourceId===m.id);
 assert.equal(victims.length,2);
 for(const t of victims)assert.equal(t.statuses.confuse.until,b.tick+11);
 assert.equal(m.field.momentAt,b.tick);copy(s);
 advance(b,44);for(const t of victims)assert.ok(!t.statuses.confuse||t.statuses.confuse.until<=b.tick);
 assert.equal(specials(b).length,1);
});
test('无双随横冲发动，限时强化普攻，重整和读档不会再送一次',()=>{
 const s=opening('fury'),b=s.battle;
 advance(b,50,'fury');
 const lu=unit(b,'吕布'),ward=lu.statuses.ward,stats=unitAttributes(lu,b);
 assert.equal(ward.sourceTactic,'breakout');assert.equal(ward.percent,90);
 assert.equal(ward.until,b.tick+9);assert.equal(stats.attackInterval,1);
 assert.ok(stats.damageReduction>=.9);assert.match(statusDescription('ward',ward),/翻倍/);
 const ordinary=structuredClone(lu);delete ordinary.statuses.ward;
 assert.equal(stats.attack,2*unitAttributes(ordinary,b).attack);
 const forged=copy(s);unit(forged.battle,'吕布').statuses.ward.until++;
 assert.throws(()=>validateSave(forged),/无双/);
 const other=copy(s).battle,prior={...lu.contribution};
 advance(b,58,'fury');advance(other,58,'fury');
 assert.deepEqual(other,b);assert.ok(lu.contribution.damage-prior.damage>10000);
 assert.ok(lu.contribution.taken-prior.taken<500);
 advance(b,64,'fury');assert.ok(!lu.statuses.ward||lu.statuses.ward.percent!==90);
 assert.equal(lu.tacticCasts.breakout,2);assert.equal(specials(b).length,1);copy(s);
});
test('张辽从两翼连续推进击溃满编弓队，换边生效，护盾和兵力差可挡',()=>{
 for(const side of [0,1]){
  const s=opening('charge',{side}),b=s.battle;
  const impact=side===0?7:6;
  advance(b,impact-1,'charge',side);
  const liao=unit(b,'张辽'),target=b.sides[1-side].units.find(t=>t.id===liao.movementAim.targetId);
  assert.ok(liao.movementAim.path.length>=2);assert.equal(target.hp,3000);assert.equal(target.hp,target.initial);
  const guarded=copy(s).battle,guard=unit(guarded,target.name);
  setStatus(guarded,guard,'shield',4,{amount:1000});
  advance(guarded,impact,'charge',side);assert.ok(guard.hp>0);assert.equal(guard.status,'active');
  assert.equal(unit(guarded,'张辽').field.momentAt,impact);
  advance(b,impact,'charge',side);
  assert.equal(target.hp,0);assert.equal(target.status,'defeated');assert.equal(specials(b)[0].side,side);
  assert.equal(liao.field.momentAt,impact);copy(s);
 }
 const equal=opening('charge',{concentrate:false}).battle;
 advance(equal,7,'charge');assert.ok(unit(equal,'潘璋').hp>0);assert.equal(specials(equal).length,0);
 const s=momentGame('charge'),b=s.battle;
 assert.equal(deployUnit(b,unit(b,'张辽').id,4,3),null);assert.equal(lockDeployment(b),null);
 advance(b,20,'charge');assert.equal(specials(b).length,0);
});
test('战绩按实际阵营显示，回放倒退不提前揭示命中，文本安全转义',()=>{
 const labels=['曹军','吕军'],events=[{moment:'officer',text:'敌军 · 陈宫「锁谋」<敌将>',tick:33}];
 assert.match(officerHighlights(events,labels),/吕军 · 陈宫「锁谋」&lt;敌将&gt;/);
 assert.match(officerHighlights(events,labels,33),/陈宫/);
 assert.equal(officerHighlights(events,labels,32),'');
 assert.equal(officerHighlights(events,labels,38),'');
});
test('再奏、反施、无敌、仅两队的火计和单目标封谋不能获得额外效果',()=>{
 for(const [key,name,id] of [['fire','周瑜','wildfire'],['control','陈宫','silencePlan']]){
  const b=opening(key).battle,u=unit(b,name),skill=personalTactic(u,id),targets=b.sides[1].units.slice(0,key==='fire'?3:2);
  const check=(s,valid=()=>true)=>officerMoment(b,u,s,targets,null,valid);
  assert.equal(check(skill),key);
  assert.equal(check({...skill,reflected:true}),undefined);
  assert.equal(check({...skill,reprise:true}),undefined);
  assert.equal(check(skill,t=>t!==targets[0]),undefined);
  targets.pop();assert.equal(check(skill),undefined);
 }
});
