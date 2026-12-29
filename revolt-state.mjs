import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {registerRuntimeFaction} from './faction-registry.mjs';
import {nationalScenario} from './national-scenarios.mjs';
import {isMainCity} from './city-classification.mjs';
import {REVOLT_RULES as R} from './data/design/talent-loyalty.mjs';
import {HAN_COMMANDS,HAN_COURT,HAN_MANDATE} from './data/design/han-commands.mjs';

export const revoltKinds=Object.freeze({governor:'据城反叛',conquest:'领兵自立',frontier:'占地自立',departure:'出走起兵',mandate:'奉诏分镇'});
export function officerAmbition(id){
 const u=OFFICER_BY_ID[id];
 if(!u)return 0;
 const authored=u.sourceKind==='common'&&R.ambition[id];
 if(authored)return authored;
 return Math.min(92,Math.round(.43*u.leadership+.22*u.charm+.13*u.intellect+4*(u.personality||2)));
}
export function revoltWarning(s,c,id){
 const w=s.campaign.revolts?.warnings[id];
 return !!w&&w.kind!=='mandate'&&w.parent===c.owner&&w.city===c.id;
}
export const newRevolts=seed=>({seed:(seed^0x7db57a1b)>>>0,foundings:[],commands:{},warnings:{},parties:[],lastDay:0});
export function campaignFactions(c){
 return [...(nationalScenario(c.scenarioId)?.factions||[]),...(c.revolts?.foundings||[]).map(r=>r.id)];
}

// A new house has a fresh identity even if this officer previously lost a
// realm. The engine's shared catalogue never receives mutable save records.
function house(row,index){
 const u=OFFICER_BY_ID[row.leader],name=u.name;
 let hash=2166136261;
 for(const ch of JSON.stringify([row.leader,name,u.sourceId,row.city,row.day,index]))hash=Math.imul(hash^ch.codePointAt(0),16777619)>>>0;
 const colors=['#ca7753','#61a8bd','#b192d4','#bc9963','#66b493','#bd7484','#9ea755','#768ed3'];
 return {id:'rise-'+index+'-'+hash.toString(36),definition:{name,short:Array.from(name)[0],leaderId:row.leader,
  leaderSourceId:u.sourceId,color:colors[hash%colors.length],capitalId:row.city}};
}
export function foundHouse(c,row){
 const {id,definition}=house(row,c.revolts.foundings.length);
 registerRuntimeFaction(id,definition);
 c.revolts.foundings.push({...row,id});
 return id;
}
export function restoreHouses(c){
 if(!c?.revolts)return;
 for(const [i,row] of c.revolts.foundings.entries()){
  const {id,definition}=house(row,i);
  if(id!==row.id)throw Error('自立势力编号无效');
  registerRuntimeFaction(id,definition);
 }
}
export function validateRevolts(s,fail){
 const c=s.campaign,r=c.revolts;
 const check=ok=>fail(ok,'自立与反叛记录无效');
 if(!c.scenarioId){check(r===undefined);return;}
 const map=v=>v&&typeof v==='object'&&!Array.isArray(v),date=n=>Number.isSafeInteger(n)&&n>0&&n<=c.day;
 const officer=id=>typeof id==='string'&&Object.hasOwn(OFFICER_BY_ID,id);
 const cities=new Set(s.cities.filter(isMainCity).map(x=>x.id)),ids=new Set(nationalScenario(c.scenarioId).factions);
 const validMandate=(leader,row,leadTime)=>row.kind!=='mandate'||c.scenarioId==='yellow-184'&&row.parent===HAN_COURT&&
  row.day<=HAN_MANDATE.lastDay&&HAN_COMMANDS.some(q=>q.leader===leader&&q.seats.includes(row.city)&&row.day>=q.first+leadTime);
 check(map(r)&&Number.isSafeInteger(r.seed)&&r.seed>=0&&r.seed<=0xffffffff&&Array.isArray(r.foundings)&&map(r.commands)&&map(r.warnings)&&
  Array.isArray(r.parties)&&Number.isSafeInteger(r.lastDay)&&r.lastDay>=0&&r.lastDay<=c.day&&r.lastDay%10===0);
 let last=0;
 for(const [i,row] of r.foundings.entries()){
  check(map(row)&&Object.keys(row).length===6&&officer(row.leader)&&date(row.day)&&row.day%10===0&&row.day>=last&&
   cities.has(row.city)&&ids.has(row.parent)&&Object.hasOwn(revoltKinds,row.kind)&&validMandate(row.leader,row,10)&&house(row,i).id===row.id&&!ids.has(row.id));
  ids.add(row.id);last=row.day;
 }
 for(const [city,x] of Object.entries(r.commands))check(cities.has(city)&&map(x)&&Object.keys(x).length===4&&officer(x.leader)&&
  date(x.day)&&ids.has(x.faction)&&typeof x.neutral==='boolean');
 for(const [leader,w] of Object.entries(r.warnings))check(officer(leader)&&map(w)&&Object.keys(w).length===4&&date(w.day)&&w.day%10===0&&
  cities.has(w.city)&&ids.has(w.parent)&&(w.kind==='rumor'||Object.hasOwn(revoltKinds,w.kind))&&validMandate(leader,w,0));
 const travelling=new Set(),free=new Map(c.domestic.people.filter(p=>p.status==='FREE').map(p=>[p.id,p]));
 for(const q of r.parties){
  check(map(q)&&Object.keys(q).length===4&&date(q.day)&&q.day%10===0&&ids.has(q.parent)&&cities.has(q.target)&&
   Array.isArray(q.members)&&q.members.length>=2&&q.members.length<=R.maximumParty);
  for(const id of q.members){
   const p=free.get(id);
   check(officer(id)&&!travelling.has(id)&&p?.unit?.id===id&&!p.unit.troops&&!p.unit.wounded&&
    (p.travel?p.travel.path?.at(-1):p.cityId)===q.target);
   travelling.add(id);
  }
 }
 for(const id of ids)check(c.diplomacy?.policies?.[id]&&c.vision?.factions?.[id]&&c.talent?.knowledge?.[id]&&c.domestic?.priorities?.[id]);
 for(const table of [c.diplomacy?.policies,c.vision?.factions,c.talent?.knowledge,c.domestic?.priorities])check(map(table)&&Object.keys(table).every(id=>ids.has(id)));
 restoreHouses(c);
}
