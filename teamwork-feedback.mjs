import {relationChange} from './officer-bands.mjs';
import {gainText,signedGainText,integerText} from './number-rules.mjs';
import {fractionalBenefit} from './domestic-cooperation.mjs';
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
const positive=n=>Number.isFinite(n)&&n>=.005;
const personList=ids=>ids.map(name).join('、');
const assistedKey=o=>[o.cityId,o.kind,o.day,o.usedDay,o.people.at(-1)].join('/');
const compare=(a,b)=>b.weight-a.weight||b.day-a.day||b.sequence-a.sequence;

function workGain(key,amount){
 const def=ACTIONS[key];
 if(!def||!Number.isFinite(amount)||amount<=0)return '';
 const value=gainText(amount),gain=signedGainText(amount);
 if(def.kind==='prepare'&&def.value==='intent')return positive(amount)?'战意 '+gain:'';
 if(fractionalBenefit(def))return ({effect:'经营加成',discount:'建设优惠',prepare:'防护'})[def.kind]+' '+signedGainText(amount*100)+'%';
 if(!positive(amount))return '';
 return ({cash:'增收 '+value+' 金',grain:'多入仓 '+value+' 粮',heal:'多救治 '+value+' 人',recruit:'多补充 '+value+' 人',
  repair:'耐久 '+gain,research:'研究 '+gain+' 点',build:'施工 '+gain+' 天'})[def.kind]||'';
}
function saved(o){
 if(!positive(o?.amountUsed))return '';
 const v=gainText(o.amountUsed),gain=signedGainText(o.amountUsed);
 return ({days:'省 '+v+' 天',gold:'省 '+v+' 金',talk:'首轮省 '+v+' 天',work:'施工 '+gain+' 天',research:'研究 '+gain+' 点',durability:'耐久 '+gain})[o.unit];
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
    source:o.kind,job:ACTIONS[n.key]?.kind,opportunity:lead!==cause?lead:undefined,planner:name(o.adaptedBy)
   },o);
  }
  if(domestic&&n.phase==='cooperation'&&r.success&&r.actual>0&&r.productive!==false){
   const gain=r.mode==='chance'?(r.productive&&positive(r.actual)?'把握 '+signedGainText(r.actual)+' 个百分点':''):workGain(r.actionKey,r.actual);
   const def=ACTIONS[r.actionKey],percent=fractionalBenefit(def);
   const amount=v=>gainText(v*(percent?100:1))+(percent||r.mode==='chance'?'%':'');
   const changes=Number.isFinite(r.before)&&Number.isFinite(r.after)?{before:amount(r.before),after:amount(r.after)}:{};
   add(85,'合力',[r.helperId],actor,def?.name,gain,{job:def?.kind,...changes,...(r.savedGold?{extra:'节省 '+integerText(r.savedGold)+' 金'}:{}),rapport:r.relationGain>0?'渐深':undefined});
  }
  const g=completed&&r.supervision;
  if(g&&Array.isArray(g.supervisors)&&(g.gain>0||r.actual>0||r.changed)){
   const grade=g.grade?g.grade.before+'转为'+g.grade.after:'';
   const gain=workGain(n.key,g.gain);
   add(grade?80:50,'太守督办',g.supervisors.map(v=>v.officerId),actor,job,grade||gain,{job:ACTIONS[n.key]?.kind,extra:grade?gain:undefined});
  }
  if(n.category==='talent'&&n.phase==='signed'&&r.referredBy&&r.reward?.kind==='officer'){
   const executor=n.officerIds.find(id=>id!==actor);
   add(110,'举荐',[r.referredBy],executor,'登用'+name(actor),'签约成功');
  }
  if(domestic&&n.phase==='incident'&&r.incident){
   const i=r.incident,delta=i.resources?.delta;
   const good=Object.entries({gold:'金',grain:'粮',manpower:'预备兵'}).find(([k])=>positive(delta?.[k]));
   const relation=positive(i.relationship?.delta)?'交情'+relationChange(i.relationship):'';
   const gain=good?good[1]+' +'+integerText(delta[good[0]]):relation;
   // For a colleague's ongoing project the reporter came to their aid.
   // Ordinary joint stories are filed under the reporter's own work.
   const owner=i.officerIds?.[0]||i.sourceOfficerId;
   if(!Object.values(delta||{}).some(v=>v<0))add(95,'同心',[i.sourceOfficerId,i.otherOfficerId],owner,DOMESTIC_INCIDENTS[i.code]?.name,gain,{incident:i.code,rapport:good&&relation?relationChange(i.relationship):undefined});
  }
 }
 return rows.sort(compare);
}

// The person doing the work speaks. Draw on the receipt, never today's staff.
function response({city,source,reason,job,incident,action}){
 // Speak about the work itself. A shorter job is not necessarily a finished one.
 if(source==='market'&&action==='出使')return '这趟从'+city+'出使，用上了你探的那条商路。';
 if(source==='market')return '商路摸清了，'+city+'的集市就能早些开了。';
 if(source==='merchant')return '这趟从'+city+'出使，劳你替我引见了。';
 if(source==='survey'){
  if(job==='build')return city+'动工时，用上了你带回的图志。';
  if(job==='prepare')return '有了这份图志，'+city+'的守备就好安排了。';
  return '你带回的图志，'+city+'这边已经用上了。';
 }
 if(source==='artisan'){
  if(job==='repair')return '你找来的工匠，已在'+city+'帮着修缮了。';
  return '你找来的师傅，已在'+city+'帮忙了。';
 }
 if(source==='grain')return job==='heal'?'你备的粮，已拨给'+city+'的伤兵了。':'你备的粮，'+city+'营里已经用上了。';
 if(source==='letter')return '你那封荐书，省了'+city+'这边不少工夫。';
 if(reason==='举荐')return '你举荐的那位，已答应来'+city+'任职。';
 if(reason==='太守督办'){
  if(job==='cash')return '照太守的办法，'+city+'这回多收了些。';
  if(job==='research')return '按太守的指点，'+city+'的研制有了进展。';
  if(job==='build'||job==='repair')return '太守过问后，'+city+'的工程又往前赶了些。';
  return city+'这边，已照太守的吩咐办了。';
 }
 if(reason==='同心'){
  if(incident==='marketPeace')return city+'市上的争执，咱们总算调解好了。';
  if(incident==='protectHarvest')return city+'的决口堵住了，田里的庄稼保住了。';
  if(incident==='enlistHelp')return '来投'+city+'的乡勇，都安置好了。';
  if(incident==='insight')return city+'这边的难处，经你一说我就明白了。';
  if(incident==='volunteers')return '你调来的人，正好补了'+city+'工地的空缺。';
  return city+'这桩事，咱们办得还算顺手。';
 }
 if(job==='cash')return city+'这回开市，劳你照应了。';
 if(job==='grain')return '多收的粮，已经送进'+city+'的粮仓了。';
 if(job==='heal')return '你来帮忙，'+city+'又能多救治几名伤兵了。';
 if(job==='research')return '你提的办法，在'+city+'试过了，管用。';
 if(job==='build'||job==='repair')return '你一搭手，'+city+'的工程就快了些。';
 if(job==='recruit')return '你来帮忙后，'+city+'又多募了些人。';
 return city+'这边的事，劳你分担了。';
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
