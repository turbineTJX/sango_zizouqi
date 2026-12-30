// Shared by human-controlled and AI-controlled factions.
export const DIPLOMACY_RULES=Object.freeze({version:3,reviewDays:10,offerDays:20,goldReserve:500,grainReserve:2000,manpowerReserve:1000,feeBudget:600,dailyFare:5,gift:150,giftGain:10,grainBatch:3000,grainPrice:.18,manpowerPrice:.3,loanAmount:500,loanFee:.1,loanDays:60,lightSpeed:70,cargoSpeed:100,captiveSpeed:50,aiMinimumScore:0,aiAssignmentScore:15,aiMaxDiplomats:2,renewalLeadDays:25,contractGraceDays:90,militaryServiceDays:30,alliedServiceDays:90,militaryBaseDuration:90,militaryGraceDays:20,maximumDuration:360});
export const DIPLOMACY_AI=Object.freeze({routeDayCost:.8,occupationCost:12,activeWorkCost:25,grainLowValue:.65,grainHighValue:2.5,scarceGoldValue:1.35,scarceGoldThreshold:1000,giftBenefit:1.2,loanDiscountDays:600,peaceBaseValue:120,pressurePeaceValue:500,cessionPressureRatio:1.5,cessionPeaceValuePerTroop:.3,cityBaseValue:10000,smallCityBaseValue:4000,cityConnectionValue:3000,superiorityRatio:1.6,peaceOpportunityCost:250,allianceEnemyValue:550,allianceOtherValue:100,aidValuePerTroop:.15,aidCostPerTroop:.08,sharedEnemyPerTroop:.09,aidDayCost:20,alliedDayCost:4,creditFloor:.4,judgmentError:.12,abilityPerPoint:.05,feePerPoint:.03,workPerDay:1,cautiousPeaceWeight:1.2,boldPeaceWeight:.85});
// Only known, occupied main cities count. Funding is paid from the larger partner's own seat.
export const BALANCE_TERMS=Object.freeze({
 leaderShare:.4,minimumLead:2,subsidy:400,pledgeDays:90,interval:180,retryDays:90,
 reserveAfterGrant:1000,armisticeDays:30,indemnity:300,armisticeInterval:120
});
// Settlement is paid to demobilised households, never credited back to a treasury.
export const SUBMISSION_TERMS=Object.freeze({
 maxSeats:8,maximumShare:1/6,minimumLead:3,minimumActive:1.5,minimumForce:2.5,reserveWeight:.4,
 refuseInitiative:70,firmTemperament:60,firmInitiative:45,firmAttachment:70,
 lastSeatLead:5,lastSeatActive:2,lastSeatForce:4,
 baseGold:900,seatGold:650,outpostGold:150,demobilize:.35,
 successionDays:120,lossDays:60,retryDays:120,integrationDays:240,
 minimumThreat:.55,acceptScore:65
});
export const DIPLOMACY_CITY_EXCHANGE=Object.freeze({minimumMainCities:2,minimumConnectionGain:1});
export const ENVOY_TERMS=Object.freeze({shortPeace:30,longPeace:60,grainLot:100,minimumGrain:500,giftLimit:2});
export const DIPLOMACY_WORK=Object.freeze({resource:{days:5,fee:100},prisoner:{days:6,fee:150},peace:{days:6,fee:150},nonaggression:{days:8,fee:200},trade:{days:8,fee:200},military:{days:8,fee:200},submission:{days:10,fee:300},city:{days:30,fee:300},alliance:{days:10,fee:300}});
export const DIPLOMACY_DIRECTIONS=Object.freeze({friendship:{name:'交好',stat:'charm',days:5,fee:100},commerce:{name:'通商',stat:'politics',days:5,fee:100},negotiation:{name:'交涉',stat:'intellect',days:6,fee:150}});
export const DIPLOMACY_GOALS=Object.freeze({auto:'自主判断',friendship:'改善关系',buyGrain:'补充粮食',sellGrain:'补充军费',manpower:'补充预备兵',funding:'筹措借款',prisoners:'救回人才',peace:'减少战线',submission:'势力劝降',contain:'相约限援',balance:'合纵助饷',alliance:'联合抗敌',aid:'争取援军',border:'调整边境',trade:'建立通商',intelligence:'互通情报',renew:'维持条约',withdraw:'协调撤军',terminate:'结束合作'});
export const DIPLOMACY_ACTIONS=Object.freeze({gold:'划付金',grain:'交付粮',manpower:'移交预备兵',city:'移交城池',submission:'举境归附',prisoner:'释放俘虏',intelligence:'提供情报',peace:'结束战争',nonaggression:'互不侵犯',alliance:'建立同盟',trade:'开放经贸额度',restrictAid:'限制军事支持',terminate:'终止约定',envoyPass:'使臣通行',tradePass:'商队通行',militaryPass:'军团借道',station:'准许驻军',supply:'取用补给',declare:'宣战',deploy:'派遣军团',withdraw:'撤出军团',spoils:'战果归属'});
export const DIPLOMACY_STAT_NAMES=Object.freeze({charm:'魅力',politics:'政治',intellect:'智力'});
// Relation requirements are shared by the faction matrix and negotiations.
export const DIPLOMACY_RELATION_TIERS=Object.freeze([
 Object.freeze({minimum:0,multiplier:1.5}),Object.freeze({minimum:40,multiplier:1.2}),
 Object.freeze({minimum:60,multiplier:1.1}),Object.freeze({minimum:80,multiplier:1})
]);
export const DIPLOMACY_RELATION_ACTIONS=Object.freeze({
 friendship:{name:'赠礼',minimum:0},peace:{name:'停战',minimum:0},submission:{name:'劝降',minimum:0},
 prisoners:{name:'赎俘',minimum:0},exchange:{name:'换俘',minimum:40},
 buyGrain:{name:'购粮',minimum:30},sellGrain:{name:'售粮',minimum:30},
 manpower:{name:'预备兵',minimum:40},trade:{name:'通商',minimum:50},
 funding:{name:'借款',minimum:50},intelligence:{name:'情报',minimum:50},
 contain:{name:'限援',minimum:0},balance:{name:'合纵',minimum:0},alliance:{name:'同盟',minimum:60},aid:{name:'援军',minimum:70},
 border:{name:'换城',minimum:0},renew:{name:'续约',minimum:0},
 withdraw:{name:'撤军',minimum:0},terminate:{name:'解约',minimum:0}
});

// [first faction, second faction, relation, state, duration]. Omitted state is unbound neutrality.
export const OPENING_RELATIONS=Object.freeze({
 // Temporary arrangements for the coalition opening. The duration is a
 // scenario balance choice. Expiry and early termination use normal rules.
 'coalition-190':[
  ['cao','yuan',62],['force-2','force-12',55],['force-3','force-9',50],['force-19','force-17',42],
  ['zhangyang','yuan',48],['cao','force-18',45],['yuan','force-15',48],['cao','force-9',42],['force-2','force-17',55],
  ['yuan','force-2',45,'nonaggression',360],['force-12','yuan',42,'nonaggression',180],
  ['force-3','force-7',35,'peace',240]
 ],
 'warlords-194':[['force-2','force-19',65],['force-17','force-2',52],['force-12','force-17',35],['force-24','force-23',50],['force-7','liuzhang',35],['sunce','force-9',55],['zhangyang','force-11',58],['cao','yuan',60]],
 'guandu-200':[['yuan','force-7',62],['sunce','force-7',15,'war'],['yuan','force-2',68],['cao','force-4',43],['force-10','force-4',40]],
 'liucheng-207':[['cao','yuanshang',8,'war'],['cao','force-2',10,'war'],['cao','force-7',20],['sunquan','force-7',12,'war'],['sunquan','force-2',52],['force-2','force-7',70,'alliance',720],['force-7','liuzhang',45],['force-4','liuzhang',32],['cao','force-4',46],['cao','gongsunkang',52],['gongsunkang','yuanshang',38]],
 'red-cliffs-208':[['sunquan','force-2',65],['force-2','force-7',70,'alliance',720],['force-7','liuzhang',45],['force-4','liuzhang',32],['cao','force-4',46],['cao','gongsunkang',52]],
 'changban-208':[['sunquan','force-2',65],['cao','force-2',10,'war'],['cao','sunquan',19,'war'],['force-4','liuzhang',32],['cao','force-4',46],['cao','gongsunkang',52]],
 'hanzhong-219':[['sunquan','force-2',52],['cao','gongsungong',36]],
 'yellow-184':[['force-30','force-29',0,'war']],
 'wan-197':[['force-26','force-7',68],['cao','yuan',58],['cao','force-2',62],['force-11','force-2',32],['force-11','force-9',44],['force-7','liuzhang',45],['force-4','force-10',48],['sunce','force-9',28],['force-26','cao',10,'war']],
 'tong-211':[['cao','machao',12,'war'],['cao','force-10',22],['cao','gongsungong',42],['cao','force-2',10,'war'],['cao','sunquan',19,'war'],['sunquan','force-2',72,'alliance',180],['force-2','liuzhang',58],['force-10','liuzhang',11,'war'],['force-10','machao',48]],
 'jing-215':[['cao','force-10',12,'war'],['cao','force-2',12,'war'],['cao','sunquan',21,'war'],['cao','gongsungong',45],['sunquan','force-2',30],['force-10','force-2',24]],
 'yiling-222':[['caopi','force-2',8,'war'],['caopi','sunquan',51],['caopi','gongsungong',48],['sunquan','force-2',5,'war']],
 'nanzhong-225':[['caopi','liushan',10,'war'],['caopi','sunquan',18,'war'],['liushan','sunquan',67,'alliance',180],['caopi','gongsungong',50],['liushan','force-27',8,'war'],['sunquan','force-27',45]],
 'qishan-228':[['caorui','liushan',10,'war'],['caorui','sunquan',18,'war'],['liushan','sunquan',78,'alliance',180],['caorui','gongsungong',50]],
 'wuzhang-234':[['caorui','liushan',10,'war'],['caorui','sunquan',18,'war'],['liushan','sunquan',78,'alliance',180],['caorui','gongsunyuan',30],['sunquan','gongsunyuan',8,'war']],
 'gaoping-249':[['caofang','liushan',10,'war'],['caofang','sunquan',18,'war'],['liushan','sunquan',78,'alliance',180]],
 'jiange-263':[['caohuan','liushan',10,'war'],['caohuan','sunxiu',18,'war'],['liushan','sunxiu',78,'alliance',180]],
 'heroes-251':[['force-2','sunce',55],['yuan','cao',20,'war']],
 'all-heroes-251':[['force-2','force-12',55],['force-4','force-42',62],['force-32','force-33',45],['force-34','force-35',42],['force-27','force-28',51],['force-3','force-9',35]]
});

// Keep editor copies and live openings on the same diplomacy terms.
export const openingDiplomacy=id=>(OPENING_RELATIONS[id]||[]).map(([a,b,relation,state='neutrality',days=60])=>({a,b,relation,state,days}));
