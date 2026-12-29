import './helpers/library-statuses.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {s11Template,S11_ELITE} from '../data/design/s11-abilities.mjs';
import {SP11_PEOPLE} from '../data/design/s11-openings.mjs';
import {S11_SPECIALISTS,S11_TACTICS} from '../data/design/s11-signatures.mjs';
import {S11_COMMANDS,S11_COMMANDERS} from '../data/design/s11-commands.mjs';
import {STATUS_DEFINITIONS} from '../data/design/battle-statuses.mjs';
import {BOND_DESIGNS} from '../data/design/bonds.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {emptyRelations,withOfficerLibrary,officerTemplate} from '../officer-catalog.mjs';
import {TACTICS_BOOK,unitTactics,specialTacticId,shieldAmount,tacticOpening,setStatus,readyTactic} from '../tactics.mjs';
import {makeOfficer,stepBattle,validateSave,lockDeployment} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {STRATAGEMS,commanderStratagems,officerStratagems} from '../stratagems.mjs';
import {COMMAND_TRIGGER_ORDER} from '../battle-ai.mjs';
import {tacticUsesLeft,tacticReadyAt} from '../tactic-tempo.mjs';
import {officerDetailMarkup} from '../officer-roster.mjs';
import {runStratagemAiProbe,stratagemAiFixture} from './helpers/stratagem-ai.mjs';

const key=o=>Number(o.id.slice(4))+o.name;
const roster=new Map(SP11_PEOPLE.map(o=>[key(o),o]));
function use(records,run,edition=2){
 const officers=records.map(o=>({...o,s11Edition:edition,relations:emptyRelations()}));
 return withOfficerLibrary({...emptyOfficerLibrary(),officers},run);
}
test('SP11 signature lists match the exported 特技, are named uniquely and cover the highest five-stat tiers',()=>{
 const taken=new Set([...Object.values(TACTICS_BOOK).filter(t=>!S11_TACTICS[t.id]),...Object.values(STRATAGEMS),...Object.values(STATUS_DEFINITIONS),...Object.values(BOND_DESIGNS)].map(t=>t.name));
 assert.equal(S11_SPECIALISTS.size,81);
 assert.equal(S11_COMMANDERS.size,55);
 assert.equal(Object.keys(S11_COMMANDS).length,19);
 for(const d of [...Object.values(S11_TACTICS),...Object.values(S11_COMMANDS)]){
  assert.match(d.name,/^\p{Script=Han}{4}$/u);
  assert.ok(!taken.has(d.name),d.name);
  assert.doesNotMatch(d.description,/NaN|undefined/);
  taken.add(d.name);
 }
 for(const [k,d] of S11_SPECIALISTS){
  assert.ok(roster.get(k).biography.startsWith('原剧本特技　'+d.sourceSkill+'（'),k);
  assert.equal(roster.get(k).s11Edition,2);
 }
});
test('both editions enable only the selected elite tactics and keep the ten shared orders',()=>{
 assert.equal(new Set(S11_ELITE).size,44);
 for(const edition of [1,2])for(const o of SP11_PEOPLE){
  const profile=s11Template({...o,s11Edition:edition});
  const expected=S11_ELITE.includes(key(o))?S11_SPECIALISTS.get(key(o)).specialTactic:undefined;
  assert.equal(profile?.specialTactic??undefined,expected,o.name);
  assert.ok(!profile?.stratagems.some(key=>S11_COMMANDS[key]),o.name);
 }
 const h=roster.get('132韩信');
 use([h],()=>{
  assert.equal(specialTacticId(h.id),'sp11-art-132');
  assert.deepEqual(officerStratagems(h.id),['reinforce']);
  assert.equal(STRATAGEMS['sp11-hanxin'],undefined);
 });
 assert.equal(Object.keys(STRATAGEMS).length,10);
 assert.equal(specialTacticId(h.id),undefined);
});

// Activate only the candidate being probed, then restore the selected scenario.
// The player-facing contract is tested above and in s11.test.mjs.
function probe(records,run){
 const original=records.map(o=>[s11Template(o),{...s11Template(o)}]);
 try{
  Object.assign(STRATAGEMS,S11_COMMANDS);
  for(const o of records){
   const template=s11Template(o),k=key(o);
   if(S11_SPECIALISTS.has(k))Object.assign(template,S11_SPECIALISTS.get(k));
   if(S11_COMMANDERS.has(k))template.stratagems=S11_COMMANDERS.get(k).slice(0,1);
  }
  return use(records,run);
 }finally{
  for(const key of Object.keys(S11_COMMANDS))delete STRATAGEMS[key];
  for(const [template,prior] of original){
   delete template.specialTactic;delete template.sourceSkill;Object.assign(template,prior);
  }
 }
}
function battle(o){
 const entry=(id,type='spear')=>({id,type,troops:3000,level:3,retreatAt:null});
 const state=generateBattle({seed:44,terrain:'land',shieldPercent:0,ownTeam:[entry(o.id,o.type),entry('jin')],enemyTeam:[entry('shao','cavalry'),entry('wen','archer')]});
 const b=state.battle;
 assert.equal(lockDeployment(b),null);
 const [u,ally]=b.sides[0].units,[front,rear]=b.sides[1].units;
 for(const v of [u,ally,front,rear]){
  v.cooldown=999;v.intent=0;
  v.skillReady=Object.fromEntries(unitTactics(v).map(s=>[s.id,999]));
 }
 Object.assign(u,{x:4,y:3,hp:1800,battleDamage:1200,intent:100});
 Object.assign(ally,{x:4,y:4,hp:1500,battleDamage:1500});
 Object.assign(front,{x:5,y:3,intent:90});
 Object.assign(rear,{x:6,y:3,intent:80});
 for(const v of [front,rear])setStatus(b,v,'slow',12);
 const s=TACTICS_BOOK[specialTacticId(o.id)];u.skillReady[s.id]=0;
 return {s,state,u,b,ally,front,rear};
}
for(const [k,special] of S11_SPECIALISTS)test(k+' '+S11_TACTICS[special.specialTactic].name+' · cast, resolve, stock, cooldown and save',()=>{
 const o=roster.get(k);
 const install=S11_ELITE.includes(k)?use:probe;
 install([o],()=>{
  const {s,state,u,b,ally,front,rear}=battle(o);
  assert.ok(officerDetailMarkup(o.id).includes(s.name));
  assert.equal(unitTactics(u)[0].id,s.id);
  assert.equal(tacticUsesLeft(u,s),s.maxUses);
  stepBattle(b,{aiSides:[]});
  assert.equal(u.tacticCasts[s.id],1,k);
  assert.equal(tacticReadyAt(u,s),b.tick+s.cooldown);
  assert.equal(tacticUsesLeft(u,s),s.maxUses-1);
  if(s.geometry)assert.ok(u.tacticAim,k);
  const resumed=validateSave(structuredClone(state));
  for(let i=0;i<3;i++){
   stepBattle(b,{aiSides:[]});stepBattle(resumed.battle,{aiSides:[]});
  }
  assert.deepEqual(b,resumed.battle);
  if(s.mode==='attack')assert.ok(front.hp+rear.hp<6000,k);
  else {
   if(s.shield)assert.ok(shieldAmount(b,ally)>0,k);
   if(s.heal)assert.ok(ally.hp>1500,k);
   if(s.intent)assert.ok(ally.intent>0,k);
   if(s.buffs)assert.ok(ally.statuses.valor&&ally.statuses.camp,k);
  }
  validateSave(structuredClone(state));
 });
});
test('项籍 can fire earlier against a crowd, but a scattered formation avoids the stronger hit and ward',()=>{
 const o=roster.get('660项籍');
 const results=probe([o],()=>[true,false].map(scatter=>{
  const {state,b,u,s,front,rear}=battle(o);
  u.intent=25;
  assert.equal(readyTactic(b,u,1),null);
  Object.assign(rear,{x:5,y:2});
  for(const t of [front,rear])setStatus(b,t,'root',8);
  assert.equal(readyTactic(b,u,1)?.skill.id,s.id);
  stepBattle(b,{aiSides:[]});
  assert.equal(u.tacticAim.skillId,s.id);
  if(scatter)Object.assign(rear,{x:10,y:3});
  stepBattle(b,{aiSides:[]});
  validateSave(structuredClone(state));
  return {ward:u.statuses.ward.percent,remaining:front.hp};
 }));
 assert.ok(results[1].ward>results[0].ward);
 assert.ok(results[1].remaining<results[0].remaining);
});
test('conditional strikes check the target family and current strength at impact',()=>{
 for(const [identity,when] of [['40李牧','cavalry'],['164霍去病','rear'],['132韩信','last'],['560李存孝','outnumbered'],['454杨素','ship']]){
  const o=roster.get(identity),s=S11_TACTICS[S11_SPECIALISTS.get(identity).specialTactic];
  assert.equal(s.moment.when,when);
  const u={hp:3000,maxHp:3000},t={hp:3000,maxHp:3000,type:'spear',intent:0,statuses:{}};
  const base=tacticOpening({tick:1},s,t,u);
  assert.ok(!base.moment);
  if(when==='last'||when==='outnumbered')u.hp=1800;
  else t.type=when==='rear'?'archer':when;
  assert.equal(tacticOpening({tick:1},s,t,u).scale,base.scale+s.moment.scale,o.name);
 }
});
for(const [key,d] of Object.entries(S11_COMMANDS)){
 // Each probe installs just this command on its own providers.
 const records=[...S11_COMMANDERS].filter(([,orders])=>orders.includes(key)).map(([k])=>roster.get(k));
 test(d.name+' · valid sources, active duty and fixed AI condition',()=>probe(records,()=>{
  assert.equal(d.effect,d.ai);assert.ok(COMMAND_TRIGGER_ORDER.includes(d.ai));
  assert.deepEqual(d.roster,records.map(o=>o.id));
  for(const o of records){
   assert.equal(officerTemplate(o.id).stratagems[0],key);
   assert.ok(commanderStratagems({...makeOfficer(o.id),role:'advisor'}).includes(key));
   assert.deepEqual(commanderStratagems({id:o.id,role:'deputy'}),[]);
  }
  for(const part of [...d.combination.benefits,...d.combination.penalties]){
   assert.ok(STATUS_DEFINITIONS[part.status]);
   assert.ok(part.steps*2<d.cooldown);
  }
 }));
 for(const side of [0,1])test(d.name+' · natural AI charge and save, side '+side,()=>probe(records,()=>{
  const state=stratagemAiFixture(key,side,11231);
  runStratagemAiProbe(state,key,side);
  const noTargets=stratagemAiFixture(key,side,11237,false);
  runStratagemAiProbe(noTargets,key,side,{positive:false});
 }));
}
