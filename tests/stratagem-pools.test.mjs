import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {STRATAGEMS,STRATAGEM_POOL,officerStratagems,stratagemEligible,stratagemLimit,commanderStratagems,selectStratagemSource,stratagemProfile,stratagemEffectSummary,battleStratagemProfile} from '../stratagems.mjs';
import {validateDesignTables,DESIGN_TABLES} from '../design-catalog.mjs';
import {nationalWorld,nationalRoster} from '../national-scenarios.mjs';
import {createScenario} from '../scenarios.mjs';
import {activeUnits,lockDeployment,stepBattle,issueCommand,COMMAND_RESOURCE,fillSlots,validateSave} from '../engine.mjs';
import {frontlineCapacity} from '../army-trait-rules.mjs';
import {rank} from '../field-rules.mjs';

function chargedArmy(leader,advisor){
 const seed=11101,entry=id=>({id,type:'spear',troops:4000,level:10,retreatAt:null});
 const ownTeam=['cao','liao','jia','person-569','person-482','he','gao','yan','jin','person-17'].map(entry);
 const enemyTeam=['shao','wen','person-70','person-186','person-516','person-243','person-439','person-433','person-255'].map(entry);
 const state=createScenario('custom-battle',seed,20,null,{seed,terrain:'land',ownTeam,enemyTeam,ownTeamRoles:{leader,advisor},enemyTeamRoles:{leader:'shao',advisor:'shao'}});
 const b=state.battle;
 lockDeployment(b);
 while(!b.result&&b.commandProgress<COMMAND_RESOURCE.capacity)stepBattle(b,{aiSides:[]});
 assert.equal(b.result,null);
 return state;
}
test('Zhang Liao gives rapid advance in either office without creating a slot',()=>{
 for(const [leader,advisor,cap] of [['liao','cao',6],['cao','liao',7]]){
  const state=chargedArmy(leader,advisor),b=state.battle,liao=activeUnits(b,0).find(u=>u.id==='liao');
  assert.ok(issueCommand(b,'reinforce'));
  assert.equal(issueCommand(b,'swift',{x:liao.x,y:liao.y}),null);
  assert.equal(b.lastCommand.source.id,'liao');
  assert.equal(liao.statuses.rapidAdvance.sourceCommand,'swift');
  assert.equal(activeUnits(b,0).length,cap);
  validateSave(structuredClone(state));
 }
});
test('only the summoned reserve gets the commander’s previewed intent on top of normal entry bonuses',()=>{
 for(const [advisor,bonus] of [['person-569',4],['jia',10],['person-482',12]]){
  const state=chargedArmy('cao',advisor),b=state.battle,profile=battleStratagemProfile(b,'reinforce');
  assert.equal(profile.strength,bonus);
  assert.ok(stratagemEffectSummary(profile).includes('战意 +'+bonus));
  const units=b.sides[0].units,entrant=units.find(u=>u.status==='reserve');
  const others=units.filter(u=>u!==entrant),before=others.map(u=>u.intent);
  assert.equal(issueCommand(b,'reinforce'),null);
  assert.deepEqual(others.map(u=>u.intent),before);
  assert.deepEqual(b.sides[0].stratagemEvents[0].units,[entrant.id]);
  // Three points of 神速 grant +10 to the entrant, separately from the order.
  assert.equal(rank(b,0,'bondRelief'),3);
  assert.equal(entrant.intent,10+bonus);
  const restored=validateSave(structuredClone(state)).battle;
  assert.equal(restored.sides[0].units.find(u=>u.id===entrant.id).intent,entrant.intent);
  assert.equal(frontlineCapacity(restored,0),8);
 }
});
test('two reserve commanders use one stronger source and respect the intent cap',()=>{
 const state=chargedArmy('jia','person-482'),b=state.battle;
 const entrant=b.sides[0].units.find(u=>u.status==='reserve');
 entrant.intent=94;
 assert.equal(issueCommand(b,'reinforce'),null);
 assert.equal(b.lastCommand.source.id,'person-482');
 assert.equal(entrant.intent,100);
 assert.equal(activeUnits(b,0).length,7);
});
test('Cao Cao retains a refillable seventh slot after the sole extra reserve leaves',()=>{
 const state=chargedArmy('cao','jia'),b=state.battle;
 assert.equal(activeUnits(b,0).length,7);
 assert.equal(issueCommand(b,'reinforce'),null);
 assert.equal(activeUnits(b,0).length,8);
 const invalid=structuredClone(state);
 invalid.battle.sides[0].stratagemEvents[0].source.count=2;
 assert.throws(()=>validateSave(invalid),/军略/);
 const saved=validateSave(structuredClone(state)).battle;
 const [event]=saved.sides[0].stratagemEvents;
 assert.equal(event.units.length,1);
 const leave=id=>{
  activeUnits(saved,0).find(u=>u.id===id).status='withdrawn';
  fillSlots(saved,0);
  assert.equal(frontlineCapacity(saved,0),7);
  assert.equal(activeUnits(saved,0).length,7);
 };
 leave(event.units[0]);
 leave('cao');
 assert.equal(activeUnits(saved,0).some(u=>u.id==='cao'||u.id===event.units[0]),false);
});
test('ten shared strategies use explicit character rosters; intellect and level never grant repertoire',()=>{
 assert.equal(STRATAGEM_POOL.length,10);
 let count=0;for(const u of OFFICER_CATALOG){const keys=officerStratagems(u.id);assert.equal(new Set(keys).size,keys.length);assert.ok(keys.length<=stratagemLimit(u.id));
  if(keys.length){count++;assert.equal(keys.length,1);}
  for(const key of keys){const s=STRATAGEMS[key];assert.ok(s.roster.includes(u.id));assert.equal(s.pool,undefined);assert.equal(s.owner,undefined);}
  for(const role of ['leader','advisor'])assert.deepEqual(commanderStratagems({...u,role,level:10,intellect:100}),keys);
 }
 assert.equal(count,100);assert.ok(OFFICER_CATALOG.some(u=>u.intellect>=90&&!stratagemEligible(u.id)));assert.ok(OFFICER_CATALOG.some(u=>u.intellect<70&&stratagemEligible(u.id)));
 for(const [name,key] of [['张飞','disrupt'],['荀攸','reinforce'],['陆抗','fortify'],['张角','heal'],['张辽','swift'],['王平','fortify']])assert.deepEqual(officerStratagems(OFFICER_CATALOG.find(u=>u.name===name).id),[key]);
 for(const name of ['孙策','陆逊','吕蒙','钟会','张角','张宝','张梁','张鲁','阎圃','蒯良','蒯越','许攸','逢纪','张昭','张纮'])assert.ok(officerStratagems(OFFICER_CATALOG.find(u=>u.name===name).id).length,name);
 for(const name of ['甘宁','高顺','董袭','纪灵','曹洪','周昕'])assert.deepEqual(officerStratagems(OFFICER_CATALOG.find(u=>u.name===name).id),[],name);
 for(const id of ['chu','person-186','person-212'])assert.deepEqual(officerStratagems(id),[]);
 assert.deepEqual(officerStratagems('toString'),[]);assert.deepEqual(commanderStratagems({id:'person-290',role:'deputy'}),[]);
 for(const key of STRATAGEM_POOL)assert.deepEqual(STRATAGEMS[key].roster.slice().sort(),OFFICER_CATALOG.filter(u=>officerStratagems(u.id).includes(key)).map(u=>u.id).sort());
});
test('validator rejects expansion by attribute, wrong exclusive ownership and short cooldown',()=>{
 for(const edit of [d=>{d.assignments['person-212'].stratagems=['fortify'];},d=>{d.assignments.jia.stratagems=['cao-wuchao'];},d=>{d.stratagems.invincible.cooldown=4;}]){const d=structuredClone(DESIGN_TABLES);edit(d);assert.ok(validateDesignTables(d).length);}
});
test('strategies are spread across real factions including religious forces; recruitment preserves personal commands',()=>{
 const opening=new Map(nationalRoster('all-heroes-251',nationalWorld('all-heroes-251').cities).map(p=>[p.id,p.faction]));
 for(const key of STRATAGEM_POOL){
  const factions=new Set(STRATAGEMS[key].roster.map(id=>opening.get(id)).filter(Boolean));
  assert.ok(factions.size>=(['fireSignal','shareIntent','holdFirm','sowDiscord'].includes(key)?1:2),STRATAGEMS[key].name+' is too concentrated in the actual opening');
 }
 assert.deepEqual(officerStratagems('person-255'),['heal']);
 assert.deepEqual(officerStratagems('person-226'),['holdFirm']);
 for(const id of ['person-255','person-226','person-601','person-520','ju'])for(const faction of ['cao','yuan','force-2','sunce']){
  assert.deepEqual(commanderStratagems({...OFFICER_CATALOG.find(u=>u.id===id),role:'advisor',faction}),officerStratagems(id));
 }
});
test('same name chooses one eligible source and only leadership and intellect scale it',()=>{
 const weak={id:'person-637',role:'leader',leadership:50,intellect:50},strong={id:'shao',role:'advisor',leadership:90,intellect:90};
 assert.equal(selectStratagemSource([weak,strong],'fortify').id,'shao');assert.deepEqual(selectStratagemSource([strong,strong],'fortify'),selectStratagemSource([strong],'fortify'));
 const commander={...weak,leadership:95,intellect:60},adviser={...weak,leadership:60,intellect:95};
 assert.ok(stratagemProfile('fortify',commander).strength>stratagemProfile('fortify',adviser).strength);
 for(const key of ['heal','zhou-redcliffs'])assert.ok(stratagemProfile(key,adviser).strength>stratagemProfile(key,commander).strength);
 assert.ok(stratagemProfile('disrupt',adviser).power>stratagemProfile('disrupt',commander).power);
 for(const key of Object.keys(STRATAGEMS)){assert.deepEqual(stratagemProfile(key,{...weak,force:1,politics:1,charm:1}),stratagemProfile(key,{...weak,force:100,politics:100,charm:100}));assert.ok(STRATAGEMS[key].cooldown>stratagemProfile(key,{...weak,leadership:100,intellect:100}).duration);}
});
