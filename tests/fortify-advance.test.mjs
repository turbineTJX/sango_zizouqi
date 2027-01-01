import assert from 'node:assert/strict';
import test from 'node:test';
import {prepareDecision,orderDecision} from '../scripts/audit-battle-decisions.mjs';
import {COMMAND_RESOURCE,STRATAGEMS,deployUnit,issueCommand,lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {areaPreview} from '../stratagem-area-view.mjs';
import {battleStratagemProfile} from '../stratagems.mjs';
import {fortifyShield,stratagemAreaTargets} from '../stratagem-area.mjs';
import {hexDistance,sideCell} from '../hex-grid.mjs';
import {shieldAmount,setStatus,unitTactics} from '../tactics.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {battleInspectionBriefMarkup} from '../battle-inspection-view.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {chooseBattleFormation} from '../battle-formations.mjs';

for(const side of [0,1])test('金城汤池在落点、相邻格和外圈的预览、实际护盾、读档一致，阵营 '+side,()=>{
 const s=prepareDecision({key:'hefei'}),b=s.battle;
 assert.equal(lockDeployment(b),null);
 const army=b.sides[side],resource=side?b.enemyCommand:b;
 resource.commandProgress=COMMAND_RESOURCE.capacity;
 const profile=battleStratagemProfile(b,'fortify',side);
 const point=sideCell({x:4,y:3},side);
 const [a,c,d]=army.units.filter(u=>u.status==='active');
 for(const [i,u] of [a,c,d].entries())Object.assign(u,sideCell({x:4+i,y:3},side));
 const targets=stratagemAreaTargets(b,STRATAGEMS.fortify,point,side);
 const preview=areaPreview(b,STRATAGEMS.fortify,{point,side});
 assert.ok([a,c,d].every(u=>preview.targetIds.includes(u.id)));
 const estimate=targets.map(u=>fortifyShield(b,u,profile,point));
 assert.equal((preview.svg.match(/area-inner/g)||[]).length,targets.filter(u=>hexDistance(u,point)<=1).length);
 assert.ok(preview.controls.includes('护盾合计 '+estimate.reduce((n,h)=>n+h.amount,0)));
 assert.equal(issueCommand(b,'fortify',point,side),null);
 for(const [i,u] of targets.entries()){
  const layer=u.statuses.shield.layers.find(l=>l.sourceCommand==='fortify');
  assert.equal(layer.amount,estimate[i].amount);
  assert.equal(layer.amount,Math.round(u.maxHp*profile.power*(hexDistance(point,u)<=1?.45:.18)));
 }
 assert.deepEqual(validateSave(structuredClone(s)).battle,b);
});

test('外圈盾与已有护盾共用总上限，预览只算本次能给出的量',()=>{
 const b=prepareDecision({key:'hefei'}).battle;
 lockDeployment(b);
 const u=b.sides[0].units.find(u=>u.status==='active'),point={x:u.x+2,y:u.y};
 setStatus(b,u,'shield',9,{amount:u.maxHp-70,source:'other'});
 const p=battleStratagemProfile(b,'fortify');
 assert.deepEqual(fortifyShield(b,u,p,point),{close:false,amount:70});
 b.commandProgress=COMMAND_RESOURCE.capacity;
 assert.equal(issueCommand(b,'fortify',point),null);
 assert.equal(shieldAmount(b,u),u.maxHp);
});

for(const [id,type,name] of [['spearThrust','spear','高顺'],['splitArmor','halberd','凌统']]){
 for(const side of [0,1])test(name+'突进只放大削盾，未持盾时不增伤，阵营 '+side,()=>{
  const holder=OFFICER_CATALOG.find(o=>o.name===name).id;
  const fight=(rapid,shield)=>{
   const x=currentBattle(id,type,{side,holder}),{b,u,target}=x;
   assert.ok(unitTactics(u).some(t=>t.id===id&&t.upgrade));
   readyCurrent(x,id);
   if(rapid)setStatus(b,u,'rapidAdvance',4);
   if(shield)setStatus(b,target,'shield',5,{amount:shield,source:'other'});
   if(!side&&rapid&&shield)assert.match(battleInspectionBriefMarkup(b,u),/削盾上限已翻倍/);
   stepBattle(b,{aiSides:[]});
   const hits=b.effects.filter(e=>e.from===u.id&&e.to===target.id);
   assert.equal(u.tacticCasts[id],1);
   // The isolated power comparison injects statuses. The live cast test covers save provenance.
   return {damage:target.initial-target.hp,removed:hits.reduce((n,e)=>n+(e.shieldRemoved||0),0),notice:hits.some(e=>e.tacticCooperation&&e.text.includes('突进多削盾'))};
  };
  const normal=fight(false,3000),rush=fight(true,3000);
  assert.ok(normal.removed>0&&!normal.notice);
  assert.ok(Math.abs(rush.removed-normal.removed*2)<=1&&rush.notice);
  assert.equal(fight(true,50).notice,false);
  assert.deepEqual(fight(false,0),fight(true,0));
 });
}

test('同一局官渡可以先调辛评入场或先给在场部队加盾，电脑保持原军略和队列',()=>{
 const p={key:'guandu',variant:'area'},s=prepareDecision(p),b=s.battle;
 lockDeployment(b);
 while(b.commandProgress<COMMAND_RESOURCE.capacity&&!b.result)stepBattle(b);
 const other=structuredClone(s);
 assert.equal(orderDecision(b,p)[1],'reinforce');
 assert.ok(b.sides[0].units.some(u=>u.name==='辛评'&&u.status==='active'));
 assert.equal(orderDecision(other.battle,{...p,variant:'reverse'})[1],'fortify');
 assert.deepEqual(other.battle.enemyCommand,b.enemyCommand);
 assert.deepEqual(other.battle.sides[1],b.sides[1]);
 validateSave(s);validateSave(other);
});

test('张辽实放疾风迅雷，高顺贯甲削去曹洪的盾并护住同伴，读档后重复结算一致',()=>{
 const team=(names,types,sizes)=>names.split(' ').map((name,i)=>({
  id:OFFICER_CATALOG.find(o=>o.name===name).id,type:types.split(' ')[i],troops:sizes[i]*1000,
  level:8,first:true,retreatAt:null
 }));
 const ownTeam=team('张辽 高顺 吕布 臧霸 陈宫 貂蝉','tigerCavalry baier tigerCavalry greatHalberd crossbow crossbow',[4,8,8,4,3,3]);
 const enemyTeam=team('曹操 曹仁 曹洪 李典 于禁 满宠','baier greatHalberd greatHalberd crossbow baier crossbow',[4,9,5,5,4,3]);
 const s=generateBattle({seed:8913,terrain:'land',mapId:'plain-open',battleKind:'field',limit:480,ownTeam,enemyTeam,
  ownTeamRoles:{leader:ownTeam[0].id,advisor:ownTeam[4].id},enemyTeamRoles:{leader:enemyTeam[0].id,advisor:enemyTeam[5].id}});
 const b=s.battle;
 assert.equal(chooseBattleFormation(b,'a1','wedge'),null);
 for(const [i,c] of ['31','41','42','40','32','46'].entries())assert.equal(deployUnit(b,ownTeam[i].id,+c[0],+c[1]),null);
 assert.equal(lockDeployment(b),null);
 while(b.tick<24)stepBattle(b);
 assert.equal(issueCommand(b,'swift',{x:7,y:2,rotation:0}),null);
 const copy=validateSave(structuredClone(s)),until=b.tick+battleStratagemProfile(b,'swift').duration;
 let hit;
 while(!hit&&!b.result&&b.tick<until){
  stepBattle(b);stepBattle(copy.battle);
  hit=b.effects.find(e=>e.from===ownTeam[1].id&&e.to===enemyTeam[2].id&&e.shieldRemoved);
 }
 assert.deepEqual(copy.battle,b);
 assert.ok(hit?.shieldRemoved>0);
 assert.equal(hit.label,'贯甲');
 assert.ok(hit.outcome.some(o=>o.id===ownTeam[0].id&&o.changes.some(change=>change.startsWith('护盾 '))));
 assert.ok(b.moments.some(m=>m.tick===b.tick&&/高顺.*护盾.*曹洪.*突进多削盾/.test(m.text)));
 validateSave(s);
});
