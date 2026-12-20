import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign,validateCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {recruitCampaign} from '../strategic-campaign.mjs';
import {troopCapacity} from '../troop-capacity.mjs';
import {militaryFlowMarkup,newMilitaryFlow,previewMilitaryFlow} from '../military-flow.mjs';
const scene=()=>{const s=newCampaign(33,'guandu-200'),a=fieldFromCity(s,'xuchang');return {s,a};};
test('military adjustments are isolated drafts and validate before committing',()=>{
 const {s,a}=scene(),p=newMilitaryFlow(s,a.id,'adjust'),before=serializeCampaign(s);p.roles.leader=a.units[1].id;p.tactic='defensive';
 // Use an existing legal strategy; changed appointment remains the tested edit.
 p.tactic=a.tactic;const r=previewMilitaryFlow(s,p);assert.equal(r.error,undefined);assert.equal(serializeCampaign(s),before);assert.equal(r.army.leader,a.units[1].id);validateCampaign(r.state);
 p.roles.advisor='absent';assert.ok(previewMilitaryFlow(s,p).error);assert.equal(serializeCampaign(s),before);
});
test('recruitment affects only selected units and previews the actual cost',()=>{
 const {s,a}=scene();a.units.forEach(u=>u.troops=100);const p=newMilitaryFlow(s,a.id,'recruit');p.selected=[a.units[1].id];const before=serializeCampaign(s),r=previewMilitaryFlow(s,p);
 assert.equal(r.error,undefined);assert.ok(r.gold>0);assert.equal(r.grain,0);assert.equal(r.army.units[0].troops,100);assert.ok(r.army.units[1].troops>100);assert.equal(serializeCampaign(s),before);validateCampaign(r.state);
});
test('split and merge previews preserve officers, learning and supplies',()=>{
 const {s,a}=scene(),p=newMilitaryFlow(s,a.id,'split'),u=a.units[0];p.selected=[u.id];p.roles={leader:u.id,advisor:u.id,};const before=serializeCampaign(s),r=previewMilitaryFlow(s,p);
 assert.equal(r.error,undefined);assert.equal(serializeCampaign(s),before);assert.equal(r.army.units.length,1);assert.deepEqual(r.army.units[0].tacticLearning,u.tacticLearning);validateCampaign(r.state);
 const merge=newMilitaryFlow(r.state,a.id,'merge');merge.target=r.army.id;const merged=previewMilitaryFlow(r.state,merge);assert.equal(merged.error,undefined);assert.equal(merged.army.units.length,a.units.length);assert.equal(merged.army.supply,a.supply);validateCampaign(merged.state);
});
test('a moved army invalidates a draft without partial changes',()=>{
 const {s,a}=scene(),p=newMilitaryFlow(s,a.id,'adjust');a.route=['chenliu'];const before=serializeCampaign(s);assert.ok(previewMilitaryFlow(s,p).error);assert.equal(serializeCampaign(s),before);
});
test('army compilation does not require choosing initial deployment before the council',()=>{
 const {s,a}=scene(),p=newMilitaryFlow(s,a.id,'adjust'),before=serializeCampaign(s);
 for(const unit of Object.values(p.units))unit.first=false;
 const r=previewMilitaryFlow(s,p);assert.equal(r.error,undefined);validateCampaign(r.state);assert.equal(serializeCampaign(s),before);
});

test('recruitment distinguishes a unit vacancy from available reserves and shows zero allocations',()=>{
 const {s,a}=scene(),city=s.cities.find(c=>c.id===a.location),p=newMilitaryFlow(s,a.id,'recruit');
 a.units.find(u=>u.id==='cao').troops=1000;
 city.manpower=4000;city.drafted=9000;p.selected=['cao','dun'];
 const original=serializeCampaign(s),preview=previewMilitaryFlow(s,p);
 assert.deepEqual(preview.reinforcements,{cao:4000,dun:0});
 const choosing=militaryFlowMarkup(s,p);
 assert.match(choosing.body,/可用预备兵<\/dt><dd>4,000/);
 assert.match(choosing.body,/本次用金<\/dt><dd>1,000/);
 for(const [id,amount] of [['cao','4,000'],['dun','0']]){
  const row=choosing.body.split('</tr>').find(row=>row.includes('data-military-unit="'+id+'"'));
  assert.ok(row?.includes('<td>'+amount+'</td>'),id);
 }
 p.step='review';
 const review=militaryFlowMarkup(s,p).body;
 for(const id of p.selected)assert.ok(review.includes(a.units.find(u=>u.id===id).name));
 assert.equal(serializeCampaign(s),original);
 p.step='select';const blocked=militaryFlowMarkup(preview.state,p);
 assert.match(blocked.body,/本城没有可用预备兵/);
 assert.match(blocked.footer,/data-action="military-next"[^>]*disabled/);
 city.manpower=0;
 assert.match(militaryFlowMarkup(s,p).body,/本城没有可用预备兵/);
});

test('city reserves, gold, equipment and wounded constrain the numbers shown during recruitment',()=>{
 const {s,a}=scene(),c=s.cities.find(c=>c.id===a.location),p=newMilitaryFlow(s,a.id,'recruit');
 p.selected=['cao','dun'];
 a.units.find(u=>u.id==='cao').troops=1000;
 const beforeGold=c.gold;
 c.gold=12;
 let preview=previewMilitaryFlow(s,p);
 assert.equal(preview.men,48);assert.equal(preview.gold,12);assert.deepEqual(preview.reinforcements,{cao:48,dun:0});
 assert.match(militaryFlowMarkup(s,p).body,/本次用金<\/dt><dd>12/);
 c.gold=0;
 const penniless=militaryFlowMarkup(s,p);
 assert.match(penniless.body,/本城没有可用于整补的金/);assert.match(penniless.footer,/data-action="military-next"[^>]*disabled/);
 c.gold=beforeGold;c.manpower=103;c.domestic.reserved=3;
 const u=a.units.find(u=>u.id==='cao');u.troops=troopCapacity(u)-100;u.wounded=97;
 preview=previewMilitaryFlow(s,p);
 assert.deepEqual(preview.reinforcements,{cao:0,dun:100});
 p.selected=['cao'];preview=previewMilitaryFlow(s,p);assert.deepEqual(preview.reinforcements,{cao:3});
 u.equipment.siege='heavyRam';
 const unavailable=militaryFlowMarkup(s,p);
 assert.match(unavailable.body,/本城未掌握技术/);assert.match(unavailable.footer,/data-action="military-next"[^>]*disabled/);
});

test('recruitment previews match the common military action for both sides without changing their save',()=>{
 for(const cityId of ['xuchang','ye']){
  const s=newCampaign(33,'guandu-200'),a=fieldFromCity(s,cityId),p=newMilitaryFlow(s,a.id,'recruit');
  p.selected=a.units.slice(0,2).map(u=>u.id);
  const original=serializeCampaign(s),options={faction:a.faction,scheduled:true};
  const preview=previewMilitaryFlow(s,p,options),actual=structuredClone(s);
  assert.equal(preview.error,undefined);assert.equal(recruitCampaign(actual,a.id,p.selected,options),null);
  assert.equal(serializeCampaign(preview.state),serializeCampaign(actual));
  assert.equal(Object.values(preview.reinforcements).reduce((sum,n)=>sum+n,0),preview.men);
  assert.equal(serializeCampaign(s),original);
 }
});
