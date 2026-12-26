import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenario} from '../scenarios.mjs';
import {lockDeployment} from '../engine.mjs';
import {fieldAction} from '../field-actions.mjs';
import {rank} from '../field-rules.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {unitAttributes} from '../unit-stats.mjs';

const unit=(name,type)=>({id:OFFICER_CATALOG.find(o=>o.name===name).id,type,troops:3000,level:10});
for(const side of [0,1])for(const type of ['crossbow','longbow']){
 test(`满档弓将的两箭在四格起需要接应才能全额命中，${type} 第${side}方`,()=>{
  const allies=[unit('黄忠',type),unit('严颜','longbow'),unit('王平','baier')];
  const foes=[unit('夏侯惇','spear')];
  const {battle:b}=createScenario('custom-battle',319,20,null,{
   seed:319,terrain:'land',mapId:'plain-open',battleKind:'field',shieldPercent:0,
   ownTeam:side?foes:allies,enemyTeam:side?allies:foes
  });
  assert.equal(lockDeployment(b),null);
  assert.equal(rank(b,side,'bondArcher'),6);
  const [bow,second,guard]=b.sides[side].units,[target]=b.sides[1-side].units;
  const place=(u,x)=>Object.assign(u,{x:side?13-x:x,y:3});
  place(bow,2);place(second,0);place(guard,1);
  const volley=()=>{
   const hits=[];
   fieldAction(b,bow,{hit:(u,t,scale)=>{assert.equal(u,bow);assert.equal(t,target);hits.push(scale);return 1;}});
   return hits;
  };
  place(target,5);assert.deepEqual(volley(),[1,1]);
  place(target,6);b.tick+=5;assert.deepEqual(volley(),[]);
  b.tick++;assert.deepEqual(volley(),[.55,.55]);
  place(guard,5);b.tick+=6;assert.deepEqual(volley(),[1,1]);
  guard.statuses.stun={until:b.tick+7};b.tick+=6;assert.deepEqual(volley(),[.55,.55]);
  b.tick+=6;guard.disengage=true;assert.deepEqual(volley(),[.55,.55]);
  delete guard.disengage;
  const range=unitAttributes(bow,b).range;
  place(target,2+range+1);b.tick+=6;assert.deepEqual(volley(),[]);
  place(guard,2+range);assert.deepEqual(volley(),[1,1]);
  place(target,3);b.tick+=6;assert.deepEqual(volley(),[]);
 });
}
