import {COMBAT} from './combat-rules.mjs';
import {BATTLE_MAPS} from './data/design/battle-maps.mjs';
import {MAP_CATEGORIES,BUILTIN_MAP_CATEGORIES} from './data/design/battle-map-categories.mjs';
import {BANDIT_RULES} from './data/design/bandits.mjs';
import {validateBattleMaps} from './battle-map-validation.mjs';
import {validateTreasureDesigns} from './treasure-design-validation.mjs';
import {TREASURE_DESIGNS,TREASURE_RULES,EYE_ACTIONS} from './data/design/treasures.mjs';
import {WORK_MODIFIERS} from './work-traits.mjs';
import {STRATEGIC_TRAIT_EFFECTS} from './strategic-traits.mjs';
import {BOND_DESIGNS} from './data/design/bonds.mjs';
import {BOND_ASSIGNMENTS,BOND_IDS} from './data/design/bond-assignments.mjs';
import {TRAIT_EVENTS,TRAIT_EFFECTS} from './trait-mechanics.mjs';
import {ROAD_NETWORK_DESIGN} from './data/design/road-network.mjs';
import {STATUS_LIBRARY as STATUS_DEFINITIONS,STATUS_DEFINITIONS as ACTIVE_STATUSES,ARMY_STATUS_DEFINITIONS,REMEDIES} from './data/design/battle-statuses.mjs';
import {ECONOMY_RULES} from './data/design/economy-rules.mjs';
import {STRATEGIC_SUPPORT_RULES} from './data/design/strategic-support-rules.mjs';
import {STRATEGIC_PLANNING_RULES} from './data/design/strategic-planning-rules.mjs';
import {MERIT_RULES} from './data/design/progression.mjs';
import {OFFICER_FATE_RULES} from './data/design/officer-fate-rules.mjs';
import {DOMESTIC_INCIDENT_RULES,DOMESTIC_INCIDENTS} from './data/design/domestic-incidents.mjs';
import {CITY_EVENTS} from './data/design/events.mjs';
import {validateStrategyDesigns} from './design-strategy-validation.mjs';
import {BUILDING_DESIGNS} from './data/design/buildings.mjs';
import {DOMESTIC_ACTION_DESIGNS,DOMESTIC_DIRECTIONS,DOMESTIC_DIRECTION_STATS,DOMESTIC_STAFFING_RULES,DOMESTIC_RECOMMENDATION_RULES} from './data/design/domestic-actions.mjs';
import {NATIONAL_ROAD_DESIGNS,DEMO_ROAD_DESIGNS} from './data/design/roads.mjs';
import {MOVEMENT_RULES} from './data/design/movement-rules.mjs';
import {NATIONAL_MAP as MAP_SOURCE} from './data/national-map.mjs';
import {TRAIT_DESIGNS} from './data/design/traits.mjs';
import {TACTIC_DESIGNS} from './data/design/tactics.mjs';
import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
import {STRATAGEM_ATTRIBUTE_RULES} from './data/design/stratagem-attributes.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {OFFICER_DESIGNS} from './data/design/officers.mjs';
import {CITY_DESIGNS,DEMO_CITY_DESIGNS} from './data/design/cities.mjs';
import {NATIONAL_SCENARIO_DESIGNS,EXTRA_FACTION_DESIGNS,ATLAS_SCENARIO_ANCHORS} from './data/design/national-scenarios.mjs';
import {REFERENCE_SCENARIO} from './data/design/reference-scenario.mjs';
import {TRAIT_IDS,STRATAGEM_IDS,TACTIC_IDS,TACTIC_HINTS,STRATAGEM_HINTS,TRAIT_HINTS,OFFICER_ASSIGNMENTS,TROOP_TACTIC_POOLS,INTELLECT_TACTIC_POOLS,SUPPORT_TACTIC_POOLS,TROOP_TACTIC_REPERTOIRES} from './data/design/assignments.mjs';
import {TACTIC_SELECTION_RULES,TACTIC_ROLE_GROUPS,TACTIC_STAT_PREFERENCES} from './data/design/tactic-selection.mjs';
import {DESIGN_FIELDS,DESIGN_EFFECTS,ENGINE_TRAIT_IDS} from './data/design/schema.mjs';
import TECHNOLOGIES from './data/design/technologies.mjs';
import {CITY_TECHNOLOGY_PROFILES} from './data/design/city-technologies.mjs';
import {validateTechnologyDesigns} from './technology-design-validation.mjs';
import {DIPLOMACY_RULES,DIPLOMACY_AI,DIPLOMACY_CITY_EXCHANGE,DIPLOMACY_WORK,DIPLOMACY_DIRECTIONS,DIPLOMACY_GOALS,DIPLOMACY_ACTIONS,DIPLOMACY_RELATION_TIERS,DIPLOMACY_RELATION_ACTIONS} from './data/design/diplomacy-rules.mjs';
export const DESIGN_TABLES={officerFates:OFFICER_FATE_RULES,bandits:BANDIT_RULES,battleMaps:BATTLE_MAPS,battleMapCategories:{purposes:MAP_CATEGORIES,assignments:BUILTIN_MAP_CATEGORIES},strategicPlanning:STRATEGIC_PLANNING_RULES,strategicSupport:STRATEGIC_SUPPORT_RULES,treasures:TREASURE_DESIGNS,treasureRules:TREASURE_RULES,cityEvents:CITY_EVENTS,domesticIncidents:{rules:DOMESTIC_INCIDENT_RULES,events:DOMESTIC_INCIDENTS},diplomacy:{relationTiers:DIPLOMACY_RELATION_TIERS,relationActions:DIPLOMACY_RELATION_ACTIONS,rules:DIPLOMACY_RULES,ai:DIPLOMACY_AI,cityExchange:DIPLOMACY_CITY_EXCHANGE,work:DIPLOMACY_WORK,directions:DIPLOMACY_DIRECTIONS,goals:DIPLOMACY_GOALS,actions:DIPLOMACY_ACTIONS},bonds:BOND_DESIGNS,bondAssignments:BOND_ASSIGNMENTS,roadNetwork:ROAD_NETWORK_DESIGN,economy:ECONOMY_RULES,progression:MERIT_RULES,technologies:TECHNOLOGIES,cityTechnologies:CITY_TECHNOLOGY_PROFILES,buildings:BUILDING_DESIGNS,domesticActions:DOMESTIC_ACTION_DESIGNS,domesticStaffing:DOMESTIC_STAFFING_RULES,domesticRecommendation:DOMESTIC_RECOMMENDATION_RULES,directions:DOMESTIC_DIRECTIONS,directionStats:DOMESTIC_DIRECTION_STATS,roads:NATIONAL_ROAD_DESIGNS,demoRoads:DEMO_ROAD_DESIGNS,movement:MOVEMENT_RULES,traits:TRAIT_DESIGNS,tactics:TACTIC_DESIGNS,stratagems:STRATAGEM_DESIGNS,stratagemAttributes:STRATAGEM_ATTRIBUTE_RULES,troops:TROOP_DESIGNS,officers:OFFICER_DESIGNS,cities:CITY_DESIGNS,demoCities:DEMO_CITY_DESIGNS,assignments:OFFICER_ASSIGNMENTS,troopPools:TROOP_TACTIC_POOLS,intellectPools:INTELLECT_TACTIC_POOLS,supportPools:SUPPORT_TACTIC_POOLS};
export function validateDesignTables(tables=DESIGN_TABLES){
 const errors=validateBattleMaps(tables.battleMaps),check=(ok,path,msg)=>{if(!ok)errors.push(path+'：'+msg);},exists=(table,id)=>Object.hasOwn(table,id),numeric=(n,min=0,max=Infinity)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
 const aftermath=tables.officerFates;
 check(aftermath&&numeric(aftermath.deathChance,0,1)&&numeric(aftermath.woundedCaptureRate,0,1)&&Object.keys(aftermath.captureChance||{}).sort().join(',')==='elimination,field,siege,transport'&&Object.values(aftermath.captureChance).every(n=>numeric(n,0,1-aftermath.deathChance))&&Number.isSafeInteger(aftermath.noHomeWaitDays)&&aftermath.noHomeWaitDays>0&&Number.isSafeInteger(aftermath.ransom?.base)&&aftermath.ransom.base>=0&&numeric(aftermath.ransom?.perHighestStat,0),'officerFates','战后俘虏、伤兵接收、赎金及等待参数须有效');
 const categories=tables.battleMapCategories;
 check(categories&&Object.keys(categories.purposes||{}).sort().join(',')==='field,gate,naval,port,siege'&&Object.entries(categories.purposes).every(([id,c])=>c.id===id&&c.scene===id&&typeof c.name==='string'&&c.name.length>0),'battleMapCategories','分类须按野战、攻城、关卡、港口、水战用途定义');
 check(categories&&Object.keys(categories.assignments||{}).sort().join(',')===Object.keys(tables.battleMaps).sort().join(',')&&Object.values(categories.assignments).every(id=>Object.hasOwn(categories.purposes,id)),'battleMapCategories','每张内置地图须明确分配有效用途分类');
 const bandits=tables.bandits;
 check(bandits&&Number.isSafeInteger(bandits.maximumCamps)&&numeric(bandits.maximumCamps,1,40)&&Number.isSafeInteger(bandits.nodeDensity)&&bandits.nodeDensity>=1&&Number.isSafeInteger(bandits.minGenerals)&&Number.isSafeInteger(bandits.maxGenerals)&&bandits.minGenerals>=1&&bandits.maxGenerals>=bandits.minGenerals&&bandits.maxGenerals<=6&&bandits.minTroops>=100&&bandits.maxTroops>=bandits.minTroops&&bandits.maxTroops<=1500&&numeric(bandits.abilityMinimum,0,1)&&numeric(bandits.abilityMaximum,bandits.abilityMinimum,1)&&numeric(bandits.talentChance,0,1),'bandits','固定贼寨须使用有界人数、兵力、能力及奖励参数');
 check(bandits&&['minTroops','maxTroops','goldMinimum','goldMaximum','grainMinimum','grainMaximum','aiMaximumUnits','aiMaximumDays','aiReserveUnits'].every(k=>Number.isSafeInteger(bandits[k])&&bandits[k]>0)&&bandits.goldMaximum>=bandits.goldMinimum&&bandits.grainMaximum>=bandits.grainMinimum&&numeric(bandits.aiAdvantage,1,3),'bandits','兵力、库存和AI预算限制须为有界整数');
 const opening=tables.economy?.opening;
 const baggage=tables.economy?.capacity;
 check(Number.isSafeInteger(baggage?.armyFoodDays)&&numeric(baggage.armyFoodDays,10,40),'economy.capacity','军团携粮天数须为有界整数');
 const salaries=tables.economy?.maintenance?.monthlySalaryByGrade;
 check(Array.isArray(salaries)&&salaries.length===5&&salaries.every((n,i)=>Number.isSafeInteger(n)&&n>0&&(!i||n>salaries[i-1])),'economy.maintenance.monthlySalaryByGrade','须为一至五阶严格递增的正整数旬俸');
 check(opening&&Object.keys(opening).sort().join(',')==='gold,grain,manpower','economy.opening','开局资源须配置金粮兵');
 for(const key of ['gold','grain','manpower'])check(opening?.[key]&&Object.keys(opening[key]).sort().join(',')==='large,small'&&Object.values(opening[key]).every(n=>Number.isSafeInteger(n)&&n>=0)&&opening[key].large>0&&(key==='grain'?opening[key].small>0:opening[key].small===0)&&opening[key].large>=opening[key].small,'economy.opening.'+key,'大城开局资源须为正整数，府仅预存粮草');
 if(opening?.grain)check(Object.values(opening.grain).every(n=>n<=tables.economy.capacity.grainBase+tables.economy.capacity.grainPerGranary),'economy.opening.grain','开局粮草不得超出一级粮仓容量');
 if(opening?.manpower)check(Object.values(opening.manpower).every(n=>n<=tables.economy.capacity.manpowerMax),'economy.opening.manpower','开局预备兵不得超出正常兵源上限');
 const neutral=tables.economy?.neutralOpening,occupation=tables.economy?.occupation;
 check(neutral&&Object.keys(neutral).sort().join(',')==='gold,grain,manpower','economy.neutralOpening','中立库存须配置金粮兵');
 for(const key of ['gold','grain','manpower'])check(neutral?.[key]&&Object.keys(neutral[key]).sort().join(',')==='large,small'&&['large','small'].every(size=>Number.isSafeInteger(neutral[key][size])&&neutral[key][size]>=0&&neutral[key][size]<=opening?.[key]?.[size]*0.25)&&neutral[key].large>=neutral[key].small,'economy.neutralOpening.'+key,'中立大小城库存须为不超过势力开局库存四分之一的非负整数');
 check(occupation&&Object.keys(occupation).sort().join(',')==='goldRetention,grainRetention,manpowerRetention'&&Object.values(occupation).every(n=>numeric(n,0)&&n<1),'economy.occupation','武力占领金粮兵保留比例须在0至1之间且不能全额保留');
 const attr=tables.stratagemAttributes;
 check(attr&&Object.keys(attr).sort().join(',')==='doublingPoints,max,min,reference'&&numeric(attr.reference,1,100)&&numeric(attr.doublingPoints,1,100)&&numeric(attr.min,.1,1)&&numeric(attr.max,1,2),'stratagemAttributes','军略属性折算参数无效');
 validateTreasureDesigns(tables,check);
 const diplomacy=tables.diplomacy;
 check(diplomacy&&Object.keys(diplomacy).sort().join(',')==='actions,ai,cityExchange,directions,goals,relationActions,relationTiers,rules,work','diplomacy','外交设计字段未接入');
 if(diplomacy){
  check(Array.isArray(diplomacy.relationTiers)&&diplomacy.relationTiers.length===DIPLOMACY_RELATION_TIERS.length,'diplomacy.relationTiers','交情倍率档位无效');
  for(const [i,t]of (diplomacy.relationTiers||[]).entries())check(Object.keys(t).sort().join(',')==='minimum,multiplier'&&Number.isSafeInteger(t.minimum)&&t.minimum>=0&&t.minimum<=100&&numeric(t.multiplier,1)&&t.multiplier<=2&&(i===0?t.minimum===0:t.minimum>diplomacy.relationTiers[i-1].minimum&&t.multiplier<=diplomacy.relationTiers[i-1].multiplier),'diplomacy.relationTiers.'+i,'交情越高倍率不得增加');
  check(diplomacy.relationActions&&Object.keys(diplomacy.relationActions).join(',')===Object.keys(DIPLOMACY_RELATION_ACTIONS).join(','),'diplomacy.relationActions','外交动作门槛未接入');
  for(const [key,a]of Object.entries(diplomacy.relationActions||{}))check(Object.keys(a).sort().join(',')==='minimum,name'&&typeof a.name==='string'&&Number.isSafeInteger(a.minimum)&&a.minimum>=0&&a.minimum<=100,'diplomacy.relationActions.'+key,'外交动作交情门槛无效');
  for(const group of ['rules','ai']){const source=group==='rules'?DIPLOMACY_RULES:DIPLOMACY_AI;check(Object.keys(diplomacy[group]).sort().join(',')===Object.keys(source).sort().join(','),'diplomacy.'+group,'未接入字段');for(const [key,n]of Object.entries(diplomacy[group]))check(numeric(n,0),'diplomacy.'+group+'.'+key,'参数须为非负有限数');}
  check(diplomacy.cityExchange&&Object.keys(diplomacy.cityExchange).sort().join(',')==='minimumConnectionGain,minimumMainCities','diplomacy.cityExchange','换城门槛字段未接入');
  for(const [key,value]of Object.entries(diplomacy.cityExchange||{}))check(Number.isSafeInteger(value)&&value>0,'diplomacy.cityExchange.'+key,'换城门槛须为正整数');
  for(const [key,w]of Object.entries(diplomacy.work))check(Object.keys(w).sort().join(',')==='days,fee'&&Number.isSafeInteger(w.days)&&w.days>0&&Number.isSafeInteger(w.fee)&&w.fee>=0,'diplomacy.work.'+key,'工期或接洽费无效');
  check(Object.keys(diplomacy.actions).sort().join(',')===Object.keys(DIPLOMACY_ACTIONS).sort().join(','),'diplomacy.actions','原子动作须有对应履约处理器');
  for(const [key,d]of Object.entries(diplomacy.directions))check(['charm','politics','intellect'].includes(d.stat)&&typeof d.name==='string'&&Object.keys(d).sort().join(',')==='days,fee,name,stat','diplomacy.directions.'+key,'方向须引用唯一主属性');
  check(diplomacy.rules.lightSpeed>diplomacy.rules.captiveSpeed&&diplomacy.rules.grainPrice>0&&diplomacy.rules.offerDays>0,'diplomacy.rules','外交行进、报价或期限无效');}
 const staffing=tables.domesticStaffing;
 check(tables.domesticRecommendation&&Object.keys(tables.domesticRecommendation).join(',')==='relatedTraitBonus'&&tables.domesticRecommendation.relatedTraitBonus===50,'domesticRecommendation','有相关特性时统一按50点对应主属性计入推荐，多项不重复');
 check(staffing&&Object.keys(staffing).sort().join(',')===Object.keys(DOMESTIC_STAFFING_RULES).sort().join(',')&&Object.values(staffing).every(n=>Number.isSafeInteger(n)&&n>0)&&staffing.base===3&&staffing.maximum===10&&staffing.base+staffing.constructionBonusMaximum+staffing.technologyBonusMaximum===staffing.maximum,'domesticStaffing','岗位上限须从3扩容至10，门槛及加成须为正整数');
 const p=tables.progression;check(p&&p.costs?.length===9&&p.costs.every((n,i)=>Number.isSafeInteger(n)&&n>0&&(!i||n>p.costs[i-1]))&&numeric(p.battleDivisor,1),'progression','升级成本须逐级递增且兑换除数有效');
 const combatStatuses=[...Object.entries(ACTIVE_STATUSES),...Object.entries(ARMY_STATUS_DEFINITIONS)];
 check(new Set(combatStatuses.map(([,s])=>s.name)).size===combatStatuses.length,'statuses','状态名称不能重复');
 const combatNames=new Map(combatStatuses.map(([id,s])=>[s.name,'statuses.'+id]));
 for(const kind of ['tactics','stratagems'])for(const [id,record]of Object.entries(tables[kind]||{})){
  if(typeof record?.name!=='string')continue;
  const path=kind+'.'+id+'.name',previous=combatNames.get(record.name);
  check(!previous,path,'战法、军略与状态名称不能重复：'+record.name+'（'+previous+'）');
  if(!previous)combatNames.set(record.name,path);
 }
 const ids=(list,table,path)=>{check(Array.isArray(list),path,'必须是ID数组');if(!Array.isArray(list))return;check(new Set(list).size===list.length,path,'重复ID');for(const id of list)check(exists(table,id),path,'未知引用 '+id);};
 for(const [name,rows] of Object.entries(tables)){
  if(!DESIGN_FIELDS[name]&&name!=='demoCities')continue;
  for(const [key,r] of Object.entries(rows)){
   const path=name+'.'+(r?.id||key);check(r&&typeof r==='object'&&!Array.isArray(r),path,'必须为记录');if(!r||typeof r!=='object')continue;
   check(typeof r.name==='string'&&r.name.length>0,path+'.name','名称不能为空');
   const nameLengths={traits:[2],tactics:[2,4],stratagems:[4]}[name];
   if(nameLengths)check(typeof r.name==='string'&&/^\p{Script=Han}+$/u.test(r.name)&&nameLengths.includes([...r.name].length),path+'.name',({traits:'特性名称须为两个汉字',tactics:'战法名称须为两个或四个汉字',stratagems:'军略名称须为四个汉字'})[name]);
   for(const field of Object.keys(r))check((DESIGN_FIELDS[name==='demoCities'?'cities':name]).includes(field),path,'未接入字段 '+field);
  }
 }
 // Validate the effect library, but only require reachable ranks for playable bonds.
 for(const [name,list] of Object.entries({traits:TRAIT_IDS,bonds:BOND_IDS,stratagems:STRATAGEM_IDS,tactics:TACTIC_IDS})){
  check(new Set(list).size===list.length&&list.every(id=>exists(tables[name],id)),name,'首批能力不能重名或缺少定义');
 }
 for(const [id,d] of Object.entries(tables.bonds||{})){
  const path='bonds.'+id;
  if(d.special==='field'&&BOND_IDS.includes(id)){
   const roster=Object.values(tables.bondAssignments||{}).map(r=>r[id]||0).filter(Boolean).sort((a,b)=>b-a);
   check(d.special==='field'&&[3,4,5].includes(d.thresholds?.length)&&d.thresholds.every((n,i)=>n===i+2&&d.actions?.[i])&&
    roster.length>=2&&roster.slice(0,6).reduce((a,b)=>a+b,0)>=d.thresholds.at(-1),path,'在场羁绊档位或名单不可达');
   continue;
  }
  if(d.special==='valorIntent')check(d.immunityGap===25,path,'勇武免疫须领先25战意');
  if(d.special==='lowIntent')check(!d.entryEquipment&&d.intentThreshold===60&&d.openingBonus?.length===d.thresholds.length&&d.openingBonus.every(n=>numeric(n,0,1)),path,'深谋铺垫增伤或入场配置无效');
  if(d.special==='beautyHit')check(d.spreadRadius===1&&d.spreadDelay===1&&d.spreadTargets===2,path,'倾国扩散范围与延迟无效');
  check(['basic','advanced'].includes(d.grade)&&typeof d.summary==='string'&&d.summary.length>0&&typeof d.tradeoff==='string'&&d.tradeoff.length>0,path,'羁绊定位或组阵取舍无效');
  if(d.special==='valorIntent')check(d.immunityChance?.length===d.thresholds.length&&d.immunityChance.every(n=>numeric(n,0,1))&&d.immunityChance.at(-1)===1,path,'勇武免疫参数无效');
  if(d.special==='distantStrike')check(d.minDistance===2,path,'远击距离无效');
  if(d.special==='finishStrike')check(d.hpThreshold===.5&&JSON.stringify(d.criticalChance)==='[0,0.5,1]',path,'锐锋兵力阈值或条件暴击率无效');
  if(d.special==='lastStand')check(numeric(d.hpThreshold,.1,.6)&&d.protection?.length===d.thresholds.length&&d.protection.every(n=>numeric(n,0,.4)),path,'背水阈值或减伤无效');
  for(const field of ['specialRates','flankRates'])if(d[field])check(d[field].length===d.thresholds.length&&d[field].every(n=>numeric(n,0,.5)),path,'条件效果分档无效');
  if(d.hitStatus)check(['slow','armorBreak'].includes(d.hitStatus)&&d.hitDuration?.length===d.thresholds.length&&d.hitDuration.every(n=>Number.isInteger(n)&&n>=0&&n<=4)&&(!d.targetFamily||d.targetFamily==='cavalry'),path,'羁绊命中异常无效');
  if(d.entryEquipment){const e=d.entryEquipment;check(['orb','heavy'].includes(e.kind)&&Array.isArray(e.charges)&&e.charges.length===d.thresholds.length&&e.charges.every(n=>Number.isInteger(n)&&n>=1&&n<=(d.grade==='advanced'?6:3))&&typeof e.holder==='boolean'&&Array.isArray(e.families)&&e.families.every(f=>['spear','halberd','cavalry','archer','ship','siege'].includes(f))&&Number.isInteger(e.priority),path,'入场装备或受益资格无效');check(e.kind==='orb'?['fire','curse'].includes(e.skillId):numeric(e.bonus,0,1)&&e.control==='confuse'&&e.steps===1,path,'法球或重击处理器无效');}
  if(['entryZoc','entryPower'].includes(d.special))check(d.entryDuration?.length===d.thresholds.length&&d.entryDuration.every(n=>Number.isInteger(n)&&n>0&&n<=12),path,'入场羁绊时长无效');
  if(d.special==='beautyHit')check(d.intentDrain?.length===d.thresholds.length&&d.intentDrain.every(n=>Number.isInteger(n)&&n>0&&n<=100)&&d.statusChance?.length===d.thresholds.length&&d.statusChance.every(n=>numeric(n,0,1))&&Number.isInteger(d.statusSteps)&&d.statusSteps>0&&d.statusSteps<=6&&Array.isArray(d.statuses)&&d.statuses.length>0&&new Set(d.statuses).size===d.statuses.length&&d.statuses.every(key=>['confuse','seal','disrupted','slow','weaken','armorBreak'].includes(key)),path,'倾国参数无效');
  if(d.special==='entryIntent')check(d.entryIntent?.length===d.thresholds.length&&d.entryIntent.every(n=>Number.isInteger(n)&&n>=0&&n<=100),path,'初始战意无效');
  if(d.special==='commandStrength')check(d.strengthBonus?.length===d.thresholds.length&&d.strengthBonus.every(n=>numeric(n,0,.5))&&d.enhancedEffects?.every(key=>['assault','fortify','disrupt','heal','regenerate','relief','inspire','demoralize','cycle'].includes(key)),path,'军略强化参数无效');
  check(['troop','tactic','rare'].includes(d.category),path,'羁绊分类无效');
  if(d.special==='command')check(Array.isArray(d.commandRate)&&d.commandRate.length===d.thresholds.length&&d.commandRate.every(n=>numeric(n,1,2)),path,'谋主恢复倍率无效');
  const tierNumbers=(key,min,max)=>Array.isArray(d[key])&&d[key].length===d.thresholds.length&&d[key].every(n=>numeric(n,min,max));
  const rounds=key=>Number.isSafeInteger(d[key])&&d[key]>0&&d[key]<=12;
  const basicStat={attackPower:'attack',defenseArmor:'defense',rapidAttack:'attackSpeed',martialPower:'martialPower'}[d.special];
  if(basicStat)check(d.stat===basicStat&&tierNumbers('values',.01,.5)&&d.extraValue===0,path,'基础数值羁绊属性无效');
  if(d.special==='intentIncome')check(tierNumbers('incomeBonus',.01,2)&&d.values.every(n=>n===0),path,'昂扬战意获取参数无效');
  if(d.special==='hitIntentDeny')check(tierNumbers('chance',0,1)&&d.chance.at(-1)===1&&d.values.every(n=>n===0),path,'截气概率或满档参数无效');
  if(d.special==='swiftBurst')check(d.stat==='move'&&tierNumbers('values',.01,1)&&rounds('period')&&Array.isArray(d.burstSteps)&&d.burstSteps.length===d.thresholds.length&&d.burstSteps.every(n=>Number.isSafeInteger(n)&&n>0&&n<d.period),path,'疾驰突进时长或冷却无效');
  if(d.special==='escort')check(tierNumbers('shieldFraction',0,.3)&&numeric(d.range,1,2)&&numeric(d.hpThreshold,.1,.5)&&rounds('period')&&rounds('shieldSteps')&&d.invincibleSteps===1,path,'护卫护盾或限次参数无效');
  if(d.special==='songAttack')check(tierNumbers('intentGain',1,10)&&numeric(d.range,1,2)&&rounds('shieldSteps')&&numeric(d.overflowShieldRate,0,.02)&&numeric(d.overflowShieldCap,0,.1),path,'战歌参数无效');
  if(['doubtPulse','lureAttack','fireAttack'].includes(d.special))check(tierNumbers('chance',0,1)&&rounds('statusSteps'),path,'羁绊异常概率或时长无效');
  if(['crusherAttack','disciplineAttack','powerDownAttack'].includes(d.special))check(d.onceDebuff===true&&Number.isSafeInteger(d.debuffSteps)&&d.debuffSteps>=120&&d.debuffSteps<=240&&d.statusKey===({crusherAttack:'armorBreak',disciplineAttack:'disciplineDown',powerDownAttack:'powerDown'})[d.special]&&tierNumbers('values',.01,.3)&&d.chance===undefined&&d.battleLasting===undefined&&d.intentDrain===undefined,path,'一次性属性削弱参数无效');
  if(['doubtPulse','fireAttack','chainAttack'].includes(d.special))check(rounds('period')&&numeric(d.range,1,3),path,'羁绊冷却或范围无效');
  if(d.special==='lureAttack')check(d.spreadRadius===1&&d.spreadDelay===1&&d.spreadTargets===2,path,'诱敌锁定范围无效');
  if(d.special==='fireAttack')check(numeric(d.burnRate,.01,.1),path,'火谋威力无效');
  if(d.special==='chainAttack')check(tierNumbers('fraction',0,.5)&&rounds('statusSteps')&&d.targets?.join(',')==='2,2,3',path,'连环参数无效');
  if(d.special==='distantStrike')check(tierNumbers('controlBonus',0,.3)&&numeric(d.defenseIgnore,0,.5),path,'远击控制利用参数无效');
  if(d.special==='isolatedStrike')check(rounds('phaseSteps'),path,'袭后穿阵时长无效');
  if(BOND_IDS.includes(id)){
  if(d.category==='rare'){const holders=Object.values(tables.bondAssignments||{}).filter(a=>a[id]);check(holders.length===3&&holders.every(a=>a[id]===1)&&d.thresholds.join(',')==='1,2,3',path,'桃园须为指定三人各一点，按一、二、三点激活');}
  const roster=Object.entries(tables.bondAssignments||{}).filter(([,a])=>a[id]);
  if(d.grade==='advanced'){
   check(roster.length>=3&&roster.length<=8&&Array.isArray(d.roster)&&d.roster.length===roster.length&&new Set(d.roster).size===d.roster.length&&roster.every(([person])=>d.roster.includes(person)),path,'高级羁绊须限于三至八名指定稀有武将');
   check(roster.length===({bondValor:6,bondBeauty:4,bondWisdom:8,bondReserve:4,bondLastStand:6,bondPeach:3})[id],path,'高级羁绊须保持指定核心名单规模，不能增添替代挂点');
   const expectedCores={bondValor:'person-661',bondBeauty:'person-425',bondWisdom:'person-290',bondReserve:'person-186',bondLastStand:'person-243',bondPeach:null};
   check(d.core===expectedCores[id]&&roster.every(([person,a])=>a[id]===(person===d.core?2:1)),path,'高级羁绊只允许指定核心二点，其他持有者一点');
   check(roster.every(([person])=>{const o=tables.officers[person];if(!o)return false;if(id==='bondPeach')return ['person-636','person-99','person-433'].includes(person);if(id==='bondBeauty')return ['person-425','person-301','person-388','person-267'].includes(person)&&o.charm>=92;if(id==='bondWisdom')return o.intellect>=94;return Math.max(o.leadership,o.force)>=(id==='bondLastStand'?89:90);}),path,'高级羁绊持有者须达到对应核心资质，不能分给弱将挂点');
   const expectedThresholds={bondValor:'2,4,6',bondBeauty:'2,3,5',bondWisdom:'2,4,6',bondReserve:'2,3,5',bondLastStand:'2,4,7',bondPeach:'1,2,3'};
   const expectedMinimums={bondValor:'1,3,5',bondBeauty:'1,2,4',bondWisdom:'1,3,5',bondReserve:'1,2,4',bondLastStand:'1,3,6',bondPeach:'1,2,3'};
   check(d.thresholds.join(',')===expectedThresholds[id]&&Array.isArray(d.minContributors)&&d.minContributors.join(',')===expectedMinimums[id],path,'高级档位须体现指定核心与搭档的组阵难度');
   const sorted=roster.map(([,a])=>a[id]).sort((a,b)=>b-a);check(Array.isArray(d.minContributors)&&d.minContributors.length===d.thresholds.length&&d.minContributors.every((n,i)=>Number.isInteger(n)&&n>=1&&n<=6&&sorted.slice(0,n-1).reduce((a,b)=>a+b,0)<d.thresholds[i]&&sorted.slice(0,n).reduce((a,b)=>a+b,0)>=d.thresholds[i]),path,'高级羁绊不能用少量高点持有者跳过人数门槛');
  }
  else check(roster.length>=20,path,'低级羁绊须至少二十名持有者，保证常见');const caps=roster.map(([,a])=>a[id]).sort((a,b)=>b-a);
  check(caps.slice(0,6).reduce((a,b)=>a+b,0)>=d.thresholds.at(-1),path,'普通六队上场限制内最高档不可达');
  if(d.grade==='basic'){check(caps.filter(n=>n===3).length<=1&&caps.filter(n=>n===2).length<=16,path,'高等级持有者过多');check(caps.slice(0,5).reduce((a,b)=>a+b,0)<d.thresholds.at(-1),path,'低级羁绊最高档至少需要六人在场');check(caps.slice(0,2).reduce((a,b)=>a+b,0)<d.thresholds[1],path,'低级羁绊第二档至少需要三人在场');}
  if(d.special==='swornLink')check(roster.length===3&&['person-636','person-99','person-433'].every(id=>tables.bondAssignments[id]?.bondPeach===1),path,'桃园名单或救援参数无效');
  }
  if(d.special==='swornLink')check(tierNumbers('values',.01,.5)&&tierNumbers('protection',0,.4)&&d.protection[0]===0,path,'桃园分档军纪或减伤参数无效');
  if(d.special==='swornLink')check(Number.isInteger(d.lossIntent)&&numeric(d.lossIntent,1,100)&&Number.isInteger(d.invincibleSteps)&&d.invincibleSteps>0&&d.invincibleSteps<=6,path,'桃园强化参数无效');
  if(d.special==='reserveEntry')check(d.slots?.join(',')==='1,2,3'&&tierNumbers('intent',1,100)&&d.intent.every(Number.isInteger)&&tierNumbers('entrySteps',1,12)&&d.entrySteps.every(Number.isInteger)&&tierNumbers('entryShield',0,.4),path,'蓄锐入场参数无效');
  if(d.special==='routMomentum')check(d.killBonus?.length===d.thresholds.length&&d.killBonus.every(n=>numeric(n,0,.1))&&d.burstSpeed?.length===d.thresholds.length&&d.burstSpeed.every(n=>numeric(n,0,.5))&&Number.isInteger(d.killGoal)&&d.killGoal>=2&&d.killGoal<=5&&Number.isInteger(d.burstDuration)&&d.burstDuration>0&&d.burstDuration<=16,path,'破军参数无效');
  if(d.special==='valorRamp')check(d.stackRates?.length===d.thresholds.length&&d.stackRates.every(n=>numeric(n,0,.1))&&Number.isInteger(d.maxStacks)&&d.maxStacks>0&&d.maxStacks<=8&&numeric(d.rallyIntent,1,30),path,'奋战参数无效');
  check(/^\p{Script=Han}{2}$/u.test(d.name),path,'羁绊名称须为两个汉字');
  check(d.family===null||['spear','cavalry','archer','halberd','siege','ship'].includes(d.family),path,'羁绊兵科无效');
  check(Array.isArray(d.thresholds)&&d.thresholds.length>=2&&d.thresholds.length<=4&&d.thresholds.every((n,i)=>Number.isInteger(n)&&n>0&&(!i||n>d.thresholds[i-1])),path,'羁绊阈值须严格递增');
  check(['attack','defense','move','attackSpeed','siege','martialPower','strategyPower','discipline'].includes(d.stat)&&['attack','defense','move','attackSpeed','siege','martialPower','strategyPower','discipline'].includes(d.extra),path,'羁绊属性未接入');
  check(Array.isArray(d.values)&&d.values.length===d.thresholds.length&&d.values.every(n=>numeric(n,0,1))&&numeric(d.extraValue,0,1),path,'羁绊数值无效');
  check(numeric(d.specialValue,0,1),path,'羁绊特殊效果数值无效');
  check(['attackPower','defenseArmor','rapidAttack','martialPower','disciplineAttack','powerDownAttack','intentIncome','hitIntentDeny','swiftBurst','songAttack','crusherAttack','doubtPulse','lureAttack','fireAttack','chainAttack','antiCavalry','ignoreZoc','rearStrike','surrounded','gateStrike','formation','woundedStrike','lowIntent','escort','command','entryZoc','entryPower','entryIntent','commandStrength','beautyHit','swornLink','reserveEntry','valorIntent','physicalGuard','distantStrike','lastStand','scholarPower','spreadGuard','finishStrike','counterHorse','siegeStrike','steadyDiscipline','nearAllySpeed','isolatedStrike','routMomentum'].includes(d.special),path,'羁绊特殊效果未接入');
 }
 validateTechnologyDesigns(tables,check);const techIds=new Set(tables.technologies.records.map(r=>r.id));
 for(const [id,t] of Object.entries(tables.troops)){
  check(['troop','equipment'].includes(t.category)&&[0,1].includes(t.tier),'troops.'+id,'兵种类别或技术等级无效');
  check(t.category==='troop'?['spear','halberd','cavalry','archer'].includes(t.family):['siege','ship'].includes(t.equipmentSlot),'troops.'+id,'部队兵科或携带装备栏位无效');
  check(t.tier===0?!t.technology:techIds.has(t.technology),'troops.'+id,'技术解锁引用无效');
  check(exists(tables.troops,t.family),'troops.'+id+'.family','适性兵科不存在');
  check(numeric(t.goldPerThousand,1),'troops.'+id+'.goldPerThousand','编制费用须为正数');
  for(const key of ['attack','defense','discipline','range','siegeFactor'])check(numeric(t[key]),'troops.'+id+'.'+key,'须为非负数');
  for(const key of ['move','interval'])check(numeric(t[key],Number.EPSILON),'troops.'+id+'.'+key,'须大于0');
  check(t.beats===null||exists(tables.troops,t.beats),'troops.'+id+'.beats','克制兵种不存在');
 }
 for(const [id,t] of Object.entries(tables.tactics)){
  check(!Object.values(tables.bonds).some(b=>b.name===t.name),'tactics.'+id+'.name','战法与羁绊名称不能重复');
  if(t.powerSource!==undefined)check(t.powerSource==='combined'&&t.category==='force'&&t.learningTier==='high'&&!t.special&&['ram','bombard','repeat'].includes(t.effect),'tactics.'+id+'.powerSource','合成威力只用于兵器大战法');
  if(t.exploit?.anyNegative!==undefined)check(t.exploit.anyNegative===true&&t.exploit.statuses===undefined&&numeric(t.exploit.scale,0),'tactics.'+id+'.exploit','任意异常乘隙须与指定状态互斥');
  if(t.geometry!==undefined){const g=t.geometry;check(g&&['line','fan','burst'].includes(g.kind)&&Object.keys(g).every(k=>['kind','reach','radius','maxTargets','secondaryScale','delay'].includes(k))&&Number.isInteger(g.maxTargets)&&g.maxTargets>=1&&g.maxTargets<=3&&(g.kind==='burst'?Number.isInteger(g.radius)&&g.radius>=0&&g.radius<=2:Number.isInteger(g.reach)&&g.reach>=1&&g.reach<=5)&&(g.kind!=='fan'||g.reach===1)&&(g.secondaryScale===undefined||numeric(g.secondaryScale,0,1))&&Number.isInteger(g.delay)&&g.delay>=1&&g.delay<=2,'tactics.'+id+'.geometry','战法形状、射程或蓄势时长无效');}
  if(t.supportPosition!==undefined)check(['front','column','flanks'].includes(t.supportPosition)&&(["rally","supply","relay","screen","cleanse","bandage","regrowth","purify","boarding","nexus"].includes(t.effect)||['famous','status','remedy'].includes(t.effect)&&t.mode==='support'),'tactics.'+id+'.supportPosition','站位支援须绑定已接入的友军支援战法');
  if(t.recipient!==undefined)check(['ship','ranged'].includes(t.recipient)&&t.effect==='famous'&&t.mode==='support','tactics.'+id+'.recipient','支援对象限制须为舰船或远程友军');
  if(t.remedy!==undefined)check(Object.hasOwn(REMEDIES,t.remedy)&&(t.effect==='remedy'||t.effect==='famous'&&t.mode==='support'),'tactics.'+id+'.remedy','解除动作无效');
  if(t.effect==='undermine')check(numeric(t.suppression,0,1)&&Number.isInteger(t.steps)&&t.steps>0&&Number.isInteger(t.targets)&&t.targets>0&&numeric(t.range,1)&&numeric(t.radius,0),'tactics.'+id,'抑气比例、范围或持续无效');
  if(t.selfStatus!==undefined)check(Object.hasOwn(STATUS_DEFINITIONS,t.selfStatus)&&Number.isInteger(t.selfStatusSteps)&&t.selfStatusSteps>0,'tactics.'+id+'.selfStatus','自身状态或时长无效');
  if(t.regrowthFraction!==undefined)check(numeric(t.regrowthFraction,0,1)&&Number.isInteger(t.regrowthSteps)&&t.regrowthSteps>0&&t.mode==='support','tactics.'+id+'.regrowth','休整参数无效');
  if(t.debuffs!==undefined)check(t.effect==='famous'&&t.mode==='attack'&&!t.debuff&&Array.isArray(t.debuffs)&&t.debuffs.length>0&&new Set(t.debuffs).size===t.debuffs.length&&t.debuffs.every(k=>STATUS_DEFINITIONS[k]?.tone==='debuff')&&Number.isInteger(t.steps)&&t.steps>0,'tactics.'+id+'.debuffs','多重异常参数无效');
  if(t.link!==undefined)check(t.effect==='famous'&&t.mode==='attack'&&t.targets>=2&&Object.keys(t.link).sort().join(',')==='fraction,steps'&&numeric(t.link.fraction,Number.EPSILON,.8)&&Number.isInteger(t.link.steps)&&t.link.steps>0,'tactics.'+id+'.link','命中后连环参数无效');
  if(t.allyIntentScope!==undefined)check(t.effect==='famous'&&t.allyIntentScope==='army'&&t.allyRange===undefined&&t.allyIntent>0&&Number.isInteger(t.allyTargets)&&t.allyTargets>0,'tactics.'+id+'.allyIntentScope','鼓舞军团范围参数无效');
  if(t.allyIntentPriority!==undefined)check(t.effect==='famous'&&t.allyIntent>0&&(t.allyRange>0||t.allyIntentScope==='army')&&Number.isInteger(t.allyTargets)&&t.allyTargets>0&&t.allyIntentPriority==='tacticThreshold','tactics.'+id+'.allyIntentPriority','鼓舞门槛优先参数无效');
  const namedStatuses=[t.statusKey,t.debuff,...(t.debuffs||[]),t.control,t.selfStatus,...Object.keys(t.buffs||{}),...(t.exploit?.statuses||[]),...(t.regrowthFraction?['regrowth']:[]),...(t.link?['link']:[])].filter(Boolean);
  for(const key of namedStatuses)check(!!STATUS_DEFINITIONS[key]&&t.description.includes(STATUS_DEFINITIONS[key].name),'tactics.'+id+'.description','须使用正式状态名称 '+key);
  if(t.targetRear!==undefined)check(typeof t.targetRear==='boolean'&&numeric(t.range,1),'tactics.'+id+'.targetRear','后排偏好须有明确射程');
  if(t.effect==='terror'||t.flankScale!==undefined)check(t.effect==='terror'&&numeric(t.flankScale,1,12),'tactics.'+id+'.flankScale','破阵侧击倍率无效');
  if(t.effect==='cleave')check(numeric(t.scale,Number.EPSILON),'tactics.'+id+'.scale','横扫伤害倍率须为正数');
  if(t.delayAttack!==undefined)check(t.effect==='famous'&&numeric(t.delayAttack,.01,1),'tactics.'+id,'普攻推迟比例无效');
  if(t.holdLine){const h=t.holdLine;check(t.special&&t.effect==='famous'&&t.geometry?.kind==='fan'&&Number.isInteger(h.targets)&&numeric(h.targets,2,t.geometry.maxTargets)&&numeric(h.threshold,t.intentCost,t.threshold)&&numeric(h.scale,t.scale)&&numeric(h.ward,t.selfWard,100)&&Number.isInteger(h.steps)&&h.steps>0,'tactics.'+id+'.holdLine','拒敌多队的覆盖、战意或减伤无效');}
  if(t.meleeSustain!==undefined){const s=t.meleeSustain;check(s&&Object.keys(s).every(k=>['heal','shield','cap','steps'].includes(k))&&numeric(s.heal,0,1)&&numeric(s.shield,0,1)&&numeric(s.cap,0,1)&&Number.isInteger(s.steps)&&s.steps>0,'tactics.'+id+'.meleeSustain','近战吸血护盾参数无效');}
  if(t.effect==='status')check(Object.hasOwn(STATUS_DEFINITIONS,t.statusKey)&&numeric(t.steps,1),'tactics.'+id,'状态处理器或持续无效');
  if(t.effect==='remedy')check(Object.hasOwn(REMEDIES,t.remedy),'tactics.'+id,'解除动作无效');
  if(t.stasisDays!==undefined)check(['mirage','mist'].includes(t.effect)&&Number.isInteger(t.stasisDays)&&t.stasisDays>0&&numeric(t.stasisHealth,0,1)&&Number.isInteger(t.stasisLockDays)&&t.stasisLockDays>t.stasisDays,'tactics.'+id+'.stasis','避战参数无效');
  check(t.id===id,'tactics.'+id,'记录ID与键不一致');check(DESIGN_EFFECTS.tactics.includes(t.effect),'tactics.'+id+'.effect','引擎尚未支持此效果');
  if(t.effect==='displace')check(t.range===1&&Number.isInteger(t.steps)&&t.steps>=1&&t.steps<=2&&numeric(t.scale,Number.EPSILON),'tactics.'+id,'位移战法须为相邻、最多两格的实际击退');
  check(['low','high','special'].includes(t.learningTier),'tactics.'+id+'.learningTier','无效学习类别');check(['force','intellect','politics'].includes(t.category),'tactics.'+id+'.category','战法须使用武技、谋略或营务威力');
  for(const key of ['cooldown','threshold','intentCost','maxUses'])check(numeric(t[key]),'tactics.'+id+'.'+key,'须为非负数');
  check(Number.isInteger(t.maxUses)&&t.maxUses>=0,'tactics.'+id+'.maxUses','须为非负整数');
  check(t.passive?t.maxUses===0:t.maxUses>0,'tactics.'+id+'.maxUses','主动战法须有限次，常驻光环须为0');
 }
 for(const [id,s] of Object.entries(tables.stratagems)){
  if(s.effect==='firestorm'||s.openGroundFactor!==undefined)check(s.effect==='firestorm'&&numeric(s.openGroundFactor,0,1),'stratagems.'+id+'.openGroundFactor','普通目标火势比例无效');
  if(s.effect==='shield'||s.outerStrength!==undefined)check(s.effect==='shield'&&numeric(s.baseStrength,0,1)&&numeric(s.outerStrength,0,s.baseStrength)&&s.outerStrength>0,'stratagems.'+id+'.outerStrength','外圈护盾比例须大于0且不超过中心');
  const r=s.scope,path='stratagems.'+id+'.scope';
  check(typeof s.ai==='string'&&DESIGN_EFFECTS.stratagems.includes(s.ai)&&s.ai===s.effect,'stratagems.'+id+'.ai','每项军略须明确配置已实现的简单AI触发类型');
  const scaledEffect=['shield','heal','firestorm','tacticRefresh','catastrophe','shareIntent','sowDiscord','forceReserve'].includes(s.effect)?'strength':s.effect==='cleanse'?'resolve':s.disciplineDuration?'disciplineDuration':'duration';
  check(s.weights&&Object.keys(s.weights).sort().join(',')==='intellect,leadership'&&Object.values(s.weights).every(w=>numeric(w,0,1))&&Math.abs(s.weights.leadership+s.weights.intellect-1)<1e-9,'stratagems.'+id+'.weights','军略须按施放者统率与智力折算');
  check(s.scaling===scaledEffect,'stratagems.'+id+'.scaling','军略效果的属性折算方式无效');
  if(s.effect==='heal')check(numeric(s.woundedRecovery,0,1)&&s.woundedRecovery>0&&numeric(s.baseStrength,0,1)&&s.baseStrength>0,'stratagems.'+id,'救治伤兵比例及单次兵力上限须大于0且至多100%');
  else check(s.woundedRecovery===undefined,'stratagems.'+id,'该军略未接入伤兵救治比例');
  check(['support','offense','control'].includes(s.group),'stratagems.'+id+'.group','军略表现组无效');
  check(r&&['army','reserve','battlefield','circle','rectangle','unit'].includes(r.shape),path,'必须明确施放范围');
  if(r?.shape==='circle')check(numeric(r.radius,.1,10)&&Object.keys(r).every(k=>['shape','radius','anchor'].includes(k))&&(r.anchor===undefined||s.effect==='selflessGuard'&&r.anchor==='provider'),path,'圆形半径或字段无效');
  if(r?.shape==='rectangle')check(numeric(r.width,.1,14)&&numeric(r.height,.1,8)&&Object.keys(r).every(k=>['shape','width','height'].includes(k)),path,'矩形尺寸或字段无效');
  if(['circle','rectangle'].includes(r?.shape))check(['fireSignal','sowDiscord','shareIntent','holdFirm','shield','heal','cleanse','invincible','ambush','stun','magicImmunity','rapidAdvance','firestorm','eightFormation','allOutAttack','holdForRelief','focusedPlanning','opportunisticAssault','moraleFortification','selflessGuard'].includes(s.effect||id),path,'该效果尚未支持选区');
  if(r?.shape==='unit')check(s.effect==='rapidAdvance'&&s.side===0&&Object.keys(r).length===1,path,'单队军略无效');
  if(s.effect==='magicImmunity'){const d=s.disciplineDuration;check(s.side===0&&(r?.shape==='circle'&&!d&&s.duration>0||r?.shape==='army'&&d&&Object.keys(d).length===3&&Number.isInteger(d.base)&&d.base>0&&numeric(d.per,1)&&Number.isInteger(d.max)&&d.max>=d.base),'stratagems.'+id,'军纪时长参数无效');}
  else check(s.disciplineDuration===undefined,'stratagems.'+id,'未接入军纪时长');
  if(s.maxUses!==undefined)check(Number.isInteger(s.maxUses)&&s.maxUses>0,'stratagems.'+id+'.maxUses','每场次数无效');
  if(s.effect==='eightFormation'){
   const z=s.zone;check(s.side===1&&s.maxUses===1&&r?.shape==='circle'&&Number.isInteger(s.duration)&&s.duration>0&&!s.field,'stratagems.'+id,'八阵范围或限次无效');
   check(z&&Object.keys(z).every(k=>['statusSteps','chanceScale','minChance','maxChance','statuses'].includes(k))&&Number.isInteger(z.statusSteps)&&z.statusSteps>0&&numeric(z.chanceScale,1)&&numeric(z.minChance,0,1)&&numeric(z.maxChance,z.minChance,1)&&Array.isArray(z.statuses)&&z.statuses.length>0&&new Set(z.statuses).size===z.statuses.length&&z.statuses.every(k=>['confuse','seal','disrupted','slow','weaken','armorBreak'].includes(k)),'stratagems.'+id+'.zone','八阵异常与概率参数无效');
  }else check(s.zone===undefined,'stratagems.'+id+'.zone','该效果未接入持续区域');
  check(DESIGN_EFFECTS.stratagems.includes(s.effect||id),'stratagems.'+id+'.effect','引擎尚未支持此效果');check(numeric(s.duration),'stratagems.'+id+'.duration','持续时间无效');
  const combination=['allOutAttack','holdForRelief','focusedPlanning','opportunisticAssault','moraleFortification','selflessGuard'].includes(s.effect);
  if(combination){
   const c=s.combination,validPart=(e,benefit)=>{
    if(!e||!Object.keys(e).every(k=>['status','steps','fraction','percent'].includes(k))||!Number.isSafeInteger(e.steps)||e.steps<1||e.steps>24)return false;
    if(!(benefit?['shield','valor','nexus','attackHaste','resolve','ward']:['armorBreak','slow','attackSlow','seal','weaken']).includes(e.status))return false;
    return ['resolve','seal'].includes(e.status)?e.fraction===undefined&&e.percent===undefined:e.status==='ward'?Number.isSafeInteger(e.percent)&&e.percent>0&&e.percent<=80&&e.fraction===undefined:numeric(e.fraction,.01,e.status==='shield'?1:.8)&&e.percent===undefined;
   };
   check(s.side===0&&r?.shape==='circle'&&r.radius===2&&!s.field&&c&&Object.keys(c).every(k=>['benefits','penalties','intentCost','penaltyTarget'].includes(k))&&Array.isArray(c.benefits)&&c.benefits.length>0&&c.benefits.length<=3&&Array.isArray(c.penalties)&&c.penalties.length<=2&&c.benefits.every(e=>validPart(e,true))&&c.penalties.every(e=>validPart(e,false))&&new Set([...c.benefits,...c.penalties].map(e=>e.status)).size===c.benefits.length+c.penalties.length,'stratagems.'+id+'.combination','组合军略状态、范围或参数无效');
   check(s.effect==='moraleFortification'?Number.isSafeInteger(c?.intentCost)&&c.intentCost>0&&c.intentCost<=100&&c.penalties.length===0:c?.intentCost===undefined,'stratagems.'+id+'.combination','组合军略战意消耗无效');
   check(s.effect==='selflessGuard'?r?.anchor==='provider'&&c?.penaltyTarget==='provider'&&c.penalties.length>0:r?.anchor===undefined&&c?.penaltyTarget===undefined,'stratagems.'+id+'.combination','组合军略施放者代价或锚点无效');
   check(c&&s.duration===Math.max(...[...(c.benefits||[]),...(c.penalties||[])].map(e=>e.steps))&&s.cooldown>s.duration,'stratagems.'+id+'.duration','组合军略基准时长或冷却无效');
  }else check(s.combination===undefined,'stratagems.'+id+'.combination','该效果未接入组合军略');
  const maxDuration=combination?Math.min(s.cooldown-1,Math.round(s.duration*(attr?.max||2))):scaledEffect==='duration'?Math.round(s.duration*(attr?.max||2)):scaledEffect==='disciplineDuration'?Math.round(s.disciplineDuration.max*(attr?.max||2)):scaledEffect==='resolve'?Math.round(s.resolve*(attr?.max||2)):s.duration;
  check(Number.isInteger(s.cooldown)&&s.cooldown>0&&s.cooldown>maxDuration,'stratagems.'+id+'.cooldown','军略须有独立冷却且长于最高属性持续时间');
  check(Array.isArray(s.roster)&&s.roster.length>0&&new Set(s.roster).size===s.roster.length&&s.roster.every(id=>exists(tables.officers,id)),'stratagems.'+id+'.roster','军略须有明确人物名单');
  check([0,1,2].includes(s.side),'stratagems.'+id+'.side','军略目标阵营无效');
  if(s.effect==='forceReserve')check(r?.shape==='reserve'&&s.side===0&&s.baseCount===1&&Number.isSafeInteger(s.baseStrength)&&s.baseStrength>0&&s.baseStrength*(attr?.max??2)<=COMBAT.intentCap&&s.maxUses===1&&s.duration===0,'stratagems.'+id,'奇兵出场规则无效');
  if(s.effect==='tacticRefresh')check(r?.shape==='army'&&s.side===0&&numeric(s.baseStrength,.1,.5)&&s.maxUses===1&&s.duration===0,'stratagems.'+id,'战法整备规则无效');
  if(s.effect==='catastrophe')check(r?.shape==='battlefield'&&s.side===2&&s.maxUses===1&&s.duration===0&&s.strikes===8&&s.strikeRadius===2&&s.randomDamage?.min===.75&&s.randomDamage?.max===1.25&&numeric(s.baseStrength,.1,.3),'stratagems.'+id,'雷火范围与随机伤害规则无效');
  if(s.effect!=='catastrophe')check(s.side!==2&&r?.shape!=='battlefield'&&s.strikes===undefined&&s.strikeRadius===undefined&&s.randomDamage===undefined,'stratagems.'+id,'未接入雷火参数');
  if(s.effect!=='forceReserve')check(s.baseCount===undefined,'stratagems.'+id,'未接入额外出场队数');
 }
 for(const [id,t] of Object.entries(tables.traits)){
  if(t.work){const w=t.work,path='traits.'+id+'.work';check(Array.isArray(w.actions)&&w.actions.length>0&&new Set(w.actions).size===w.actions.length&&w.actions.every(k=>tables.domesticActions[k]),path,'未知或重复内政命令');for(const key of Object.keys(w))check(['actions','targets',...WORK_MODIFIERS].includes(key),path,'未接入命令修正 '+key);for(const key of WORK_MODIFIERS)if(w[key]!==undefined)check(numeric(w[key],key==='durationFactor'?.25:key==='capacityMultiplier'||key==='teamMultiplier'?1:0,({durationDays:90,secondaryTargets:3,setbackDays:5,cooperationMultiplier:2,capacityMultiplier:2,teamMultiplier:2,quantity:1.5,duration:2})[key]||1),path,'修正参数越界 '+key);if(w.targets)check(Array.isArray(w.targets)&&w.targets.every(k=>tables.technologies.records.some(r=>r.id===k)),path,'未知研究科技');for(const key of w.actions||[]){const a=tables.domesticActions[key];if(a)check((!t.direction||(a.direction||tables.buildings[a.value]?.direction)===t.direction)&&t.kinds.includes(a.kind),path,'命令方向或种类错配');}}
  if(t.diplomacy){const v=t.diplomacy,path='traits.'+id+'.diplomacy';check(Object.keys(v).every(k=>['directions','rate','feeDiscount'].includes(k))&&Array.isArray(v.directions)&&v.directions.length>0&&new Set(v.directions).size===v.directions.length&&v.directions.every(k=>tables.diplomacy.directions[k])&&numeric(v.rate,2,3)&&(v.feeDiscount===undefined||numeric(v.feeDiscount,0,.5)),path,'外交机制参数无效');}
  if(t.strategic?.effect==='marchFormation')check(t.domain==='movement'&&t.scope==='army'&&['cavalry','water','siege'].includes(t.strategic.route)&&numeric(t.strategic.speed,1,2),'traits.'+id,'行军条件或倍率无效');
  if(t.strategic){const v=t.strategic;check(STRATEGIC_TRAIT_EFFECTS.includes(v.effect),'traits.'+id+'.strategic','战略机制未接入');check(Object.keys(v).every(k=>['effect','days','count','relation','requiredTroops','bonus','capacity','speed','morale','minimum','recovery','chance','damage','actions','garrison','cooperationBonus'].includes(k)||k==='route'&&v.effect==='marchFormation'),'traits.'+id+'.strategic','战略机制字段未接入');for(const [k,n]of Object.entries(v))if(!['effect','actions','route'].includes(k))check(numeric(n,0,10000),'traits.'+id+'.strategic.'+k,'战略机制参数无效');if(v.effect==='treasureDiscovery')check(v.chance===TREASURE_RULES.eyeChance&&JSON.stringify(v.actions)===JSON.stringify(EYE_ACTIONS),'traits.'+id,'眼力命令和概率无效');if(v.effect==='treasureCapture')check(v.chance===TREASURE_RULES.plunderChance&&v.damage===TREASURE_RULES.plunderDamage,'traits.'+id,'夺宝概率和贡献门槛无效');if(v.effect==='farmTroops')check(numeric(v.requiredTroops,1)&&numeric(v.bonus,0,1.5),'traits.'+id,'军屯参数无效');if(v.effect==='seekPeers')check(v.count===2&&v.bonus===30,'traits.'+id,'识才人数或意愿无效');if(v.effect==='secondAudience')check(v.count===2,'traits.'+id,'延揽接洽次数无效');if(v.effect==='dualReturn')check(t.diplomacy?.directions?.length===2&&t.diplomacy.directions.includes('friendship')&&t.diplomacy.directions.includes('negotiation'),'traits.'+id,'折冲须用于交好、交涉');if(v.effect==='referral')check(Number.isInteger(v.count)&&v.count>=1&&v.count<=4&&numeric(v.relation,60,100),'traits.'+id,'举荐参数无效');if(v.effect==='forcedMarch')check(numeric(v.speed,1,2)&&numeric(v.minimum,1,100)&&numeric(v.morale,1,20)&&Number.isInteger(v.recovery)&&v.recovery>0&&v.recovery<=10,'traits.'+id,'急行参数无效');if(v.effect==='lightMarch')check(numeric(v.capacity,.1,1)&&numeric(v.speed,1,2),'traits.'+id,'轻装参数无效');}
  check(['普通','专属'].includes(t.tier),'traits.'+id+'.tier','独立特性只分普通、专属');
  check(!['stats','effects','chance','quantity','recruitDiscount','politicsStats'].some(k=>Object.hasOwn(t,k))&&(t.work||t.clinicIndependent===true||STRATEGIC_TRAIT_EFFECTS.includes(t.strategic?.effect)||t.mechanics?.some(m=>m.effect!=='commandRate'&&m.effect!=='armySpeed')),'traits.'+id,'独立特性须有非纯数值机制');
  if(t.aura){check(id==='formationSupport'&&Object.keys(t.aura).every(k=>['interval','range','healFraction','intent','basePower','politicsScale'].includes(k)),'traits.'+id+'.aura','未实现的光环参数');for(const key of ['interval','range','healFraction','intent','basePower','politicsScale'])check(numeric(t.aura[key],key==='interval'?1:0),'traits.'+id+'.aura.'+key,'光环参数无效');}
  if(t.politicsStats)check(Object.entries(t.politicsStats).every(([key,v])=>['defense','discipline'].includes(key)&&numeric(v)),'traits.'+id+'.politicsStats','政治特性参数无效');
  if(t.mechanics){check(Array.isArray(t.mechanics)&&t.mechanics.length>0,'traits.'+id+'.mechanics','机制不能为空');for(const m of t.mechanics||[]){
   check(TRAIT_EVENTS.includes(m.event)&&TRAIT_EFFECTS.includes(m.effect),'traits.'+id+'.mechanics','未实现的机制事件或处理器');
   check(Object.keys(m).every(k=>['event','effect','troops','roles','interval','range','health','fraction','steps','status','chance','greater','movedWithin','statuses','remedies','steady','multiplier','targets','maxUses','intent','reduction','scale','difference','differenceScale','minChance','maxChance','cap'].includes(k)),'traits.'+id+'.mechanics','未实现的机制字段');
   for(const [key,n]of Object.entries(m))if(!['event','effect','troops','roles','status','greater','statuses','remedies','difference'].includes(key))check(numeric(n),'traits.'+id+'.'+key,'机制参数须为非负数');
   if(m.remedies)check(['armyCleanse','armyRemedy'].includes(m.effect)&&Array.isArray(m.remedies)&&m.remedies.length>0&&new Set(m.remedies).size===m.remedies.length&&m.remedies.every(k=>Object.hasOwn(REMEDIES,k)&&k!=='breakFormation'),'traits.'+id,'特性解控类别无效');
   for(const key of ['chance','minChance','maxChance','health','fraction','cap'])if(m[key]!==undefined)check(numeric(m[key],0,1),'traits.'+id+'.'+key,'机制比例须在0至1之间');
   for(const key of ['steps','interval','maxUses','targets','steady'])if(m[key]!==undefined)check(Number.isSafeInteger(m[key])&&m[key]>0,'traits.'+id+'.'+key,'机制步数或次数须为正整数');
   if(m.greater!==undefined)check(['force','intellect'].includes(m.greater),'traits.'+id,'机制比较属性无效');
   if(m.difference!==undefined)check(['intellect','charm'].includes(m.difference)&&numeric(m.differenceScale)&&numeric(m.minChance,0,1)&&numeric(m.maxChance,m.minChance,1),'traits.'+id,'机制概率差值参数无效');
   if(m.troops)check(Array.isArray(m.troops)&&m.troops.every(k=>exists(tables.troops,k)),'traits.'+id,'未知兵种');
   if(m.roles)check(Array.isArray(m.roles)&&m.roles.every(k=>['leader','advisor'].includes(k)),'traits.'+id,'未知任职');
   if(m.status&&STATUS_DEFINITIONS[m.status])check(t.description.includes(STATUS_DEFINITIONS[m.status].name),'traits.'+id+'.description','须使用正式状态名称 '+m.status);
   if(m.status)check(Object.hasOwn(STATUS_DEFINITIONS,m.status),'traits.'+id,'未知状态');
   if(m.statuses)check(Array.isArray(m.statuses)&&m.statuses.every(k=>Object.hasOwn(STATUS_DEFINITIONS,k)),'traits.'+id,'未知免疫状态');
  }}
  check(ENGINE_TRAIT_IDS.includes(id)||!!t.work||STRATEGIC_TRAIT_EFFECTS.includes(t.strategic?.effect)||t.domain==='command','traits.'+id,'新特技须先接入效果处理器');
 }
 for(const [id,t] of Object.entries(tables.traits))if(t.domain==='command'){
  check(['leader','advisor'].includes(t.role),'traits.'+id+'.role','无效任职');check(t.scope==='army','traits.'+id+'.scope','任职特技必须作用于军团');
  check(t.stats&&Object.keys(t.stats).length>0,'traits.'+id+'.stats','缺少效果');for(const [key,n] of Object.entries(t.stats||{}))check(['attack','defense','discipline','move','range','siege','attackSpeed','martialPower','strategyPower','supportPower'].includes(key)&&numeric(n),'traits.'+id+'.stats.'+key,'无效或负面加成');
 }
 for(const [id,u] of Object.entries(tables.officers)){
  check(u.id===id,'officers.'+id,'记录ID与键不一致');for(const key of ['leadership','force','intellect','politics','charm'])check(numeric(u[key],0,100),'officers.'+id+'.'+key,'须为0～100');
  check(exists(tables.troops,u.type),'officers.'+id+'.type','兵种不存在');for(const type of ['spear','halberd','cavalry','archer','ship'])check(Number.isInteger(u.aptitudes?.[type])&&numeric(u.aptitudes[type],0,3),'officers.'+id+'.aptitudes.'+type,'适性须为0～3');
  const r=u.relations||{};for(const key of ['fatherId','motherId'])if(r[key])check(exists(tables.officers,r[key]),'officers.'+id+'.relations.'+key,'人物不存在');for(const key of ['spouseIds','swornSiblingIds','likedIds','dislikedIds'])ids(r[key],tables.officers,'officers.'+id+'.relations.'+key);
  check(!!tables.bondAssignments?.[id]&&Object.entries(tables.bondAssignments[id]).every(([key,n])=>BOND_IDS.includes(key)&&tables.bonds?.[key]&&Number.isInteger(n)&&n>=1&&n<=3),'bondAssignments.'+id,'羁绊上限须为1～3且引用共享池');
  check(Object.keys(tables.bondAssignments?.[id]||{}).every(key=>tables.bonds[key]?.special==='field'),'bondAssignments.'+id,'只能分配正式在场羁绊');
  const points=Object.values(tables.bondAssignments?.[id]||{});
  check(points.length<=4&&points.filter(n=>n>=2).length<=2&&points.filter(n=>n===3).length<=1,'bondAssignments.'+id,'每人至多四项，两项达到两点，一项达到三点');
  check(exists(tables.assignments,id),'assignments.'+id,'缺少武将能力分配');
 }
 for(const [id,a] of Object.entries(tables.assignments)){
  check(exists(tables.officers,id),'assignments.'+id,'武将不存在');ids(a.traits,tables.traits,'assignments.'+id+'.traits');ids(a.stratagems,tables.stratagems,'assignments.'+id+'.stratagems');
  check(a.traits.length<=1&&a.traits.every(key=>TRAIT_IDS.includes(key)),'assignments.'+id+'.traits','每人至多一项已开放特性');
  check(a.stratagems.length<=1&&a.stratagems.every(key=>STRATAGEM_IDS.includes(key)),'assignments.'+id+'.stratagems','每人至多一项已开放军略');
  if(a.specialTactic)check(TACTIC_IDS.includes(a.specialTactic)&&tables.tactics[a.specialTactic]?.special,'assignments.'+id+'.specialTactic','须引用专属战法');
  for(const key of a.stratagems)if(tables.stratagems[key])check(tables.stratagems[key].roster?.includes(id),'assignments.'+id+'.stratagems','不在军略指定人物名单');
 }
 for(const [list,hints,grants] of [
  [TRAIT_IDS,TRAIT_HINTS,Object.values(tables.assignments).flatMap(a=>a.traits)],
  [STRATAGEM_IDS,STRATAGEM_HINTS,Object.values(tables.assignments).flatMap(a=>a.stratagems)],
  [TACTIC_IDS,TACTIC_HINTS,[...Object.values(tables.assignments).map(a=>a.specialTactic),...['troopPools','intellectPools','supportPools'].flatMap(k=>Object.values(tables[k]).flat())]],
 ]){
  for(const id of list){
   check(grants.includes(id),'abilities.'+id,'一览中的能力须有可获得的来源');
   check(!!hints[id]?.trim(),'abilities.'+id,'缺少简述');
  }
  for(const id of Object.keys(hints))check(list.includes(id),'abilities.'+id,'未开放能力不应出现在简述中');
 }
 for(const name of ['troopPools','intellectPools','supportPools']){
  for(const type of Object.keys(tables.troops))ids(tables[name][type],tables.tactics,name+'.'+type);
  for(const type of Object.keys(tables[name]))check(exists(tables.troops,type),name+'.'+type,'兵种不存在');
 }
 for(const [key,value] of Object.entries(TACTIC_SELECTION_RULES))check(Number.isFinite(value)&&value>=0,'tacticSelection.'+key,'分配参数须为非负数');
 for(const [role,list] of Object.entries(TACTIC_ROLE_GROUPS))ids(list,tables.tactics,'tacticSelection.roles.'+role);
 for(const [id,weights] of Object.entries(TACTIC_STAT_PREFERENCES))check(exists(tables.tactics,id)&&Object.entries(weights).every(([key,n])=>['force','intellect','leadership','politics','charm'].includes(key)&&numeric(n,0,1)),'tacticSelection.preferences.'+id,'战法属性偏好无效');
 for(const type of Object.keys(tables.troops)){
  const weapon=tables.troops[type].equipmentSlot==='siege';
  const slots=['troopPools','intellectPools','supportPools'];
  const all=slots.flatMap((pool,i)=>{
   const ids=tables[pool][type]||[];
   check(ids.length===(weapon?Number(i===0):i===2?0:3)&&ids.every(id=>TACTIC_IDS.includes(id)&&!tables.tactics[id]?.special&&tables.tactics[id]?.category===['force','intellect','politics'][i]),'fixedTactics.'+type,'陆军和舰船须有武智各三招，兵器只附一招');
   return ids;
  });
  const entry=TROOP_TACTIC_REPERTOIRES[type],expected=entry&&[...entry.small,...entry.large];
  check(new Set(all).size===(weapon?1:6)&&expected?.length===all.length&&expected.every(id=>all.includes(id)),'fixedTactics.'+type,'战法须与兵种或装备表一致');
 }
 for(const name of ['cities','demoCities']){
  check(new Set(tables[name].map(c=>c.id)).size===tables[name].length,name,'重复据点ID');
  for(const c of tables[name]){check(typeof c.id==='string'&&c.id.length>0,name,'缺少据点ID');for(const key of ['x','y'])check(numeric(c[key]),name+'.'+c.id+'.'+key,'坐标无效');if(name==='cities')check(c.kind==='city'?['large','small'].includes(c.citySize):c.citySize===undefined,name+'.'+c.id+'.citySize','城池规模须为大城或小城，非城市不得设置');}
 }
 const cityIds=new Set(tables.cities.map(c=>c.id));
 const publicSources=new Set(Object.values(tables.officers).filter(u=>u.sourceKind==='common').map(u=>u.sourceId));
 const factions=new Set([...Object.keys(MAP_SOURCE.forces),...Object.keys(EXTRA_FACTION_DESIGNS)]);
 check(REFERENCE_SCENARIO.people.every(p=>publicSources.has(p.sourceId)),'nationalScenarios.reference','来源只能使用公共人物');
 check(new Set(NATIONAL_SCENARIO_DESIGNS.map(s=>s.id)).size===NATIONAL_SCENARIO_DESIGNS.length,'nationalScenarios','剧本ID重复');
 for(const spec of NATIONAL_SCENARIO_DESIGNS){
  check(['historical','fictional'].includes(spec.kind)&&Number.isInteger(spec.year)&&cityIds.has(spec.capital),'nationalScenarios.'+spec.id,'剧本年代、分类或中心城无效');
  const groups=Object.entries(spec.cityGroups||{}),sources=groups.flatMap(([,ids])=>ids);
  check(new Set(sources).size===sources.length&&sources.every(id=>tables.cities.some(c=>c.sourceId===id&&c.kind==='city')),'nationalScenarios.'+spec.id,'城池归属重复或不存在');
  check([...(spec.factions||[]),...groups.map(([f])=>f).filter(f=>f!=='neutral')].every(f=>factions.has(f)),'nationalScenarios.'+spec.id,'势力不存在');
  check((spec.officerPlacements||[]).every(p=>publicSources.has(p.sourceId)&&cityIds.has(p.cityId)&&factions.has(p.faction)),'nationalScenarios.'+spec.id,'人事引用无效');
 }
 check(Object.entries(ATLAS_SCENARIO_ANCHORS).every(([id,sourceId])=>cityIds.has(id)&&tables.cities.some(c=>c.sourceId===sourceId&&c.kind==='city')),'nationalScenarios.anchors','区域城池引用无效');
 for(const [port,parent] of Object.entries(MAP_SOURCE.portParents))check(cityIds.has(port)&&cityIds.has(parent),'cities.portParents','港口归属引用无效 '+port);
 errors.push(...validateStrategyDesigns(tables));
 return errors;
}
export function assertDesignTables(tables=DESIGN_TABLES){const errors=validateDesignTables(tables);if(errors.length)throw new Error('设计表校验失败：\n'+errors.join('\n'));return tables;}

