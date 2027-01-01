import assert from 'node:assert/strict';
import {newCampaign,recruitCityUnits} from '../../strategic-campaign.mjs';
import {servingPeople,factionLord} from '../../talent-core.mjs';
import {displaceCityOfficers,resolveOfficerLoss,officerLossResult,fateRoll} from '../../officer-fates.mjs';
import {reconcileDomestic} from '../../domestic.mjs';
import {initializeVision} from '../../strategic-vision.mjs';
import {syncResourceTotals} from '../../city-resources.mjs';
import {pendingCourt,settleCourt,decideCourt} from '../../succession.mjs';
import {proposeDiplomatic,untilDiplomatic} from './diplomacy-campaign.mjs';

// Controlled opening only. The unmodified 19:7 seats fall short of 3:1.
// Start with Guiyang lost to a third party, so Cao neither gains a seat nor
// qualifies through a recent conquest. Resolve the vacancy and embassy normally.
export function disputedCourt(player='cao',scenario='red-cliffs-208',{lostGuiyang=true}={}){
 const s=newCampaign(917,scenario,player==='observer'?undefined:player,{allAI:player==='observer'});
 const faction='force-7',id=factionLord(s,faction),o=servingPeople(s).get(id);
 if(lostGuiyang){
  const c=s.cities.find(t=>t.id==='town-34');
  assert.equal(c.owner,faction);
  c.owner='sunquan';
  displaceCityOfficers(s,c.id,faction,'test:guiyang');
  c.governor=null;
  reconcileDomestic(s);
  syncResourceTotals(s);
  initializeVision(s);
 }
 let eventId;
 for(let i=0;i<10000;i++){
  eventId='test:'+i;
  if(officerLossResult(fateRoll(s,eventId),'cao')==='DEAD'&&
     fateRoll(s,eventId+':council:person-631')>fateRoll(s,eventId+':council:person-618')+.02)break;
 }
 assert.equal(resolveOfficerLoss(s,{...o,eventId,enemy:'cao'}),'DEAD');
 settleCourt(s);
 if(pendingCourt(s))assert.equal(decideCourt(s,eventId,'succession','person-631'),null);
 assert.equal(factionLord(s,faction),'person-631');
 return s;
}
export function submissionAudience(player='cao',{muster=true}={}){
 const s=disputedCourt(player),d=s.campaign.diplomacy;
 if(player==='cao')proposeDiplomatic(s,{goal:'submission',other:'force-7',relation:d.relations['cao:force-7']??0});
 const find=()=>d.proposals.find(p=>p.goal==='submission'&&p.factions[0]==='cao'&&p.factions[1]==='force-7');
 untilDiplomatic(s,()=>s.campaign.phase==='planning'&&find()?.status==='pending',40);
 // A human sender who leaves troops in reserve falls behind the mobilized
 // host. Pay the actual recruitment bill outside the delegation's treasury.
 if(muster&&player==='cao'){
  for(const c of s.cities.filter(c=>c.owner===player&&c.id!==find().sites[player])){
   for(const u of c.units)if(!u.mission)recruitCityUnits(s,c.id,[u.id]);
  }
 }
 return {s,p:find()};
}
