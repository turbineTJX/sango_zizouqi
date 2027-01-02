import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DESIGN_TABLES,validateDesignTables,assertDesignTables} from '../design-catalog.mjs';
const cwd=fileURLToPath(new URL('..',import.meta.url));
test('design validation rejects invalid references, unsupported effects and misspelled fields',()=>{
 assert.deepEqual(validateDesignTables(),[]);
 for(const [edit,needle] of [
  [d=>d.battleMapCategories.purposes.gate.scene='hill','用途定义'],
  [d=>delete d.battleMapCategories.assignments['hill-pass'],'用途分类'],
  [d=>d.battleMapCategories.assignments['river-harbor']='river','用途分类'],
  [d=>d.strategicPlanning.assessment.horizonSteps=10000,'静态效果预算'],
  [d=>d.strategicPlanning.assessment.reserveShare=1.1,'折扣和效果上限'],
  [d=>d.strategicPlanning.assessment.damageEffects.unknown=1,'效果须存在'],
  [d=>d.strategicPlanning.assessment.healingEffects.bandage=2,'效果须存在'],
  [d=>d.treasures.brightArmor.steps=30,'持续时间未接入'],
  [d=>d.treasures.skyHalberd.percent=16,'武器须持续提高'],
  [d=>d.treasures.skyHalberd={...d.treasures.redHare,category:'weapon',name:'测试武器'},'装备效果无效'],
  [d=>d.treasures.skyHalberd={...d.treasures.twinIronHalberds,name:'方天画戟',bondId:'bondBeauty'},'宝物只可为一种在场羁绊增加1至3点'],
  [d=>d.treasureRules.discoveryChance=.2,'获取概率'],
  [d=>d.treasures.hanFeizi.bonus=2,'四点满档羁绊只加1点'],
  [d=>d.treasures.imperialSeal.bonus=3,'赤霄剑枭雄加3点'],
  [d=>d.treasures.brightArmor.cap=4000,'护盾额度'],
  [d=>d.assignments.cao.traits.push('missing-trait'),'assignments.cao.traits'],
  [d=>d.domesticActions.exercise.stat='politics','同方向全部事务必须使用该方向唯一主属性'],
  [d=>d.domesticIncidents.events.marketAbuse.story.amount=-10001,'故事资源效果无效'],
  [d=>d.domesticIncidents.rules.workWeight=0,'在办事务权重无效'],
  [d=>d.cityEvents.mold.minShare=.8,'灾损范围无效'],
  [d=>d.cityEvents.mold.fullRiskAt=0,'仓储风险无效'],
  [d=>d.cityEvents.master.chance=.95,'城中事件总概率'],
  [d=>d.cityEvents.capture.action='store','事件或对应事务无效'],
  [d=>d.domesticIncidents.events.unity.chance=1,'事务效果超出范围'],
  [d=>d.domesticIncidents.events.insight.sourceDirections=['commerce'],'未接入字段 sourceDirections'],
  [d=>d.traits.fieldMedicine.name='善经营','特性名称须为两个汉字'],
  [d=>d.traits['hero-cao'].mechanics[0].effect='not-implemented','未实现的机制事件或处理器'],
  [d=>d.traits['hero-cao'].mechanics[0].chance=2,'机制比例须在0至1之间'],
  [d=>d.traits['hero-cao'].mechanics[0].roles=['deputy'],'未知任职'],
  [d=>d.bonds.bondBeauty.statusChance=[.2,.25,1.1],'倾国参数无效'],
  [d=>d.bonds.bondBeauty.intentDrain=[6,9],'倾国参数无效'],
  [d=>d.bonds.bondBeauty.statuses.push('hunger'),'倾国参数无效'],
  [d=>d.bonds.bondValor.immunityChance=[.2,.35,.9],'勇武免疫参数无效'],
  [d=>d.bonds.bondValor.immunityChance=[-.1,.35,1],'勇武免疫参数无效'],
  [d=>d.tactics.thrust.name='突刺术','战法名称须为两个或四个汉字'],
  [d=>delete d.tactics.cleave.scale,'tactics.cleave.scale'],
  [d=>d.tactics.ward.name='眩晕','战法、军略与状态名称不能重复'],
  [d=>d.tactics['unique-person-603'].name=d.stratagems['zhou-redcliffs'].name,'战法、军略与状态名称不能重复'],
  [d=>d.tactics.screen.name=d.tactics.bandage.name,'战法、军略与状态名称不能重复'],
  [d=>d.stratagems.blockade.name='截断援路','战法、军略与状态名称不能重复'],
  [d=>d.stratagems.fortify.name='进攻','军略名称须为四个汉字'],
  [d=>d.tactics.cutRange.description='使敌军射程降低','须使用正式状态名称'],
  [d=>d.tactics['unique-person-371'].selfStatusSteps=0,'自身状态或时长无效'],
  [d=>d.tactics['unique-person-558'].link.fraction=.9,'命中后连环参数无效'],
  [d=>d.tactics['unique-person-558'].link.steps=0,'命中后连环参数无效'],
  [d=>d.tactics['unique-person-226'].debuffs=['armorBreak','armorBreak'],'多重异常参数无效'],
  [d=>d.tactics['unique-person-371'].allyIntentScope='battlefield','鼓舞军团范围参数无效'],
  [d=>d.tactics['unique-person-371'].allyIntentPriority='futureCombo','鼓舞门槛优先参数无效'],
  [d=>d.tactics['unique-person-636'].regrowthFraction=2,'休整参数无效'],
  [d=>d.tactics.thrust.effect='unimplemented','tactics.thrust.effect'],
  [d=>d.troops.spear.atack=200,'未接入字段 atack'],
  [d=>d.stratagems.fortify.outerStrength=.9,'外圈护盾比例'],
  [d=>d.stratagems.disrupt.outerStrength=.2,'外圈护盾比例'],
  [d=>d.traits.unimplemented={name:'未实现',description:'只写文字',domain:'battle'},'新特技须先接入效果处理器'],
  [d=>d.officers.cao.aptitudes.spear=4,'officers.cao.aptitudes.spear'],
  [d=>d.cities.push({...d.cities[0]}),'重复据点ID'],
  [d=>d.cities.shift(),'道路引用不存在的据点'],
  [d=>d.assignments.dun.stratagems=['cao-wuchao'],'不在军略指定人物名单'],
 ]){const d=structuredClone(DESIGN_TABLES);edit(d);assert.ok(validateDesignTables(d).some(s=>s.includes(needle)),needle);assert.throws(()=>assertDesignTables(d),/设计表校验失败/);}
});
test('editing design records drives real unit creation, learning, army attributes, commands and cities',()=>{
 // Isolated module graph emulates editing data before loading the application,
 // without changing workspace files or contaminating other tests.
 const code=`
 import assert from 'node:assert/strict';
 import {TROOP_DESIGNS} from './data/design/troops.mjs';
 import {OFFICER_DESIGNS} from './data/design/officers.mjs';
 import {TRAIT_DESIGNS} from './data/design/traits.mjs';
 import {TACTIC_DESIGNS} from './data/design/tactics.mjs';
 import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
 import {CITY_DESIGNS,DEMO_CITY_DESIGNS} from './data/design/cities.mjs';
 import {OFFICER_ASSIGNMENTS} from './data/design/assignments.mjs';
 TROOP_DESIGNS.spear.attack=123;
 OFFICER_DESIGNS.cao.leadership=95;OFFICER_DESIGNS.cao.aptitudes.spear=3;
 OFFICER_DESIGNS.cao.formation='middle';
 TRAIT_DESIGNS.fieldMedicine.tier='普通';
 TACTIC_DESIGNS.phalanx.cooldown=77;
 STRATAGEM_DESIGNS.fortify.duration=33;STRATAGEM_DESIGNS.fortify.cooldown=40;
 CITY_DESIGNS[0].name='设计验证据点';DEMO_CITY_DESIGNS[0].name='设计验证入门';
 OFFICER_ASSIGNMENTS['person-705'].traits=OFFICER_ASSIGNMENTS.cao.traits;
   OFFICER_ASSIGNMENTS.cao.traits=['fieldMedicine'];
 const e=await import('./engine.mjs'),{passiveAttributes}=await import('./passives.mjs'),{troopAptitude}=await import('./tactic-learning.mjs'),{nationalWorld}=await import('./national-scenarios.mjs');
 const u=e.makeOfficer('cao');assert.equal(u.leadership,95);assert.equal(u.formation,'middle');assert.equal(troopAptitude(u,'spear'),3);
 assert.equal(e.unitAttributes(u).breakdown.attack.base,123+6);
 assert.ok(Math.abs(e.unitAttributes(u).attack-(123+6+95*1.5)*1.03)<1e-8);
 assert.equal(e.TACTICS_BOOK.phalanx.cooldown,72);assert.equal(e.STRATAGEMS.fortify.duration,33);
 assert.equal(nationalWorld('heroes-251').cities[0].name,'设计验证据点');
 const s=e.newGame(99);assert.equal(s.cities[0].name,'设计验证入门');
 e.orderArmy(s,'a1','guandu');e.advanceTurn(s);assert.equal(e.startBattle(s),null);e.lockDeployment(s.battle);
 const {officerTraits,WORK_TRAITS}=await import('./officer-traits.mjs');assert.deepEqual(officerTraits(u),['fieldMedicine']);assert.equal(WORK_TRAITS.fieldMedicine.tier,'普通');
 const copy=e.validateSave(JSON.parse(JSON.stringify(s)));for(let i=0;i<10;i++){e.stepBattle(s.battle);e.stepBattle(copy.battle);}assert.deepEqual(copy.battle,s.battle);
 console.log('runtime table edits verified');
 `;
 assert.match(execFileSync(process.execPath,['--input-type=module','-e',code],{cwd,encoding:'utf8'}),/runtime table edits verified/);
});
test('generated overview tables stay synchronized with the authoritative records',()=>{
 assert.match(execFileSync(process.execPath,['scripts/design-tables.mjs','verify'],{cwd,encoding:'utf8'}),/同步检查通过/);
});
