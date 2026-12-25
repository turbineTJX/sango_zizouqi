import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {assignmentCandidates,assignmentPickerMarkup} from '../assignment-picker.mjs';
import {campaignRosterMarkup} from '../strategic-roster.mjs';
import {DIRECTION_STATS} from '../domestic-designs.mjs';
import {commanderComparison,expeditionSelectionMarkup,combatComparison} from '../combat-comparison.mjs';
import {militaryFlowMarkup,newMilitaryFlow} from '../military-flow.mjs';
import {factionDirectoryMarkup} from '../faction-directory.mjs';
import {campaignInfoMarkup} from '../campaign-info.mjs';
import {domesticGovernanceMarkup,domesticWorkMarkup} from '../domestic-governance-view.mjs';
import {treasuresMarkup} from '../treasure-view.mjs';
import {diplomaticRelationsMarkup} from '../diplomatic-matrix.mjs';
import {columnHelp} from '../column-help.mjs';

function checkHeaders(html){
 const heads=[...html.matchAll(/<thead>(.*?)<\/thead>/gs)];
 assert.ok(heads.length);
 for(const [,head] of heads){
  const cells=[...head.matchAll(/<th\b[^>]*>(.*?)<\/th>/gs)];
  assert.ok(cells.length);
  for(const [,cell] of cells){
   assert.match(cell,/data-column-help="[^"]{10,}"|data-action="ability-reference"/);
   if(cell.includes('data-field-sort'))assert.match(cell,/<\/button><button [^>]+data-column-help=/);
  }
 }
}
test('同一派遣资格用于选城人数和选人列表，说明随任务变化',()=>{
 const s=newCampaign(203,'guandu-200'),before=serializeCampaign(s);
 for(const [kind,direction] of [['scout'],['diplomacy','commerce'],['diplomacy','negotiation'],['diplomacy','friendship']]){
  const p={kind:kind+'-city',direction};
  checkHeaders(assignmentPickerMarkup(s,p).body);
  for(const city of assignmentCandidates(s,p)){
   const pick={...p,kind:kind+'-officer',city:city.id};
   const rows=assignmentCandidates(s,pick);
   assert.equal(city.people,rows.filter(r=>!r.reason).length);
   assert.ok(city.idle<=city.people);
   const html=assignmentPickerMarkup(s,pick).body;
   checkHeaders(html);
   assert.ok(!html.includes('data-column-title="所在"'));
  }
 }
 const officer=assignmentCandidates(s,{kind:'scout-officer',city:'xuchang'}).find(r=>!r.reason).id;
 checkHeaders(assignmentPickerMarkup(s,{kind:'scout-target',city:'xuchang',officer}).body);
 checkHeaders(assignmentPickerMarkup(s,{kind:'treasure-officer',treasureId:'brightArmor'}).body);
 assert.equal(serializeCampaign(s),before);
});

test('任职、出征、军团、名册和内政操作列均能按需查看，不写入游戏状态',()=>{
 const s=newCampaign(203,'guandu-200'),city='xuchang',units=s.cities.find(c=>c.id===city).units;
 const before=serializeCampaign(s);
 for(const direction of Object.keys(DIRECTION_STATS)){
  checkHeaders(campaignRosterMarkup(s,{personnel:{city}},{task:'domestic',city,direction,selected:[units[0].id]}));
 }
 for(const task of ['transfer','governor','draft','defense','expedition']){
  checkHeaders(campaignRosterMarkup(s,{personnel:{city}},{task,city,selected:[],single:task==='draft'}));
 }
 for(const kind of ['city','army','unit','battle'])checkHeaders(factionDirectoryMarkup(s,kind));
 for(const tab of ['status','abilities','traits','aptitudes','bonds','stratagems','tactics','payroll']){
  checkHeaders(factionDirectoryMarkup(s,'officer',{tab}).split('<details class="talent-panel">')[0]);
 }
 for(const type of ['city','army','officer','unit','faction'])checkHeaders(campaignInfoMarkup(s,{type}).body);
 const roles={leader:units[0].id,advisor:units[1].id};
 checkHeaders(commanderComparison(s,units,roles,'data-role',city));
 checkHeaders(expeditionSelectionMarkup(s,units.slice(0,2),units));
 checkHeaders(combatComparison(s,units.slice(0,2),roles));
 checkHeaders(domesticGovernanceMarkup(s));
 checkHeaders(domesticWorkMarkup(s));
 checkHeaders(diplomaticRelationsMarkup(s));
 checkHeaders(treasuresMarkup(s));
 assert.equal(serializeCampaign(s),before);
 const army=fieldFromCity(s,city);
 for(const kind of ['split','recruit'])checkHeaders(militaryFlowMarkup(s,newMilitaryFlow(s,army.id,kind)).body);
});

test('动态表头中的自定义姓名只作为文字显示',()=>{
 const html=columnHelp('甲"><img>','与乙"的交情');
 assert.ok(!html.includes('<img>'));
 assert.ok(html.includes('甲&quot;&gt;&lt;img&gt;'));
 assert.ok(html.includes('与乙&quot;的交情'));
});
