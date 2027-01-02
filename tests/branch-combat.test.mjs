import test from 'node:test';
import assert from 'node:assert/strict';
import {MOVES,UPGRADES,PERSONAL_UPGRADES,BRANCHES,FORM_BRANCH,OFFICER_BRANCHES} from '../data/design/battle-branches.mjs';
import {currentBattle,readyCurrent} from './helpers/current-battle.mjs';
import {stepBattle,validateSave,makeOfficer} from '../engine.mjs';
import {unitTactics,tacticGrid,readyTactic} from '../tactics.mjs';
import {tacticUsesLeft,tacticReadyAt} from '../tactic-tempo.mjs';
import {branchIds} from '../tactic-learning.mjs';
import {BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {OFFICER_BY_ID} from '../officer-catalog.mjs';
import {orderPlan} from '../officer-commands.mjs';

test('all reviewed branches agree with the six live slots and the sole upgrade',()=>{
 for(const id of Object.keys(OFFICER_BRANCHES)){
  if(!OFFICER_BY_ID[id])continue;
  const u=makeOfficer(id,3000);
  for(const [type,index] of Object.entries(FORM_BRANCH)){
   u.formType=type;
   const expected=branchIds(id,type),skills=unitTactics(u);
   assert.deepEqual(skills.map(t=>t.id),expected);
   assert.deepEqual(tacticGrid(u).map(r=>r.skill.id),BRANCHES[index]);
   for(const t of skills)assert.equal(t.name,t.id===UPGRADES[id]?(PERSONAL_UPGRADES[id]||MOVES[t.id]).advanced:MOVES[t.id].name);
  }
 }
});

for(const [i,[id,move]] of Object.entries(MOVES).entries())test(move.advanced+' uses a live personal branch, one payment and resumable impact',()=>{
 const type=['spear','halberd','cavalry','archer'][Math.floor(i/6)]||['ram','siege','tower','ship','mengchong'][i-24];
 const holder=Object.keys(UPGRADES).find(k=>OFFICER_BY_ID[k]&&!PERSONAL_UPGRADES[k]&&UPGRADES[k]===id&&branchIds(k,type).includes(id));
 assert.ok(holder,id);
 const original={...BOND_ASSIGNMENTS};
 try{
  for(const key of Object.keys(original))BOND_ASSIGNMENTS[key]={};
  const x=currentBattle(id,type,{holder,enemyTypes:['archer','archer']}),{b,u,target,ally,rear}=x;
  if(id==='rush'){target.x=7;rear.x=9;}
  if(id==='navalRam'){ally.x=0;u.x=1;target.x=4;rear.x=5;}
  if(id==='assist'){ally.x=4;ally.y=4;target.x=5;target.y=4;}
  if(id==='advanceOrder'||id==='rally')ally.intent=0;
  if(id==='regroupRanks'){ally.hp-=500;ally.battleDamage+=500;}
  u.skillReady=Object.fromEntries(unitTactics(u).map(t=>[t.id,999]));
  readyCurrent(x,id);u.intent=move.threshold;
  const skill=unitTactics(u).find(t=>t.id===id);
  assert.equal(readyTactic(b,u,5)?.skill.name,move.advanced);
  stepBattle(b,{aiSides:[]});
  assert.equal(u.tacticCasts[id],1);
  const copy=validateSave(structuredClone(x.state));
  for(let n=0;n<16&&(u.tacticAim||u.movementAim);n++){
   stepBattle(b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});
  }
  assert.deepEqual(copy.battle,b);
  const hits=b.effects.filter(e=>e.from===holder&&e.phase==='impact'&&e.label===move.advanced);
  assert.ok(hits.some(e=>e.upgrade===move.trait&&e.baseName===move.name&&!e.missed),JSON.stringify(b.effects.map(e=>e.label)));
  assert.equal(tacticUsesLeft(u,skill),skill.maxUses-1);
  assert.ok(tacticReadyAt(u,skill)>b.tick);
  assert.equal(u.skillCasts,1);
  validateSave(structuredClone(x.state));
 }finally{Object.assign(BOND_ASSIGNMENTS,original);}
});

test('intent transfer leaves the highest remaining threshold and pays two exact deficits',()=>{
 const {b,u,ally,target,rear}=currentBattle('rush','cavalry');
 const rows=[u,ally,{...ally,id:'second'}];
 const thresholds=a=>unitTactics(a).map(s=>s.threshold);
 u.intent=Math.max(...thresholds(u))+11;
 ally.intent=Math.min(...thresholds(ally))-5;
 rows[2].intent=ally.intent-1;
 const plan=orderPlan(b,{key:'shareIntent',power:1},rows,0);
 assert.deepEqual(plan.map(r=>r.delta),[-11,5,6]);
 u.intent--;assert.deepEqual(orderPlan(b,{key:'shareIntent',power:1},rows,0).map(r=>r.delta),[-5,5]);
 u.tacticAim={};assert.deepEqual(orderPlan(b,{key:'shareIntent',power:1},rows,0),[]);
 target.intent=29;rear.intent=10;rear.x=target.x+1;
 const drain=orderPlan(b,{key:'sowDiscord',power:1},[target,rear],0);
 assert.deepEqual(drain.map(r=>r.delta),[-12,-4]);
 assert.equal(target.intent,29);
});

test('a fixed branch makes different choices as the same enemies close in',()=>{
 const {b,u,target,rear}=currentBattle('breakout','cavalry',{holder:'person-661',enemyTypes:['archer','archer']});
 u.skillReady={};u.intent=36;
 assert.deepEqual(unitTactics(u).map(s=>s.name),['独骑破军','冲阵','追斩']);
 const pick=()=>readyTactic(b,u,1)?.skill.id;
 const seed=b.seed;
 assert.equal(pick(),'rush');
 Object.assign(rear,{x:5,y:4});
 assert.equal(pick(),'breakout');
 target.hp=Math.floor(target.hp*.25);
 assert.equal(pick(),'pursuitCut');
 assert.equal(b.seed,seed);
 assert.deepEqual(u.tacticCasts,{});
});
