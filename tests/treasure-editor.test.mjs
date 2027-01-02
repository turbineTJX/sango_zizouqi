import test from 'node:test';
import assert from 'node:assert/strict';
import {ADDITIONAL_TREASURES} from '../data/design/treasure-origins.mjs';
import {TREASURE_DESIGNS,treasureDesign} from '../data/design/treasures.mjs';
import {defaultTreasurePack,validateTreasurePack,changeTreasureEffect} from '../treasure-catalog.mjs';
import {sideBondDetails,personalBondStrength} from '../bonds.mjs';
import {rank} from '../field-rules.mjs';
import {TreasureEditor} from '../treasure-editor.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {defaultCustomBattle} from '../custom-battle.mjs';
import {lockDeployment,stepBattle,validateSave} from '../engine.mjs';
import {unitAttributes} from '../unit-stats.mjs';
import {hasStatus} from '../tactics.mjs';
import {newCampaign,validateCampaign,serializeCampaign,beginExecution,advanceCampaignDay} from '../strategic-campaign.mjs';
import {grantTreasure,treasureRecord,treasureOfficerRows} from '../treasures.mjs';
import {removeTreasureEquipment} from '../treasure-equipment.mjs';
import {fieldFromCity,approachFieldContact} from './helpers/field-campaign.mjs';
import {activeBattles,chooseEncounter} from '../strategic-campaign.mjs';
import {TREASURE_EFFECTS} from '../treasure-catalog.mjs';
const custom=()=>{const p=defaultTreasurePack();p.treasures.skyHalberd=changeTreasureEffect({...p.treasures.skyHalberd,name:'试制画戟'},'attribute','discipline',9);return p;};
test('treasure editor rejects malformed catalogues and unsupported powers without changing its saved pack',async()=>{
 const p=custom();validateTreasurePack(p);
 for(const mutate of [p=>delete p.treasures.redHare,p=>p.treasures.skyHalberd.name='画戟&试制',p=>p.treasures.redHare.name=p.treasures.dillu.name,p=>p.treasures.skyHalberd.percent=16,p=>p.treasures.skyHalberd.percent=1.5,p=>p.treasures.skyHalberd.attribute='invincible',p=>p.treasures.skyHalberd.category='horse',p=>p.treasures.brightArmor.fraction=.5,p=>p.treasures.redFirmament.bondId='bondPeach',...[0,4,1.5,'2'].map(n=>p=>p.treasures.redFirmament.bonus=n),p=>p.treasures.skyHalberd.unknown=true]){const bad=structuredClone(p);mutate(bad);assert.throws(()=>validateTreasurePack(bad));}
 const editor=new TreasureEditor({storage:{async write(){throw Error('disk full');}}});editor.selected='skyHalberd';editor.change('name','本机画戟');const saved=structuredClone(editor.pack);await assert.rejects(editor.save(),/disk full/);assert.deepEqual(editor.pack,saved);assert.equal(editor.draft.treasures.skyHalberd.name,'本机画戟');
 await editor.importFile({size:1,async text(){return '{bad';}});assert.equal(editor.draft.treasures.skyHalberd.name,'本机画戟');
});
test('treasure editor saves, switches effects, imports atomically and supports undo and reset',async()=>{
 let stored;const e=new TreasureEditor({storage:{async write(p){stored=structuredClone(p);}}});e.selected='skyHalberd';assert.throws(()=>changeTreasureEffect(e.draft.treasures.skyHalberd,'bond','bondWind'));
 e.change('kind','bond');e.change('bonus','3');assert.equal(e.draft.treasures.skyHalberd.bonus,3);e.change('effect','bondSpear');assert.equal(validateTreasurePack(e.draft).treasures.skyHalberd.bondId,'bondSpear');
 assert.equal(e.draft.treasures.skyHalberd.bonus,3);
 e.change('kind','attribute');e.change('effect','attackSpeed');e.change('percent',9);assert.equal(e.draft.treasures.skyHalberd.bondId,undefined);await e.save();assert.deepEqual(stored,e.pack);assert.equal(e.saved,true);
 await e.action('reset',{},null);assert.deepEqual(e.draft.treasures.skyHalberd,TREASURE_DESIGNS.skyHalberd);await e.action('undo',{},null);assert.equal(e.saved,true);await e.action('redo',{},null);assert.deepEqual(e.draft.treasures.skyHalberd,TREASURE_DESIGNS.skyHalberd);
 await e.importFile({size:100,async text(){return JSON.stringify(custom());}});assert.equal(e.draft.treasures.skyHalberd.name,'试制画戟');assert.notDeepEqual(e.draft,e.pack);
});
test('edited equipment uses the saved attribute throughout combat',()=>{
 const pack=custom(),draft=defaultCustomBattle();draft.ownTeam[0].treasureIds=['skyHalberd'];
 const s=generateBattle(draft,{treasureDesigns:pack.treasures}),u=s.battle.sides[0].units[0];
 const boost=()=>unitAttributes(u,s.battle).breakdown.discipline.modifiers.find(m=>m.label==='试制画戟')?.factor;
 assert.equal(boost(),1.09);lockDeployment(s.battle);assert.equal(u.treasureEntries?.skyHalberd,undefined);
 const restored=validateSave(structuredClone(s));pack.treasures.skyHalberd.name='编辑器后来修改';
 for(let i=0;i<20;i++){stepBattle(s.battle);stepBattle(restored.battle);}
 assert.deepEqual(restored,s);assert.equal(boost(),1.09);
 const bad=structuredClone(s);bad.battle.sides[0].units[0].treasureDesigns.skyHalberd.percent=8;assert.throws(()=>validateSave(bad),/宝物配置/);
 removeTreasureEquipment(u,'skyHalberd');assert.equal(boost(),undefined);
});
test('先锋 +2 和 +1 分给两人得 3 点，集中给一人取最高 2 点也能生效',()=>{
 const {treasures}=defaultTreasurePack();
 treasures.skyHalberd=changeTreasureEffect(treasures.skyHalberd,'bond','bondVanguard',1);
 for(const split of [true,false]){
  const d=defaultCustomBattle();
  d.ownTeam=[{...d.ownTeam[0],id:'cao',treasureIds:split?['wuzi']:['skyHalberd','wuzi']},
   {...d.ownTeam[0],id:'jia',treasureIds:split?['skyHalberd']:[]}];
  const s=generateBattle(d,{treasureDesigns:treasures});lockDeployment(s.battle);
  const expected=split?{points:3,tier:2,holders:2,treasurePoints:3}:{points:2,tier:1,holders:1,treasurePoints:2};
  for(const b of [s.battle,validateSave(structuredClone(s)).battle]){
   assert.deepEqual(sideBondDetails(b,0).bondVanguard,expected);
   assert.equal(rank(b,0,'bondVanguard'),split?3:2);
  }
 }
});
test('two edited items on different officers contribute all three points and retain both personal bonuses on reload',()=>{
 const pack=custom(),d=defaultCustomBattle();
 pack.treasures.skyHalberd=changeTreasureEffect(pack.treasures.skyHalberd,'bond','bondStrategist',2);
 d.ownTeam=[{...d.ownTeam[0],id:'cao',treasureIds:['skyHalberd']},{...d.ownTeam[0],id:'jia',treasureIds:['tenWins']}];
 const s=generateBattle(d,{treasureDesigns:pack.treasures}),b=s.battle;
 lockDeployment(b);
 assert.deepEqual(b.sides[0].units.map(u=>personalBondStrength(u).levels.bondStrategist),[4,3]);
 const expected={points:7,tier:4,holders:2,treasurePoints:3};
 assert.deepEqual(sideBondDetails(b,0).bondStrategist,expected);
 assert.equal(rank(b,0,'bondStrategist'),5);
 assert.deepEqual(sideBondDetails(validateSave(structuredClone(s)).battle,0).bondStrategist,expected);
 b.sides[0].units[0].withdrawing=true;
 assert.deepEqual(sideBondDetails(b,0).bondStrategist,{points:3,tier:2,holders:1,treasurePoints:1});
 assert.equal(rank(b,0,'bondStrategist'),3);
});
test('normal-mode grants, replacement and day execution preserve the saved treasure configuration',()=>{
 const s=newCampaign(7,null,'cao',{treasureDesigns:custom().treasures}),u=s.cities.find(c=>c.id==='chenliu').units[0];
 for(const id of ['skyHalberd','greenDragon']){for(const r of treasureOfficerRows(s))removeTreasureEquipment(r.unit,id);Object.assign(treasureRecord(s,id),{state:'treasury',factionId:'cao',cityId:null,holderId:null});}
 assert.equal(grantTreasure(s,'skyHalberd',u.id,{replace:true}),null);assert.equal(treasureDesign('skyHalberd',u).name,'试制画戟');validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.equal(grantTreasure(s,'greenDragon',u.id,{replace:true}),null);assert.equal(u.treasureDesigns.skyHalberd,undefined);validateCampaign(JSON.parse(serializeCampaign(s)));
 beginExecution(s);advanceCampaignDay(s);validateCampaign(JSON.parse(serializeCampaign(s)));
});
test('all supported edited entry effects use their bounded real battle handlers',()=>{
 for(const status of Object.keys(TREASURE_EFFECTS)){
  const pack=custom();pack.treasures.redHare=changeTreasureEffect(pack.treasures.redHare,'entry',status,2);
  const draft=defaultCustomBattle();draft.ownTeam[0].treasureIds=['redHare'];const s=generateBattle(draft,{treasureDesigns:pack.treasures});lockDeployment(s.battle);
  assert.equal(hasStatus(s.battle,s.battle.sides[0].units[0],status),pack.treasures.redHare.kind==='entry',status);validateSave(JSON.parse(JSON.stringify(s)));
 }
});
test('normal-mode actual encounter carries the custom catalogue into live and saved battle snapshots',()=>{
 const s=newCampaign(11,null,'cao',{treasureDesigns:custom().treasures});
 for(const c of s.cities)for(const u of c.units)u.retreatAt=null;
 for(const r of treasureOfficerRows(s))removeTreasureEquipment(r.unit,'skyHalberd');Object.assign(treasureRecord(s,'skyHalberd'),{state:'treasury',factionId:'cao',cityId:null,holderId:null});
 const holder=s.cities.find(c=>c.id==='xuchang').units[0];assert.equal(grantTreasure(s,'skyHalberd',holder.id,{replace:true}),null);
 const own=fieldFromCity(s,'xuchang',{target:'guandu'}),enemy=fieldFromCity(s,'guandu',{target:'xuchang'});approachFieldContact(s,own,enemy);beginExecution(s);
 let r;for(let i=0;i<25&&!r;i++){advanceCampaignDay(s);r=activeBattles(s)[0];}assert.ok(r);chooseEncounter(s,r.id,false);
 const restored=validateCampaign(JSON.parse(serializeCampaign(s)));assert.equal(restored.campaign.battles[0].battle.treasureDesigns.skyHalberd.name,'试制画戟');
});
test('第七版宝物只升级原有效果，自定义名称与改装保留',()=>{
 const old=defaultTreasurePack();old.version=7;
 const t=old.treasures;
 t.phoenixRobe=changeTreasureEffect({...t.phoenixRobe,name:'凤衣'},'gear','aid');
 t.tigerBow=changeTreasureEffect(t.tigerBow,'attribute','attack',6);
 t.fireKnives=changeTreasureEffect(t.fireKnives,'attribute','attackSpeed',9);
 t.goddess=changeTreasureEffect(t.goddess,'entry','resolve',3);
 const loaded=validateTreasurePack(old);
 assert.equal(loaded.version,8);
 assert.deepEqual(loaded.treasures.phoenixRobe,{...TREASURE_DESIGNS.phoenixRobe,name:'凤衣'});
 assert.equal(loaded.treasures.tigerBow.bondId,'bondHeroine');
 assert.equal(loaded.treasures.goddess.bondId,'bondCharm');
 assert.deepEqual(loaded.treasures.fireKnives,t.fireKnives);
 assert.equal(t.tigerBow.kind,'attribute');
});
test('treasure imports accept the current pack format and legal weapon effects',()=>{
 const pack=custom();pack.version=1;
 assert.throws(()=>validateTreasurePack(pack),/版本/);
 pack.version=8;
 pack.treasures.skyHalberd={...changeTreasureEffect(pack.treasures.redHare,'entry','resolve',2),name:'试制画戟',category:'weapon'};
 assert.throws(()=>validateTreasurePack(pack),/入场增益/);
});
test('不同宝物的两窗修改可合并与撤销，同一件的冲突保留已保存配置及本窗草稿',async()=>{
 let stored=defaultTreasurePack();
 const storage={async update(operation){stored=validateTreasurePack(operation(structuredClone(stored)));return structuredClone(stored);}};
 const a=new TreasureEditor({storage,pack:structuredClone(stored)}),b=new TreasureEditor({storage,pack:structuredClone(stored)});
 a.selected='redFirmament';b.selected='darkSteel';const original=stored.treasures.darkSteel.name;
 a.change('name','甲窗之剑');await a.save();b.change('name','乙窗之剑');await b.save();
 assert.equal(stored.treasures.redFirmament.name,'甲窗之剑');assert.equal(stored.treasures.darkSteel.name,'乙窗之剑');
 await b.action('undo');await b.save();assert.equal(stored.treasures.redFirmament.name,'甲窗之剑');assert.equal(stored.treasures.darkSteel.name,original);
 a.change('name','甲窗再改');await a.save();b.selected='redFirmament';b.change('name','乙窗保留');
 await assert.rejects(b.save(),/其他窗口更改/);assert.equal(b.draft.treasures.redFirmament.name,'乙窗保留');assert.equal(stored.treasures.redFirmament.name,'甲窗再改');
});

test('v5 defaults receive new points while edited effects and v7 manual values survive',()=>{
 const p=custom();p.version=5;
 for(const d of Object.values(p.treasures))if(d.kind==='bond')d.bonus=1;
 p.treasures.wuzi.name='私藏吴子';
 p.treasures.sixTeachings=changeTreasureEffect(p.treasures.sixTeachings,'bond','bondTiger',1);
 const result=validateTreasurePack(p);
 assert.equal(result.treasures.wuzi.name,'私藏吴子');
 assert.equal(result.treasures.wuzi.bonus,2);assert.equal(result.treasures.artOfWar.bonus,1);
 assert.equal(result.treasures.sixTeachings.bonus,1);assert.equal(result.treasures.sixTeachings.bondId,'bondTiger');
 assert.equal(p.treasures.wuzi.bonus,1);
 result.treasures.wuzi.bonus=1;
 assert.equal(validateTreasurePack(result).treasures.wuzi.bonus,1);
});
test('v6 默认点数按新目录调整，保留自改点数、效果、名称及 v7 手动回调',()=>{
 const p=custom();p.version=6;
 const change=(id,key,n)=>p.treasures[id]=changeTreasureEffect(p.treasures[id],'bond',key,n);
 change('greatEdge','bondMight',3);change('artOfWar','bondScheme',3);
 change('hanFeizi','bondPoison',3);change('mozi','bondStrategist',2);
 change('imperialSeal','bondWarlord',3);p.treasures.imperialSeal.name='传国之玺';
 const copy=structuredClone(p),result=validateTreasurePack(p),t=result.treasures;
 assert.deepEqual(p,copy);assert.equal(result.version,8);
 assert.deepEqual(t.greatEdge,TREASURE_DESIGNS.greatEdge);
 assert.equal(t.artOfWar.bonus,1);assert.equal(t.imperialSeal.bonus,1);assert.equal(t.imperialSeal.name,'传国之玺');
 assert.deepEqual(t.hanFeizi,p.treasures.hanFeizi);assert.deepEqual(t.mozi,p.treasures.mozi);
 t.artOfWar=p.treasures.artOfWar;
 assert.deepEqual(validateTreasurePack(result),result);
});
function legacy(version){
 const p=custom();p.version=version;
 for(const id of Object.keys(ADDITIONAL_TREASURES))delete p.treasures[id];
 return p;
}
test('upgrade the five old default treatises only, keeping edited powers, names and manual branch choices',()=>{
 const p=custom();p.version=4;
 const before={wuzi:'bondSpear',sixTeachings:'bondRider',threeStrategies:'bondFleet',simaArt:'bondHalberd',weiliao:'bondSiege'};
 for(const [id,key] of Object.entries(before))p.treasures[id]=changeTreasureEffect(p.treasures[id],'bond',key,1);
 p.treasures.wuzi.name='家传吴子';
 p.treasures.skyHalberd=changeTreasureEffect(p.treasures.skyHalberd,'bond','bondHalberd');
 const original=structuredClone(p),loaded=validateTreasurePack(p);
 assert.deepEqual(p,original);assert.equal(loaded.version,8);
 for(const id of Object.keys(before))assert.equal(loaded.treasures[id].bondId,TREASURE_DESIGNS[id].bondId);
 assert.equal(loaded.treasures.wuzi.name,'家传吴子');
 assert.equal(loaded.treasures.skyHalberd.bondId,'bondHalberd');
 p.treasures.wuzi=changeTreasureEffect(p.treasures.wuzi,'bond','bondTiger');
 assert.equal(validateTreasurePack(p).treasures.wuzi.bondId,'bondTiger');
 loaded.treasures.wuzi=original.treasures.wuzi;
 assert.deepEqual(validateTreasurePack(loaded),loaded);
 const editor=new TreasureEditor();editor.selected='wuzi';
 assert.match(editor.markup(),/选练锐卒/);editor.change('effect','bondSpear');
 assert.doesNotMatch(editor.markup(),/选练锐卒/);
});
test('v3 expands the exact old catalogue and preserves renamed items and edited powers',()=>{
 const p=legacy(3);
 p.treasures.artOfWar=changeTreasureEffect({...p.treasures.artOfWar,name:'家传兵书'},'bond','bondStrategist',1);
 p.treasures.ironSerpent=changeTreasureEffect(p.treasures.ironSerpent,'attribute','attack',9);
 const result=validateTreasurePack(p);
 assert.equal(Object.keys(result.treasures).length,160);assert.equal(result.version,8);
 assert.equal(result.treasures.ironSerpent.percent,9);assert.equal(result.treasures.artOfWar.name,'家传兵书');
 assert.equal(result.treasures.artOfWar.bondId,'bondScheme');
 assert.deepEqual(result.treasures.taiyi,TREASURE_DESIGNS.taiyi);
 assert.equal(Object.keys(p.treasures).length,70);
 delete p.treasures.redHare;
 assert.throws(()=>validateTreasurePack(p),/70件/);
});
test('old bond items retain their name and migrate while unrelated edits and the original file survive',()=>{
 const p=legacy(2);
 p.treasures.artOfWar={kind:'bond',category:'book',bonus:1,bondId:'bondScholar',name:'私藏兵法',description:'智略增加1点'};
 const loaded=validateTreasurePack(p);
 assert.deepEqual(loaded.treasures.skyHalberd,p.treasures.skyHalberd);
 assert.equal(loaded.treasures.artOfWar.name,'私藏兵法');
 assert.equal(loaded.treasures.artOfWar.bondId,'bondScheme');
 assert.equal(loaded.treasures.artOfWar.description,TREASURE_DESIGNS.artOfWar.description);
 assert.equal(p.treasures.artOfWar.bondId,'bondScholar');
 p.treasures.artOfWar.bonus=2;
 assert.throws(()=>validateTreasurePack(p));
});

test('v2 restores the 166 defaults while preserving renamed items, custom effects and new edits',()=>{
 const p=legacy(2);
 p.treasures.artOfWar=changeTreasureEffect({...p.treasures.artOfWar,name:'家传孙子'},'entry','resolve',4);
 p.treasures.redFirmament=changeTreasureEffect(p.treasures.redFirmament,'attribute','attack',8);
 p.treasures.ganjiang=changeTreasureEffect(p.treasures.ganjiang,'attribute','attackSpeed',9);
 const loaded=validateTreasurePack(p);
 assert.equal(loaded.version,8);
 assert.equal(loaded.treasures.artOfWar.bondId,'bondScheme');
 assert.equal(loaded.treasures.artOfWar.name,'家传孙子');
 assert.equal(loaded.treasures.redFirmament.bondId,'bondWarlord');
 assert.equal(loaded.treasures.ganjiang.percent,9);
 loaded.treasures.redFirmament=p.treasures.redFirmament;
 assert.deepEqual(validateTreasurePack(loaded),loaded);
});
test('旧宝物编辑配置只迁移已知的合法效果，保留自定名及原文件',()=>{
 const p=custom(),m=p.treasures.medicineBook;
 p.treasures.medicineBook={name:'家传医书',category:m.category,kind:'entry',status:'regrowth',steps:6,description:'休整',fraction:.01,cap:100,totalFraction:.06,totalCap:600};
 const original=structuredClone(p),loaded=validateTreasurePack(p);
 assert.deepEqual(p,original);
 assert.deepEqual(loaded.treasures.medicineBook,{...m,name:'家传医书'});
 for(const bad of [{steps:7},{totalCap:601},{unknown:1},{description:''}]){
  const copy=structuredClone(p);Object.assign(copy.treasures.medicineBook,bad);
  assert.throws(()=>validateTreasurePack(copy),/旧宝物配置/);
 }
});
