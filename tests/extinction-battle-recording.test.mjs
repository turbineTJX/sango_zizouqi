import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignStep,advanceCampaignDay,activeBattles,readDailySnapshot,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {fieldFromCity,approachDestination,approachFieldContact} from './helpers/field-campaign.mjs';
import {equippedTreasureIds} from '../treasure-equipment.mjs';
import {defaultTreasurePack,changeTreasureEffect} from '../treasure-catalog.mjs';
import {grantTreasure,treasureRecord} from '../treasures.mjs';
import {replayFrame} from '../campaign-replay.mjs';

test('extinction transfers originals without rewriting the concluded battle loadout',()=>{
 const s=newCampaign(23,'coalition-190','cao',{allAI:true}),c=s.cities.find(c=>c.id==='chenliu');
 const a=fieldFromCity(s,'town-4'),edge=s.roads.find(pair=>pair.includes(c.id));
 a.location=edge.find(id=>id!==c.id);a.route=[c.id];a.target=c.id;approachDestination(s,a,0);
 s.campaign.phase='executing';s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;
 advanceCampaignStep(s);
 const r=s.campaign.battles.find(r=>r.cityId===c.id&&!r.settled);assert.ok(r);
 const defender=r.battle.sides[1-r.attackSide],held=defender.units.flatMap(u=>equippedTreasureIds(u));assert.ok(held.length);
 // End this controlled siege through the common settlement, including actual
 // last-main-city extinction and confiscation. No AI outcome is inferred.
 for(const u of defender.units){u.hp=0;u.battleDamage=u.initial;u.status='defeated';}
 r.battle.result={winner:r.attackSide,reason:'击溃'};
 advanceCampaignStep(s);assert.ok(r.settled);assert.ok(s.campaign.talent.defeats.cao);
 assert.deepEqual(defender.units.flatMap(u=>equippedTreasureIds(u)),held);
 assert.ok(held.every(id=>s.campaign.treasures.items.find(t=>t.id===id).factionId!=='cao'));
 const before=serializeCampaign(s),copy=validateCampaign(JSON.parse(before));assert.equal(serializeCampaign(copy),before);
 for(let n=0;n<3;n++){advanceCampaignStep(s);advanceCampaignStep(copy);}
 assert.equal(serializeCampaign(s),serializeCampaign(copy));
 const broken=JSON.parse(before),record=broken.campaign.battles.find(b=>b.id===r.id);
 const u=record.battle.sides[1-record.attackSide].units.find(u=>equippedTreasureIds(u).length);
 u.equipment.weapon=null;
 assert.throws(()=>validateCampaign(broken),'unexplained loadout damage must still fail validation');
});

test('confiscating the last custom weapon preserves both days of a concurrent battle and their replay frames',()=>{
 const pack=defaultTreasurePack();
 pack.treasures.blueSteel=changeTreasureEffect(pack.treasures.blueSteel,'attribute','martialPower',14);
 const s=newCampaign(23,'coalition-190','cao',{allAI:true,treasureDesigns:pack.treasures});
 assert.equal(grantTreasure(s,'blueSteel','jia',{faction:'cao',automatic:true}),null);
 const expedition=fieldFromCity(s,'chenliu',{ids:['jia']}),enemy=fieldFromCity(s,'ye');
 const [left,right]=s.roads.find(([a,b])=>a.startsWith('junction:')&&b.startsWith('junction:')&&a.endsWith(':ye')&&b.endsWith(':ye'));
 expedition.location=left;expedition.route=[right];expedition.target=right;
 enemy.location=right;enemy.route=[left];enemy.target=left;approachFieldContact(s,expedition,enemy);
 const besieger=fieldFromCity(s,'town-4'),edge=s.roads.find(pair=>pair.includes('chenliu'));
 besieger.location=edge.find(id=>id!=='chenliu');besieger.route=['chenliu'];besieger.target='chenliu';approachDestination(s,besieger,0);
 s.campaign.phase='executing';s.campaign.ai.lastPlanDay=s.campaign.day;s.campaign.diplomacy.lastDay=s.campaign.day;

 advanceCampaignStep(s);
 const ongoing=activeBattles(s).find(r=>r.kind==='field');
 const siege=activeBattles(s).find(r=>r.kind==='siege'&&r.cityId==='chenliu');
 for(const u of siege.battle.sides[1-siege.attackSide].units){u.hp=0;u.battleDamage=u.initial;u.status='defeated';}
 siege.battle.result={winner:siege.attackSide,reason:'击溃'};advanceCampaignStep(s);
 assert.ok(siege.settled&&!ongoing.settled);
 assert.equal(treasureRecord(s,'blueSteel').state,'treasury');
 assert.ok(advanceCampaignDay(s).dayEnded);
 const save=serializeCampaign(s),restored=validateCampaign(JSON.parse(save));
 assert.equal(serializeCampaign(restored),save);
 const r=restored.campaign.battles.find(b=>b.id===ongoing.id);
 const holder=b=>b.sides.flatMap(side=>side.units).find(u=>u.id==='jia');
 for(const before of [readDailySnapshot(r,1),replayFrame(r,0).battle]){
  const u=holder(before);assert.deepEqual(u.treasureIds,['blueSteel']);assert.equal(u.treasureDesigns.blueSteel.percent,14);
 }
 for(const after of [r.battle,readDailySnapshot(r,2),replayFrame(r,r.replay.frames.length-1).battle]){
  const u=holder(after);assert.deepEqual(u.treasureIds,[]);assert.equal(u.treasureDesigns,undefined);
 }
});
