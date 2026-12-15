import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,advanceCampaignDay,serializeCampaign} from '../strategic-campaign.mjs';
import {diplomaticAIPlan,planDiplomaticAI,lordCity,relationAfterGift} from '../diplomacy.mjs';
import {diplomaticPair} from '../diplomacy-relations.mjs';
import {servingPeople} from '../talent-core.mjs';
import {updateVision} from '../strategic-vision.mjs';
import {diplomaticPriorities,recallConflictingGifts} from '../ai-policy/diplomatic-purpose.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {prepareGrainBuyer} from './helpers/diplomacy-campaign.mjs';

const fresh=()=>newCampaign(281,'coalition-190','cao');
const faction='force-18',pair=diplomaticPair(faction,'cao');

test('the natural coalition opening does not spend money merely because relations are low',()=>{
 const s=newCampaign(281,'coalition-190','cao',{allAI:true});
 advanceCampaignDay(s);
 assert.equal(s.campaign.day,2);
 assert.equal(s.campaign.diplomacy.proposals.filter(p=>p.goal==='friendship').length,0);
});

test('a buyer can justify a gift, switches to buying once eligible and stops when supplied',()=>{
 const s=fresh(),d=s.campaign.diplomacy,seat=lordCity(s,faction),initial=seat.grain;
 prepareGrainBuyer(s,faction);
 const before=serializeCampaign(s),best=()=>diplomaticAIPlan(s,faction).find(row=>row.score>0);
 const opening=best();
 assert.equal(opening.goal,'friendship');
 assert.equal(opening.target,'cao');
 assert.match(opening.reason,/购粮/);
 assert.ok(serializeCampaign(s)===before);
 d.relations[pair]=relationAfterGift(d.relations[pair]);
 const purchase=best();
 assert.equal(purchase.goal,'buyGrain');
 assert.equal(purchase.target,'cao');
 seat.grain=initial;
 assert.equal(best(),undefined);
});

test('gift plans respect credit, reserves and a change in the main offensive',()=>{
 const s=fresh(),d=s.campaign.diplomacy;
 prepareGrainBuyer(s,faction);
 const seat=lordCity(s,faction),cash=seat.gold,credit=d.credit.cao;
 const canGift=()=>diplomaticAIPlan(s,faction).some(row=>row.score>0&&row.target==='cao'&&row.goal==='friendship');
 assert.ok(canGift());
 d.credit.cao=40;
 assert.ok(!canGift());
 d.credit.cao=credit;
 seat.gold=1000;
 assert.ok(!canGift());
 seat.gold=cash;
 planDiplomaticAI(s);
 const p=d.proposals.find(p=>p.factions[0]===faction);
 assert.equal(p.status,'outbound');
 assert.equal(p.goal,'friendship');
 assert.equal(p.factions[1],'cao');
 const recipient=lordCity(s,'cao'),balance=recipient.gold;
 s.campaign.ai.factions[faction].strategy.goal={kind:'capture',targetFaction:'cao'};
 recallConflictingGifts(s,faction);
 assert.equal(p.status,'cancelled');
 assert.equal(servingPeople(s).get(p.officerId).unit.mission.phase,'return');
 assert.equal(recipient.gold,balance);
 assert.equal(d.relations[pair],25);
});

test('a second front justifies a truce and joint defense against the actual attacker only',()=>{
 const s=fresh(),attacker='force-19';
 s.campaign.ai.factions[faction].strategy.goal={kind:'capture',targetFaction:'cao'};
 const peace=other=>({goal:'peace',other,clauses:[]});
 assert.equal(diplomaticPriorities(s,faction)(peace(attacker)),null);
 const army=fieldFromCity(s,lordCity(s,attacker).id);
 army.location=lordCity(s,faction).id;
 updateVision(s);
 const [best]=diplomaticAIPlan(s,faction);
 assert.equal(best.goal,'peace');
 assert.equal(best.target,attacker);
 assert.ok(best.score>0);
 const score=diplomaticPriorities(s,faction);
 assert.equal(score(peace('cao')),null);
 assert.equal(score(peace('yuan')),null);
 const aid=enemy=>score({goal:'aid',other:'yuan',clauses:[{kind:'deploy',enemy,task:'defend'}]});
 assert.ok(aid(attacker));
 assert.equal(aid('cao'),null);
});
