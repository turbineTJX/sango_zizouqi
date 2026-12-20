import test from 'node:test';
import assert from 'node:assert/strict';
import {skills} from '../scripts/officer-signatures.mjs';
import {tacticMotion} from '../battle-tactic-motion.mjs';
import {castVisualEvents,drawCastSource,drawCastTarget} from '../battle-cast-animation.mjs';
import {battleActionKind} from '../battle-presentation.mjs';
import {createTroopModel,animateTroopModel} from '../art-troop-models.mjs';
import {createSiegeModel} from '../art-siege-models.mjs';
import {animateModelParts} from '../art-model-parts.mjs';
import {stepBattle,validateSave} from '../engine.mjs';
import {withMotionBattle} from './helpers/tactic-motion-battles.mjs';

function receipt(label,extra={}) {
  return Object.freeze({skill:true,from:'unit',to:'target',label,damage:30,side:0,phase:'impact',...extra});
}
// Ignore paint styles deliberately. A palette swap alone cannot satisfy the
// requirement for two visibly different ranks of the same tactic.
function geometry(event,t,prefs={},source=false) {
  const operations=[];
  const ctx=new Proxy({}, {get:(_,key)=>(...args)=>{
    assert(args.every(x=>typeof x!=='number'||Number.isFinite(x)),String(key));
    operations.push([key,...args]);
  }});
  const fx={ctx,...prefs},a={x:90,y:135},b={x:300,y:135};
  if(source)drawCastSource(fx,event,t,a,96);
  else drawCastTarget(fx,event,t,a,b,96);
  return operations;
}
test('all fixed tactics have a shared movement and visually distinct advanced strokes',()=>{
  const seen=new Set();
  for(const {skill,advanced} of skills) {
    const a=receipt(skill),b=receipt(advanced),base=tacticMotion(a),up=tacticMotion(b);
    assert.equal(base.up,false);assert.equal(up.up,true);
    assert.equal(base.stroke,up.stroke);assert.equal(battleActionKind(a),battleActionKind(b));
    assert(!seen.has(base.stroke),skill);seen.add(base.stroke);
    const frames=e=>[.19,.38,.52,.64,.81].map(t=>geometry(e,t));
    assert.notDeepEqual(frames(a),frames(b),skill);
    for(const event of [a,b]){
      assert.deepEqual(geometry(event,.64),geometry(event,.64),event.label);
      assert.deepEqual(geometry(event,.23),[]);
      assert.deepEqual(geometry(event,1),[]);
      assert.deepEqual(geometry(event,.38,{reduced:true}),[]);
      assert.deepEqual(geometry(event,.63,{reduced:true}),geometry(event,.79,{reduced:true}));
      assert(geometry(event,.18,{},true).length>0);
      assert.deepEqual(geometry(receipt(event.label,{missed:true,damage:0}),.65),[]);
      assert.deepEqual(geometry(receipt(event.label,{resolution:{success:false},damage:0}),.65),[]);
    }
  }
  assert.equal(seen.size,skills.length);
});
test('plain attacks, military orders, recurring damage and old dispels cannot borrow the cavalry upgrade',()=>{
  for(const extra of [{skill:false},{ongoing:true},{damageKind:'dot'},{militaryOrder:true},{visual:'banner'},{phase:'cast'},{combo:{}},{abilityKind:'trait'}])
    assert.equal(tacticMotion(receipt('破阵',extra)),null);
  assert.equal(tacticMotion(receipt('八百破阵')),null);
  const shot=receipt('攒射'),rows=castVisualEvents([shot,shot]);
  assert.equal(rows.length,1);assert.equal(rows[0].damage,60);
  const block=receipt('贯甲',{damage:0,shieldAbsorbed:24});
  assert.notDeepEqual(geometry(block,.6),geometry(receipt('贯甲'),.6));
});
test('tower shots, splash impacts and shields follow the recorded results',()=>{
  const shot=receipt('攒射'),[pair]=castVisualEvents([shot,shot]);
  assert.equal(pair.pairedShot,true);
  assert.notDeepEqual(geometry(pair,.39),geometry(shot,.39));
  assert(!castVisualEvents([shot,{...shot,damage:0,text:'附加状态'}])[0].pairedShot);
  const stone=receipt('投石'),[center,nearby]=castVisualEvents([stone,{...stone,to:'second'}]);
  assert(geometry(center,.39).length);
  assert.deepEqual(geometry(nearby,.39),[]);
  assert(geometry(nearby,.61).length);
  const block=label=>geometry(receipt(label,{damage:0,shieldAbsorbed:30}),.61);
  assert.deepEqual(block('投石'),block('火计'));
  assert.notDeepEqual(block('投石'),geometry(stone,.61));
});
test('the catapult releases at 24% and the ram strikes at 52%, then both settle',()=>{
  for(const [type,base,advanced,peak,read] of [
    ['siege','投石','飞石',.24,rig=>rig.arm.rotation.z],
    ['ram','冲车','撞关',.52,rig=>rig.ram.position.x],
  ]){
    const obj={model:createSiegeModel(type)};
    const sample=(label,p,reduced=false)=>{
      animateModelParts(obj,p,0,reduced,tacticMotion(receipt(label)));
      return read(obj.rig);
    };
    assert(sample(advanced,peak)>sample(base,peak));
    for(const label of [base,advanced]){
      assert(sample(label,peak)>sample(label,peak-.08));
      assert(sample(label,peak)>sample(label,peak+.16));
      assert.equal(sample(label,peak,true),0);
      assert.equal(sample(label,1),0);
    }
  }
});
test('ships, siege engines and land formations use live branch animations without bonds',()=>{
  for(const [kind,steps] of [['land',60],['river',60],['siege',150],['breach',150]])withMotionBattle(kind,state=>{
    const b=state.battle;
    let animated=false;
    while(b.tick<steps&&!b.result){
      stepBattle(b,{aiSides:[1]});
      const original=structuredClone(b.effects);
      for(const e of castVisualEvents(b.effects)){
        const s=tacticMotion(e);
        if(!s||e.missed)continue;
        assert.equal(s.up,!!e.upgrade,e.label);
        const hit=geometry(e,.61);
        if(hit.length)animated=true;
        if(e.from!==e.to||e.label==='列阵')assert(hit.length,e.label);
        if(e.splash){
          assert.equal(s.base,'投石');
          assert.deepEqual(geometry(e,.39),[]);
        }
        if(e.pairedShot){
          assert.equal(s.base,'攒射');
          assert.notDeepEqual(geometry(e,.39),geometry({...e,pairedShot:false},.39));
        }
        if(e.shieldAbsorbed&&!e.damage){
          assert.deepEqual(hit,geometry(receipt('突刺',{shieldAbsorbed:30,damage:0,side:e.side}),.61));
        }
      }
      assert.deepEqual(b.effects,original);
    }
    // Individual motions are covered above. AI choice and cast order can vary.
    assert.ok(animated,kind+' must produce a visible tactic impact');
    validateSave(state);
  });
});
test('the cavalry wedge closes and recovers without moving the unit or overriding immobility',()=>{
  const obj={model:createTroopModel('cavalry',0)};
  function sample(label,progress,more={}){
    animateTroopModel(obj,{time:1,kind:'charge',progress,facing:Math.PI/2,tactic:tacticMotion(receipt(label)),...more});
    return obj.troopRig.map(r=>r.member.position.toArray());
  }
  const ordinary=sample('冲阵',.52),advanced=sample('破阵',.52);
  assert.notDeepEqual(ordinary,advanced);
  assert.deepEqual(advanced,sample('破阵',.52));
  assert.deepEqual(sample('冲阵',1),sample('破阵',1));
  for(const opts of [{reduced:true},{statuses:[{key:'phalanx'}]},{statuses:[{key:'stun'}]}])
    assert.deepEqual(sample('冲阵',.52,opts),sample('破阵',.52,opts));
  assert.deepEqual(obj.model.position.toArray(),[0,0,0]);
});
