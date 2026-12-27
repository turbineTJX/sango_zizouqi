// Player reference only. Compare both sets of six starters using the combat scorer.
import {s11Lineups} from './data/design/s11-lineups.mjs';
import {scenarioOfficers} from './officer-catalog.mjs';
import {bondCaps,sideBondDetails} from './bond-state.mjs';
import {BATTLE_FORMATIONS} from './data/design/battle-formations.mjs';
import {STRATAGEM_DESIGNS} from './data/design/stratagems.mjs';
import {TROOP_DESIGNS} from './data/design/troops.mjs';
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
export const lineupSeat=(u,i)=>u.name+' '+TROOP_DESIGNS[u.type].name+' '+u.troops+(i<6?'　'+(u.x+1)+'列'+(u.y+1)+'行':'');
function describe(p,base){
 const ref=p.reference,details=lineupDetails(p),main=p.key===p.id;
 const starter=p.roster.slice(0,6),reserves=p.roster.slice(6);
 const top=full(details),different=compare(lineupDetails(ref),details);
 const from=base&&!main?compare(lineupDetails(base),details):'';
 const changes=base&&!main?changeText(base,p):'';
 const summary=ref.name+' · '+p.title+'　'+(top?'满档 '+top:'未满档')+'\n'+starter.map(u=>u.name).join('、');
 const lines=[
  p.tip,
  '三国原阵　'+ref.name+' · '+ref.title,
  '岗位对应　'+ref.roster.map((u,i)=>u.name+'→'+p.roster[i].name).join('、'),
  changes?'相对主阵　'+changes:'',
  from?'换阵影响　'+from:'',
  different?'与三国原阵的高档差异　'+different:'',
  lineupForm(p)+'　军团长 '+p.roster[p.roles[0]].name+'　军师 '+p.roster[p.roles[1]].name,
  '用令顺序　'+lineupOrders(p),
  '首发　从我方左上角起，列从左往右，行从上往下。',
  ...starter.map(lineupSeat),
  '后备　'+reserves.map((u,i)=>lineupSeat(u,i+6)).join(' → ')
 ];
 const text=lines.filter(Boolean).join('\n');
 return {p,top,details,from,different,changes,summary,text,
  row:[p.name+' · '+(main?'主阵':'变式'),'',summary,text,[ref.title,...ref.roster.map(u=>u.name),...reserves.map(u=>u.name),lineupForm(p),lineupOrders(p)].join(' ')]};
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
export function lineupGroup(person=null,opening=null){
 const entries=lineupGuide().filter(({p})=>!person||p.roster.some(u=>u.id===person));
 // Compare only the player's own starters. A reserve is listed in the
 // eight-person reference but cannot fill a vacancy until it comes on.
 const rows=opening?entries.map(({p,row})=>{
  const missing=p.roster.slice(0,6).filter(u=>!opening.has(u.id));
  const note=missing.length?'已有 '+(6-missing.length)+'/6　首发还缺 '+missing.map(u=>u.name).join('、'):'首发六人已齐';
  return {missing:missing.length,row:[row[0],row[1],note+'\n'+row[2],row[3],row[4]]};
 }).filter(e=>e.missing<6).sort((a,b)=>a.missing-b.missing).map(e=>e.row):entries.map(e=>e.row);
 return rows.length?{name:'阵容',search:'查三国原阵、华夏阵、武将或满档羁绊',rows}:null;
}
