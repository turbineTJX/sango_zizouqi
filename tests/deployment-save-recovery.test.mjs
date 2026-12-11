import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCampaignStep,appointEncounterRoles,beginExecution,chooseEncounter,newCampaign,
  serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {approachFieldContact,fieldFromCity} from './helpers/field-campaign.mjs';
import {deployUnit,lockDeployment} from '../engine.mjs';
import {canOccupy} from '../battlefield.mjs';

function encounter(){
  const state=newCampaign(125),city=state.cities.find(c=>c.id==='xuchang');
  const army=fieldFromCity(state,city.id,{ids:city.units.filter(u=>u.troops>0).map(u=>u.id),target:'guandu'});
  army.leader='liao';
  const enemy=fieldFromCity(state,'guandu',{target:city.id});
  assert.equal(beginExecution(state),null);
  approachFieldContact(state,army,enemy);
  assert.ok(advanceCampaignStep(state).encounter);
  const record=state.campaign.battles.find(r=>r.awaiting&&r.armyIds.includes(army.id));
  assert.equal(chooseEncounter(state,record.id,true),null);
  return {state,army,battle:record.battle,units:record.battle.sides[0].units};
}

function emptyCell(battle,unit){
  const active=battle.sides.flatMap(side=>side.units).filter(u=>u.status==='active');
  for(let y=0;y<8;y++)for(let x=0;x<5;x++){
    if(canOccupy(battle,unit,x,y)&&!active.some(u=>u.x===x&&u.y===y))return {x,y};
  }
  throw Error('Fixture needs an empty deployment cell');
}
function oldStartingFlags(army,units){
  for(const u of army.units)u.first=units.find(live=>live.id===u.id)?.status==='active';
}
function resume(state){return validateCampaign(JSON.parse(serializeCampaign(state)));}

test('a saved strategic roster over capacity is rejected without moving the troops',()=>{
  const {state,army,battle,units}=encounter();
  const surplus=units.find(u=>u.status==='reserve');
  Object.assign(surplus,emptyCell(battle,surplus),{status:'active'});
  oldStartingFlags(army,units);
  assert.throws(()=>resume(state),/首发超出容量/);
});

test('a valid seventh unit gained through a battle appointment keeps its position on recovery',()=>{
  const {state,army,battle,units}=encounter();
  const previous=army.units.map(u=>u.first),seventh=units.find(u=>u.status==='reserve');
  assert.equal(appointEncounterRoles(state,army.id,{leader:'cao',advisor:army.advisor}),null);
  const dest=emptyCell(battle,seventh);
  assert.equal(deployUnit(battle,seventh.id,dest.x,dest.y),null);
  const loaded=resume(state);
  assert.deepEqual(loaded.armies.find(a=>a.id===army.id).units.map(u=>u.first),previous);
  const placed=loaded.battle.sides[0].units.find(u=>u.id===seventh.id);
  assert.deepEqual({x:placed.x,y:placed.y},dest);
  assert.equal(lockDeployment(loaded.battle),null);
});
