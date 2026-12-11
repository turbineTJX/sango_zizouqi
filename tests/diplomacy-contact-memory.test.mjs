import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fundCities} from './resource-fixtures.mjs';
import {proposeDiplomatic,approveAndSign} from './helpers/diplomacy-campaign.mjs';
import {diplomaticCandidates,diplomaticOfficerCandidates,evaluateDiplomaticProposal,setDiplomaticGoal,lordCity} from '../diplomacy.mjs';
import {DIPLOMACY_AI} from '../data/design/diplomacy-rules.mjs';
import {planningFront} from './helpers/strategic-planning.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {cityIntelligence,initializeVision,intelligenceWorld,updateVision} from '../strategic-vision.mjs';
import {occupationPayoff} from '../ai-policy/campaign-payoff.mjs';
test('signed contacts are remembered only by their participants',()=>{
const s=newCampaign(281,'guandu-200');fundCities(s,9000);
const {p,o}=proposeDiplomatic(s);approveAndSign(s,p);
const seat=p.sites.sunce,old=s.cities.find(c=>c.owner==='sunce'&&c.id!==seat);
// Recreate a stale initial contact after an actual signed meeting.
s.campaign.diplomacy.contacts.sunce=old.id;
setDiplomaticGoal(s,'friendship','sunce');
const a={faction:'cao',officerId:o.unit.id,homeCity:lordCity(s,'cao').id,direction:'friendship'};
const candidate=diplomaticCandidates(s,a).find(c=>c.goal==='friendship');
assert.ok(candidate);
console.log(JSON.stringify({signedSeat:seat,staleContact:old.id,targetCity:candidate.targetCity}));
assert.equal(candidate.targetCity,seat,'a participant should retain the seat confirmed by its own signed agreement');
assert.equal(setDiplomaticGoal(s,'friendship','sunce',{faction:'yuan',scheduled:true}),null);
const outsider=diplomaticOfficerCandidates(s,'yuan','friendship')[0];assert.ok(outsider);
const third=diplomaticCandidates(s,{faction:'yuan',officerId:outsider.unit.id,homeCity:outsider.location,direction:'friendship'}).find(c=>c.other==='sunce');
assert.ok(third);assert.equal(third.targetCity,old.id,'a third party must not learn the privately confirmed seat');
console.log('participant memory and third-party isolation passed');

});

test('peace evaluations count a column once across dated city observations and current army sight',()=>{
 const {s,home,target,rear}=planningFront();
 const remote=s.cities.find(c=>c.id==='town-9');
 rear.owner=rear.domestic.owner=target.owner;
 Object.assign(rear,{x:600,y:0});
 Object.assign(target,{x:500,y:0});
 Object.assign(remote,{x:800,y:0});
 s.roads=[[rear.id,target.id],[target.id,remote.id]];
 const army=fieldFromCity(s,target.id,{ids:['dun']});
 army.location=rear.id;
 initializeVision(s);
 const proposal={goal:'peace',factions:[home.owner,target.owner],clauses:[{kind:'peace',from:home.owner,to:target.owner}]};
 function checkKnownStrength(expected){
  // This shared peace clause charges for forgoing an uncontested advantage only above a strict troop ratio.
  const threshold=Math.floor(expected*DIPLOMACY_AI.superiorityRatio);
  for(const [men,cost] of [[threshold,0],[threshold+1,DIPLOMACY_AI.peaceOpportunityCost]]){
   let remaining=men;
   for(const u of home.units){u.troops=Math.min(remaining,3000);remaining-=u.troops;}
   assert.equal(evaluateDiplomaticProposal(s,proposal,home.owner).cost,cost);
  }
 }
 observeFixtureCity(s,rear.id,home.owner,1);
 s.campaign.day++;
 army.location=target.id;
 army.units[0].troops=500;
 observeFixtureCity(s,target.id,home.owner,1);
 checkKnownStrength(2500); // 2,000 independent troops and the 500 now visible in the city.
 s.campaign.day++;
 army.location=remote.id;
 army.units[0].troops=100;
 updateVision(s);
 checkKnownStrength(2500); // The same column was 1,000 on day one and 500 on day two.
 observeFixtureCity(s,remote.id,home.owner,1);
 checkKnownStrength(2100); // Current field intelligence supersedes both city observations.
});

test('learning that our city fell does not identify its new garrison for peace or occupation estimates',()=>{
 const {s,home,target,rear}=planningFront();
 Object.assign(rear,{x:600,y:0,units:[home.units.pop()]});
 initializeVision(s);
 s.campaign.day++;
 rear.owner=rear.domestic.owner=target.owner;
 rear.units=[target.units.pop()];
 updateVision(s);
 const proposal={goal:'peace',factions:[home.owner,target.owner],clauses:[{kind:'peace',from:home.owner,to:target.owner}]};
 function estimate(){
  const view=intelligenceWorld(s,home.owner),intel=cityIntelligence(s,rear.id,home.owner);
  const payoff=occupationPayoff(view,intel.data,{intelligence:{known:true,visible:intel.visible,observedDay:intel.day},
   day:s.campaign.day,units:home.units,foodUse:10,approachDays:10,siegeDays:2});
  return {visible:intel.visible,day:intel.day,owner:intel.owner,woundedUpper:payoff.woundedUpper,
   peaceCost:evaluateDiplomaticProposal(s,proposal,home.owner).cost};
 }
 assert.deepEqual(estimate(),{visible:false,day:1,owner:target.owner,woundedUpper:0,peaceCost:0});
 observeFixtureCity(s,rear.id,home.owner,1);
 const confirmed=estimate();
 assert.equal(confirmed.day,2);
 assert.ok(confirmed.woundedUpper>0);
 assert.equal(confirmed.peaceCost,DIPLOMACY_AI.peaceOpportunityCost);
});
