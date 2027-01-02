import test from 'node:test';
import assert from 'node:assert/strict';
import {momentGame,playXiapiOrder} from '../scripts/officer-moments-lab.mjs';
import {lockDeployment,stepBattle,validateSave,issueCommand,settleBattle} from '../engine.mjs';
import {UPGRADES,PERSONAL_UPGRADES} from '../data/design/battle-branches.mjs';
import {personalTactic} from '../tactics.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {rank} from '../field-rules.mjs';
import {setStatus,hasStatus} from '../battle-status-effects.mjs';
import {officerHighlights} from '../battle-report-view.mjs';
import {battleUnitSummary} from '../battle-info.mjs';
import {battleInspectionBriefMarkup,battleInspectionContextMarkup} from '../battle-inspection-view.mjs';
import {tacticAimTargets,lockLead,rushBonus} from '../tactic-aim.mjs';
import {resolveBranch} from '../branch-effects.mjs';
import {currentBattle} from './helpers/current-battle.mjs';

const copy=s=>validateSave(JSON.parse(JSON.stringify(s)));
const unit=(b,name)=>b.sides.flatMap(s=>s.units).find(u=>u.name===name);
const hits=(b,name,move)=>b.effects.filter(e=>e.name===name&&e.label===move&&e.damage>0);
const reports=b=>(b.moments||[]).filter(m=>m.moment==='officer');
function advance(b,tick,side=0){
 while(b.tick<tick&&!b.result)stepBattle(b,{aiSides:[1-side],pauseForReinforcements:false});
}
function opening(key,options){
 const s=momentGame(key,options);
 assert.equal(lockDeployment(s.battle),null);
 return s;
}

test('普通进阶共用说明，个人战法继承原效果，貂蝉保留基础封谋',()=>{
 for(const [id,move,type] of [['person-246','wildfire','archer'],['person-447','silencePlan','crossbow'],['liao','rush','tigerCavalry'],['person-661','breakout','cavalry']]){
  const other=Object.keys(UPGRADES).find(k=>UPGRADES[k]===move&&k!==id&&!PERSONAL_UPGRADES[k]);
  const skill=personalTactic({id,type},move);
  assert.ok(skill.upgrade);
  if(skill.personalBonus)assert.equal(skill.personalBonus,id);
  else if(other)assert.deepEqual(skill,personalTactic({id:other,type},move));
  assert.doesNotMatch(skill.description,/升[一二三]档|每战额外|一击溃敌/);
 }
 const diao=personalTactic({id:'person-425',type:'crossbow'},'silencePlan');
 assert.equal(diao.name,'封谋');assert.equal(diao.upgrade,undefined);
 assert.doesNotMatch(diao.description,/神算|燎原/);
});

test('原主目标在锁区内着火，燎原才能扩到整片。扑灭、离开锁区、普通火计均不扩围',()=>{
 const s=opening('fire'),b=s.battle;
 assert.equal(rank(b,0,'bondWind'),5);advance(b,29);
 assert.equal(unit(b,'周瑜').tacticAim.skillId,'wildfire');
 const zhou=unit(b,'周瑜'),aim=zhou.tacticAim;
 assert.match(Object.fromEntries(battleUnitSummary(b,zhou))['战法配合'],/于禁/);
 const cold=copy(s).battle,caster=unit(cold,'周瑜'),main=unit(cold,'于禁');
 const skill=personalTactic(caster,'wildfire');
 const count=(s=skill)=>tacticAimTargets(cold,caster,aim,s,{impact:true}).length;
 setStatus(cold,main,'burn',3,{amount:10});
 assert.ok(count()>2);assert.equal(count({...skill,upgrade:null}),2);
 main.x=12;assert.ok(count()<=2);
 const other=copy(s).battle;
 assert.equal(issueCommand(other,'fireSignal',{x:6,y:2,rotation:0}),null);
 stepBattle(b);stepBattle(other);
 const normal=hits(b,'周瑜','燎原'),lit=hits(other,'周瑜','燎原');
 assert.equal(normal.length,2);assert.ok(lit.length>normal.length);
 assert.ok(normal.every(e=>lit.some(f=>f.to===e.to&&f.damage>e.damage)));
 assert.ok(lit.every(e=>aim.cells.some(c=>c.x===e.x&&c.y===e.y)));copy(s);
 const wide=opening('fire',{scheme:true,leadTroops:7000});
 assert.equal(rank(wide.battle,0,'bondScheme'),4);
 advance(wide.battle,23);
 assert.ok(hits(wide.battle,'周瑜','燎原').length>normal.length);copy(wide);
});

test('燎原需要命中前两处火势，疑兵、原目标移走、再奏和反制不能引爆',()=>{
 const b=opening('fire').battle,u=unit(b,'周瑜'),[a,c,d]=b.sides[1].units.filter(t=>t.status==='active');
 const skill=personalTactic(u,'wildfire');
 const cast=(targets=[a,c,d],flags={})=>{
  const scales=[];
  resolveBranch(b,u,{...skill,...flags},targets[0],{targets,aim:{targetId:a.id}},{
   eligible:t=>t!==d,hit:(_,k)=>scales.push(k),status(){},signal(){},boosted:x=>x,power:100
  });
  return scales;
 };
 setStatus(b,a,'burn',3,{amount:10});setStatus(b,d,'burn',3,{amount:10});
 assert.deepEqual(cast(),[2.4,2.4,2.4]);
 setStatus(b,c,'burn',3,{amount:10});
 assert.deepEqual(cast(),[3,3,3]);
 assert.deepEqual(cast([a,{...c,isDecoy:true}]),[2.4,2.4]);
 assert.deepEqual(cast([c,{...a,id:'other'}]),[2.4,2.4]);
 for(const flags of [{reprise:true},{reflected:true}])assert.deepEqual(cast([a,c],flags),[2.4,2.4]);
});
test('战意落后时锁谋仍延长封技，奇兵提供破甲，坚定仍能免控',()=>{
 const s=opening('control'),b=s.battle;advance(b,32);
 const m=unit(b,'陈宫');assert.equal(m.tacticAim.skillId,'silencePlan');
 const guarded=copy(s).battle;setStatus(guarded,unit(guarded,'于禁'),'resolve',4);
 stepBattle(guarded);assert.ok(!unit(guarded,'于禁').statuses.seal);
 stepBattle(b);
 for(const name of ['于禁','曹彰']){
  const t=unit(b,name);
  assert.equal(t.statuses.seal.sourceId,m.id);
  assert.ok(t.statuses.seal.until-b.tick-1>2);
  assert.ok(t.statuses.armorBreak);
  assert.notEqual(t.statuses.confuse?.sourceId,m.id);
 }
 assert.match(reports(b).find(m=>m.text.includes('锁谋')).text,/封技/);copy(s);
});

for(const seed of [8886,8914])test('大乔先振军，锁谋逐队判定混乱，成功与抵抗均可续战 '+seed,()=>{
 const s=opening('support',{leadTroops:8000,seed}),b=s.battle;
 advance(b,16);
 const chen=unit(b,'陈宫');
 assert.ok(b.effects.some(e=>e.to===chen.id&&e.name==='大乔'&&e.intentRestored>0));
 advance(b,18);
 const raw=JSON.stringify(s),rows=Object.fromEntries(battleUnitSummary(b,chen));
 assert.match(rows['战法配合'],/张飞.*混乱/);assert.equal(JSON.stringify(s),raw);
 const saved=copy(s),guarded=copy(s).battle;
 setStatus(guarded,unit(guarded,'张飞'),'resolve',4);stepBattle(guarded);
 assert.ok(!unit(guarded,'张飞').statuses.confuse);
 stepBattle(b);stepBattle(saved.battle);assert.deepEqual(saved.battle,b);
 for(const name of ['张飞','赵云']){
  const t=unit(b,name);assert.equal(t.statuses.seal.sourceId,chen.id);
  if(seed===8886&&name==='张飞'){
   assert.ok(!t.statuses.confuse);
   assert.ok(b.effects.some(e=>e.from===chen.id&&e.to===t.id&&e.text==='混乱未成功'));
  }else{
   assert.equal(t.statuses.confuse?.sourceId,chen.id);
   assert.ok(t.statuses.confuse.until>b.tick+1);
  }
 }
 copy(s);
});

test('锁谋使用命中前的战意，不追认自己的扣减，友军失去牵制或只命中一队没有混乱',()=>{
 const b=opening('control').battle;advance(b,32);
 const u=unit(b,'陈宫'),targets=['于禁','曹彰'].map(n=>unit(b,n));
 u.intent=70;targets[0].intent=61;targets[1].intent=21;
 const skill=personalTactic(u,'silencePlan'),calls=[],scales=[];
 const cast=ts=>resolveBranch(b,u,skill,ts[0],{targets:ts},{
  hit:(_,k)=>scales.push(k),eligible:()=>true,status:()=>true,drain:(t,n)=>{t.intent-=n;},control:(t,n)=>calls.push([t.name,n])
 });
 cast(targets);assert.deepEqual(calls,[['曹彰',4]]);
 assert.deepEqual(scales,[.8,2]);
 u.intent=100;cast(targets);assert.deepEqual(scales.slice(-2),[2,2.3]);
 calls.length=0;cast([targets[1]]);assert.deepEqual(calls,[]);
 assert.equal(scales.at(-1),.8);
 for(const a of b.sides[0].units)if(a!==u)setStatus(b,a,'stun',3);
 assert.equal(lockLead(b,u,targets[1]),null);cast(targets);assert.deepEqual(calls,[]);
 assert.deepEqual(scales.slice(-2),[.8,.8]);
});

test('破计只针对已经受保护的敌军，先牵制才削盾。普通识破与重复保护不叠加',()=>{
 const {b,u,target:t,ally}=currentBattle('discern','spear',{holder:'person-61'});
 const events=[];
 const cast=(upgrade=personalTactic(u,'discern').upgrade)=>{
  events.length=0;
  resolveBranch(b,u,{id:'discern',upgrade},t,null,{
   eligible:()=>true,power:175,hit:(_,k)=>events.push(k),shave:(_,n)=>events.push('削盾'+n),
   drain:(_,n)=>events.push('扣'+n),status:(_,key,n)=>events.push(key+n)
  });
  return [...events];
 };
 assert.deepEqual(cast(),[1.1,'扣6']);
 setStatus(b,t,'rapidAdvance',3);
 assert.deepEqual(cast(),[3.3,'扣14','seal3']);
 setStatus(b,t,'shield',4,{source:'guard',amount:600});
 assert.deepEqual(cast(null),[1.1]);
 assert.deepEqual(cast(),['削盾350',3.3,'扣14','seal3']);
 u.x=2;
 assert.deepEqual(cast(),[2.2,'扣14','seal3']);
 Object.assign(ally,{x:4,y:3});
 assert.deepEqual(cast(),['削盾350',3.3,'扣14','seal3']);
 ally.withdrawing=true;
 assert.deepEqual(cast(),[2.2,'扣14','seal3']);
});
test('破阵按实际走过的路径增伤，不把计划中尚未抵达的格子算进去',()=>{
 const b=opening('charge').battle,u=unit(b,'张辽'),t=unit(b,'潘璋');
 const s=personalTactic(u,'rush'),scales=[];
 for(let n=0;n<=3;n++){
  resolveBranch(b,u,s,t,{movement:true,path:Array(n).fill({})},{
   hit:(_,k)=>scales.push(k),eligible:()=>true,drain(){},control(){},signal(){}
  });
  assert.equal(rushBonus(n),5+10*n);
  assert.ok(Math.abs(scales[n]-2.2*(1.05+n*.1))<1e-9);
 }
});

test('破阵按当前武技、兵种、暴击与防护结算，双方换边仍生效',()=>{
 for(const side of [0,1]){
  const s=opening('charge',{side}),b=s.battle;
  const impact=side===0?7:6;
  advance(b,impact-1,side);
  const liao=unit(b,'张辽'),target=b.sides[1-side].units.find(t=>t.id===liao.movementAim.targetId);
  assert.ok(liao.movementAim.path.length>=2);assert.equal(target.hp,target.initial);
  const guarded=copy(s).battle,guard=unit(guarded,target.name);
  setStatus(guarded,guard,'shield',4,{amount:1000});
  advance(guarded,impact,side);advance(b,impact,side);
  assert.ok(target.hp>0&&target.hp<guard.hp);
  assert.equal(reports(b).find(m=>m.text.includes('破阵')).side,side);copy(s);
 }
});

test('同一预算重兵侧击能打出高伤，满编击溃要靠实际伤害',()=>{
 const charge=(leadTroops,seed=8913)=>{
  const s=opening('charge',{leadTroops,seed}),b=s.battle;
  for(const army of b.sides)assert.equal(army.units.reduce((n,u)=>n+u.initial,0),18000);
  advance(b,6);const target=unit(b,'潘璋');assert.equal(target.hp,3000);
  const saved=copy(s);stepBattle(b);stepBattle(saved.battle);assert.deepEqual(saved.battle,b);
  const [e]=hits(b,'张辽','破阵');assert.equal(e.to,target.id);
  assert.equal(target.initial-target.hp,e.damage);copy(s);return e;
 };
 const normal=[3000,4000,5000,6000,7000,8000].map(n=>charge(n));
 assert.ok(normal.every((e,i)=>!e.critical&&e.damage<3000&&(!i||e.damage>normal[i-1].damage)));
 const crit=charge(8000,11721);assert.ok(crit.critical);assert.equal(crit.damage,3000);
});

test('下邳貂蝉先封曹操，横冲前用疾风迅雷才能抢出普攻并获减伤。保护消失后攻速恢复',()=>{
 const s=opening('fury',{sixth:'hou',south:true}),b=s.battle;
 advance(b,28);
 const lu=unit(b,'吕布'),cao=unit(b,'曹操');
 assert.equal(cao.statuses.seal.sourceId,unit(b,'貂蝉').id);
 const rows=Object.fromEntries(battleUnitSummary(b,lu));
 assert.match(rows['战法配合'],/曹操.*突进/);assert.match(rows['军略重整'],/横冲/);
 assert.match(battleInspectionBriefMarkup(b,lu),/战法配合.*曹操.*军略重整.*横冲/);
 assert.doesNotMatch(battleInspectionContextMarkup(b,lu),/战法配合|军略重整/);
 const other=copy(s).battle,unmarked=copy(s).battle;
 delete unit(unmarked,'曹操').statuses.seal;
 for(const state of [b,unmarked])assert.equal(issueCommand(state,'swift',{x:4,y:2,rotation:0}),null);
 const saved=copy(s);
 for(const state of [b,unmarked,other,saved.battle])stepBattle(state);
 assert.deepEqual(saved.battle,b);
 assert.equal(lu.cooldown,0);assert.ok(lu.statuses.ward.percent>0);
 const base=unitAttributes(unit(other,'吕布'),other);
 for(const state of [unmarked,other]){
  const u=unit(state,'吕布');assert.ok(!u.statuses.ward);assert.ok(u.cooldown>0);
 }
 assert.equal(unitAttributes(lu,b).attackInterval,base.attackInterval*.6);
 assert.ok(!Object.fromEntries(battleUnitSummary(b,lu))['军略重整']);
 const copyAfter=copy(s);advance(b,34);advance(copyAfter.battle,34);
 assert.deepEqual(copyAfter.battle,b);assert.ok(!lu.statuses.ward);
 // An ally's shield keeps the protected charge active after the ward expires.
 assert.ok(hasStatus(b,lu,'shield'));
 assert.equal(unitAttributes(lu,b).attackInterval,base.attackInterval*.6);
 advance(b,37);advance(copyAfter.battle,37);
 assert.deepEqual(copyAfter.battle,b);assert.ok(hasStatus(b,lu,'rapidAdvance'));
 assert.ok(!hasStatus(b,lu,'ward')&&!hasStatus(b,lu,'shield'));
 assert.equal(unitAttributes(lu,b).attackInterval,base.attackInterval);
});

test('下邳重整后两次横冲独立结算，普通突进单独生效时不加攻速或减伤',()=>{
 const s=opening('fury',{sixth:'cao',seed:8907}),b=s.battle,lu=unit(b,'吕布');
 // Wait until Cao Ren's shield is gone before restoring the second breakout.
 const orders=[[26,'disrupt',7,5],[54,'swift',3,3]];
 let restored;
 while(!b.result){
  stepBattle(b,{pauseForReinforcements:false});
  if(restored)stepBattle(restored.battle,{pauseForReinforcements:false});
  if(hits(b,'吕布','横冲').length){
   assert.ok(lu.statuses.rapidAdvance);
   assert.notEqual(lu.statuses.ward?.sourceTactic,'breakout');
   const before=unitAttributes(lu,b),noAdvance=structuredClone(lu);
   delete noAdvance.statuses.rapidAdvance;
   const after=unitAttributes(noAdvance,b);
   for(const k of ['attack','attackInterval','damageReduction'])assert.equal(before[k],after[k]);
   assert.ok(!Object.hasOwn(lu.field,'momentAt'));
   if(!restored)restored=copy(s);
  }
  if(b.result)break;
  playXiapiOrder(b,orders);
  if(restored)playXiapiOrder(restored.battle,orders);
 }
 assert.equal(lu.tacticCasts.breakout,2);assert.equal(lu.tacticRestored.breakout,1);
 assert.deepEqual(restored.battle,b);copy(s);
 const lines=reports(b).filter(m=>m.text.includes('吕布「横冲'));
 assert.equal(lines.length,2);assert.ok(lines.every(m=>m.text.includes('实际损兵')));
 assert.doesNotMatch(lines.map(m=>m.text).join(''),/[一二三]档/);
 settleBattle(s);assert.deepEqual(reports(s.report),reports(b));copy(s);
});

test('战绩按实际阵营显示，回放倒退不提前揭示命中，文本安全转义',()=>{
 const labels=['曹军','吕军'],events=[{moment:'officer',text:'敌军 · 陈宫「锁谋」<敌将>',tick:33}];
 assert.match(officerHighlights(events,labels),/吕军 · 陈宫「锁谋」&lt;敌将&gt;/);
 assert.match(officerHighlights(events,labels,33),/陈宫/);
 assert.equal(officerHighlights(events,labels,32),'');
 assert.equal(officerHighlights(events,labels,38),'');
});
