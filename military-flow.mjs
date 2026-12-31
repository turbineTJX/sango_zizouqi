import {troopIcon} from './ui-icons.mjs';
import {APTITUDE_LABELS} from './data/design/troops.mjs';
import {columnHeaders} from './column-help.mjs';
import {listDetail} from './ui-detail-table.mjs';
import {mapNode,isJunction} from './road-network.mjs';
import {canPrepareSiegeDefense} from './strategic-roster.mjs';
import {armyDetailsMarkup} from './army-details.mjs';
import {playerFaction} from './player-faction.mjs';
import {unitMusterMarkup,unitReviewMarkup,commanderSetupMarkup} from './army-setup-view.mjs';
import {combatComparison} from './combat-comparison.mjs';
import {personalBondsMarkup} from './bond-display.mjs';
import {troopAptitude} from './tactic-learning.mjs';
import {rankOfficerCandidates} from './officer-recommendation.mjs';
import {canEditArmy,needsSiegeDefense} from './strategic-campaign.mjs';
import {siegeDefensePlan} from './siege-defense.mjs';
import {TROOPS} from './engine.mjs';
import {canTrain,canRefill,reservedMen} from './domestic.mjs';
import {integerText} from './number-rules.mjs';
import {troopCapacity,formedUnitCount,MAX_ARMY_UNITS} from './troop-capacity.mjs';
import {decisionFacts,decisionDetails,armyChanges} from './decision-summary-view.mjs';
import {campaignDate} from './national-scenarios.mjs';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
import {militarySteps,newMilitaryFlow,previewMilitaryFlow,militarySelectionError} from './army-management.mjs';
export {militarySteps,newMilitaryFlow,previewMilitaryFlow};
const button=(action,label,extra='')=>`<button class="button secondary" data-action="${action}" ${extra}>${label}</button>`;
export function militaryFlowMarkup(s,p){
 const a=s.armies.find(a=>a.id===p.armyId);if(!a)return {title:'军团',body:'已离开',footer:button('military-cancel','返回')};
 const names={purpose:'整军',adjust:'调整编制',split:'拆分军团',merge:'合并军团',recruit:'征募整补'},steps=militarySteps(p),i=steps.indexOf(p.step),selected=['split','recruit'].includes(p.kind)?a.units.filter(u=>p.selected.includes(u.id)):a.units,c=mapNode(s,a.location);
 const choosingRecruits=p.kind==='recruit'&&p.step==='select'&&!isJunction(s,a.location);
 const preview=['review','configure','commanders'].includes(p.step)||choosingRecruits&&selected.length?previewMilitaryFlow(s,p):null;
 let body=`<div class="command-flow"><p class="decision-context">${esc(a.name)} · ${esc(c.name)}</p>`;
 if(p.step==='purpose')body+=`<div class="command-choices">${(isJunction(s,a.location)?['adjust','split','merge']:['adjust','split','merge','recruit']).map(k=>button('military-purpose',names[k],`data-kind="${k}"`)).join('')}</div>`;
 let recruitmentBlock='';
 if(choosingRecruits){
  const reserved=reservedMen(c),available=Math.max(0,c.manpower-reserved);
  recruitmentBlock=!available?'本城没有可用预备兵':!c.gold?'本城没有可用于整补的金':'';
  const budget=[['本城金',integerText(c.gold)],['可用预备兵',integerText(available)]];
  if(preview?.reinforcements)budget.push(['本次用金',integerText(preview.gold)]);
  body+=decisionFacts(budget);
 }
 if(p.step==='select'){
  const formed=formedUnitCount(a.units);
  if(p.kind==='merge')body+=s.armies.filter(b=>b.id!==a.id&&b.faction===playerFaction(s)&&b.location===a.location&&canEditArmy(s,b)).map(b=>{
   const other=formedUnitCount(b.units),total=formed+other,followers=a.units.length+b.units.length-total;
   return `<label class="command-reinforce"><input type="radio" name="military-target" data-military-target="${b.id}" ${p.target===b.id?'checked':''}>${esc(b.name)} · ${other} 队 · 合并后 ${total} 队${followers?' · 随军待整编 '+followers+' 人':''}${total>MAX_ARMY_UNITS?'（超过十队上限）':''}</label>`;
  }).join('')||'<p>此地暂无可合并军团。</p>';
  else body+='<div class="combat-comparison"><table class="personnel-table"><thead><tr>'+columnHeaders(['选择','武将','兵种','现役','伤兵',...(p.kind==='split'?['适性','统率','武力','智力','羁绊']:['带兵上限','编制缺额','本次补入'])])+'</tr></thead><tbody>'+rankOfficerCandidates(s,a.units,{task:p.kind,city:c.id}).map(({unit:u})=>{
   const chosen=p.selected.includes(u.id),shortage=Math.max(0,troopCapacity(u)-u.troops-u.wounded);
   const unavailable=choosingRecruits&&(!canRefill(c,u)?'本城未掌握技术':!u.troops&&formed>=MAX_ARMY_UNITS?'军团现役部队已满十队':'');
   const added=unavailable||(chosen?integerText(preview?.reinforcements?.[u.id]||0):'—');
   return `<tr><td><input type="checkbox" data-military-unit="${u.id}" ${chosen?'checked':''} ${choosingRecruits&&(recruitmentBlock||!shortage||unavailable)?'disabled':''}></td><td>${button('military-detail',esc(u.name),`data-id="${u.id}"`)}</td><td>${troopIcon(u.type,TROOPS[u.type].name)}</td><td>${u.troops}</td><td>${u.wounded}</td>${p.kind==='split'?`<td>${APTITUDE_LABELS[troopAptitude(u,u.type)]}</td><td>${u.leadership}</td><td>${u.force}</td><td>${u.intellect}</td><td>${personalBondsMarkup(u,null,{compact:true})}</td>`:`<td>${troopCapacity(u)}</td><td>${shortage}</td><td>${added}</td>`}</tr>`;
  }).join('')+'</tbody></table></div>';
 }
 const configured=selected.map(u=>({...u,...p.units[u.id]}));
 if(p.step==='configure')body+=unitMusterMarkup(configured,{editTroop:!isJunction(s,a.location),equipmentCity:c,types:isJunction(s,a.location)?[]:Object.keys(TROOPS).filter(type=>canTrain(c,type)||TROOPS[type].category==='troop'&&selected.some(u=>u.type===type)),typeAttribute:'data-military-type',detailAction:'military-detail',detailAttribute:'data-id'});
 if(p.step==='configure'&&preview?.army)body+=decisionDetails('部队与属性',unitReviewMarkup(preview.army.units,{detailAction:'military-detail',detailAttribute:'data-id'}));
 if(p.step==='commanders')body+=commanderSetupMarkup(s,preview?.army?.units||configured,p.roles,{attribute:'data-military-role',city:c.id});
 if(p.step==='review'&&preview?.state){
  const before=p.kind==='merge'?[a,s.armies.find(b=>b.id===p.target)].filter(Boolean):[a],after=p.kind==='split'?[preview.state.armies.find(b=>b.id===a.id),preview.army]:[preview.army];
  const costs=p.kind==='recruit'
   ?[['补入预备兵',integerText(preview.men)+' 人'],['消耗金',integerText(preview.gold)]]
   :[['消耗金',preview.gold],['消耗粮',preview.grain]];
  const increments=p.kind==='recruit'?listDetail('逐队补员',['武将','补员'],selected.map(u=>[u.name,integerText(preview.reinforcements[u.id])+' 人']),'队','逐队补员 '+selected.length+' 队'):'';
  body+=armyChanges(before,after)+decisionFacts(costs)+increments+decisionDetails('部队与属性',armyDetailsMarkup(preview.army)+combatComparison(s,preview.army.units,preview.army,{showBonds:false}));
 }
 if(p.step==='select'&&p.kind!=='merge'&&selected.length){
  const count=p.kind==='split'?formedUnitCount(selected):selected.length,followers=selected.length-count;
  body+=decisionDetails('已选部队 · '+count+' 队'+(followers?' · 随军待整编 '+followers+' 人':''),combatComparison(s,selected,null,{only:['relations']})+unitReviewMarkup(selected,{detailAction:'military-detail',detailAttribute:'data-id'}));
 }
 const selectionError=p.step==='select'?militarySelectionError(s,p):null;
 const error=recruitmentBlock||preview?.error||(p.kind==='split'&&selected.length?selectionError:null);
 if(error)body+=`<p role="alert">${esc(error)}</p>`;
 return {title:names[p.kind],body:body+'</div>',footer:button('military-cancel','取消')+(i>0?button('military-back','上一步'):'')+(p.step==='purpose'?'':button(p.step==='review'?'military-confirm':'military-next',p.step==='review'?'确认':'下一步',error||selectionError?'disabled':''))};
}

export function siegeDefenseOptionsMarkup(s,r){
 if(!canPrepareSiegeDefense(s,r))return '';
 const plan=siegeDefensePlan(s,r.cityId),empty=needsSiegeDefense(r);
 return `${empty?'<p role="alert">无现役守军 · 放弃守城将失去本城</p>':''}<div class="command-choices">${button('campaign-defense-prepare','守城编制',`data-battle="${r.id}"`)}${plan.officerIds.length?button('campaign-defense-auto',`自动编制守城（${plan.gold}金 / ${plan.men}预备兵）`,`data-battle="${r.id}"`):''}${empty?button('campaign-defense-relinquish','放弃守城，交出本城',`data-battle="${r.id}"`):''}</div>`;
}
export function encounterFlowMarkup(s,p){
 const pending=s.campaign.battles.filter(r=>r.awaiting&&!r.settled),r=pending.find(r=>r.id===p.id);
 if(!r)return {title:'战线',body:'已处理',footer:button('military-cancel','返回')};
 const c=mapNode(s,r.cityId),own=r.battle.sides[0],enemy=r.battle.sides[1],steps=['查看敌情','整备部队','确认指挥'];
 let body=`${pending.length>1?`<div class="command-choices">${pending.map(b=>button('encounter-select',b.name,`data-id="${b.id}" ${b.id===p.id?'disabled':''}`)).join('')}</div>`:''}<h3>${esc(r.name)}</h3><p class="decision-context">${esc(c.name)} · ${campaignDate(s)}${pending.length>1?' · 待处理 '+pending.length+' 处战线':''}</p>`;
 if(p.step===0)body+=`<div class="encounter-versus"><div><b>我军</b><strong>${own.units.reduce((n,u)=>n+u.hp,0)} 人</strong></div><span>对</span><div><b>敌军</b><strong>${enemy.units.reduce((n,u)=>n+u.hp,0)} 人</strong></div></div><p>${r.kind==='siege'?'攻守城战 · 城门耐久 '+Math.round(r.battle.siege.gate.hp):'野外遭遇'}</p><details><summary>敌军部队情报</summary>${enemy.units.map(u=>`<p>${esc(u.name)} · ${TROOPS[u.type]?.name||u.type} · ${Math.round(u.hp)} 人 ${button('military-detail','查看部队',`data-id="${u.id}" data-battle="${r.id}"`)}</p>`).join('')}</details>`;
 if(p.step===1)body+=`<h3>参战部队</h3>${own.units.map(u=>`<p>${esc(u.name)} · ${TROOPS[u.type]?.name||u.type} · ${Math.round(u.hp)} 人 ${button('military-detail','查看部队',`data-id="${u.id}" data-battle="${r.id}"`)}</p>`).join('')}`;
 if(p.step===1||needsSiegeDefense(r))body+=siegeDefenseOptionsMarkup(s,r);
 if(p.step===1)body+=combatComparison(r.battle,own.units,{commanders:own.commanders},{prefix:'参战'});
 if(p.step===2)body+=`<label class="command-reinforce"><input type="radio" name="encounter-control" value="manual" ${p.control==='manual'?'checked':''}>亲自指挥</label><label class="command-reinforce"><input type="radio" name="encounter-control" value="auto" ${p.control==='auto'?'checked':''}>委托作战</label>`;
 return {title:steps[p.step],body,footer:button('military-cancel','返回')+(p.step?button('encounter-back','上一步'):'')+button(p.step===2?'encounter-confirm':'encounter-next',p.step===2?'确认':'下一步',p.step===2&&needsSiegeDefense(r)?'disabled':'')};
}
