import {equippedTreasureIds,treasureSlot,setTreasureEquipment,removeTreasureEquipment} from '../treasure-equipment.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ANCIENT_TREASURES,THREE_KINGDOMS_MASTERPIECES,treasureOrigin} from '../data/design/treasure-origins.mjs';
import {TREASURE_DESIGNS,TREASURE_RULES} from '../data/design/treasures.mjs';
import {newCampaign,serializeCampaign,validateCampaign,beginExecution,advanceCampaignDay,activeBattles,chooseEncounter,transferOfficer,appointGovernor} from '../strategic-campaign.mjs';
import {treasureRecord,treasureOfficerRows,treasureResident,manageTreasuresAI,grantTreasure,equipTreasure,storeTreasure,recordTreasureWork,finishTreasureTurn,settleBattleTreasures,treasureCaptureCandidates,validateTreasures,conquerTreasures} from '../treasures.mjs';
import {fieldFromCity,approachFieldContact} from './helpers/field-campaign.mjs';
import {advancePersonnel,isTransport,personnelSpeed,TRANSPORT_SPEED} from '../personnel-movement.mjs';
import {hasStrategicTrait} from '../strategic-traits.mjs';
import {defaultCustomBattle,validateCustomBattle} from '../custom-battle.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {makeOfficer,lockDeployment,stepBattle,validateSave,fillSlots} from '../engine.mjs';
import {bondLevels,personalBondStrength,sideBonds} from '../bonds.mjs';
import {bondSummary} from '../bond-display.mjs';
import {treasureBondBonus,treasureBondBonuses,recordTreasureDamage} from '../treasure-battle.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {setStatus,hasStatus,refreshShield} from '../tactics.mjs';
import {refreshTreasureStatuses} from '../treasure-statuses.mjs';
import {treasuresMarkup,treasureUnitMarkup} from '../treasure-view.mjs';
import {TREASURE_EFFECTS,changeTreasureEffect} from '../treasure-catalog.mjs';
import {NATIONAL_SCENARIO_DESIGNS} from '../data/design/national-scenarios.mjs';
import {fateRoll,officerLossResult,resolveOfficerLoss,releaseCaptive} from '../officer-fates.mjs';
import {roadDistance} from '../strategic-movement.mjs';
import {campaignInfoDetail,campaignInfoMarkup} from '../campaign-info.mjs';
const firstEntry=u=>Object.values(u.treasureEntries||{})[0];
test('treasure details use short effect fields for all items and edited entry effects',()=>{
 const u=newCampaign(7).cities.find(c=>c.id==='xuchang').units[0];
 function fields(id,d){
  const html=treasureUnitMarkup({...u,treasureIds:[id],treasureDesigns:{[id]:d}});
  const details=JSON.parse(html.match(/data-details="([^"]+)"/)[1].replaceAll('&quot;','"'));
  assert.equal(details.treasureId,id);
  const rows=details.groups[0].rows;
  for(const [label,,value] of rows){
   assert.ok(value&&value.length<=18,d.name+' '+label);
   assert.doesNotMatch(label+value,/授予|替换|换装|回合|[。；]/);
  }
  return rows.map(r=>r[2]).join(' ');
 }
 for(const [id,d] of Object.entries(TREASURE_DESIGNS)){
  const text=fields(id,d);
  if(d.kind==='attribute')assert.ok(text.includes(d.percent+'%'));
  if(d.kind==='bond')assert.match(text,/可新增羁绊/);
  if(d.kind==='entry')assert.ok(text.includes(TREASURE_EFFECTS[d.status]));
 }
 assert.match(fields('wuzi',TREASURE_DESIGNS.wuzi),/先锋 \+2.*选练锐卒/);
 assert.doesNotMatch(fields('wuzi',changeTreasureEffect(TREASURE_DESIGNS.wuzi,'bond','bondSpear')),/选练锐卒/);
 for(const [key,name] of Object.entries(TREASURE_EFFECTS)){
  const text=fields('redHare',changeTreasureEffect(TREASURE_DESIGNS.redHare,'entry',key,3));
  assert.ok(text.includes(name));
  if(key==='aid')assert.match(text,/每场一次.*6%.*600人/);
 }
});
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const fail=(ok,message)=>assert.ok(ok,message);
function storage(s,id,cityId){const t=treasureRecord(s,id);for(const o of treasureOfficerRows(s))if(equippedTreasureIds(o.unit).includes(id))removeTreasureEquipment(o.unit,id);Object.assign(t,{state:'treasury',cityId:null,factionId:s.cities.find(c=>c.id===cityId).owner,holderId:null});return t;}
function battle(id='skyHalberd',holder=null){const d=defaultCustomBattle();if(holder)d.ownTeam[0].id=holder;d.ownTeam[0].treasureId=id;const s=generateBattle(d);lockDeployment(s.battle);return s;}
test('catalogue is bounded and seven new worlds have one physical record per treasure',()=>{
 assert.equal(Object.keys(TREASURE_DESIGNS).length,160);assert.equal(Object.values(TREASURE_DESIGNS).filter(d=>d.kind==='bond').length,62);
 assert.equal(new Set(Object.values(TREASURE_DESIGNS).map(d=>d.name)).size,160);
 for(const [slot,n] of Object.entries({weapon:79,mount:16,other:65}))assert.equal(Object.keys(TREASURE_DESIGNS).filter(id=>treasureSlot(id)===slot).length,n);
 for(const spec of NATIONAL_SCENARIO_DESIGNS){const s=newCampaign(23,spec.id);assert.equal(s.campaign.treasures.items.length,160);assert.equal(new Set(s.campaign.treasures.items.map(t=>t.id)).size,160);restore(s);}
});
test('ancient prizes stay hidden, personal treasures start with their designated owners and the AI leaves surplus in storage',()=>{
 assert.equal(ANCIENT_TREASURES.length,19);
 for(const key of ['mozi','wuzi','artOfWar','liGuangBow','redFirmament'])assert.ok(ANCIENT_TREASURES.includes(key));
 const counts=[0,0,0];
 for(const [key,d] of Object.entries(TREASURE_DESIGNS)){
  if(ANCIENT_TREASURES.includes(key)||THREE_KINGDOMS_MASTERPIECES.includes(key)){
   assert.equal(d.kind,'bond');
   const twoPointBonds=['bondFortress','bondArcher','bondVanguard'];
   assert.equal(d.bonus,key==='redFirmament'?3:twoPointBonds.includes(d.bondId)?2:1,d.name);
  }else if(d.kind==='bond')assert.equal(d.bonus,1,d.name);
  if(d.kind==='bond')counts[d.bonus-1]++;
 }
 assert.deepEqual(counts,[53,8,1]);
 for(const spec of NATIONAL_SCENARIO_DESIGNS){
  const s=newCampaign(19,spec.id),items=s.campaign.treasures.items;
  assert.ok(!s.campaign.treasures.events.some(e=>e.kind==='grant'));
  for(const t of items){
   const {owner,absent}=treasureOrigin(t.id,spec);
   if(ANCIENT_TREASURES.includes(t.id)||!owner&&!absent){
    assert.equal(t.state,'hidden',t.id);assert.ok(!t.holderId&&!t.factionId&&t.cityId);
   }
   if(t.state==='person')assert.equal(t.holderId,owner,t.id);
   if(t.state==='treasury')assert.equal(t.originalOwner,owner,t.id);
   if(absent)assert.equal(t.state,'absent',t.id);
  }
  if(spec.kind==='fictional'){
   const sunJian=treasureOfficerRows(s).find(row=>row.unit.id===treasureRecord(s,'imperialSeal').holderId).unit;
   const strength=personalBondStrength(sunJian);
   assert.equal(sunJian.id,'person-366');
   assert.equal(strength.base.bondWarlord,undefined);assert.equal(strength.levels.bondWarlord,1);
   assert.equal(strength.points,strength.nativePoints+1);
   const bow=treasureRecord(s,'luBuBow');
   assert.equal(bow.state,'treasury');assert.equal(bow.originalOwner,'person-661');
   assert.equal(treasureRecord(s,'xuAxe').holderId,'person-291');
   assert.equal(treasureRecord(s,'crimsonBlade').holderId,'person-186');
   assert.equal(treasureRecord(s,'ironWhip').holderId,'person-164');
   assert.equal(treasureRecord(s,'whiteCrane').holderId,'person-337');
   manageTreasuresAI(s);assert.equal(bow.state,'treasury');assert.equal(bow.holderId,null);
  }
 }
});
test('weapons supply one lasting attribute or one personal bond bonus while equipped',()=>{
 const weapons=Object.entries(TREASURE_DESIGNS).filter(([,d])=>d.category==='weapon');
 assert.equal(weapons.filter(([,d])=>d.kind==='attribute').length,51);
 assert.equal(weapons.filter(([,d])=>d.kind==='bond').length,28);
 for(const [id,d] of weapons){
  const b=battle(id).battle,u=b.sides[0].units[0];assert.equal(u.treasureEntries?.[id],undefined);
  const bare={...u,treasureIds:[]};
  for(const tick of [0,20,180]){
   b.tick=tick;
   if(d.kind==='bond'){assert.deepEqual(treasureBondBonuses(u),[{id:d.bondId,points:d.bonus}]);continue;}
   const withWeapon=unitAttributes(u,b),without=unitAttributes(bare,b);
   assert.ok(Math.abs(withWeapon[d.attribute]/without[d.attribute]-(1+d.percent/100))<1e-9,d.name);
   if(d.attribute==='attackSpeed')assert.ok(Math.abs(without.attackInterval/withWeapon.attackInterval-(1+d.percent/100))<1e-9,d.name);
  }
  removeTreasureEquipment(u,id);assert.deepEqual(unitAttributes(u,b),unitAttributes(bare,b));
 }
});
test('every catalogue item uses the shared grant path and replaces only its own category',()=>{
 const s=newCampaign(7),u=s.cities.find(c=>c.id==='chenliu').units[0];
 for(const id of Object.keys(TREASURE_DESIGNS)){
  storage(s,id,'xuchang');const before=equippedTreasureIds(u),slot=treasureSlot(id),old=before.find(t=>treasureSlot(t)===slot);
  assert.equal(grantTreasure(s,id,u.id,{replace:true}),null);assert.ok(equippedTreasureIds(u).includes(id));
  assert.deepEqual(equippedTreasureIds(u).filter(t=>treasureSlot(t)!==slot),before.filter(t=>treasureSlot(t)!==slot));
  if(old)assert.equal(treasureRecord(s,old).state,'treasury');restore(s);
 }
});
test('the five military classics reward their strategic theme independently of troop type',()=>{
 const themes={wuzi:'bondVanguard',threeStrategies:'bondWarlord',simaArt:'bondMirror',sixTeachings:'bondScheme',weiliao:'bondFortress'};
 for(const [id,key] of Object.entries(themes)){
  assert.equal(TREASURE_DESIGNS[id].bondId,key);
  assert.ok(ANCIENT_TREASURES.includes(id));
 }
 const book={treasureIds:['wuzi'],bondGrowth:{levels:{bondSpear:2}}};
 assert.deepEqual(personalBondStrength(book).levels,{bondSpear:2,bondVanguard:2});
});
test('all 23 default bonds can be granted from zero or added to native points without truncation',()=>{
 const keys=new Set();
 for(const [id,d] of Object.entries(TREASURE_DESIGNS).filter(([,v])=>v.kind==='bond')){
  keys.add(d.bondId);
  for(const n of [0,1,2,3]){
   const base=n?{[d.bondId]:n}:{};
   const power=personalBondStrength({treasureIds:[id],bondGrowth:{levels:base}});
   assert.equal(power.levels[d.bondId],n+d.bonus,d.name);
   assert.equal(power.nativePoints,n);assert.equal(power.treasurePoints,d.bonus);
  }
 }
 assert.equal(keys.size,23);
 for(const key of ['Charm','Heroine','Mercy'])assert.ok(keys.has('bond'+key));
 assert.ok(!keys.has('bondWind'));
});
test('defensive treasures use a single reduction and independently expiring sources',()=>{
 const d=defaultCustomBattle();d.ownTeam[0].treasureIds=['whiteFeatherFan','liangzhou','dragonScaleArmor'];const s=generateBattle(d),b=s.battle,u=b.sides[0].units[0];lockDeployment(b);
 const base=unitAttributes({...u,statuses:{}},b);
 assert.equal(u.statuses.ward.sources.length,2);
 assert.equal(unitAttributes(u,b).move,base.move);assert.equal(unitAttributes(u,b).discipline,base.discipline);
 assert.ok(Math.abs(unitAttributes(u,b).damageReduction-.2)<1e-8);
 setStatus(b,u,'ward',2,{percent:50,sourceId:u.id,sourceSkillName:'短时减伤'});assert.equal(unitAttributes(u,b).damageReduction,.5);
 b.tick=3;refreshTreasureStatuses(b,u);assert.equal(u.statuses.ward.percent,20);
 b.tick=25;refreshTreasureStatuses(b,u);assert.equal(u.statuses.ward.sources.length,1);
 b.tick=49;refreshTreasureStatuses(b,u);assert.ok(!hasStatus(b,u,'ward'));
});
test('former treasure specialists use ordinary discovery and capture chances',()=>{
 for(const id of ['person-277','person-51','person-402','person-152','person-204','person-525','person-117','person-242']){
  assert.ok(!hasStrategicTrait({id},'treasureDiscovery'));assert.ok(!hasStrategicTrait({id},'treasureCapture'));
 }
});
test('grant always equips one item, replacement requires confirmation and returns the old item to the treasury',()=>{
 const s=newCampaign(7),c=s.cities.find(c=>c.id==='xuchang'),u=c.units.find(u=>u.id!==c.governor);storage(s,'brightArmor',c.id);storage(s,'artOfWar',c.id);
 assert.equal(grantTreasure(s,'brightArmor',u.id),null);assert.equal(equippedTreasureIds(u)[0],'brightArmor');const before=serializeCampaign(s);
 assert.match(grantTreasure(s,'artOfWar',u.id),/确认替换/);assert.equal(serializeCampaign(s),before);
 assert.equal(grantTreasure(s,'artOfWar',u.id,{replace:true}),null);assert.equal(equippedTreasureIds(u).at(-1),'artOfWar');assert.equal(treasureRecord(s,'brightArmor').state,'treasury');assert.equal(treasureRecord(s,'brightArmor').factionId,'cao');restore(s);
 fieldFromCity(s,c.id,{ids:[u.id]});assert.match(storeTreasure(s,'artOfWar'),/锁定/);assert.match(grantTreasure(s,'artOfWar','cao'),/锁定/);assert.ok(equipTreasure(s,u.id,null));assert.match(treasuresMarkup(s),/随军.*锁定/);restore(s);
});
test('Guandu records only real Blue Steel grants, including a later grant back to its opening holder',()=>{
 const s=newCampaign(290221,'guandu-200','cao');
 const sword=treasureRecord(s,'blueSteel');
 const cao=treasureResident(s,'cao','cao').unit;
 const dun=treasureResident(s,'dun','cao').unit;
 function assertGrantHistory(recipients){
  const events=s.campaign.treasures.events.filter(e=>e.kind==='grant'&&e.treasureId===sword.id);
  const nodes=s.campaign.activity.nodes.filter(n=>n.phase==='granted'&&n.result.treasureId===sword.id);
  assert.deepEqual(events.map(e=>e.officerId),recipients);
  assert.deepEqual(nodes.map(n=>n.officerId),recipients);
 }
 assert.equal(s.campaign.day,1);
 assert.equal(sword.holderId,cao.id);
 assert.deepEqual(equippedTreasureIds(cao),['blueSteel','yellowLightning','mengde']);
 const opening=serializeCampaign(s);
 for(const options of [{},{replace:true},{checkOnly:true}]){
  const error=grantTreasure(s,sword.id,cao.id,options);
  assertGrantHistory([]);
  assert.ok(error);
  assert.equal(serializeCampaign(s),opening);
 }

 assert.equal(grantTreasure(s,sword.id,dun.id),null);
 assert.equal(sword.holderId,dun.id);
 assert.deepEqual(equippedTreasureIds(cao),['yellowLightning','mengde']);
 assert.ok(equippedTreasureIds(dun).includes(sword.id));
 assert.equal(equipTreasure(s,dun.id,sword.id),null);
 const transferred=serializeCampaign(s);
 assert.ok(grantTreasure(s,sword.id,dun.id,{replace:true}));
 assert.equal(serializeCampaign(s),transferred);
 assertGrantHistory([dun.id]);

 assert.equal(storeTreasure(s,sword.id),null);
 assert.equal(sword.state,'treasury');
 assert.equal(sword.holderId,null);
 assert.ok(!equippedTreasureIds(dun).includes(sword.id));
 assert.equal(grantTreasure(s,sword.id,cao.id),null);
 assert.equal(sword.holderId,cao.id);
 assert.deepEqual(equippedTreasureIds(cao),['blueSteel','yellowLightning','mengde']);
 assertGrantHistory([dun.id,cao.id]);
 restore(s);
});
test('officer and troop dossiers expose the common treasure manager without revealing hidden items',()=>{
 const s=newCampaign(7),id=s.cities.find(c=>c.id==='xuchang').units[0].id;
 const view=type=>campaignInfoMarkup(s,{type,id,objectOnly:true}).body;
 for(const type of ['unit','officer'])assert.ok(campaignInfoDetail(s,type,id).sections.some(x=>x.id==='treasure'&&x.html.includes('treasure-open')));
 assert.match(view('unit'),/treasure-open/);
 assert.match(view('officer'),/data-kind="treasures"/);
 assert.doesNotMatch(view('officer'),/treasure-open|treasure-slots/);
 assert.match(view('treasures'),/treasure-open/);
 assert.doesNotMatch(treasuresMarkup(s),/青龙偃月刀/);
});
test('cross-city grants take effect immediately without moving people or resources',()=>{
 const s=newCampaign(7),to=treasureOfficerRows(s).find(o=>o.faction==='cao'&&o.location==='chenliu'&&treasureResident(s,o.unit.id));storage(s,'brightArmor','xuchang');
 const before=serializeCampaign(s),people=JSON.stringify(s.campaign.idle),resources=s.cities.map(c=>[c.gold,c.grain,c.manpower]);
 assert.equal(grantTreasure(s,'brightArmor',to.unit.id,{equip:true,checkOnly:true}),null);assert.equal(serializeCampaign(s),before);
 assert.equal(grantTreasure(s,'brightArmor',to.unit.id,{equip:true}),null);assert.equal(treasureRecord(s,'brightArmor').holderId,to.unit.id);assert.equal(equippedTreasureIds(to.unit).at(-1),'brightArmor');assert.equal(JSON.stringify(s.campaign.idle),people);assert.deepEqual(s.cities.map(c=>[c.gold,c.grain,c.manpower]),resources);assert.doesNotMatch(treasuresMarkup(s,{id:'brightArmor',recipientId:to.unit.id}),/跨城运送武将|data-treasure-courier/);restore(s);
 storage(s,'medicineBook','xuchang');fieldFromCity(s,'chenliu',{ids:[to.unit.id]});const locked=serializeCampaign(s);assert.match(grantTreasure(s,'medicineBook',to.unit.id),/未出征/);assert.match(grantTreasure(s,'brightArmor','cao'),/锁定/);assert.equal(serializeCampaign(s),locked);
});

test('civil travel allows allocation while deployed troops and foreign recipients remain locked',()=>{
 const s=newCampaign(7),o=s.campaign.idle.find(o=>o.faction==='cao'&&o.location==='xuchang'&&o.unit.id!=='cao');storage(s,'brightArmor','xuchang');assert.equal(transferOfficer(s,o.unit.id,'chenliu'),null);
 assert.equal(grantTreasure(s,'brightArmor',o.unit.id,{equip:true}),null);assert.equal(grantTreasure(s,'brightArmor','cao',{replace:true}),null);assert.equal(treasureRecord(s,'brightArmor').holderId,'cao');assert.ok(grantTreasure(s,'brightArmor','shao'));restore(s);
});

test('AI allocates a city treasure to an eligible officer in another city without a courier',()=>{
 const s=newCampaign(7),from=s.cities.find(c=>c.id==='guandu'),to=s.cities.find(c=>c.id==='baima');to.units.push(...from.units);from.units=[];from.governor=null;for(const o of s.campaign.idle.filter(o=>o.faction==='yuan'&&o.location===from.id))o.location=to.id;
 storage(s,'brightArmor',from.id);const people=s.campaign.idle.length;manageTreasuresAI(s);const t=treasureRecord(s,'brightArmor'),holder=treasureOfficerRows(s).find(o=>o.unit.id===t.holderId);assert.equal(t.state,'person');assert.equal(holder.location,to.id);assert.equal(equippedTreasureIds(holder.unit).includes(t.id),true);assert.equal(s.campaign.idle.length,people);restore(s);
});

test('one officer activates both native and book-boosted three-point bonds',()=>{
 const u={...makeOfficer('cao'),status:'active',side:0,hp:3000,treasureId:'sunZiNotes'};
 assert.deepEqual(treasureBondBonus(u),{id:'bondStrategist',points:1});
 assert.equal(bondLevels(u).bondStrategist,3);
 assert.equal(personalBondStrength(u).points,8);
 assert.deepEqual(sideBonds({sides:[{units:[u]}]},0).bondStrategist,{points:3,tier:2});
 assert.deepEqual(sideBonds({sides:[{units:[u]}]},0).bondWarlord,{points:3,tier:2});
});
test('first real entry grants each status once; preview, reserves and save reload cannot refresh it',()=>{
 for(const [id,d] of Object.entries(TREASURE_DESIGNS).filter(([,d])=>d.kind==='entry')){
  const draft=defaultCustomBattle();draft.ownTeam[0].treasureId=id;const s=generateBattle(draft),u=s.battle.sides[0].units.find(u=>u.id===draft.ownTeam[0].id);assert.equal(firstEntry(u),undefined);lockDeployment(s.battle);assert.equal(firstEntry(u).id,id);assert.ok(hasStatus(s.battle,u,d.status));validateSave(structuredClone(s));
  const entry=structuredClone(firstEntry(u)),copy=validateSave(structuredClone(s));for(let i=0;i<(d.steps>6?48:24)+2;i++){stepBattle(s.battle,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});}assert.deepEqual(s.battle,copy.battle);assert.equal(firstEntry(u).tick,entry.tick);assert.ok(!hasStatus(s.battle,u,d.status)||u.statuses[d.status]?.sourceTreasure!==id);
 }
});
test('stronger ordinary status expires independently and withdrawal preserves other sources',()=>{
 const s=battle('liangzhou'),b=s.battle,u=b.sides[0].units[0];setStatus(b,u,'ward',2,{percent:40,sourceId:u.id,sourceSkillName:'营垒测试'});assert.equal(u.statuses.ward.percent,40);b.tick=3;refreshTreasureStatuses(b,u);assert.equal(u.statuses.ward.sourceTreasure,'liangzhou');assert.equal(u.statuses.ward.until,25);
 setStatus(b,u,'ward',10,{percent:40,sourceId:u.id,sourceSkillName:'常规营垒'});u.withdrawing=true;refreshTreasureStatuses(b,u);assert.equal(u.statuses.ward.sourceSkillName,'常规营垒');assert.equal(u.statuses.ward.sources,undefined);assert.equal(firstEntry(u).removed,true);
});
test('one-time aid uses only real wounds and persists across saves; treasure shield is independent',()=>{
 const s=battle('medicineBook'),b=s.battle,u=b.sides[0].units[0];for(let i=0;i<3;i++)stepBattle(b,{aiSides:[]});assert.equal(u.treasureAid,undefined);
 u.hp-=1000;u.battleDamage+=1000;stepBattle(b,{aiSides:[]});const healed=u.treasureAid.medicineBook;
 assert.equal(healed,Math.min(600,Math.floor(u.initial*.06)));
 const copy=validateSave(structuredClone(s));for(let i=0;i<8;i++){stepBattle(b,{aiSides:[]});stepBattle(copy.battle,{aiSides:[]});}
 assert.deepEqual(copy,s);assert.equal(u.treasureAid.medicineBook,healed);
 const armor=battle('brightArmor'),a=armor.battle.sides[0].units[0];assert.equal(a.statuses.shield.layers[0].amount,Math.min(400,Math.floor(a.initial*.04)));setStatus(armor.battle,a,'shield',20,{amount:10,source:'normal',label:'普通护盾'});a.withdrawing=true;refreshTreasureStatuses(armor.battle,a);refreshShield(armor.battle,a);assert.equal(a.statuses.shield.layers.length,1);assert.equal(a.statuses.shield.layers[0].source,'normal');
});
test('custom uniqueness spans both sides and reinforcements; malformed entry sources are rejected',()=>{
 const d=defaultCustomBattle();d.ownTeam[0].treasureId='skyHalberd';d.enemyTeam[0].treasureId='skyHalberd';assert.throws(()=>validateCustomBattle(d),/宝物/);
 const s=battle('liangzhou'),u=s.battle.sides[0].units[0];u.statuses.ward.until++;assert.throws(()=>validateSave(s),/宝物/);
 const c=newCampaign(7);c.campaign.treasures.items.push({...c.campaign.treasures.items[0]});assert.throws(()=>restore(c),/宝物/);
});
test('domestic discovery commits the one turn roll and shared 30 day interval without rerolls',()=>{
 const s=newCampaign(7),u=s.cities.find(c=>c.id==='xuchang').units[0],t=storage(s,'artOfWar','xuchang');Object.assign(t,{state:'hidden',cityId:'xuchang',factionId:null});s.campaign.day=10;
 recordTreasureWork(s,{id:'work:one',key:'fair',officerId:u.id,faction:'cao',cityId:'xuchang',factor:1,productive:true,finished:true});finishTreasureTurn(s);const e=s.campaign.treasures.events.find(e=>e.kind==='discovery');assert.equal(e.probability,.02);const before=JSON.stringify(s.campaign.treasures);finishTreasureTurn(s);assert.equal(JSON.stringify(s.campaign.treasures),before);
 s.campaign.treasures.lastDiscovery.cao=10;s.campaign.day=20;recordTreasureWork(s,{id:'work:two',key:'fair',officerId:u.id,faction:'cao',cityId:'xuchang',factor:1,productive:true,finished:true});finishTreasureTurn(s);assert.equal(s.campaign.treasures.events.filter(e=>e.kind==='discovery').length,1);
});
test('plunder requires real damage to the selected original holder and never creates an item',()=>{
 const world=newCampaign(7),d=defaultCustomBattle();d.ownTeam[0].id='person-204';d.enemyTeam[0].treasureId='skyHalberd';const s=generateBattle(d);lockDeployment(s.battle);const b=s.battle,actor=b.sides[0].units[0],target=b.sides[1].units[0];
 // The battle units still follow the real entry processor; strategic rows represent its actors.
 world.campaign.idle.push({unit:makeOfficer(actor.id,3000),faction:'cao',location:'xuchang',destination:null,remainingDays:0});const enemy=treasureOfficerRows(world).find(o=>o.unit.id===target.id);assert.ok(enemy);const t=treasureRecord(world,'skyHalberd');Object.assign(t,{state:'person',holderId:target.id,cityId:null});target.hp=0;target.status='defeated';b.result={winner:0,reason:'测试真实战后入口'};
 recordTreasureDamage(b,actor,{...target,type:'gate'},1000);assert.equal(actor.treasureDamage,undefined);recordTreasureDamage(b,actor,target,target.initial*.1);const candidates=treasureCaptureCandidates(world,b),r={id:'loot-fixture',cityId:'guandu',battle:b};settleBattleTreasures(world,r,candidates);assert.equal(world.campaign.treasures.events.find(e=>e.kind==='capture').probability,.05);const count=world.campaign.treasures.events.length;settleBattleTreasures(world,r,candidates);assert.equal(world.campaign.treasures.events.length,count);assert.equal(world.campaign.treasures.items.length,160);
});
test('captivity seals the single equipped treasure, release equips it again, and death hides that same original',()=>{
 for(const fate of ['CAPTIVE','DEAD']){
  const s=newCampaign(7),c=s.cities.find(c=>c.id==='xuchang'),u=c.units.find(u=>u.id!==c.governor);storage(s,'brightArmor',c.id);assert.equal(grantTreasure(s,'brightArmor',u.id),null);
  const eventId=Array.from({length:1000},(_,i)=>'treasure-fate:'+i).find(id=>officerLossResult(fateRoll(s,id),'yuan')===fate);
  assert.equal(resolveOfficerLoss(s,{unit:u,faction:'cao',location:c.id,enemy:'yuan',eventId}),fate);
  assert.equal(treasureRecord(s,'brightArmor').state,fate==='DEAD'?'hidden':'captive');assert.deepEqual(equippedTreasureIds(u),[]);restore(s);
  if(fate==='CAPTIVE'){assert.equal(releaseCaptive(s,u.id,{automatic:true}),null);assert.equal(treasureRecord(s,'brightArmor').state,'person');assert.equal(equippedTreasureIds(u)[0],'brightArmor');restore(s);}
 }
});
test('ordinary transport interception still loses the travelling officer original treasure',()=>{
 const s=newCampaign(7),courier=s.campaign.idle.find(o=>o.location==='xuchang'&&o.unit.id!=='cao');storage(s,'brightArmor','xuchang');assert.equal(grantTreasure(s,'brightArmor',courier.unit.id),null);assert.equal(transferOfficer(s,courier.unit.id,'chenliu',{cargo:{gold:0,grain:100,manpower:0}}),null);
 assert.equal(appointGovernor(s,'guandu',null,{faction:'yuan',scheduled:true}),null);
 const to=courier.journey.route[0],a=fieldFromCity(s,'guandu');a.location='xuchang';a.travel={from:'xuchang',to,road:'main',progress:0};a.route=[to];a.target=to;
 const battles=s.campaign.battles.length;advancePersonnel(s,courier);assert.equal(treasureRecord(s,'brightArmor').state,'hidden');assert.equal(treasureRecord(s,'brightArmor').cityId,'xuchang');assert.equal(s.campaign.battles.length,battles);assert.equal(s.campaign.treasures.items.length,160);restore(s);
});

test('ordinary discovery records its actual primary actor and ignores failed work',()=>{
 const s=newCampaign(7),actor='person-277';s.campaign.day=10;const t=storage(s,'artOfWar','xuchang');Object.assign(t,{state:'hidden',cityId:'xuchang',factionId:null});
 recordTreasureWork(s,{id:'work:fail',key:'fair',officerId:actor,faction:'cao',cityId:'xuchang',factor:0,productive:false,finished:true});assert.equal(s.campaign.treasures.sources.length,0);
 // Add the actual actor as a city resident, rather than substituting an Eye assistant.
 s.campaign.domestic.people=s.campaign.domestic.people.filter(p=>p.id!==actor);s.campaign.idle.push({unit:makeOfficer(actor,0),faction:'cao',location:'xuchang',destination:null,remainingDays:0});
 recordTreasureWork(s,{id:'work:eye',key:'fair',officerId:actor,faction:'cao',cityId:'xuchang',factor:1,productive:true,finished:true});finishTreasureTurn(s);const e=s.campaign.treasures.events.find(e=>e.kind==='discovery');assert.equal(e.probability,.02);assert.equal(e.workSource.officerId,actor);assert.equal(e.workSource.key,'fair');validateTreasures(s,fail);
});
test('real normal-mode encounter settles physical treasures once and resumes from the same snapshot',()=>{
 const s=newCampaign(11);for(const c of s.cities)for(const u of c.units)u.retreatAt=null;storage(s,'brightArmor','xuchang');const holder=s.cities.find(c=>c.id==='xuchang').units[0];assert.equal(grantTreasure(s,'brightArmor',holder.id,{replace:true}),null);const own=fieldFromCity(s,'xuchang',{target:'guandu'}),enemy=fieldFromCity(s,'guandu',{target:'xuchang'});approachFieldContact(s,own,enemy);beginExecution(s);
 let r;for(let i=0;i<25&&!r;i++){advanceCampaignDay(s);r=activeBattles(s)[0];}assert.ok(r);chooseEncounter(s,r.id,false);const copy=restore(s);
 for(let i=0;i<120&&!r.settled;i++){for(const state of [s,copy]){if(state.campaign.phase==='planning')beginExecution(state);for(const fight of activeBattles(state).filter(r=>r.awaiting))chooseEncounter(state,fight.id,false);advanceCampaignDay(state);}}
 assert.ok(r.settled);assert.ok(Array.isArray(r.report.treasures));assert.ok(r.report.treasures.length<=1);assert.equal(serializeCampaign(s),serializeCampaign(copy));restore(s);
});
