import {siegeMobilizationFixture} from './helpers/siege-mobilization.mjs';
import {advanceCampaignStep,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import * as tactics from '../tactics.mjs';
import {focusSupport} from '../field-actions.mjs';
import {battleWounded} from '../combat-rules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_BONDS,FIELD_PARTNERS} from '../data/design/field-bonds.mjs';
import {BOND_IDS,BOND_ASSIGNMENTS} from '../data/design/bond-assignments.mjs';
import {OFFICER_DESIGNS} from '../data/design/officers.mjs';
import {COMMAND_RESOURCE,lockDeployment,stepBattle,validateSave,makeOfficer,issueCommand} from '../engine.mjs';
import {createScenario} from '../scenarios.mjs';
import {TREASURE_DESIGNS} from '../data/design/treasures.mjs';
import {bondContributors,bondSummary,personalBondsMarkup} from '../bond-display.mjs';
import {removeTreasureEquipment} from '../treasure-equipment.mjs';
import {bondList,sideBondDetails,personalBondStrength,sideBonds,advanceBonds,validBondGrowth} from '../bonds.mjs';
import {rank,fieldMultiplier,settleCooperation,siegeCover} from '../field-rules.mjs';
import {tacticBond,finishTacticBond,castStart} from '../field-tactics.mjs';
import {firstOffense,charm,syncField,kindle,fieldPulse} from '../field-events.mjs';
import {fieldCounter,beforeBasic,afterBasic,fieldAction,contactEvents} from '../field-actions.mjs';
import {abilityReference} from '../ability-reference.mjs';
import {bondOverview} from '../bond-reference.mjs';
import {unitTactics} from '../tactics.mjs';
import {emptyEquipment} from '../troop-equipment.mjs';
const byName=Object.fromEntries(Object.values(OFFICER_DESIGNS).map(p=>[p.name,p.id]));
const team=(names,type='spear')=>names.map((n,i)=>({id:byName[n]||n,type:type==='ship'?'archer':type==='ram'?'halberd':type,
 troops:3000,level:1,retreatAt:null,...(['ship','ram'].includes(type)?{equipment:{...emptyEquipment(),[type==='ship'?'ship':'siege']:type}}:{})}));
const neutral=Object.keys(BOND_ASSIGNMENTS).filter(id=>!Object.keys(BOND_ASSIGNMENTS[id]).length);
function battle(names,{side=0,type,defense=false,enemyType='spear',opponents=neutral.slice(0,4),seed=319,gear=[]}={}){
 const a=team(names,type),c=team(opponents,defense?'ram':type==='ship'?'ship':enemyType);
 gear.forEach((id,i)=>{if(id)a[i].treasureIds=[id];});
 const state=createScenario('custom-battle',seed,type==='ram'?0:20,null,{seed,terrain:type==='ship'?'river':'land',battleKind:defense?'defense':type==='ram'?(side?'defense':'siege'):'field',gateHp:50000,shieldPercent:0,ownTeam:side?c:a,enemyTeam:side?a:c});
 const b=state.battle;
 assert.equal(lockDeployment(b),null);
 return {state,b,army:b.sides[side],foes:b.sides[1-side],ours:b.sides[side].units,theirs:b.sides[1-side].units};
}
for(const side of [0,1])test('倾国满四点才会在敌军首次出手时自动策反，阵营 '+side,()=>{
 for(const [points,names] of [[2,['貂蝉']],[2,['貂蝉','吕布','陈宫']],[4,['貂蝉','大乔','小乔','吕布','陈宫']],[3,['貂蝉','大乔','吕布','陈宫']],[3,['大乔','小乔','甄氏']],[4,['貂蝉','小乔','甄氏']],[4,['貂蝉','大乔','甄氏']],[4,['貂蝉','小乔','甄氏','大乔']]]){
  const {state,b,army,theirs}=battle(names,{side});
  assert.equal(rank(b,side,'bondCharm'),points);
  for(const enemy of theirs)firstOffense(b,enemy);
  const active=theirs.filter(t=>t.field?.turnedUntil>b.tick);
  assert.equal(active.length,points===4?1:0);
  assert.equal(!!army.field.charmed,points===4);
  if(points<4)continue;
  assert.equal(active[0].field.turnedUntil,b.tick+24);
  assert.equal(charm(b,side),undefined);
  resume(state);
  for(const duplicate of [false,true]){
   const bad=structuredClone(state),units=bad.battle.sides[1-side].units;
   units.find(t=>(t.id!==active[0].id)===duplicate).field.turnedUntil=b.tick+(duplicate?1:25);
   assert.throws(()=>validateSave(bad),/在场羁绊/);
  }
 }
});
test('倾国宝物只补一点，单貂蝉不自动策反，分给两人可凑满',()=>{
 for(const [names,gear,points] of [
  [['貂蝉'],['phoenixRobe'],3],
  [['貂蝉','大乔'],['phoenixRobe'],4],
  [['貂蝉','赵云'],['phoenixRobe','goddess'],4]
 ]){
  const {b,state,theirs}=battle(names,{gear});
  assert.equal(rank(b,0,'bondCharm'),points);
  firstOffense(b,theirs[0]);
  assert.equal(theirs.filter(t=>t.field.turnedUntil>b.tick).length,points===4?1:0);
  resume(state);
 }
});
const kitsByBond={
 bondWarlord:['孙权','曹操'],
 bondFortress:['曹仁','霍峻'],
 bondMight:['黄忠','吕布'],
 bondVanguard:['曹纯','孙策'],
 bondDefiant:['曹昂','祖茂'],
 bondTiger:['典韦','许褚'],
 bondVeteran:['程普','严颜'],
 bondHalberd:['魏延','太史慈'],
 bondArcher:['孙尚香','黄忠'],
 bondStrategist:['曹操','郭嘉'],
 bondRider:['张辽','马超'],
 bondFleet:['甘宁','周泰'],
 bondSiege:['刘晔','高顺'],
 bondEngineer:['刘晔','黄月英'],
 bondSpear:['张飞','赵云'],
 bondDebate:['鲁肃','阚泽'],
 bondAmbush:['张辽','荀攸'],
 bondMinister:['诸葛亮','张昭'],
 bondTerrain:['王平','张燕'],
 bondDuel:['纪灵','华雄'],
 bondScheme:['郭嘉','庞统'],
 bondPoison:['李儒','贾诩'],
 bondMirror:['李典','辛宪英'],
 bondMusic:['周瑜','蔡琰'],
 bondCharm:['大乔','貂蝉'],
 bondHeroine:['孙尚香','吕玲绮'],
 bondMercy:['卞氏','吴国太'],
 bondRelief:['曹真','张郃'],
 bondEscape:['曹洪','关羽'],
};
const kits=Object.entries(TREASURE_DESIGNS).filter(([,d])=>d.kind==='bond').map(([id,d])=>[id,...kitsByBond[d.bondId]]);
for(const item of ['artOfWar','mozi','hanFeizi','warStates','qinScore','simaArt','sixTeachings','phoenixRobe','goddess','fireKnives','tigerBow','coldDamage']){
 const key=TREASURE_DESIGNS[item].bondId,d=FIELD_BONDS[key];
 test(d.name+'没有核心人物，三名普通持有人加宝物也只到 3 点效果',()=>{
  const {b,army,state}=battle(d.groups[0],{gear:[item]});
  assert.equal(rank(b,0,key),3);
  const display=sideBondDetails(b,0)[key];
  assert.equal(display.tier,2);assert.equal(display.points,3+TREASURE_DESIGNS[item].bonus);
  assert.equal(display.missing,OFFICER_DESIGNS[d.groups[1][0]].name);
  assert.equal(army.field.full[key],undefined);
  army.field.full[key]={tick:0,members:d.groups[0]};
  assert.throws(()=>resume(state),/在场羁绊/);
 });
}
for(const [i,[item,...names]] of kits.entries())test(TREASURE_DESIGNS[item].name+'计入持有者，达到满档并保留实际点数，退出或换装后不残留',()=>{
 const key=TREASURE_DESIGNS[item].bondId,top=FIELD_BONDS[key].actions.length+1,side=i%2;
 const {state,b,ours,army}=battle(names,{side,gear:[item]}),u=ours.find(v=>v.id===byName[names[0]]);
 const strength=personalBondStrength(u),bonus=TREASURE_DESIGNS[item].bonus,total=top-1+bonus;
 assert.equal(strength.levels[key],strength.base[key]+bonus);
 assert.equal(strength.points,strength.nativePoints+bonus);
 assert.equal(bondList(u,b).find(r=>r.id===key).level,strength.levels[key]);
 assert.ok(personalBondsMarkup(u,b).includes('合计 '+strength.points+' 点（含宝物 +'+bonus+'）'));
 assert.equal(bondSummary(ours).find(row=>row.id===key).points,total);
 assert.equal(rank(b,side,key),top);
 assert.deepEqual(sideBondDetails(b,side)[key],{holders:names.length,points:total,tier:top-1,treasurePoints:bonus});
 const members=bondContributors(ours,b,side,key);
 assert.equal(members.reduce((n,r)=>n+r.points,0),total);
 assert.ok(army.field.full[key]);
 if(key==='bondTiger')assert.equal(army.field.shield,3000);
 const copy=resume(state);tick(b);tick(copy.battle);assert.deepEqual(copy.battle,b);
 u.withdrawing=true;assert.equal(sideBondDetails(b,side)[key].treasurePoints,0);
 assert.equal(personalBondStrength(u).points,strength.points);u.withdrawing=false;
 removeTreasureEquipment(u,item);
 assert.equal(personalBondStrength(u).points,strength.nativePoints);
 assert.equal(rank(b,side,key),top-1);
 assert.throws(()=>resume(state),/在场羁绊/);
});
const tick=b=>stepBattle(b,{aiSides:[],pauseForReinforcements:false});
const resume=state=>validateSave(JSON.parse(JSON.stringify(state)));
test('两名没有原生先锋的武将分别持书、持剑，各自贡献点数并参与实战',()=>{
 const {state,b,ours}=battle(neutral.slice(21,23),{gear:['wuzi','ganjiang']});
 const u=ours[0];
 assert.equal(rank(b,0,'bondVanguard'),4);
 assert.deepEqual(sideBondDetails(b,0).bondVanguard,{points:4,tier:3,holders:2,treasurePoints:4});
 assert.match(personalBondsMarkup(u,b),/先锋2（宝物2） · 生效/);
 assert.deepEqual(bondContributors(ours,b,0,'bondVanguard').map(row=>row.treasurePoints),[2,2]);
 assert.equal(rank(resume(state).battle,0,'bondVanguard'),4);
 u.withdrawing=true;
 assert.deepEqual(sideBondDetails(b,0).bondVanguard,{points:2,tier:1,holders:1,treasurePoints:2});
 assert.equal(rank(b,0,'bondVanguard'),2);
});
test('默认目录里任意两件同项宝物都不能让两个零原生点武将直接满档',()=>{
 const gear=Object.entries(TREASURE_DESIGNS).filter(([,d])=>d.kind==='bond');
 for(const [i,[id,d]] of gear.entries())for(const [other,e] of gear.slice(i+1)){
  if(d.bondId!==e.bondId)continue;
  const units=[id,other].map((key,j)=>({id:neutral[40+j],side:0,hp:1,status:'active',treasureIds:[key]}));
  const b={deploymentLocked:true,tick:0,sides:[{units}]};
  const n=rank(b,0,d.bondId);
  assert.equal(n,d.bonus+e.bonus);
  assert.ok(n<FIELD_BONDS[d.bondId].actions.length+1,d.name+'和'+e.name);
 }
});
test('贾诩加一名持书武将未满毒士，配程昱才触发开场伤兵',()=>{
 for(const partner of [neutral[31],'程昱']){
  const {b,state,army,theirs}=battle(['贾诩',partner],{gear:[null,'hanFeizi']});
  const full=partner==='程昱';
  assert.equal(rank(b,0,'bondPoison'),full?4:3);
  assert.equal(army.field.receipts.bondPoison?.amount||0,full?1500:0);
  assert.ok(theirs.every(u=>u.hp===(full?2625:3000)));
  resume(state);
 }
});
test('黄忠和吕布搭配只靠宝物的副将时不再直接获得满档弓将和猛将',()=>{
 const bow=battle(['黄忠',neutral[32]],{gear:[null,'legendaryBow']});
 assert.equal(rank(bow.b,0,'bondArcher'),5);
 assert.ok(!bow.army.field.full.bondArcher);
 const sword=battle(['吕布',neutral[33]],{gear:[null,'greatEdge']});
 assert.equal(rank(sword.b,0,'bondMight'),3);assert.equal(rank(sword.b,0,'bondDuel'),2);
});
test('装备新增的奇策计作持有人，宝物点数不冒充核心人物',()=>{
 for(const core of [false,true]){
  const {state,b}=battle([core?'庞统':neutral[23],neutral[24]],{gear:['sixTeachings','artOfWar']});
  const row=sideBondDetails(b,0).bondScheme;
  assert.equal(row.holders,2);assert.equal(row.treasurePoints,2);
  assert.equal(row.points,core?4:2);assert.equal(rank(b,0,'bondScheme'),core?4:2);
  assert.equal(rank(resume(state).battle,0,'bondScheme'),core?4:2);
 }
});
test('670 people have fixed levels and each solo field bond activates from two points',()=>{
 assert.equal(BOND_IDS.length,46);assert.equal(bondOverview().groups.length,7);
 const assigned=Object.keys(BOND_ASSIGNMENTS).filter(id=>Object.keys(BOND_ASSIGNMENTS[id]).length);
 assert.equal(assigned.length,670);
 for(const id of assigned){
  const u=makeOfficer(id,3000);
  for(const level of [1,10,2]){
   u.level=level;advanceBonds(u,111);assert.ok(validBondGrowth(u));assert.deepEqual(u.bondGrowth.levels,BOND_ASSIGNMENTS[id]);
  }
 }
 for(const [name,points] of [['关平',1],['张飞',2],['赵云',3]]){
  const {b,ours}=battle([name]);
  const tier=points-1;
  assert.equal(fieldMultiplier(b,b.sides[1].units[0],ours[0]),[1,.9,.8][tier]);
  assert.deepEqual(sideBonds(b,0).bondSpear,{points,tier});
  assert.equal(bondSummary(ours).find(d=>d.id==='bondSpear').tier,tier);
  assert.equal(rank(b,0,'bondSpear'),tier?points:0);
  assert.equal(personalBondsMarkup(ours[0],b).includes('枪将'+points+' · 生效'),tier>0);
  b.sides[0].units.push({...ours[0]});
  assert.equal(rank(b,0,'bondSpear'),tier?points:0);
  assert.equal(sideBondDetails(b,0).bondSpear.holders,1);
 }
});
test('五点羁绊的三点主将独自生效，与两点将合力满档，离场后按剩余点数结算',()=>{
 for(const [key,lead,partner] of [
  ['bondEscape','曹洪','凌统'],['bondVeteran','程普','皇甫嵩'],
  ['bondTerrain','邓艾','王平'],['bondFortress','郝昭','曹仁']
 ]){
  const {b,ours}=battle([lead,partner]);
  assert.equal(rank(b,0,key),5);
  ours[1].withdrawing=true;
  assert.equal(rank(b,0,key),3);
  ours[1].withdrawing=false;ours[0].withdrawing=true;
  assert.equal(rank(b,0,key),2);
  ours[1].withdrawing=true;
  assert.equal(rank(b,0,key),0);
 }
});
for(const [key,names] of Object.entries({
 bondWarlord:['曹操','刘备'],bondFortress:['郝昭'],bondDuel:['张飞'],bondVanguard:['孙策']
}))for(const name of names)for(const [item,d] of Object.entries(TREASURE_DESIGNS)){
 if(d.kind!=='bond'||d.bondId!==key||BOND_ASSIGNMENTS[byName[name]][key]+d.bonus<=FIELD_BONDS[key].actions.length)continue;
 test(name+'单将装备'+d.name+'可满档，读档保留单人记录',()=>{
  const side=key==='bondFortress'?1:0;
  const {b,state,army,ours}=battle([name],{side,type:side?'ram':'spear',gear:[item]});
  assert.equal(rank(b,side,key),FIELD_BONDS[key].actions.length+1);
  assert.deepEqual(army.field.full[key].members,[ours[0].id]);
  const copy=resume(state);tick(b);tick(copy.battle);assert.deepEqual(copy.battle,b);
  removeTreasureEquipment(ours[0],item);
  assert.equal(rank(b,side,key),BOND_ASSIGNMENTS[byName[name]][key]);
  assert.throws(()=>resume(state),/在场羁绊/);
 });
}
for(const [id,d] of Object.entries(FIELD_BONDS)){
 test(d.name+' uses the actual field lineup and resumes identically',()=>{
  const ids=[];let score=0;
  for(const key of d.groups.slice().reverse().flat()){
   ids.push(key);score+=BOND_ASSIGNMENTS[key][id];
   if(score>d.actions.length)break;
  }
  if(id==='bondRelief')ids.push(...neutral.slice(10,15));
  const side=id==='bondFortress'?1:0,type=({bondArcher:'archer',bondRider:'cavalry',bondHalberd:'halberd',bondFleet:'ship',bondSiege:'ram',bondFortress:'ram',bondVeteran:'archer'})[id];
  const {state,b,army}=battle(ids,{type,side});
  assert.equal(rank(b,side,id),d.actions.length+1);
  assert.ok(army.field.full[id]);
  if(id==='bondRelief')assert.ok(army.field.relief);
  for(let i=0;i<12&&!b.result;i++)tick(b);
  const copy=resume(state);
  for(let i=0;i<4;i++){tick(b);tick(copy.battle);}
  assert.deepEqual(copy.battle,b);
  resume(state);
 });
}
for(const side of [0,1])test('神速首名额外后备与前锋夹击才消耗战意，普攻当次补入不追认 '+side,()=>{
 const {army,b,state,theirs:[t]}=isolate(battle(['曹真','张郃','田予',...neutral.slice(10,14)],{side}));
 const u=army.units.find(t=>t.id===army.field.relief);
 const a=army.units[0];
 Object.assign(u,{x:7,y:3,intent:79});
 const early=beforeBasic(b,u,t);
 const hits=[],api={hit(v,target,k){hits.push([v.id,target.id,k]);return 100;}};
 assert.equal(early.pursuit,undefined);
 u.intent=80;afterBasic(b,u,t,early,api);assert.equal(u.intent,80);
 assert.equal(beforeBasic(b,a,t).pursuit,undefined);
 a.disengage=true;assert.equal(beforeBasic(b,u,t).pursuit,undefined);a.disengage=null;
 const snap=beforeBasic(b,u,t);
 assert.equal(snap.pursuit,'bondRelief');
 afterBasic(b,u,t,snap,api);
 assert.equal(u.intent,40);assert.deepEqual(hits,[[u.id,t.id,2]]);
 assert.equal(beforeBasic(b,u,t).pursuit,undefined);
 assert.equal(resume(state).battle.sides[side].units.find(v=>v.id===u.id).intent,40);
 u.intent=100;const late=beforeBasic(b,u,t);
 t.hp=0;afterBasic(b,u,t,late,api);
 assert.equal(u.intent,100);assert.equal(hits.length,1);
});
test('个人特质不能借同阵凑点，主君和同僚不能凭关系补档',()=>{
 for(const key of ['bondCharm','bondHeroine','bondMusic','bondDuel','bondTiger'])assert.equal(FIELD_PARTNERS[key],undefined);
 for(const [names,key,points] of [
  [['关羽','张飞','刘备'],'bondMight',4],
  [['诸葛亮','姜维','魏延','王平'],'bondMinister',2],
  [['乐进','张辽','李典'],'bondSpear',2],
  [['颜良','袁绍'],'bondDuel',2],
  [['典韦','曹操'],'bondTiger',2]
 ])assert.equal(sideBondDetails(battle(names).b,0)[key].points,points);
});
test('同阵只给团队加点，核心和同伴必须真实在场，不能借宝物冒充核心',()=>{
 for(const [key,leads] of Object.entries(FIELD_PARTNERS))for(const [lead,peers] of Object.entries(leads)){
  assert.ok(BOND_ASSIGNMENTS[lead][key]);
  assert.equal(new Set([lead,...peers]).size,peers.length+1);
  for(const p of peers){
   const units=[lead,p].map(id=>({...makeOfficer(id,3000),side:0,status:'active',hp:3000}));
   const b={sides:[{units}],tick:0,deploymentLocked:true};
   const native=units.map(u=>personalBondStrength(u).levels[key]||0);
   const row=sideBondDetails(b,0)[key];
   assert.equal(row.points,native[0]+native[1]+1);
   assert.equal(row.partnerPoints,1);
   assert.equal(rank(b,0,key),row.tier+1);
   assert.equal(bondContributors(units,b,0,key).reduce((n,r)=>n+r.points,0),row.points);
   units.push({...units[1]});
   assert.deepEqual(sideBondDetails(b,0)[key],row);
   assert.equal(rank(b,0,key),row.tier+1);
   units.pop();
   units[0].withdrawing=true;
   assert.equal(sideBondDetails(b,0)[key]?.points||0,native[1]);
   assert.equal(personalBondStrength(units[1]).levels[key]||0,native[1]);
  }
 }
});
for(const side of [0,1])test('五将同阵和离场降档，双方共用同一套存档校验 '+side,()=>{
 const {state,b,ours,army}=battle(['吕布','张辽','高顺','陈宫','貂蝉'],{side});
 const [lu,liao,gao,chen,diao]=ours;
 for(const [key,level] of Object.entries({bondMight:5,bondCharm:2,bondAmbush:3,bondSiege:4,bondRider:4})){
  assert.equal(rank(b,side,key),level);
  assert.equal(sideBondDetails(b,side)[key].points,level);
 }
 assert.equal(personalBondStrength(diao).levels.bondCharm,2);
 assert.equal(personalBondStrength(lu).levels.bondCharm,undefined);
 assert.equal(army.field.full.bondCharm,undefined);
 assert.equal(charm(b,side),undefined);
 const forged=structuredClone(state);
 forged.battle.sides[side].field.full.bondCharm={tick:0,members:[lu.id,chen.id,diao.id]};
 assert.throws(()=>resume(forged),/在场羁绊/);
 for(const change of [{status:'reserve'},{hp:0},{withdrawing:true},{statuses:{stasis:{until:1}}},{field:{turnedUntil:1}},{isDecoy:true}]){
  const copy=structuredClone(b);
  Object.assign(copy.sides[side].units.find(t=>t.id===chen.id),change);
  assert.equal(rank(copy,side,'bondCharm'),2);
  assert.equal(rank(copy,side,'bondAmbush'),2);
  assert.equal(rank(copy,side,'bondSiege'),4);
  assert.equal(rank(copy,side,'bondMight'),5);
 }
 gao.withdrawing=true;
 assert.equal(rank(b,side,'bondMight'),4);
 assert.equal(rank(b,side,'bondSiege'),0);
 gao.withdrawing=false;
 assert.equal(rank(resume(state).battle,side,'bondMight'),5);
});
test('枪戟贴敌才掩护两格内的队友，撤走同伴缩小保护圈，不减灼烧',()=>{
 const x=isolate(battle(['高顺','刘晔','张辽','貂蝉'])),{b,ours:[gao,chen,liao,diao],theirs:[enemy]}=x;
 Object.assign(diao,{x:3,y:3});
 assert.equal(siegeCover(b,diao).source,gao);
 assert.equal(siegeCover(b,diao).factor,.5);
 const dot=fieldMultiplier(b,enemy,diao,{dot:true});
 chen.withdrawing=true;
 assert.equal(siegeCover(b,diao),null);
 diao.x=4;
 assert.equal(siegeCover(b,diao).factor,.75);
 assert.equal(fieldMultiplier(b,enemy,diao,{dot:true}),dot);
 enemy.x=8;
 assert.equal(siegeCover(b,gao),null);
 assert.equal(siegeCover(b,liao),null);
});
for(const side of [0,1])test('斗将单挑接敌时定时，突进或先控可延长，事后补控不延长 '+side,()=>{
 for(const mode of ['normal','advance','seal']){
  const {b,ours:[u],theirs:[t]}=isolate(battle(['张飞','吕布'],{type:'spear',side}));
  if(mode==='advance')tactics.setStatus(b,u,'rapidAdvance',2);
  if(mode==='seal')tactics.setStatus(b,t,'seal',4);
  contactEvents(b,u,{});
  tactics.setStatus(b,t,'seal',5);contactEvents(b,u,{});
  assert.deepEqual(u.field.duel,{id:t.id,until:b.tick+(mode==='normal'?3:6)});
  assert.equal(t.field.duel.until,u.field.duel.until);
 }
});
for(const side of [0,1])test('满猛将须打伤主目标才可斩溃，扫伤邻军不能穿盾斩溃 '+side,()=>{
 const {b,ours:[lu],theirs:[main,other]}=isolate(battle(['吕布','张辽','高顺'],{side,type:'halberd',enemyType:'halberd'}));
 Object.assign(other,{x:5,y:4});
 main.hp=500;main.battleDamage=2500;
 tactics.setStatus(b,main,'shield',4,{source:'guard',amount:2500});
 lu.cooldown=0;tick(b);
 assert.ok(other.hp<3000&&tactics.shieldAmount(b,main)<2500);
 assert.equal(main.hp,500);
 delete main.statuses.shield;
 lu.cooldown=0;tick(b);
 assert.equal(main.status,'defeated');
});
for(const side of [0,1])test('东风火场各自计时，每格取最强火力，续火不延长重兵伤害 '+side,()=>{
 const {b,state,army,ours:[zhou,lu],theirs:[t]}=isolate(battle(['周瑜','陆逊'],{side,type:'archer'}));
 const heat=[],api={fire:(source,target,n)=>{if(target===t)heat.push([source.id,n]);}};
 const light=(u,n)=>kindle(b,u,t,false,n,api);
 light(lu,30);light(zhou,100);light(lu,40);
 const pulse=()=>{b.tick++;fieldPulse(b,api);fieldPulse(b,api);};
 for(const n of [80,70,60,50]){pulse();light(lu,n);}
 assert.deepEqual(heat,Array.from({length:4},()=>[zhou.id,100]));
 assert.equal(army.field.fire.length,7);
 const copy=resume(state),bad=structuredClone(state);
 bad.battle.sides[side].field.fire[0].embers[0].amount=101;
 assert.throws(()=>resume(bad));
 for(let i=0;i<5;i++){pulse();const battle=copy.battle;battle.tick++;fieldPulse(battle,{fire(){}});}
 assert.deepEqual(heat.slice(4),[80,70,60,50].map(n=>[lu.id,n]));
 assert.deepEqual(copy.battle.sides[side].field.fire,[]);
 assert.deepEqual(army.field.fire,[]);
});
test('满明镜反施时不会把封技记作施法者的成功控制',()=>{
 const {b,state,ours:[chen],theirs:[target]}=isolate(battle(['陈宫'],{type:'crossbow',opponents:['辛宪英','张春华','李典']}));
 chen.x=3;cast(chen,'silencePlan');
 for(let i=0;i<3;i++)tick(b);
 const event=b.effects.find(e=>e.from===chen.id&&e.resolution?.effect==='seal');
 assert.ok(event);assert.equal(event.resolution.success,false);
 assert.equal(chen.contribution.control,0);
 assert.equal(target.statuses.seal,undefined);
 assert.ok(chen.statuses.seal?.reflected);
 resume(state);
});
test('猛将近战受击反扫相邻敌军，每回合一次，救治不超过可救伤兵',()=>{
 const {state,b,army,ours:[lu],theirs:[one,two]}=isolate(battle(['吕布','张辽','高顺'],{type:'cavalry',enemyType:'halberd'}));
 Object.assign(two,{x:5,y:4});
 one.cooldown=two.cooldown=0;
 lu.hp-=300;lu.battleDamage=300;
 tick(b);
 assert.equal(army.field.receipts.bondMight.count,1);
 assert.ok([one,two].every(u=>u.hp<u.initial));
 assert.ok(lu.healed>0&&lu.healed<=Math.floor(lu.battleDamage/2));
 assert.equal(lu.field.mightAt,b.tick);
 const copy=resume(state);tick(b);tick(copy.battle);assert.deepEqual(copy.battle,b);
});
test('猛将反扫减半，只强化受影响的一队，突进不重复叠加，以实伤四分之一救治',()=>{
 const {b,ours:[lu],theirs:[one,two]}=isolate(battle(['吕布','张辽','高顺'],{type:'cavalry',enemyType:'halberd'}));
 Object.assign(two,{x:5,y:4});
 tactics.setStatus(b,one,'seal',5);
 const hit=new Map(),api={hit(_u,t,k){hit.set(t,k);return 100*k;},heal(_u,n){this.healed=n;}};
 fieldCounter(b,one,lu,api,100);
 assert.equal(hit.get(one),.75);assert.equal(hit.get(two),.3);assert.equal(api.healed,26);
 b.tick++;
 tactics.setStatus(b,lu,'rapidAdvance',3);
 fieldCounter(b,one,lu,api,100);
 assert.equal(hit.get(one),.75);assert.equal(hit.get(two),.75);assert.equal(api.healed,37);
});
for(const side of [0,1])test('第二猛将须夹击、突进或抓住本次对手的破绽，不能借旁人的破绽反扫 '+side,()=>{
 const {b,ours:[lu,liao,gao],theirs:[one,two]}=isolate(battle(['吕布','张辽','高顺'],{type:'halberd',enemyType:'halberd',side}));
 Object.assign(lu,{x:1,y:1});Object.assign(liao,{x:5,y:3});Object.assign(two,{x:5,y:4});
 const hits=[],api={hit(u,t,k){hits.push(k);return 10;},heal(){}};
 assert.equal(beforeBasic(b,lu,one).double,true);
 assert.equal(beforeBasic(b,liao,one).double,false);
 Object.assign(lu,{x:7,y:3});
 assert.equal(beforeBasic(b,liao,one).double,true);
 lu.disengage=true;
 assert.equal(beforeBasic(b,liao,one).double,false);
 delete lu.disengage;
 tactics.setStatus(b,lu,'stun',4);
 assert.equal(beforeBasic(b,liao,one).double,false);
 tactics.setStatus(b,two,'armorBreak',4);
 assert.equal(beforeBasic(b,liao,two).double,true);
 assert.equal(beforeBasic(b,gao,two).double,false);
 fieldCounter(b,one,liao,api,100);assert.deepEqual(hits,[]);
 fieldCounter(b,two,liao,api,100);assert.deepEqual(hits.sort(),[.3,.75]);
 tactics.setStatus(b,liao,'rapidAdvance',3);
 assert.equal(beforeBasic(b,liao,one).double,true);
});
test('枪兵强拦压住骑将连击，受控后立即恢复。反扫须被围且贴身受伤',()=>{
 const {b,ours:[lu],theirs:[spear,other,far]}=isolate(battle(['吕布','张辽','高顺'],{type:'cavalry'}));
 Object.assign(other,{x:5,y:4});
 const hits=[],api={hit(u,t){hits.push(t.id);return 100;},heal(){}};
 const strike=(source=spear,n=100)=>fieldCounter(b,source,lu,api,n);
 assert.equal(beforeBasic(b,lu,spear).double,false);
 strike();
 assert.equal(hits.length,0);
 for(const t of [spear,other])tactics.setStatus(b,t,'stun',4);
 assert.ok(beforeBasic(b,lu,spear).sweep);
 strike(far);strike(spear,0);
 lu.field.disarmUntil=b.tick+2;strike();delete lu.field.disarmUntil;
 Object.assign(other,{x:12,y:2});strike();
 assert.equal(hits.length,0);
 assert.equal(lu.field.mightAt,undefined);
 Object.assign(other,{x:5,y:4});strike();strike();
 assert.equal(hits.length,2);
 assert.equal(lu.field.mightAt,b.tick);
});
test('齐刺由另一支能强拦的枪兵配合，自己单独拦骑不加成',()=>{
 const {b,ours:[front,back]}=isolate(battle(['关平','赵云','张飞','姜维'],{enemyType:'cavalry'}));
 Object.assign(back,{x:4,y:3});
 const hits=[],api={hit(u,t,k){hits.push(k);return 100;}};
 fieldAction(b,front,api);
 fieldAction(b,back,api);
 tactics.setStatus(b,front,'stun',4);assert.ok(front.statuses.stun);
 delete back.field.branchAt;
 fieldAction(b,back,api);
 assert.deepEqual(hits,[1,1.5,1]);
});
test('攻坚护卫遭第二队贴身、脱离接战或被控时，掩护出现空当',()=>{
 const {b,ours:[gao,chen],theirs:[,other]}=isolate(battle(['高顺','陈宫','张辽']));
 Object.assign(chen,{x:4,y:3});
 assert.equal(siegeCover(b,chen).source,gao);
 Object.assign(other,{x:5,y:4});assert.equal(siegeCover(b,chen),null);
 Object.assign(other,{x:12,y:2});assert.equal(siegeCover(b,chen).source,gao);
 gao.disengage={};assert.equal(siegeCover(b,chen),null);gao.disengage=null;
 tactics.setStatus(b,gao,'stun',4);assert.equal(siegeCover(b,chen),null);
});
test('倒戈普攻不借奇兵首击，会破隐、消耗首次普攻并服从缴械',()=>{
 const {b,theirs:[u,t]}=isolate(battle(['貂蝉','吕布','陈宫','张辽','李典']));
 Object.assign(u,{x:11,y:2,cooldown:0});
 charm(b,0,[u]);assert.ok(u.field.turnedUntil);
 assert.equal(rank(b,0,'bondAmbush'),4);
 const actual=fieldMultiplier(b,u,t);u.field.basic=true;
 assert.equal(fieldMultiplier(b,u,t),actual);delete u.field.basic;
 u.field.ambush=true;u.field.disarmUntil=b.tick+4;
 tick(b);assert.equal(t.hp,3000);assert.ok(!u.field.basic&&u.field.ambush);
 assert.equal(u.field.disarmSafe,true);u.cooldown=0;tick(b);
 assert.ok(t.hp<3000);assert.equal(u.field.basic,true);assert.ok(!u.field.ambush);
 assert.equal(u.field.melee,true);
});
test('倒戈者打原军护盾不借原军巧匠',()=>{
 function loss(withEngineer){
  const {b,theirs:[u,t,engineer]}=isolate(battle(['貂蝉','吕布','陈宫'],{opponents:[...neutral.slice(0,2),'黄月英','刘晔']}));
  if(!withEngineer)engineer.withdrawing=true;
  assert.equal(rank(b,1,'bondEngineer')>=2,withEngineer);
  Object.assign(u,{x:11,y:2,cooldown:0});
  charm(b,0,[u]);
  tactics.setStatus(b,t,'shield',5,{amount:2000,source:'guard'});
  tick(b);
  const spent=2000-tactics.shieldAmount(b,t);
  assert.ok(spent>0&&spent<2000);
  return spent;
 }
 assert.equal(loss(false),loss(true));
});
test('后补毒士首度满档，未伤、已有可救伤兵、伤兵救尽分别结算',()=>{
 const {b,ours:[out,,,,,,late],theirs:[fresh,hurt,healed]}=battle(['曹洪','凌统','关羽','贾诩','李儒','孙乾','程昱']);
 assert.equal(late.status,'reserve');
 assert.equal(rank(b,0,'bondPoison'),3);
 for(const t of [hurt,healed])Object.assign(t,{hp:2400,battleDamage:600});
 healed.healed=battleWounded(healed);healed.hp+=healed.healed;
 out.retreatAt=out.hp;
 tick(b);
 assert.equal(late.status,'active');
 assert.equal(rank(b,0,'bondPoison'),4);
 const losses=[fresh,hurt,healed].map(u=>u.field.poisonLoss);
 assert.deepEqual(losses,[375,600,Math.floor((2400+healed.healed)/8)]);
 syncField(b,{half(){assert.fail('二次中毒');}});
});
test('四点倾国倒戈到期后，读档再施军略只策反一个新目标',()=>{
 const x=isolate(battle(['曹操','貂蝉','小乔','甄氏','大乔'])),{b,army,theirs}=x;
 firstOffense(b,theirs[0]);
 const first=army.field.receipts.bondCharm.targets[0];
 while(!b.result&&(b.tick<24||b.commandProgress<COMMAND_RESOURCE.capacity))tick(b);
 assert.equal(theirs.some(t=>t.field.turnedUntil>b.tick),false);
 const copy=resume(x.state).battle;
 for(const board of [b,copy]){
  const source=board.sides[0].units[0];
  assert.equal(issueCommand(board,'fortify',source),null);
  const record=board.sides[0].field.receipts.bondCharm;
  assert.equal(record.count,2);
  assert.equal(record.targets.length,1);
  assert.notEqual(record.targets[0],first);
 }
 assert.deepEqual(copy,b);
 resume(x.state);
});
test('music, charm and might activate together with a single team of six',()=>{
 const {state,b,army,theirs}=battle(['貂蝉','大乔','小乔','蔡琰','吕布','关羽']);
 assert.equal(rank(b,0,'bondCharm'),4);
 for(let i=0;i<55&&!b.result;i++)tick(b);
 for(const key of ['bondMight','bondMusic','bondCharm'])assert.ok(army.field.receipts[key],key);
 assert.equal(army.field.receipts.bondCharm.count,1);
 assert.equal(theirs.filter(t=>t.field.turnedUntil).length,1);
 assert.ok(theirs.every(t=>t.side===1));
 resume(state);
});

function isolate(x){
 for(const army of x.b.sides)for(const u of army.units){
  u.cooldown=999;u.skillReady=Object.fromEntries(unitTactics(u).map(s=>[s.id,999]));
  u.intent=0;
 }
 const pos=(list,x)=>list.forEach((u,i)=>{if(u.status==='active')Object.assign(u,{x,y:i+1});});
 pos(x.ours,1);pos(x.theirs,12);
 Object.assign(x.ours[0],{x:5,y:3});Object.assign(x.theirs[0],{x:6,y:3});
 return x;
}
for(const side of [0,1]){
 test('弓将连射需要接应，失去接应会换回射程内目标 '+side,()=>{
  const x=isolate(battle(['黄忠','孙尚香','曹性'],{type:'archer',side}));
  const {b,ours:[u,ally],theirs:[far,near]}=x,hits=[];
  const api={hit:(_,t)=>{hits.push(t.id);return 1;}};
  Object.assign(far,{x:11,hp:500});Object.assign(ally,{x:10,y:3});
  ally.disengage=true;
  fieldAction(b,u,api);assert.deepEqual(hits,[]);
  delete ally.disengage;ally.statuses.stun={until:b.tick+1};
  Object.assign(near,{x:8,y:3});
  fieldAction(b,u,api);assert.deepEqual(hits,[near.id,near.id]);
  hits.length=0;b.tick+=6;
  fieldAction(b,u,api);assert.deepEqual(hits,[far.id,far.id]);
  hits.length=0;b.tick+=6;near.x=6;
  fieldAction(b,u,api);assert.deepEqual(hits,[]);
 });
 test('满枪将需要三格内四队枪兵，组阵增伤减伤，换骑、控制和脱战会拆阵 '+side,()=>{
  const {b,ours:[u,a,c,d,e],theirs:[t]}=isolate(battle(['关羽','关平','姜维','关兴','关索'],{type:'spear',side}));
  assert.equal(rank(b,side,'bondSpear'),6);
  const hit=options=>fieldMultiplier(b,u,t,options),taken=options=>fieldMultiplier(b,t,u,options);
  const normal=hit(),skill=hit({skill:true}),basicTaken=taken(),skillTaken=taken({skill:true});
  const burn=hit({dot:true}),burnTaken=taken({dot:true});
  Object.assign(a,{x:4,y:3});Object.assign(c,{x:3,y:3});Object.assign(d,{x:1,y:3});
  assert.equal(hit(),normal);assert.equal(taken(),basicTaken);
  d.x=2;
  assert.equal(hit(),normal*1.5);assert.equal(hit({skill:true}),skill*1.5);
  assert.ok(Math.abs(taken()/basicTaken-.8)<1e-8);
  assert.equal(taken({skill:true}),skillTaken*.8);
  assert.equal(taken({skill:true,cover:{factor:.5}}),skillTaken*.5);
  assert.equal(hit({dot:true}),burn);assert.equal(taken({dot:true}),burnTaken);
  d.formType='cavalry';assert.equal(rank(b,side,'bondSpear'),6);
  assert.equal(hit(),normal);assert.equal(taken(),basicTaken);
  d.formType='spear';a.disengage=true;assert.equal(hit(),normal);
  a.disengage=null;c.statuses.stun={until:b.tick+1};assert.equal(taken(),basicTaken);
  b.tick++;assert.equal(hit(),normal*1.5);
  u.statuses.confuse={until:b.tick+1};assert.equal(hit(),normal);assert.equal(taken(),basicTaken);
  b.tick++;Object.assign(e,{x:5,y:4});
  assert.equal(hit(),normal*1.5);
  d.field.turnedUntil=b.tick+1;
  assert.equal(rank(b,side,'bondSpear'),5);
  assert.equal(hit(),normal);assert.equal(taken(),basicTaken);
  b.tick++;assert.equal(hit(),normal*1.5);
 });
 test('满羁绊戟兵并肩互保，拆阵或控制失效，多队与掩护不叠加 '+side,()=>{
  const {b,ours:[u,a,c],theirs:[t]}=isolate(battle(['太史慈','魏延','郭淮'],{type:'halberd',side}));
  const attack=options=>fieldMultiplier(b,t,u,options),normal=attack(),burn=attack({dot:true});
  const hit=options=>fieldMultiplier(b,u,t,options),basic=hit(),skill=hit({skill:true}),dot=hit({dot:true});
  assert.equal(rank(b,side,'bondHalberd'),6);
  Object.assign(a,{x:4,y:3});Object.assign(c,{x:5,y:4});
  assert.ok(Math.abs(attack()/normal-.48)<1e-8);
  assert.ok(Math.abs(hit()/basic-1.5)<1e-8);assert.equal(hit({skill:true}),skill*1.5);
  assert.equal(hit({dot:true}),dot);
  assert.equal(attack({dot:true}),burn);
  assert.equal(attack({cover:{factor:.5}}),normal*.48);
  a.disengage=true;assert.ok(Math.abs(attack()/normal-.48)<1e-8);
  c.statuses.stun={until:b.tick+1};assert.equal(attack(),normal);assert.equal(hit(),basic);
  b.tick++;u.statuses.confuse={until:b.tick+1};assert.equal(attack(),normal);
  b.tick++;c.x=1;assert.equal(attack(),normal);
 });
}
function cast(u,id){
 assert.ok(unitTactics(u).some(s=>s.id===id),u.name+' '+id);
 u.intent=100;u.skillReady[id]=0;
}
test('倒戈期间的奋进在归队后可以读档，倒戈前的跨阵营施法无效',()=>{
 const x=isolate(battle(['大乔','貂蝉','小乔','甄氏'],{opponents:['姜维','张飞']})),{b,ours:[target],theirs:[source]}=x;
 b.tick=5;
 const [turned]=charm(b,0,[source]);
 assert.equal(turned,source);
 cast(source,'advanceOrder');source.cooldown=0;
 tick(b);
 const status=target.statuses.rapidAdvance;
 assert.equal(status.sourceId,source.id);
 while(b.tick<source.field.turnedUntil)tick(b);
 const bad=resume(x.state),fake=bad.battle.sides[0].units[0].statuses.rapidAdvance;
 fake.castTick=source.field.turnedAt-1;fake.until=fake.castTick+25;
 assert.throws(()=>resume(bad),/突进/);
});
test('掩杀追击已有异常、穿杨长弓远射能提高伤害，同兵力不会保送斩杀',()=>{
 for(const bow of [false,true]){
  const damage=[];
  for(const prepared of [false,true]){
   const x=isolate(bow?battle(['黄忠','严颜','张任'],{type:'longbow'}):battle(['关羽','刘备','张飞'],{type:'cavalry'}));
   const {b,ours:[u],theirs:[t]}=x;
   if(bow){u.x=prepared?3:4;t.x=7;}
   else if(prepared)tactics.setStatus(b,t,'armorBreak',4,{sourceId:u.id,sourceName:u.name,sourceSkillName:'裂甲',potency:1});
   cast(u,bow?'snipe':'pursuitCut');
   assert.equal(u.hp,t.hp);assert.equal(t.hp,3000);
   tick(b);
   assert.equal(u.tacticCasts[bow?'snipe':'pursuitCut'],1);
   assert.ok(t.hp>0&&t.hp<t.initial);
   damage.push(t.initial-t.hp);
  }
  assert.ok(damage[1]>damage[0],String(damage));
 }
});
test('战法特性在命中时看本方满档，换兵、离场、再奏和反施不能额外触发',()=>{
 for(const [names,type,id,key] of [
  [['吕布','高顺','张辽'],'cavalry','breakout','bondMight'],
  [['张辽','李典','乐进'],'cavalry','rush','bondAmbush'],
  [['关羽','黄忠','张飞'],'cavalry','pursuitCut','bondMight'],
  [['高顺','张辽','刘晔'],'spear','spearThrust','bondSiege'],
  [['陈宫','张辽','李典'],'archer','silencePlan','bondAmbush'],
  [['诸葛亮','荀彧'],'archer','silencePlan','bondMinister'],
  [['周瑜','陆逊'],'archer','wildfire','bondWind'],
  [['貂蝉','小乔','大乔'],'archer','silencePlan','bondCharm']
 ]){
  const {b,ours}=battle(names,{type}),u=ours[0];
  const skill=unitTactics(u).find(s=>s.id===id);
  assert.ok(key==='bondCharm'?skill&&!skill.upgrade:skill?.upgrade,names[0]+' '+id);
  assert.equal(tacticBond(b,u,skill),key);
  assert.ok(JSON.stringify(key==='bondCharm'?abilityReference('trait','division'):abilityReference('tactic',id)).includes(FIELD_BONDS[key].name));
  for(const flags of [...(key==='bondCharm'?[]:[{upgrade:null}]),{reprise:true},{reflected:true}])assert.equal(tacticBond(b,u,{...skill,...flags}),undefined);
  ours.at(-1).withdrawing=true;
  assert.equal(tacticBond(b,u,skill),undefined);
 }
});
test('高顺贯甲实际命中后给近处两队加盾，距离过远或攻坚未满时没有额外保护',()=>{
 for(const keep of [true,false]){
  const x=isolate(battle(['高顺',keep?'张辽':'曹性','陈宫','貂蝉','刘晔'])),[gao,other,chen,diao]=x.ours;
  Object.assign(chen,{x:4,y:3});Object.assign(diao,{x:4,y:4});
  cast(gao,'spearThrust');tick(x.b);
  assert.ok(x.theirs[0].hp<3000);
  for(const t of [chen,diao])assert.equal(tactics.shieldAmount(x.b,t),keep?360:0);
  assert.equal(tactics.shieldAmount(x.b,other),0);
  resume(x.state);
 }
});
test('貂蝉持有离间，单独领弓弩也能策反，不能让普通封谋、神算或纵火继承',()=>{
 const x=isolate(battle(['貂蝉','陈宫','周瑜'],{type:'archer'})),[diao,chen,zhou]=x.ours;
 const skill=(u,id)=>unitTactics(u).find(t=>t.id===id);
 assert.equal(skill(chen,'silencePlan').name,'锁谋');
 assert.equal(skill(diao,'silencePlan').name,'封谋');
 assert.equal(skill(diao,'silencePlan').upgrade,undefined);
 assert.equal(skill(zhou,'wildfire').name,'赤壁烈焰');
 assert.equal(skill(zhou,'silencePlan').name,'封谋');
 for(const type of ['archer','longbow','crossbow','ship','mengchong'])
  assert.ok(unitTactics({...diao,formType:type}).every(t=>t.id!=='wildfire'));
 assert.equal(rank(x.b,0,'bondCharm'),2);
 cast(diao,'silencePlan');
 for(let i=0;i<8&&!x.theirs[0].field.turnedUntil;i++)tick(x.b);
 assert.equal(x.theirs[0].field.turnedUntil,x.b.tick+24);
 assert.equal(x.theirs.filter(u=>u.field.turnedUntil).length,1);
 assert.equal(x.army.field.charmed,undefined);
 const saved=resume(x.state);
 saved.battle.sides[1].units[0].field.turnedUntil++;
 assert.throws(()=>resume(saved),/在场羁绊/);
});
test('王允与貂蝉同队时，王允也能独立触发离间并读档',()=>{
 const x=isolate(battle(['貂蝉','王允'],{type:'archer'}));
 cast(x.ours[1],'silencePlan');
 for(let i=0;i<8&&!x.theirs.some(t=>t.field.turnedUntil);i++)tick(x.b);
 assert.equal(x.theirs.filter(t=>t.field.turnedUntil).length,1);
 resume(x.state);
});
test('封谋配倾国只延续正在倒戈的部队，空档命中另策一队，落空不触发',()=>{
 const x=isolate(battle(['貂蝉','小乔','甄氏','大乔'],{type:'archer'})),{b,ours:[diao]}=x;
 const drained=[];
 const s=unitTactics(diao).find(t=>t.id==='silencePlan'),api={link:tacticBond(b,diao,s),signal(){},drain(t,n){drained.push([t.id,n]);}};
 const first=charm(b,0),others=x.theirs.filter(t=>!first.includes(t));
 b.tick=3;
 finishTacticBond(b,diao,s,[],api);
 assert.equal(first.length,1);assert.equal(first[0].field.turnedUntil,24);
 assert.equal(charm(b,0),undefined);
 finishTacticBond(b,diao,s,[first[0],others[0]],api);
 assert.deepEqual(drained,[]);
 finishTacticBond(b,diao,s,others,api);
 assert.ok(others.length>=2);
 assert.deepEqual(drained,others.map(t=>[t.id,18]));
 assert.deepEqual(first.map(t=>t.field.turnedUntil),[27]);
 assert.equal(x.army.field.receipts.bondCharm.count,1);
 b.tick=27;
 finishTacticBond(b,diao,s,others,api);
 assert.equal(others.filter(t=>t.field.turnedUntil===51).length,1);
 assert.equal(drained.length,others.length);
 assert.deepEqual(first.map(t=>t.field.turnedUntil),[27]);
 assert.equal(x.army.field.receipts.bondCharm.count,2);
});
test('fixed music reprises the same rally and denial returns only one spend',()=>{
 const x=isolate(battle(['小乔','蔡琰','大乔'],{type:'archer'}));
 const [q,c]=x.ours;Object.assign(c,{x:6,y:2});
 cast(q,'rally');tick(x.b);
 assert.equal(q.tacticCasts.rally,1);
 assert.equal(x.b.effects.filter(e=>e.from===q.id&&e.label===unitTactics(q).find(s=>s.id==='rally').name&&e.intentRestored>0).length,2);
 assert.match(x.army.field.receipts.bondMusic.text,/再奏/);
 resume(x.state);
 const y=isolate(battle(['赵云','刘备'],{opponents:['邓芝','鲁肃']}));
 const attacker=y.ours[0];cast(attacker,'spearThrust');tick(y.b);
 assert.equal(attacker.intent,0);assert.equal(attacker.tacticCasts.spearThrust,undefined);
 assert.equal(y.theirs[0].hp,3000);assert.equal(y.foes.field.receipts.bondDebate.count,1);
 resume(y.state);
});
test('strategist takes priority over debate and mirror returns a debuff',()=>{
 const x=isolate(battle(['赵云','关羽'],{opponents:['曹操','诸葛亮','邓芝','鲁肃']}));
 const u=x.ours[0];cast(u,'spearThrust');tick(x.b);
 assert.equal(u.tacticCasts.spearThrust,1);assert.ok(u.hp<3000);
 assert.equal(x.theirs[0].hp,3000);assert.equal(x.foes.field.intercepts,1);
 assert.equal(x.foes.field.receipts.bondDebate,undefined);resume(x.state);
 const y=isolate(battle(['辛宪英','张春华','李典']));
 const {setStatus}=tactics;
 setStatus(y.b,y.ours[1],'armorBreak',4,{sourceId:y.theirs[0].id,sourceName:y.theirs[0].name,sourceSkillName:'裂甲',potency:1});
 assert.equal(y.ours[1].statuses.armorBreak,undefined);assert.ok(y.theirs[0].statuses.armorBreak);
 resume(y.state);
});
test('spear troops use the field rank regardless of the contributing officers’ own branch',()=>{
 const x=isolate(battle(['许褚','赵云','张飞','关平']));
 const u=x.ours[0];cast(u,'phalanx');tick(x.b);
 assert.ok(x.theirs[0].hp<3000);assert.ok(x.theirs[0].field.disarmUntil>x.b.tick);
 const next=u.field.branchAt;x.theirs[0].cooldown=0;tick(x.b);
 assert.equal(x.theirs[0].field.disarmSafe,true);
 assert.equal(u.field.branchAt,next);assert.equal(u.hp,3000);resume(x.state);
});
test('poison records real wounds only once and cannot heal during the lockout',()=>{
 const x=battle(['贾诩','李儒','程昱']);
 const t=x.theirs[0];
 assert.equal(t.hp,2625);assert.equal(t.battleDamage,375);assert.equal(battleWounded(t),375);
 const copy=resume(x.state);
 tick(copy.battle);assert.equal(copy.battle.sides[1].units[0].hp,2625);
 assert.equal(copy.battle.sides[0].field.receipts.bondPoison.count,1);
 t.field.poisonLoss+=1;assert.throws(()=>resume(x.state),/羁绊/);
});
test('shield and extra crossbows have independent schedules, pierce consumes no shield',()=>{
 const x=isolate(battle(['黄月英','刘晔','马钧'],{opponents:['许褚','赵云','郭淮']}));
 const t=x.theirs[0];tick(x.b);
 assert.ok(t.hp<3000);assert.equal(x.foes.field.shield,3000);
 assert.equal(x.ours[0].field.boltAt,4);assert.equal(x.ours[0].intent,0);resume(x.state);
});
test('原本没有死士的武将装备莫邪后也能在战斗中免死，读档不刷新',()=>{
 const x=isolate(battle([neutral[25],'曹昂','祖茂'],{gear:['moye']})),t=x.ours[0],u=x.theirs[0];
 assert.equal(personalBondStrength(t).base.bondDefiant,undefined);
 assert.equal(rank(x.b,0,'bondDefiant'),4);
 t.hp=3;t.battleDamage=2997;u.cooldown=0;tick(x.b);
 assert.equal(t.hp,1);assert.equal(x.army.field.receipts.bondDefiant.count,1);
 const restored=resume(x.state).battle;
 assert.equal(restored.sides[0].units[0].field.standUntil,t.field.standUntil);
 tick(x.b);tick(restored);assert.deepEqual(restored,x.b);
});
test('one lifeline at a time, a second lethal hit cannot reset either protection',()=>{
 for(const [names,key] of [[['傅佥','曹昂'],'bondDefiant'],[['吴国太','卞氏','刘备'],'bondMercy']]){
  const x=isolate(battle(names)),t=x.ours[0],u=x.theirs[0];
  t.hp=3;t.battleDamage=2997;u.cooldown=0;tick(x.b);
  assert.ok(t.hp>0);assert.equal(x.army.field.receipts[key].count,1);
  if(key==='bondDefiant')assert.equal(t.hp,1);else assert.ok(t.healed>100);
  u.cooldown=0;tick(x.b);assert.equal(x.army.field.receipts[key].count,1);resume(x.state);
 }
});
test('a delayed reserve replaces an escaping troop on the actual cell',()=>{
 const x=battle(['曹洪','凌统','关羽',...neutral.slice(11,15)]);
 const [u]=x.ours,t=x.ours.at(-1);assert.equal(t.status,'reserve');
 u.retreatAt=u.hp;const {x:col,y}=u;
 tick(x.b);
 assert.equal(u.status,'withdrawn');assert.equal(t.status,'active');
 assert.equal(t.deploymentBehavior.origin.x,col);assert.equal(t.deploymentBehavior.origin.y,y);
 assert.equal(x.army.field.receipts.bondEscape.count,1);resume(x.state);
});
test('白鹄补满血路后可在中场原地接防并续战，伪造落点或缺失撤离记录仍拒绝',()=>{
 for(const side of [0,1]){
  const x=battle(['曹洪','关羽',...neutral.slice(11,16)],{side,gear:[null,'whiteCrane']});
  const u=x.ours.find(v=>v.status==='active'),t=x.ours.find(v=>v.status==='reserve');
  assert.equal(rank(x.b,side,'bondEscape'),5);
  const col=side?7:6;
  Object.assign(u,{x:col,y:3,retreatAt:u.hp});
  tick(x.b);assert.equal(u.status,'withdrawn');assert.equal(t.status,'active');
  assert.deepEqual(t.deploymentBehavior.origin,{x:col,y:3});
  const restored=resume(x.state);
  t.deploymentBehavior.origin.y=4;assert.throws(()=>resume(x.state),/布阵职责/);
  t.deploymentBehavior.origin.y=3;u.field.escape=4;assert.throws(()=>resume(x.state),/布阵职责/);
  u.field.escape=5;tick(x.b);tick(restored.battle);assert.deepEqual(restored.battle,x.b);
 }
});
test('full heroine upgrades do not add unlearned slots or reset on restore',()=>{
 const x=battle(['吕玲绮','马云𫘧','孙尚香'],{type:'archer'});
 assert.ok(x.ours.every(u=>u.intent===100&&u.field.heroine));
 for(const u of x.ours)assert.ok(unitTactics(u).every(s=>s.upgrade));
 x.ours[0].intent=25;
 const copy=resume(x.state);assert.equal(copy.battle.sides[0].units[0].intent,25);
});
test('guarded gate survives, inner gate is spent only after guards leave',()=>{
 const x=isolate(battle(['曹仁','郝昭','朱然'],{defense:true,opponents:['高顺','乐进']}));
 const gate=x.b.siege.gate;
 Object.assign(x.ours[2],{x:5,y:1});
 Object.assign(x.theirs[0],{x:gate.x+1,y:gate.y,cooldown:0});
 Object.assign(x.ours[0],{x:gate.x-1,y:gate.y});
 gate.hp=5;tick(x.b);assert.equal(gate.hp,1);assert.ok(!x.army.field.innerGate);
 Object.assign(x.ours[0],{x:1,y:1});
 x.theirs[0].cooldown=0;tick(x.b);
 assert.ok(x.army.field.innerGate);assert.equal(gate.hp,gate.maxHp);assert.ok(!x.b.result);
});

test('ordinary campaign contact at Ye and its restored save retain fixed points',()=>{
 const {s}=siegeMobilizationFixture({target:'ye'});
 advanceCampaignStep(s);
 const battle=world=>world.campaign.battles.find(r=>r.kind==='siege').battle;
 assert.equal(rank(battle(s),0,'bondRider'),3);
 const copy=validateCampaign(JSON.parse(serializeCampaign(s)));
 assert.deepEqual(sideBonds(battle(s),0),sideBonds(battle(copy),0));
 advanceCampaignStep(s);advanceCampaignStep(copy);
 assert.deepEqual(battle(s),battle(copy));
});
test('one paid order leaves exactly one additional order, including across saves',()=>{
 const x=isolate(battle(['曹操','刘备'])),[u,t]=x.ours;
 u.intent=100;Object.assign(t,{x:4,y:3});
 assert.equal(issueCommand(x.b,'fortify',u),null);assert.equal(x.b.commandProgress,0);
 const saved=resume(x.state).battle,source=saved.sides[0].units[0];
 assert.equal(saved.sides[0].field.second,true);
 assert.ok(issueCommand(saved,'fortify',source));assert.equal(saved.sides[0].field.second,true);
 assert.equal(issueCommand(saved,'shareIntent',source),null);
 assert.ok(saved.sides[0].units[1].intent>0);assert.equal(saved.sides[0].field.second,false);
 assert.equal(saved.commandProgress,0);
});
test('吴子随曹纯把先锋推到五点，戟兵也能在首次近战多击退一格',()=>{
 for(const equipped of [false,true]){
  const x=isolate(battle(['孙策','曹纯'],{type:'halberd',gear:equipped?[null,'wuzi']:[]}));
  const u=x.ours[0],t=x.theirs[0];
  assert.equal(rank(x.b,0,'bondVanguard'),equipped?5:4);
  assert.equal(rank(x.b,0,'bondSpear'),0);
  u.cooldown=t.cooldown=0;
  tick(x.b);
  assert.ok(x.army.field.receipts.bondVanguard);
  assert.equal(t.x,equipped?8:7);
  resume(x.state);
 }
});
test('cavalry can pierce a line but must respect a real spear interceptor',()=>{
 for(const enemyType of ['halberd','spear']){
  const x=isolate(battle(['马超','吕布','文丑'],{type:'cavalry',enemyType}));
  tick(x.b);
  assert.equal(x.ours[0].x,enemyType==='spear'?5:7);
  assert.equal(x.ours[0].field.branchAt,enemyType==='spear'?undefined:7);
  resume(x.state);
 }
});
test('engaging an archer without space behind never gives it a free retreat',()=>{
 const x=isolate(battle(['程普','皇甫嵩','严颜'],{type:'archer'}));
 Object.assign(x.ours[0],{x:0,y:3});Object.assign(x.theirs[0],{x:1,y:3});
 tick(x.b);assert.equal(x.ours[0].x,0);assert.equal(x.ours[0].field.counterAt,undefined);
});
for(const [names,type,key] of [
 [['太史慈','魏延','郭淮'],'halberd','bondHalberd'],[['张飞','吕布'],'spear','bondDuel'],
 [['周瑜','陆逊'],'archer','bondWind'],[['孙策','孙坚'],'spear','bondVanguard'],
 [['荀彧','诸葛亮'],'spear','bondMinister'],[['黄忠','孙尚香','曹性'],'archer','bondArcher']
])test(FIELD_BONDS[key].name+' records real contact or damage from a live action',()=>{
 const x=isolate(battle(names,{type})),u=x.ours[0],t=x.theirs[0];
 if(key==='bondArcher'){t.x=11;Object.assign(x.ours[1],{x:10,y:t.y});}
 if(key==='bondMinister'){u.hp=1502;u.battleDamage=1498;u.tacticCasts[unitTactics(u)[0].id]=1;}
 u.cooldown=t.cooldown=0;
 tick(x.b);
 assert.ok(x.army.field.receipts[key]);
 if(key==='bondVanguard')assert.equal(t.x,8);
 if(key==='bondMinister'){assert.equal(u.intent,100);assert.equal(u.tacticRestored[unitTactics(u)[0].id],1);}
 if(key==='bondDuel')assert.equal(t.field.duel.id,u.id);
 if(key==='bondArcher')assert.equal(x.army.field.receipts[key].targets.length,2);
 if(key==='bondWind')assert.equal(x.army.field.fire.length,7);
 resume(x.state);
});
for(const [names,type,key] of [
 [['周泰','周瑜','黄盖'],'ship','bondFleet'],[['庞统','郭嘉','荀攸'],'archer','bondScheme'],
 [['程普','皇甫嵩','严颜'],'archer','bondVeteran']
])test(FIELD_BONDS[key].name+' fires during a natural encounter',()=>{
 const x=battle(names,{type});
 while(!x.b.result&&x.b.tick<60&&!x.army.field.receipts[key]){
  tick(x.b);if(x.b.effects.some(e=>e.tacticGeometry))resume(x.state);
 }
 assert.ok(x.army.field.receipts[key]?.count);resume(x.state);
});

test('街亭地利、赴急神速与军师奇策按人物分配',()=>{
 for(const [name,key,points] of [['马谡','bondTerrain',0],['王平','bondTerrain',2],['张郃','bondTerrain',2],
  ['夏侯渊','bondRelief',2],['荀攸','bondScheme',1],['郭嘉','bondWind',0],['太史慈','bondArcher',2],['典韦','bondDefiant',1]]){
  const {ours:[u]}=battle([name]);
  assert.equal(BOND_ASSIGNMENTS[u.id][key]??0,points,name);
 }
});

test('协力按实时兵力分档，撤离失效，不能叠乘或提高持续伤害',()=>{
 const {b,ours:[u,a,c,d],theirs:[t]}=isolate(battle(['公孙恭','公孙康','公孙度','卑衍','典满','关彝'],{type:'spear'}));
 // Keep other troops out of the infantry line.
 for(const [i,v] of b.sides[0].units.slice(1).entries())Object.assign(v,{x:1,y:i+1});
 u.hp=2000;
 const hit=()=>fieldMultiplier(b,u,t,{skill:true,area:true});
 assert.equal(hit(),1.08);
 assert.equal(fieldMultiplier(b,u,t),1.08);
 assert.equal(fieldMultiplier(b,u,t,{dot:true}),1);
 d.withdrawing=true;assert.equal(hit(),1.08);
 c.withdrawing=true;assert.equal(hit(),1.05);
 a.withdrawing=true;assert.equal(hit(),1);
 a.withdrawing=false;u.hp=t.hp;assert.equal(hit(),1);
});
test('金旋与巩志的固守只保护以少战多的部队',()=>{
 const {b,ours:[u],theirs:[t]}=isolate(battle(['金旋','巩志']));
 const hit=()=>fieldMultiplier(b,t,u,{skill:true});
 assert.equal(hit(),1);u.hp--;assert.equal(hit(),.95);
});
test('谋主满档只反施一次，论客满档总共只驳回两次',()=>{
 const cast={id:'spearThrust'};
 for(const [opponents,key,limit] of [
  [['诸葛亮','司马懿'],'reflect',1],
  [['鲁肃','邓芝','诸葛瑾'],'refund',2]
 ]){
  const {b,ours}=battle(['赵云','张飞','关羽'],{opponents});
  assert.deepEqual(ours.map(u=>Boolean(castStart(b,u,cast)[key])),[true,limit===2,false]);
 }
});

test('协力满档的范围保护只给受击者与相邻友军，掉档再满不刷新',()=>{
 const key='bondCounsel',x=isolate(battle(FIELD_BONDS[key].groups[0].slice(0,4)));
 const {b,army,ours:[u,v,far,last],theirs:[t]}=x;
 Object.assign(v,{x:5,y:2});
 const hit=(opts={})=>{
  const rewards=[];
  fieldMultiplier(b,t,u,{skill:true,area:true,...opts,rewards});
  return rewards;
 };
 assert.equal(hit({dot:true}).length,0);
 assert.equal(hit({area:false}).length,0);
 last.withdrawing=true;assert.equal(hit().length,0);last.withdrawing=false;
 const rewards=hit();assert.equal(rewards.length,1);
 assert.equal(army.field.receipts[key],undefined);
 const api={shield:(_,target,pct)=>Math.round(target.initial*pct/100)};
 settleCooperation(b,rewards,api);
 const rec=army.field.receipts[key];
 assert.deepEqual(rec.targets,[u.id,v.id]);assert.equal(rec.amount,960);
 far.withdrawing=true;assert.equal(hit().length,0);far.withdrawing=false;
 assert.equal(hit().length,0);
 settleCooperation(b,rewards,api);assert.equal(rec.count,1);
});

test('格挡先于单体战法扣兵生效，存读不重复发盾',()=>{
 const key='bondEnvoy',x=isolate(battle(['赵云'],{opponents:FIELD_BONDS[key].groups[0].slice(0,4)}));
 const {b,ours:[u],theirs:[t],foes}=x;
 cast(u,'spearThrust');tick(b);
 const rec=foes.field.receipts[key];
 assert.equal(rec.amount,900);assert.equal(t.hp,3000);
 assert.ok(t.statuses.shield.amount>0&&t.statuses.shield.amount<900);
 resume(x.state);
 const copy=structuredClone(x.state);copy.battle.sides[1].field.receipts[key].count++;
 assert.throws(()=>validateSave(copy));
});

for(const [key,type,status] of [['bondStalwart','spear','disarm'],['bondDispatch','archer','stun'],['bondRaider','spear','seal']]){
 test(FIELD_BONDS[key].name+'满档实际限制敌军行动，控制状态可续战',()=>{
  const x=isolate(battle(FIELD_BONDS[key].groups[0].slice(0,4),{type})),{b,ours:[u],theirs:[t]}=x;
  if(type==='archer')t.x=8;
  u.cooldown=0;tick(b);
  assert.equal(x.army.field.receipts[key]?.count,1);
  assert.ok((status==='disarm'?t.field.disarmUntil:t.statuses[status]?.until)>b.tick);
  resume(x.state);
 });
}

test('防谋先截火计，奇策不能扩散，音律不能再奏，下一招正常放行',()=>{
 const x=isolate(battle(['周瑜','小乔','蔡琰','庞统','法正','荀攸'],{type:'archer',opponents:['贾范','伦直','顾谭','吾粲']}));
 const {b,ours:[u],theirs:[t],foes}=x;
 assert.equal(rank(b,0,'bondMusic'),4);assert.equal(rank(b,0,'bondScheme'),4);
 assert.equal(castStart(b,u,{id:'rally',category:'intellect'}).cancel,undefined);
 assert.equal(castStart(b,u,{id:'snipe',category:'force'}).cancel,undefined);
 t.x=8;cast(u,'wildfire');tick(b);
 assert.equal(u.tacticCasts.wildfire,1);assert.ok(!u.tacticAim);
 assert.equal(foes.field.receipts.bondIntegrity.count,1);assert.equal(t.hp,3000);
 const copy=resume(x.state).battle;
 const flags=castStart(copy,copy.sides[0].units[0],{id:'silencePlan',category:'intellect'});
 assert.equal(flags.cancel,undefined);assert.ok(flags.repeat&&flags.expand);
});
test('防谋低档抵御灼烧，撤下一名持有人立即降档',()=>{
 const {b,ours:[u,v,w],theirs:[t]}=isolate(battle(['贾范','伦直','顾谭']));
 const fire=()=>fieldMultiplier(b,t,u,{dot:true});
 assert.equal(fire(),.5);w.withdrawing=true;assert.equal(fire(),.75);
 v.withdrawing=true;assert.equal(fire(),1);
});
test('强袭以单体战法破甲，只有满档同时击碎虎卫共用盾和个人护盾',()=>{
 for(const n of [2,3,4]){
  const x=isolate(battle(['赵云',...['尹默','王肃','严畯','陆绩'].slice(0,n)],{opponents:['许褚','典韦','郭淮']}));
  const {b,ours:[u],theirs:[t],foes,army}=x;
  assert.equal(foes.field.shield,3000);
  tactics.setStatus(b,t,'shield',24,{amount:450,source:'fixture',label:'护盾'});
  cast(u,'spearThrust');tick(b);
  assert.equal(army.field.receipts.bondInsight.count,1);
  assert.ok(t.statuses.armorBreak?.until>b.tick);
  if(n===4){
   assert.equal(foes.field.shield,0);assert.ok(!t.statuses.shield);
   assert.equal(army.field.receipts.bondInsight.amount,3450);assert.ok(t.hp<3000);
  }else{assert.ok(foes.field.shield>0);assert.equal(t.hp,3000)}
  resume(x.state);
 }
});
test('齐射只召集射程覆盖目标的友军，受控者不补射，追加攻击不会递归',()=>{
 for(const n of [2,3,4]){
  const x=isolate(battle(['王粲','曹植','陈琳','陈寿'].slice(0,n),{type:'archer'}));
  const {b,army,ours:[u,v,w,z],theirs:[t]}=x;
  t.x=8;Object.assign(v,{x:6,y:2});if(w)Object.assign(w,{x:6,y:4});
  if(z){Object.assign(z,{x:6,y:3});z.statuses.stun={until:b.tick+3}}
  u.cooldown=0;tick(b);
  const rec=army.field.receipts.bondDispatch;
  assert.equal(rec.count,1);assert.ok(rec.amount>0);assert.ok(rec.text.includes(v.name));
  if(w)assert.ok(rec.text.includes(w.name));if(z)assert.ok(!rec.text.includes(z.name));
  assert.equal(!!t.statuses.stun,n===4);
  const copy=resume(x.state).battle;
  tick(copy);tick(b);assert.deepEqual(copy,b);
 }
});
test('追歼先封救治再结算致命一击，三点仍给仁心救回机会',()=>{
 for(const n of [3,4]){
  const x=isolate(battle(['蔡氏','黄皓','李胜','辛敞'].slice(0,n),{opponents:['吴国太','卞氏','刘备']}));
  const {b,army,ours:[u,v],theirs:[t],foes}=x;
  Object.assign(v,{x:6,y:2});t.hp=3;t.battleDamage=2997;u.cooldown=0;
  tick(b);assert.equal(army.field.receipts.bondIntrigue.count,1);
  if(n===4){assert.equal(t.hp,0);assert.equal(foes.field.receipts.bondMercy,undefined)}
  else{assert.ok(t.hp>0);assert.ok(t.healed>100);assert.ok(army.field.receipts.bondIntrigue.amount>0)}
  resume(x.state);
 }
});

test('齐射只在满档对骑兵提高跟射和补射威力',()=>{
 for(const [enemyType,level,expected] of [['cavalry',3,[1]],['spear',4,[1,1]],['cavalry',4,[3,3]]]){
  const {b,ours:[u,v],theirs:[t]}=isolate(battle(['王粲','曹植','陈琳','陈寿'].slice(0,level),{type:'archer',enemyType}));
  t.x=8;Object.assign(v,{x:6,y:2});
  const shots=[];
  const fire=focusSupport(b,u,t,'bondDispatch',level,{control:()=>false,hit:(a,target,power)=>{shots.push(power);return 1;}});
  fire();
  assert.deepEqual(shots,expected);
 }
});
test('齐射满档按领射者记次，跟射不占次数，读档不刷新，骑兵多受眩晕',()=>{
 const x=isolate(battle(['王粲','曹植','陈琳','陈寿'],{type:'archer',enemyType:'cavalry'}));
 const {b,army,ours:[u,v],theirs:[t]}=x;
 t.x=8;Object.assign(v,{x:6,y:2});u.cooldown=0;tick(b);
 assert.equal(army.field.receipts.bondDispatch.count,1);
 assert.ok(u.field.volley&&!v.field.volley);
 assert.equal(t.statuses.stun.until,b.tick+25);
 const copy=resume(x.state).battle;
 for(const active of [b,copy]){
  const [first,second]=active.sides[0].units;
  first.cooldown=0;second.cooldown=0;tick(active);
  assert.ok(second.field.volley);
  assert.equal(active.sides[0].field.receipts.bondDispatch.count,2);
 }
 assert.deepEqual(b,copy);
 resume(x.state);delete v.field.volley;
 assert.throws(()=>resume(x.state),/在场羁绊/);
});
test('强袭只能在虎卫共用盾尚存时由普攻提前发动，个人盾不提前消耗强袭',()=>{
 for(const shared of [false,true]){
  const x=isolate(battle(['尹默','王肃','严畯','陆绩'],{opponents:shared?['许褚','典韦','郭淮']:neutral.slice(0,3)}));
  const {b,army,ours:[u],theirs:[t]}=x;
  tactics.setStatus(b,t,'shield',24,{amount:500,source:'fixture',label:'护盾'});
  u.cooldown=0;tick(b);
  if(shared){assert.equal(army.field.receipts.bondInsight.amount,3500);assert.ok(t.hp<3000)}
  else{assert.equal(army.field.receipts.bondInsight,undefined);assert.ok(t.statuses.shield.amount>0)}
  resume(x.state);
 }
});
