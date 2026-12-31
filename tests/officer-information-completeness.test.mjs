import {loyaltyText,relationText,OFFICER_BANDS} from '../officer-bands.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign,launchExpedition} from './helpers/auto-domestic-campaign.mjs';
import {campaignOfficers} from '../strategic-roster.mjs';
import {factionDirectoryMarkup,factionDirectoryRows} from '../faction-directory.mjs';
import {campaignInfoDetail,campaignInfoMarkup,campaignInfoIndex} from '../campaign-info.mjs';
import {relationshipInfo,setRelationshipType} from '../relationships.mjs';
import {officerDetailMarkup} from '../officer-roster.mjs';
import {OFFICER_CATALOG} from '../officer-catalog.mjs';
import {aptitudesMarkup} from '../aptitude-display.mjs';
import {troopAptitude} from '../tactic-learning.mjs';
import {troopTypes} from '../troop-equipment.mjs';
import {TROOPS} from '../engine.mjs';
const families=['spear','halberd','cavalry','archer','ship'],grades=['生疏','熟练','精通','卓绝'];
const readAptitudes=html=>[...html.matchAll(/data-aptitude-family="([^"]+)">(<span class="troop-emblem"[^>]*>.*?<\/span>)<b>([^<]+)<\/b>/g)].map(m=>[m[1],m[3]]);

test('the ordinary roster shows all four land grades and the separate naval grade',()=>{
 for(const u of OFFICER_CATALOG){
  const html=officerDetailMarkup(u.id);
  assert.deepEqual(readAptitudes(html),families.map(id=>[id,grades[u.aptitudes[id]]]));
 }
 const custom={id:'unregistered-officer',type:'spear',aptitudes:{spear:0,halberd:1,cavalry:2,archer:3}};
 assert.deepEqual(readAptitudes(aptitudesMarkup(custom)),[['spear','生疏'],['halberd','熟练'],['cavalry','精通'],['archer','卓绝']]);
 for(const type of troopTypes())assert.equal(troopAptitude({...custom,type}),custom.aptitudes[TROOPS[type].family]);
});

test('roster aptitude columns sort by actual rank in both directions without changing the campaign',()=>{
 const s=newCampaign(203,'guandu-200'),before=JSON.stringify(s),people=campaignOfficers(s);
 for(const family of families)for(const direction of ['asc','desc']){
  const html=factionDirectoryMarkup(s,'officer',{tab:'aptitudes',sort:family,direction});
  const ids=[...html.matchAll(/data-action="faction-object" data-kind="officer" data-id="([^"]+)"/g)].map(m=>m[1]);
  const actual=ids.map(id=>troopAptitude(people.find(r=>r.unit.id===id).unit,family));
  assert.equal(ids.length,people.length);
  assert.deepEqual(actual,[...actual].sort((a,b)=>direction==='asc'?a-b:b-a));
 }
 assert.equal(JSON.stringify(s),before);
});

test('武将基本页显示五维和性格，忠诚与薪册一致，个人交情另查',()=>{
 const s=newCampaign(417,'guandu-200','cao'),id=s.cities.find(c=>c.id==='town-18').governor;
 assert.equal(setRelationshipType(s,id,'cao','friendly',64),null);
 for(const value of [42,0,100]){
  s.campaign.domestic.loyalty[id]=value;
  const before=JSON.stringify(s),field='<dt>忠诚</dt><dd>'+loyaltyText(value)+'</dd>';
  const basic=campaignInfoMarkup(s,{type:'officer',id,objectOnly:true}).body;
  assert.ok(basic.includes(field));
  assert.equal((basic.match(/<dt>忠诚<\/dt>/g)||[]).length,1);
  assert.doesNotMatch(basic,/与主君|忠诚变化|变化概率|relationship-list|data-treasure-slot|<dd>无<\/dd>/);
  assert.match(basic,/<div class="officer-ratings"[^]*<polygon class="rating-polygon"[^]*统率[^]*武力[^]*智力[^]*政治[^]*魅力/);
  assert.match(basic,/<dt>性情<\/dt><dd>冷静<\/dd>[^]*<dt>志向<\/dt><dd>随势<\/dd>[^]*<dt>情义<\/dt><dd>平常<\/dd>/);
  assert.ok(campaignInfoMarkup(s,{type:'officer',id,page:'基本'}).body.includes(field));
  const payroll=factionDirectoryMarkup(s,'officer',{tab:'payroll',query:'钟繇'});
  assert.equal(payroll.match(/data-field="loyalty"[^>]*>([^<]+)<\/td>/)?.[1],loyaltyText(value));
  assert.equal(JSON.stringify(s),before);
 }
 assert.doesNotMatch(campaignInfoMarkup(s,{type:'officer',id:'cao'}).body,/与主君交情/);
});

test('交情只在人物详情生成，完整列出其他已知人物，可查询、排序和互查',()=>{
 const s=newCampaign(417,'guandu-200','cao'),id=s.cities.find(c=>c.id==='town-18').governor;
 const officers=campaignInfoIndex(s).officer,other=officers.find(r=>![id,'cao'].includes(r.unit.id)).unit;
 assert.equal(setRelationshipType(s,id,'cao','friendly',64),null);
 assert.equal(setRelationshipType(s,id,other.id,'disliked',9),null);
 const before=JSON.stringify(s);
 const render=(params={})=>campaignInfoMarkup(s,{type:'officer',id,page:'交情',objectOnly:true,...params}).body;
 const rows=html=>[...html.matchAll(/<tr><td><button [^>]*data-kind="officer" data-id="([^"]+)">[^<]*<\/button><\/td><td>[^<]*<\/td><td>([^<]+)<\/td><td [^]*?<span class="relation-score [^"]*">([^<]+)<\/span><\/td><\/tr>/g)].map(([,id,label,score])=>({id,label,score}));
 const list=rows(render());
 assert.equal(list.length,officers.length-1);
 assert.deepEqual(new Set(list.map(r=>r.id)),new Set(officers.map(r=>r.unit.id).filter(peer=>peer!==id)));
 for(const row of list){
  const {type,score}=relationshipInfo(id,row.id,s.relationshipScores,s.relationshipTypes);
  assert.deepEqual(row,{id:row.id,label:({spouse:'夫妻',parent:'亲子',sworn:'结义'})[type]||'—',score:relationText(score)});
 }
 assert.equal(list[0].score,'亲密');
 assert.ok(list.some(r=>r.id===other.id&&r.score==='交恶'));
 assert.ok(list.some(r=>r.id==='cao'&&r.score==='友好'));
 assert.deepEqual(rows(render({query:'交恶'})),list.filter(r=>r.score==='交恶'));
 assert.equal(rows(render({query:'曹操'})).length,officers.filter(r=>r.unit.id!==id&&r.faction==='cao').length);
 assert.equal(rows(render({query:'曹操'}))[0].id,'cao');
 assert.deepEqual(rows(render({id:other.id,query:' 钟繇 '})),[{id,label:'—',score:'交恶'}]);
 for(const direction of ['asc','desc']){
  const scores=rows(render({sort:'score',direction})).map(r=>OFFICER_BANDS.relationship.labels.indexOf(r.score));
  assert.deepEqual(scores,list.map(r=>OFFICER_BANDS.relationship.labels.indexOf(r.score)).sort((a,b)=>direction==='asc'?a-b:b-a));
 }
 assert.match(render({query:'"><script>'}),/没有匹配的武将/);
 assert.doesNotMatch(render({query:'"><script>'}),/<script>/);
 assert.doesNotMatch(render({type:'unit'}),/relationship-list|data-page="交情"/);
 assert.equal(JSON.stringify(s),before);
});

test('information categories stay separate, display live loyalty and do not invent a troop for unprepared officers',()=>{
 const s=newCampaign(203,'guandu-200'),ix=campaignInfoIndex(s),u=ix.unit[0].unit,unprepared=ix.officer.find(r=>!r.prepared);
 s.campaign.domestic.loyalty[u.id]=61;const before=JSON.stringify(s);
 for(const [page,ids]of [['基本',['overview','status','ratings']],['兵种适性',['aptitudes']],['特性',['traits']],['羁绊',['bonds']]]){
  const html=campaignInfoMarkup(s,{type:'officer',id:u.id,page,objectOnly:true}).body;
  assert.deepEqual([...html.matchAll(/data-info-section="([^"]+)"/g)].map(m=>m[1]),ids);
  if(page==='兵种适性')assert.deepEqual(readAptitudes(html),families.map(id=>[id,grades[troopAptitude(u,id)]]));
  if(page==='基本')assert.match(html,/<dt>忠诚<\/dt><dd>安分<\/dd>/);
 }
 assert.ok(!campaignInfoDetail(s,'officer',unprepared.unit.id).sections.some(x=>x.id==='troops'||x.id==='combat'));
 assert.doesNotMatch(campaignInfoMarkup(s,{type:'officer',id:unprepared.unit.id,objectOnly:true}).body,/officer-troops|data-kind="unit"/);
 assert.ok(campaignInfoDetail(s,'unit',u.id).sections.some(x=>x.id==='combat'));
 const bonds=factionDirectoryMarkup(s,'officer',{tab:'bonds'});
 assert.match(bonds,/data-kind="bond"/);assert.doesNotMatch(bonds,/data-kind="trait"/);
 for(const row of factionDirectoryRows(s,'unit')){
  const unit=ix.unit.find(r=>r.unit.id===row.id).unit;
  assert.equal(row.type,TROOPS[unit.type].name);assert.equal(row.aptitude,troopAptitude(unit));
 }
 assert.equal(JSON.stringify(s),before);
});

test('every generated information section is reachable through a visible dossier page for all five object types',()=>{
 const s=newCampaign(203,'guandu-200'),c=s.cities.find(c=>c.id==='xuchang'),ids=c.units.slice(0,2).map(u=>u.id);
 assert.equal(launchExpedition(s,{kind:'expedition',cityId:c.id,officerIds:ids,leader:ids[0],advisor:ids[1],target:'chenliu',policy:'auto'}),null);
 const before=JSON.stringify(s),ix=campaignInfoIndex(s);
 for(const type of ['city','army','unit','officer','faction']){
  // Pick a serving field officer so there is an actual command to show.
  const entry=type==='officer'?ix.officer.find(r=>r.army):ix[type][0],id=entry.unit?.id||entry.id;
  const detail=campaignInfoDetail(s,type,id),body=campaignInfoMarkup(s,{type,id,objectOnly:true}).body;
  const pending=new Set([null]),shown=new Set();
  for(const page of pending){
   const markup=page?campaignInfoMarkup(s,{type,id,page,objectOnly:true}).body:body;
   for(const [,link]of markup.matchAll(/data-action="campaign-info-page" data-page="([^"]+)"/g))pending.add(link);
   for(const [,key]of markup.matchAll(/data-info-section="([^"]+)"/g))shown.add(key);
  }
  if(type==='officer'){
   assert.deepEqual(shown,new Set(['overview','status','ratings','traits','aptitudes','family','relationships','bonds','tactics','stratagems','historicalProfile','activity']));
   assert.ok(body.includes('data-kind="army" data-id="'+entry.army.id+'"'));
   assert.ok(body.includes('data-kind="unit" data-id="'+id+'"'));
  }else for(const section of detail.sections)assert.ok(shown.has(section.id),type+" missing "+section.title);
 }
 assert.equal(JSON.stringify(s),before);
});
