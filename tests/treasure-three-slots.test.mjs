import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {personalBondStrength} from '../bonds.mjs';
import {grantTreasure,storeTreasure,treasureBondPreview,treasureRecord,treasureOfficerRows} from '../treasures.mjs';
import {equippedTreasureIds,treasureInSlot,removeTreasureEquipment} from '../treasure-equipment.mjs';
import {defaultCustomBattle,validateCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {hasStatus,shieldAmount} from '../tactics.mjs';
import {treasureBondBonuses} from '../treasure-battle.mjs';
const put=(s,id)=>{for(const r of treasureOfficerRows(s))removeTreasureEquipment(r.unit,id);Object.assign(treasureRecord(s,id),{state:'treasury',factionId:'cao',cityId:null,holderId:null});};
test('weapon, mount and other equipment coexist; confirmation replaces only the occupied category',()=>{
 const s=newCampaign(7),u=s.cities.find(c=>c.id==='chenliu').units[0];
 for(const id of ['skyHalberd','redHare','brightArmor','greenDragon'])put(s,id);
 for(const id of ['skyHalberd','redHare','brightArmor'])assert.equal(grantTreasure(s,id,u.id,{replace:true}),null);
 assert.deepEqual(equippedTreasureIds(u),['skyHalberd','redHare','brightArmor']);const before=serializeCampaign(s);
 assert.match(grantTreasure(s,'greenDragon',u.id),/确认替换.*方天画戟/);assert.equal(serializeCampaign(s),before);
 assert.equal(grantTreasure(s,'greenDragon',u.id,{replace:true}),null);assert.deepEqual(equippedTreasureIds(u),['greenDragon','redHare','brightArmor']);assert.equal(treasureRecord(s,'skyHalberd').state,'treasury');assert.equal(treasureInSlot(u,'other'),'brightArmor');validateCampaign(JSON.parse(serializeCampaign(s)));
});
test('equipped weapon and mount stay active after the entry shield expires',()=>{
 const d=defaultCustomBattle();d.ownTeam[0].treasureIds=['skyHalberd','redHare','brightArmor'];const s=generateBattle(d),u=s.battle.sides[0].units[0];assert.equal(u.treasureEntries,undefined);lockDeployment(s.battle);
 for(const status of ['shield'])assert.ok(hasStatus(s.battle,u,status));assert.equal(Object.keys(u.treasureEntries).length,1);assert.equal(shieldAmount(s.battle,u),120);
 for(const v of s.battle.sides.flatMap(s=>s.units))v.cooldown=100;const copy=validateSave(structuredClone(s));for(let i=0;i<7;i++){stepBattle(s.battle,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});}
 assert.ok(!hasStatus(s.battle,u,'valor'));assert.ok(unitAttributes(u,s.battle).breakdown.move.modifiers.some(m=>m.label==='赤兔'));assert.ok(hasStatus(s.battle,u,'shield'));assert.deepEqual(s,copy);
 while(s.battle.tick<49&&!s.battle.result)stepBattle(s.battle,{aiSides:[]});assert.ok(!hasStatus(s.battle,u,'haste'));assert.ok(!hasStatus(s.battle,u,'shield'));assert.equal(unitAttributes(u,s.battle).breakdown.attack.modifiers.find(m=>m.label==='方天画戟').factor,1.12);validateSave(s);
});
test('two different source layers of the same entry status do not overwrite each other',()=>{
 const d=defaultCustomBattle();d.ownTeam[0].treasureIds=['blueSteel','shadow','westernShuMap'];const s=generateBattle(d),u=s.battle.sides[0].units[0];lockDeployment(s.battle);assert.equal(u.statuses.rapidAdvance.sources.length,2);assert.ok(unitAttributes(u,s.battle).breakdown.martialPower.modifiers.some(m=>m.label==='青釭剑'));validateSave(s);
});
test('separate equipped bonds can both count, duplicate sources and obsolete effects cannot',()=>{
 const u={treasureIds:['ganjiang','redHare','sunZiNotes']};
 const two=[{id:'bondVanguard',points:2},{id:'bondStrategist',points:1}];
 for(const bondId of ['bondVanguard','bondMercy','bondEscort'])assert.deepEqual(treasureBondBonuses({...u,treasureDesigns:{redHare:{kind:'bond',bondId,bonus:1}}}),two);
});
test('one holder uses only the strongest item, then falls back to the weaker item after removal',()=>{
 const u={treasureIds:['redFirmament','threeStrategies'],bondGrowth:{levels:{}}};
 assert.equal(personalBondStrength(u).levels.bondWarlord,3);
 assert.equal(treasureBondPreview({},'skyHalberd',u).text,'枭雄 3 → 1');
 removeTreasureEquipment(u,'redFirmament');
 assert.equal(personalBondStrength(u).levels.bondWarlord,1);
 assert.equal(treasureBondPreview({},'wuzi',u).text,'先锋 0 → 2，枭雄 1 → 0');
 removeTreasureEquipment(u,'threeStrategies');assert.deepEqual(personalBondStrength(u).levels,{});
 const full={treasureIds:['ganjiang','wuzi'],bondGrowth:{levels:{bondMight:1,bondWarlord:2,bondRider:3,bondTiger:2}}};
 assert.equal(personalBondStrength(full).levels.bondVanguard,2);
 assert.equal(personalBondStrength(full).points,10);
});
test('transfer, replacement, and storage update the real holder without changing native points',()=>{
 const s=newCampaign(7);
 for(const id of ['sunZiNotes','southernMap'])put(s,id);
 const officer=id=>treasureOfficerRows(s).find(row=>row.unit.id===id).unit;
 const cao=officer('cao'),guo=officer('jia'),base=personalBondStrength(cao);
 assert.equal(grantTreasure(s,'sunZiNotes',cao.id,{replace:true}),null);
 const equipped=personalBondStrength(cao);
 assert.equal(equipped.points,base.points+1);
 assert.equal(equipped.levels.bondStrategist,3);
 const before=serializeCampaign(s);
 const p=treasureBondPreview(s,'southernMap',cao);
 assert.equal(p.text,'奇兵 1 → 2，谋主 3 → 2');
 assert.equal(p.before,p.after);assert.equal(serializeCampaign(s),before);
 assert.equal(grantTreasure(s,'sunZiNotes',guo.id,{replace:true}),null);
 assert.deepEqual(personalBondStrength(cao),base);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));
 const savedGuo=treasureOfficerRows(restored).find(r=>r.unit.id===guo.id).unit;
 assert.equal(personalBondStrength(savedGuo).levels.bondStrategist,3);
 assert.equal(storeTreasure(restored,'sunZiNotes'),null);
 assert.equal(personalBondStrength(savedGuo).levels.bondStrategist,2);
});
test('custom battles reject two items of one category and duplicates across armies',()=>{
 const d=defaultCustomBattle();d.ownTeam[0].treasureIds=['skyHalberd','greenDragon'];assert.throws(()=>validateCustomBattle(d),/宝物/);d.ownTeam[0].treasureIds=['skyHalberd','redHare','brightArmor'];d.enemyTeam[0].treasureIds=['redHare'];assert.throws(()=>validateCustomBattle(d),/宝物/);
});
