import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,validateCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {domesticPriority,setDomesticPriority,fillFactionAppointments,setCityFocus} from '../faction-affairs.mjs';
import {assignmentFor,beginDomesticTurn} from '../domestic.mjs';
import {prepareEnemyDomestic} from '../talent-lifecycle.mjs';
import {playerFaction} from '../player-faction.mjs';
import {factionAffairsMarkup,battlesPanel} from '../strategic-view.mjs';
test('global priority persists and rejects malformed or execution-time changes',()=>{
 const s=newCampaign(203,'guandu-200'),order=[...domesticPriority(s)].reverse();
 assert.equal(setDomesticPriority(s,order),null);
 assert.deepEqual(domesticPriority(validateCampaign(JSON.parse(serializeCampaign(s)))),order);
 const before=serializeCampaign(s);assert.ok(setDomesticPriority(s,order.map(()=>order[0])));assert.equal(serializeCampaign(s),before);
 s.campaign.phase='executing';assert.ok(setDomesticPriority(s,[...order].reverse()));
});
test('unified appointments use local officers once, preserve appointments and are idempotent',()=>{
 const s=newCampaign(203,'guandu-200'),existing=structuredClone(s.campaign.domestic.assignments);
 const result=fillFactionAppointments(s);assert.ok(result.count>0);
 for(const a of existing)assert.deepEqual(assignmentFor(s,a.officerId),a);
 const jobs=s.campaign.domestic.assignments;assert.equal(new Set(jobs.map(a=>a.officerId)).size,jobs.length);
 assert.ok(jobs.filter(a=>!existing.some(x=>x.id===a.id)).every(a=>s.cities.find(c=>c.id===a.cityId).owner===playerFaction(s)));
 assert.equal(fillFactionAppointments(s).count,0);validateCampaign(JSON.parse(serializeCampaign(s)));
});
test('global menus describe unified policies and tabular battle states',()=>{
 const s=newCampaign(203,'guandu-200');assert.match(factionAffairsMarkup(s),/<h3 id="priority-heading">委任优先级<\/h3>/);assert.doesNotMatch(factionAffairsMarkup(s),/diplomacy-panel|city-budget|talent-panel|faction-affairs-tab/);assert.match(factionAffairsMarkup(s,'diplomacy'),/diplomatic-direction/);
 assert.match(battlesPanel(s,true),/<table class="battle-overview">/);
});

const posts=(s,id)=>s.campaign.domestic.assignments.filter(a=>a.cityId===id)
 .map(a=>[a.direction,a.officerId,a.automatic]).sort();

test('computer factions use the same unified posts as players with the same priority and city focus',()=>{
 for(const focus of ['manual','balanced','commerce','agriculture','military','technology','talent']){
  const bot=newCampaign(417,'guandu-200','cao',{allAI:true}),player=newCampaign(417,'guandu-200','cao');
  const id='xuchang';
  assert.equal(setCityFocus(bot,id,focus,{faction:'cao',scheduled:true}),null);
  assert.equal(setCityFocus(player,id,focus),null);
  prepareEnemyDomestic(bot);
  assert.equal(setDomesticPriority(player,domesticPriority(bot,'cao')),null);
  assert.ok(fillFactionAppointments(player).count>0);
  const expected=posts(player,id);
  assert.ok(expected.length&&expected.every(([, ,automatic])=>automatic));
  if(focus==='manual'){
   assert.equal(expected.length,6);
   assert.equal(new Set(expected.map(([direction])=>direction)).size,6);
  }
  assert.deepEqual(posts(bot,id),expected,focus);
  prepareEnemyDomestic(bot);
  assert.deepEqual(posts(bot,id),expected,focus);
 }
});

test('when one worker claims the building site the other covers a real vacancy for either controller',()=>{
 const play=allAI=>{
  const s=newCampaign(417,'warlords-194','force-24',{allAI});
  if(!allAI)assert.equal(fillFactionAppointments(s).count,2);
  beginDomesticTurn(s);
  const rows=posts(s,'town-24').map(([dir,id,auto])=>{
   const work=assignmentFor(s,id).action;
   return [dir,id,auto,work?.recruitMode||work?.key];
  });
  assert.equal(rows.length,2);
  assert.ok(rows.every(([, ,auto,work])=>auto&&work));
  assert.deepEqual(rows.map(r=>r[3]),['build_commerce','replenish']);
  return rows;
 };
 assert.deepEqual(play(true),play(false));
});
