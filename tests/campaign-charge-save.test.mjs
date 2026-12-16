import test from 'node:test';
import assert from 'node:assert/strict';
import {issueCommand,lockDeployment} from '../engine.mjs';
import {setStatus} from '../tactics.mjs';
import {validateGameSave} from '../game-save-validation.mjs';
import {CAMPAIGN_TIME} from '../combat-rules.mjs';
import {newCampaign,beginExecution,advanceCampaignStep,chooseEncounter,serializeCampaign,readDailySnapshot} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity,approachFieldContact} from './helpers/field-campaign.mjs';

test('national battle saves and daily snapshots retain an interrupted charge without a hit',()=>{
  const state=newCampaign(521207,'guandu-200');
  const source=state.cities.find(c=>c.owner==='cao'&&c.units.some(u=>u.tactics.includes('rush')));
  const id=source.units.find(u=>u.tactics.includes('rush')).id;
  const attackers=fieldFromCity(state,source.id,{ids:[id],target:'ye'});
  const defenders=fieldFromCity(state,'ye',{ids:['shao'],target:'xuchang'});
  assert.equal(beginExecution(state),null);
  // Place the marching columns at contact on the land road from Baima to Ye.
  attackers.location='baima';
  attackers.route=['ye'];
  approachFieldContact(state,attackers,defenders);
  assert.ok(advanceCampaignStep(state).encounter);
  const record=state.campaign.battles.find(r=>r.armyIds.includes(attackers.id));
  assert.equal(chooseEncounter(state,record.id,true),null);
  const b=record.battle;
  assert.equal(lockDeployment(b),null);
  const [rider,target]=b.sides.map(side=>side.units[0]);
  // Keep both armies in place until a real charge can span the day boundary.
  const lastStep=CAMPAIGN_TIME.stepsPerDay-1;
  setStatus(b,rider,'stun',lastStep-1);
  setStatus(b,target,'stun',lastStep+1);
  for(let i=0;i<lastStep-1;i++)advanceCampaignStep(state);
  assert.equal(rider.tacticCasts.rush||0,0);
  Object.assign(rider,{x:4,y:3,intent:100});Object.assign(target,{x:7,y:3});
  for(const key of rider.tactics)rider.skillReady[key]=key==='rush'?0:999;
  advanceCampaignStep(state);
  assert.equal(state.campaign.stepInDay,lastStep);
  assert.equal(rider.movementAim?.skillId,'rush');
  const targetId=rider.movementAim.targetId,chargeTick=record.battle.tick;
  assert.equal(issueCommand(record.battle,'retreat'),null);
  assert.ok(advanceCampaignStep(state).dayEnded);

  const findMiss=b=>b.effects.find(e=>e.from===rider.id&&e.to===targetId&&e.missed);
  const miss=findMiss(record.battle);
  assert.equal(miss?.damage,0);
  assert.equal(miss.tacticGeometry,undefined);
  const day=state.campaign.day;
  assert.equal(record.battle.tick,chargeTick+1);
  assert.deepEqual(findMiss(readDailySnapshot(record,day)),miss);
  const save=serializeCampaign(state);
  const restored=validateGameSave(JSON.parse(save));
  assert.deepEqual(findMiss(restored.battle),miss);
  const savedRecord=s=>s.campaign.battles.find(r=>r.id===record.id);
  assert.deepEqual(readDailySnapshot(savedRecord(restored),day),record.battle);
  advanceCampaignStep(state);
  advanceCampaignStep(restored);
  assert.deepEqual(restored.battle,state.battle);
  assert.deepEqual(findMiss(readDailySnapshot(savedRecord(restored),day)),miss);

  const forged=JSON.parse(save);
  const snapshot=savedRecord(forged).snapshots.find(s=>s.day===day);
  findMiss(snapshot.data).damage=1;
  assert.throws(()=>validateGameSave(forged),/战法落空记录无效/);
});
