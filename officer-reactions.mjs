import {OFFICER_REACTIONS as R,CAREER_RULES,TALENT_LOYALTY_RULES} from './data/design/talent-loyalty.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {factionLord} from './faction-lord.mjs';
import {relationshipKey,relationshipInfo,relationshipScore,changeRelationshipScore,RELATIONSHIP_TIERS} from './relationships.mjs';
import {fateRoll} from './event-roll.mjs';

const center=n=>(n-50)/50;
const bound=n=>Math.max(-1,Math.min(1,n));
const traits=id=>strategyTraits(OFFICER_BY_ID[id]);
// Round the magnitude before applying the sign. Even a one-point encounter
// can be worth two for a particularly responsive officer.
function points(base,response,scale){
 if(!base)return 0;
 const n=Math.abs(base);
 return Math.sign(base)*Math.max(1,Math.round(n+Math.max(n,2)*response*scale));
}

// Allegiance is personal to the serving officer. Initiative makes real
// responsibilities more valuable and mere reassurance less convincing.
export function loyaltyResponse(s,id,faction,kind){
 const r=R.loyalty,lord=factionLord(s,faction);
 const person=traits(id),drive=center(person.initiative),attachment=center(person.attachment);
 const tie=lord?bound((relationshipScore(id,lord,s.relationshipScores,s.relationshipTypes)-50)/r.tieSpan):0;
 const bond=bound(r.attachment*attachment+(1-r.attachment)*tie*(1+r.tieAmplifier*attachment));
 // A quick temper amplifies both good and bad news. Trust protects
 // against setbacks and makes positive gestures more effective.
 const trust=(1-r.temperament)*bond,reaction=r.temperament*center(person.temperament);
 const post=r.initiativeForPost*drive,work=r.initiativeAtWork*drive;
 switch(kind){
  case 'fulfilled':return bound(reaction+post+(1-r.initiativeForPost)*trust);
  case 'idle':case 'waiting':return bound(reaction+post-(1-r.initiativeForPost)*trust);
  case 'duty':case 'reassure':return bound(reaction-work+(1-r.initiativeAtWork)*trust);
  case 'disaffect':return bound(reaction+work-(1-r.initiativeAtWork)*trust);
  default:throw Error('未知忠诚事件');
 }
}
// Paid actions already have a common success/partial/failure roll. Modify
// that chance and scale its actual result without another saving throw.
export function loyaltyAction(s,id,faction,kind,base){
 const response=loyaltyResponse(s,id,faction,kind);
 return {chanceBonus:Math.round(response*R.loyalty.actionChance)/100,amount:points(base,response,R.loyalty.amount)};
}

const serviceBase={idle:-R.loyalty.idleLoss,waiting:-CAREER_RULES.monthlyLoss,duty:1,fulfilled:CAREER_RULES.loyaltyReward};
export function serviceOutlook(s,id,faction,kind){
 const r=R.loyalty,response=loyaltyResponse(s,id,faction,kind);
 const chance=kind==='fulfilled'?100:Math.round(r.monthlyChance+r.monthlySwing*response);
 return {chance,delta:points(serviceBase[kind],response,r.amount)};
}
export function changeLoyalty(s,id,delta,limit=TALENT_LOYALTY_RULES.maximum){
 const ledger=s.campaign.domestic.loyalty,before=ledger[id]??85;
 const actual=delta>0?Math.max(0,Math.min(delta,limit-before)):Math.max(-before,delta);
 if(actual)ledger[id]=before+actual;
 return actual||0;
}
export function settleService(s,id,faction,kind,remaining=Infinity){
 const {chance,delta}=serviceOutlook(s,id,faction,kind);
 if(chance<100&&fateRoll(s,'service:'+kind+':'+faction+':'+id+':'+s.campaign.day)*100>=chance)return 0;
 return changeLoyalty(s,id,Math.max(-remaining,delta),kind==='duty'?R.loyalty.dutyCeiling:undefined);
}

// There is one shared score per unordered pair. A shared goal helps
// cooperation and softens conflict. Haste and attachment intensify both.
export function relationshipOutlook(a,b,kind,base){
 const r=R.relationship,x=traits(a),y=traits(b);
 const fit=r.initiative*center(x.initiative)*center(y.initiative);
 const reaction=r.temperament*(center(x.temperament)+center(y.temperament))/2;
 const response=reaction+r.attachment*(center(x.attachment)+center(y.attachment))/2+Math.sign(base)*fit;
 const chance=Math.min(r.maximumChance,Math.round(r[kind]+r.swing*response));
 return {chance,delta:points(base,response,r.amount)};
}
export function socialOutlook(s,a,b,kind,base){
 const info=relationshipInfo(a,b,s.relationshipScores,s.relationshipTypes);
 const cap=kind==='contact'?R.relationship.contactCeiling:Math.max(info.max,RELATIONSHIP_TIERS.liked.max);
 if(a===b||info.type==='disliked'||info.score>=cap)return {chance:0,delta:0};
 const {chance,delta}=relationshipOutlook(a,b,kind,base);
 return {chance,delta:Math.min(cap-info.score,delta)};
}
export function relationshipDelta(s,a,b,kind,base,event){
 const {chance,delta}=kind==='incident'?relationshipOutlook(a,b,kind,base):socialOutlook(s,a,b,kind,base);
 return fateRoll(s,'relationship:'+kind+':'+relationshipKey(a,b)+':'+event)*100<chance?delta:0;
}
export function socialGain(s,a,b,kind,base,event){
 if(!base||a===b)return 0;
 const gain=relationshipDelta(s,a,b,kind,base,event);
 // Strategic events must leave any battle's opening snapshot intact.
 const world={relationshipScores:s.relationshipScores,relationshipTypes:s.relationshipTypes};
 if(gain&&changeRelationshipScore(world,a,b,gain))throw Error('交情增长无效');
 return gain;
}
