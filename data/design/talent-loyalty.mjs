// Shared loyalty risk rules. Probabilities are tunable initial values, not
// promised departure dates; each eligible officer is checked at most daily.
export const TALENT_LOYALTY_RULES=Object.freeze({
 maximum:100,
 warningThreshold:60,
 steadfastThreshold:40,
 steadfastRighteousness:80,
 steadfastRelation:80,
 minimumDailyResignationChance:.002,
 maximumDailyResignationChance:.04,
 severityExponent:2,
});

export const CAREER_RULES=Object.freeze({
 distinction:85,earnedDistinction:2400,serviceDays:90,idleDays:60,stagnantDays:90,
 dutyDays:30,proofMerit:30,firstMerit:1200,secondMerit:3600,
 tolerance:60,repeatDays:180,loyaltyReward:6,monthlyLoss:4,maximumLoss:16,
 salaryBuffer:3,staffingBonus:8,unmetOpportunity:10
});
