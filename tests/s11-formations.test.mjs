import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILTIN_SCENARIOS,nationalScenario} from '../national-scenarios.mjs';
import {S11_FORMATIONS} from '../data/design/s11-formations.mjs';
import {FIELD_BONDS} from '../data/design/field-bonds.mjs';
import {OFFICER_BY_ID,emptyRelations,officerTemplate,scenarioFormations,withOfficerLibrary} from '../officer-catalog.mjs';
import {lockDeployment,makeOfficer,stepBattle,validateSave} from '../engine.mjs';
import {generateBattle} from '../battle-generator.mjs';
import {emptyEquipment} from '../troop-equipment.mjs';
import {emptyOfficerLibrary} from '../officer-library-data.mjs';
import {partnerIds,rank} from '../field-rules.mjs';
import {personalBondStrength,sideBondDetails} from '../bond-state.mjs';
import {bondOverview,formationRows} from '../bond-reference.mjs';
import {bondsMarkup,bondSummary,bondContributors,bondDetail,personalBondsMarkup} from '../bond-display.mjs';

const docs=BUILTIN_SCENARIOS.filter(s=>s.series==='血色衣冠').map(s=>nationalScenario(s.id).customDocument);
const doc=docs.find(d=>d.name==='血色衣冠');
const idOf=name=>doc.officerLibrary.officers.find(o=>o.name===name).id;
const unit=id=>({...makeOfficer(id,3000),status:'active',side:0,hp:3000});
const team=(...names)=>names.map(n=>unit(idOf(n)));
const battle=units=>({sides:[{units},{units:[]}],deploymentLocked:true,tick:5});

test('SP11 pairs use real officers from the same city in all 70 main garrisons and scale down to a two-person force',()=>{
 const pairs=new Set(),bonuses=new Set(),people=new Set(),types=new Set();
 assert.equal(new Set(S11_FORMATIONS.map(row=>row[0])).size,S11_FORMATIONS.length);
 for(const d of docs)withOfficerLibrary(d.officerLibrary,()=>{
  const serving=d.officers.filter(o=>o.state==='serving');
  const canPair=roster=>{
   const ids=new Set(roster.map(o=>o.id));
   return scenarioFormations.some(f=>ids.has(f.lead)&&f.peers.some(id=>ids.has(id)));
  };
  for(const f of d.forces){
   const roster=serving.filter(o=>o.faction===f.id);
   if(d.name.endsWith('帝星联盟'))assert.equal(roster.length,1);
   else assert.ok(canPair(roster.filter(o=>o.troops>0)),d.name+f.name);
  }
  if(d===doc){
   const cities=Object.values(Object.groupBy(serving,o=>o.cityId));
   assert.equal(cities.length,70);
   for(const roster of cities)assert.ok(canPair(roster),roster[0].cityId);
   assert.equal(cities.filter(roster=>canPair(roster.filter(o=>o.troops>0))).length,52);
  }
  assert.equal(scenarioFormations.length,241);
  for(const {title,bond,lead,peers} of scenarioFormations){
   types.add(bond);
   const n=officerTemplate(lead).bonds[bond];
   assert.ok(n>0,title);
   for(const peer of peers){
    const a=OFFICER_BY_ID[lead].name,buddy=OFFICER_BY_ID[peer].name;
    people.add(a);people.add(buddy);
    pairs.add([a,buddy].sort().join('|'));
    bonuses.add([a,buddy,bond].join('|'));
    const b=battle([unit(lead),unit(peer)]),expected=n+(officerTemplate(peer).bonds[bond]||0)+1;
    const detail=sideBondDetails(b,0)[bond];
    assert.equal(detail.points,expected,title);
    assert.equal(detail.partnerPoints,1,title);
    assert.equal(rank(b,0,bond),detail.tier+1,title);
    assert.ok(detail.tier>=1,title);
   }
  }
 });
 assert.deepEqual([pairs.size,bonuses.size,types.size,people.size],[308,323,29,373]);
 assert.equal(scenarioFormations.length,0);
 assert.ok(!bondOverview().groups.some(g=>g.name==='阵容'));
 assert.ok(!bondOverview().groups.some(g=>g.name==='求贤'));
});

test('本篇求贤只给收集线索，七大势力各两条，小势力在境内有机会招到搭档',()=>{
 withOfficerLibrary(doc.officerLibrary,()=>{
  const large=['秦','西汉','东汉','隋','李唐','赵宋','明'];
  const pursuits=scenarioFormations.filter(f=>f.pursuit);
  const rows=bondOverview().groups.find(g=>g.name==='求贤').rows;
  assert.equal(rows.length,49);
  assert.equal(pursuits.length,49);
  let small=0;
  for(const force of doc.forces){
   const house=force.name.split('·')[0],routes=pursuits.filter(f=>f.pursuit.house===house);
   const home=doc.officers.filter(o=>o.faction===force.id&&o.state==='serving');
   assert.equal(routes.length,large.includes(house)?2:1,house);
   if(home.length<6)small++;
   for(const {title,lead,peers,guest,bond} of routes){
    const host=lead===guest?peers[0]:lead;
    assert.ok(home.some(o=>o.id===host),house);
    const target=doc.officers.find(o=>o.id===guest);
    assert.equal(target.state,'free',title);
    if(home.length<6)assert.equal(doc.cities.find(c=>c.id===target.cityId).owner,force.id,house);
    const b=battle([unit(host),unit(guest)]),details=()=>sideBondDetails(b,0)[bond];
    assert.equal(details().partnerPoints,1,title);
    assert.ok(details().tier<FIELD_BONDS[bond].actions.length,title);
    const row=rows.find(r=>r[0]==='本篇·'+house&&r[2].includes(title));
    assert.ok(row[2].includes(OFFICER_BY_ID[guest].name),title);
    assert.ok(row[2].endsWith(' '+details().points+' 点'),title);
    assert.ok(row[3].split('\n')[0].includes(' '+details().points+' 点'),title);
    b.sides[0].units[1].status='reserve';
    assert.equal(details()?.partnerPoints,undefined,title);
   }
  }
  assert.equal(small,11);
  const points=(key,...names)=>sideBondDetails(battle(team(...names)),0)[key].points;
  assert.equal(points('bondSpear','白起','姜维'),4);
  assert.equal(points('bondSpear','白起','姜维','王翦'),5);
  assert.equal(points('bondRider','张辽','吕布'),3);
  assert.equal(points('bondMight','刘备','关羽','张飞'),3);
  assert.equal(points('bondScheme','孙膑','陈平','张良'),5);
  assert.equal(points('bondVanguard','苏定方','罗士信','秦琼','李世民'),4);
  assert.equal(points('bondWind','田单','诸葛恪'),4);
  assert.equal(points('bondWind','岑彭','甘宁'),4);
  assert.equal(points('bondFleet','周瑜','甘宁'),4);
  assert.equal(points('bondFleet','周瑜','甘宁','吕蒙','陆逊'),6);
  assert.equal(points('bondFleet','顾全武','钱元瓘','郑和'),5);
  assert.equal(points('bondFleet','王潮','俞大猷'),2);
  assert.equal(points('bondFleet','王潮','俞大猷','郑成功'),4);
  const altered=structuredClone(doc.officerLibrary);
  altered.officers.find(o=>o.name==='俞大猷').name='同槽新人';
  withOfficerLibrary(altered,()=>assert.doesNotMatch(JSON.stringify(bondOverview()),/闽海募舟/));
 });
});

test('a non-holder can discover their partner without acquiring a personal bonus or counting before arrival',()=>{
 withOfficerLibrary(doc.officerLibrary,()=>{
  const units=team('王潮','王审知'),[lead,peer]=units,b=battle(units),key='bondVanguard';
  const before=structuredClone(units);
  assert.equal(personalBondStrength(peer).points,0);
  assert.match(personalBondsMarkup(peer),/闽中兄弟/);
  assert.match(bondsMarkup(units),/同阵 \+1/);
  assert.match(bondsMarkup([lead,{...peer,arrivalTick:2}]),/待搭档/);
  assert.match(bondsMarkup([peer]),/待王潮/);
  assert.deepEqual(bondContributors([],b,0,key).map(u=>[u.name,u.points,!!u.partner]),[['王潮',1,false],['王审知',1,true]]);
  const row=bondSummary([],b)[0];
  assert.equal(row.holders,1);
  assert.equal(bondDetail(row,units).groups[0].rows[0][0],'闽中兄弟');
  assert.ok(!JSON.stringify(bondDetail(row)).includes('王审知 +1'));
  assert.deepEqual(units,before);
  for(const index of [0,1])for(const off of [{hp:0},{status:'reserve'},{isDecoy:true},{withdrawing:true},{field:{turnedUntil:6}},{statuses:{stasis:{until:6}}}]){
   const changed=structuredClone(units);
   Object.assign(changed[index],off);
   const state=battle(changed);
   assert.equal(rank(state,0,key),0);
   assert.equal(sideBondDetails(state,0)[key]?.points??0,index===0?0:1);
   assert.equal(partnerIds(changed,key,state).size,0);
  }
  b.sides[0].retreat=true;
  assert.deepEqual(sideBondDetails(b,0),{});
 });
});

test('SP11 plans count each optional companion once and respect the named core, even at five points',()=>{
 withOfficerLibrary(doc.officerLibrary,()=>{
  assert.equal(sideBondDetails(battle(team('武曌','萧绰','吕雉')),0).bondHeroine.partnerPoints,undefined);
  const units=team('萧绰','武曌','吕雉','韩德让','耶律斜轸'),b=battle(units),key='bondHeroine';
  const summary=()=>sideBondDetails(b,0)[key];
  assert.equal(summary().points,5);
  assert.equal(summary().missing,'秦良玉');
  assert.equal(rank(b,0,key),3);
  units.push({...units[3]},...team('秦良玉'));
  assert.equal(summary().points,7);
  assert.equal(summary().partnerPoints,2);
  assert.equal(rank(b,0,key),4);
  units[0].status='reserve';
  assert.equal(summary().points,4);
  assert.equal(summary().partnerPoints,undefined);
  const han=idOf('韩信'),rows=formationRows(han);
  assert.ok(rows.some(([name])=>name==='汉中戟阵'));
  assert.ok(rows.some(([name])=>name==='萧何追贤'));
  const other=docs.find(d=>d.name.endsWith('三军夺帅'));
  assert.doesNotMatch(JSON.stringify(rows),/李左车/);
  withOfficerLibrary(other.officerLibrary,()=>assert.match(JSON.stringify(formationRows(han)),/李左车/));
  assert.deepEqual(formationRows(han),rows);
  const altered=structuredClone(doc.officerLibrary);
  altered.officers.find(o=>o.name==='王审知').name='同槽新人';
  withOfficerLibrary(altered,()=>assert.doesNotMatch(JSON.stringify(bondOverview()),/闽中兄弟/));
 });
});

for(const [key,names,gear] of [
 ['bondFleet',['杨素','贺若弼','韩擒虎','侯瑱'],'ship'],
 ['bondSiege',['王濬','张华','杜预','卫瓘','蒙骜'],'ram'],
 ['bondEngineer',['鲁班','墨翟']],
 ['bondHeroine',['武曌','萧绰','吕雉','秦良玉']]
])test('SP11 full formation produces a real battle receipt and survives reload · '+key,()=>{
 const foes=['李流','李庠','孟知祥','李仁罕'];
 const officers=doc.officerLibrary.officers.filter(o=>[...names,...foes].includes(o.name)).map(o=>({...o,relations:emptyRelations()}));
 withOfficerLibrary({...emptyOfficerLibrary(),officers},()=>{
  const entries=(team,item)=>team.map(n=>({id:idOf(n),type:'halberd',troops:3000,level:5,retreatAt:null,
   equipment:{...emptyEquipment(),...(item==='ship'?{ship:item}:item==='ram'?{siege:item}:{})}}));
  const state=generateBattle({terrain:gear==='ship'?'river':'land',battleKind:gear==='ram'?'siege':'field',
   seed:319,gateHp:50000,shieldPercent:0,ownTeam:entries(names,gear),enemyTeam:entries(foes,gear==='ship'?gear:null)});
  const b=state.battle;
  assert.equal(lockDeployment(b),null);
  assert.deepEqual(new Set(b.sides[0].field.full[key].members),new Set(names.map(idOf)));
  const step=value=>stepBattle(value,{aiSides:[0,1]});
  for(let n=0;n<12&&!b.result;n++)step(b);
  const resumed=validateSave(structuredClone(state)).battle;
  for(let n=0;n<60&&!b.result;n++){step(b);step(resumed);}
  assert.ok(b.sides[0].field.receipts[key]?.amount>0);
  assert.deepEqual(resumed,b);
  validateSave(structuredClone(state));
 });
});
