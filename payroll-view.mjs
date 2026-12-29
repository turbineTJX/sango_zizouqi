import {officeKinds} from './district-governance.mjs';
import {careerText} from './officer-career.mjs';
import {strategyTraits} from './officer-strategy.mjs';
import {serviceOutlook,loyaltyAction} from './officer-reactions.mjs';
import {factionLord} from './faction-lord.mjs';
import {DOMESTIC_ACTION_DESIGNS} from './data/design/domestic-actions.mjs';
import {relationshipScore} from './relationships.mjs';
import {OFFICER_BY_ID} from './officer-catalog.mjs';
import {columnHeader} from './column-help.mjs';
import {cityPayroll,gradeSalary,gradeChangeError,gradeChangePenalty} from './officer-salaries.mjs';
import {playerFaction,isPlayerControlled} from './player-faction.mjs';
import {withServingPeopleQueries} from './serving-people.mjs';
import {sortHeader,sortRows} from './list-sort.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n.toLocaleString('zh-CN');
const editable=s=>!s.finished&&s.campaign.phase==='planning'&&!s.campaign.allAI;
const cityLink=c=>`<button class="personnel-name" data-action="campaign-info-detail" data-kind="city" data-id="${esc(c.id)}" data-page="收支预算">${esc(c.name)}</button>`;
export const gradeLabel=grade=>['','一阶','二阶','三阶','四阶','五阶'][grade];

function gradePicker(s,o){
 const options=[1,2,3,4,5].filter(g=>g!==o.grade).map(grade=>({grade,error:gradeChangeError(s,o.id,grade)}));
 if(options.every(x=>x.error))return `<span class="muted" title="${esc(options[0].error)}">不可调</span>`;
 return `<select data-payroll-grade="${esc(o.id)}" aria-label="调整${esc(o.name)}官阶">
 <option value="">调阶</option>${options.map(({grade,error})=>`<option value="${grade}" ${error?'disabled':''}>${grade>o.grade?'升':'降'}至${gradeLabel(grade)}　${gradeSalary(grade)}金/月${error?'　'+esc(error):''}</option>`).join('')}</select>`;
}

// Read from the same home-city payroll as settlement, including away officers.
const petition=(s,id)=>careerText(s.campaign.stipends[id],s.campaign.talent.records[id]);
function requestMarkup(s,full,id,label){
 if(!label)return '';
 if(full&&officeKinds.includes(s.campaign.stipends[id].career.request.kind)){
  return '<button class="career-request office-link" data-action="office-review" data-id="'+esc(id)+'">'+esc(label)+' <span>›</span></button>';
 }
 return '<small class="career-request">'+esc(label)+'</small>';
}
function ledger(s,rows,filter){
 const full=!!filter,canChange=editable(s),requests=new Map(rows.map(o=>[o.id,petition(s,o.id)]).filter(([,note])=>note));
 const warning=id=>{
  const w=s.campaign.revolts?.warnings[id];
  return w?.parent===playerFaction(s)?w.kind==='mandate'?'将奉诏分镇':'传闻有自立之意':'';
 };
 const columns=[['name','姓名'],...(full?[['city','发薪城']]:[]),['grade','官阶'],['gold','月俸（金）'],['arrears','欠薪（金）'],['loyalty','忠诚']];
 const sort=columns.some(([k])=>k===filter?.sort)?filter.sort:'arrears',direction=sort===filter?.sort?filter.direction||'desc':'desc';
 const value=(r,k)=>k==='city'?r.city.name:r[k];
 if(requests.size&&!filter?.sort)rows=[...rows].sort((a,b)=>Number(requests.has(b.id))-Number(requests.has(a.id)));
 if(!filter?.sort&&rows.some(o=>warning(o.id)))rows=[...rows].sort((a,b)=>Number(!!warning(b.id))-Number(!!warning(a.id)));
 const head=columns.map(([k,label])=>full?sortHeader('faction-directory',k,label,sort,direction):columnHeader(label)).join('');
 const body=withServingPeopleQueries(()=>sortRows(rows,sort,direction,value).map(o=>`<tr data-payroll-officer="${esc(o.id)}">
 <td data-field="person"><button class="personnel-name" data-action="${full?'faction-object':'campaign-info-detail'}" data-kind="officer" data-id="${esc(o.id)}">${esc(o.name)}</button>${warning(o.id)?'<strong class="payroll-warning">'+warning(o.id)+'</strong>':''}${requestMarkup(s,full,o.id,requests.get(o.id))}</td>
 ${full?`<td data-field="city">${cityLink(o.city)}</td>`:''}<td data-field="grade" data-short="官阶">${gradeLabel(o.grade)}</td><td data-field="pay" data-short="月俸" class="numeric">${fmt(o.gold)}</td>
 <td data-field="debt" data-short="欠薪" class="numeric">${o.arrears?`<strong class="payroll-warning">${fmt(o.arrears)}</strong>`:'—'}</td>
 <td data-field="loyalty" data-short="忠诚" class="numeric">${fmt(o.loyalty)}</td>${canChange?`<td data-field="order">${gradePicker(s,o)}</td>`:''}</tr>`).join(''));
 return `<div class="personnel-table-wrap payroll-table"><table class="personnel-table" data-officer-page="payroll"><thead><tr>${head}${canChange?columnHeader('升降'):''}</tr></thead>
 <tbody>${body||`<tr><td colspan="${columns.length+Number(canChange)}">暂无符合条件的在仕武将。</td></tr>`}</tbody></table></div>`;
}
const payRules=()=>`<details class="payroll-rules"><summary>发薪、忠诚与自立</summary>
 <p>自立传闻可能有误。请核对忠诚、进取、重情、与主君的交情和尊汉立场。太守或新近夺城的主将须获当地至少55%兵力支持才能据城。久任60天、欠薪或失信都可能增加风险。可分兵或安抚，撤换太守会降低忠诚。忠诚达到95时不会参与兵变。不得志的武将也可能结伴出走。</p>
 <p>每月月底按官阶发薪，每旬自动补发欠薪。整月未付时，首月忠诚减4，连续第二月减6，之后每月减8。部分拖欠按比例扣减，补齐只恢复欠薪所损忠诚的一半。</p>
 <p>筹划时可调阶。升阶不直接增加忠诚。每降一阶立即扣12点忠诚，到任90天内首次低于招揽承诺再扣15点。</p>
 <p>求任要连续任事30天。求历练需在提出后新立30点功绩。求晋阶须调至所请官阶并按月实领。补清欠薪并兑现诉求后可提高忠诚，进取者尤其看重任用。</p>
 <p>请领军要当军团长，带至少3000人在外行军、驻防或作战累计10天。请任太守要在同一主城连续任职30天。都督兼顾两城90天，本城督办留七成，邻城可借八成。点姓名下的请命查看或答复。</p>
 <p>晋阶、历练或请命久候60天后，每30天可能降低忠诚，累计最多16点。闲置或欠薪时不重复扣。点姓名，在“基本”页展开“忠诚变化”可查个人预估。</p></details>`;

export function cityPayrollMarkup(s,c){
 if(c.owner!==playerFaction(s))return '';
 const {officers,arrears}=cityPayroll(s,c);
 const repay=arrears&&editable(s)?`<button class="button secondary" data-action="payroll-repay" data-city="${esc(c.id)}" ${c.gold<arrears?'disabled':''}>补清欠薪 ${fmt(arrears)} 金</button>`:'';
 return `<section class="payroll-city" data-payroll-city="${esc(c.id)}">
 <header><h3>本城薪册（${officers.length}人）</h3>${repay}</header>
 ${arrears?`<p role="status" class="payroll-warning">${c.gold<arrears?'城金不足以补清。':''}欠薪会降低忠诚，补清后仅恢复损失的一半。</p>`:''}
 ${ledger(s,officers)}${payRules()}</section>`;
}

export function arrearsAlert(s){
 const faction=playerFaction(s);
 if(!Object.values(s.campaign.stipends||{}).some(r=>r.faction===faction&&r.arrears))return '';
 const unpaid=withServingPeopleQueries(()=>s.cities.filter(c=>c.owner===faction).map(city=>({city,debt:cityPayroll(s,city).arrears})).filter(o=>o.debt));
 if(!unpaid.length)return '';
 return '<b>欠薪影响忠诚</b>'+unpaid.map(({city,debt})=>
  `<button data-action="campaign-info-detail" data-kind="city" data-id="${esc(city.id)}" data-page="收支预算">${esc(city.name)}欠薪 ${fmt(debt)} 金</button>`
 ).join('');
}

export function payrollDirectory(s,filter={}){
 const people=withServingPeopleQueries(()=>s.cities.filter(c=>c.owner===playerFaction(s)).flatMap(city=>cityPayroll(s,city).officers.map(o=>({...o,city}))));
 const petitions=people.filter(o=>petition(s,o.id)).length;
 const query=(filter.query||'').trim(),rows=people.filter(o=>o.name.includes(query)||o.city.name.includes(query)||(query==='诉求'?!!petition(s,o.id):petition(s,o.id).includes(query)));
 const total=key=>fmt(people.reduce((sum,o)=>sum+o[key],0));
 return `<div class="directory-toolbar payroll-toolbar"><label class="strategy-field">查找<input id="faction-directory-query" type="search" value="${esc(filter.query)}" placeholder="${petitions?'姓名 / 发薪城 / 诉求':'姓名 / 发薪城'}"></label>
 <span class="personnel-count" aria-live="polite">${query?`${rows.length} / `:''}${people.length} 人</span>
 ${petitions?'<span class="payroll-warning">有诉求 '+petitions+' 人</span>':''}
 <span>全势力月俸 ${total('gold')} 金</span>
 <span class="${people.some(o=>o.arrears)?'payroll-warning':''}">欠薪 ${total('arrears')} 金</span>
 ${factionFinanceLink(s)}</div>${ledger(s,rows,filter)}${payRules()}`;
}
function factionFinanceLink(s){
 return `<button class="personnel-name" data-action="campaign-info-detail" data-kind="faction" data-id="${esc(playerFaction(s))}" data-page="收支预算">收支预算</button>`;
}

function loyaltyDetails(s,id,faction){
 const lord=factionLord(s,faction);
 if(!lord||lord===id)return '';
 const tie=relationshipScore(id,lord,s.relationshipScores,s.relationshipTypes);
 const {initiative,han,attachment}=strategyTraits(OFFICER_BY_ID[id]);
 const ruler=OFFICER_BY_ID[lord];
 const outlook=(kind,condition)=>{
  const {chance,delta}=serviceOutlook(s,id,faction,kind);
  return '<tr><td>'+condition+'</td><td class="numeric">'+chance+'%</td><td class="numeric">'+(delta>0?'+':'')+delta+'</td></tr>';
 };
 const action=kind=>{
  const {chanceBonus,amount}=loyaltyAction(s,id,faction,kind,DOMESTIC_ACTION_DESIGNS[kind].value);
  const n=Math.round(chanceBonus*100);
  return '把握'+(n?(n>0?'提高':'降低')+Math.abs(n)+'个百分点':'不变')+'，普通成功'+(kind==='reassure'?'增加':'减少')+amount+'点';
 };
 return `<details class="payroll-rules"><summary>忠诚变化</summary>
  <p>当前忠诚 ${s.campaign.domestic.loyalty[id]??85}。与主君${esc(ruler.name)}的交情为 ${tie}。</p>
  <p>进取 ${initiative}，重情 ${attachment}，尊汉 ${han}。主君尊汉 ${strategyTraits(ruler).han}。</p>
  <div class="personnel-table-wrap payroll-table"><table class="personnel-table">
   <thead><tr><th>情形</th><th>变化概率</th><th>忠诚变化</th></tr></thead><tbody>
   ${outlook('duty','连续任事满30天并足额领俸')}
   ${outlook('idle','闲置满90天')}
   ${outlook('waiting','诉求久候满60天')}
   ${outlook('fulfilled','兑现诉求且无欠薪')}
   </tbody></table></div>
  <p>前三项每30天判定一次。领俸最多升至95。闲置或欠薪时免扣久候损失，每件诉求最多扣16点。</p>
  <p>受安抚时，${action('reassure')}。遭离间时，${action('disaffect')}。</p>
  <p>以上为性格和主君交情带来的影响。实际忠诚限于0至100。</p></details>`;
}
export function officerPayrollMarkup(s,id){
 for(const city of s.cities.filter(c=>c.owner===playerFaction(s))){
  const o=cityPayroll(s,city).officers.find(o=>o.id===id);
  if(o)return `<div class="officer-payroll"><span>${gradeLabel(o.grade)}</span><span>月俸 ${fmt(o.gold)} 金</span>
   <span>发薪城 ${cityLink(city)}</span>${petition(s,id)?'<strong class="career-request">'+esc(petition(s,id))+'</strong>':''}${o.arrears?`<strong class="payroll-warning">欠薪 ${fmt(o.arrears)} 金</strong>`:''}
   ${editable(s)?gradePicker(s,o):''}</div>${loyaltyDetails(s,id,city.owner)}`;
 }
 return '';
}

export function payrollConfirmation(s,action,{city,id,grade}){
 if(!editable(s))return {error:'仅可在筹划时调整薪册'};
 if(action==='payroll-repay'){
  const c=s.cities.find(c=>c.id===city&&isPlayerControlled(s,c.owner));
  const arrears=c&&cityPayroll(s,c).arrears;
  if(!arrears||c.gold<arrears)return {error:arrears?'城金不足以补清欠薪':'本城没有可补发的欠薪'};
  return {title:'补清欠薪',data:{city,amount:arrears},consequence:`${c.name}将立即支付 ${fmt(arrears)} 金，剩余 ${fmt(c.gold-arrears)} 金。补清后仅恢复欠薪所损忠诚的一半。`};
 }
 const target=Number(grade),error=gradeChangeError(s,id,target);
 if(error)return {error};
 for(const c of s.cities.filter(c=>c.owner===playerFaction(s))){
  const o=cityPayroll(s,c).officers.find(o=>o.id===id);
  if(!o)continue;
  const penalty=gradeChangePenalty(s,id,target),loss=Math.min(o.loyalty,penalty);
  const request=s.campaign.stipends[id]?.career.request;
  const warning=target<o.grade?`忠诚从 ${o.loyalty} 降至 ${o.loyalty-loss}，立即扣除 ${loss} 点。${penalty>12*(o.grade-target)?'本次低于招揽承诺，已计入违诺扣减。':''}`:'升阶不直接增加忠诚。';
  return {title:target>o.grade?'提升官阶':'降低官阶',data:{id,grade:target,previous:o.grade},
   consequence:`${o.name}由${gradeLabel(o.grade)}调为${gradeLabel(target)}，${c.name}支付的月俸由 ${fmt(o.gold)} 金调整为 ${fmt(gradeSalary(target))} 金。${warning}${request?.kind==='rank'&&target>=request.target?'足额发薪后才能满足晋阶诉求。':''}`};
 }
 return {error:'该武将已不在本方薪册'};
}
