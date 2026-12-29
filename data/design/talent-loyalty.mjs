// Authored ambition feeds the default initiative. Never add it a second
// time to the three strategic traits when deciding whether to defect.
export const REVOLT_RULES=Object.freeze({
 ambition:Object.freeze({
  cao:97,shao:93,'person-17':96,'person-99':24,'person-102':79,'person-110':85,
  'person-125':78,'person-178':94,'person-181':88,'person-226':96,'person-229':94,
  'person-255':22,'person-264':95,'person-289':84,'person-290':30,'person-348':90,
  'person-366':92,'person-368':92,'person-371':98,'person-396':24,'person-404':96,
  'person-433':32,'person-494':99,'person-516':88,'person-518':81,'person-575':89,
  'person-615':90,'person-625':65,'person-636':99,'person-637':80,'person-661':100
 }),
 minimumTroops:1000,commandDays:90,secureLoyalty:95,highAmbition:85,tenureBonus:25,
 initiativeWeight:.5,attachmentWeight:.65,formerLordBonus:60,rumorChance:.01,
 minimumSupport:.55,minimumScore:70,maximumChance:.40,fullRiskLoyalty:70,refugeDays:180,
 departureDays:90,musterTroops:500,minimumGrain:500,maximumParty:5
});

// Shared loyalty risk rules. Probabilities are tunable initial values, not
// promised departure dates; each eligible officer is checked at most daily.
export const TALENT_LOYALTY_RULES=Object.freeze({
 maximum:100,
 warningThreshold:60,
 steadfastThreshold:40,
 steadfastAttachment:80,
 steadfastRelation:80,
 minimumDailyResignationChance:.002,
 maximumDailyResignationChance:.04,
 severityExponent:2,
});

export const CAREER_RULES=Object.freeze({
 distinction:85,earnedDistinction:2400,serviceDays:90,idleDays:60,stagnantDays:90,
 dutyDays:30,proofMerit:30,firstMerit:1200,secondMerit:3600,
 tolerance:60,repeatDays:180,loyaltyReward:6,monthlyLoss:4,maximumLoss:16,
 salaryBuffer:3,staffingBonus:8,unmetOpportunity:10,
 officeService:180,officeMerit:600,officeAbility:85,commandDays:10,commandTroops:3000,
 governorDays:30,districtTenure:60,districtDays:90,homeShare:.7,peerShare:.8,
 declineLoss:4,recallLoss:10,governorLoss:8,officePriority:135,officeBonus:8
});

// Chance adjustments are percentage points. A reaction of zero gives the
// base chance and the base number of points, before caps on actual changes.
export const OFFICER_REACTIONS=Object.freeze({
 loyalty:Object.freeze({
  initiativeAtWork:.25,initiativeForPost:.55,politics:.40,
  attachment:.40,tieSpan:30,tieAmplifier:.50,
  actionChance:14,monthlyChance:80,monthlySwing:18,amount:.40,
  idleLoss:5,dutyCeiling:95
 }),
 relationship:Object.freeze({
  initiative:.25,politics:.30,attachment:.45,
  cooperation:78,contact:70,incident:85,swing:20,maximumChance:98,amount:.50,
  contactCeiling:65
 })
});
