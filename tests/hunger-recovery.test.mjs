import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,dailySupply,serializeCampaign,validateCampaign} from '../strategic-campaign.mjs';
import {prepareCityUnits,prepareDepartureUnits} from '../campaign-muster.mjs';
import {cityBudgetMarkup} from '../city-budget.mjs';
import {newCommand,commandMarkup} from '../strategic-command.mjs';
import {strategicView} from '../strategic-view.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {hungerPenalty} from '../army-supply.mjs';

const home=s=>s.cities.find(c=>c.id==='xuchang');
const restore=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
function starved(){
 const s=newCampaign(203,'guandu-200'),c=home(s);
 c.grain=0;
 for(const n of [3500,3500,3150,2835,0]){
  dailySupply(s);
  assert.equal(c.units.reduce((sum,u)=>sum+u.troops,0),n);
 }
 assert.equal(c.hunger,5);
 assert.equal(c.units.length,0);
 c.grain=2749;
 return s;
}

test('empty cities and cities with an empty unit recover equally after starvation, including across a save',()=>{
 const empty=starved(),roster=structuredClone(empty);
 assert.equal(prepareCityUnits(roster,'xuchang',['cao']),null);
 for(const s of [empty,roster]){
  let current=s;
  for(let i=1;i<=10;i++){
   dailySupply(current);
   assert.equal(home(current).hunger,Math.max(0,5-i));
   assert.equal(home(current).grain,2749);
   if(i===2)current=restore(current);
  }
  assert.equal(prepareDepartureUnits(current,'xuchang',['chu'],{chu:'spear'},false,{chu:2400}),null);
  dailySupply(current);dailySupply(current);
  assert.equal(home(current).units.find(u=>u.id==='chu').troops,2400);
  assert.equal(home(current).grain,2701);
  assert.equal(serializeCampaign(restore(current)),serializeCampaign(current));
 }
});

test('refilling the granary does not instantly clear a real shortage or exempt new soldiers',()=>{
 const s=starved(),c=home(s);
 assert.equal(prepareDepartureUnits(s,'xuchang',['chu'],{chu:'spear'},false,{chu:2400}),null);
 const p=newCommand(s,'expedition',c.id);
 Object.assign(p,{step:'review',selected:['chu'],leader:'chu',advisor:'chu',destination:'chenliu'});
 const before=serializeCampaign(s),budget=cityBudgetMarkup(s,c),review=commandMarkup(s,{officerPick:p,personnel:{}},'').body;
 assert.equal(serializeCampaign(s),before);
 dailySupply(s);assert.equal(c.units[0].troops,2160);
 dailySupply(s);assert.equal(c.units[0].troops,1944);
 dailySupply(s);assert.equal(c.units[0].troops,1944);
 for(const text of [budget,review]){
  assert.ok(text.includes('缺粮')&&text.includes('减员')&&text.includes('解散'));
 }
});

test('fractional shortages display the current penalty without rounding up to a later threshold',()=>{
 const s=newCampaign(203,'guandu-200'),a=fieldFromCity(s,'xuchang',{ids:['dun']});
 for(const [hunger,days] of [[.209,'不足 1 天'],[.99,'不足 1 天'],[1,'已满 1 天'],[2.95,'已满 2 天'],[3,'已满 3 天'],[4.58,'已满 4 天']]){
  a.hunger=hunger;
  const markup=strategicView(s,{strategyTab:'army',army:a.id,mapPanelOpen:true},{retainMap:true});
  const status=markup.match(/<div class="supply-status[^>]*>(.*?)<\/div>/s)?.[1]||'';
  assert.ok(status.includes(days),status);
  assert.ok(status.includes(Math.round(hungerPenalty(a)*100)+'%'),status);
 }
});
