import {cityLeadUse} from './technology-opportunities.mjs';
import {governorAdaptation,opportunityName,opportunityBenefit,opportunityEnd,opportunityReady,opportunityUse,localOpportunities} from './city-opportunities.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {playerFaction} from './player-faction.mjs';
import {mapNode} from './map-node-data.mjs';
import {listDetail} from './ui-detail-table.mjs';

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function opportunityPanel(s,{cityId=null,envoys=false}={}){
 if(!s.campaign.domestic.leads?.length)return '';
 const own=playerFaction(s),day=s.campaign.day;
 const leads=s.cities.filter(c=>c.owner===own&&(!cityId||c.id===cityId))
  .flatMap(c=>localOpportunities(s,c)).filter(o=>!envoys||o.kind==='merchant'||cityLeadUse(mapNode(s,o.cityId),o.kind)?.kind==='envoy')
  .sort((a,b)=>opportunityEnd(a)-opportunityEnd(b)||a.day-b.day);
 if(!leads.length)return '';
 const rows=leads.map(o=>{
  const who=o.people.map(id=>OFFICER_BY_ID[id].name).join(' → ');
  const name=opportunityName(o)+(o.siteId?'（'+mapNode(s,o.siteId).name+'）':'');
  const when=opportunityReady(o,day)?'余'+(opportunityEnd(o)-day+1)+'天':'下旬起';
  const city=mapNode(s,o.cityId),other=governorAdaptation(s,city,o),link=cityLeadUse(city,o.kind);
  const use=opportunityUse(o)+(other?(o.kind==='survey'?'或设施建设':'或技术研制'):'')+(link?'或'+link.use:'');
  const benefit=opportunityBenefit(o)+(other?'。也可由'+opportunityBenefit(other):'')+(link?'。'+opportunityBenefit({...o,viaTech:link.tech}):'');
  return [city.name,name,who,use,benefit,when];
 });
 const [city,,,use,,time]=rows[0],lead=leads[0];
 const title=envoys?(leads.some(o=>o.kind==='market')?'出使引荐':'商人引荐'):'城中机会';
 const details=listDetail(title+' · 本城其他武将自动承办一次',['城市','机会','促成人','可用事务','效果','时限'],rows);
 return `<section class="city-opportunities"><div><b>${title}</b>${details}</div><p>${esc(city)} · ${esc(OFFICER_BY_ID[lead.people.at(-1)].name)}促成${opportunityName(lead)}。${use} · ${time}</p></section>`;
}
