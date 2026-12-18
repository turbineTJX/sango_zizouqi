import test from 'node:test';
import {chooseBattleFormation} from '../battle-formations.mjs';
import assert from 'node:assert/strict';
import {generateBattle} from '../battle-generator.mjs';
import {deployBattleUnit} from '../battle-deployment.mjs';
import {configureReserveEntry} from '../reserve-entry.mjs';
import {deployedAtGate} from '../formation-behavior.mjs';
import {reserveDeploymentUnit,planBattleCouncilsAI,lockDeployment,stepBattle,settleBattle,validateSave} from '../engine.mjs';
import {siegeMobilizationFixture} from './helpers/siege-mobilization.mjs';
import {advanceCampaignStep,activeBattles,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {syncCombatForm} from '../battle-combat-form.mjs';

const aiSides=[0,1];
const entry=(id,type,siege=null)=>({id,type,troops:4000,level:8,retreatAt:null,equipment:{siege,ship:null}});
function scene(side,attackers,defenders,settings={}){
  const state=generateBattle({seed:124,terrain:'land',mapId:'plain-open',shieldPercent:0,gateHp:12000,limit:240,
    battleKind:side?'defense':'siege',ownTeam:side?defenders:attackers,enemyTeam:side?attackers:defenders,...settings});
  planBattleCouncilsAI(state.battle,aiSides);
  return state;
}
const step=b=>stepBattle(b,{aiSides});
const hit=(b,u,id)=>b.effects.some(e=>e.from===u.id&&e.to===id&&e.damage>0);

for(const side of aiSides){
  const direction=side?1:-1;
  test(`攻方 ${side}，城门只剩一点也不打断交锋，最后一步按守方坚守结算`,()=>{
    const s=scene(side,[entry('yu','longbow')],[entry('shao','archer')],{limit:2});
    const b=s.battle,g=b.siege.gate,u=b.sides[side].units[0],v=b.sides[1-side].units[0];
    assert.equal(lockDeployment(b),null);
    Object.assign(u,{x:g.x+direction*3,y:4,cooldown:0});
    Object.assign(v,{x:g.x+direction,y:4,cooldown:10});
    step(b);assert.ok(hit(b,u,v.id));
    g.hp=1;u.cooldown=0;
    const saved=validateSave(structuredClone(s));
    step(b);step(saved.battle);assert.deepEqual(saved.battle,b);
    assert.ok(hit(b,u,v.id));assert.equal(g.hp,1);
    assert.deepEqual(b.result,{winner:1-side,reason:'坚守成功'});
    assert.ok(v.hp<u.hp);
    validateSave(s);
    const report=settleBattle(s);assert.equal(report.captured,false);validateSave(s);
    for(const bad of [{winner:side},{tick:1},{reason:'久战收兵'}]){
      const copy=structuredClone(s);Object.assign(copy.report,bad);assert.throws(()=>validateSave(copy));
    }
  });

  test(`攻方 ${side}，最后一步破门优先于到时，守军仍在`,()=>{
    const s=scene(side,[entry('yu','longbow')],[entry('shao','archer')],{limit:1,gateHp:1});
    const b=s.battle,g=b.siege.gate,u=b.sides[side].units[0],v=b.sides[1-side].units[0];
    lockDeployment(b);
    Object.assign(u,{x:g.x+direction*2,y:4,cooldown:0});
    Object.assign(v,{x:g.x,y:0,cooldown:10});
    step(b);assert.equal(g.hp,0);assert.ok(v.hp>0);
    assert.deepEqual(b.result,{winner:side,reason:'城门失守'});
    assert.ok(hit(b,u,g.id));assert.ok(b.effects.find(e=>e.to===g.id).journaled);
    validateSave(s);settleBattle(s);validateSave(s);
  });

  test(`攻方 ${side}，最后一步击溃后同队列不再拆门，整座城按原耐久接收`,()=>{
    const s=scene(side,[entry('yu','longbow'),entry('jia','longbow')],[entry('shao','archer')],{limit:1});
    const b=s.battle,g=b.siege.gate,[u,w]=b.sides[side].units,v=b.sides[1-side].units[0];
    lockDeployment(b);
    Object.assign(u,{x:g.x+direction*3,y:4,cooldown:0});
    Object.assign(w,{x:g.x+direction*2,y:6,cooldown:0});
    Object.assign(v,{x:g.x+direction,y:4,hp:1,battleDamage:v.initial-1,cooldown:10});
    step(b);assert.equal(v.hp,0);assert.equal(g.hp,g.maxHp);
    assert.deepEqual(b.result,{winner:side,reason:'击溃'});
    assert.ok(!b.effects.some(e=>e.from===w.id));validateSave(s);
    assert.equal(settleBattle(s).captured,true);validateSave(s);
  });

  test(`攻方 ${side}，只有中路守军自由选敌时优先打正在攻门的射手`,()=>{
    for(const row of [2,3,4,5,6])for(const engaged of [false,true]){
      const b=scene(side,[entry('yu','longbow'),entry('dun','spear')],[entry('shao','longbow')]).battle;
      const g=b.siege.gate,[a,c]=b.sides[side].units,d=b.sides[1-side].units[0];
      assert.equal(deployBattleUnit(b,d.id,g.x+direction*2,row,1-side),null);
      lockDeployment(b);
      Object.assign(a,{x:g.x+direction*3,y:4,cooldown:5});
      Object.assign(c,{x:g.x+direction*3,y:2,cooldown:5});
      Object.assign(d,{x:g.x+direction*2,y:2,cooldown:0});
      a.passiveState.targetId=g.id;
      if(engaged)d.passiveState.targetId=c.id;
      step(b);assert.ok(hit(b,d,engaged||Math.abs(row-g.y)>1?c.id:a.id));
    }
  });

  test(`攻方 ${side}，携投石车的连弩按原射程和入场行首次选敌，接战后城门残损不改目标`,()=>{
    for(const row of [2,3,4,5,6])for(const engaged of [false,true])for(const hp of [1,12000]){
      const s=scene(side,[entry('yu','crossbow','siege')],[entry('shao','archer')]);
      const b=s.battle,g=b.siege.gate,u=b.sides[side].units[0],v=b.sides[1-side].units[0];
      assert.equal(deployBattleUnit(b,u.id,side?10:3,row,side),null);
      lockDeployment(b);
      Object.assign(u,{x:g.x+direction*4,y:4,cooldown:0});
      Object.assign(v,{x:g.x+direction*3,y:4,cooldown:10});
      syncCombatForm(b,u);assert.equal(u.formType,null);g.hp=hp;
      if(engaged)u.passiveState.targetId=v.id;
      step(b);
      assert.ok(hit(b,u,engaged||Math.abs(row-g.y)>1?v.id:g.id));
      if(engaged)assert.equal(g.hp,hp);
      validateSave(s);
    }
  });
}

test('器械后备入口受阻时按实际落点判断中路，移动与续战不重算',()=>{
  for(const blocked of [false,true]){
    const s=scene(0,[entry('yu','crossbow','siege'),entry('dun','halberd'),entry('chu','spear')],[entry('shao','archer')]);
    const b=s.battle,u=b.sides[0].units.find(v=>v.id==='yu');
    assert.equal(reserveDeploymentUnit(b,u.id),null);
    assert.equal(configureReserveEntry(b,u.id,{x:0,y:3}),null);
    assert.equal(deployBattleUnit(b,'dun',0,blocked?3:1),null);
    assert.equal(deployBattleUnit(b,'chu',1,3),null);
    assert.equal(lockDeployment(b),null);
    assert.ok(!u.deploymentBehavior);
    stepBattle(b,{aiSides:[]});
    assert.equal(u.status,'active');
    assert.equal(u.deploymentBehavior.origin.y,blocked?2:3);
    assert.equal(deployedAtGate(b,u),!blocked);
    const copy=validateSave(structuredClone(s));
    for(let i=0;i<12;i++){step(b);step(copy.battle);}
    assert.deepEqual(copy.battle,b);
    assert.equal(deployedAtGate(b,u),!blocked);
  }
});

test('守军溃败当步触发的援军正常补位，未满足条件的援军不拖延胜负',()=>{
  for(const triggered of [true,false]){
    const s=scene(0,[entry('yu','longbow')],[entry('shao','archer')],{
      reinforcements:[{name:'援军',side:1,team:[entry('yan','spear')],arrivalCondition:{type:'unit-defeated',unitId:triggered?'shao':'yu'}}]
    });
    const b=s.battle,u=b.sides[0].units[0],[v,relief]=b.sides[1].units;
    lockDeployment(b);
    Object.assign(u,{x:8,y:4,cooldown:0});Object.assign(v,{x:10,y:4,hp:1,battleDamage:v.initial-1});
    step(b);assert.equal(v.hp,0);
    assert.equal(relief.arrivalConfirmed,triggered);
    if(triggered){assert.equal(relief.status,'active');assert.equal(b.result,null);}
    else assert.deepEqual(b.result,{winner:0,reason:'击溃'});
    validateSave(s);
  }
});

test('普通模式到时不会凭剩余比例夺取邺城，城门已毁则在首次交战时直接失守',()=>{
  for(const broken of [false,true]){
    const {s,c}=siegeMobilizationFixture({target:'ye'}),owner=c.owner;
    if(broken)c.buildings.walls[c.id].hp=0;
    advanceCampaignStep(s);
    const r=s.campaign.battles.find(r=>r.kind==='siege'),b=r.battle;
    if(broken){
      assert.ok(r.settled);assert.equal(r.report.reason,'城门失守');assert.notEqual(c.owner,owner);
      assert.equal(b.sides.flatMap(s=>s.units).some(u=>u.battleDamage>0),false);
      validateCampaign(JSON.parse(serializeCampaign(s)));
    }else{
      assert.ok(activeBattles(s).includes(r));
      // Bring the deadline to this encounter. No artificial replay frames.
      b.maxTicks=b.tick+1;
      const u=b.sides[1-r.attackSide].units[0];u.hp-=3000;u.battleDamage=3000;
      advanceCampaignStep(s);
      assert.ok(r.settled);assert.equal(r.report.reason,'坚守成功');
      assert.equal(r.report.winner,1-r.attackSide);assert.equal(c.owner,owner);
    }
  }
});

function fight(row,guardRow,due=null){
    const reinforcements=due?[{name:'援军',side:1,tick:due,team:[entry('wen','cavalry')]}]:[];
    const s=scene(0,[entry('yu','crossbow','siege'),entry('dun','halberd'),entry('chu','spear'),entry('person-342','halberd')],
      [entry('shao','archer'),entry('yan','spear'),entry('he','halberd'),entry('gao','crossbow')],{reinforcements,limit:480});
    const b=s.battle,next=guardRow===1?2:3;
    // Compare lanes with both armies in the same neutral formation.
    assert.equal(chooseBattleFormation(b,'a1','line',0),null);
    assert.equal(chooseBattleFormation(b,'a2','line',1),null);
    const place=(id,x,y,side=0)=>assert.equal(deployBattleUnit(b,id,x,y,side),null);
    place('yu',3,row);place('dun',4,1);place('chu',4,2);place('person-342',4,3);
    place('shao',11,guardRow,1);place('yan',9,guardRow,1);place('he',9,next,1);place('gao',11,guardRow+1,1);
    assert.equal(lockDeployment(b),null);validateSave(s);
    let first=null,damage=0,weapon=0,resumed,arrival,impact;
    while(!b.result){
      step(b);if(resumed)step(resumed.battle);
      const relief=b.sides[1].units.find(u=>u.id==='wen');
      if(relief?.status==='active')arrival??=b.tick;
      if(b.effects.some(e=>e.from==='wen'&&e.damage))impact??=b.tick;
      for(const e of b.effects)if(e.from==='yu'&&e.to===b.siege.gate.id&&e.damage){
        first??=b.tick;damage+=e.damage;
        assert.equal(b.sides[0].units.find(u=>u.id==='yu').formType,null);
        if(e.skill){assert.equal(e.troop,'siege');weapon+=e.damage;}
        else assert.equal(e.troop,'crossbow');
      }
      if(!resumed&&first)resumed=validateSave(structuredClone(s));
    }
    if(resumed)assert.deepEqual(resumed.battle,b);
    validateSave(s);
    return {...b.result,first,damage,weapon,arrival,impact,men:b.sides.map(s=>s.units.reduce((n,u)=>n+u.hp,0))};
}

test('同一万六千兵，侧翼配合击溃守军，中路连弩能攻门，守军集中能减轻城门损伤',()=>{
  const flank=fight(0,1),center=fight(4,1),covered=fight(4,4);
  assert.equal(flank.reason,'击溃');assert.equal(flank.winner,0);assert.equal(flank.damage,0);assert.equal(center.first,21);
  assert.equal(center.reason,'击溃');assert.equal(center.winner,1);assert.ok(center.weapon>0&&center.weapon<center.damage);
  assert.ok(center.damage>covered.damage);assert.equal(covered.winner,1);
});

test('守方援军同批到场，区分入场、首次出手和中路器械攻门效果',()=>{
  const assault=fight(4,1,48),field=fight(0,1,48);
  for(const r of [assault,field])assert.ok(r.arrival>=48&&r.impact>=r.arrival);
  assert.ok(assault.weapon>0&&assault.damage>assault.weapon);assert.equal(assault.winner,1);
  assert.equal(field.reason,'击溃');assert.equal(field.men[0],0);assert.equal(field.winner,1);assert.equal(field.damage,0);
});
