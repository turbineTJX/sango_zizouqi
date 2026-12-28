import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOfficer} from '../engine.mjs';
import {initializeTacticLearning} from '../tactic-learning.mjs';
import {unitTactics} from '../tactics.mjs';
import {assessCombatForce,createCombatReview,estimateCombatLossFraction} from '../strategic-combat-assessment.mjs';
import {strategicCapabilities,strategicPower,offensiveFacts,evaluateOffensive} from '../strategic-ai.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {initializeVision} from '../strategic-vision.mjs';
import {movementPoints} from '../strategic-movement.mjs';

function force(ids,{type='spear',men=3000,level=5}={}){
 const units=ids.map((id,i)=>{const u=makeOfficer(id,men,i,level);u.type=type;return initializeTacticLearning(u,55);});
 return {id:'a-test',units,leader:ids[0],advisor:ids.at(-1),morale:80,hunger:0};
}
test('identical observed armies have symmetric ratings and one shared capability measurement',()=>{
 const a=force(['cao','dun','liao']),b=structuredClone(a),s={campaign:{battles:[]}};
 b.id='opponent';b.faction='other';
 const left=assessCombatForce(a,{opponents:b.units}),right=assessCombatForce(b,{opponents:a.units});
 assert.deepEqual(left,right);assert.equal(strategicPower(s,a),strategicCapabilities(s,a).field);
});
test('morale changes march speed while equal forces retain equal field strength',()=>{
 const army=force(['cao','dun','liao']),low={...army,morale:25},high={...army,morale:100};
 assert.deepEqual(assessCombatForce(low),assessCombatForce(high));
 assert.ok(movementPoints(low)<movementPoints(high));
 assert.ok(assessCombatForce({...high,hunger:3}).power<assessCombatForce(high).power);
});
test('real troop counters and public terrain change the same force assessment',()=>{
 const spear=force(['yan','wen']),horse=force(['cao','dun'],{type:'cavalry'}),bow=force(['cao','dun'],{type:'archer'});
 assert.ok(assessCombatForce(spear,{opponents:horse.units}).power>assessCombatForce(spear,{opponents:bow.units}).power);
 assert.ok(assessCombatForce(horse,{terrain:'marsh'}).power<assessCombatForce(horse,{terrain:'land'}).power);
 assert.ok(assessCombatForce(bow,{terrain:'hill'}).power>assessCombatForce(bow,{terrain:'land'}).power);
});
test('spent real tactic stocks remove their expected contribution without changing learned tactics',()=>{
 const a=force(['person-99','person-433','person-636'],{type:'cavalry',level:10}),b=structuredClone(a),before=assessCombatForce(a);
 for(const u of b.units){u.tacticCasts={};for(const t of unitTactics(u))u.tacticCasts[t.id]=t.maxUses;}
 const after=assessCombatForce(b);assert.ok(before.tacticOutput>0);assert.equal(after.tacticOutput,0);assert.ok(after.power<before.power);
 assert.deepEqual(b.units.map(u=>u.tactics),a.units.map(u=>u.tactics));
});
test('known reserves add discounted strength rather than simultaneous full frontage',()=>{
 const a=force(['shao','yan','wen','he','ju','tian','gao','person-72']),first={...a,units:a.units.slice(0,6)},reserves={...a,units:a.units.slice(6),leader:'gao',advisor:'person-72'};
 const all=assessCombatForce(a),front=assessCombatForce(first),extra=assessCombatForce(reserves);
 assert.equal(all.capacity,6);assert.equal(all.reserveUnits,2);assert.ok(all.power>front.power);assert.ok(all.power<front.power+extra.power);
});
test('great halberd direct damage contributes while its major tactic has a use left',()=>{
 const army=force(['person-1'],{type:'greatHalberd'});
 const unit=army.units[0],shift=unitTactics(unit).find(t=>t.id==='cleave');
 assert.ok(shift);
 const ready=assessCombatForce(army);
 unit.tacticCasts={[shift.id]:shift.maxUses};
 const spent=assessCombatForce(army);
 assert.ok(ready.tacticOutput>spent.tacticOutput);
 assert.ok(ready.power>spent.power);
});
test('rally contributes only when its archer has a living ally',()=>{
 const army=force(['person-10'],{type:'archer'});
 const archer=army.units[0],rally=unitTactics(archer).find(t=>t.id==='rally');
 assert.ok(rally);
 const solo=assessCombatForce(army);
 assert.equal(solo.tacticOutput,0);
 archer.tacticCasts={[rally.id]:rally.maxUses};
 assert.deepEqual(assessCombatForce(army),solo);
 const ally=force(['jin']).units[0];
 army.units.push(ally);
 const spent=assessCombatForce(army);
 archer.tacticCasts={};
 assert.ok(assessCombatForce(army).tacticOutput>spent.tacticOutput);
 ally.troops=0;
 assert.deepEqual(assessCombatForce(army),solo);
});
test('only selected actual commanders contribute appointment stats and frontage',()=>{
 const a=force(['cao','dun','liao','chu','jia','yu','jin']);
 const absent={...a,units:a.units.filter(u=>u.id!=='cao')};
 const wrong=assessCombatForce(absent),appointed=assessCombatForce({...absent,leader:'liao'});
 assert.equal(wrong.capacity,6,'an absent Cao cannot provide his seventh slot');assert.ok(appointed.power>wrong.power);
});
test('static assessment preserves inputs and cannot use hidden orders or a future random seed',()=>{
 const a=force(['cao','dun','liao']),before=structuredClone(a),value=assessCombatForce(a);
 assert.deepEqual(a,before);assert.deepEqual(assessCombatForce({...a,seed:991,secretOrder:'ambush',futureWinner:1}),value);
});
test('a single review prices different observed rosters and counter matchups exactly as separate assessments',()=>{
 const a=force(['cao','dun','liao','chu','jia','yu','jin'],{type:'archer'});
 const b=force(['yan','wen','ju','shao','gao','he','tian'],{type:'cavalry'});
 const copy=structuredClone(a),review=createCombatReview();
 copy.units[0].troops=438;copy.units[1].troops=0;
 a.units[0].statuses={valor:{until:4}};
 assert.ok(assessCombatForce(a,{tick:3}).power>assessCombatForce(a,{tick:4}).power);
 const reports=[[],b.units.slice(0,1),b.units,b.units.slice(0,3),copy.units,b.units];
 const rosters=[a,copy,{...a,leader:'chu',advisor:'cao'},{...a,units:[...a.units].reverse()},{...a,hunger:3},a];
 for(const army of rosters)for(const opponents of reports)for(const terrain of ['land','hill'])for(const tick of [3,4]){
  const options={opponents,terrain,tick};
  const expected=assessCombatForce(army,options);
  const rated=assessCombatForce(army,{...options,review});
  assert.deepEqual(rated,expected);
  rated.output=-1;
  assert.deepEqual(assessCombatForce(army,{...options,review}),expected);
 }
});
test('closed form losses fall nonlinearly with advantage and remain bounded at parity',()=>{
 assert.equal(estimateCombatLossFraction(10000,0),0);assert.equal(estimateCombatLossFraction(10000,10000),.8);
 const twice=estimateCombatLossFraction(20000,10000),triple=estimateCombatLossFraction(30000,10000);
 assert.ok(twice>.1&&twice<.15);assert.ok(triple<twice/2);
});
test('offensive facts keep shared real combat features and retain reinforcement resource vetoes',()=>{
 const {s,home,target}=planningFront();target.manpower=0;
 const proposal={faction:'yuan',staging:home,target,groups:[{c:home,units:home.units.slice(0,4),days:0}],assaultDays:1,siegeDays:2};
 const initial=offensiveFacts(s,proposal),value=evaluateOffensive(s,proposal);
 assert.ok(initial.facts.combatAssessment.output>0);assert.equal(initial.facts.combatLossFraction,estimateCombatLossFraction(initial.facts.fieldPower,initial.facts.defense));
 assert.equal(value.military.model,'static-v2-no-bonds');assert.ok(value.accepted,value.reason);
 target.units.forEach(u=>u.troops=6000);initializeVision(s);
 const stronger=evaluateOffensive(s,proposal);assert.ok(stronger.military.defensePower>value.military.defensePower);assert.equal(stronger.accepted,false);assert.match(stronger.reason,/优势/);
});
