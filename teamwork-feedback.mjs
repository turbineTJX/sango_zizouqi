import {playerFaction} from './player-faction.mjs';
import {mapNode} from './map-node-data.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {ACTIONS} from './domestic-designs.mjs';
import {DOMESTIC_INCIDENTS} from './data/design/domestic-incidents.mjs';
import {TECHS} from './city-technology.mjs';
import {opportunityName} from './city-opportunities.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {campaignDate} from './national-scenarios.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const name=id=>OFFICER_BY_ID[id]?.name;
const round=n=>Number(n.toFixed(2)).toLocaleString('zh-CN');
const positive=n=>Number.isFinite(n)&&n>=.005;
const personList=ids=>ids.map(name).join('、');
const assistedKey=o=>[o.cityId,o.kind,o.day,o.usedDay,o.people.at(-1)].join('/');
const compare=(a,b)=>b.weight-a.weight||b.day-a.day||b.sequence-a.sequence;

function workGain(key,amount){
 const def=ACTIONS[key];
 if(!def||!Number.isFinite(amount)||amount<=0)return '';
 const value=round(amount);
 if(def.kind==='prepare'&&def.value==='intent')return positive(amount)?'战意 +'+value:'';
 if(['effect','discount','prepare'].includes(def.kind))return ({effect:'经营加成',discount:'建设优惠',prepare:'防护'})[def.kind]+' +'+round(amount*100)+'%';
 if(!positive(amount))return '';
 return ({cash:'增收 '+value+' 金',grain:'多入仓 '+value+' 粮',heal:'多救治 '+value+' 人',recruit:'多补充 '+value+' 人',
  repair:'耐久 +'+value,research:'研究 +'+value+' 点',build:'施工 +'+value+' 天'})[def.kind]||'';
}
function saved(o){
 if(!positive(o?.amountUsed))return '';
 const v=round(o.amountUsed);
 return ({days:'省 '+v+' 天',gold:'省 '+v+' 金',talk:'首轮省 '+v+' 天',work:'施工 +'+v+' 天',research:'研究 +'+v+' 点',durability:'耐久 +'+v})[o.unit];
}

// Describe only measured effects. Never infer the contributors from today's
// appointments, recalculate a past roll, or credit the city a second time.
export function teamworkFacts(s,nodes){
 const faction=playerFaction(s),rows=[],seen=new Set();
 for(const n of nodes){
  if(n.faction!==faction||!n.officerId||!n.result)continue;
  const r=n.result,actor=n.officerId,job=ACTIONS[n.key]?.name,city=n.cityId&&mapNode(s,n.cityId)?.name;
  function add(weight,reason,helpers,who,action,gain,fields={},receipt=null){
   const ids=[...new Set(helpers.filter(id=>id&&id!==who))];
   if(!gain||!action||!city||!name(who)||!ids.length||!ids.every(name))return;
   const key=receipt?assistedKey(receipt):n.id+'/'+reason;
   if(seen.has(key))return;
   seen.add(key);
   rows.push({key,weight,reason,helpers:ids,who,city,action,gain,...fields,sequence:n.sequence,day:receipt?.usedDay??n.day,receipt:!!receipt});
  }
  const domestic=n.category==='domestic';
  const completed=domestic&&['complete','failure'].includes(n.phase);
  const departure=n.category==='diplomacy'&&n.phase==='departure'&&r.ownEnvoy;
  const o=departure?r.introduction:completed||domestic&&n.phase==='working'?r.assistance:null;
  if(o&&o.cityId===n.cityId&&o.faction===faction&&Array.isArray(o.people)&&o.people.length&&o.people.at(-1)!==actor){
   const tech=TECHS[o.viaTech]?.name,lead=opportunityName(o),action=departure?'出使':job;
   const cause=tech|| (o.adaptedBy?'营造':lead);
   const helpers=[...o.people,o.adaptedBy];
   add(tech?100:90,cause,helpers,actor,action,saved(o),{
    source:o.kind,opportunity:lead!==cause?lead:undefined,planner:name(o.adaptedBy)
   },o);
  }
  if(domestic&&n.phase==='cooperation'&&r.success&&r.actual>0&&r.productive!==false){
   const gain=r.mode==='chance'?(r.productive&&positive(r.actual)?'把握 +'+round(r.actual)+' 个百分点':''):workGain(r.actionKey,r.actual);
   const def=ACTIONS[r.actionKey],percent=def?.kind==='effect'||def?.kind==='discount'||def?.kind==='prepare'&&def.value==='shield';
   const amount=v=>round(v*(percent?100:1))+(percent||r.mode==='chance'?'%':'');
   const changes=Number.isFinite(r.before)&&Number.isFinite(r.after)?{before:amount(r.before),after:amount(r.after)}:{};
   add(85,'合力',[r.helperId],actor,def?.name,gain,{job:def?.kind,...changes,rapport:r.relationGain>0?'+'+r.relationGain:undefined});
  }
  const g=completed&&r.supervision;
  if(g&&Array.isArray(g.supervisors)&&(g.gain>0||r.actual>0||r.changed)){
   const grade=g.grade?g.grade.before+'转为'+g.grade.after:'';
   const gain=workGain(n.key,g.gain);
   add(grade?80:50,'太守督办',g.supervisors.map(v=>v.officerId),actor,job,grade||gain,grade?{extra:gain}:{});
  }
  if(n.category==='talent'&&n.phase==='signed'&&r.referredBy&&r.reward?.kind==='officer'){
   const executor=n.officerIds.find(id=>id!==actor);
   add(110,'举荐',[r.referredBy],executor,'登用'+name(actor),'签约成功');
  }
  if(domestic&&n.phase==='incident'&&r.incident){
   const i=r.incident,delta=i.resources?.delta;
   const good=Object.entries({gold:'金',grain:'粮',manpower:'预备兵'}).find(([k])=>positive(delta?.[k]));
   const relation=positive(i.relationship?.delta)?'交情 +'+round(i.relationship.delta):'';
   const gain=good?good[1]+' +'+round(delta[good[0]]):relation;
   // For a colleague's ongoing project the reporter came to their aid.
   // Ordinary joint stories are filed under the reporter's own work.
   const owner=i.officerIds?.[0]||i.sourceOfficerId;
   if(!Object.values(delta||{}).some(v=>v<0))add(95,'同心',[i.sourceOfficerId,i.otherOfficerId],owner,DOMESTIC_INCIDENTS[i.code]?.name,gain,good&&relation?{rapport:'+'+round(i.relationship.delta)}:{});
  }
 }
 return rows.sort(compare);
}

// The person doing the work speaks. Draw on the receipt, never today's staff.
function response(r){
 const {city,action,source,reason}=r;
 if(source==='market'&&action==='出使')return '从'+city+'出使，正好用上你探明的商路！';
 if(source==='market')return '你探明了商路，'+city+'的买卖就好办了！';
 if(source==='merchant')return '有了你的引荐，这趟从'+city+'出使顺利多了！';
 if(source==='survey')return '你带回的图志，帮了'+city+'的大忙！';
 if(source==='artisan')return '这些巧匠来得正好，'+city+'这边有了帮手！';
 if(source==='grain')return '你备下的军粮，'+city+'正用得上！';
 if(source==='letter')return '荐书送来得正是时候，'+city+'这边进展快多了！';
 if(reason==='举荐')return '多亏你举荐，'+city+'又添一位贤才！';
 if(reason==='太守督办')return '得太守指点，'+city+'这回'+action+'更顺利了！';
 if(reason==='同心')return '你我同心，真是'+city+'之幸！';
 if(r.job==='cash')return '有你相助，'+city+'这场集市可真热闹！';
 if(r.job==='grain')return '咱们合力，给'+city+'多添了好些粮！';
 if(r.job==='heal')return '幸有你搭手，'+city+'的伤兵能早日康复了！';
 if(r.job==='research')return '听你一席话，'+city+'的研制又有进展了！';
 return '有你相助，'+city+'这回'+action+'更顺利了！';
}

function portrait(id,role){
 return `<span class="teamwork-person" aria-label="${role} ${esc(name(id))}"><span class="teamwork-face" data-art-portrait="${esc(id)}" aria-hidden="true"><span>${esc(name(id).slice(-1))}</span></span><strong>${esc(name(id))}</strong></span>`;
}
export function teamworkCard(row,{scene=false}={}){
 const {helpers,who,gain,reason,action}=row;
 const title=['合力','同心','举荐'].includes(reason)?action:reason;
 const [lead,value,tail]=gain.split(/(\+?\d[\d,.]*)/,3);
 const result=value?`${esc(lead)}<em>${esc(value)}</em>${esc(tail)}`:esc(gain);
 return `<span class="teamwork-card${scene?' teamwork-scene':''}">
  ${portrait(helpers.at(-1),'相助')}${portrait(who,'经办')}
  <span class="teamwork-win"><span class="teamwork-title"><i>连携</i>${esc(title)}</span>
  <b class="teamwork-gain" aria-label="${esc(gain)}">${result}</b></span>
  ${scene?`<span class="teamwork-line">${esc(`“${response(row)}”`).split(/(?<=，)/).map(phrase=>`<span>${phrase}</span>`).join('')}</span>`:''}
 </span>`;
}

export function teamworkReview({rows}){
 return rows.map(r=>{
  const fields=[['受益日',r.date],['城市',r.city],['相助',personList(r.helpers)],['经办',name(r.who)],
   ['事项',['合力','同心','举荐'].includes(r.reason)?null:r.action],['机会',r.opportunity],['调配',r.planner],
   ['原有',r.before],['合力后',r.after],['交情',r.rapport],['额外成果',r.extra]];
  return `<article class="teamwork-record">${teamworkCard(r,{scene:true})}<dl>${fields.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></article>`;
 }).join('');
}

export function harvestTeamwork(s,harvest){
 const ids=new Set([...(harvest.result.appointmentIds||[]),...(harvest.result.nodeIds||[])]);
 const rows=teamworkFacts(s,s.campaign.activity.nodes.filter(n=>ids.has(n.id)));
 if(!rows.length)return {preview:'',details:''};
 const entries=rows.map(r=>({...r,date:campaignDate(s,{day:r.day}).replace(/^\d+年/,'')}));
 const details=listDetail('本旬连携',[],entries,'次',rows.length+' 次');
 return {preview:teamworkCard(rows[0]),details:`<div class="teamwork-review"><b>本旬连携</b>${details}</div>`};
}

// Keep a cursor in the view, not in game state. Worker results continue the
// same timeline. Loading a save or switching faction establishes a new one.
export class TeamworkReader{
 continueWithState(previous,next){if(this.world===previous)this.world=next;}
 read(s,{active=true,blocked=false}={}){
  const ledger=s?.campaign?.activity;
  const faction=ledger&&playerFaction(s),day=s?.campaign?.day;
  const reset=this.world!==s||this.faction!==faction||!ledger||this.cursor>ledger.nextSequence||day<this.day;
  const from=this.cursor,previousDay=this.day;
  this.world=s;this.faction=faction;this.day=day;this.cursor=ledger?.nextSequence;
  if(reset||!active){
   this.pending=null;
   this.seen=new Set();
   for(const a of s?.campaign?.domestic?.assignments||[]){
    const o=a.action?.assistance;
    if(o&&o.faction===faction)this.seen.add(assistedKey(o));
   }
   return null;
  }
  if(day!==previousDay||from!==this.cursor){
   const nodes=ledger.nodes.filter(n=>n.sequence>=from&&n.faction===faction);
   // Long jobs use their opportunity on the first productive day. Their
   // eventual completion still belongs in the harvest but must not replay it.
   for(const a of s.campaign.domestic.assignments){
    const x=a.action,o=x?.assistance;
    if(!o||o.faction!==faction||o.usedDay<previousDay)continue;
    nodes.push({category:'domestic',phase:'working',faction,cityId:a.cityId,officerId:a.officerId,key:x.key,day:o.usedDay,sequence:from,result:{assistance:o}});
   }
   const fresh=teamworkFacts(s,nodes).filter(r=>!r.receipt||r.day>=previousDay&&!this.seen.has(r.key));
   if(previousDay!==day)this.seen=new Set();
   for(const r of fresh)if(r.receipt)this.seen.add(r.key);
   if(fresh[0])this.pending=fresh[0];
  }
  if(blocked)return null;
  const row=this.pending;this.pending=null;
  return row;
 }
}
