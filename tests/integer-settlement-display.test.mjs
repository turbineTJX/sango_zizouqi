import './helpers/library-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {currentBattle} from './helpers/current-battle.mjs';
import {stepBattle,validateSave} from '../engine.mjs';
import {setStatus,absorbShield,shieldAmount,TACTICS_BOOK} from '../tactics.mjs';
import {battleInspectionStatusesMarkup} from '../battle-inspection-view.mjs';
import {OFFICER_STRATAGEMS,stratagemProfile,stratagemEffectText} from '../stratagems.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {PASSIVES} from '../passives.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {STATUS_DEFINITIONS} from '../data/design/battle-statuses.mjs';
import {supplyDuration} from '../information-display.mjs';
import {MOVES} from '../data/design/battle-branches.mjs';
import {BUILDING_DESIGNS} from '../data/design/buildings.mjs';
import {detailTable,listDetailTable} from '../ui-detail-table.mjs';
import {remainingDaysText,progressText,attributeText,playbackSpeedText} from '../number-rules.mjs';

const visible=html=>html.replace(/<[^>]*>/g,' ');

for(const side of [0,1])test('fractional shield and DOT settle whole counts on either side and resume deterministically: '+side,()=>{
 const {state,b,u,target}=currentBattle('thrust','spear',{side});
 setStatus(b,u,'shield',4.6,{amount:401.4,source:'integer-test',label:'整数护盾'});
 assert.equal(shieldAmount(b,u),401);
 assert.equal(u.statuses.shield.until,b.tick+6);
 assert.equal(absorbShield(b,u,21.7),0);
 assert.equal(shieldAmount(b,u),379);
 setStatus(b,u,'burn',4.6,{amount:100.6,sourceId:target.id,sourceName:target.name,sourceSkillName:'测试火伤'});
 assert.equal(u.statuses.burn.baseAmount,101);
 assert.equal(u.statuses.burn.until,b.tick+6);
 const copy=validateSave(structuredClone(state));
 for(let i=0;i<8;i++){
  stepBattle(b);stepBattle(copy.battle);
  for(const v of b.sides.flatMap(s=>s.units))for(const key of ['hp','intent','battleDamage','healed'])assert.ok(Number.isSafeInteger(v[key]),key);
  for(const effect of b.effects)for(const key of ['damage','healing','shieldAbsorbed'])if(effect[key]!==undefined)assert.ok(Number.isSafeInteger(effect[key]),key);
 }
 assert.deepEqual(state,copy);
 validateSave(structuredClone(state));
});

test('remaining work never shows zero days, incomplete research never shows complete, food estimates count whole days',()=>{
 assert.equal(remainingDaysText(.01),'1');assert.equal(remainingDaysText(2.01),'3');
 assert.equal(progressText(99.99),'99');assert.equal(progressText(100),'100');
 assert.equal(supplyDuration(19,10),'1 天');assert.equal(supplyDuration(9,10),'0 天');
});

test('integer rate displays preserve sub-unit speed and fractional calculations until settlement',()=>{
 const {b,u}=currentBattle('thrust','spear'),baseMove=unitAttributes(u,b).move;setStatus(b,u,'slow',4,{potency:1.15});
 const stats=unitAttributes(u,b),before=structuredClone(b);
 assert.ok(stats.move>0&&stats.move<1);
 const expectedMove=baseMove*(1-.5*1.15),expectedPercent=Math.round(expectedMove*100);
 assert.equal(stats.move,expectedMove);
 assert.equal(attributeText('move',stats.move),expectedPercent+'%');
 assert.notEqual(attributeText('attackSpeed',stats.attackSpeed),'0%');
 const html=battleInspectionStatusesMarkup(b,u);
 assert.doesNotMatch(visible(html),/\d+\.\d+/);
 assert.match(visible(html),new RegExp(Math.round(baseMove*100)+' → '+expectedPercent+'%'));
 assert.deepEqual(b,before,'viewing a rounded preview must not round the stored calculation');
});

test('面板只取整数值，保留名称、日期和输入精度，慢放以半速标示',()=>{
 const rows=[['建安2.3',-0.2,12.5]];
 assert.match(visible(listDetailTable({columns:[],rows})),/建安2\.3\s+0\s+13/);
 assert.match(visible(detailTable({groups:[{rows}]})),/建安2\.3\s+13/);
 assert.equal(rows[0][2],12.5);
 assert.deepEqual([.5,1,2,4].map(playbackSpeedText),['半速','1×','2×','4×']);
});

test('stratagem and ability descriptions show whole settlement amounts and durations',()=>{
 const fractionalCount=/\d+\.\d+\s*(?:人|点|格|次|队|回合|天|金|粮|倍|%|万)/;
 for(const item of [...Object.values(MOVES),...Object.values(BUILDING_DESIGNS)]){
  for(const key of ['description','enhancement','bonus','projectDescription'])assert.doesNotMatch(item[key]||'',fractionalCount,item.name);
 }
 assert.match(MOVES.spearThrust.description,/145%/);
 for(const [id,keys] of Object.entries(OFFICER_STRATAGEMS))for(const key of keys){
  const profile=stratagemProfile(key,{...OFFICER_BY_ID[id],role:'leader'});
  assert.doesNotMatch(stratagemEffectText(profile),fractionalCount,id+' '+key);
 }
 for(const [id,item] of Object.entries({...TACTICS_BOOK,...PASSIVES,...STATUS_DEFINITIONS}))for(const key of ['description','powerDescription','terrainDescription','tradeoff'])assert.doesNotMatch(item[key]||'',fractionalCount,id+' '+key);
});
