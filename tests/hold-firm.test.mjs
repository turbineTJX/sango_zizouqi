import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {COMMAND_RESOURCE,issueCommand,lockDeployment,unitAttributes,validateSave} from '../engine.mjs';
import {STRATAGEMS,battleStratagemProfile,stratagemEffectText} from '../stratagems.mjs';
import {areaPreview} from '../stratagem-area-view.mjs';
import {sideCell} from '../hex-grid.mjs';
import {setStatus} from '../tactics.mjs';

function fixture(side=0){
 const sima='person-226',entry=(id,type='spear')=>({id,type,troops:3000,level:5,retreatAt:null});
 const own=[sima,'gao','wen','yan'].map(id=>entry(id));
 const foes=[entry('dun'),entry('jin'),entry('yuanxia','archer')];
 const state=createScenario('custom-battle',321,null,null,{seed:321,terrain:'land',
  ownTeam:side?foes:own,enemyTeam:side?own:foes,[side?'enemyTeamRoles':'ownTeamRoles']:{leader:sima,advisor:sima}});
 const b=state.battle,resource=side?b.enemyCommand:b;
 assert.equal(lockDeployment(b),null);
 resource.commandProgress=COMMAND_RESOURCE.capacity;
 const place=(army,id,x,y)=>Object.assign(b.sides[army].units.find(u=>u.id===id),sideCell({x,y},side));
 const front=place(side,sima,5,3),rear=place(side,'gao',4,3),hurt=place(side,'wen',4,4),outside=place(side,'yan',0,0);
 const enemies=[place(1-side,'dun',6,3),place(1-side,'jin',6,2),place(1-side,'yuanxia',5,4)];
 const point={...sideCell(front,0),rotation:0},profile=battleStratagemProfile(b,'holdFirm',side);
 const cast=()=>issueCommand(b,'holdFirm',point,side);
 return {b,state,resource,front,rear,hurt,outside,enemies,point,profile,cast};
}

for(const side of [0,1])test('坚壁待变按队结算受围、解控和普通掩护，阵营 '+side,()=>{
 const {b,state,resource,front,rear,hurt,outside,point,profile,cast}=fixture(side);
 const scaled=n=>Math.round(profile.power*n);
 for(const key of ['stun','confuse','seal'])assert.notEqual(setStatus(b,hurt,key,10),false);
 const preview=areaPreview(b,STRATAGEMS.holdFirm,{point,side});
 assert.deepEqual(new Set(preview.targetIds),new Set([front.id,rear.id,hurt.id]));
 assert.equal(profile.duration,scaled(5));
 const detail=stratagemEffectText(profile);
 for(const text of ['45% 持续 '+scaled(5),'60% 持续 '+scaled(6),'坚定 '+scaled(4)])assert.ok(detail.includes(text));
 assert.equal(cast(),null);
 assert.equal(resource.commandProgress,0);
 for(const [unit,percent,base] of [[front,60,6],[rear,45,5],[hurt,60,6]]){
  const {ward}=unit.statuses;
  assert.equal(ward.percent,percent);
  assert.equal(ward.duration,scaled(base));
  assert.equal(ward.until,b.tick+scaled(base)+1);
  assert.equal(Math.round(unitAttributes(unit,b).damageReduction*100),percent);
 }
 assert.equal(outside.statuses.ward,undefined);
 assert.equal(front.statuses.resolve,undefined);
 assert.equal(rear.statuses.resolve,undefined);
 for(const key of ['stun','confuse','seal'])assert.equal(hurt.statuses[key],undefined);
 assert.equal(hurt.statuses.resolve.duration,scaled(4));
 assert.equal(hurt.statuses.resolve.until,b.tick+scaled(4)+1);
 assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))).battle,b);
});

test('坚壁待变不把远程、失去拦截能力或正在撤离的邻敌计作围攻',()=>{
 for(const key of ['stun','confuse','withdrawing']){
  const {b,front,enemies,cast}=fixture();
  if(key==='withdrawing')enemies[1].withdrawing=true;
  else assert.notEqual(setStatus(b,enemies[1],key,10),false);
  assert.equal(cast(),null);
  assert.equal(front.statuses.ward.percent,45);
  assert.equal(front.statuses.resolve,undefined);
 }
});

test('坚壁待变无接战也无控制时保留军略，远离敌人也可单独解控',()=>{
 const {b,resource,enemies,front,rear,cast}=fixture();
 enemies.forEach((e,i)=>Object.assign(e,{x:11,y:i}));
 assert.equal(cast(),'范围内没有合法目标');
 assert.equal(resource.commandProgress,COMMAND_RESOURCE.capacity);
 setStatus(b,rear,'seal',10);
 assert.equal(cast(),null);
 assert.equal(front.statuses.ward.percent,45);
 assert.equal(rear.statuses.ward.percent,60);
 assert.ok(rear.statuses.resolve);
});

test('坚壁待变旧档保留35%与50%的原始到期回合，拒绝错配时长和错误施放记录',()=>{
 const {b,state,front,hurt,cast}=fixture();
 setStatus(b,hurt,'seal',10);
 assert.equal(cast(),null);
 const saved=JSON.parse(JSON.stringify(state)),source=saved.battle.lastCommand.source;
 source.duration=Math.round(source.power*3);
 for(const u of saved.battle.sides[0].units){
  const {ward,resolve}=u.statuses;
  if(!ward)continue;
  ward.percent=resolve?50:35;
  ward.duration=Math.round(source.power*(resolve?4:3));
  ward.until=ward.castTick+ward.duration+1;
 }
 assert.deepEqual(validateSave(structuredClone(saved)).battle,saved.battle);
 const wrong=structuredClone(saved);
 wrong.battle.sides[0].units.find(u=>u.id===front.id).statuses.ward.percent=60;
 assert.throws(()=>validateSave(wrong),/军略来源或持续时间无效/);
 source.duration++;
 assert.throws(()=>validateSave(saved),/军略施放来源无效/);
});
