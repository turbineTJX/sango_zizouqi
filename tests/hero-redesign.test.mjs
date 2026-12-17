import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer} from '../engine.mjs';
import {TACTICS_BOOK,SPECIAL_TACTICS,tacticOpening} from '../tactics.mjs';
import {validTacticLearning} from '../tactic-learning.mjs';
import {skillRoute} from '../passives.mjs';

test('荀彧保留内政特性，各分支独立掌握一至四招',()=>{const u=makeOfficer('person-255',3000,0,5,440211);assert.equal(SPECIAL_TACTICS[u.id],undefined);assert.equal(u.tacticLearning.special,false);assert.ok(validTacticLearning(u));assert.ok(skillRoute(u).includes('provision'));for(const p of Object.values(u.tacticLearning.byTroop))assert.ok(p.order.length>=1&&p.order.length<=4);});

test('条件加成只读取施放前已有状态和战意，不把本次破甲或受击收益算作铺垫',()=>{
 const b={tick:10},target={intent:59,statuses:{armorBreak:{until:10}}};
 const guan=TACTICS_BOOK['unique-person-99'],sima=TACTICS_BOOK['unique-person-226'];
 assert.equal(tacticOpening(b,guan,target).scale,0);
 target.statuses.armorBreak.until=11;assert.equal(tacticOpening(b,guan,target).scale,.9);
 assert.equal(tacticOpening(b,sima,target).highIntent,false);
 target.intent=60;assert.equal(tacticOpening(b,sima,target).scale,.65);
 assert.equal(tacticOpening(b,sima,target).drain,16);
 delete target.statuses.armorBreak;assert.equal(tacticOpening(b,guan,target).scale,0);
});
