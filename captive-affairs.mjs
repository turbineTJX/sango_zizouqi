import {factionHasMainCity} from './city-classification.mjs';
import {isAIControlled,playerFaction} from './player-faction.mjs';
import {executeCaptive,releaseCaptive,royalCaptive,ransomCost,fateRoll} from './officer-fates.mjs';
import {factionFundingCity,addCityGold} from './city-resources.mjs';
import {canFundHire} from './personnel-budget.mjs';
import {expectedGrade,officerAffinity,factionLord,talentTurn} from './talent-core.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {acceptSurrender} from './talent-lifecycle.mjs';
import {report} from './talent-search.mjs';
import {CAPTIVE_TERMS as TERMS} from './data/design/succession.mjs';

export function prisonerTerms(s,p,faction=playerFaction(s)){
 if(!p?.fate||p.status!=='CAPTIVE'||![p.fate.originalFaction,p.fate.captor].includes(faction))return null;
 const own=p.fate.originalFaction===faction,city=s.cities.find(c=>c.id===p.cityId);
 const blocked=royalCaptive(s,p)?'待君主决断':p.diplomaticLock||p.diplomaticEscort?'外交交接中':
  p.custody?'押送中':city?.owner!==p.fate.captor?'关押地已易主':
  s.finished||s.campaign.phase!=='planning'?'筹划时办理':'';
 if(own){
  const cost=ransomCost(p);
  return {own,blocked:blocked||((factionFundingCity(s,faction)?.gold||0)<cost?'赎金不足':''),cost};
 }
 const {originalFaction}=p.fate,loyalty=s.campaign.domestic.loyalty[p.id]??85;
 const defeated=!factionHasMainCity(s,originalFaction);
 const grade=expectedGrade(s,p.id,faction),fee=TERMS.visitGold;
 const rapport=officerAffinity(s,p.id,factionLord(s,faction));
 const old=defeated?-TERMS.defeatedBonus:officerAffinity(s,p.id,factionLord(s,originalFaction));
 const chance=Math.max(0,Math.min(95,Math.round(95-loyalty*.8-strategyTraits(OFFICER_BY_ID[p.id]).attachment*.35+rapport-old)));
 const reason=blocked||(p.fate.approachTurn===talentTurn(s)?'本旬已招降':
  !chance?'坚拒归降':!canFundHire(s,city,grade,fee)?'本城经费或俸禄不足':'');
 return {own,blocked,city,fee,grade,chance,reason,loyalty};
}

export function decidePrisoner(s,id,action,faction=playerFaction(s),automatic=false){
 if(!faction||isAIControlled(s,faction)!==automatic)return '无权处置';
 const p=s.campaign.domestic.people.find(t=>t.id===id),q=prisonerTerms(s,p,faction);
 if(!q||q.blocked)return q?.blocked||'该武将已不在押';
 if(action==='ransom'&&q.own||action==='release'&&!q.own){
  return releaseCaptive(s,id,{ransom:q.own,faction,scheduled:automatic});
 }
 if(q.own||!['execute','recruit'].includes(action))return '无权处置';
 if(action==='execute'){
  executeCaptive(s,p);
  report(s,'execution',id,p.unit.name+'已在'+q.city.name+'被处决。',faction);
  return null;
 }
 if(q.reason)return q.reason;
 const turn=talentTurn(s);
 p.fate.approachTurn=turn;addCityGold(s,q.city,-q.fee);
 if(fateRoll(s,p.fate.eventId+':recruit:'+turn)*100<q.chance)acceptSurrender(s,p,q.city,q.grade);
 else report(s,'refused',id,p.unit.name+'拒绝归降，仍关押在'+q.city.name+'。',faction);
 return null;
}

// Budget and custody are checked again for every new offer. Unpromising
// captives stay available for the existing diplomatic exchange planner.
export function planPrisoners(s){
 for(const p of [...s.campaign.domestic.people]){
  if(p.status!=='CAPTIVE'||!p.fate||!isAIControlled(s,p.fate.captor))continue;
  const f=p.fate.captor,q=prisonerTerms(s,p,f);
  if(q&&!q.reason&&q.chance>=30)decidePrisoner(s,p.id,'recruit',f,true);
 }
}
