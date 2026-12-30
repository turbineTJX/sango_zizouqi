import {relationChange} from './officer-bands.mjs';
import {campaignDate} from './national-scenarios.mjs';
import {DOMESTIC_INCIDENTS,incidentFor,domesticIncidentText} from './domestic-incidents.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './map-node-data.mjs';
import {detailLink} from './ui-detail-table.mjs';
import {CITY_EVENTS,grainAtRisk,isGrainRisk,researchExamples} from './city-events.mjs';
import {ACTIONS,DIRECTIONS} from './domestic-designs.mjs';
import {rescueCovers} from './domestic-candidates.mjs';
import {residentOfficer} from './city-personnel.mjs';
import {remainingDaysText} from './number-rules.mjs';

function eventDetail(s,c,e){
 const rule=CITY_EVENTS[e.kind],def=ACTIONS[rule.action],days=e.expires-s.campaign.day+1;
 const entries=s.campaign.domestic.assignments.filter(a=>a.cityId===c.id&&a.direction===def.direction);
 const work=entries.find(a=>{
  const key=a.action?.key||a.proposal?.pick.key;
  return key===rule.action||key&&rescueCovers(residentOfficer(s,a.officerId)?.unit,ACTIONS[key],e);
 });
 const name=a=>OFFICER_BY_ID[a.officerId].name;
 const status=work?name(work)+(work.proposal?'待批准':work.action.paused?'已暂停':'办理中，尚需'+remainingDaysText(work.action.remaining)+'天'):
  entries.length?entries.map(name).join('、')+'在任':'尚未委任';
 const rows=[['期限','',campaignDate(s,{day:e.expires})+'到期，含今日还剩'+days+'天']];
 if(isGrainRisk(e)){
  const loss=grainAtRisk(e);
  rows.push(['风险','',loss?(e.kind==='disaster'?'到期旬末最多少收':'到期日库存最多损失')+loss+'粮':'已保全，到期无需再办']);
  if(e.saved)rows.push(['处置','', '损失上限从'+e.amount+'降至'+loss+'粮']);
  if(loss)rows.push([def.name,'',def.cost+'金，常规工期'+def.days+'天。'+(days<def.days?'按常规工期已来不及新办':'最迟'+campaignDate(s,{day:e.expires-def.days+1})+'开工')]);
 }else{
  const types=researchExamples(s,c);
  rows.push(['研制','',types?'可研方向有'+types+'，须满足人手和经费条件':'本城暂时没有可研项目'],
   [def.name,'','研制速度为常规的'+def.value+'%，按项目收费，续研不再付费']);
 }
 rows.push([DIRECTIONS[def.direction]+'负责人','',status]);
 return {name:c.name+' · '+rule.name,rows};
}
export function cityEventMarkup(s,city=null,direction=null){
 const events=(city?[city]:s.cities).filter(c=>c.owner===playerFaction(s)).flatMap(c=>
  c.domestic.opportunities.filter(e=>e.expires>=s.campaign.day&&(!direction||ACTIONS[CITY_EVENTS[e.kind].action].direction===direction)).map(e=>({c,e})));
 if(!events.length)return '';
 const priority=e=>isGrainRisk(e)?(grainAtRisk(e)?0:2):1;
 events.sort((a,b)=>Number(priority(a.e)===2)-Number(priority(b.e)===2)||a.e.expires-b.e.expires||priority(a.e)-priority(b.e));
 const {c,e}=events[0],risk=isGrainRisk(e)&&grainAtRisk(e)>0;
 const items=events.map(({c,e})=>eventDetail(s,c,e));
 const label=detailLink(items.length===1?items[0].name:'城中近况',items,items.length>1?'查看全部 '+items.length+' 项':'查看详情');
 return '<p class="domestic-incident-signal '+(risk?'concern':'favorable')+'" data-city-event="'+e.kind+'">'+
  (city?'':c.name+' · ')+CITY_EVENTS[e.kind].name+' · '+(isGrainRisk(e)?(risk?'最多'+(e.kind==='disaster'?'少收':'损失')+grainAtRisk(e)+'粮':'已保全')+' · ':'')+
  '余'+(e.expires-s.campaign.day+1)+'天　'+label+'</p>';
}
const concern=e=>e.chance<0||e.relationDelta<0;
export function incidentWorkMarkup(s,a){
 if(mapNode(s,a.cityId)?.owner!==playerFaction(s)||a.action?.incidentId===null)return '';
 const r=s.campaign.domestic.incidents.events.find(r=>r.id===a.action?.incidentId);if(!r)return '';
 const e=DOMESTIC_INCIDENTS[r.code],active=!!incidentFor(s,a),names=r.participants.map(p=>OFFICER_BY_ID[p.id].name).join('、');
 return `<small class="domestic-incident-signal ${concern(e)?'concern':'favorable'} ${active?'':'inactive'}" data-domestic-incident="${r.id}">${detailLink('内政纪事',[{name:e.name,rows:[['参与武将','',names],['纪事','',domesticIncidentText(s,r)],['状态','',active?'当前事务生效':'当前协作或工作条件不满足']]}],e.name)}${active?' · 本轮生效':' · 暂不生效'}</small>`;
}
export function cityIncidentMarkup(s,c){
 if(c.owner!==playerFaction(s))return '';
 // The faction menu opens in planning, after the turn that generated the report.
 const planning=s.campaign.phase==='planning';
 const period=Math.floor((s.campaign.day-1)/10)+(planning?0:1);
 return s.campaign.domestic.incidents.events.filter(r=>r.cityId===c.id&&r.turn===period&&r.participants[0].faction===c.owner).map(r=>{
  const e=DOMESTIC_INCIDENTS[r.code];
  const rows=[['当事人','',OFFICER_BY_ID[r.sourceOfficerId].name+'、'+OFFICER_BY_ID[r.otherOfficerId].name]];
  const key=e.story?.resource;
  if(key)rows.push([({gold:'金',grain:'粮',manpower:'预备兵'})[key],'',r.resources.before[key]+' → '+r.resources.after[key]]);
  rows.push(['交情','',relationChange(r.relationship)],['纪事','',domesticIncidentText(s,r)]);
  const label=detailLink('内政纪事',[{name:e.name,rows}],e.name);
  return '<p class="domestic-incident-signal '+(concern(e)?'concern':'favorable')+'" data-city-incident="'+r.id+'">'+(planning?'上旬纪事 · ':'')+label+' · '+campaignDate(s,{day:r.day})+' · 已结算</p>';
 }).join('');
}
