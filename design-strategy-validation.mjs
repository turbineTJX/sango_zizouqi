// Validation of currently supported strategic design fields and handlers.
import {strategicAlgorithmProfile} from './strategic-algorithms.mjs';
export function validateStrategyDesigns(t){
 const errors=[],check=(ok,path,msg)=>{if(!ok)errors.push(path+'：'+msg);},num=(v,min=0,max=Infinity)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 const fields=(r,keys,path)=>{if(!r||typeof r!=='object'||Array.isArray(r)){errors.push(path+'：必须为记录');return false;}for(const key of Object.keys(r))check(keys.includes(key),path,'未接入字段 '+key);return true;};
 const economy=t.economy;
 const planning=t.strategicPlanning;
 if(fields(planning,['version','traceLimit','candidateLimit','pairLimit','forceVariants','assemblyDays','switchMargin','peacePressureRatio','preparationTurns','preparationPenalty','uncertaintyPerDay','maximumUncertainty','peacePriority','defensePriority','resourcePriority','victory','opposition','recovery','tempo','temperament','assessment','algorithms','personnel','concentration'],'strategicPlanning')){
  if(fields(planning.concentration,['partialUnits','minimumGapProgress'],'strategicPlanning.concentration')){
   const p=planning.concentration;
   check(Number.isSafeInteger(p.partialUnits)&&num(p.partialUnits,1,6)&&num(p.minimumGapProgress,.05,.5),'strategicPlanning.concentration','分步集结须限制实际队数与最小缺口改善');
  }
  for(const key of ['version','traceLimit','candidateLimit','pairLimit','forceVariants','assemblyDays','preparationTurns'])check(Number.isSafeInteger(planning[key])&&planning[key]>0,'strategicPlanning.'+key,'须为正整数');
  check(planning.pairLimit>=planning.candidateLimit&&planning.pairLimit<=64,'strategicPlanning.pairLimit','边境枚举须覆盖候选且不超过64组');
  for(const key of ['switchMargin','preparationPenalty','uncertaintyPerDay','maximumUncertainty','peacePriority','defensePriority'])check(num(planning[key],0),'strategicPlanning.'+key,'须为非负数');
  check(planning.candidateLimit<=16&&planning.forceVariants<=4&&planning.preparationTurns<=3&&planning.traceLimit<=30,'strategicPlanning','候选、推演或记录超出有限规划上限');
  check(num(planning.peacePressureRatio,.1,3)&&num(planning.resourcePriority,1,2),'strategicPlanning','战略比例无效');
  if(fields(planning.personnel,['frontKeepOfficers','frontGuardUnits','frontGuardTroops','frontMilitaryWeight','rearCivilianWeight','frontDepartureWeight'],'strategicPlanning.personnel')){
   const p=planning.personnel;
   for(const key of ['frontKeepOfficers','frontGuardUnits'])check(Number.isSafeInteger(p[key])&&num(p[key],1,4),'strategicPlanning.personnel.'+key,'前线保留人数须为1至4');
   check(Number.isSafeInteger(p.frontGuardTroops)&&num(p.frontGuardTroops,100,10000),'strategicPlanning.personnel.frontGuardTroops','前线守备人数须为有界整数');
   for(const key of ['frontMilitaryWeight','rearCivilianWeight','frontDepartureWeight'])check(num(p[key],0,1),'strategicPlanning.personnel.'+key,'人才调配权重须为0至1');
  }
  if(fields(planning.temperament,['baseChance','judgmentWeight','politicsWeight','minimumChance','maximumChance','maximumLossShare','ratioRelief','minimumAdvantage','valueTolerance'],'strategicPlanning.temperament')){
   const p=planning.temperament;
   for(const key of ['judgmentWeight','politicsWeight','minimumChance','maximumChance','maximumLossShare'])check(num(p[key],0,1),'strategicPlanning.temperament.'+key,'概率与比例须为0至1');
   check(p.minimumChance>0&&p.maximumChance<1&&p.minimumChance<p.maximumChance&&p.maximumLossShare<=.6,'strategicPlanning.temperament','须保留性格差异及有限风险');
   if(fields(p.baseChance,['1','2','3','4'],'strategicPlanning.temperament.baseChance')){
    check([1,2,3,4].every(k=>num(p.baseChance[k],0,1))&&p.baseChance[1]<=p.baseChance[2]&&p.baseChance[2]<p.baseChance[3]&&p.baseChance[3]<p.baseChance[4],'strategicPlanning.temperament.baseChance','性格冒险概率须依次递增');
   }
   for(const key of ['ratioRelief','minimumAdvantage','valueTolerance'])if(fields(p[key],['cautious','balanced','bold'],'strategicPlanning.temperament.'+key)){
    for(const style of ['cautious','balanced','bold'])check(num(p[key][style],key==='minimumAdvantage'?1:0,key==='ratioRelief'?.5:key==='minimumAdvantage'?2:50),'strategicPlanning.temperament.'+key+'.'+style,'冒险容忍须有界，不能折减实际费用');
   }
  }
  try{if(!planning.algorithms)throw Error();strategicAlgorithmProfile(planning.algorithms);}catch{check(false,'strategicPlanning.algorithms','算法配置无效或实现未注册');}
  if(fields(planning.assessment,['horizonSteps','powerScale','reserveShare','maxSustain','maxControl','damageEffects','healingEffects','protectionEffects','controlEffects'],'strategicPlanning.assessment')){
   const a=planning.assessment;
   check(Number.isSafeInteger(a.horizonSteps)&&num(a.horizonSteps,24,120),'strategicPlanning.assessment.horizonSteps','静态效果预算须为24至120回合');
   check(num(a.powerScale,10,500),'strategicPlanning.assessment.powerScale','战力归一化系数须为10至500');
   for(const key of ['reserveShare','maxSustain','maxControl'])check(num(a[key],0,1),'strategicPlanning.assessment.'+key,'折扣和效果上限须为0至1');
   for(const key of ['damageEffects','healingEffects','protectionEffects','controlEffects']){
    const effects=a[key];check(effects&&typeof effects==='object'&&!Array.isArray(effects)&&Object.keys(effects).length>0,'strategicPlanning.assessment.'+key,'须配置已接入的战法效果预算');
    for(const [effect,value] of Object.entries(effects||{}))check(Object.values(t.tactics).some(s=>s.effect===effect)&&num(value,0,key==='damageEffects'?5:1),'strategicPlanning.assessment.'+key+'.'+effect,'效果须存在且权重须有界');
   }
  }
  if(fields(planning.recovery,['horizonDays','maximumForecastDays','freshIntelligenceDays','maximumAdvantageRelief','minimumAdvantage','bufferLosses','maximumCostRelief'],'strategicPlanning.recovery')){
   const r=planning.recovery;
   for(const key of ['horizonDays','maximumForecastDays','freshIntelligenceDays'])check(Number.isSafeInteger(r[key])&&num(r[key],1,key==='maximumForecastDays'?180:30),'strategicPlanning.recovery.'+key,'补兵预测窗口须有界');
   check(r.maximumForecastDays>=r.horizonDays&&num(r.maximumAdvantageRelief,0,.5)&&num(r.minimumAdvantage,1.2,2)&&num(r.bufferLosses,1,3)&&num(r.maximumCostRelief,1,3),'strategicPlanning.recovery','补兵风险与成本折算须有界');
  }
  if(fields(planning.tempo,['campaignUnits','jointUnits','jointCities','jointFundedCities','maxOperations','columnUnits','campaignAssemblyDays','jointAssemblyDays','executionBufferDays','contactWindowDays','continuationMargin','minimumContinuationAdvantage'],'strategicPlanning.tempo')){
   const p=planning.tempo;for(const k of ['campaignUnits','jointUnits','jointCities','jointFundedCities','maxOperations','columnUnits'])check(Number.isSafeInteger(p[k])&&num(p[k],1,20),'strategicPlanning.tempo.'+k,'军团和准备规模须为有界整数');
   check(p.campaignUnits<p.jointUnits&&p.jointFundedCities<=p.jointCities&&p.maxOperations<=2&&p.columnUnits<=10&&num(p.continuationMargin,0,.25)&&num(p.minimumContinuationAdvantage,1.1,1.5),'strategicPlanning.tempo','持续作战和协同规模须有界');
   for(const k of ['campaignAssemblyDays','jointAssemblyDays','executionBufferDays'])check(Number.isSafeInteger(p[k])&&num(p[k],1,40),'strategicPlanning.tempo.'+k,'集结与执行余量须为有界天数');
   check(Number.isSafeInteger(p.contactWindowDays)&&num(p.contactWindowDays,1,2),'strategicPlanning.tempo','接敌偏差最多两天');
   check(p.campaignAssemblyDays>=planning.assemblyDays&&p.jointAssemblyDays>=p.campaignAssemblyDays,'strategicPlanning.tempo','集结范围须随实际作战容量递增');
  }
  const oppositionKeys=['emergencyPowerPerMan','citySupportShare','fieldSupportShare','cityResponseDays','minimumBattleDays','maxBattleDays','neutralContestDays','staleMarginPerDay','maxStaleMargin','lossFactor'];
  if(fields(planning.opposition,oppositionKeys,'strategicPlanning.opposition')){
   const o=planning.opposition;
   check(num(o.emergencyPowerPerMan,1,2),'strategicPlanning.opposition.emergencyPowerPerMan','估计战力系数须为1至2');
   for(const key of ['citySupportShare','fieldSupportShare','staleMarginPerDay','maxStaleMargin','lossFactor'])check(num(o[key],0,1),'strategicPlanning.opposition.'+key,'比例须为0至1');
   for(const key of ['cityResponseDays','minimumBattleDays','maxBattleDays','neutralContestDays'])check(Number.isSafeInteger(o[key])&&num(o[key],1,20),'strategicPlanning.opposition.'+key,'到达窗口须为1至20天');
   check(o.citySupportShare<=.5&&o.minimumBattleDays<=o.maxBattleDays,'strategicPlanning.opposition','潜在援军须保留至少一半驻军，交战窗口须有界');
  }
  const victoryKeys=['territoryValue','endgameValue','regionalValue','completionValue','eliminationValue','connectionValue','corridorValue','maxCorridors','focusValue','focusSwitchMargin','maxBonus','observedStockShare','observedStockGoldPerPoint','maxObservedStockBonus'];
  if(fields(planning.victory,victoryKeys,'strategicPlanning.victory')){
   check(num(planning.victory.observedStockShare,0,.5)&&num(planning.victory.observedStockGoldPerPoint,50,500)&&num(planning.victory.maxObservedStockBonus,0,140),'strategicPlanning.victory','情报军资收益折算须有界');
   for(const key of victoryKeys)check(num(planning.victory[key],0,500),'strategicPlanning.victory.'+key,'统一战略参数须为0至500');
   check(planning.victory.territoryValue>0&&planning.victory.maxBonus>0&&Number.isSafeInteger(planning.victory.maxCorridors)&&planning.victory.maxCorridors<=8,'strategicPlanning.victory','统一战略收益或方向上限无效');
  }
 }
 const support=t.strategicSupport;
 if(fields(support,['maxMissions','reinforceRatio','guardRatio','maxTravelDays','guardFoodDays','missionDays','minimumCargo','maximumCycles'],'strategicSupport')){
  for(const key of ['maxMissions','maxTravelDays','guardFoodDays','missionDays','maximumCycles'])check(Number.isSafeInteger(support[key])&&support[key]>0,'strategicSupport.'+key,'须为正整数');
  for(const key of ['reinforceRatio','guardRatio'])check(num(support[key],1,3),'strategicSupport.'+key,'优势要求须为1至3');
  check(support.maxMissions<=4&&support.maximumCycles>=2&&support.maximumCycles<=5,'strategicSupport','支援名额或真实往返批次超出范围');
  if(fields(support.minimumCargo,['gold','grain','manpower'],'strategicSupport.minimumCargo'))for(const key of ['gold','grain','manpower'])check(Number.isSafeInteger(support.minimumCargo[key])&&support.minimumCargo[key]>0,'strategicSupport.minimumCargo.'+key,'须为正整数');
 }
 const events=t.cityEvents;
 if(fields(events,['master','disaster','mold','capture'],'cityEvents')){
  let chance=0;
  for(const [kind,action]of Object.entries({master:'master',disaster:'harvest',mold:'store',capture:'imitate'})){
   const e=events[kind],path='cityEvents.'+kind,hazard=['disaster','mold'].includes(kind);
   if(!fields(e,['name','action','days',...(kind==='capture'?[]:['chance']),...(hazard?['minShare','maxShare','limit']:[]),...(kind==='mold'?['fullRiskAt','minimumStock']:[])],path))continue;
   check(e.action===action&&t.domesticActions[action]&&typeof e.name==='string'&&e.name.length>0,path,'事件或对应事务无效');
   check(Number.isSafeInteger(e.days)&&e.days>=t.domesticActions[action]?.days&&e.days<=90,path,'事件期限无效');
   if(kind!=='capture'){check(num(e.chance,0,1),path,'发生概率无效');chance+=e.chance;}
   if(hazard)check(num(e.minShare,0,1)&&num(e.maxShare,e.minShare,1)&&Number.isSafeInteger(e.limit)&&e.limit>0,path,'灾损范围无效');
   if(kind==='mold')check(num(e.fullRiskAt,.01,1)&&Number.isSafeInteger(e.minimumStock)&&e.minimumStock>=0,path,'仓储风险无效');
  }
  check(chance<=1,'cityEvents','城中事件总概率超出范围');
 }
 const incidents=t.domesticIncidents,rules=incidents?.rules;
 if(fields(rules,['triggerChance','adviceChance','adviceGoodFloor','adviceGoodCeiling','workWeight','closeRelation','hostileRelation','hostileChance','closeChanceMultiplier','minimumRewardShare','cityLimit','historyLimit'],'domesticIncidents.rules')){
  for(const key of ['triggerChance','adviceChance','adviceGoodFloor','adviceGoodCeiling','hostileChance','closeChanceMultiplier','minimumRewardShare'])check(num(rules[key],0,1),'domesticIncidents.rules.'+key,'须为有效概率');
  check(num(rules.workWeight,1,10),'domesticIncidents.rules.workWeight','在办事务权重无效');
  check(num(rules.closeRelation,70,100)&&num(rules.hostileRelation,0,20),'domesticIncidents.rules','关系门槛无效');
  check(rules.adviceGoodFloor<rules.adviceGoodCeiling,'domesticIncidents.rules','改任纪事概率区间无效');
  for(const key of ['cityLimit','historyLimit'])check(Number.isSafeInteger(rules[key])&&rules[key]>0,'domesticIncidents.rules.'+key,'须为正整数');
 }
 check(!!incidents?.events&&Object.keys(incidents.events).length>0,'domesticIncidents.events','缺少事件库');
 for(const [id,e]of Object.entries(incidents?.events||{})){
  const path='domesticIncidents.events.'+id;if(!fields(e,['name','directions','kinds','social','story','relationDelta','chance','quantity','progress','description'],path))continue;
  check(typeof e.name==='string'&&typeof e.description==='string'&&!/%/.test(e.description),path,'名称或叙述无效');
  check(num(e.chance,-.5,.5)&&num(e.quantity,.25,2)&&num(e.progress,.25,2),path,'事务效果超出范围');
  check(e.directions===null||Array.isArray(e.directions)&&e.directions.every(d=>t.directions[d]),path,'方向无效');
  check(e.kinds===null||Array.isArray(e.kinds)&&e.kinds.every(k=>Object.values(t.domesticActions).some(a=>a.kind===k)),path,'事务类型无效');
  check([null,'close','hostile'].includes(e.social)&&(e.social?!e.story:!!e.story),path,'社会事件类型无效');
  check(Number.isSafeInteger(e.relationDelta)&&e.relationDelta!==0&&num(e.relationDelta,-20,20),path,'交情变化无效');
  if(e.story&&fields(e.story,['resource','amount','source','building','actor','text'],path+'.story')){
   const v=e.story;check([null,'gold','grain','manpower'].includes(v.resource)&&Number.isSafeInteger(v.amount)&&num(v.amount,-3000,10000)&&(v.resource?v.amount!==0:v.amount===0&&e.kinds!==null)&&(!v.resource||e.directions?.length>0),path,'故事资源效果无效');
   check(v.amount>0?['gift','volunteers'].includes(v.source):v.source===null,path,'故事资源来源无效');
   check([null,'farm','commerce','barracks'].includes(v.building)&&['any','civil','bold'].includes(v.actor)&&typeof v.text==='string'&&v.text.includes('{source}')&&v.text.includes('{other}')&&!/概率|成功率|%/.test(v.text),path,'故事当事人或叙述无效');
  }
 }
 const cap=economy?.capacity;
 if(cap){
  const bonus=cap.granaryBonusByLevel;
  check(Array.isArray(bonus)&&bonus.length>=2&&bonus[0]===0&&bonus[1]===0&&
   bonus.every((n,i)=>Number.isSafeInteger(n)&&(!i||n>=bonus[i-1])),
   'economy.capacity.granaryBonusByLevel','基础与一级额外库容应为零，累计额外库容应为非递减整数');
  check(cap.grainHeadroom<cap.grainBase&&cap.manpowerHeadroom<cap.manpowerMax,'economy.capacity','预留空间须小于基础容量');
  check(cap.escortRoadGrain>cap.roadGrain,'economy.capacity.escortRoadGrain','随军运粮上限须高于普通路段上限');
  check(cap.openingGrainLimit<=cap.grainBase+cap.grainPerGranary&&cap.openingGrainLimit>=economy.opening?.grain?.large,'economy.capacity','开局粮食上限须能容纳大城起始粮且在一级粮仓容量以内');
 }
 for(const [group,keys] of Object.entries({income:['gold','grain','manpower','governorPoliticsDivisor'],capacity:['grainBase','grainPerGranary','manpowerMax','armyFoodDays','roadGrain','escortRoadGrain','openingGrainLimit','grainHeadroom','manpowerHeadroom'],ai:['foodReserveDays','recruitReserveDays','economicWorkersPerDirection','cityTroopTarget','rearUnitTarget','rearTroopTarget']})){
  const row=economy?.[group];if(!fields(row,group==='ai'?[...keys,'offensive']:group==='capacity'?[...keys,'granaryBonusByLevel']:keys,'economy.'+group))continue;
  for(const key of keys){
   const value=row[key],path='economy.'+group+'.'+key;
   if(group==='income'&&key!=='governorPoliticsDivisor'){
    const subKeys={gold:['base','largeBase','richBase','seatGrant','perCommerce'],grain:['base','perFarm'],manpower:['base','perBarracks']}[key];
    if(!fields(value,subKeys,path))continue;
    for(const sub of subKeys)check(num(value[sub],1),path+'.'+sub,'须为正数');
    if(key==='gold'){
     check(Number.isSafeInteger(value.seatGrant),path+'.seatGrant','治所定额须为整数');
     check(value.base<=value.largeBase&&value.largeBase<=value.richBase,path,'府、大城、富庶大城的底税不能倒挂');
    }
   }else check(Number.isSafeInteger(value)&&value>0,path,'须为正整数');
  }
 }
 for(const [group,keys] of Object.entries({value:['gold','grain','manpower'],work:['base','abilityDivisor','managementDiscountBase','constructionSetbackShare','capacityMultiplierMax','preparationIntentMax','preparationShieldMax'],maintenance:['goldPerThousandTroops','woundedGoldFactor'],recruitment:['reserveCost','reserveTargetBase','reserveTargetTroopShare','workAbilityDivisor','workCapacityMultiplier']})){
  const row=economy?.[group];if(fields(row,group==='maintenance'?[...keys,'monthlySalaryByGrade']:keys,'economy.'+group))for(const key of keys)check(num(row[key],['reserveCost','goldPerThousandTroops'].includes(key)?0:Number.EPSILON),'economy.'+group+'.'+key,'参数须为有效非负数，比例及收益须大于零');
 }
 check(num(economy?.maintenance?.woundedGoldFactor,0,1)&&num(economy?.recruitment?.reserveTargetTroopShare,0,1),'economy.maintenance','比例须为0至1');
 check(num(economy?.work?.constructionSetbackShare,Number.EPSILON,1),'economy.work.constructionSetbackShare','工程延期比例须大于0且不超过1');
 check(num(economy?.work?.managementDiscountBase,Number.EPSILON,.5),'economy.work.managementDiscountBase','经营优惠须大于0且不超过共同折扣上限');
 check(Number.isSafeInteger(economy?.work?.capacityMultiplierMax)&&num(economy.work.capacityMultiplierMax,1,5)&&Number.isSafeInteger(economy.work.preparationIntentMax)&&num(economy.work.preparationIntentMax,30,60)&&num(economy.work.preparationShieldMax,.35,.6),'economy.work','强化产能和守城准备须有有限上限');
 const development=economy?.development;
 if(fields(development,['economicBuildings','localLevels','richCities','metropolitanMax','externalLevels','workValueBase','workValuePerLevel','foodForecastSafety','stockSupportDays'],'economy.development')){
  check(Array.isArray(development.economicBuildings)&&development.economicBuildings.slice().sort().join(',')==='barracks,commerce,farm','economy.development.economicBuildings','须为三种生产设施');
  check(Array.isArray(development.richCities)&&new Set(development.richCities).size===development.richCities.length&&development.richCities.every(id=>t.cities.some(c=>c.id===id&&c.kind==='city'&&c.citySize==='large')),'economy.development.richCities','须引用独立的大城');
  for(const key of ['metropolitanMax','workValueBase','workValuePerLevel','stockSupportDays'])check(Number.isSafeInteger(development[key])&&development[key]>0,'economy.development.'+key,'须为正整数');
  if(fields(development.localLevels,['small','large','rich','infrastructure'],'economy.development.localLevels'))for(const [key,v]of Object.entries(development.localLevels))check(Number.isSafeInteger(v)&&v>0&&v<=development.metropolitanMax,'economy.development.localLevels.'+key,'等级须在都市圈上限内');
  if(fields(development.externalLevels,['city','junction','gate','port'],'economy.development.externalLevels'))for(const kind of ['city','junction','gate','port']){const row=development.externalLevels[kind];if(fields(row,['commerce','farm','barracks','other'],'economy.development.externalLevels.'+kind))for(const [key,v]of Object.entries(row))check(Number.isSafeInteger(v)&&v>=0&&v<=development.metropolitanMax,'economy.development.externalLevels.'+kind+'.'+key,'等级须为已接入的非负数');}
  check(num(development.foodForecastSafety,Number.EPSILON,1),'economy.development.foodForecastSafety','预计口粮需保留安全余量');
 }
 const offensive=economy?.ai?.offensive,path='economy.ai.offensive';
 if(fields(offensive,['maxWoundedShare','homeFoodDays','styles','lossFactor','lossPerPoint','grainPerPoint','goldPerPoint','dayCost','workPerPoint','maxEstimateError','judgmentLeadershipWeight','counterattackWeight','objectiveValues','securityPowerPerPoint','securityValueCap'],path)){
  for(const key of ['homeFoodDays','lossPerPoint','goldPerPoint','workPerPoint','securityPowerPerPoint','securityValueCap'])check(Number.isSafeInteger(offensive[key])&&offensive[key]>0,path+'.'+key,'须为正整数');
  for(const key of ['grainPerPoint','dayCost'])check(num(offensive[key],.001,1000000),path+'.'+key,'评分费率须为有界正数');
  for(const key of ['lossFactor','maxEstimateError','judgmentLeadershipWeight','counterattackWeight'])check(num(offensive[key],0,1),path+'.'+key,'比例须为0至1');
  if(fields(offensive.objectiveValues,['city','gate','port'],path+'.objectiveValues'))for(const key of ['city','gate','port'])check(num(offensive.objectiveValues[key],1),path+'.objectiveValues.'+key,'须为正数');
  check(num(offensive.maxWoundedShare,0,1),path+'.maxWoundedShare','伤兵比例须为0至1');
  if(fields(offensive.styles,['bold','balanced','cautious'],path+'.styles'))for(const name of ['bold','balanced','cautious']){
   const row=offensive.styles[name];if(fields(row,['minimumValue','economicWeight','militaryWeight','ratio','reserve','patience'],path+'.styles.'+name)){check(num(row.minimumValue),path+'.styles.'+name+'.minimumValue','须为非负数');for(const key of ['economicWeight','militaryWeight'])check(num(row[key],.1,3),path+'.styles.'+name+'.'+key,'倾向权重须为0.1至3');check(num(row.ratio,1,3)&&num(row.reserve,0,1)&&Number.isSafeInteger(row.patience)&&row.patience>0,path+'.styles.'+name,'优势、守备或计划期限无效');}
  }
 }
 const modes={restore:'quantity',build:'progress',research:'quantity',cash:'quantity',grain:'quantity',effect:'quantity',discount:'quantity',recruit:'quantity',heal:'quantity',repair:'quantity',prepare:'quantity',trade:'chance',rescue:'chance',explore:'chance',hire:'chance',persuade:'chance',disaffect:'chance',reassure:'chance'};
 for(const id of Object.keys(t.directions))check(['leadership','force','intellect','politics','charm'].includes(t.directionStats?.[id]),'directionStats.'+id,'方向须指定唯一主属性');
 check(new Set(Object.values(t.directionStats||{})).size===5,'directionStats','六方向须覆盖五种属性');
 const buildingIds=['commerce','farm','granary','workshop','barracks','clinic','drill','walls','hall','arrowTower','musicStage','aidCamp'];
 for(const id of ['commerce','agriculture','technology','military','martial','talent'])check(typeof t.directions[id]==='string'&&t.directions[id].length>0,'directions.'+id,'缺少内政方向名称');
 for(const id of Object.keys(t.directions))check(['commerce','agriculture','technology','military','martial','talent'].includes(id),'directions.'+id,'新增内政方向须先接入流程');
 for(const id of buildingIds)check(!!t.buildings[id],'buildings.'+id,'缺少已有建筑');
 for(const [id,b] of Object.entries(t.buildings)){
  const path='buildings.'+id;if(!fields(b,['name','direction','cost','days','description','projectName','projectDescription','durability','technology','maximumLevel','combat'],path))continue;
  check(buildingIds.includes(id),path,'新建筑须先接入城市状态与效果');
  if(['arrowTower','musicStage','aidCamp'].includes(id)){
   check(t.technologies.records.some(r=>r.id===b.technology)&&b.maximumLevel===3,path,'战场设施解锁或等级上限无效');
   const expected={arrowTower:'shoot',musicStage:'intent',aidCamp:'heal'}[id],r=b.combat;
   if(fields(r,['effect','range','interval',...(expected==='shoot'?['power','powerPerLevel']:expected==='intent'?['intentPerLevel']:['healPerLevel'])],path+'.combat')){
    check(r.effect===expected&&Number.isSafeInteger(r.range)&&num(r.range,1,5)&&Number.isSafeInteger(r.interval)&&num(r.interval,1,30),path,'战场设施范围或间隔无效');
    if(expected==='shoot')check(num(r.power,1,500)&&num(r.powerPerLevel,0,200),path,'箭塔威力无效');
    if(expected==='intent')check(Number.isSafeInteger(r.intentPerLevel)&&num(r.intentPerLevel,1,5),path,'军乐台战意无效');
    if(expected==='heal')check(num(r.healPerLevel,Number.EPSILON,.02),path,'救护营救治比例无效');
   }
  }else check(b.technology===undefined&&b.combat===undefined&&b.maximumLevel===undefined,path,'普通设施不支持战场效果字段');
  for(const k of ['name','description','projectName','projectDescription'])check(typeof b[k]==='string'&&b[k].length>0,path+'.'+k,'文本不能为空');
  check(Number.isSafeInteger(b.durability)&&b.durability>0&&b.durability<=100000,'buildings.'+id+'.durability','每级耐久须为正整数');
  check(Object.hasOwn(t.directions,b.direction),path+'.direction','未知内政方向');check(num(b.cost)&&Number.isInteger(b.cost),path+'.cost','费用须为非负整数');check(num(b.days,1)&&Number.isInteger(b.days),path+'.days','工期须为正整数天');
 }
 for(const [id,a] of Object.entries(t.domesticActions)){
  const path='domesticActions.'+id;if(!fields(a,['name','direction','cost','days','kind','value','reserveValue','stat','cooperation','power','risk','opportunity'],path))continue;
  check(Object.hasOwn(modes,a.kind),path+'.kind','未实现的内政动作类型');check(a.cooperation===modes[a.kind],path+'.cooperation','协作方式与当前处理器不符');
  check(['leadership','force','intellect','politics','charm'].includes(a.stat),path+'.stat','须指定一个有效主属性');
  const direction=a.kind==='build'?t.buildings[a.value]?.direction:a.direction;
  check(t.directionStats?.[direction]===a.stat,path+'.stat','同方向全部事务必须使用该方向唯一主属性');
  if(a.kind==='build'){
   check(!!t.buildings[a.value],path+'.value','引用不存在的建筑');
   for(const key of ['name','direction','cost','days'])check(!Object.hasOwn(a,key),path+'.'+key,'建设动作须从建筑表读取，不能重复定义');
  }else{
   check(typeof a.name==='string'&&a.name.length>0,path+'.name','名称不能为空');check(Object.hasOwn(t.directions,a.direction),path+'.direction','未知内政方向');
   check(num(a.cost)&&Number.isInteger(a.cost),path+'.cost','费用须为非负整数');check(num(a.days,1)&&Number.isInteger(a.days),path+'.days','工期须为正整数天');
  }
  const targets={restore:['markets','fields','displaced','disorder'],effect:['gold','grain'],discount:['commerce','military'],trade:['sell','buy'],rescue:['disaster','mold'],prepare:['intent','shield']};
  if(targets[a.kind])check(targets[a.kind].includes(a.value),path+'.value','处理器不支持此目标');
  else if(a.kind!=='build')check(num(a.value),path+'.value','效果参数须为非负数');
  if(['effect','prepare','restore'].includes(a.kind))check(num(a.power),path+'.power','缺少有效效果强度');
  if(a.risk!==undefined)check(num(a.risk,0,1),path+'.risk','风险须为0～1');
  if(a.kind==='recruit')check(Number.isSafeInteger(a.reserveValue)&&a.reserveValue>0,path+'.reserveValue','征集预备兵须有正整数产出');
  else check(a.reserveValue===undefined,path+'.reserveValue','该命令不支持征集兵源');
  if(a.opportunity!==undefined)check(['master','capture'].includes(a.opportunity),path+'.opportunity','未接入此机会事件');
 }
 for(const [key,cities] of [['roads',t.cities],['demoRoads',t.demoCities]]){
  const roads=t[key],ids=new Set(cities.map(c=>c.id)),seen=new Set(),links=new Map(cities.map(c=>[c.id,[]]));
  check(Array.isArray(roads),key,'道路须为连接数组');if(!Array.isArray(roads))continue;
  for(const [i,edge] of roads.entries()){
   const path=key+'.'+i;check(Array.isArray(edge)&&edge.length===2,path,'道路须恰好连接两个据点');if(!Array.isArray(edge)||edge.length!==2)continue;
   const [a,b]=edge;check(ids.has(a)&&ids.has(b),path,'道路引用不存在的据点 '+a+' / '+b);check(a!==b,path,'道路不能连接自身');
   const pair=[a,b].sort().join('|');check(!seen.has(pair),path,'重复的双向道路');seen.add(pair);
   if(ids.has(a)&&ids.has(b)){links.get(a).push(b);links.get(b).push(a);}
  }
  const visited=new Set(),queue=cities.length?[cities[0].id]:[];while(queue.length){const id=queue.shift();if(visited.has(id))continue;visited.add(id);queue.push(...links.get(id).filter(x=>!visited.has(x)));}
  check(visited.size===cities.length,key,'地图不连通：'+cities.filter(c=>!visited.has(c.id)).map(c=>c.id).join('、'));
 }
 const network=t.roadNetwork;
 if(fields(network,['trailCost','bypasses','nodeNames','nodePositions','geography','crossings','historical'],'roadNetwork')){
  const geo=network.geography,edgeKey=e=>[...e].sort().join(':');
  if(fields(geo,['remove','add','terrain','paths'],'roadNetwork.geography')){
   check(Array.isArray(geo.paths),'roadNetwork.geography.paths','岸路须为具名道路的折点数组');
   const paths=new Set();for(const path of geo.paths||[]){
    if(!fields(path,['source','points','reason'],'roadNetwork.geography.paths'))continue;
    const valid=Array.isArray(path.source)&&path.source.length===2&&path.source[0]!==path.source[1]&&path.source.every(id=>t.cities.some(c=>c.id===id)),key=valid?edgeKey(path.source):'';
    check(valid&&t.roads.some(e=>edgeKey(e)===key)&&!paths.has(key),'roadNetwork.geography.paths','岸路必须引用唯一的真实道路');paths.add(key);
    check(Array.isArray(path.points)&&path.points.length>0&&path.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>num(x,0,1515)))&&typeof path.reason==='string'&&path.reason.length>0,'roadNetwork.geography.paths','岸路须有有限的底图折点和绕行依据');
   }
   for(const kind of ['remove','add']){
    check(Array.isArray(geo[kind]),'roadNetwork.geography.'+kind,'地理连接须为道路数组');
    const seen=new Set();
    for(const edge of geo[kind]||[]){const valid=Array.isArray(edge)&&edge.length===2&&edge[0]!==edge[1]&&edge.every(id=>t.cities.some(c=>c.id===id)),key=valid?edgeKey(edge):'';
     check(valid&&!seen.has(key),'roadNetwork.geography.'+kind,'地理道路引用无效或重复');seen.add(key);
     check(kind==='add'?t.roads.some(e=>edgeKey(e)===key):!t.roads.some(e=>edgeKey(e)===key),'roadNetwork.geography.'+kind,'道路必须实际落实地理增删');
    }
   }
   for(const [key,terrain] of Object.entries(geo.terrain||{})){
    const edge=t.roads.find(e=>edgeKey(e)===key);
    check(['land','mountain','water'].includes(terrain)&&!!edge,'roadNetwork.geography.terrain.'+key,'地理路段须存在且地形有效');
    check(terrain!=='water'||edge?.every(id=>t.cities.some(c=>c.id===id&&c.kind==='port')),'roadNetwork.geography.terrain.'+key,'水路必须在两个真实港口之间，上下船不能绕过港口');
   }
  }
  check(num(network.trailCost,1),'roadNetwork.trailCost','小路代价须不低于官道');
  const h=network.historical,allPlaceIds=new Set([...t.cities.map(c=>c.id),...Object.keys(network.nodeNames||{}).map(k=>'junction:'+k)]);
  if(fields(h,['version','sources','corridors','retainedBypasses','prefecturePositions','restore','remove','reconnect'],'roadNetwork.historical')){
   check(Number.isSafeInteger(h.version)&&h.version>0,'roadNetwork.historical','历史路网须有有效版本');
   const references=h.sources&&typeof h.sources==='object'&&!Array.isArray(h.sources)?h.sources:{};
   check(Object.keys(references).length>0,'roadNetwork.historical.sources','历史通道须登记来源');
   for(const [id,r] of Object.entries(references))if(fields(r,['title','url','basis'],'roadNetwork.historical.sources.'+id))check(typeof r.title==='string'&&r.title.length>0&&typeof r.basis==='string'&&r.basis.length>0&&/^https:\/\//.test(r.url),'roadNetwork.historical.sources.'+id,'史料须有标题、链接及具体依据');
   const cited=ids=>Array.isArray(ids)&&ids.length>0&&ids.every(id=>references[id]);
   check(Array.isArray(h.corridors)&&h.corridors.length>0,'roadNetwork.historical.corridors','须有历史主干通道');
   const corridorIds=new Set();
   for(const c of Array.isArray(h.corridors)?h.corridors:[]){
    if(!fields(c,['id','name','through','sources','adaptation'],'roadNetwork.historical.corridors'))continue;
    check(typeof c.id==='string'&&!corridorIds.has(c.id)&&typeof c.name==='string'&&c.name.length>0&&Array.isArray(c.through)&&c.through.length>=2&&c.through.every(id=>allPlaceIds.has(id))&&cited(c.sources)&&typeof c.adaptation==='string'&&c.adaptation.length>0,'roadNetwork.historical.corridors','历史通道须有唯一编号、真实地点、出处及适配说明');corridorIds.add(c.id);
   }
   check(Array.isArray(h.retainedBypasses)&&JSON.stringify(h.retainedBypasses)===JSON.stringify(network.bypasses),'roadNetwork.historical.retainedBypasses','横向接路须与已登记的历史区域通道一致');
   for(const [key,pos] of Object.entries(h.prefecturePositions||{}))check(network.nodeNames?.[key]&&Array.isArray(pos)&&pos.length===2&&pos.every(x=>num(x,0,1024))&&JSON.stringify(pos)===JSON.stringify(network.nodePositions[key]),'roadNetwork.historical.prefecturePositions','具名府位置须与主路网一致');
   for(const kind of ['restore','remove']){
    check(Array.isArray(h[kind]),'roadNetwork.historical.'+kind,'道路调整须为明确地点对');
    const links=new Set();for(const e of Array.isArray(h[kind])?h[kind]:[]){const valid=Array.isArray(e)&&e.length===2&&e[0]!==e[1]&&e.every(id=>allPlaceIds.has(id)),id=valid?[...e].sort().join('|'):null;check(valid&&!links.has(id),'roadNetwork.historical.'+kind,'道路调整须引用唯一实际地点对');links.add(id);}
   }
   check(Array.isArray(h.reconnect),'roadNetwork.historical.reconnect','历史接路须配置行程和地形');
   for(const r of Array.isArray(h.reconnect)?h.reconnect:[]){if(!fields(r,['from','to','distance','terrain','sources','reason'],'roadNetwork.historical.reconnect'))continue;check(r.from!==r.to&&[r.from,r.to].every(id=>allPlaceIds.has(id))&&num(r.distance,Number.EPSILON)&&['land','mountain'].includes(r.terrain)&&cited(r.sources)&&typeof r.reason==='string'&&r.reason.length>0,'roadNetwork.historical.reconnect','接路须为具名陆路，保留实际行程及历史依据');}
  }
  check(Array.isArray(network.bypasses),'roadNetwork.bypasses','须为三据点数组');
  const expectedNames=new Set(Object.keys(network.nodePositions||{}));
  for(const key of expectedNames){const ids=key.split(':'),p=network.nodePositions[key];check(ids.length===2&&ids.every(id=>t.cities.some(c=>c.id===id&&c.kind==='city'))&&t.roads.some(e=>[...e].sort().join(':')===key),'roadNetwork.nodePositions.'+key,'节点必须位于已有城市陆路');check(Array.isArray(p)&&p.length===2&&p.every(n=>num(n,0,1024)),'roadNetwork.nodePositions.'+key,'节点坐标必须在地图内');}
  check(network.nodeNames&&typeof network.nodeNames==='object','roadNetwork.nodeNames','须配置节点地名');
  for(const key of expectedNames)check(typeof network.nodeNames?.[key]==='string'&&/^[\p{Script=Han}]{1,5}$/u.test(network.nodeNames[key]),'roadNetwork.nodeNames.'+key,'节点须使用附近地名');
  for(const key of Object.keys(network.nodeNames||{}))check(expectedNames.has(key),'roadNetwork.nodeNames.'+key,'地名未对应实际节点');
  check(new Set(Object.values(network.nodeNames||{})).size===expectedNames.size,'roadNetwork.nodeNames','节点地名须完整且不重复');
  check(Array.isArray(network.crossings),'roadNetwork.crossings','交点须为具名府数组');
  const crossingIds=new Set(),placeIds=new Set([...t.cities.map(c=>c.id),...Object.keys(network.nodeNames||{}).map(k=>'junction:'+k)]);
  const sourceEdges=new Set(t.roads.filter(e=>!expectedNames.has([...e].sort().join(':'))).map(e=>[...e].sort().join('|')));
  for(const name of expectedNames){const [a,b]=name.split(':'),id='junction:'+name;sourceEdges.add([a,id].sort().join('|'));sourceEdges.add([id,b].sort().join('|'));}
  for(const [c,a,b] of network.bypasses||[])sourceEdges.add(['junction:'+([c,a].sort().join(':')),'junction:'+([c,b].sort().join(':'))].sort().join('|'));
  for(const [i,n] of (network.crossings||[]).entries()){
   const path='roadNetwork.crossings.'+i;
   if(!fields(n,['id','name','x','y','province','roads'],path))continue;
   check(typeof n.id==='string'&&n.id.startsWith('junction:')&&!crossingIds.has(n.id),path,'府编号须唯一');crossingIds.add(n.id);
   check(typeof n.name==='string'&&/^[\p{Script=Han}]{1,8}$/u.test(n.name)&&num(n.x,0,1024)&&num(n.y,0,1024)&&typeof n.province==='string',path,'府须有地名、州与地图内坐标');
   check(Array.isArray(n.roads)&&n.roads.length>0,path,'交点须连接实际道路');
   const refs=new Set();
   for(const r of Array.isArray(n.roads)?n.roads:[]){
    if(!fields(r,['source','at'],path+'.roads'))continue;
    const valid=Array.isArray(r.source)&&r.source.length===2&&r.source[0]<r.source[1]&&r.source.every(id=>placeIds.has(id));
    const reference=Array.isArray(r.source)?r.source.join('|'):null;
    check(valid&&sourceEdges.has(reference)&&num(r.at,Number.EPSILON,1-Number.EPSILON)&&!refs.has(reference),path,'交点须引用唯一有效陆路及内部分段位置');refs.add(reference);
    check(!valid||!r.source.every(id=>t.cities.some(c=>c.id===id&&c.kind==='port')),path,'水路只能连接港口，不能添加府');
   }
  }
  const seen=new Set();
  for(const [i,row] of (network.bypasses||[]).entries()){
   const path='roadNetwork.bypasses.'+i;
   check(Array.isArray(row)&&row.length===3&&new Set(row).size===3,path,'须指定中心据点及两个不同方向');
   if(!Array.isArray(row)||row.length!==3)continue;
   check(row.every(id=>t.cities.some(c=>c.id===id&&c.kind==='city')),path,'仅允许陆上城市，不得横跨关隘港口');
   const [center,...ends]=row;
   check(ends.every(id=>t.roads.some(([a,b])=>a===center&&b===id||b===center&&a===id)),path,'引用的官道不存在');
   check(ends.every(id=>expectedNames.has([center,id].sort().join(':'))),path,'小路端点须配置府节点');
   const key=center+':'+ends.sort().join(':');check(!seen.has(key),path,'重复小路');seen.add(key);
  }
 }
 const m=t.movement;if(!fields(m,['distance','roadVariants','portCostFactors','army','personnel','vision','scouting'],'movement'))return errors;
 const portLinks=new Set(t.roads.filter(e=>e.some(id=>t.cities.some(c=>c.id===id&&c.kind==='port'))).map(e=>[...e].sort().join(':')));
 check(!!m.portCostFactors&&typeof m.portCostFactors==='object'&&!Array.isArray(m.portCostFactors),'movement.portCostFactors','须为港口路段倍率表');
 for(const [key,factor] of Object.entries(m.portCostFactors||{})){
  check(portLinks.has(key)&&num(factor,Number.EPSILON,1),'movement.portCostFactors.'+key,'须为连接港口的实际路段，倍率大于0且不超过1');
 }
 if(fields(m.scouting,['speed','daysPerFee','goldPerFee','minimumDays','baseMaximumDays','intellectExtension','randomSpread'],'movement.scouting')){check(num(m.scouting.speed,Number.EPSILON),'movement.scouting.speed','斥候每日行程须大于0');check(Number.isSafeInteger(m.scouting.daysPerFee)&&m.scouting.daysPerFee>0,'movement.scouting.daysPerFee','侦察计费天数须为正整数');for(const key of ['goldPerFee','minimumDays','baseMaximumDays','intellectExtension','randomSpread'])check(Number.isSafeInteger(m.scouting[key])&&m.scouting[key]>=0,'movement.scouting.'+key,'须为非负整数');check(m.scouting.minimumDays>=1&&m.scouting.baseMaximumDays>=m.scouting.minimumDays,'movement.scouting','持续天数范围无效');}
 if(fields(m.vision,['city','army','armyIntellectPerPoint','cityDetailFactor','scout','scoutTrail','unknownDefense','unknownGateHp'],'movement.vision')){
  for(const key of ['city','army','scout','unknownDefense','unknownGateHp'])check(num(m.vision[key],Number.EPSILON),'movement.vision.'+key,'须大于0');
  check(num(m.vision.cityDetailFactor,Number.EPSILON,1),'movement.vision.cityDetailFactor','城内情报距离比例须大于0且不超过1');
  check(num(m.vision.scoutTrail,Number.EPSILON,m.vision.scout),'movement.vision.scoutTrail','沿途视野须大于0且不超过斥候当前视野');
  check(num(m.vision.armyIntellectPerPoint,Number.EPSILON),'movement.vision.armyIntellectPerPoint','军团智力视野系数须大于0');
 }
 if(fields(m.distance,['minimum','coordinateScale'],'movement.distance'))for(const key of ['minimum','coordinateScale'])check(num(m.distance[key],Number.EPSILON),'movement.distance.'+key,'须大于0');
 if(fields(m.roadVariants,['main'],'movement.roadVariants'))for(const id of ['main']){
  const r=m.roadVariants[id],path='movement.roadVariants.'+id;if(!fields(r,['offset','names','costFactors'],path))continue;
  check(num(r.offset,-Infinity),path+'.offset','曲线偏移须为有限数');
  for(const part of ['names','costFactors'])if(fields(r[part],['land','mountain','water'],path+'.'+part))for(const terrain of ['land','mountain','water'])check(part==='names'?typeof r[part][terrain]==='string'&&r[part][terrain].length>0:num(r[part][terrain],Number.EPSILON),path+'.'+part+'.'+terrain,'无效道路名称或代价系数');
 }
 if(fields(m.army,['landSpeedFactor','speedByTroop','command','morale','hunger'],'movement.army')){
  check(num(m.army.landSpeedFactor,Number.EPSILON,1),'movement.army.landSpeedFactor','陆路军团速度倍率须大于0且不超过1');
  if(fields(m.army.speedByTroop,Object.keys(t.troops),'movement.army.speedByTroop'))for(const id of Object.keys(t.troops))check(num(m.army.speedByTroop[id],Number.EPSILON),'movement.army.speedByTroop.'+id,'兵种行军速度须大于0');
  for(const key of ['command','morale'])if(fields(m.army[key],['base','perPoint'],'movement.army.'+key))for(const field of ['base','perPoint'])check(num(m.army[key][field]),'movement.army.'+key+'.'+field,'系数须为非负数');
  check(Array.isArray(m.army.hunger),'movement.army.hunger','缺粮规则须为数组');let previous=Infinity;
  for(const r of m.army.hunger||[]){if(!fields(r,['minimum','inclusive','penalty'],'movement.army.hunger'))continue;check(num(r.minimum)&&r.minimum<previous,'movement.army.hunger','阈值须非负且严格降序');previous=r.minimum;check(typeof r.inclusive==='boolean'&&num(r.penalty,0,.99),'movement.army.hunger','无效边界或减速比例');}
 }
 if(fields(m.personnel,['light','transport'],'movement.personnel')){
  check(num(m.personnel.light,Number.EPSILON),'movement.personnel.light','速度须大于0');
  const r=m.personnel.transport;
  if(fields(r,['armySpeedFactor','troop','ship','leadership','morale'],'movement.personnel.transport')){
   check(num(r.armySpeedFactor,Number.EPSILON),'movement.personnel.transport.armySpeedFactor','倍率须大于0');
   check(!!m.army.speedByTroop[r.troop]&&!!m.army.speedByTroop[r.ship],'movement.personnel.transport','运输基准须为现有兵种与船只');
   for(const key of ['leadership','morale'])check(num(r[key],0,100),'movement.personnel.transport.'+key,'基准属性须为0至100');
  }
 }
 return errors;
}
