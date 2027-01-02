import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePair} from '../scripts/audit-battle-decisions.mjs';
import {battleStratagemProfile} from '../stratagems.mjs';
import {areaPreview,stratagemTargetIds} from '../stratagem-area-view.mjs';
import {finishTacticBond} from '../field-tactics.mjs';
import {stratagemHasEffect} from '../stratagem-area.mjs';
import {issueCommand,lockDeployment,stepBattle,validateSave,STRATAGEMS} from '../engine.mjs';
import {shieldAmount} from '../tactics.mjs';
import {hexDistance,sideCell} from '../hex-grid.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';

const p={key:'xiapi',swapped:false};
const at=(b,name)=>b.sides[0].units.find(u=>u.name===name);
const opening=seed=>{
 const {player:s}=preparePair({...p,seed});
 assert.equal(lockDeployment(s.battle),null);
 return s;
};

test('满攻坚的弓弩掩护按命中时的人数结算，不能用控住、倒戈、撤离或超距的弓弩补数',()=>{
 const b=opening().battle,g=at(b,'高顺');
 const archers=['貂蝉','陈宫','曹性'].map(n=>at(b,n));
 const t=b.sides[1].units.find(t=>t.status==='active');
 assert.equal(archers.length,3);
 assert.ok(archers.every(a=>hexDistance(a,g)<=2));
 const trigger=(hits=[t],link='bondSiege',props={})=>{
  const counts=[];
  finishTacticBond(b,g,{id:'spearThrust',name:'贯甲',...props},hits,{
   link,shield(u,n){if(u===g)counts.push(n);return 1;},signal(){},
  });
  return counts;
 };
 assert.deepEqual(trigger(),[.12]);
 assert.deepEqual(trigger([]),[]);
 assert.deepEqual(trigger([t],'bondSpear'),[]);
 assert.deepEqual(trigger([t],'bondSiege',{reprise:true}),[]);
 assert.deepEqual(trigger([t],'bondSiege',{reflected:true}),[]);
 const [d,c,a]=archers;
 a.x=0;
 for(const effect of ['stun','confuse','stasis','disarm']){
  d.statuses[effect]={until:3};
  assert.deepEqual(trigger(),[.06]);
  delete d.statuses[effect];
 }
 d.field.disarmUntil=4;
 assert.deepEqual(trigger(),[.06]);
 delete d.field.disarmUntil;
 d.field.turnedUntil=4;
 assert.deepEqual(trigger(),[.06]);
 c.withdrawing=true;
 assert.deepEqual(trigger(),[]);
 assert.match(FIELD_BONDS.bondSiege.actions.at(-1),/弓弩.*6%/);
 assert.doesNotMatch(FIELD_BONDS.bondSpear.actions.at(-1),/弓弩.*6%/);
});

for(const side of [0,1])test('疾风迅雷只衔接内圈战法突进，不重复延长军略或宝物，阵营 '+side,()=>{
 const swift=STRATAGEMS.swift,b={tick:30},profile={duration:13};
 const center=sideCell({x:3,y:3},side);
 const active={sourceTactic:'rush',until:34};
 const u={...center,side,statuses:{rapidAdvance:active}};
 const applies=x=>stratagemHasEffect(b,swift,u,profile,sideCell({x,y:3},side));
 assert.ok(applies(3)&&applies(4)&&!applies(5));
 active.until=44;
 assert.ok(!applies(3));
 u.statuses.rapidAdvance={sourceCommand:'swift',until:32};
 assert.ok(!applies(3));
 u.statuses.rapidAdvance={sourceTreasure:'horse',until:32};
 assert.ok(!applies(3));
 delete u.statuses.rapidAdvance;
 assert.ok(applies(5));
});

test('下邳实战，贯甲掩护不重复入账，张辽续吕布突进的预览、实际效果和读档相符',()=>{
 const s=opening(6),b=s.battle,g=at(b,'高顺'),lu=at(b,'吕布');
 let covered=false;
 // 留住首道军略，等横冲命中后再给吕布续突进。
 while(b.tick<100&&!b.result){
  stepBattle(b,{pauseForReinforcements:false});
  if(b.effects.some(e=>e.text?.includes('掩护高顺'))){
   const layers=g.statuses.shield.layers.filter(l=>l.source===g.id+':spearThrust');
   assert.equal(layers.length,1);
   assert.equal(layers[0].until,b.tick+25);
   assert.ok(shieldAmount(b,g)>0&&shieldAmount(b,g)<=g.maxHp);
   assert.ok(b.moments.some(m=>m.tick===b.tick&&m.text.includes('掩护高顺')));
   covered=true;
  }
  if(lu.statuses.rapidAdvance?.sourceTactic==='breakout')break;
 }
 assert.ok(covered);
 assert.equal(lu.statuses.rapidAdvance?.sourceTactic,'breakout');
 assert.ok(lu.statuses.rapidAdvance.until>b.tick);
 const forged=validateSave(structuredClone(s));
 at(forged.battle,'吕布').statuses.rapidAdvance.until++;
 assert.throws(()=>validateSave(forged),/突进/);
 const point={x:lu.x,y:lu.y},outer={x:lu.x+2,y:lu.y};
 const swift=STRATAGEMS.swift,preview=areaPreview(b,swift,{point});
 assert.match(preview.controls,/续至.*吕布/);
 assert.ok(preview.targetIds.includes(lu.id));
 assert.deepEqual(stratagemTargetIds(b,'swift',point),preview.targetIds);
 assert.ok(!areaPreview(b,swift,{point:outer}).targetIds.includes(lu.id));
 assert.ok(!stratagemTargetIds(b,'swift',outer).includes(lu.id));
 const profile=battleStratagemProfile(b,'swift');
 assert.equal(issueCommand(b,'swift',point),null);
 assert.equal(lu.statuses.rapidAdvance.until,b.tick+profile.duration+1);
 assert.equal(lu.statuses.rapidAdvance.sourceCommand,'swift');
 assert.equal(lu.statuses.rapidAdvance.sourceTactic,undefined);
 assert.ok(b.effects.some(e=>e.to===lu.id&&e.text?.includes('突进续至')));
 const copy=validateSave(JSON.parse(JSON.stringify(s)));
 for(let i=0;i<5;i++){stepBattle(b);stepBattle(copy.battle);}
 assert.deepEqual(copy.battle,b);
});
