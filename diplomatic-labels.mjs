import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {isCampaignPlanning} from './ai-turn.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {isPeaceCession} from './diplomatic-access.mjs';
import {DIPLOMACY_GOALS} from './data/design/diplomacy-rules.mjs';
// A proposal goal belongs to its initiator; resource terms are viewed by each recipient.
export function diplomaticProposalLabel(p,faction=p.factions[0],{showSource=true}={}){
 if(['buyGrain','sellGrain'].includes(p.goal)){
  const net=p.clauses.filter(c=>c.kind==='grain').reduce((n,c)=>n+(c.to===faction?c.amount:0)-(c.from===faction?c.amount:0),0);
  return net>0?'购入粮食':net<0?'出售粮食':'粮食交易';
 }
 return (isPeaceCession(p)?'割地停战':DIPLOMACY_GOALS[p.goal])+(showSource&&p.factions[0]!==faction?'（对方提议）':'');
}

export function awaitsPlayerReply(s,p){
 const own=playerFaction(s);
 return !s.finished&&isPlayerControlled(s,own)&&p.status==='pending'&&p.factions.includes(own)
  &&p.expiresDay>=s.campaign.day&&p.approvals[own]?.version!==p.version;
}

// An unread report belongs to one offer version. Never reopen a later quote from an old report.
export function canReviewDiplomaticReport(s,e){
 return isCampaignPlanning(s)&&e.faction===playerFaction(s)&&s.campaign.diplomacy.proposals.some(p=>
  p.id===e.result.proposalId&&p.version===e.result.version&&awaitsPlayerReply(s,p));
}

export function negotiatorName(p,faction){
 if(p.goal!=='submission')return FACTIONS[faction].name;
 const c=p.clauses[1];
 return OFFICER_BY_ID[faction===c.from?c.lord:c.patron].name;
}

export function diplomaticOfferTitle(p,own,otherName){
 const incoming=p.factions[0]!==own;
 if(p.goal==='submission'){
  const c=p.clauses[1];
  return incoming?OFFICER_BY_ID[c.patron].name+'遣使劝降':'遣使劝降'+OFFICER_BY_ID[c.lord].name;
 }
 if(p.clauses.length===1&&p.clauses[0].kind==='gold'&&p.clauses[0].gift){
  return p.clauses[0].from===own?`我方向${otherName}赠礼`:`${otherName}向我方赠礼`;
 }
 return incoming?`${otherName}遣使来访`:`我方出使${otherName}`;
}
