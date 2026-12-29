import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {FACTIONS} from './national-scenarios.mjs';
import {factionHasMainCity} from './city-classification.mjs';
import {factionLord} from './faction-lord.mjs';
import {servingPeople} from './serving-people.mjs';
import {isPlayerControlled} from './player-faction.mjs';
import {totalMerit} from './progression.mjs';
import {MERIT_SHORTLIST} from './data/design/succession.mjs';
import {fateRoll,personnelEvent,ransomCost,settleRoyalCaptive} from './officer-fates.mjs';
import {clearDiplomaticAppointments} from './diplomatic-operations.mjs';

import {officerKinship} from './officer-kinship.mjs';

export function successionCandidates(s,faction,former){
 const family=officerKinship(former),kin=new Map(family?.relatives.map(p=>[p.id,p])),rows=[];
 for(const {unit,faction:owner} of servingPeople(s).values()){
  if(owner!==faction||unit.id===former||!OFFICER_BY_ID[unit.id])continue;
  const relative=kin.get(unit.id);
  rows.push({id:unit.id,name:unit.name,merit:totalMerit(unit),blood:!!relative,
   son:!!family?.sons.includes(unit.id),relation:relative?.label,distance:relative?.distance??Infinity});
 }
 rows.sort((a,b)=>Number(b.son)-Number(a.son)||a.distance-b.distance||b.merit-a.merit||a.id.localeCompare(b.id));
 if(rows[0]?.son)return rows.filter(o=>o.son);
 return rows[0]?.blood?rows.filter(o=>o.blood):rows.slice(0,MERIT_SHORTLIST);
}

export function royalQuote(s,p){
 const {originalFaction,captor}=p.fate;
 const payers=s.cities.filter(c=>c.owner===originalFaction&&c.gold>0)
  .sort((a,b)=>b.gold-a.gold||a.id.localeCompare(b.id));
 const prison=s.cities.find(c=>c.id===(p.custody?.destination||p.cityId)&&c.owner===captor);
 const cost=ransomCost(p),funded=!!prison&&payers.reduce((n,c)=>n+c.gold,0)>=cost;
 return {cost,funded,payers,prison};
}
function currentCase(s,f){
 const {court,domestic}=s.campaign,loss=court.losses[f];
 if(!loss||!factionHasMainCity(s,f))return null;
 const p=domestic.people.find(o=>o.id===loss.id&&o.fate?.eventId===loss.eventId);
 if(!p)return null;
 const base={faction:f,id:p.id,name:p.unit.name,key:loss.eventId};
 if(p.status==='CAPTIVE'){
  const {cost,funded}=royalQuote(s,p);
  return {...base,kind:'ransom',cost,funded,captor:p.fate.captor,
   player:isPlayerControlled(s,f)||isPlayerControlled(s,p.fate.captor)};
 }
 const candidates=successionCandidates(s,f,p.id);
 return candidates.length?{...base,kind:'succession',candidates,player:isPlayerControlled(s,f)}:null;
}
export function pendingCourt(s){
 if(!s?.campaign?.court||s.finished||s.campaign.allAI)return null;
 for(const f of Object.keys(s.campaign.court.losses)){
  const q=currentCase(s,f);
  if(q?.player)return q;
 }
 return null;
}
function enact(s,q,choice){
 const {court,domestic,diplomacy}=s.campaign,f=q.faction;
 if(q.kind==='ransom'){
  if(!['ransom','execute'].includes(choice))return '须选择赎回或处决';
  const p=domestic.people.find(o=>o.id===q.id);
  const error=settleRoyalCaptive(s,p,choice,royalQuote(s,p));
  if(error)return error;
  if(choice==='ransom')delete court.losses[f];
  return null;
 }
 if(!q.candidates.some(o=>o.id===choice))return '该武将不在继承人选之列';
 const o=servingPeople(s).get(choice);
 court.accessions[f]={day:s.campaign.day,id:choice,former:q.id};
 court.rulers[f]=choice;delete court.losses[f];
 domestic.loyalty[choice]=100;
 // In-flight envoys finish their current journey before leaving the post.
 clearDiplomaticAppointments(s,[choice]);
 const seat=[o.location,o.unit.homeCity,diplomacy?.contacts[f]].find(id=>s.cities.some(c=>c.id===id&&c.owner===f));
 if(diplomacy&&seat)diplomacy.contacts[f]=seat;
 const text=FACTIONS[f].name+'推举'+o.unit.name+'继任君主，接掌'+q.name+'旧部。';
 personnelEvent(s,q.key+':succeed','SUCCESSION',o.unit,text,{faction:f,siteId:seat});
 s.campaign.lastNotice=text;
 return null;
}
// Brothers of equal standing can draw different support. Resolve the court's
// choice once, after casualties. Neither previews nor saved games roll again.
function chooseSuccessor(s,q){
 const first=q.candidates[0];
 if(!first.son)return first.id;
 const peers=q.candidates.filter(o=>o.merit===first.merit);
 const support=o=>fateRoll(s,q.key+':council:'+o.id)+OFFICER_BY_ID[o.id].charm/400;
 return peers.sort((a,b)=>support(b)-support(a)||a.id.localeCompare(b.id))[0].id;
}
// Run only after the whole casualty batch, so a second loss in the same
// encounter cannot be enthroned. Vacancies retry when new people enter service.
export function settleCourt(s){
 const court=s.campaign.court;
 for(const [f,loss] of Object.entries(court.losses)){
  if(!factionHasMainCity(s,f)){delete court.losses[f];if(court.rulers[f]===null)court.rulers[f]=loss.id;continue;}
  const p=s.campaign.domestic.people.find(o=>o.id===loss.id);
  if(!p||p.fate?.eventId!==loss.eventId){delete court.losses[f];continue;}
  let q=currentCase(s,f);
  if(q?.kind==='ransom'&&!q.player){
   const error=enact(s,q,q.funded?'ransom':'execute');
   if(error)throw Error(error);
   q=currentCase(s,f);
  }
  if(p.status!=='DEAD')continue;
  court.rulers[f]=null;
  if(q&&!q.player)enact(s,q,chooseSuccessor(s,q));
 }
}
export function decideCourt(s,key,kind,choice){
 const q=pendingCourt(s);
 if(!q||q.key!==key||q.kind!==kind)return '此事已处理或不属本方';
 const error=enact(s,q,choice);
 if(!error)settleCourt(s);
 return error;
}
export function validateCourt(s,fail){
 const {court,domestic}=s.campaign,table=t=>t&&typeof t==='object'&&!Array.isArray(t);
 fail(table(court)&&table(court.rulers)&&table(court.losses)&&table(court.accessions),'君主记录无效');
 for(const [f,a] of Object.entries(court.accessions)){
  fail(table(a)&&Number.isSafeInteger(a.day)&&a.day>0&&a.day<=s.campaign.day&&a.id!==a.former&&
   Object.hasOwn(OFFICER_BY_ID,a.id)&&Object.hasOwn(OFFICER_BY_ID,a.former)&&
   (court.rulers[f]===a.id||court.losses[f]?.id===a.id)&&domestic.people.some(p=>p.id===a.former&&p.status==='DEAD'&&p.fate?.originalFaction===f),'继位记录无效');
 }
 const serving=servingPeople(s);
 for(const [f,id] of Object.entries(court.rulers)){
  fail(Object.hasOwn(s.campaign.talent.knowledge,f)&&
   (id===null?!!court.losses[f]&&domestic.people.some(p=>p.id===court.losses[f].id&&p.status==='DEAD'):
    Object.hasOwn(OFFICER_BY_ID,id)&&(!factionHasMainCity(s,f)||serving.get(id)?.faction===f||court.losses[f]?.id===id)),'在位君主无效');
 }
 for(const [f,loss] of Object.entries(court.losses)){
  const p=domestic.people.find(o=>o.id===loss?.id);
  fail(table(loss),'君主去向记录无效');
  fail(Object.hasOwn(s.campaign.talent.knowledge,f)&&p?.fate?.originalFaction===f&&p.fate.eventId===loss.eventId&&
   (factionLord(s,f)===p.id||court.rulers[f]===null&&p.status==='DEAD')&&
   (p.status==='DEAD'||p.status==='CAPTIVE'&&!p.diplomaticLock&&!p.diplomaticEscort&&p.fate.captor!==f),'君主去向无效');
 }
 for(const p of domestic.people){
  const f=p.fate?.originalFaction;
  if(f&&factionHasMainCity(s,f)&&factionLord(s,f)===p.id&&p.fate.reason!=='剧本初始俘虏')
   fail(court.losses[f]?.id===p.id,'缺失君主决断');
 }
}
