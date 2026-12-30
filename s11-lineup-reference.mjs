import {APTITUDE_LABELS} from './data/design/troops.mjs';
// Player reference only. Count actual starters by troop and score only live formations.
import {s11Lineups,S11_TROOP_ROLES} from './data/design/s11-lineups.mjs';
import {scenarioOfficers,officerTemplate,OFFICER_BY_ID} from './officer-catalog.mjs';
import {bondCaps,sideBondDetails} from './bond-state.mjs';
import {BATTLE_FORMATIONS} from './data/design/battle-formations.mjs';
import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
import {BRANCHES,MOVES,FORM_BRANCH} from './data/design/battle-branches.mjs';
import {S11_TACTICS} from './data/design/s11-signatures.mjs';
import {FIELD_BONDS} from './data/design/field-bonds.mjs';

export function lineupDetails(plan){
 const units=plan.roster.slice(0,6).map(u=>({...u,status:'active',hp:u.troops,side:0,bondGrowth:{levels:bondCaps(u)}}));
 return sideBondDetails({sides:[{units}]},0);
}
const rankText=(id,v)=>FIELD_BONDS[id].name+(v?.tier?v.tier+1:'未激活');
const full=details=>Object.entries(details).filter(([id,d])=>d.tier===FIELD_BONDS[id].actions.length).map(([id,d])=>rankText(id,d)).join('、');
function compare(before,after){
 const changes=[];
 for(const id of new Set([...Object.keys(before),...Object.keys(after)])){
  const a=before[id]?.tier||0,b=after[id]?.tier||0;
  if(a!==b&&Math.max(a,b)>=3)changes.push(rankText(id,before[id])+' → '+(b?b+1:'未激活'));
 }
 return changes.join('、');
}
function changeText(original,p){
 const changes=[];
 p.roster.forEach((u,i)=>{
  const prev=original.roster[i];
  const swapped=original.roster.findIndex(v=>v.id===u.id);
  if(u.id!==prev.id&&!(swapped>=0&&swapped<i&&p.roster[swapped].id===prev.id)){
   changes.push(i<6?prev.name+'换'+u.name:'第'+(i-5)+'后备改为'+u.name);
  }
  if(u.type!==prev.type)changes.push(u.name+'改'+TROOP_DESIGNS[u.type].name);
  if(u.troops!==prev.troops)changes.push(u.name+(u.troops>prev.troops?'增兵':'减兵')+Math.abs(u.troops-prev.troops));
 });
 return changes.join('、');
}
export const lineupOrders=p=>p.orders.split(' ').map(id=>STRATAGEM_DESIGNS[id].name).join(' → ');
export const lineupForm=p=>BATTLE_FORMATIONS[p.form].name;
export const lineupTroop=u=>TROOP_DESIGNS[u.type].name+(u.ship?'／'+TROOP_DESIGNS[u.ship].name:'');
export function lineupSeat(u,i){
 const o=OFFICER_BY_ID[u.id],p=officerTemplate(u.id),move=p.upgrade;
 const family=TROOP_DESIGNS[u.type].family;
 const active=move&&[u.type,u.ship].some(t=>t&&BRANCHES[FORM_BRANCH[t]].includes(move));
 return u.name+' '+lineupTroop(u)+' '+(APTITUDE_LABELS[o.aptitudes[family]]+(u.ship?'／'+APTITUDE_LABELS[o.aptitudes.ship]:''))+' '+u.troops+(active?' · '+MOVES[move].advanced:'')+
  (i<6?'　'+(u.x+1)+'列'+(u.y+1)+'行':'');
}
function describe(p,base){
 const details=lineupDetails(p),main=p.key===p.id;
 const starter=p.roster.slice(0,6),reserves=p.roster.slice(6);
 const alternatives=starter.flatMap(u=>officerTemplate(u.id).stratagems.filter(id=>!p.orders.split(' ').includes(id)).map(id=>u.name+'·'+STRATAGEM_DESIGNS[id].name)).join('、');
 const top=full(details),from=base&&!main?compare(lineupDetails(base),details):'';
 const changes=base&&!main?changeText(base,p):'';
 const access='本篇·'+p.force+(p.recruits.length?'　需招募 '+p.recruits.join('、'):'　同势力');
 const summary=access+(top?'　满档 '+top:'')+'\n'+starter.map(u=>u.name).join('、');
 const lines=[
  p.tip,
  changes?'相对主阵　'+changes:'',
  from?'换阵影响　'+from:'',
  lineupForm(p)+'　军团长 '+p.roster[p.roles[0]].name+'　军师 '+p.roster[p.roles[1]].name,
  '用令顺序　'+lineupOrders(p),
  alternatives?'改任军团长或军师可换用　'+alternatives:'',
  '首发　从己方左上角起数，按适性、兵数、进阶和站位列出。'+(p.naval?'全军携船，入水改用水战适性。':''),
  ...starter.map(lineupSeat),
  reserves.length?'后备　'+reserves.map((u,i)=>lineupSeat(u,i+6)).join(' → '):'本阵没有后备。',
  '归属以血色衣冠本篇开局为准。兵种和兵力按集结养成后演示，满档按无宝物试算。其他剧本和战中招揽以当前名册为准。'
 ];
 const text=lines.filter(Boolean).join('\n');
 return {p,top,details,from,changes,summary,text,access,alternatives,
  row:[main?p.name:p.name+' · '+p.title+'（变式）','',summary,text,[p.force,...reserves.map(u=>u.name),lineupForm(p),lineupOrders(p)].join(' ')]};
}

// The active catalog is replaced on a library switch, even in nested previews.
let previous,entries;
export function lineupGuide(){
 if(previous!==scenarioOfficers){
  const plans=s11Lineups(scenarioOfficers);
  const bases=new Map(plans.filter(p=>p.key===p.id).map(p=>[p.id,p]));
  entries=plans.map(p=>describe(p,bases.get(p.id)));
  previous=scenarioOfficers;
 }
 return entries;
}
// 一个主阵只计一次。换位、改任、单人替补和后备都不额外增加首发套数。
export function lineupRole(person){
 const profile=officerTemplate(person),o=OFFICER_BY_ID[person];
 if(!o||!profile?.deed)return null;
 const mains=lineupGuide().filter(({p})=>p.key===p.id&&p.roster.slice(0,6).some(u=>u.id===person));
 const native=mains.filter(({p})=>!p.recruits.length).length,extra=mains.length-native;
 const routes=new Map();
 for(const {p} of mains){
  const seat=p.roster.find(u=>u.id===person);
  const type=seat.ship?(o.aptitudes.ship?'水战':'随船登陆'):({spear:'枪兵',halberd:'戟兵',cavalry:'骑兵',archer:'弓弩'})[TROOP_DESIGNS[seat.type].family];
  if(!routes.has(type))routes.set(type,[]);
  routes.get(type).push(p.title);
 }
 const special=S11_TACTICS[profile.specialTactic];
 const summary='本篇首发 '+mains.length+' 套（同势力 '+native+'，需招募 '+extra+'）';
 const note=(special&&S11_TROOP_ROLES[o.name])||profile.advice;
 const job=profile.role+' · '+profile.posting,history=profile.deed;
 const text=[summary,job+' · '+history+'。',special?'专属战法　'+special.name:'',note,...[...routes].map(([kind,titles])=>kind+'　'+titles.join('、'))].filter(Boolean).join('\n');
 return {native,extra,total:mains.length,routes,special,note,job,history,summary,text};
}
export function lineupGroup(person=null,opening=null){
 const entries=lineupGuide().filter(({p})=>!person||p.roster.some(u=>u.id===person));
 const reserve=e=>Number(e.p.roster.findIndex(u=>u.id===person)>=6);
 if(person)entries.sort((a,b)=>reserve(a)-reserve(b));
 // Compare only the player's own starters. A reserve is listed in the
 // reference but cannot fill a vacancy until it comes on.
 const rows=opening?entries.map(({p,row})=>{
  const missing=p.roster.slice(0,6).filter(u=>!opening.has(u.id));
  const note=missing.length?'已有 '+(6-missing.length)+'/6　首发还缺 '+missing.map(u=>u.name).join('、'):'首发六人已齐';
  return {missing:missing.length,row:[row[0],row[1],note+'\n'+row[2],row[3],row[4]]};
 }).filter(e=>e.missing<6).sort((a,b)=>a.missing-b.missing).map(e=>e.row):entries.map(e=>e.row);
 if(person&&!opening){
  const role=lineupRole(person);
  if(!role)return null;
  for(const [i,{p,row}] of entries.entries()){
   const index=p.roster.findIndex(u=>u.id===person),seat=p.roster[index];
   rows[i]=[row[0],row[1],(index<6?'首发':'后备')+' · '+lineupTroop(seat)+'　'+row[2],row[3],row[4]];
  }
  const access=role.total?role.summary:entries.length?'只列后备或变式，未计首发':role.special?role.special.name+' · 自由编组':'未列入本篇推荐阵容，可自行编组';
  rows.unshift([OFFICER_BY_ID[person].name+(entries.length?' · 兵种定位':' · 用人定位'),'',role.job+'　'+access,role.text.split('\n').slice(1).join('\n')]);
 }
 if(!rows.length)return null;
 return {name:'阵容',search:'查势力、武将、兵种或阵名',rows};
}
