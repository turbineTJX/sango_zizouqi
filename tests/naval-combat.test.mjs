import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICER_CATALOG,withOfficerLibrary} from '../officer-catalog.mjs';
import {officerEdit,emptyOfficerLibrary,validateOfficerDocument} from '../officer-library-data.mjs';
import {equipmentTypes} from '../troop-equipment.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
import {TROOPS,unitAttributes} from '../unit-stats.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {planBattleCouncilsAI,lockDeployment,stepBattle,validateSave,deployUnit,syncCombatForm} from '../engine.mjs';
import {rankEnemyReserves} from '../battle-ai.mjs';
import {validateCustomBattle,swapCustomBattle} from '../custom-battle-rules.mjs';
import {BATTLE_MAPS,WATERWAY_MAP_IDS} from '../data/design/battle-maps.mjs';
import {validateBattleMaps} from '../battle-map-validation.mjs';
import {equipmentMarkup} from '../army-setup-view.mjs';
import {combatComparison,expeditionSelectionMarkup} from '../combat-comparison.mjs';
import {newCampaign} from '../strategic-campaign.mjs';
import {servingPeople} from '../talent-core.mjs';

const officer=name=>OFFICER_CATALOG.find(u=>u.name===name);
const entry=(name,type='spear',ship='ship')=>({id:officer(name).id,type,level:5,troops:3000,equipment:{ship,siege:null}});
const draft=(mapId='river-open')=>({seed:208,terrain:'river',mapId,ownTeam:[entry('周瑜','cavalry')],enemyTeam:[entry('曹操','spear')]});

test('Changban opens with a deeper pool of deployed S crews in Wu, while Cao retains his Jingzhou captains',()=>{
 const s=newCampaign(208,'changban-208');
 const serving=[...servingPeople(s).values()].filter(r=>r.unit.troops>0);
 const trained=f=>serving.filter(r=>r.faction===f&&troopAptitude(r.unit,'ship')===3).map(r=>r.unit);
 const wu=trained('sunquan'),cao=trained('cao');
 assert.ok(wu.length>cao.length);
 for(const [crew,names] of [[wu,['周瑜','吕蒙']],[cao,['蔡瑁','张允']]]){
  for(const name of names)assert.ok(crew.find(u=>u.name===name)?.equipment.ship,name);
 }
});

test('expedition and unit review distinguish an equipped fleet from skilled commanders without a ship',()=>{
 const s=newCampaign(208,'changban-208','sunquan');
 const units=[...servingPeople(s).values()].filter(r=>r.faction==='sunquan'&&['周瑜','甘宁'].includes(r.unit.name)).map(r=>r.unit);
 assert.equal(units.length,2);
 for(const html of [expeditionSelectionMarkup(s,[],units),combatComparison(s,units)]){
  assert.match(html,/data-column-title="舰船适性"/);
  const rows=html.match(/<tr\b[^>]*>.*?<\/tr>/gs);
  assert.ok(rows.some(row=>row.includes('周瑜')&&/aria-label="走舸"[^]*?<\/span><\/td><td>卓绝<\/td>/.test(row)));
  assert.ok(rows.some(row=>row.includes('甘宁')&&/无<\/td><td>卓绝<\/td>/.test(row)));
 }
 const ashore=units.filter(u=>!u.equipment.ship);
 assert.doesNotMatch(expeditionSelectionMarkup(s,[],ashore),/data-column-title="舰船适性"/);
});

test('on identical light ships Zhou Yu moves a step sooner than Cao Cao on either side',()=>{
 for(const swap of [false,true]){
  const d=draft();d.ownTeam[0].type='spear';
  const {battle:b}=generateBattle(swap?swapCustomBattle(d):d);
  planBattleCouncilsAI(b,[0,1]);
  assert.equal(lockDeployment(b),null);
  const [zhou,cao]=[Number(swap),Number(!swap)].map(side=>b.sides[side].units[0]);
  const start=[zhou.x,cao.x];
  for(let i=0;i<2;i++)stepBattle(b,{aiSides:[0,1]});
  assert.equal(Math.abs(zhou.x-start[0]),1);
  assert.equal(cao.x,start[1]);
  stepBattle(b,{aiSides:[0,1]});assert.equal(Math.abs(cao.x-start[1]),1);
 }
});

test('fleet training belongs to the officer, including Jingzhou officers serving other rulers',()=>{
 for(const [name,grade] of [['周瑜',3],['黄盖',3],['甘宁',3],['陆逊',3],['吕蒙',3],['蔡瑁',3],['张允',3],['文聘',2],['曹操',0],['张辽',0]]){
  const o=officer(name);
  for(const type of ['spear','cavalry','longbow'])for(const formType of equipmentTypes('ship')){
   const u={...o,type,formType,hp:3000};
   assert.equal(troopAptitude(u),grade,name+' '+type+' '+formType);
   assert.equal(troopAptitude(u,'ram'),troopAptitude(u,type));
   assert.equal(unitAttributes(u).move,TROOPS[formType].move*[.9,1,1.1,1.2][grade]);
  }
 }
});

test('the editor can assign zero naval training without changing land skills, equipment or the active catalogue',()=>{
 const o=officer('周瑜'),edit=officerEdit(o);
 edit.aptitudes.ship=4;assert.throws(()=>validateOfficerDocument(edit));
 edit.aptitudes.ship=0;
 withOfficerLibrary({...emptyOfficerLibrary(),officers:[edit]},()=>{
  const u=entry('周瑜','archer');
  assert.equal(troopAptitude(u,'louShip'),0);
  assert.equal(troopAptitude(u,'archer'),3);
  assert.match(equipmentMarkup(u,'data-command-type'),/舰船 生疏/);
 });
 assert.equal(troopAptitude(o,'ship'),3);
});

test('a skilled crew gains attack, defense and sailing speed only aboard, with no bonus on the bridge',()=>{
 const s=generateBattle(draft('river-crossing')),b=s.battle,u=b.sides[0].units[0];
 const stats=()=>unitAttributes(u,b);
 assert.equal(deployUnit(b,u.id,3,2),null);
 const land=stats();
 assert.equal(deployUnit(b,u.id,3,3),null);
 const afloat=stats();
 for(const [key,factor] of [['attack',1.03],['defense',1.03],['move',1.2]]){
  const mods=afloat.breakdown[key].modifiers.filter(m=>m.label.includes('适性'));
  assert.deepEqual(mods.map(m=>m.factor),[factor]);
 }
 assert.equal(afloat.martialPower,land.martialPower);
 assert.equal(afloat.strategyPower,land.strategyPower);
 assert.equal(lockDeployment(b),null);
 Object.assign(u,{x:6,y:3});syncCombatForm(b,u);
 assert.equal(u.formType,null);
 assert.equal(stats().move,TROOPS.cavalry.move*.8);
 assert.equal(troopAptitude(u),officer('周瑜').aptitudes.cavalry);
 for(const key of ['attack','defense','move'])assert.ok(!stats().breakdown[key].modifiers.some(m=>m.label.includes('舰船')));
});

test('waterway map validation rejects landings, unshipped waves and sieges',()=>{
 const maps=structuredClone(BATTLE_MAPS);
 maps['river-open'].tiles[3][5]='bridge';
 assert.ok(validateBattleMaps(maps).some(e=>e.includes('river-open')));
 for(const id of WATERWAY_MAP_IDS){
  const d=draft(id);
  assert.throws(()=>validateCustomBattle({...d,battleKind:'siege'}),/携船/);
  const unshipped=entry('黄盖','spear',null);
  assert.throws(()=>validateCustomBattle({...d,enemyTeam:[unshipped]}),/携船/);
  assert.throws(()=>validateCustomBattle({...d,reinforcements:[{name:'后援',tick:3,side:0,team:[unshipped]}]}),/携船/);
 }
});

test('naval council evaluates the carried ship without moving reserves or consuming random numbers',()=>{
 const b=generateBattle(draft()).battle;
 const [u]=b.sides[0].units;
 const candidates=['ship','louShip'].map(ship=>({...u,id:'test-'+ship,x:-1,y:-1,status:'reserve',formType:null,equipment:{ship,siege:null}}));
 b.sides[0].units=candidates;
 const before=structuredClone(b);
 assert.equal(rankEnemyReserves(b,candidates,0)[0],candidates[1]);
 assert.deepEqual(b,before);
});

for(const id of WATERWAY_MAP_IDS)for(const reverse of [false,true])test(id+' sailing, relief and resumption on '+(reverse?'right':'left'),()=>{
 const d=draft(id);
 d.reinforcements=[{name:'援军',tick:2,side:0,team:[entry('甘宁','halberd','mengchong')]}];
 const s=generateBattle(reverse?swapCustomBattle(d):d),b=s.battle,side=Number(reverse);
 planBattleCouncilsAI(b,[0,1]);
 assert.equal(lockDeployment(b),null);
 const crew=b.sides[side].units;
 assert.equal(crew[0].formType,'ship');assert.equal(crew[1].formType,null);
 const options={aiSides:[0,1],pauseForReinforcements:false};
 for(let i=0;i<3;i++)stepBattle(b,options);
 assert.equal(crew[1].formType,'mengchong');
 const restored=validateSave(JSON.parse(JSON.stringify(s)));
 while(!b.result){
  for(const u of b.sides.flatMap(a=>a.units).filter(u=>u.status==='active')){
   assert.equal(BATTLE_MAPS[id].tiles[u.y][u.x],'water');
   assert.equal(u.formType,u.equipment.ship);
  }
  stepBattle(b,options);stepBattle(restored.battle,options);
 }
 assert.deepEqual(restored.battle,b);
 for(const army of b.sides)assert.ok(army.units.some(u=>u.contribution.damage>0));
});
