import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,serializeCampaign} from './helpers/auto-domestic-campaign.mjs';
import {assignDomestic,beginDomesticTurn,assignmentFor} from '../domestic.mjs';
import {requestFactionOrder} from '../strategic-orders.mjs';
import {pendingOrdersMarkup} from '../strategic-order-view.mjs';
import {officerItem} from '../decision-items.mjs';
import {technologyMarkup} from '../technology-view.mjs';
import {commandMarkup,newCommand,removeCommandUnit} from '../strategic-command.mjs';
import {assignmentPickerMarkup} from '../assignment-picker.mjs';
import {setDiplomaticGoal} from '../diplomacy.mjs';

const visible=html=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');

test('同一军令的头像分别对应各自等待的事务，中止等待后不会借用其他事务的状态',()=>{
 const s=newCampaign(203,'guandu-200'),ids=['cao','dun'];
 assert.equal(assignDomestic(s,'xuchang','commerce','cao'),null);
 assert.equal(assignDomestic(s,'xuchang','technology','dun'),null);
 beginDomesticTurn(s);
 assert.ok(requestFactionOrder(s,'cao',{kind:'expedition',cityId:'xuchang',officerIds:ids,leader:'cao',advisor:'dun',target:'chenliu',policy:'auto'},'after').queued);
 assignmentFor(s,'dun').action.paused=true;
 const before=serializeCampaign(s),html=pendingOrdersMarkup(s);
 assert.deepEqual([...html.matchAll(/data-art-portrait="([^"]+)"/g)].map(m=>m[1]),ids);
 assert.doesNotMatch(visible(html),/曹操|夏侯惇|等待人员|暂停|天/);
 assert.deepEqual([...html.matchAll(/data-action="campaign-order-stop"[^>]+data-officer="([^"]+)"/g)].map(m=>m[1]),ids);
 assert.match(html,/data-action="campaign-order-now"/);
 const tips=[...html.matchAll(/data-preview="([^"]+)"/g)].map(m=>m[1]);
 assert.match(tips[0],/^曹操.*扩建市场.*办理中.*30 天/s);
 assert.match(tips[1],/^夏侯惇.*农垦法.*暂停.*10 天/s);
 assert.equal(serializeCampaign(s),before);
 // The original job has finished but the other participant is still busy.
 assignmentFor(s,'cao').action=null;
 assert.match(pendingOrdersMarkup(s),/data-preview="曹操[^"]*等待同行武将"/);
 assert.doesNotMatch(pendingOrdersMarkup(s),/data-action="campaign-order-stop"[^>]+data-officer="cao"/);
});

test('头像和提示中的自建姓名逐字转义',()=>{
 const html=officerItem({id:'a"b',name:'甲<乙>'},[['事务','丙&丁']]);
 assert.doesNotMatch(html,/<乙>/);
 assert.match(html,/data-art-portrait="a&quot;b"/);
 assert.match(html,/甲&lt;乙&gt;/);
 assert.match(html,/丙&amp;丁/);
});

test('解散的将领、兵员去向和前置科技在首层可读',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),p=newCommand(s,'draft',c.id);
 const u=c.units.find(u=>u.id==='dun'),before=serializeCampaign(s);
 assert.equal(removeCommandUnit(s,p,u.id),'');p.step='review';
 const markup=commandMarkup(s,{officerPick:p}).body;
 assert.match(markup,/data-art-portrait="dun"/);
 assert.ok(visible(markup).includes('解散，返还预备兵 '+u.troops.toLocaleString()+' 人'));
 const tech=visible(technologyMarkup(s,c));
 for(const name of ['军籍法','虎豹骑','工造'])assert.ok(tech.includes(name));
 assert.doesNotMatch(tech,/前置\s*1 项/);
 assert.equal(serializeCampaign(s),before);
});

test('同一使臣的两份回礼分别可查',()=>{
 const s=newCampaign(42,'guandu-200');
 assert.equal(setDiplomaticGoal(s,'friendship','sunce'),null);
 const html=assignmentPickerMarkup(s,{kind:'diplomacy-officer',city:'luoyang',direction:'friendship',query:'董昭'}).body;
 assert.match(html,/data-preview="名士荐书[^"]*人才接洽/);
 assert.match(html,/data-preview="工匠来投[^"]*设施建设/);
 assert.doesNotMatch(visible(html),/2 项/);
});
