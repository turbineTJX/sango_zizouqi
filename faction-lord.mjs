import {FACTIONS} from './national-scenarios.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';

const lordIds=new Map();
export function factionLord(s,faction){
 const rulers=s?.campaign?.court?.rulers;
 if(rulers&&Object.hasOwn(rulers,faction))return rulers[faction];
 if(FACTIONS[faction]?.leaderId)return FACTIONS[faction].leaderId;
 if(lordIds.has(faction))return lordIds.get(faction);
 const source=FACTIONS[faction]?.leaderSourceId;
 const id=Object.values(OFFICER_BY_ID).find(u=>u.sourceKind==='common'&&u.sourceId===source)?.id||({cao:'cao',yuan:'shao'}[faction])||null;lordIds.set(faction,id);return id;
}
export const isLord=(s,id,faction)=>!!id&&factionLord(s,faction)===id;
