// Growth stops permanently on first contact. The initial rolls belong to this camp.
export const BANDIT_RULES=Object.freeze({
 version:2,maximumCamps:24,nodeDensity:3,minGenerals:1,maxGenerals:3,
 minTroops:300,maxTroops:500,abilityMinimum:.75,abilityMaximum:.9,
 protectedTurns:6,growthTurns:90,troopsPerTurn:18,extraGenerals:2,levelGain:4,
 goldMinimum:100,goldMaximum:160,grainMinimum:300,grainMaximum:480,
 goldPerTroop:.25,grainPerTroop:.75,talentChance:.1,maximumTalentChance:.3,
 aiAdvantage:1.35,aiMaximumUnits:8,aiMaximumDays:20,aiReserveUnits:1
});
export const BANDIT_NAMES=Object.freeze({surnames:['石','孟','杜','牛','雷','鲁','丁','韩','白','彭','秦','侯','邢','邹','崔','田','魏','范','任','严','伍','耿'],given:['虎','豹','彪','勇','雄','岳','猛','山','海','平','兴','烈','刚','胜','毅','林','锋','达','武','远','安','忠'],courtesy:['仲','伯','子','季']});
export default {schemaVersion:1,id:'bandits',name:'固定贼寨与随机贼将',integration:'integrated',records:[{id:'rules',...BANDIT_RULES}]};
