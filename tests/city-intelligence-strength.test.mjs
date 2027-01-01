import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,findCampaignRoute,serializeCampaign,validateCampaign,advanceCampaignStep} from './helpers/auto-domestic-campaign.mjs';
import {diplomaticDay} from './helpers/diplomacy-campaign.mjs';
import {fieldFromCity} from './helpers/field-campaign.mjs';
import {observeFixtureCity} from './helpers/observed-city.mjs';
import {campaignInfoDetail} from '../campaign-info.mjs';
import {cityMilitary} from '../domestic.mjs';
import {reportedCityMilitary} from '../city-military.mjs';
import {WOUNDED_SHARE} from '../combat-rules.mjs';
import {cityIntelligence,cityVisible,intelligenceWorld,updateVision} from '../strategic-vision.mjs';
import {siegeMobilizationFixture} from './helpers/siege-mobilization.mjs';
import {advanceScouting,dispatchScout,scoutAssignment} from '../scouting.mjs';

const pingyuan='town-5', observer='cao';
const reload=s=>validateCampaign(JSON.parse(serializeCampaign(s)));
const resources=(s,id=pingyuan)=>campaignInfoDetail(s,'city',id,{finance:false}).sections.find(section=>section.id==='resources').html;
function shown(html,label){
  const value=html.replace(/<(?!\/?(?:dt|dd)\b)[^>]*>/g,'').match(new RegExp(`<dt>${label}</dt><dd>([\\d,]+)</dd>`));
  assert.ok(value,`missing city resource ${label}`);
  return Number(value[1].replaceAll(',',''));
}

function pingyuanColumn(){
  const s=newCampaign(293011,'guandu-200',observer);
  const city=s.cities.find(c=>c.id===pingyuan);
  assert.equal(cityVisible(s,pingyuan),false);
  const deployed=city.units.filter(u=>u.id!==city.governor&&u.troops>0).slice(0,1);
  const army=fieldFromCity(s,city.id,{ids:deployed.map(u=>u.id)});
  Object.assign(army,{target:'ye',route:findCampaignRoute(s,pingyuan,'ye',city.owner),task:'出征',cooldownDay:4});
  return {s,city,army};
}

for(const duration of [1,3]){
  test(`Pingyuan's 2,000 stationed plus 4,000 resident troops survive a day of ${duration===1?'expired':'continuing'} scout sight`,()=>{
    const {s,city,army}=pingyuanColumn();
    observeFixtureCity(s,pingyuan,observer,duration);
    assert.equal(shown(resources(s),'现役兵'),6000);
    diplomaticDay(s);
    assert.equal(s.campaign.day,2);
    assert.equal(army.location,pingyuan);
    assert.ok(!army.travel);
    // Reinforcements before the final day-one observation count in both reports.
    const current=cityMilitary(s,city).troops;
    assert.ok(current>=6000);
    for(const world of [s,reload(s)]){
      const report=cityIntelligence(world,pingyuan);
      assert.equal(report.visible,duration!==1);
      assert.equal(report.day,duration===1?1:2);
      assert.equal(shown(resources(world),'现役兵'),current);
    }
    if(duration===1){
      const oldDetail=campaignInfoDetail(s,'city',pingyuan);
      for(const u of army.units)assert.ok(oldDetail.sections.every(section=>!section.html.includes(u.name)));
      army.units[0].troops=0;
      city.units.find(u=>u.troops>0).troops=10;
      city.wounded+=300;
      updateVision(s);
      assert.deepEqual(campaignInfoDetail(s,'city',pingyuan),oldDetail);
      assert.deepEqual(campaignInfoDetail(reload(s),'city',pingyuan),oldDetail);
    }
  });
}

test('the final same-day observation tracks army-only changes and excludes troops of absent commanders',()=>{
  const {s,city,army}=pingyuanColumn();
  const away=city.units.find(u=>u.troops>0);
  away.mission={homeCity:pingyuan,faction:city.owner,targetCity:'ye',location:'ye',route:[],progress:0,phase:'work'};
  city.wounded=420;
  observeFixtureCity(s,pingyuan,observer,1);
  const live=resources(s);
  assert.equal(shown(live,'其中主将外出留城兵'),2000);
  assert.equal(shown(live,'现役兵'),6000);
  army.units[0].troops-=70;
  army.units[0].wounded+=35;
  updateVision(s);
  // Isolate the observation instant from unrelated daily healing and personnel work.
  s.campaign.day++;
  updateVision(s);
  const hidden=resources(s);
  assert.equal(cityIntelligence(s,pingyuan).day,1);
  assert.equal(shown(hidden,'现役兵'),6000-2000-70);
  assert.equal(shown(hidden,'伤兵'),420+35);
});

test('departure along the first road removes a column from the dated city count',()=>{
  const {s,city,army}=pingyuanColumn();
  observeFixtureCity(s,pingyuan,observer,1);
  army.travel={from:pingyuan,to:army.route[0],road:'main',progress:1};
  assert.equal(army.location,pingyuan);
  assert.equal(cityMilitary(s,city).troops,4000);
  updateVision(s);
  s.campaign.day++;
  updateVision(s);
  assert.equal(shown(resources(s),'现役兵'),4000);
});

test('a dated siege counts the defending army at its observed battlefield strength',()=>{
  const {s,c}=siegeMobilizationFixture();
  advanceCampaignStep(s);
  const siege=s.campaign.battles.find(b=>b.kind==='siege'&&b.cityId===c.id);
  const defender=s.armies.find(a=>a.defense&&siege.armyIds.includes(a.id));
  const witness=Object.keys(s.campaign.vision.factions).find(f=>!cityVisible(s,c.id,f));
  assert.ok(witness);
  observeFixtureCity(s,c.id,witness,1);
  const initial=cityMilitary(s,c);
  const defendingSide=siege.battle.sides[1-siege.attackSide];
  const guard=defendingSide.units.find(u=>u.armyId===defender.id&&u.hp>=200);
  guard.hp-=200;
  guard.battleDamage=(guard.battleDamage||0)+200;
  const observed=cityMilitary(s,c);
  assert.equal(observed.troops,initial.troops-200);
  assert.equal(observed.wounded,initial.wounded+Math.floor(200*WOUNDED_SHARE));
  updateVision(s);
  s.campaign.day++;
  updateVision(s);
  assert.equal(cityVisible(s,c.id,witness),false);
  const hidden=resources(intelligenceWorld(s,witness),c.id);
  assert.equal(shown(hidden,'现役兵'),observed.troops);
  assert.equal(shown(hidden,'伤兵'),observed.wounded);
});

test('dated city reports must contain their observed armies',()=>{
  const {s}=pingyuanColumn();
  observeFixtureCity(s,pingyuan,observer,1);
  diplomaticDay(s);
  const saved=JSON.parse(serializeCampaign(s));
  delete saved.campaign.vision.factions[observer].cities[pingyuan].data.observedArmies;
  assert.throws(()=>validateCampaign(saved),/战争迷雾情报/);
});

test('a passing scout reports resident and stationed troops together on first contact',()=>{
  const s=newCampaign(682791,'guandu-200'),target='town-12';
  const c=s.cities.find(c=>c.id===target);
  fieldFromCity(s,target,{ids:['person-342']});
  assert.equal(cityMilitary(s,c).troops,6000);
  assert.equal(dispatchScout(s,'ye','ju',target,{faction:'yuan',scheduled:true}),null);
  const task=scoutAssignment(s,'ju');
  const contact=()=>task.contacts.find(row=>row.key==='city:'+target);
  for(let day=0;day<=task.plannedDays&&!contact();day++){
    advanceScouting(s);
    if(!contact())s.campaign.day++;
  }
  assert.ok(contact());
  const event=s.campaign.personnelEvents.find(e=>e.id===`scout:${task.id}:city:${target}:intel`);
  assert.ok(event);
  assert.match(event.text,/兵力\s*6,?000\s*人/);
  assert.equal(reportedCityMilitary(contact().report.data).troops,6000);
});

test('a saved garrison observation rejects negative strength and duplicate columns',()=>{
  const {s}=pingyuanColumn();
  observeFixtureCity(s,pingyuan,observer,1);
  const saved=serializeCampaign(s);
  for(const change of [
    rows=>{rows[0].troops=-1;},
    rows=>{rows.push({...rows[0]});}
  ]){
    const copy=JSON.parse(saved);
    change(copy.campaign.vision.factions[observer].cities[pingyuan].data.observedArmies);
    assert.throws(()=>validateCampaign(copy),/战争迷雾情报/);
  }
});
